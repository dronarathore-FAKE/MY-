export type StudioSection =
  | 'overview'
  | 'projects'
  | 'research'
  | 'script'
  | 'voice'
  | 'audio-to-video'
  | 'editor'
  | 'queue'
  | 'exports'
  | 'settings';

export type VideoFormatType = 'short' | 'long';

export interface FormatRule {
  id: VideoFormatType;
  label: string;
  shortLabel: string;
  minDurationSec: number;
  defaultDurationSec: number;
  defaultPreset: RenderPresetId;
  aspectRatio: '9:16' | '16:9';
  durationOptions: Array<{ value: number; label: string }>;
}

export const FORMAT_RULES: Record<VideoFormatType, FormatRule> = {
  short: {
    id: 'short',
    label: 'Short (Vertical 9:16 • min 60s)',
    shortLabel: 'Short (min 60s)',
    minDurationSec: 60,
    defaultDurationSec: 60,
    defaultPreset: 'draft-720x1280',
    aspectRatio: '9:16',
    durationOptions: [
      { value: 60, label: '60s (1 min • Short Min)' },
      { value: 75, label: '75s (1m 15s)' },
      { value: 90, label: '90s (1m 30s)' },
      { value: 120, label: '120s (2 min)' },
    ],
  },
  long: {
    id: 'long',
    label: 'Long Video (Landscape 16:9 • min 5 min)',
    shortLabel: 'Long (min 5 min)',
    minDurationSec: 300,
    defaultDurationSec: 300,
    defaultPreset: 'draft-1280x720',
    aspectRatio: '16:9',
    durationOptions: [
      { value: 300, label: '5 min (300s • Long Min)' },
      { value: 420, label: '7 min (420s)' },
      { value: 600, label: '10 min (600s)' },
      { value: 900, label: '15 min (900s)' },
    ],
  },
};

export function validateFormatDuration(
  format: VideoFormatType,
  durationSec: number
): { meetsMinimum: boolean; minRequiredSec: number; deficitSec: number; message: string } {
  const rule = FORMAT_RULES[format];
  const safeDur = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  const meetsMinimum = safeDur >= rule.minDurationSec;
  const deficitSec = Math.max(0, Math.ceil(rule.minDurationSec - safeDur));
  if (meetsMinimum) {
    return {
      meetsMinimum: true,
      minRequiredSec: rule.minDurationSec,
      deficitSec: 0,
      message:
        format === 'short'
          ? `Meets Short minimum (60s+).`
          : `Meets Long Video minimum (5 min / 300s+).`,
    };
  }
  return {
    meetsMinimum: false,
    minRequiredSec: rule.minDurationSec,
    deficitSec,
    message:
      format === 'short'
        ? `Audio is ${Math.round(safeDur)}s — Shorts require min 60s (${deficitSec}s short).`
        : `Audio is ${Math.round(safeDur)}s — Long Videos require min 5 min / 300s (${deficitSec}s short).`,
  };
}

export type CameraMovement = 'Camera pan left' | 'Zoom in slow' | 'Dolly tracking';
export type CameraFraming = 'Wide' | 'Medium' | 'Close-Up';
export type LightingPreset = 'Lite' | 'Full';
export type CharacterAction = 'talk' | 'walk' | 'carry' | 'grip' | 'gaze' | 'idle';
export type CharacterExpression = 'neutral' | 'curious' | 'excited' | 'serious' | 'surprised';
export type SfxCue = 'none' | 'whoosh' | 'pop' | 'chime' | 'footsteps' | 'ambient-hum';
export type ScriptLanguage = 'hinglish' | 'english';

export type RenderPresetId =
  | 'draft-720x1280'
  | 'shorts-1080x1920'
  | 'draft-1280x720'
  | 'landscape-1920x1080';

export interface RenderPreset {
  id: RenderPresetId;
  label: string;
  width: number;
  height: number;
  fps: number;
  aspectRatio: '9:16' | '16:9';
}

