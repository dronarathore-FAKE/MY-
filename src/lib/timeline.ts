export type StudioSection =
  | 'overview'
  | 'projects'
  | 'research'
  | 'script'
  | 'voice'
  | 'editor'
  | 'queue'
  | 'exports'
  | 'settings';

export type CameraMovement = 'Camera pan left' | 'Zoom in slow' | 'Dolly tracking';

export type AIModelId =
  | 'RicksClips-V2-Ultra (Cinematic)'
  | 'RicksClips-V2-Fast'
  | 'Veo-3-Cinema'
  | 'RicksClips-V1-Legacy';

export type VoiceOption =
  | 'Arthur (Deep Narrative, 1.05x)'
  | 'Elena (Documentary Warm, 1.0x)'
  | 'Marcus (Broadcast, 1.0x)'
  | 'Nova (Studio Clear, 1.1x)';

export interface Scene {
  id: string;
  number: string; // e.g. "01", "04"
  title: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  thumbnailUrl: string;
  model: AIModelId;
  visualPrompt: string;
  cameraMovement: CameraMovement;
  voice: VoiceOption;
  narrationText: string;
  subtitleText: string;
  status: 'Active' | 'Synced' | 'Synthesizing' | 'Queued';
  revision: number;
  audioSyncedAt?: string;
}

export interface ProjectSummary {
  id: string;
  title: string;
  workspace: string;
  resolution: string;
  fps: number;
  aspectRatio: string;
  totalDurationSec: number;
  sceneCount: number;
  updatedAt: string;
  thumbnailUrl: string;
  status: 'In Production' | 'Rendering' | 'Exported' | 'Draft';
}

export interface ProjectDetail extends ProjectSummary {
  backgroundMusic: {
    filename: string;
    durationSec: number;
    volume: number;
  };
  researchNotes: Array<{
    id: string;
    topic: string;
    source: string;
    summary: string;
    confidence: string;
  }>;
  scenes: Scene[];
}

export interface StudioJob {
  id: string;
  projectId: string;
  sceneId?: string;
  type: 'synthesis' | 'render' | 'export' | 'audio-sync';
  title: string; // e.g. "Scene 04 Synthesis"
  taskDetail: string; // e.g. "Rendering Scene 04"
  nextTask: string; // e.g. "Syncing audio track scene 05"
  progress: number; // 0..100
  etaSeconds: number;
  status: 'queued' | 'running' | 'completed' | 'failed';
  createdAt: string;
  completedAt?: string;
  dismissed?: boolean;
}

export interface ExportArtifact {
  id: string;
  projectId: string;
  projectTitle: string;
  filename: string;
  format: 'MP4 (4K H.265)' | 'ProRes 422 HQ' | 'WebM VP9' | 'Project Manifest JSON';
  resolution: string;
  sizeMb: number;
  durationSec: number;
  createdAt: string;
  status: 'Ready' | 'Processing';
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  kind: 'info' | 'success' | 'job';
}

export function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

/**
 * Formats seconds into MM:SS:FF (24fps by default), matching studio timecode displays
 * e.g. 34.5 -> "00:34:12", 135 -> "02:15:00"
 */
export function formatTimecodeFrames(seconds: number, fps = 24): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalFrames = Math.round(safe * fps);
  const frames = totalFrames % fps;
  const totalWholeSeconds = Math.floor(totalFrames / fps);
  const mins = Math.floor(totalWholeSeconds / 60);
  const secs = totalWholeSeconds % 60;
  return `${pad2(mins)}:${pad2(secs)}:${pad2(frames)}`;
}

/**
 * Formats seconds into MM:SS for timeline ruler and clip labels
 * e.g. 28 -> "00:28", 72 -> "01:12"
 */
export function formatTimeMMSS(seconds: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${pad2(mins)}:${pad2(secs)}`;
}

/**
 * Recalculates contiguous startSec and endSec across ordered scenes based on durationSec.
 */
export function recalculateSceneTimestamps(scenes: Scene[]): Scene[] {
  let cursor = 0;
  return scenes.map((scene) => {
    const duration = Math.max(2, Math.round(scene.durationSec));
    const startSec = cursor;
    const endSec = cursor + duration;
    cursor = endSec;
    return {
      ...scene,
      durationSec: duration,
      startSec,
      endSec,
    };
  });
}

/**
 * Finds the scene active at a given playback timestamp in seconds.
 */
export function findSceneAtTime(scenes: Scene[], timeSec: number): Scene | undefined {
  if (scenes.length === 0) return undefined;
  const clamped = Math.max(0, timeSec);
  const exact = scenes.find((s) => clamped >= s.startSec && clamped < s.endSec);
  if (exact) return exact;
  if (clamped >= scenes[scenes.length - 1].endSec) {
    return scenes[scenes.length - 1];
  }
  return scenes[0];
}

/**
 * Converts timeline seconds to pixel offset given zoom percentage (50..250, default 100).
 * At zoom 100, 10 seconds = 128px (so 01:20 = 1024px fitting neatly across desktop timeline).
 */
export function timeToPx(seconds: number, zoomPercent: number): number {
  const pxPerSecond = 12.8 * (Math.max(50, Math.min(250, zoomPercent)) / 100);
  return Math.max(0, seconds) * pxPerSecond;
}

export function pxToTime(px: number, zoomPercent: number): number {
  const pxPerSecond = 12.8 * (Math.max(50, Math.min(250, zoomPercent)) / 100);
  return Math.max(0, px / pxPerSecond);
}

/**
 * Filters scenes by search query across number, title, prompt, narration, and subtitle.
 */
export function filterScenes(scenes: Scene[], query: string): Scene[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return scenes;
  return scenes.filter((scene) => {
    const haystack = [
      `scene ${scene.number}`,
      scene.title,
      scene.visualPrompt,
      scene.narrationText,
      scene.subtitleText,
      scene.model,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalized);
  });
}

/**
 * Generates deterministic normalized bar heights (0.18 .. 1.0) for audio waveforms.
 */
export function generateDeterministicWaveform(seedText: string, count: number): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i += 1) {
    hash ^= i + 0x9e3779b9;
    hash = Math.imul(hash, 0x85ebca6b);
    const raw = ((hash >>> 0) % 1000) / 1000;
    const envelope = Math.sin(((i + 0.5) / count) * Math.PI) * 0.35 + 0.65;
    const value = Math.min(1, Math.max(0.16, raw * 0.72 * envelope + 0.18));
    bars.push(Number(value.toFixed(3)));
  }
  return bars;
}
