const http = require('http');
const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');
const StorageService = require('./lib/services/StorageService');
const VideoProcessor = require('./lib/services/VideoProcessor');

const storage = new StorageService(
    path.join(__dirname, 'uploads'),
    path.join(__dirname, 'Videos')
);
const videoProcessor = new VideoProcessor();

const browserClients = new Set();
const espClients = new Map(); // Map<WebSocket, Object> store device state

function startVideoSession(device, now) {
    if (device.videoSession) return device.videoSession;
    const metadata = storage.getVideoMetadata(device.id);
    device.videoSession = {
        startTime: now,
        outputPath: metadata.outputPath,
        tempDir: metadata.tempDir,
        frameCount: 0,
    };
    console.log(`🎬 [${device.id}] Iniciando sesión de video`);
    return device.videoSession;
}

function finalizeVideoSession(device) {
    if (!device.videoSession) return;
    const session = device.videoSession;
    device.videoSession = null;

    videoProcessor.finalizeSession(session, (success, outputPath) => {
        if (success) {
            console.log(`✅ Video generado: ${path.relative(storage.videoDir, outputPath)}`);
        } else {
            console.error(`❌ Error generando video: ${outputPath}`);
        }
    });
}

function shouldEndVideoSession(session, now) {
    // Terminar sesión después de 10 minutos (600,000 ms)
    return session && (now - session.startTime >= 10 * 60 * 1000);
}

function broadcastStatus() {
    const devices = Array.from(espClients.values()).map(dev => ({
        id: dev.id,
        captureMode: dev.captureMode,
        ip: dev.ip
    }));

    const payload = JSON.stringify({
        type: 'status',
        devices: devices
    });
    for (const client of browserClients) {
        if (client.readyState === WebSocket.OPEN) {
            client.send(payload);
        }
    }
}

function saveLatestImage(deviceId, data, callback) {
    const livePath = storage.getLivePath(deviceId);
    fs.writeFile(livePath, data, (err) => {
        if (err) {
            console.error('❌ Error guardando imagen de vista en vivo:', err.message);
        } else {
            const payload = JSON.stringify({ type: 'new-image', deviceId, url: `/uploads/live_${deviceId}.jpg` });
            browserClients.forEach(c => c.readyState === WebSocket.OPEN && c.send(payload));
        }
        if (callback) callback(err);
    });
}

const PUBLIC_DIR = path.join(__dirname, 'public');
function sendFile(res, filePath, contentType) {
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => { res.writeHead(404); res.end(); });
    res.writeHead(200, { 'Content-Type': contentType });
    stream.pipe(res);
}

// Crear servidor HTTP
const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0];

    if (url === '/' || url === '/index.html') {
        return sendFile(res, path.join(PUBLIC_DIR, 'index.html'), 'text/html; charset=utf-8');
    }

    if (url === '/css/style.css') {
        return sendFile(res, path.join(PUBLIC_DIR, 'css', 'style.css'), 'text/css');
    }

    if (url === '/app.js') {
        return sendFile(res, path.join(PUBLIC_DIR, 'app.js'), 'application/javascript; charset=utf-8');
    }

    if (url.startsWith('/uploads/')) {
        const safePath = path.join(__dirname, path.normalize(url));
        if (!safePath.startsWith(storage.uploadDir)) {
            res.writeHead(403);
            res.end('Forbidden');
            return;
        }
        return sendFile(res, safePath, 'image/jpeg');
    }

    if (url.startsWith('/Videos/')) {
        const safePath = path.join(__dirname, path.normalize(url));
        if (!safePath.startsWith(storage.videoDir)) {
            res.writeHead(403);
            res.end('Forbidden');
            return;
        }
        return sendFile(res, safePath, 'video/mp4');
    }

    res.writeHead(404);
    res.end('Not found');
});

const wss = new WebSocket.Server({ server });

console.log('🚀 Servidor Speed-Master iniciado en http://localhost:8080');

