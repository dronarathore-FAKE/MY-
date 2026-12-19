import fs from 'fs';
import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import { INITIAL_EXPORTS, INITIAL_PROJECT_DETAIL } from '../src/lib/seedData';
import {
  recalculateSceneTimestamps,
  type AudioAsset,
  type AutonomousAgentState,
  type ExportArtifact,
  type LightingPreset,
  type NotificationItem,
  type ProjectDetail,
  type ProjectSummary,
  type QualityCheckReport,
  type RenderPresetId,
  type ResearchSession,
  type Scene,
  type ScriptLanguage,
  type ScriptVersion,
  type StudioJob,
} from '../src/lib/timeline';

export const DATA_DIR = path.resolve(process.cwd(), '.data');
export const ASSETS_DIR = path.join(DATA_DIR, 'assets');
const DB_PATH = path.join(DATA_DIR, 'ricks-clips.sqlite');

fs.mkdirSync(ASSETS_DIR, { recursive: true });

const sqlite = new DatabaseSync(DB_PATH);
sqlite.exec('PRAGMA journal_mode = WAL;');
sqlite.exec('PRAGMA synchronous = NORMAL;');

sqlite.exec(`
CREATE TABLE IF NOT EXISTS studio_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  workspace TEXT NOT NULL,
  active_model TEXT NOT NULL,
  default_language TEXT NOT NULL DEFAULT 'hinglish',
  default_preset TEXT NOT NULL DEFAULT 'shorts-1080x1920',
  default_lighting TEXT NOT NULL DEFAULT 'Lite',
  storage_limit_gb REAL NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  topic_brief TEXT,
  workspace TEXT NOT NULL,
  resolution TEXT NOT NULL,
  fps INTEGER NOT NULL,
  aspect_ratio TEXT NOT NULL,
  total_duration_sec INTEGER NOT NULL,
  scene_count INTEGER NOT NULL,
  thumbnail_url TEXT NOT NULL,
  status TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0,
  language TEXT NOT NULL DEFAULT 'hinglish',
  background_music_json TEXT NOT NULL,
  research_notes_json TEXT NOT NULL,
  scenes_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS research_sessions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  query TEXT NOT NULL,
  notes TEXT,
  ideas_json TEXT NOT NULL,
  sources_json TEXT NOT NULL,
  selected_idea_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS script_versions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  language TEXT NOT NULL,
  target_duration_sec INTEGER NOT NULL,
  hook_line TEXT NOT NULL,
  final_script TEXT NOT NULL,
  estimated_duration_sec INTEGER NOT NULL,
  word_count INTEGER NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audio_assets (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  scene_id TEXT,
  label TEXT NOT NULL,
  source_type TEXT NOT NULL,
  voice TEXT,
  language TEXT NOT NULL,
  speed REAL DEFAULT 1,
  volume REAL DEFAULT 1,
  filename TEXT NOT NULL,
  file_url TEXT NOT NULL,
  disk_path TEXT NOT NULL,
  duration_sec REAL NOT NULL,
  sample_rate INTEGER NOT NULL,
  channels INTEGER NOT NULL,
  is_master INTEGER NOT NULL DEFAULT 0,
  transcript_text TEXT,
  roman_transcript_text TEXT,
  cleaned_from_id TEXT,
  cleanup_metrics_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  scene_id TEXT,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  task_detail TEXT NOT NULL,
  next_task TEXT NOT NULL,
  progress INTEGER NOT NULL,
  eta_seconds INTEGER NOT NULL,
  status TEXT NOT NULL,
  error_message TEXT,
  created_at TEXT NOT NULL,
  completed_at TEXT,
  dismissed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS exports (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  project_title TEXT NOT NULL,
  version_number INTEGER NOT NULL DEFAULT 1,
  filename TEXT NOT NULL,
  format TEXT NOT NULL,
  resolution TEXT NOT NULL,
  size_mb REAL NOT NULL,
  duration_sec REAL NOT NULL,
  disk_path TEXT,
  video_url TEXT,
  contact_sheet_url TEXT,
  srt_url TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quality_checks (
  id TEXT PRIMARY KEY,
  export_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  passed INTEGER NOT NULL,
  video_codec TEXT NOT NULL,
  audio_codec TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  fps INTEGER NOT NULL,
  video_duration_sec REAL NOT NULL,
  audio_duration_sec REAL NOT NULL,
  av_delta_sec REAL NOT NULL,
  mean_volume_db REAL NOT NULL,
  max_volume_db REAL NOT NULL,
  black_frame_ratio REAL NOT NULL,
  contact_sheet_url TEXT,
  notes_json TEXT NOT NULL,
  checked_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_states (
  project_id TEXT PRIMARY KEY,
  state_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`);

