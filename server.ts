import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  INITIAL_EXPORTS,
  INITIAL_JOBS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PROJECTS_LIST,
  INITIAL_PROJECT_DETAIL,
} from './src/lib/seedData';
import {
  recalculateSceneTimestamps,
  type ExportArtifact,
  type NotificationItem,
  type ProjectDetail,
  type ProjectSummary,
  type Scene,
  type StudioJob,
} from './src/lib/timeline';

interface StudioDatabase {
  workspace: string;
  activeModel: string;
  storageUsedGb: number;
  storageLimitGb: number;
  projects: ProjectSummary[];
  projectDetails: Record<string, ProjectDetail>;
  jobs: StudioJob[];
  exports: ExportArtifact[];
  notifications: NotificationItem[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'studio-db.json');

function createInitialDb(): StudioDatabase {
  const details: Record<string, ProjectDetail> = {
    [INITIAL_PROJECT_DETAIL.id]: structuredClone(INITIAL_PROJECT_DETAIL),
  };
  for (const summary of INITIAL_PROJECTS_LIST) {
    if (!details[summary.id]) {
      details[summary.id] = {
        ...summary,
        backgroundMusic: {
          filename: `${summary.title.replace(/[^a-zA-Z0-9]+/g, '_')}_Score.mp3`,
          durationSec: summary.totalDurationSec,
          volume: 0.35,
        },
        researchNotes: [
          {
            id: `res-${summary.id}-1`,
            topic: `${summary.title} Visual Direction`,
            source: 'Ricks Clips Studio Archive',
            summary: 'Primary lighting, lens package (35mm anamorphic), and pacing notes.',
            confidence: 'Verified • Production Brief',
          },
        ],
        scenes: INITIAL_PROJECT_DETAIL.scenes.slice(0, summary.sceneCount).map((s, idx) => ({
          ...s,
          id: `${summary.id}-scene-${idx + 1}`,
          title: idx === 0 ? `${summary.title} Opening` : s.title,
          status: idx === 0 ? 'Active' : 'Synced',
        })),
      };
      details[summary.id].scenes = recalculateSceneTimestamps(details[summary.id].scenes);
    }
  }

  return {
    workspace: 'Personal Studio • V2',
    activeModel: 'RicksClips-V2-Ultra',
    storageUsedGb: 42.8,
    storageLimitGb: 100,
    projects: structuredClone(INITIAL_PROJECTS_LIST),
    projectDetails: details,
    jobs: structuredClone(INITIAL_JOBS),
    exports: structuredClone(INITIAL_EXPORTS),
    notifications: structuredClone(INITIAL_NOTIFICATIONS),
  };
}

function loadDb(): StudioDatabase {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as StudioDatabase;
      if (parsed && parsed.projectDetails && parsed.projectDetails['mars-colony']) {
        return parsed;
      }
    }
  } catch {
    // Fall back to fresh seed if corrupted
  }
  const initial = createInitialDb();
  saveDb(initial);
  return initial;
}

function saveDb(db: StudioDatabase): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch {
    // Ignore disk write failures in read-only environments
  }
}

const db: StudioDatabase = loadDb();

