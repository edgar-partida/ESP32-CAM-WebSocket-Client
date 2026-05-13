const { spawn } = require('child_process');
const ffmpegPath = require('ffmpeg-static');
const path = require('path');

class VideoProcessor {
    finalizeSession(session, callback) {
        if (!session || session.frameCount === 0) {
            console.log('⚠️ No hay frames para generar el video.');
            return;
        }

        const args = [
            '-y',
            '-framerate', '2',
            '-i', path.join(session.tempDir, 'frame_%06d.jpg'),
            '-c:v', 'libx264',
            '-pix_fmt', 'yuv420p',
            '-movflags', '+faststart',
            session.outputPath,
        ];

        const ffmpeg = spawn(ffmpegPath, args);
        // ffmpeg.stderr.on('data', (chunk) => console.log(chunk.toString()));
        ffmpeg.on('close', (code) => {
            if (callback) callback(code === 0, session.outputPath);
        });
    }
}

module.exports = VideoProcessor;