export const RENDER_PRESETS: RenderPreset[] = [
  { id: 'draft-720x1280', label: 'Shorts Draft (720×1280 • 15fps)', width: 720, height: 1280, fps: 15, aspectRatio: '9:16' },
  { id: 'shorts-1080x1920', label: 'Shorts Final (1080×1920 • 24fps)', width: 1080, height: 1920, fps: 24, aspectRatio: '9:16' },
  { id: 'draft-1280x720', label: 'Landscape Draft (1280×720 • 15fps)', width: 1280, height: 720, fps: 15, aspectRatio: '16:9' },
  { id: 'landscape-1920x1080', label: 'Landscape Final (1920×1080 • 24fps)', width: 1920, height: 1080, fps: 24, aspectRatio: '16:9' },
];

export type EnvironmentId =
  | 'indian-street'
  | 'grocery-store'
  | 'downtown-1930s'
  | 'mars-outpost'
  | 'science-lab';

export const ENVIRONMENT_OPTIONS: Array<{ id: EnvironmentId; label: string; description: string }> = [
  { id: 'indian-street', label: 'Indian Street & Chai Stall (Azamgarh)', description: 'Warm dusk lantern street, chai counter, market backdrop' },
  { id: 'grocery-store', label: 'Neighborhood Bank & Store', description: 'Checkered floor, service counter, shelves, interior lamps' },
  { id: 'downtown-1930s', label: '1930s Historic Downtown', description: 'Brick facades, vintage streetlamps, wet asphalt' },
  { id: 'mars-outpost', label: 'Mars Colony Outpost', description: 'Red regolith plains, geodesic dome, rover silhouette' },
  { id: 'science-lab', label: 'Curiosity Research Lab', description: 'Clean blueprint desk, chalkboard, volumetric rim lights' },
];

export interface CharacterDefinition {
  id: string;
  name: string;
  role: string;
  outfitColor: string;
  accentColor: string;
  hat: 'none' | 'cap' | 'gandhi-cap' | 'helmet' | 'beanie' | 'fedora' | 'headband' | 'turban';
  glasses: boolean;
  prop: 'none' | 'mic' | 'clip' | 'folder' | 'magnifying' | 'coffee' | 'wrench';
}

