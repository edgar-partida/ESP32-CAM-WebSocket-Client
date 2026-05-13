const connectionStatus = document.getElementById('connectionStatus');
const captureModeStatus = document.getElementById('captureModeStatus');
const photoModeButton = document.getElementById('photoModeButton');
const videoModeButton = document.getElementById('videoModeButton');
const disabledModeButton = document.getElementById('disabledModeButton');
const toggleLiveButton = document.getElementById('toggleLiveButton');
const liveCard = document.getElementById('liveCard');
const liveImage = document.getElementById('liveImage');
const livePlaceholder = document.getElementById('livePlaceholder');

let liveEnabled = false;
let devices = [];
let selectedDeviceId = null;
let deviceImages = {};

const ws = new WebSocket('ws://' + location.host);

function formatMode(mode) {
    if (mode === 'photos') return 'Fotos';
    if (mode === 'video') return 'Video';
    return 'Deshabilitado';
}

function updateModeButtons(mode) {
    photoModeButton.classList.toggle('active', mode === 'photos');
    videoModeButton.classList.toggle('active', mode === 'video');
    disabledModeButton.classList.toggle('active', mode === 'disabled');
}

function updateDeviceListUI() {
    let selector = document.getElementById('deviceSelector');
    if (!selector) {
        selector = document.createElement('select');
        selector.id = 'deviceSelector';
        selector.style.margin = '10px 0';
        selector.addEventListener('change', (e) => {
            selectedDeviceId = e.target.value;
            updateActiveDeviceUI();
        });
        connectionStatus.parentNode.insertBefore(selector, connectionStatus.nextSibling);
    }

    selector.innerHTML = devices.length === 0
        ? '<option value="">No hay dispositivos</option>'
        : devices.map(d => `<option value="${d.id}" ${d.id === selectedDeviceId ? 'selected' : ''}>${d.id} (${d.ip})</option>`).join('');

    if (devices.length > 0 && !selectedDeviceId) {
        selectedDeviceId = devices[0].id;
    } else if (devices.length === 0) {
        selectedDeviceId = null;
    }
    updateActiveDeviceUI();
}

function updateActiveDeviceUI() {
    const device = devices.find(d => d.id === selectedDeviceId);
    const isConnected = !!device;

    connectionStatus.textContent = 'ESP32 Estado: ' + (isConnected ? 'Conectado ✅' : 'Desconectado ❌');
    connectionStatus.className = 'status ' + (isConnected ? 'connected' : 'disconnected');

    if (isConnected) {
        captureModeStatus.textContent = 'Modo: ' + formatMode(device.captureMode);
        captureModeStatus.className = 'status ' + (device.captureMode === 'disabled' ? 'disabled' : 'connected');
        updateModeButtons(device.captureMode);
    }

    photoModeButton.disabled = !isConnected;
    videoModeButton.disabled = !isConnected;
    disabledModeButton.disabled = !isConnected;
    toggleLiveButton.disabled = !isConnected;

    setLiveEnabled(liveEnabled);
}

function refreshLiveImage() {
    const url = deviceImages[selectedDeviceId];
    if (liveEnabled && url) {
        liveImage.src = `${url}?t=${Date.now()}`;
        liveCard.classList.remove('hidden');
        livePlaceholder.classList.add('hidden');
    }
}

function setLiveEnabled(enabled) {
    liveEnabled = enabled;
    toggleLiveButton.textContent = liveEnabled ? 'Ocultar en vivo' : 'Mostrar en vivo';

    if (liveEnabled) {
        if (deviceImages[selectedDeviceId]) {
            refreshLiveImage();
        } else {
            liveCard.classList.add('hidden');
            livePlaceholder.textContent = 'Esperando la primera imagen en vivo...';
            livePlaceholder.classList.remove('hidden');
        }
    } else {
        liveCard.classList.add('hidden');
        livePlaceholder.textContent = 'Presiona "Mostrar en vivo" para comenzar la vista en vivo.';
        livePlaceholder.classList.remove('hidden');
    }
}

ws.addEventListener('open', () => {
    ws.send(JSON.stringify({ type: 'browser-hello' }));
});

ws.addEventListener('message', ({ data }) => {
    try {
        const message = JSON.parse(data);
        if (message.type === 'status') {
            devices = message.devices;
            updateDeviceListUI();
            return;
        }

        if (message.type === 'new-image') {
            deviceImages[message.deviceId] = message.url;
            if (liveEnabled && message.deviceId === selectedDeviceId) {
                refreshLiveImage();
            }
            return;
        }
    } catch (error) {
        console.error('Error parsing server message:', error);
    }
});

ws.addEventListener('close', () => {
    devices = [];
    updateDeviceListUI();
});

photoModeButton.addEventListener('click', () => {
    if (!selectedDeviceId) return;
    ws.send(JSON.stringify({ type: 'set-mode', mode: 'photos', deviceId: selectedDeviceId }));
});

videoModeButton.addEventListener('click', () => {
    if (!selectedDeviceId) return;
    ws.send(JSON.stringify({ type: 'set-mode', mode: 'video', deviceId: selectedDeviceId }));
});

disabledModeButton.addEventListener('click', () => {
    if (!selectedDeviceId) return;
    ws.send(JSON.stringify({ type: 'set-mode', mode: 'disabled', deviceId: selectedDeviceId }));
});

toggleLiveButton.addEventListener('click', () => {
    setLiveEnabled(!liveEnabled);
});
