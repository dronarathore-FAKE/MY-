import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';
import { promisify } from 'util';
import {
  generateAssFromScenes,
  generateSrtFromScenes,
  RENDER_PRESETS,
  type ProjectDetail,
  type QualityCheckReport,
  type RenderPresetId,
  type Scene,
  type SfxCue,
} from '../src/lib/timeline';
import { getProjectAssetDir, studioDb } from './db';

const execFileAsync = promisify(execFile);

const CHROMIUM_EXECUTABLE = '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';

function writeWavFromMonoFloat(samples: Float32Array, sampleRate: number, outPath: string): void {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  fs.writeFileSync(outPath, buffer);
}

export function synthesizeSfxCueWav(cue: SfxCue, outPath: string, sampleRate = 24000): void {
  const dur = cue === 'ambient-hum' ? 1.5 : cue === 'footsteps' ? 0.8 : cue === 'whoosh' ? 0.45 : 0.35;
  const n = Math.floor(sampleRate * dur);
  const buf = new Float32Array(n);

  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const env = Math.sin((t / dur) * Math.PI);
    if (cue === 'whoosh') {
      const noise = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      buf[i] = (noise * 2 - 1) * env * 0.22;
    } else if (cue === 'pop') {
      const freq = 420 - (t / dur) * 260;
      buf[i] = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 16) * 0.32;
    } else if (cue === 'chime') {
      buf[i] =
        (Math.sin(2 * Math.PI * 880 * t) * 0.5 + Math.sin(2 * Math.PI * 1320 * t) * 0.35) *
        Math.exp(-t * 7) *
        0.25;
    } else if (cue === 'footsteps') {
      const stepPhase = t % 0.32;
      buf[i] = stepPhase < 0.08 ? Math.sin(2 * Math.PI * 110 * stepPhase) * Math.exp(-stepPhase * 35) * 0.28 : 0;
    } else if (cue === 'ambient-hum') {
      buf[i] = (Math.sin(2 * Math.PI * 98 * t) * 0.6 + Math.sin(2 * Math.PI * 147 * t) * 0.4) * env * 0.14;
    }
  }
  writeWavFromMonoFloat(buf, sampleRate, outPath);
}

export function synthesizeUnderscoreBedWav(durationSec: number, outPath: string, sampleRate = 24000): void {
  const safeDur = Math.max(2, durationSec);
  const n = Math.floor(sampleRate * safeDur);
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const fadeIn = Math.min(1, t / 0.8);
    const fadeOut = Math.min(1, (safeDur - t) / 0.8);
    const env = fadeIn * fadeOut;
    const pad =
      Math.sin(2 * Math.PI * 110 * t) * 0.42 +
      Math.sin(2 * Math.PI * 164.81 * t) * 0.32 +
      Math.sin(2 * Math.PI * 220 * t) * 0.18;
    buf[i] = pad * env * 0.09;
  }
  writeWavFromMonoFloat(buf, sampleRate, outPath);
}

