# Ricks Clips — Local-First AI Video Production Studio

Ricks Clips is a local-first AI video production studio and autonomous AI production agent built with React, Three.js, Express, Node SQLite, Gemini SDK, Playwright Chromium WebGL rendering, and FFmpeg.

## Quick Start

### Linux / macOS
```bash
./start.sh
```

### Windows
```bat
start-windows.bat
```

### Manual
1. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
2. Install dependencies: `npm install`
3. Start dev server on port 3000: `npm run dev`
4. Open `http://localhost:3000`

## Production Capabilities
- **AI Topic Research**: Generates 40 categorized curiosity video ideas + Top 5 ranking via Gemini (`gemini-3.5-flash-lite`).
- **Script Studio**: Writes Hinglish or English narration with word-count/duration estimation and an explicit approval gate.
- **Voice Studio**: Synthesizes 24kHz WAV narration (`gemini-3.8-flash-lite-tts`), or imports user-uploaded voiceovers untouched as the master track (with transcription via `gemini-3.5-transcribe`) plus optional FFmpeg `-16 LUFS` voice cleanup.
- **3D Animation Engine & Scene Editor**: 20 procedural Three.js stick-figure rigs across 5 environments with live preview, multitrack timeline, and scene inspector.
- **MP4 Render, Subtitles & QC**: Renders headless Chromium WebGL frames, mixes narration + SFX + ambient bed via FFmpeg into H.264/AAC MP4 with `.ass`/`.srt` subtitles, FFprobe quality verification, and `4×3` contact sheets.
- **SQLite Persistence**: Stores projects, research, script versions, audio assets, jobs, exports, and agent state in `.data/ricks-clips.sqlite`.