wss.on('connection', (ws) => {
    ws.role = 'unknown';

    ws.on('message', (data, isBinary) => {
        try {
            if (!isBinary) {
                let msg = null;
                try {
                    msg = JSON.parse(data.toString());
                } catch (err) {
                    console.log('📩 Texto no JSON recibido, descartado');
                    return;
                }

                if (msg.type === 'browser-hello') {
                    ws.role = 'browser';
                    browserClients.add(ws);
                    console.log('🌐 Cliente web conectado');
                    broadcastStatus();
                    return;
                }

                if (msg.type === 'set-mode') {
                    const validModes = ['disabled', 'photos', 'video'];
                    if (!validModes.includes(msg.mode)) {
                        console.log('⚠️ Modo inválido recibido:', msg.mode);
                        return;
                    }
                    // Buscar el dispositivo por ID
                    const targetDev = Array.from(espClients.values()).find(d => d.id === msg.deviceId);
                    if (!targetDev) {
                        console.log('⚠️ Dispositivo no encontrado:', msg.deviceId);
                        return;
                    }
                    if (targetDev.captureMode === 'video' && msg.mode !== 'video') {
                        finalizeVideoSession(targetDev);
                    }
                    targetDev.captureMode = msg.mode;
                    console.log(`🎛️ [${targetDev.id}] Modo cambiado a: ${msg.mode}`);
                    broadcastStatus();
                    return;
                }

                console.log('📩 Mensaje de texto desconocido:', msg);
                return;
            }

            if (ws.role === 'unknown') {
                ws.role = 'esp';
                const deviceId = `ESP32_${ws._socket.remoteAddress.replace(/:/g, '')}_${Date.now().toString().slice(-4)}`;
                espClients.set(ws, {
                    id: deviceId,
                    ip: ws._socket.remoteAddress,
                    captureMode: 'disabled',
                    videoSession: null
                });
                console.log(`✅ ESP32-S3 Conectado: ${deviceId}`);
                broadcastStatus();
            }

            if (ws.role !== 'esp') {
                console.log('📩 Mensaje binario recibido desde cliente no ESP, descartado');
                return;
            }

            const device = espClients.get(ws);
            console.log(`📦 Frame binario de ${device.id}: ${data.length} bytes`);
            saveLatestImage(device.id, data);

            if (device.captureMode === 'disabled') {
                return;
            }

            if (device.captureMode === 'photos') {
                const filePath = storage.getPhotoSavePath(device.id);
                fs.writeFile(filePath, data, (err) => {
                    if (err) {
                        console.error('❌ Error guardando imagen JPEG directa:', err.message);
                    } else {
                        console.log(`📸 [${device.id}] Imagen guardada: ${path.relative(storage.uploadDir, filePath)}`);
                    }
                });
                return;
            }
            if (device.captureMode === 'video') {
                const now = new Date();
                if (!device.videoSession) {
                    startVideoSession(device, now);
                }
                const frameIndex = device.videoSession.frameCount + 1;
                const frameName = `frame_${String(frameIndex).padStart(6, '0')}.jpg`;
                const framePath = path.join(device.videoSession.tempDir, frameName);
                fs.writeFile(framePath, data, (err) => {
                    if (err) {
                        console.error('❌ Error guardando frame de video:', err.message);
                    } else {
                        device.videoSession.frameCount += 1;
                        if (shouldEndVideoSession(device.videoSession, now)) {
                            finalizeVideoSession(device);
                        }
                    }
                });
                return;
            }
        } catch (err) {
            console.error('❌ Error procesando mensaje:', err.message);
        }
    });

    ws.on('close', () => {
        if (ws.role === 'esp') {
            const device = espClients.get(ws);
            console.log(`❌ ESP32-S3 Desconectado: ${device ? device.id : '?'}`);
            espClients.delete(ws);
            broadcastStatus();
        }
        if (ws.role === 'browser') {
            browserClients.delete(ws);
            console.log('🌐 Cliente web desconectado');
        }
    });

    ws.on('error', (error) => {
        console.error('Error en el socket (probablemente frame corrupto):', error.message);
    });
});

server.listen(8080, '0.0.0.0');