async function buildProjectAudioMix(
  project: ProjectDetail,
  rendersDir: string,
  version: number,
  totalDurationSec: number
): Promise<string> {
  const outMixPath = path.join(rendersDir, `audio_mix_v${version}.wav`);
  const bedPath = path.join(rendersDir, `bed_v${version}.wav`);
  synthesizeUnderscoreBedWav(totalDurationSec, bedPath, 24000);

  // Respect user-supplied master voiceover untouched
  const masterPath = studioDb.getMasterAudioPath(project.id);

  const sceneAudioInputs: Array<{ path: string; delayMs: number }> = [];
  if (masterPath && fs.existsSync(masterPath)) {
    sceneAudioInputs.push({ path: masterPath, delayMs: 0 });
  } else {
    for (const s of project.scenes) {
      if (s.audioAssetId) {
        const asset = studioDb.getAudioAssetWithPath(s.audioAssetId);
        if (asset && fs.existsSync(asset.diskPath)) {
          sceneAudioInputs.push({ path: asset.diskPath, delayMs: Math.round(s.startSec * 1000) });
        }
      }
    }
  }

  const sfxInputs: Array<{ path: string; delayMs: number }> = [];
  for (const s of project.scenes) {
    if (s.sfxCue && s.sfxCue !== 'none') {
      const sfxPath = path.join(rendersDir, `sfx_${s.number}_${s.sfxCue}.wav`);
      synthesizeSfxCueWav(s.sfxCue, sfxPath, 24000);
      sfxInputs.push({ path: sfxPath, delayMs: Math.round(s.startSec * 1000) });
    }
  }

  const ffmpegArgs: string[] = ['-y', '-i', bedPath];
  const filterParts: string[] = [`[0:a]aresample=48000,volume=0.35[bed]`];
  const mixLabels: string[] = ['[bed]'];
  let inputIdx = 1;

  for (const item of sceneAudioInputs) {
    ffmpegArgs.push('-i', item.path);
    const label = `[vox${inputIdx}]`;
    filterParts.push(`[${inputIdx}:a]aresample=48000,adelay=${item.delayMs}|${item.delayMs},volume=1.0${label}`);
    mixLabels.push(label);
    inputIdx += 1;
  }

  for (const sfx of sfxInputs) {
    ffmpegArgs.push('-i', sfx.path);
    const label = `[sfx${inputIdx}]`;
    filterParts.push(`[${inputIdx}:a]aresample=48000,adelay=${sfx.delayMs}|${sfx.delayMs},volume=0.55${label}`);
    mixLabels.push(label);
    inputIdx += 1;
  }

  filterParts.push(
    `${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=longest:normalize=0,apad=whole_dur=${totalDurationSec.toFixed(2)},atrim=0:${totalDurationSec.toFixed(2)}[outa]`
  );

  ffmpegArgs.push('-filter_complex', filterParts.join(';'), '-map', '[outa]', '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', outMixPath);

  await execFileAsync('ffmpeg', ffmpegArgs);
  return outMixPath;
}

export async function runQualityCheck(
  mp4Path: string,
  contactSheetPath: string,
  exportId: string,
  projectId: string,
  contactSheetUrl: string
): Promise<QualityCheckReport> {
  const { stdout: probeOut } = await execFileAsync('ffprobe', [
    '-v',
    'error',
    '-show_streams',
    '-show_format',
    '-of',
    'json',
    mp4Path,
  ]);
  const probe = JSON.parse(probeOut) as {
    streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number; r_frame_rate?: string; duration?: string }>;
    format?: { duration?: string };
  };

  const vStream = probe.streams?.find((s) => s.codec_type === 'video');
  const aStream = probe.streams?.find((s) => s.codec_type === 'audio');

  let fps = 24;
  if (vStream?.r_frame_rate && vStream.r_frame_rate.includes('/')) {
    const [num, den] = vStream.r_frame_rate.split('/').map(Number);
    if (den > 0) fps = Math.round(num / den);
  }

  const videoDur = Number(vStream?.duration ?? probe.format?.duration ?? 0);
  const audioDur = Number(aStream?.duration ?? probe.format?.duration ?? 0);
  const avDeltaSec = Number(Math.abs(videoDur - audioDur).toFixed(3));

  const { stderr: volErr } = await execFileAsync('ffmpeg', ['-i', mp4Path, '-af', 'volumedetect', '-f', 'null', '-']);
  const meanMatch = volErr.match(/mean_volume:\s*(-?[0-9.]+)\s*dB/);
  const maxMatch = volErr.match(/max_volume:\s*(-?[0-9.]+)\s*dB/);
  const meanVolumeDb = meanMatch ? Number(meanMatch[1]) : -20;
  const maxVolumeDb = maxMatch ? Number(maxMatch[1]) : -2;

  const { stderr: blackErr } = await execFileAsync('ffmpeg', ['-i', mp4Path, '-vf', 'blackdetect=d=0.2:pix_th=0.10', '-f', 'null', '-']);
  let blackDuration = 0;
  for (const m of blackErr.matchAll(/black_duration:([0-9.]+)/g)) {
    blackDuration += Number(m[1]) || 0;
  }
  const blackFrameRatio = videoDur > 0 ? Number((blackDuration / videoDur).toFixed(3)) : 0;

  const tileFps = videoDur > 0 ? Math.max(0.1, 11.5 / videoDur) : 1;
  await execFileAsync('ffmpeg', ['-y', '-i', mp4Path, '-vf', `fps=${tileFps.toFixed(4)},scale=320:-1,tile=4x3`, '-frames:v', '1', contactSheetPath]);

  const notes: string[] = [];
  if (!vStream) notes.push('Missing H.264 video stream');
  if (!aStream) notes.push('Missing AAC audio stream');
  if (avDeltaSec > 0.6) notes.push(`Audio/video duration delta ${avDeltaSec}s exceeds 0.6s`);
  if (blackFrameRatio > 0.15) notes.push(`High black-frame ratio (${Math.round(blackFrameRatio * 100)}%)`);
  if (meanVolumeDb < -55) notes.push('Audio level appears silent (< -55 dB)');
  if (notes.length === 0) notes.push('All video, audio, sync, and frame luminance checks passed.');

  const passed = Boolean(vStream && aStream && avDeltaSec <= 0.6 && blackFrameRatio <= 0.15 && meanVolumeDb >= -55);

  const report: QualityCheckReport = {
    id: `qc-${Date.now()}`,
    exportId,
    projectId,
    passed,
    videoCodec: vStream?.codec_name ?? 'unknown',
    audioCodec: aStream?.codec_name ?? 'unknown',
    width: vStream?.width ?? 0,
    height: vStream?.height ?? 0,
    fps,
    videoDurationSec: Number(videoDur.toFixed(2)),
    audioDurationSec: Number(audioDur.toFixed(2)),
    avDeltaSec,
    meanVolumeDb,
    maxVolumeDb,
    blackFrameRatio,
    contactSheetUrl,
    notes,
    checkedAt: new Date().toISOString(),
  };

  studioDb.saveQualityCheck(report);
  return report;
}

