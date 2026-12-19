import { execFile } from 'child_process';
import fs from 'fs';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export interface AudioProbeInfo {
  durationSec: number;
  sampleRate: number;
  channels: number;
  codecName: string;
}

export interface SilenceSpan {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface LoudnessStats {
  integratedLufs: number;
  truePeakDb: number;
  lra: number;
  thresholdDb: number;
  offsetDb: number;
}

export interface VoiceCleanupOptions {
  noiseThresholdDb?: number;
  minPauseSec?: number;
  targetPauseSec?: number;
  targetLufs?: number;
  truePeakLimitDb?: number;
}

export interface VoiceCleanupResult {
  beforeProbe: AudioProbeInfo;
  afterProbe: AudioProbeInfo;
  beforeLoudness: LoudnessStats;
  afterLoudness: LoudnessStats;
  silenceSpans: SilenceSpan[];
  shortenedSilences: number;
  cleanedWavPath: string;
  cleanedMp3Path: string;
}

export function parseSilenceDetectLog(stderr: string, totalDurationSec: number): SilenceSpan[] {
  const spans: SilenceSpan[] = [];
  let pendingStart: number | null = null;
  for (const line of stderr.split(/\r?\n/)) {
    const startMatch = line.match(/silence_start:\s*([0-9.+-]+)/);
    if (startMatch) {
      pendingStart = Number(startMatch[1]);
      continue;
    }
    const endMatch = line.match(/silence_end:\s*([0-9.+-]+)\s*\|\s*silence_duration:\s*([0-9.+-]+)/);
    if (endMatch) {
      const endSec = Number(endMatch[1]);
      const dur = Number(endMatch[2]);
      const startSec = pendingStart !== null ? pendingStart : Math.max(0, endSec - dur);
      spans.push({ startSec, endSec, durationSec: dur });
      pendingStart = null;
    }
  }
  if (pendingStart !== null && totalDurationSec > pendingStart) {
    spans.push({
      startSec: pendingStart,
      endSec: totalDurationSec,
      durationSec: Number((totalDurationSec - pendingStart).toFixed(3)),
    });
  }
  return spans;
}

export function parseLoudnormJson(stderr: string): LoudnessStats {
  const matches = [...stderr.matchAll(/\{[\s\S]*?"input_i"[\s\S]*?\}/g)];
  if (matches.length === 0) {
    return { integratedLufs: -18, truePeakDb: -2, lra: 6, thresholdDb: -28, offsetDb: 0 };
  }
  const parsed = JSON.parse(matches[matches.length - 1][0]) as Record<string, string>;
  return {
    integratedLufs: Number(parsed.input_i ?? -18),
    truePeakDb: Number(parsed.input_tp ?? -2),
    lra: Number(parsed.input_lra ?? 6),
    thresholdDb: Number(parsed.input_thresh ?? -28),
    offsetDb: Number(parsed.target_offset ?? 0),
  };
}

export function computePauseShortenedSegments(
  totalDurationSec: number,
  silences: SilenceSpan[],
  targetPauseSec: number
): Array<{ start: number; end: number }> {
  const sorted = [...silences].sort((a, b) => a.startSec - b.startSec);
  const keepSegments: Array<{ start: number; end: number }> = [];
  let cursor = 0;

  for (const s of sorted) {
    const segStart = Math.max(0, s.startSec);
    const segEnd = Math.min(totalDurationSec, s.endSec);
    if (segEnd - segStart > targetPauseSec + 0.04) {
      const halfKeep = targetPauseSec / 2;
      const cutStart = segStart + halfKeep;
      const cutEnd = segEnd - halfKeep;
      if (cutStart > cursor + 0.02) {
        keepSegments.push({ start: Number(cursor.toFixed(3)), end: Number(cutStart.toFixed(3)) });
      }
      cursor = cutEnd;
    }
  }
  if (totalDurationSec > cursor + 0.02) {
    keepSegments.push({ start: Number(cursor.toFixed(3)), end: Number(totalDurationSec.toFixed(3)) });
  }
  return keepSegments.length > 0 ? keepSegments : [{ start: 0, end: Number(totalDurationSec.toFixed(3)) }];
}

export async function probeAudioFile(filePath: string): Promise<AudioProbeInfo> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'error',
    '-select_streams',
    'a:0',
    '-show_entries',
    'stream=codec_name,sample_rate,channels,duration:format=duration',
    '-of',
    'json',
    filePath,
  ]);
  const info = JSON.parse(stdout) as {
    streams?: Array<{ codec_name?: string; sample_rate?: string; channels?: number; duration?: string }>;
    format?: { duration?: string };
  };
  const st = info.streams?.[0];
  return {
    durationSec: Number(Number(st?.duration ?? info.format?.duration ?? 0).toFixed(3)),
    sampleRate: Number(st?.sample_rate ?? 48000),
    channels: Number(st?.channels ?? 1),
    codecName: st?.codec_name ?? 'pcm_s16le',
  };
}