export const CHARACTER_LIBRARY: CharacterDefinition[] = [
  { id: 'arjun-narrator', name: 'Arjun', role: 'Lead Curiosity Host', outfitColor: '#7C3AED', accentColor: '#DDD6FE', hat: 'none', glasses: true, prop: 'mic' },
  { id: 'lal-bihari', name: 'Lal Bihari Mritak', role: 'Azamgarh Petitioner', outfitColor: '#D97706', accentColor: '#FEF3C7', hat: 'gandhi-cap', glasses: false, prop: 'folder' },
  { id: 'clerk-sharma', name: 'Clerk Sharma', role: 'Registry Officer', outfitColor: '#334155', accentColor: '#CBD5E1', hat: 'none', glasses: true, prop: 'folder' },
  { id: 'chai-wala', name: 'Raju Chaiwala', role: 'Tea Stall Owner', outfitColor: '#B45309', accentColor: '#FDE68A', hat: 'headband', glasses: false, prop: 'coffee' },
  { id: 'detective-noir', name: 'Inspector Rao', role: '1930s Investigator', outfitColor: '#3F3F46', accentColor: '#E4E4E7', hat: 'fedora', glasses: false, prop: 'magnifying' },
  { id: 'astronaut-maya', name: 'Commander Maya', role: 'Mars Habitat Lead', outfitColor: '#E2E8F0', accentColor: '#38BDF8', hat: 'helmet', glasses: false, prop: 'wrench' },
  { id: 'prof-verma', name: 'Prof. Verma', role: 'Physics Explainer', outfitColor: '#0F766E', accentColor: '#99F6E4', hat: 'none', glasses: true, prop: 'clip' },
  { id: 'student-kabir', name: 'Kabir', role: 'Curious Student', outfitColor: '#2563EB', accentColor: '#BFDBFE', hat: 'cap', glasses: false, prop: 'none' },
  { id: 'journalist-meera', name: 'Meera', role: 'Field Reporter', outfitColor: '#DC2626', accentColor: '#FECACA', hat: 'none', glasses: false, prop: 'mic' },
  { id: 'bank-manager', name: 'Manager Verma', role: 'Branch Manager', outfitColor: '#1E293B', accentColor: '#94A3B8', hat: 'none', glasses: true, prop: 'folder' },
  { id: 'shopkeeper-hari', name: 'Hari Grocer', role: 'Store Owner', outfitColor: '#15803D', accentColor: '#BBF7D0', hat: 'cap', glasses: false, prop: 'clip' },
  { id: 'astro-rick', name: 'Engineer Rick', role: 'Telemetry Specialist', outfitColor: '#4F46E5', accentColor: '#C7D2FE', hat: 'beanie', glasses: true, prop: 'wrench' },
  { id: 'advocate-singh', name: 'Advocate Singh', role: 'Court Lawyer', outfitColor: '#18181B', accentColor: '#F4F4F5', hat: 'none', glasses: true, prop: 'folder' },
  { id: 'villager-ram', name: 'Ram Prasad', role: 'Village Elder', outfitColor: '#78350F', accentColor: '#FDE68A', hat: 'turban', glasses: false, prop: 'none' },
  { id: 'coder-zoya', name: 'Zoya', role: 'Systems Architect', outfitColor: '#9333EA', accentColor: '#F3E8FF', hat: 'beanie', glasses: true, prop: 'coffee' },
  { id: 'driver-vikram', name: 'Vikram', role: 'Courier Rider', outfitColor: '#EA580C', accentColor: '#FED7AA', hat: 'helmet', glasses: false, prop: 'none' },
  { id: 'scientist-lin', name: 'Dr. Lin', role: 'Biotech Researcher', outfitColor: '#0284C7', accentColor: '#BAE6FD', hat: 'none', glasses: true, prop: 'magnifying' },
  { id: 'historian-tara', name: 'Tara', role: 'Archivist', outfitColor: '#BE185D', accentColor: '#FBCFE8', hat: 'none', glasses: true, prop: 'folder' },
  { id: 'guard-mohan', name: 'Guard Mohan', role: 'Security Watchman', outfitColor: '#1D4ED8', accentColor: '#93C5FD', hat: 'cap', glasses: false, prop: 'none' },
  { id: 'chef-anita', name: 'Chef Anita', role: 'Street Food Host', outfitColor: '#E11D48', accentColor: '#FFE4E6', hat: 'headband', glasses: false, prop: 'coffee' },
];

export type AIModelId =
  | 'RicksClips-V2-Ultra (Cinematic)'
  | 'RicksClips-V2-Fast'
  | 'Veo-3-Cinema'
  | 'RicksClips-V1-Legacy';

export type VoiceOption =
  | 'Kore (Hinglish Storyteller, 1.0x)'
  | 'Puck (Energetic Host, 1.05x)'
  | 'Arthur (Deep Narrative, 1.05x)'
  | 'Elena (Documentary Warm, 1.0x)'
  | 'Marcus (Broadcast, 1.0x)';

export interface Scene {
  id: string;
  number: string;
  title: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  thumbnailUrl: string;
  model: AIModelId;
  visualPrompt: string;
  cameraMovement: CameraMovement;
  cameraFraming?: CameraFraming;
  lightingPreset?: LightingPreset;
  renderMode?: '3d' | 'image';
  characterId?: string;
  secondaryCharacterId?: string;
  environmentId?: EnvironmentId;
  action?: CharacterAction;
  expression?: CharacterExpression;
  sfxCue?: SfxCue;
  voice: VoiceOption;
  narrationText: string;
  subtitleText: string;
  romanSubtitleText?: string;
  audioAssetId?: string;
  audioUrl?: string;
  status: 'Active' | 'Synced' | 'Synthesizing' | 'Queued';
  revision: number;
  audioSyncedAt?: string;
}

