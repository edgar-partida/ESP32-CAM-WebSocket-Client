const fs = require('fs');
const path = require('path');

class StorageService {
    constructor(baseUploadDir, baseVideoDir) {
        this.uploadDir = baseUploadDir;
        this.videoDir = baseVideoDir;
        this.ensureDir(this.uploadDir);
        this.ensureDir(this.videoDir);
    }

    ensureDir(dir) {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    }

    getDateString() {
        const now = new Date();
        return `${String(now.getDate()).padStart(2, '0')}${String(now.getMonth() + 1).padStart(2, '0')}${now.getFullYear()}`;
    }

    getPhotoSavePath(deviceId) {
        const now = new Date();
        const dateDir = this.getDateString();
        const fullDir = path.join(this.uploadDir, deviceId, dateDir);
        this.ensureDir(fullDir);

        const timePrefix = `${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}-${String(now.getSeconds()).padStart(2, '0')}`;
        const existing = fs.existsSync(fullDir) ? fs.readdirSync(fullDir).filter(f => f.startsWith(timePrefix)).length : 0;
        return path.join(fullDir, `${timePrefix}_${String(existing + 1).padStart(3, '0')}.jpg`);
    }

    getVideoMetadata(deviceId) {
        const now = new Date();
        const dateDir = this.getDateString();
        const fullDir = path.join(this.videoDir, deviceId, dateDir);
        const segmentName = `${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;

        const tempDir = path.join(fullDir, `${segmentName}_frames`);
        this.ensureDir(tempDir);

        return {
            outputPath: path.join(fullDir, `${segmentName}.mp4`),
            tempDir,
            segmentName
        };
    }

    getLivePath(deviceId) { return path.join(this.uploadDir, `live_${deviceId}.jpg`); }
}

module.exports = StorageService;