export async function detectSilences(
  filePath: string,
  totalDurationSec: number,
  noiseThresholdDb = -35,
  minPauseSec = 0.3
): Promise<SilenceSpan[]> {
  const { stderr } = await execFileAsync('ffmpeg', [
    '-i',
    filePath,
    '-af',
    `silencedetect=noise=${noiseThresholdDb}dB:d=${minPauseSec}`,
    '-f',
    'null',
    '-',
  ]);
  return parseSilenceDetectLog(stderr, totalDurationSec);
}

export async function measureLoudness(filePath: string, targetLufs = -16, truePeakLimitDb = -1.2): Promise<LoudnessStats> {
  const { stderr } = await execFileAsync('ffmpeg', [
    '-i',
    filePath,
    '-af',
    `loudnorm=I=${targetLufs}:TP=${truePeakLimitDb}:LRA=11:print_format=json`,
    '-f',
    'null',
    '-',
  ]);
  return parseLoudnormJson(stderr);
}

export async function cleanVoiceoverAudio(
  inputPath: string,
  cleanedWavPath: string,
  cleanedMp3Path: string,
  options: VoiceCleanupOptions = {}
): Promise<VoiceCleanupResult> {
  const noiseDb = options.noiseThresholdDb ?? -35;
  const minPause = options.minPauseSec ?? 0.3;
  const targetPause = options.targetPauseSec ?? 0.22;
  const targetLufs = options.targetLufs ?? -16;
  const tpLimit = options.truePeakLimitDb ?? -1.2;

  const beforeProbe = await probeAudioFile(inputPath);
  const beforeLoudness = await measureLoudness(inputPath, targetLufs, tpLimit);
  const silenceSpans = await detectSilences(inputPath, beforeProbe.durationSec, noiseDb, minPause);
  const keepSegments = computePauseShortenedSegments(beforeProbe.durationSec, silenceSpans, targetPause);

  const trimmedTemp = `${cleanedWavPath}.trimmed.wav`;
  try {
    if (keepSegments.length > 1 || (keepSegments.length === 1 && keepSegments[0].end - keepSegments[0].start < beforeProbe.durationSec - 0.05)) {
      const filters = keepSegments
        .map((seg, i) => `[0:a]atrim=start=${seg.start}:end=${seg.end},asetpts=PTS-STARTPTS[s${i}]`)
        .join(';');
      const concatInputs = keepSegments.map((_, i) => `[s${i}]`).join('');
      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        inputPath,
        '-filter_complex',
        `${filters};${concatInputs}concat=n=${keepSegments.length}:v=0:a=1[outa]`,
        '-map',
        '[outa]',
        trimmedTemp,
      ]);
    } else {
      fs.copyFileSync(inputPath, trimmedTemp);
    }

    const pass1 = await measureLoudness(trimmedTemp, targetLufs, tpLimit);
    const linearFilter = `highpass=f=80,loudnorm=I=${targetLufs}:TP=${tpLimit}:LRA=11:measured_I=${pass1.integratedLufs}:measured_TP=${pass1.truePeakDb}:measured_LRA=${pass1.lra}:measured_thresh=${pass1.thresholdDb}:offset=${pass1.offsetDb}:linear=true,alimiter=limit=0.891`;

    await execFileAsync('ffmpeg', ['-y', '-i', trimmedTemp, '-af', linearFilter, '-ar', '48000', '-ac', '1', cleanedWavPath]);
    await execFileAsync('ffmpeg', ['-y', '-i', cleanedWavPath, '-codec:a', 'libmp3lame', '-b:a', '192k', cleanedMp3Path]);

    const afterProbe = await probeAudioFile(cleanedWavPath);
    const afterLoudness = await measureLoudness(cleanedWavPath, targetLufs, tpLimit);
    const shortenedSilences = silenceSpans.filter((s) => s.durationSec > targetPause + 0.04).length;

    return {
      beforeProbe,
      afterProbe,
      beforeLoudness,
      afterLoudness,
      silenceSpans,
      shortenedSilences,
      cleanedWavPath,
      cleanedMp3Path,
    };
  } finally {
    if (fs.existsSync(trimmedTemp)) fs.unlinkSync(trimmedTemp);
  }
}