export interface ResearchIdea {
  id: string;
  category: 'Real Story' | 'What If' | 'Why' | 'How';
  title: string;
  coreConcept: string;
  openingHook: string;
  viralScore: number;
  whyItWorks: string;
  isTop5: boolean;
  top5Rank?: number;
  selected?: boolean;
}

export interface ResearchSession {
  id: string;
  projectId: string;
  query: string;
  notes?: string;
  ideas: ResearchIdea[];
  sources: Array<{ title?: string; url: string }>;
  selectedIdeaId?: string;
  createdAt: string;
}

export interface ScriptVersion {
  id: string;
  projectId: string;
  language: ScriptLanguage;
  targetDurationSec: number;
  hookLine: string;
  finalScript: string;
  estimatedDurationSec: number;
  wordCount: number;
  approved: boolean;
  createdAt: string;
}

export interface AudioAsset {
  id: string;
  projectId: string;
  sceneId?: string;
  label: string;
  sourceType: 'tts' | 'upload' | 'cleanup';
  voice?: string;
  language: ScriptLanguage;
  speed?: number;
  volume?: number;
  filename: string;
  fileUrl: string;
  durationSec: number;
  sampleRate: number;
  channels: number;
  isMaster: boolean;
  transcriptText?: string;
  romanTranscriptText?: string;
  cleanedFromId?: string;
  cleanupMetrics?: {
    silenceCount: number;
    shortenedSilences: number;
    beforeLufs: number;
    afterLufs: number;
    beforeTruePeakDb: number;
    afterTruePeakDb: number;
    mp3Url: string;
  };
  createdAt: string;
}

export interface QualityCheckReport {
  id: string;
  exportId: string;
  projectId: string;
  passed: boolean;
  videoCodec: string;
  audioCodec: string;
  width: number;
  height: number;
  fps: number;
  videoDurationSec: number;
  audioDurationSec: number;
  avDeltaSec: number;
  meanVolumeDb: number;
  maxVolumeDb: number;
  blackFrameRatio: number;
  contactSheetUrl?: string;
  notes: string[];
  checkedAt: string;
}

export interface AgentLogEntry {
  id: string;
  timestamp: string;
  step: string;
  message: string;
  level: 'info' | 'success' | 'warning' | 'error';
}

export interface AutonomousAgentState {
  projectId: string;
  status:
    | 'idle'
    | 'researching'
    | 'awaiting_topic_approval'
    | 'writing_script'
    | 'awaiting_script_approval'
    | 'planning_scenes'
    | 'generating_voice'
    | 'rendering_video'
    | 'quality_checking'
    | 'paused'
    | 'completed'
    | 'cancelled'
    | 'failed';
  autoMode: boolean;
  currentStepLabel: string;
  progress: number;
  topicQuery: string;
  language: ScriptLanguage;
  renderPreset: RenderPresetId;
  lightingPreset: LightingPreset;
  voice: VoiceOption;
  logs: AgentLogEntry[];
  errorMessage?: string;
  updatedAt: string;
}

export interface ProjectSummary {
  id: string;
  title: string;
  topicBrief?: string;
  workspace: string;
  resolution: string;
  fps: number;
  aspectRatio: string;
  totalDurationSec: number;
  sceneCount: number;
  updatedAt: string;
  thumbnailUrl: string;
  status: 'In Production' | 'Rendering' | 'Exported' | 'Draft';
  isDemo?: boolean;
  language?: ScriptLanguage;
  videoFormat?: VideoFormatType;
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
  latestResearch?: ResearchSession;
  scripts?: ScriptVersion[];
  audioAssets?: AudioAsset[];
  agentState?: AutonomousAgentState;
}

export interface StudioJob {
  id: string;
  projectId: string;
  sceneId?: string;
  type: 'synthesis' | 'render' | 'export' | 'audio-sync' | 'research' | 'agent';
  title: string;
  taskDetail: string;
  nextTask: string;
  progress: number;
  etaSeconds: number;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
  dismissed?: boolean;
}

