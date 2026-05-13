# ESP32-CAM WebSocket Client & Server

This project provides a complete infrastructure to stream live images, capture photos, and record video sessions from one or more ESP32-S3 (or ESP32-CAM) devices to a Node.js central server via WebSockets.

## Features

- **Multi-Device Support:** Tracks multiple ESP32 devices simultaneously.
- **Live View:** Real-time MJPEG-like streaming in the browser.
- **Capture Modes:** Toggle between "Disabled", "Photos", and "Video" remotely.
- **Automated Video Assembly:** Backend processes frames into MP4 files using FFmpeg.
- **Modern Dashboard:** Clean web interface for monitoring and control.

## Tech Stack

- **Backend:** Node.js, WebSockets (`ws` library).
- **Frontend:** Vanilla JavaScript, CSS3, HTML5.
- **Video Processing:** FFmpeg.

## Prerequisites

- Node.js (v14 or higher recommended).
- FFmpeg installed and added to your system PATH (required for video generation).

## Installation

1. Clone this repository.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the server:
   ```bash
   npm start
   ```
   The server will run at `http://localhost:8080`.

## Project Structure

- `/lib/services`: Core logic for storage and video processing.
- `/public`: Web dashboard files (HTML, CSS, JS).
- `/uploads`: Temporary storage for live views and captured photos.
- `/Videos`: Final rendered video files.

## License
MIT