export function getProjectAssetDir(projectId: string, sub: 'audio' | 'renders' | 'exports'): string {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const dir = path.join(ASSETS_DIR, safeId, sub);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getDirectorySizeBytes(dirPath: string): number {
  let total = 0;
  try {
    if (!fs.existsSync(dirPath)) return 0;
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      const full = path.join(dirPath, entry.name);
      if (entry.isDirectory()) total += getDirectorySizeBytes(full);
      else if (entry.isFile()) total += fs.statSync(full).size;
    }
  } catch {
    // Ignore stat races
  }
  return total;
}

function seedIfNeeded(): void {
  const settingsCount = (sqlite.prepare('SELECT COUNT(*) as c FROM studio_settings').get() as { c: number }).c;
  if (settingsCount === 0) {
    sqlite
      .prepare(
        `INSERT INTO studio_settings (id, workspace, active_model, default_language, default_preset, default_lighting, storage_limit_gb)
         VALUES (1, ?, ?, ?, ?, ?, ?)`
      )
      .run('Personal Studio • V2', 'RicksClips-V2-Ultra', 'hinglish', 'shorts-1080x1920', 'Lite', 100);
  }

  const demoExists = sqlite.prepare('SELECT id FROM projects WHERE id = ?').get('mars-colony');
  if (!demoExists) {
    const p = INITIAL_PROJECT_DETAIL;
    sqlite
      .prepare(
        `INSERT INTO projects (
          id, title, topic_brief, workspace, resolution, fps, aspect_ratio,
          total_duration_sec, scene_count, thumbnail_url, status, is_demo, language,
          background_music_json, research_notes_json, scenes_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        p.id,
        p.title,
        'Visual Mars Colony production demo workspace',
        p.workspace,
        p.resolution,
        p.fps,
        p.aspectRatio,
        p.totalDurationSec,
        p.sceneCount,
        p.thumbnailUrl,
        p.status,
        1,
        'english',
        JSON.stringify(p.backgroundMusic),
        JSON.stringify(p.researchNotes),
        JSON.stringify(p.scenes),
        p.updatedAt
      );
  }

  const expCount = (sqlite.prepare('SELECT COUNT(*) as c FROM exports').get() as { c: number }).c;
  if (expCount === 0) {
    for (const exp of INITIAL_EXPORTS) {
      sqlite
        .prepare(
          `INSERT INTO exports (
            id, project_id, project_title, version_number, filename, format,
            resolution, size_mb, duration_sec, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          exp.id,
          exp.projectId,
          exp.projectTitle,
          exp.versionNumber,
          exp.filename,
          exp.format,
          exp.resolution,
          exp.sizeMb,
          exp.durationSec,
          exp.status,
          exp.createdAt
        );
    }
  }
}

seedIfNeeded();

export interface StudioSettingsData {
  workspace: string;
  activeModel: string;
  defaultLanguage: ScriptLanguage;
  defaultPreset: RenderPresetId;
  defaultLighting: LightingPreset;
  storageUsedGb: number;
  storageUsedMb: number;
  storageLimitGb: number;
}