// Real backend job progression loop
setInterval(() => {
  let changed = false;
  for (const job of db.jobs) {
    if (job.status === 'queued') {
      job.status = 'running';
      job.progress = Math.max(job.progress, 4);
      changed = true;
    } else if (job.status === 'running') {
      const step = job.type === 'render' ? 4 : job.type === 'export' ? 7 : 2;
      const nextProgress = Math.min(100, job.progress + step);
      if (nextProgress !== job.progress) {
        job.progress = nextProgress;
        job.etaSeconds = Math.max(0, Math.ceil(((100 - nextProgress) / step) * 1.2));
        changed = true;
      }
      if (job.progress >= 100) {
        job.status = 'completed';
        job.etaSeconds = 0;
        job.completedAt = new Date().toISOString();

        const project = db.projectDetails[job.projectId];
        if (project && job.sceneId) {
          const targetScene = project.scenes.find((s) => s.id === job.sceneId);
          if (targetScene) {
            targetScene.status = 'Active';
            targetScene.revision += 1;
          }
        }
        if (project && job.type === 'render') {
          project.status = 'In Production';
          const summary = db.projects.find((p) => p.id === project.id);
          if (summary) summary.status = 'In Production';
        }
        if (job.type === 'export') {
          const exp = db.exports.find((e) => e.id === `exp-${job.id}`);
          if (exp) exp.status = 'Ready';
        }

        db.notifications.unshift({
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: `${job.title} Completed`,
          message: `${job.taskDetail} finished successfully.`,
          timestamp: 'Just now',
          read: false,
          kind: 'success',
        });
        db.notifications = db.notifications.slice(0, 20);
        changed = true;
      }
    }
  }
  if (changed) {
    saveDb(db);
  }
}, 1400);

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/studio', (_req, res) => {
    res.json({
      workspace: db.workspace,
      activeModel: db.activeModel,
      storageUsedGb: db.storageUsedGb,
      storageLimitGb: db.storageLimitGb,
      projects: db.projects,
    });
  });

  app.patch('/api/studio/settings', (req, res) => {
    const { workspace, activeModel } = req.body as { workspace?: string; activeModel?: string };
    if (typeof workspace === 'string' && workspace.trim()) {
      db.workspace = workspace.trim();
    }
    if (typeof activeModel === 'string' && activeModel.trim()) {
      db.activeModel = activeModel.trim();
    }
    saveDb(db);
    res.json({
      workspace: db.workspace,
      activeModel: db.activeModel,
      storageUsedGb: db.storageUsedGb,
      storageLimitGb: db.storageLimitGb,
    });
  });

  app.get('/api/projects', (_req, res) => {
    res.json({ projects: db.projects });
  });

  app.get('/api/projects/:projectId', (req, res) => {
    const project = db.projectDetails[req.params.projectId];
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json({ project });
  });

  app.patch('/api/projects/:projectId/scenes/:sceneId', (req, res) => {
    const project = db.projectDetails[req.params.projectId];
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const sceneIdx = project.scenes.findIndex((s) => s.id === req.params.sceneId);
    if (sceneIdx === -1) {
      res.status(404).json({ error: 'Scene not found' });
      return;
    }

    const body = req.body as Partial<Scene>;
    const existing = project.scenes[sceneIdx];
    const updated: Scene = {
      ...existing,
      model: body.model ?? existing.model,
      visualPrompt: typeof body.visualPrompt === 'string' ? body.visualPrompt : existing.visualPrompt,
      cameraMovement: body.cameraMovement ?? existing.cameraMovement,
      voice: body.voice ?? existing.voice,
      narrationText: typeof body.narrationText === 'string' ? body.narrationText : existing.narrationText,
      subtitleText: typeof body.subtitleText === 'string' ? body.subtitleText : existing.subtitleText,
      durationSec:
        typeof body.durationSec === 'number' && Number.isFinite(body.durationSec)
          ? Math.max(3, Math.min(45, Math.round(body.durationSec)))
          : existing.durationSec,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title,
      revision: existing.revision + 1,
    };

    project.scenes[sceneIdx] = updated;
    project.scenes = recalculateSceneTimestamps(project.scenes);
    project.updatedAt = new Date().toISOString();

    const summary = db.projects.find((p) => p.id === project.id);
    if (summary) summary.updatedAt = project.updatedAt;

    saveDb(db);
    res.json({ project, scene: project.scenes[sceneIdx] });
  });

  app.post('/api/projects/:projectId/scenes/:sceneId/regenerate', (req, res) => {
    const project = db.projectDetails[req.params.projectId];
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const scene = project.scenes.find((s) => s.id === req.params.sceneId);
    if (!scene) {
      res.status(404).json({ error: 'Scene not found' });
      return;
    }

    scene.status = 'Synthesizing';
    const nextSceneNumber = String(Number(scene.number) + 1).padStart(2, '0');
    const job: StudioJob = {
      id: `job-${Date.now()}`,
      projectId: project.id,
      sceneId: scene.id,
      type: 'synthesis',
      title: `Scene ${scene.number} Synthesis`,
      taskDetail: `Rendering Scene ${scene.number}`,
      nextTask: `Syncing audio track scene ${nextSceneNumber}`,
      progress: 8,
      etaSeconds: 18,
      status: 'running',
      createdAt: new Date().toISOString(),
      dismissed: false,
    };
    db.jobs.unshift(job);
    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      title: `Regenerating Scene ${scene.number}`,
      message: `Queued ${scene.model} synthesis for "${scene.title}".`,
      timestamp: 'Just now',
      read: false,
      kind: 'job',
    });
    saveDb(db);
    res.status(201).json({ job, scene });
  });

  app.post('/api/projects/:projectId/scenes/:sceneId/sync-audio', (req, res) => {
    const project = db.projectDetails[req.params.projectId];
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const scene = project.scenes.find((s) => s.id === req.params.sceneId);
    if (!scene) {
      res.status(404).json({ error: 'Scene not found' });
      return;
    }

    scene.audioSyncedAt = new Date().toISOString();
    scene.status = 'Synced';
    const job: StudioJob = {
      id: `job-sync-${Date.now()}`,
      projectId: project.id,
      sceneId: scene.id,
      type: 'audio-sync',
      title: `Scene ${scene.number} Audio Sync`,
      taskDetail: `Aligning ${scene.voice.split(' ')[0]} waveform`,
      nextTask: 'Updating subtitle timecodes',
      progress: 45,
      etaSeconds: 4,
      status: 'running',
      createdAt: new Date().toISOString(),
      dismissed: false,
    };
    db.jobs.unshift(job);
    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      title: `Audio Synced • Scene ${scene.number}`,
      message: `Aligned narration and subtitle track (${scene.startSec}s–${scene.endSec}s).`,
      timestamp: 'Just now',
      read: false,
      kind: 'success',
    });
    saveDb(db);
    res.json({ job, scene, project });
  });

  app.post('/api/projects/:projectId/render', (req, res) => {
    const project = db.projectDetails[req.params.projectId];
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    project.status = 'Rendering';
    const summary = db.projects.find((p) => p.id === project.id);
    if (summary) summary.status = 'Rendering';

    const job: StudioJob = {
      id: `job-render-${Date.now()}`,
      projectId: project.id,
      type: 'render',
      title: `${project.title} Master Render`,
      taskDetail: `Compositing ${project.scenes.length} scenes (${project.resolution})`,
      nextTask: 'Finalizing audio stem mixdown',
      progress: 12,
      etaSeconds: 26,
      status: 'running',
      createdAt: new Date().toISOString(),
      dismissed: false,
    };
    db.jobs.unshift(job);
    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      title: 'Render Queue Started',
      message: `Master render started for "${project.title}" at ${project.resolution} ${project.fps}fps.`,
      timestamp: 'Just now',
      read: false,
      kind: 'job',
    });
    saveDb(db);
    res.status(201).json({ job, project });
  });

  app.post('/api/projects/:projectId/export', (req, res) => {
    const project = db.projectDetails[req.params.projectId];
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const { format } = (req.body || {}) as { format?: ExportArtifact['format'] };
    const chosenFormat: ExportArtifact['format'] = format ?? 'MP4 (4K H.265)';
    const ext =
      chosenFormat.includes('ProRes')
        ? 'mov'
        : chosenFormat.includes('WebM')
          ? 'webm'
          : chosenFormat.includes('JSON')
            ? 'json'
            : 'mp4';

    const jobId = `export-${Date.now()}`;
    const safeSlug = project.title.replace(/[^a-zA-Z0-9]+/g, '_');
    const artifact: ExportArtifact = {
      id: `exp-${jobId}`,
      projectId: project.id,
      projectTitle: project.title,
      filename: `${safeSlug}_${project.resolution}_${Date.now().toString().slice(-4)}.${ext}`,
      format: chosenFormat,
      resolution: `${project.resolution} • ${project.fps}fps • ${project.aspectRatio}`,
      sizeMb: chosenFormat.includes('JSON') ? 0.5 : 914.2,
      durationSec: project.scenes.reduce((acc, s) => acc + s.durationSec, 0),
      createdAt: new Date().toISOString(),
      status: 'Processing',
    };
    db.exports.unshift(artifact);

    const job: StudioJob = {
      id: jobId,
      projectId: project.id,
      type: 'export',
      title: `Export ${chosenFormat}`,
      taskDetail: `Packaging ${artifact.filename}`,
      nextTask: 'Publishing to Exports library',
      progress: 22,
      etaSeconds: 10,
      status: 'running',
      createdAt: new Date().toISOString(),
      dismissed: false,
    };
    db.jobs.unshift(job);
    db.storageUsedGb = Number((db.storageUsedGb + 0.9).toFixed(1));

    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      title: 'Export Started',
      message: `Packaging ${artifact.filename} (${chosenFormat}).`,
      timestamp: 'Just now',
      read: false,
      kind: 'job',
    });
    saveDb(db);
    res.status(201).json({ job, exportArtifact: artifact });
  });

  app.get('/api/exports', (_req, res) => {
    res.json({ exports: db.exports });
  });

  app.get('/api/exports/:exportId/download', (req, res) => {
    const item = db.exports.find((e) => e.id === req.params.exportId);
    if (!item) {
      res.status(404).json({ error: 'Export not found' });
      return;
    }
    const project = db.projectDetails[item.projectId];
    res.setHeader('Content-Disposition', `attachment; filename="${item.filename}.manifest.json"`);
    res.json({
      export: item,
      projectManifest: project ?? null,
    });
  });

  app.get('/api/jobs', (_req, res) => {
    res.json({
      jobs: db.jobs,
      notifications: db.notifications,
      storageUsedGb: db.storageUsedGb,
      storageLimitGb: db.storageLimitGb,
    });
  });

  app.post('/api/jobs/:jobId/dismiss', (req, res) => {
    const job = db.jobs.find((j) => j.id === req.params.jobId);
    if (job) {
      job.dismissed = true;
      saveDb(db);
    }
    res.json({ ok: true });
  });

  app.post('/api/notifications/read-all', (_req, res) => {
    for (const n of db.notifications) {
      n.read = true;
    }
    saveDb(db);
    res.json({ notifications: db.notifications });
  });

  // Vite middleware for dev, static dist for prod
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ricks Clips server running at http://localhost:${PORT}`);
  });
}

startServer();