export interface ExportArtifact {
  id: string;
  projectId: string;
  projectTitle: string;
  versionNumber: number;
  filename: string;
  format: 'MP4 (Shorts 9:16)' | 'MP4 (H.264 1080p)' | 'MP4 (4K H.265)' | 'ProRes 422 HQ' | 'WebM VP9' | 'Project Manifest JSON';
  resolution: string;
  sizeMb: number;
  durationSec: number;
  videoUrl?: string;
  contactSheetUrl?: string;
  srtUrl?: string;
  qualityCheck?: QualityCheckReport;
  createdAt: string;
  status: 'Ready' | 'Processing' | 'Failed';
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  kind: 'info' | 'success' | 'job' | 'error';
}

export function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function formatTimecodeFrames(seconds: number, fps = 24): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalFrames = Math.round(safe * fps);
  const frames = totalFrames % fps;
  const totalWholeSeconds = Math.floor(totalFrames / fps);
  const mins = Math.floor(totalWholeSeconds / 60);
  const secs = totalWholeSeconds % 60;
  return `${pad2(mins)}:${pad2(secs)}:${pad2(frames)}`;
}

export function formatTimeMMSS(seconds: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${pad2(mins)}:${pad2(secs)}`;
}

export function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)},${String(Math.min(999, ms)).padStart(3, '0')}`;
}

export function formatAssTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const cs = Math.min(99, Math.round((safe - Math.floor(safe)) * 100));
  return `${hrs}:${pad2(mins)}:${pad2(secs)}.${pad2(cs)}`;
}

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

export function timeToPx(seconds: number, zoomPercent: number): number {
  const pxPerSecond = 12.8 * (Math.max(50, Math.min(250, zoomPercent)) / 100);
  return Math.max(0, seconds) * pxPerSecond;
}

export function pxToTime(px: number, zoomPercent: number): number {
  const pxPerSecond = 12.8 * (Math.max(50, Math.min(250, zoomPercent)) / 100);
  return Math.max(0, px / pxPerSecond);
}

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

export function estimateReadingDurationSec(script: string, wordsPerMinute = 145): {
  wordCount: number;
  estimatedDurationSec: number;
} {
  const words = script
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  const wordCount = words.length;
  const estimatedDurationSec = Math.max(5, Math.round((wordCount / wordsPerMinute) * 60));
  return { wordCount, estimatedDurationSec };
}

export function generateSrtFromScenes(scenes: Scene[], preferRoman = false): string {
  const lines: string[] = [];
  scenes.forEach((s, idx) => {
    const text = (preferRoman && s.romanSubtitleText ? s.romanSubtitleText : s.subtitleText || s.narrationText).trim();
    if (!text) return;
    lines.push(String(idx + 1));
    lines.push(`${formatSrtTime(s.startSec)} --> ${formatSrtTime(s.endSec)}`);
    lines.push(text);
    lines.push('');
  });
  return lines.join('\n');
}

export function generateAssFromScenes(
  scenes: Scene[],
  width: number,
  height: number,
  preferRoman = false
): string {
  const fontSize = Math.round(Math.min(width, height) * 0.044);
  const marginV = Math.round(height * 0.11);
  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,DejaVu Sans,${fontSize},&H00FFFFFF,&H0000FFFF,&H00121318,&H90000000,-1,0,0,0,100,100,0,0,1,3,1,2,48,48,${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`;

  const events = scenes
    .map((s) => {
      const raw = (preferRoman && s.romanSubtitleText ? s.romanSubtitleText : s.subtitleText || s.narrationText).trim();
      if (!raw) return null;
      const safeText = raw.replace(/\r?\n/g, '\\N');
      return `Dialogue: 0,${formatAssTime(s.startSec)},${formatAssTime(s.endSec)},Default,,0,0,0,,${safeText}`;
    })
    .filter((v): v is string => Boolean(v));

  return `${header}\n${events.join('\n')}\n`;
}