export const studioDb = {
  getSettings(): StudioSettingsData {
    const row = sqlite.prepare('SELECT * FROM studio_settings WHERE id = 1').get() as Record<string, unknown>;
    const bytes = getDirectorySizeBytes(DATA_DIR);
    const mb = Number((bytes / (1024 * 1024)).toFixed(2));
    const gb = Number((bytes / (1024 * 1024 * 1024)).toFixed(3));
    return {
      workspace: String(row.workspace),
      activeModel: String(row.active_model),
      defaultLanguage: (row.default_language as ScriptLanguage) || 'hinglish',
      defaultPreset: (row.default_preset as RenderPresetId) || 'shorts-1080x1920',
      defaultLighting: (row.default_lighting as LightingPreset) || 'Lite',
      storageUsedGb: gb,
      storageUsedMb: mb,
      storageLimitGb: Number(row.storage_limit_gb ?? 100),
    };
  },

  updateSettings(patch: Partial<StudioSettingsData>): StudioSettingsData {
    const cur = this.getSettings();
    sqlite
      .prepare(
        `UPDATE studio_settings SET workspace = ?, active_model = ?, default_language = ?, default_preset = ?, default_lighting = ? WHERE id = 1`
      )
      .run(
        patch.workspace?.trim() || cur.workspace,
        patch.activeModel?.trim() || cur.activeModel,
        patch.defaultLanguage || cur.defaultLanguage,
        patch.defaultPreset || cur.defaultPreset,
        patch.defaultLighting || cur.defaultLighting
      );
    return this.getSettings();
  },

  listProjects(): ProjectSummary[] {
    const rows = sqlite
      .prepare(
        `SELECT id, title, topic_brief, workspace, resolution, fps, aspect_ratio,
                total_duration_sec, scene_count, thumbnail_url, status, is_demo, language, updated_at
         FROM projects ORDER BY is_demo ASC, updated_at DESC`
      )
      .all() as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      topicBrief: r.topic_brief ? String(r.topic_brief) : undefined,
      workspace: String(r.workspace),
      resolution: String(r.resolution),
      fps: Number(r.fps),
      aspectRatio: String(r.aspect_ratio),
      totalDurationSec: Number(r.total_duration_sec),
      sceneCount: Number(r.scene_count),
      thumbnailUrl: String(r.thumbnail_url),
      status: r.status as ProjectSummary['status'],
      isDemo: Number(r.is_demo) === 1,
      language: (r.language as ScriptLanguage) || 'hinglish',
      updatedAt: String(r.updated_at),
    }));
  },

  createProject(input: {
    title: string;
    topicBrief?: string;
    workspace?: string;
    resolution?: string;
    fps?: number;
    aspectRatio?: string;
    language?: ScriptLanguage;
  }): ProjectDetail {
    const id = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const initialScene: Scene = {
      id: `${id}-scene-01`,
      number: '01',
      title: 'Opening Hook',
      startSec: 0,
      endSec: 6,
      durationSec: 6,
      thumbnailUrl: '/src/assets/images/mars_scene_04_rover_dome_1797605666730.jpg',
      model: 'RicksClips-V2-Ultra (Cinematic)',
      visualPrompt: `3D stick-figure narrator introducing: ${input.topicBrief || input.title}`,
      cameraMovement: 'Dolly tracking',
      cameraFraming: 'Medium',
      lightingPreset: 'Lite',
      renderMode: '3d',
      characterId: 'arjun-narrator',
      environmentId: 'indian-street',
      action: 'talk',
      expression: 'curious',
      sfxCue: 'whoosh',
      voice: input.language === 'english' ? 'Arthur (Deep Narrative, 1.05x)' : 'Kore (Hinglish Storyteller, 1.0x)',
      narrationText: '',
      subtitleText: '',
      status: 'Queued',
      revision: 1,
    };

    const bgMusic = { filename: 'Procedural Studio Score.wav', durationSec: 6, volume: 0.25 };
    sqlite
      .prepare(
        `INSERT INTO projects (
          id, title, topic_brief, workspace, resolution, fps, aspect_ratio,
          total_duration_sec, scene_count, thumbnail_url, status, is_demo, language,
          background_music_json, research_notes_json, scenes_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.title.trim(),
        input.topicBrief?.trim() || input.title.trim(),
        input.workspace || 'Personal Studio • V2',
        input.resolution || '1080×1920',
        input.fps ?? 24,
        input.aspectRatio || '9:16',
        6,
        1,
        initialScene.thumbnailUrl,
        'Draft',
        0,
        input.language || 'hinglish',
        JSON.stringify(bgMusic),
        JSON.stringify([]),
        JSON.stringify([initialScene]),
        now
      );

    getProjectAssetDir(id, 'audio');
    getProjectAssetDir(id, 'renders');
    getProjectAssetDir(id, 'exports');

    return this.getProject(id)!;
  },

  getProject(projectId: string): ProjectDetail | undefined {
    const r = sqlite.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as Record<string, unknown> | undefined;
    if (!r) return undefined;

    const latestResRow = sqlite
      .prepare('SELECT * FROM research_sessions WHERE project_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(projectId) as Record<string, unknown> | undefined;

    const scriptRows = sqlite
      .prepare('SELECT * FROM script_versions WHERE project_id = ? ORDER BY created_at DESC')
      .all(projectId) as Array<Record<string, unknown>>;

    const audioRows = sqlite
      .prepare('SELECT * FROM audio_assets WHERE project_id = ? ORDER BY created_at DESC')
      .all(projectId) as Array<Record<string, unknown>>;

    const agentRow = sqlite
      .prepare('SELECT state_json FROM agent_states WHERE project_id = ?')
      .get(projectId) as { state_json?: string } | undefined;

    const latestResearch: ResearchSession | undefined = latestResRow
      ? {
          id: String(latestResRow.id),
          projectId: String(latestResRow.project_id),
          query: String(latestResRow.query),
          notes: latestResRow.notes ? String(latestResRow.notes) : undefined,
          ideas: JSON.parse(String(latestResRow.ideas_json)),
          sources: JSON.parse(String(latestResRow.sources_json)),
          selectedIdeaId: latestResRow.selected_idea_id ? String(latestResRow.selected_idea_id) : undefined,
          createdAt: String(latestResRow.created_at),
        }
      : undefined;

    const scripts: ScriptVersion[] = scriptRows.map((s) => ({
      id: String(s.id),
      projectId: String(s.project_id),
      language: s.language as ScriptLanguage,
      targetDurationSec: Number(s.target_duration_sec),
      hookLine: String(s.hook_line),
      finalScript: String(s.final_script),
      estimatedDurationSec: Number(s.estimated_duration_sec),
      wordCount: Number(s.word_count),
      approved: Number(s.approved) === 1,
      createdAt: String(s.created_at),
    }));

    const audioAssets: AudioAsset[] = audioRows.map((a) => ({
      id: String(a.id),
      projectId: String(a.project_id),
      sceneId: a.scene_id ? String(a.scene_id) : undefined,
      label: String(a.label),
      sourceType: a.source_type as AudioAsset['sourceType'],
      voice: a.voice ? String(a.voice) : undefined,
      language: (a.language as ScriptLanguage) || 'hinglish',
      speed: Number(a.speed ?? 1),
      volume: Number(a.volume ?? 1),
      filename: String(a.filename),
      fileUrl: String(a.file_url),
      durationSec: Number(a.duration_sec),
      sampleRate: Number(a.sample_rate),
      channels: Number(a.channels),
      isMaster: Number(a.is_master) === 1,
      transcriptText: a.transcript_text ? String(a.transcript_text) : undefined,
      romanTranscriptText: a.roman_transcript_text ? String(a.roman_transcript_text) : undefined,
      cleanedFromId: a.cleaned_from_id ? String(a.cleaned_from_id) : undefined,
      cleanupMetrics: a.cleanup_metrics_json ? JSON.parse(String(a.cleanup_metrics_json)) : undefined,
      createdAt: String(a.created_at),
    }));

    return {
      id: String(r.id),
      title: String(r.title),
      topicBrief: r.topic_brief ? String(r.topic_brief) : undefined,
      workspace: String(r.workspace),
      resolution: String(r.resolution),
      fps: Number(r.fps),
      aspectRatio: String(r.aspect_ratio),
      totalDurationSec: Number(r.total_duration_sec),
      sceneCount: Number(r.scene_count),
      thumbnailUrl: String(r.thumbnail_url),
      status: r.status as ProjectSummary['status'],
      isDemo: Number(r.is_demo) === 1,
      language: (r.language as ScriptLanguage) || 'hinglish',
      updatedAt: String(r.updated_at),
      backgroundMusic: JSON.parse(String(r.background_music_json)),
      researchNotes: JSON.parse(String(r.research_notes_json)),
      scenes: JSON.parse(String(r.scenes_json)),
      latestResearch,
      scripts,
      audioAssets,
      agentState: agentRow?.state_json ? (JSON.parse(agentRow.state_json) as AutonomousAgentState) : undefined,
    };
  },

  saveProjectScenes(
    projectId: string,
    scenes: Scene[],
    extra?: { status?: ProjectSummary['status']; resolution?: string; fps?: number; aspectRatio?: string; language?: ScriptLanguage; topicBrief?: string }
  ): ProjectDetail {
    const existing = this.getProject(projectId);
    if (!existing) throw new Error(`Project ${projectId} not found`);
    const normalized = recalculateSceneTimestamps(scenes).map((s, idx) => ({
      ...s,
      number: String(idx + 1).padStart(2, '0'),
    }));
    const totalDur = normalized.length > 0 ? normalized[normalized.length - 1].endSec : existing.totalDurationSec;
    const now = new Date().toISOString();

    sqlite
      .prepare(
        `UPDATE projects SET
          scenes_json = ?, scene_count = ?, total_duration_sec = ?,
          status = ?, resolution = ?, fps = ?, aspect_ratio = ?, language = ?, topic_brief = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        JSON.stringify(normalized),
        normalized.length,
        totalDur,
        extra?.status ?? existing.status,
        extra?.resolution ?? existing.resolution,
        extra?.fps ?? existing.fps,
        extra?.aspectRatio ?? existing.aspectRatio,
        extra?.language ?? existing.language ?? 'hinglish',
        extra?.topicBrief ?? existing.topicBrief ?? existing.title,
        now,
        projectId
      );

    return this.getProject(projectId)!;
  },

  saveResearchSession(session: ResearchSession): void {
    sqlite
      .prepare(
        `INSERT OR REPLACE INTO research_sessions (id, project_id, query, notes, ideas_json, sources_json, selected_idea_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        session.id,
        session.projectId,
        session.query,
        session.notes ?? null,
        JSON.stringify(session.ideas),
        JSON.stringify(session.sources),
        session.selectedIdeaId ?? null,
        session.createdAt
      );
    sqlite.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), session.projectId);
  },

  selectResearchIdea(projectId: string, sessionId: string, ideaId: string): ResearchSession | undefined {
    const row = sqlite.prepare('SELECT * FROM research_sessions WHERE id = ? AND project_id = ?').get(sessionId, projectId) as Record<string, unknown> | undefined;
    if (!row) return undefined;
    const ideas = (JSON.parse(String(row.ideas_json)) as ResearchSession['ideas']).map((i) => ({
      ...i,
      selected: i.id === ideaId,
    }));
    const selected = ideas.find((i) => i.id === ideaId);
    sqlite
      .prepare('UPDATE research_sessions SET ideas_json = ?, selected_idea_id = ? WHERE id = ?')
      .run(JSON.stringify(ideas), ideaId, sessionId);
    if (selected) {
      sqlite
        .prepare('UPDATE projects SET topic_brief = ?, updated_at = ? WHERE id = ?')
        .run(`${selected.title} — ${selected.openingHook}`, new Date().toISOString(), projectId);
    }
    return this.getProject(projectId)?.latestResearch;
  },

  saveScriptVersion(script: ScriptVersion): ScriptVersion {
    sqlite
      .prepare(
        `INSERT OR REPLACE INTO script_versions (
          id, project_id, language, target_duration_sec, hook_line, final_script,
          estimated_duration_sec, word_count, approved, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        script.id,
        script.projectId,
        script.language,
        script.targetDurationSec,
        script.hookLine,
        script.finalScript,
        script.estimatedDurationSec,
        script.wordCount,
        script.approved ? 1 : 0,
        script.createdAt
      );
    sqlite.prepare('UPDATE projects SET language = ?, updated_at = ? WHERE id = ?').run(script.language, new Date().toISOString(), script.projectId);
    return script;
  },

  updateScriptVersion(scriptId: string, patch: { finalScript?: string; wordCount?: number; estimatedDurationSec?: number; approved?: boolean }): ScriptVersion | undefined {
    const row = sqlite.prepare('SELECT * FROM script_versions WHERE id = ?').get(scriptId) as Record<string, unknown> | undefined;
    if (!row) return undefined;
    const nextScript = patch.finalScript ?? String(row.final_script);
    const nextWords = patch.wordCount ?? Number(row.word_count);
    const nextDur = patch.estimatedDurationSec ?? Number(row.estimated_duration_sec);
    const nextApproved = patch.approved !== undefined ? (patch.approved ? 1 : 0) : Number(row.approved);

    sqlite
      .prepare('UPDATE script_versions SET final_script = ?, word_count = ?, estimated_duration_sec = ?, approved = ? WHERE id = ?')
      .run(nextScript, nextWords, nextDur, nextApproved, scriptId);

    const updated = sqlite.prepare('SELECT * FROM script_versions WHERE id = ?').get(scriptId) as Record<string, unknown>;
    return {
      id: String(updated.id),
      projectId: String(updated.project_id),
      language: updated.language as ScriptLanguage,
      targetDurationSec: Number(updated.target_duration_sec),
      hookLine: String(updated.hook_line),
      finalScript: String(updated.final_script),
      estimatedDurationSec: Number(updated.estimated_duration_sec),
      wordCount: Number(updated.word_count),
      approved: Number(updated.approved) === 1,
      createdAt: String(updated.created_at),
    };
  },

  addAudioAsset(asset: AudioAsset & { diskPath: string }): AudioAsset {
    if (asset.isMaster) {
      sqlite.prepare('UPDATE audio_assets SET is_master = 0 WHERE project_id = ?').run(asset.projectId);
    }
    sqlite
      .prepare(
        `INSERT INTO audio_assets (
          id, project_id, scene_id, label, source_type, voice, language, speed, volume,
          filename, file_url, disk_path, duration_sec, sample_rate, channels,
          is_master, transcript_text, roman_transcript_text, cleaned_from_id, cleanup_metrics_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        asset.id,
        asset.projectId,
        asset.sceneId ?? null,
        asset.label,
        asset.sourceType,
        asset.voice ?? null,
        asset.language,
        asset.speed ?? 1,
        asset.volume ?? 1,
        asset.filename,
        asset.fileUrl,
        asset.diskPath,
        asset.durationSec,
        asset.sampleRate,
        asset.channels,
        asset.isMaster ? 1 : 0,
        asset.transcriptText ?? null,
        asset.romanTranscriptText ?? null,
        asset.cleanedFromId ?? null,
        asset.cleanupMetrics ? JSON.stringify(asset.cleanupMetrics) : null,
        asset.createdAt
      );
    return asset;
  },

  getAudioAssetWithPath(assetId: string): (AudioAsset & { diskPath: string }) | undefined {
    const a = sqlite.prepare('SELECT * FROM audio_assets WHERE id = ?').get(assetId) as Record<string, unknown> | undefined;
    if (!a) return undefined;
    return {
      id: String(a.id),
      projectId: String(a.project_id),
      sceneId: a.scene_id ? String(a.scene_id) : undefined,
      label: String(a.label),
      sourceType: a.source_type as AudioAsset['sourceType'],
      voice: a.voice ? String(a.voice) : undefined,
      language: (a.language as ScriptLanguage) || 'hinglish',
      speed: Number(a.speed ?? 1),
      volume: Number(a.volume ?? 1),
      filename: String(a.filename),
      fileUrl: String(a.file_url),
      diskPath: String(a.disk_path),
      durationSec: Number(a.duration_sec),
      sampleRate: Number(a.sample_rate),
      channels: Number(a.channels),
      isMaster: Number(a.is_master) === 1,
      transcriptText: a.transcript_text ? String(a.transcript_text) : undefined,
      romanTranscriptText: a.roman_transcript_text ? String(a.roman_transcript_text) : undefined,
      cleanedFromId: a.cleaned_from_id ? String(a.cleaned_from_id) : undefined,
      cleanupMetrics: a.cleanup_metrics_json ? JSON.parse(String(a.cleanup_metrics_json)) : undefined,
      createdAt: String(a.created_at),
    };
  },

  getMasterAudioPath(projectId: string): string | undefined {
    const row = sqlite
      .prepare('SELECT disk_path FROM audio_assets WHERE project_id = ? AND is_master = 1 ORDER BY created_at DESC LIMIT 1')
      .get(projectId) as { disk_path?: string } | undefined;
    return row?.disk_path;
  },

  listJobs(): StudioJob[] {
    const rows = sqlite.prepare('SELECT * FROM jobs ORDER BY created_at DESC LIMIT 50').all() as Array<Record<string, unknown>>;
    return rows.map((j) => ({
      id: String(j.id),
      projectId: String(j.project_id),
      sceneId: j.scene_id ? String(j.scene_id) : undefined,
      type: j.type as StudioJob['type'],
      title: String(j.title),
      taskDetail: String(j.task_detail),
      nextTask: String(j.next_task),
      progress: Number(j.progress),
      etaSeconds: Number(j.eta_seconds),
      status: j.status as StudioJob['status'],
      errorMessage: j.error_message ? String(j.error_message) : undefined,
      createdAt: String(j.created_at),
      completedAt: j.completed_at ? String(j.completed_at) : undefined,
      dismissed: Number(j.dismissed) === 1,
    }));
  },

  upsertJob(job: StudioJob): void {
    sqlite
      .prepare(
        `INSERT OR REPLACE INTO jobs (
          id, project_id, scene_id, type, title, task_detail, next_task,
          progress, eta_seconds, status, error_message, created_at, completed_at, dismissed
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        job.id,
        job.projectId,
        job.sceneId ?? null,
        job.type,
        job.title,
        job.taskDetail,
        job.nextTask,
        job.progress,
        job.etaSeconds,
        job.status,
        job.errorMessage ?? null,
        job.createdAt,
        job.completedAt ?? null,
        job.dismissed ? 1 : 0
      );
  },

  dismissJob(jobId: string): void {
    sqlite.prepare('UPDATE jobs SET dismissed = 1 WHERE id = ?').run(jobId);
  },

  getNextExportVersion(projectId: string): number {
    const row = sqlite
      .prepare('SELECT MAX(version_number) as maxv FROM exports WHERE project_id = ?')
      .get(projectId) as { maxv?: number | null } | undefined;
    return Number(row?.maxv ?? 0) + 1;
  },

  upsertExport(exp: ExportArtifact & { diskPath?: string }): void {
    sqlite
      .prepare(
        `INSERT OR REPLACE INTO exports (
          id, project_id, project_title, version_number, filename, format, resolution,
          size_mb, duration_sec, disk_path, video_url, contact_sheet_url, srt_url, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        exp.id,
        exp.projectId,
        exp.projectTitle,
        exp.versionNumber,
        exp.filename,
        exp.format,
        exp.resolution,
        exp.sizeMb,
        exp.durationSec,
        exp.diskPath ?? null,
        exp.videoUrl ?? null,
        exp.contactSheetUrl ?? null,
        exp.srtUrl ?? null,
        exp.status,
        exp.createdAt
      );
  },

  saveQualityCheck(qc: QualityCheckReport): void {
    sqlite
      .prepare(
        `INSERT OR REPLACE INTO quality_checks (
          id, export_id, project_id, passed, video_codec, audio_codec, width, height, fps,
          video_duration_sec, audio_duration_sec, av_delta_sec, mean_volume_db, max_volume_db,
          black_frame_ratio, contact_sheet_url, notes_json, checked_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        qc.id,
        qc.exportId,
        qc.projectId,
        qc.passed ? 1 : 0,
        qc.videoCodec,
        qc.audioCodec,
        qc.width,
        qc.height,
        qc.fps,
        qc.videoDurationSec,
        qc.audioDurationSec,
        qc.avDeltaSec,
        qc.meanVolumeDb,
        qc.maxVolumeDb,
        qc.blackFrameRatio,
        qc.contactSheetUrl ?? null,
        JSON.stringify(qc.notes),
        qc.checkedAt
      );
  },

  listExports(): ExportArtifact[] {
    const rows = sqlite.prepare('SELECT * FROM exports ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
    const qcRows = sqlite.prepare('SELECT * FROM quality_checks').all() as Array<Record<string, unknown>>;
    const qcMap = new Map<string, QualityCheckReport>();
    for (const q of qcRows) {
      qcMap.set(String(q.export_id), {
        id: String(q.id),
        exportId: String(q.export_id),
        projectId: String(q.project_id),
        passed: Number(q.passed) === 1,
        videoCodec: String(q.video_codec),
        audioCodec: String(q.audio_codec),
        width: Number(q.width),
        height: Number(q.height),
        fps: Number(q.fps),
        videoDurationSec: Number(q.video_duration_sec),
        audioDurationSec: Number(q.audio_duration_sec),
        avDeltaSec: Number(q.av_delta_sec),
        meanVolumeDb: Number(q.mean_volume_db),
        maxVolumeDb: Number(q.max_volume_db),
        blackFrameRatio: Number(q.black_frame_ratio),
        contactSheetUrl: q.contact_sheet_url ? String(q.contact_sheet_url) : undefined,
        notes: JSON.parse(String(q.notes_json)),
        checkedAt: String(q.checked_at),
      });
    }

    return rows.map((e) => ({
      id: String(e.id),
      projectId: String(e.project_id),
      projectTitle: String(e.project_title),
      versionNumber: Number(e.version_number ?? 1),
      filename: String(e.filename),
      format: e.format as ExportArtifact['format'],
      resolution: String(e.resolution),
      sizeMb: Number(e.size_mb),
      durationSec: Number(e.duration_sec),
      videoUrl: e.video_url ? String(e.video_url) : undefined,
      contactSheetUrl: e.contact_sheet_url ? String(e.contact_sheet_url) : undefined,
      srtUrl: e.srt_url ? String(e.srt_url) : undefined,
      qualityCheck: qcMap.get(String(e.id)),
      createdAt: String(e.created_at),
      status: e.status as ExportArtifact['status'],
    }));
  },

  getExportDiskPath(exportId: string): { diskPath?: string; filename: string; projectId: string } | undefined {
    const row = sqlite
      .prepare('SELECT disk_path, filename, project_id FROM exports WHERE id = ?')
      .get(exportId) as { disk_path?: string | null; filename: string; project_id: string } | undefined;
    if (!row) return undefined;
    return {
      diskPath: row.disk_path ?? undefined,
      filename: row.filename,
      projectId: row.project_id,
    };
  },

  getAgentState(projectId: string): AutonomousAgentState | undefined {
    const row = sqlite
      .prepare('SELECT state_json FROM agent_states WHERE project_id = ?')
      .get(projectId) as { state_json?: string } | undefined;
    return row?.state_json ? (JSON.parse(row.state_json) as AutonomousAgentState) : undefined;
  },

  saveAgentState(state: AutonomousAgentState): void {
    sqlite
      .prepare('INSERT OR REPLACE INTO agent_states (project_id, state_json, updated_at) VALUES (?, ?, ?)')
      .run(state.projectId, JSON.stringify(state), state.updatedAt);
  },

  listNotifications(): NotificationItem[] {
    const rows = sqlite
      .prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 25')
      .all() as Array<Record<string, unknown>>;
    return rows.map((n) => ({
      id: String(n.id),
      title: String(n.title),
      message: String(n.message),
      timestamp: String(n.timestamp),
      read: Number(n.read) === 1,
      kind: n.kind as NotificationItem['kind'],
    }));
  },

  addNotification(input: { title: string; message: string; kind: NotificationItem['kind'] }): NotificationItem {
    const id = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    sqlite
      .prepare('INSERT INTO notifications (id, title, message, timestamp, read, kind, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)')
      .run(id, input.title, input.message, 'Just now', input.kind, now);
    return {
      id,
      title: input.title,
      message: input.message,
      timestamp: 'Just now',
      read: false,
      kind: input.kind,
    };
  },

  markAllNotificationsRead(): void {
    sqlite.prepare('UPDATE notifications SET read = 1').run();
  },
};