export async function renderProjectToMp4(params: {
  project: ProjectDetail;
  presetId: RenderPresetId;
  useRomanSubtitles?: boolean;
  onProgress?: (progress: number, detail: string, etaSeconds: number) => void;
  signal?: AbortSignal;
}): Promise<{
  exportId: string;
  versionNumber: number;
  mp4Path: string;
  filename: string;
  sizeMb: number;
  durationSec: number;
  videoUrl: string;
  contactSheetUrl: string;
  srtUrl: string;
  qualityCheck: QualityCheckReport;
}> {
  const { project, presetId, onProgress, signal } = params;
  const preset = RENDER_PRESETS.find((p) => p.id === presetId) ?? RENDER_PRESETS[0];
  const scenes: Scene[] = project.scenes;
  if (scenes.length === 0) {
    throw new Error('Cannot render project with zero scenes.');
  }

  const totalDurationSec = Math.max(
    2,
    scenes.reduce((acc, s) => acc + s.durationSec, 0)
  );
  const totalFrames = Math.max(12, Math.round(totalDurationSec * preset.fps));

  const versionNumber = studioDb.getNextExportVersion(project.id);
  const safeSlug = project.title.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'RicksClip';
  const filename = `${safeSlug}_v${versionNumber}_${preset.width}x${preset.height}.mp4`;

  const rendersDir = getProjectAssetDir(project.id, 'renders');
  const exportsDir = getProjectAssetDir(project.id, 'exports');
  const framesDir = path.join(rendersDir, `frames_v${versionNumber}`);
  fs.mkdirSync(framesDir, { recursive: true });

  const mp4Path = path.join(exportsDir, filename);
  const contactSheetName = `${safeSlug}_v${versionNumber}_contact_sheet.png`;
  const contactSheetPath = path.join(exportsDir, contactSheetName);
  const srtName = `${safeSlug}_v${versionNumber}.srt`;
  const srtPath = path.join(exportsDir, srtName);
  const assPath = path.join(rendersDir, `subs_v${versionNumber}.ass`);

  fs.writeFileSync(srtPath, generateSrtFromScenes(scenes, Boolean(params.useRomanSubtitles)), 'utf-8');
  fs.writeFileSync(assPath, generateAssFromScenes(scenes, preset.width, preset.height, Boolean(params.useRomanSubtitles)), 'utf-8');

  onProgress?.(5, 'Synthesizing audio mix & SFX cues', Math.round(totalFrames / 8));
  const audioMixPath = await buildProjectAudioMix(project, rendersDir, versionNumber, totalDurationSec);

  const exportId = `exp-${Date.now()}`;
  const videoUrl = `/api/exports/${exportId}/stream`;
  const contactSheetUrl = `/api/projects/${project.id}/assets/exports/${contactSheetName}`;
  const srtUrl = `/api/projects/${project.id}/assets/exports/${srtName}`;

  studioDb.upsertExport({
    id: exportId,
    projectId: project.id,
    projectTitle: project.title,
    versionNumber,
    filename,
    format: preset.aspectRatio === '9:16' ? 'MP4 (Shorts 9:16)' : 'MP4 (H.264 1080p)',
    resolution: `${preset.width} × ${preset.height} • ${preset.fps}fps`,
    sizeMb: 0,
    durationSec: totalDurationSec,
    diskPath: mp4Path,
    videoUrl,
    contactSheetUrl,
    srtUrl,
    status: 'Processing',
    createdAt: new Date().toISOString(),
  });

  const browser = await chromium.launch({
    executablePath: CHROMIUM_EXECUTABLE,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  });

  try {
    const context = await browser.newContext({
      viewport: { width: preset.width, height: preset.height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:3000/?renderMode=1', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => Boolean(window.__ricksRenderReady), { timeout: 25000 });
    await page.evaluate(
      ({ w, h }) => {
        window.__ricksInitStage?.(w, h);
      },
      { w: preset.width, h: preset.height }
    );

    const startWallMs = Date.now();
    for (let f = 0; f < totalFrames; f += 1) {
      if (signal?.aborted) {
        throw new Error('Render cancelled by user.');
      }
      const timeSec = f / preset.fps;
      const mouthLevel = 0.25 + Math.abs(Math.sin(timeSec * 11.4)) * 0.65;
      const dataUrl = await page.evaluate(
        ({ sList, t, w, h, m }) => window.__ricksRenderFrame!(sList, t, w, h, m),
        { sList: scenes, t: timeSec, w: preset.width, h: preset.height, m: mouthLevel }
      );
      const base64 = dataUrl.split(',')[1];
      const framePath = path.join(framesDir, `frame_${String(f).padStart(6, '0')}.jpg`);
      fs.writeFileSync(framePath, Buffer.from(base64, 'base64'));

      if (f % Math.max(1, Math.floor(preset.fps / 2)) === 0 || f === totalFrames - 1) {
        const pct = 10 + Math.round(((f + 1) / totalFrames) * 72);
        const elapsedSec = (Date.now() - startWallMs) / 1000;
        const rate = (f + 1) / Math.max(0.2, elapsedSec);
        const eta = Math.max(1, Math.round((totalFrames - f - 1) / Math.max(0.5, rate)));
        onProgress?.(pct, `Rendering frame ${f + 1}/${totalFrames} (${preset.width}×${preset.height})`, eta);
      }
    }
  } finally {
    await browser.close();
  }

  onProgress?.(85, 'Encoding MP4 with H.264, AAC audio & ASS captions', 5);
  const escapedAss = assPath.replace(/\\/g, '/').replace(/:/g, '\\:');
  await execFileAsync('ffmpeg', [
    '-y',
    '-framerate',
    String(preset.fps),
    '-i',
    path.join(framesDir, 'frame_%06d.jpg'),
    '-i',
    audioMixPath,
    '-vf',
    `ass=${escapedAss}`,
    '-c:v',
    'libx264',
    '-preset',
    'fast',
    '-crf',
    '20',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-shortest',
    '-movflags',
    '+faststart',
    mp4Path,
  ]);

  onProgress?.(94, 'Running FFprobe quality checks & generating 4×3 contact sheet', 2);
  const qc = await runQualityCheck(mp4Path, contactSheetPath, exportId, project.id, contactSheetUrl);
  const stat = fs.statSync(mp4Path);
  const sizeMb = Number((stat.size / (1024 * 1024)).toFixed(2));

  studioDb.upsertExport({
    id: exportId,
    projectId: project.id,
    projectTitle: project.title,
    versionNumber,
    filename,
    format: preset.aspectRatio === '9:16' ? 'MP4 (Shorts 9:16)' : 'MP4 (H.264 1080p)',
    resolution: `${preset.width} × ${preset.height} • ${preset.fps}fps`,
    sizeMb,
    durationSec: qc.videoDurationSec || totalDurationSec,
    diskPath: mp4Path,
    videoUrl,
    contactSheetUrl,
    srtUrl,
    status: 'Ready',
    createdAt: new Date().toISOString(),
  });

  try {
    fs.rmSync(framesDir, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors
  }

  onProgress?.(100, `Export ${filename} ready`, 0);

  return {
    exportId,
    versionNumber,
    mp4Path,
    filename,
    sizeMb,
    durationSec: qc.videoDurationSec || totalDurationSec,
    videoUrl,
    contactSheetUrl,
    srtUrl,
    qualityCheck: qc,
  };
}
