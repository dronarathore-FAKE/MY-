import express from 'express';
import fs from 'fs';
import multer from 'multer';
import os from 'os';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  cancelAgentForProject,
  pauseAgentForProject,
  resumeAgentForProject,
  startAgentForProject,
} from './server/agent';
import { ASSETS_DIR, getProjectAssetDir, studioDb } from './server/db';
import {
  generateProductionScript,
  generateSpeechWav,
  planScenesFromScriptOrAudio,
  researchTopicIdeas,
  transcribeUploadedAudio,
} from './server/geminiService';
import { renderProjectToMp4 } from './server/renderPipeline';
import { cleanVoiceoverAudio, detectSilences, measureLoudness, probeAudioFile } from './server/voiceCleanup';
import {
  estimateReadingDurationSec,
  recalculateSceneTimestamps,
  type LightingPreset,
  type RenderPresetId,
  type Scene,
  type ScriptLanguage,
  type StudioJob,
  type VoiceOption,
} from './src/lib/timeline';

const upload = multer({
  dest: path.join(ASSETS_DIR, '_uploads_tmp'),
  limits: { fileSize: 150 * 1024 * 1024 },
});

const activeRenderAborts = new Map<string, AbortController>();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/diagnostics', (_req, res) => {
    res.json({
      platform: `${os.platform()} ${os.arch()}`,
      nodeVersion: process.version,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      elevenLabsConfigured: Boolean(process.env.ELEVENLABS_API_KEY),
      ttsEngine: process.env.ELEVENLABS_API_KEY
        ? 'Gemini 3.8 Flash Lite TTS + ElevenLabs (Secrets)'
        : 'Gemini 3.8 Flash Lite TTS (audioAi v1beta)',
      kokoroAvailable: false,
      remotionBundled: false,
      externalSkillsBundled: false,
      renderEngine: 'Three.js + Headless Chromium WebGL + FFmpeg 4.4.2',
      database: 'SQLite (node:sqlite WAL)',
    });
  });

  app.get('/api/studio', (_req, res) => {
    const settings = studioDb.getSettings();
    res.json({
      ...settings,
      projects: studioDb.listProjects(),
    });
  });

  app.patch('/api/studio/settings', (req, res) => {
    const updated = studioDb.updateSettings(req.body ?? {});
    res.json(updated);
  });

  app.get('/api/projects', (_req, res) => {
    res.json({ projects: studioDb.listProjects() });
  });

  app.post('/api/projects', (req, res) => {
    try {
      const { title, topicBrief, workspace, resolution, fps, aspectRatio, language } = req.body ?? {};
      if (!title || typeof title !== 'string' || !title.trim()) {
        res.status(400).json({ error: 'Project title is required.' });
        return;
      }
      const created = studioDb.createProject({
        title,
        topicBrief,
        workspace,
        resolution,
        fps,
        aspectRatio,
        language,
      });
      studioDb.addNotification({
        title: 'Project Created',
        message: `"${created.title}" initialized in SQLite studio workspace.`,
        kind: 'success',
      });
      res.status(201).json({ project: created, projects: studioDb.listProjects() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/projects/:projectId', (req, res) => {
    const project = studioDb.getProject(req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json({ project });
  });

  app.patch('/api/projects/:projectId/scenes/:sceneId', (req, res) => {
    const project = studioDb.getProject(req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const idx = project.scenes.findIndex((s) => s.id === req.params.sceneId);
    if (idx === -1) {
      res.status(404).json({ error: 'Scene not found' });
      return;
    }
    const body = (req.body ?? {}) as Partial<Scene>;
    const existing = project.scenes[idx];
    const updatedScene: Scene = {
      ...existing,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title,
      model: body.model ?? existing.model,
      visualPrompt: typeof body.visualPrompt === 'string' ? body.visualPrompt : existing.visualPrompt,
      cameraMovement: body.cameraMovement ?? existing.cameraMovement,
      cameraFraming: body.cameraFraming ?? existing.cameraFraming,
      lightingPreset: body.lightingPreset ?? existing.lightingPreset,
      renderMode: body.renderMode ?? existing.renderMode,
      characterId: body.characterId ?? existing.characterId,
      secondaryCharacterId: body.secondaryCharacterId ?? existing.secondaryCharacterId,
      environmentId: body.environmentId ?? existing.environmentId,
      action: body.action ?? existing.action,
      expression: body.expression ?? existing.expression,
      sfxCue: body.sfxCue ?? existing.sfxCue,
      voice: body.voice ?? existing.voice,
      narrationText: typeof body.narrationText === 'string' ? body.narrationText : existing.narrationText,
      subtitleText: typeof body.subtitleText === 'string' ? body.subtitleText : existing.subtitleText,
      romanSubtitleText: typeof body.romanSubtitleText === 'string' ? body.romanSubtitleText : existing.romanSubtitleText,
      durationSec:
        typeof body.durationSec === 'number' && Number.isFinite(body.durationSec)
          ? Math.max(2, Math.min(45, Math.round(body.durationSec)))
          : existing.durationSec,
      revision: existing.revision + 1,
    };

    const nextScenes = [...project.scenes];
    nextScenes[idx] = updatedScene;
    const saved = studioDb.saveProjectScenes(project.id, nextScenes);
    res.json({ project: saved, scene: saved.scenes[idx] });
  });

  app.post('/api/projects/:projectId/scenes/:sceneId/regenerate', async (req, res) => {
    const project = studioDb.getProject(req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const idx = project.scenes.findIndex((s) => s.id === req.params.sceneId);
    if (idx === -1) {
      res.status(404).json({ error: 'Scene not found' });
      return;
    }
    const scene = project.scenes[idx];
    const jobId = `job-regen-${Date.now()}`;
    const job: StudioJob = {
      id: jobId,
      projectId: project.id,
      sceneId: scene.id,
      type: 'synthesis',
      title: `Scene ${scene.number} Synthesis`,
      taskDetail: `Synthesizing 3D scene & voiceover for "${scene.title}"`,
      nextTask: 'Ready in Scene Editor',
      progress: 25,
      etaSeconds: 5,
      status: 'running',
      createdAt: new Date().toISOString(),
      dismissed: false,
    };
    studioDb.upsertJob(job);

    try {
      const audioDir = getProjectAssetDir(project.id, 'audio');
      const wavName = `scene_${scene.number}_rev${scene.revision + 1}_${Date.now()}.wav`;
      const wavPath = path.join(audioDir, wavName);
      const tts = await generateSpeechWav({
        text: scene.narrationText || scene.subtitleText || scene.title,
        voice: scene.voice,
        language: project.language ?? 'hinglish',
        speed: 1.0,
        outWavPath: wavPath,
      });

      const assetId = `aud-${Date.now()}`;
      const fileUrl = `/api/projects/${project.id}/assets/audio/${wavName}`;
      studioDb.addAudioAsset({
        id: assetId,
        projectId: project.id,
        sceneId: scene.id,
        label: `Scene ${scene.number} Voice`,
        sourceType: 'tts',
        voice: scene.voice,
        language: project.language ?? 'hinglish',
        speed: 1.0,
        volume: 1.0,
        filename: wavName,
        fileUrl,
        diskPath: wavPath,
        durationSec: tts.durationSec,
        sampleRate: tts.sampleRate,
        channels: tts.channels,
        isMaster: false,
        createdAt: new Date().toISOString(),
      });

      const nextScenes = [...project.scenes];
      nextScenes[idx] = {
        ...scene,
        renderMode: '3d',
        audioAssetId: assetId,
        audioUrl: fileUrl,
        durationSec: Math.max(2, Math.ceil(tts.durationSec)),
        status: 'Active',
        revision: scene.revision + 1,
        audioSyncedAt: new Date().toISOString(),
      };
      const savedProject = studioDb.saveProjectScenes(project.id, nextScenes);

      studioDb.upsertJob({
        ...job,
        progress: 100,
        etaSeconds: 0,
        status: 'completed',
        completedAt: new Date().toISOString(),
      });
      studioDb.addNotification({
        title: `Scene ${scene.number} Regenerated`,
        message: `Generated ${tts.durationSec}s voiceover and synced 3D staging.`,
        kind: 'success',
      });

      res.json({ job: { ...job, progress: 100, status: 'completed' }, scene: savedProject.scenes[idx], project: savedProject });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      studioDb.upsertJob({
        ...job,
        status: 'failed',
        errorMessage: msg,
        completedAt: new Date().toISOString(),
      });
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/projects/:projectId/scenes/:sceneId/sync-audio', async (req, res) => {
    const project = studioDb.getProject(req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const idx = project.scenes.findIndex((s) => s.id === req.params.sceneId);
    if (idx === -1) {
      res.status(404).json({ error: 'Scene not found' });
      return;
    }
    const scene = project.scenes[idx];
    const jobId = `job-sync-${Date.now()}`;
    const job: StudioJob = {
      id: jobId,
      projectId: project.id,
      sceneId: scene.id,
      type: 'audio-sync',
      title: `Scene ${scene.number} Audio Sync`,
      taskDetail: `Synthesizing & aligning ${scene.voice.split(' ')[0]} WAV track`,
      nextTask: 'Timeline updated',
      progress: 35,
      etaSeconds: 4,
      status: 'running',
      createdAt: new Date().toISOString(),
      dismissed: false,
    };
    studioDb.upsertJob(job);

    try {
      let durationSec = scene.durationSec;
      let audioAssetId = scene.audioAssetId;
      let audioUrl = scene.audioUrl;

      if (scene.narrationText.trim()) {
        const audioDir = getProjectAssetDir(project.id, 'audio');
        const wavName = `sync_${scene.number}_${Date.now()}.wav`;
        const wavPath = path.join(audioDir, wavName);
        const tts = await generateSpeechWav({
          text: scene.narrationText,
          voice: scene.voice,
          language: project.language ?? 'hinglish',
          speed: 1.0,
          outWavPath: wavPath,
        });
        durationSec = Math.max(2, Math.ceil(tts.durationSec));
        audioAssetId = `aud-sync-${Date.now()}`;
        audioUrl = `/api/projects/${project.id}/assets/audio/${wavName}`;
        studioDb.addAudioAsset({
          id: audioAssetId,
          projectId: project.id,
          sceneId: scene.id,
          label: `Scene ${scene.number} Synced WAV`,
          sourceType: 'tts',
          voice: scene.voice,
          language: project.language ?? 'hinglish',
          speed: 1.0,
          volume: 1.0,
          filename: wavName,
          fileUrl: audioUrl,
          diskPath: wavPath,
          durationSec: tts.durationSec,
          sampleRate: tts.sampleRate,
          channels: tts.channels,
          isMaster: false,
          createdAt: new Date().toISOString(),
        });
      }

      const nextScenes = [...project.scenes];
      nextScenes[idx] = {
        ...scene,
        audioAssetId,
        audioUrl,
        durationSec,
        status: 'Synced',
        audioSyncedAt: new Date().toISOString(),
      };
      const savedProject = studioDb.saveProjectScenes(project.id, nextScenes);

      studioDb.upsertJob({
        ...job,
        progress: 100,
        etaSeconds: 0,
        status: 'completed',
        completedAt: new Date().toISOString(),
      });
      studioDb.addNotification({
        title: `Audio Synced • Scene ${scene.number}`,
        message: `Synced ${scene.voice.split(' ')[0]} WAV (${durationSec}s) and recalculated timeline.`,
        kind: 'success',
      });

      res.json({ job: { ...job, progress: 100, status: 'completed' }, scene: savedProject.scenes[idx], project: savedProject });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      studioDb.upsertJob({
        ...job,
        status: 'failed',
        errorMessage: msg,
        completedAt: new Date().toISOString(),
      });
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/projects/:projectId/research', async (req, res) => {
    const project = studioDb.getProject(req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const { query, notes } = (req.body ?? {}) as { query?: string; notes?: string };
    const topic = query?.trim() || project.topicBrief || project.title;

    const jobId = `job-res-${Date.now()}`;
    studioDb.upsertJob({
      id: jobId,
      projectId: project.id,
      type: 'research',
      title: `AI Research • ${topic.slice(0, 28)}`,
      taskDetail: 'Searching grounded references & generating 40 video ideas',
      nextTask: 'Select Top Idea',
      progress: 30,
      etaSeconds: 10,
      status: 'running',
      createdAt: new Date().toISOString(),
      dismissed: false,
    });

    try {
      const data = await researchTopicIdeas(topic, notes);
      const session = {
        id: `res-${Date.now()}`,
        projectId: project.id,
        query: topic,
        notes,
        ideas: data.ideas,
        sources: data.sources,
        createdAt: new Date().toISOString(),
      };
      studioDb.saveResearchSession(session);
      studioDb.upsertJob({
        id: jobId,
        projectId: project.id,
        type: 'research',
        title: `AI Research • ${topic.slice(0, 28)}`,
        taskDetail: `Generated ${data.ideas.length} ideas & ${data.sources.length} sources`,
        nextTask: 'Select idea in AI Research',
        progress: 100,
        etaSeconds: 0,
        status: 'completed',
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        dismissed: false,
      });
      res.json({ session, project: studioDb.getProject(project.id) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      studioDb.upsertJob({
        id: jobId,
        projectId: project.id,
        type: 'research',
        title: `AI Research • ${topic.slice(0, 28)}`,
        taskDetail: msg,
        nextTask: 'Retry',
        progress: 0,
        etaSeconds: 0,
        status: 'failed',
        errorMessage: msg,
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        dismissed: false,
      });
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/projects/:projectId/research/:sessionId/select', (req, res) => {
    const { ideaId } = (req.body ?? {}) as { ideaId?: string };
    if (!ideaId) {
      res.status(400).json({ error: 'ideaId is required' });
      return;
    }
    const updated = studioDb.selectResearchIdea(req.params.projectId, req.params.sessionId, ideaId);
    if (!updated) {
      res.status(404).json({ error: 'Research session not found' });
      return;
    }
    res.json({ session: updated, project: studioDb.getProject(req.params.projectId) });
  });

  app.post('/api/projects/:projectId/script/generate', async (req, res) => {
    const project = studioDb.getProject(req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const {
      language = 'hinglish',
      targetDurationSec = 45,
      topicTitle,
      coreConcept,
      openingHook,
      notes,
    } = (req.body ?? {}) as {
      language?: ScriptLanguage;
      targetDurationSec?: number;
      topicTitle?: string;
      coreConcept?: string;
      openingHook?: string;
      notes?: string;
    };

    const chosenIdea = project.latestResearch?.ideas.find(
      (i) => i.selected || i.id === project.latestResearch?.selectedIdeaId
    );

    try {
      const out = await generateProductionScript({
        topicTitle: topicTitle || chosenIdea?.title || project.title,
        coreConcept: coreConcept || chosenIdea?.coreConcept || project.topicBrief || project.title,
        openingHook: openingHook || chosenIdea?.openingHook || '',
        language,
        targetDurationSec,
        notes,
      });

      const saved = studioDb.saveScriptVersion({
        id: `script-${Date.now()}`,
        projectId: project.id,
        language,
        targetDurationSec,
        hookLine: out.hookLine,
        finalScript: out.finalScript,
        estimatedDurationSec: out.estimatedDurationSec,
        wordCount: out.wordCount,
        approved: false,
        createdAt: new Date().toISOString(),
      });

      res.status(201).json({ script: saved, project: studioDb.getProject(project.id) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.patch('/api/projects/:projectId/scripts/:scriptId', (req, res) => {
    const { finalScript, approved, language } = (req.body ?? {}) as {
      finalScript?: string;
      approved?: boolean;
      language?: ScriptLanguage;
    };
    const metrics =
      typeof finalScript === 'string'
        ? estimateReadingDurationSec(finalScript, language === 'english' ? 148 : 140)
        : undefined;

    const updated = studioDb.updateScriptVersion(req.params.scriptId, {
      finalScript,
      wordCount: metrics?.wordCount,
      estimatedDurationSec: metrics?.estimatedDurationSec,
      approved,
    });
    if (!updated) {
      res.status(404).json({ error: 'Script version not found' });
      return;
    }
    res.json({ script: updated, project: studioDb.getProject(req.params.projectId) });
  });

  app.post('/api/projects/:projectId/scenes/plan', async (req, res) => {
    const project = studioDb.getProject(req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const {
      scriptText,
      language = project.language ?? 'hinglish',
      voice = 'Kore (Hinglish Storyteller, 1.0x)',
      lightingPreset = 'Lite',
      generateTts = true,
      presetId = 'shorts-1080x1920',
    } = (req.body ?? {}) as {
      scriptText?: string;
      language?: ScriptLanguage;
      voice?: VoiceOption;
      lightingPreset?: LightingPreset;
      generateTts?: boolean;
      presetId?: RenderPresetId;
    };

    const latestScript = project.scripts?.[0];
    const finalScriptText = scriptText?.trim() || latestScript?.finalScript;
    if (!finalScriptText) {
      res.status(400).json({ error: 'No script text available to plan scenes.' });
      return;
    }

    try {
      const scenes = await planScenesFromScriptOrAudio({
        projectTitle: project.title,
        scriptText: finalScriptText,
        language,
        totalDurationSec: latestScript?.estimatedDurationSec ?? 32,
        voice,
        lightingPreset,
      });

      if (generateTts && !studioDb.getMasterAudioPath(project.id)) {
        const audioDir = getProjectAssetDir(project.id, 'audio');
        for (let i = 0; i < scenes.length; i += 1) {
          const s = scenes[i];
          const wavName = `scene_${s.number}_${Date.now()}.wav`;
          const wavPath = path.join(audioDir, wavName);
          const tts = await generateSpeechWav({
            text: s.narrationText,
            voice: s.voice,
            language,
            speed: 1.0,
            outWavPath: wavPath,
          });
          const assetId = `aud-${Date.now()}-${i + 1}`;
          const fileUrl = `/api/projects/${project.id}/assets/audio/${wavName}`;
          studioDb.addAudioAsset({
            id: assetId,
            projectId: project.id,
            sceneId: s.id,
            label: `Scene ${s.number} TTS`,
            sourceType: 'tts',
            voice: s.voice,
            language,
            speed: 1.0,
            volume: 1.0,
            filename: wavName,
            fileUrl,
            diskPath: wavPath,
            durationSec: tts.durationSec,
            sampleRate: tts.sampleRate,
            channels: tts.channels,
            isMaster: false,
            createdAt: new Date().toISOString(),
          });
          s.audioAssetId = assetId;
          s.audioUrl = fileUrl;
          s.durationSec = Math.max(2, Math.ceil(tts.durationSec));
          s.status = 'Synced';
        }
      }

      const isPortrait = presetId.includes('1080x1920') || presetId.includes('720x1280');
      const saved = studioDb.saveProjectScenes(project.id, recalculateSceneTimestamps(scenes), {
        status: 'In Production',
        language,
        resolution: presetId === 'shorts-1080x1920' ? '1080×1920' : presetId === 'draft-720x1280' ? '720×1280' : presetId === 'draft-1280x720' ? '1280×720' : '1920×1080',
        aspectRatio: isPortrait ? '9:16' : '16:9',
        fps: presetId.startsWith('draft') ? 15 : 24,
      });

      res.json({ project: saved });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/projects/:projectId/voice/tts', async (req, res) => {
    const project = studioDb.getProject(req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const {
      text,
      voice = 'Kore (Hinglish Storyteller, 1.0x)',
      language = project.language ?? 'hinglish',
      speed = 1.0,
      volume = 1.0,
      sceneId,
      label,
    } = (req.body ?? {}) as {
      text?: string;
      voice?: VoiceOption;
      language?: ScriptLanguage;
      speed?: number;
      volume?: number;
      sceneId?: string;
      label?: string;
    };

    if (!text || !text.trim()) {
      res.status(400).json({ error: 'Text is required for TTS generation.' });
      return;
    }

    try {
      const audioDir = getProjectAssetDir(project.id, 'audio');
      const wavName = `tts_${Date.now()}.wav`;
      const wavPath = path.join(audioDir, wavName);
      const tts = await generateSpeechWav({
        text: text.trim(),
        voice,
        language,
        speed,
        outWavPath: wavPath,
      });

      const fileUrl = `/api/projects/${project.id}/assets/audio/${wavName}`;
      const asset = studioDb.addAudioAsset({
        id: `aud-${Date.now()}`,
        projectId: project.id,
        sceneId,
        label: label || `TTS • ${voice.split(' ')[0]}`,
        sourceType: 'tts',
        voice,
        language,
        speed,
        volume,
        filename: wavName,
        fileUrl,
        diskPath: wavPath,
        durationSec: tts.durationSec,
        sampleRate: tts.sampleRate,
        channels: tts.channels,
        isMaster: !sceneId,
        createdAt: new Date().toISOString(),
      });

      res.status(201).json({ asset, project: studioDb.getProject(project.id) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/projects/:projectId/voice/upload', upload.single('audio'), async (req, res) => {
    const project = studioDb.getProject(req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Audio file is required.' });
      return;
    }

    try {
      const audioDir = getProjectAssetDir(project.id, 'audio');
      const ext = path.extname(file.originalname || '.wav').toLowerCase() || '.wav';
      const keptFilename = `master_original_${Date.now()}${ext}`;
      const keptPath = path.join(audioDir, keptFilename);
      fs.renameSync(file.path, keptPath);

      const probe = await probeAudioFile(keptPath);
      const mimeMap: Record<string, string> = {
        '.wav': 'audio/wav',
        '.mp3': 'audio/mp3',
        '.m4a': 'audio/mp4',
        '.ogg': 'audio/ogg',
        '.webm': 'audio/webm',
      };
      const mimeType = mimeMap[ext] ?? 'audio/wav';

      const audioDescriptionPrompt =
        typeof req.body?.audioDescriptionPrompt === 'string'
          ? req.body.audioDescriptionPrompt.trim()
          : '';

      const transcribed = await transcribeUploadedAudio({
        filePath: keptPath,
        mimeType,
        durationSec: probe.durationSec,
        languageHint: project.language ?? 'hinglish',
        audioDescriptionPrompt,
      });

      const fileUrl = `/api/projects/${project.id}/assets/audio/${keptFilename}`;
      const asset = studioDb.addAudioAsset({
        id: `aud-master-${Date.now()}`,
        projectId: project.id,
        label: `Master Upload (${file.originalname})`,
        sourceType: 'upload',
        language: project.language ?? 'hinglish',
        filename: keptFilename,
        fileUrl,
        diskPath: keptPath,
        durationSec: probe.durationSec,
        sampleRate: probe.sampleRate,
        channels: probe.channels,
        isMaster: true,
        transcriptText: transcribed.transcriptText,
        romanTranscriptText: transcribed.romanTranscriptText,
        createdAt: new Date().toISOString(),
      });

      const scenes = await planScenesFromScriptOrAudio({
        projectTitle: project.title,
        scriptText: transcribed.transcriptText,
        language: project.language ?? 'hinglish',
        voice: 'Kore (Hinglish Storyteller, 1.0x)',
        lightingPreset: 'Lite',
        audioDescriptionPrompt,
        segmentsOverride: transcribed.segments,
      });
      const updatedProject = studioDb.saveProjectScenes(project.id, scenes, {
        status: 'In Production',
        topicBrief: audioDescriptionPrompt || project.topicBrief,
      });

      res.status(201).json({ asset, project: updatedProject });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // One-click Quick Audio-to-Video (MP3/WAV/M4A -> transcribe -> prompt-guided 3D scenes -> real MP4 render)
  app.post('/api/quick-audio-to-video', upload.single('audio'), async (req, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Audio narration file (MP3/WAV/M4A/OGG) is required.' });
      return;
    }

    const rawTitle = typeof req.body?.title === 'string' && req.body.title.trim()
      ? req.body.title.trim()
      : path.basename(file.originalname || 'Audio Video', path.extname(file.originalname || ''));
    const audioPrompt = typeof req.body?.audioPrompt === 'string' ? req.body.audioPrompt.trim() : '';
    const videoFormat: 'short' | 'long' = req.body?.videoFormat === 'long' ? 'long' : 'short';
    const language: ScriptLanguage = req.body?.language === 'english' ? 'english' : 'hinglish';
    const lightingPreset: LightingPreset = req.body?.lightingPreset === 'Full' ? 'Full' : 'Lite';
    const runVoiceCleanup = String(req.body?.runVoiceCleanup) === 'true';
    const workspace = typeof req.body?.workspace === 'string' && req.body.workspace.trim()
      ? req.body.workspace.trim()
      : 'Personal Studio • V2';
    const requestedPreset = req.body?.presetId as RenderPresetId | undefined;
    const presetId: RenderPresetId =
      requestedPreset === 'draft-720x1280' ||
      requestedPreset === 'shorts-1080x1920' ||
      requestedPreset === 'draft-1280x720' ||
      requestedPreset === 'landscape-1920x1080'
        ? requestedPreset
        : videoFormat === 'long'
          ? 'draft-1280x720'
          : 'draft-720x1280';

    const isPortrait = presetId === 'draft-720x1280' || presetId === 'shorts-1080x1920';
    const resolutionLabel =
      presetId === 'shorts-1080x1920'
        ? '1080×1920'
        : presetId === 'draft-720x1280'
          ? '720×1280'
          : presetId === 'draft-1280x720'
            ? '1280×720'
            : '1920×1080';
    const fps = presetId.startsWith('draft') ? 15 : 24;

    try {
      const project = studioDb.createProject({
        title: rawTitle,
        topicBrief: audioPrompt || `Converted from audio narration: ${file.originalname}`,
        workspace,
        resolution: resolutionLabel,
        fps,
        aspectRatio: isPortrait ? '9:16' : '16:9',
        language,
      });

      const audioDir = getProjectAssetDir(project.id, 'audio');
      const ext = path.extname(file.originalname || '.mp3').toLowerCase() || '.mp3';
      const keptFilename = `master_original_${Date.now()}${ext}`;
      const keptPath = path.join(audioDir, keptFilename);
      fs.renameSync(file.path, keptPath);

      const probe = await probeAudioFile(keptPath);
      const mimeMap: Record<string, string> = {
        '.wav': 'audio/wav',
        '.mp3': 'audio/mp3',
        '.m4a': 'audio/mp4',
        '.ogg': 'audio/ogg',
        '.webm': 'audio/webm',
      };
      const mimeType = mimeMap[ext] ?? 'audio/mp3';

      const originalFileUrl = `/api/projects/${project.id}/assets/audio/${keptFilename}`;
      const originalAsset = studioDb.addAudioAsset({
        id: `aud-quick-${Date.now()}`,
        projectId: project.id,
        label: `Master Upload (${file.originalname})`,
        sourceType: 'upload',
        language,
        filename: keptFilename,
        fileUrl: originalFileUrl,
        diskPath: keptPath,
        durationSec: probe.durationSec,
        sampleRate: probe.sampleRate,
        channels: probe.channels,
        isMaster: !runVoiceCleanup,
        createdAt: new Date().toISOString(),
      });

      let activeAudioPath = keptPath;
      let activeDurationSec = probe.durationSec;

      if (runVoiceCleanup) {
        const cleanWavName = `cleaned_${Date.now()}.wav`;
        const cleanMp3Name = `cleaned_${Date.now()}.mp3`;
        const cleanWavPath = path.join(audioDir, cleanWavName);
        const cleanMp3Path = path.join(audioDir, cleanMp3Name);
        const cleanRes = await cleanVoiceoverAudio(keptPath, cleanWavPath, cleanMp3Path, {
          targetLufs: -16,
          truePeakLimitDb: -1.2,
        });
        studioDb.addAudioAsset({
          id: `aud-quick-clean-${Date.now()}`,
          projectId: project.id,
          label: `Cleaned Master (${file.originalname})`,
          sourceType: 'cleanup',
          language,
          filename: cleanWavName,
          fileUrl: `/api/projects/${project.id}/assets/audio/${cleanWavName}`,
          diskPath: cleanWavPath,
          durationSec: cleanRes.afterProbe.durationSec,
          sampleRate: cleanRes.afterProbe.sampleRate,
          channels: cleanRes.afterProbe.channels,
          isMaster: true,
          cleanedFromId: originalAsset.id,
          cleanupMetrics: {
            silenceCount: cleanRes.silenceSpans.length,
            shortenedSilences: cleanRes.shortenedSilences,
            beforeLufs: cleanRes.beforeLoudness.integratedLufs,
            afterLufs: cleanRes.afterLoudness.integratedLufs,
            beforeTruePeakDb: cleanRes.beforeLoudness.truePeakDb,
            afterTruePeakDb: cleanRes.afterLoudness.truePeakDb,
            mp3Url: `/api/projects/${project.id}/assets/audio/${cleanMp3Name}`,
          },
          createdAt: new Date().toISOString(),
        });
        activeAudioPath = cleanWavPath;
        activeDurationSec = cleanRes.afterProbe.durationSec;
      }

      const transcribed = await transcribeUploadedAudio({
        filePath: activeAudioPath,
        mimeType: runVoiceCleanup ? 'audio/wav' : mimeType,
        durationSec: activeDurationSec,
        languageHint: language,
        audioDescriptionPrompt: audioPrompt,
      });

      const scenes = await planScenesFromScriptOrAudio({
        projectTitle: project.title,
        scriptText: transcribed.transcriptText,
        language,
        totalDurationSec: activeDurationSec,
        voice: language === 'english' ? 'Arthur (Deep Narrative, 1.05x)' : 'Kore (Hinglish Storyteller, 1.0x)',
        lightingPreset,
        audioDescriptionPrompt: audioPrompt,
        segmentsOverride: transcribed.segments,
      });

      const updatedProject = studioDb.saveProjectScenes(project.id, scenes, {
        status: 'Rendering',
        topicBrief: audioPrompt || project.topicBrief,
        language,
      });

      const jobId = `job-a2v-${Date.now()}`;
      const abortCtrl = new AbortController();
      activeRenderAborts.set(jobId, abortCtrl);

      const job: StudioJob = {
        id: jobId,
        projectId: updatedProject.id,
        type: 'render',
        title: `Audio→Video • ${updatedProject.title}`,
        taskDetail: `Queued ${updatedProject.scenes.length} 3D scenes (${Math.round(activeDurationSec)}s audio)`,
        nextTask: 'FFprobe QC & playable MP4',
        progress: 6,
        etaSeconds: Math.max(15, Math.round(activeDurationSec * 1.4)),
        status: 'running',
        createdAt: new Date().toISOString(),
        dismissed: false,
      };
      studioDb.upsertJob(job);

      void (async () => {
        try {
          const out = await renderProjectToMp4({
            project: updatedProject,
            presetId,
            useRomanSubtitles: language === 'hinglish',
            signal: abortCtrl.signal,
            onProgress: (progress, taskDetail, etaSeconds) => {
              studioDb.upsertJob({ ...job, progress, taskDetail, etaSeconds, status: 'running' });
            },
          });
          studioDb.saveProjectScenes(updatedProject.id, updatedProject.scenes, { status: 'Exported' });
          studioDb.upsertJob({
            ...job,
            progress: 100,
            etaSeconds: 0,
            taskDetail: `Rendered ${out.filename} (${out.sizeMb} MB)`,
            status: 'completed',
            completedAt: new Date().toISOString(),
          });
          studioDb.addNotification({
            title: 'Audio-to-Video Ready',
            message: `${out.filename} (${out.sizeMb} MB) is ready to watch & download.`,
            kind: 'success',
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          studioDb.upsertJob({
            ...job,
            status: abortCtrl.signal.aborted ? 'cancelled' : 'failed',
            errorMessage: msg,
            taskDetail: msg,
            completedAt: new Date().toISOString(),
          });
        } finally {
          activeRenderAborts.delete(jobId);
        }
      })();

      res.status(202).json({
        project: updatedProject,
        job,
        durationSec: activeDurationSec,
        transcriptText: transcribed.transcriptText,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/projects/:projectId/voice/:assetId/inspect', async (req, res) => {
    const asset = studioDb.getAudioAssetWithPath(req.params.assetId);
    if (!asset || !fs.existsSync(asset.diskPath)) {
      res.status(404).json({ error: 'Audio asset not found' });
      return;
    }
    try {
      const probe = await probeAudioFile(asset.diskPath);
      const silences = await detectSilences(asset.diskPath, probe.durationSec);
      const loudness = await measureLoudness(asset.diskPath);
      res.json({ probe, silences, loudness });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/projects/:projectId/voice/:assetId/cleanup', async (req, res) => {
    const sourceAsset = studioDb.getAudioAssetWithPath(req.params.assetId);
    if (!sourceAsset || !fs.existsSync(sourceAsset.diskPath)) {
      res.status(404).json({ error: 'Source audio asset not found' });
      return;
    }
    const {
      noiseThresholdDb = -35,
      minPauseSec = 0.3,
      targetPauseSec = 0.22,
      targetLufs = -16,
      truePeakLimitDb = -1.2,
      setAsMaster = false,
    } = (req.body ?? {}) as {
      noiseThresholdDb?: number;
      minPauseSec?: number;
      targetPauseSec?: number;
      targetLufs?: number;
      truePeakLimitDb?: number;
      setAsMaster?: boolean;
    };

    try {
      const audioDir = getProjectAssetDir(req.params.projectId, 'audio');
      const cleanWavName = `cleaned_${Date.now()}.wav`;
      const cleanMp3Name = `cleaned_${Date.now()}.mp3`;
      const cleanWavPath = path.join(audioDir, cleanWavName);
      const cleanMp3Path = path.join(audioDir, cleanMp3Name);

      const result = await cleanVoiceoverAudio(sourceAsset.diskPath, cleanWavPath, cleanMp3Path, {
        noiseThresholdDb,
        minPauseSec,
        targetPauseSec,
        targetLufs,
        truePeakLimitDb,
      });

      const cleanWavUrl = `/api/projects/${req.params.projectId}/assets/audio/${cleanWavName}`;
      const cleanMp3Url = `/api/projects/${req.params.projectId}/assets/audio/${cleanMp3Name}`;

      const cleanedAsset = studioDb.addAudioAsset({
        id: `aud-clean-${Date.now()}`,
        projectId: req.params.projectId,
        label: `Cleaned • ${sourceAsset.label}`,
        sourceType: 'cleanup',
        voice: sourceAsset.voice,
        language: sourceAsset.language,
        filename: cleanWavName,
        fileUrl: cleanWavUrl,
        diskPath: cleanWavPath,
        durationSec: result.afterProbe.durationSec,
        sampleRate: result.afterProbe.sampleRate,
        channels: result.afterProbe.channels,
        isMaster: Boolean(setAsMaster),
        cleanedFromId: sourceAsset.id,
        cleanupMetrics: {
          silenceCount: result.silenceSpans.length,
          shortenedSilences: result.shortenedSilences,
          beforeLufs: result.beforeLoudness.integratedLufs,
          afterLufs: result.afterLoudness.integratedLufs,
          beforeTruePeakDb: result.beforeLoudness.truePeakDb,
          afterTruePeakDb: result.afterLoudness.truePeakDb,
          mp3Url: cleanMp3Url,
        },
        createdAt: new Date().toISOString(),
      });

      res.status(201).json({
        asset: cleanedAsset,
        result,
        project: studioDb.getProject(req.params.projectId),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/projects/:projectId/render', (req, res) => {
    const project = studioDb.getProject(req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const {
      presetId = 'draft-720x1280',
      useRomanSubtitles,
    } = (req.body ?? {}) as { presetId?: RenderPresetId; useRomanSubtitles?: boolean };

    const jobId = `job-render-${Date.now()}`;
    const abortCtrl = new AbortController();
    activeRenderAborts.set(jobId, abortCtrl);

    const job: StudioJob = {
      id: jobId,
      projectId: project.id,
      type: 'render',
      title: `${project.title} • MP4 Render`,
      taskDetail: `Initializing 3D Three.js + FFmpeg (${presetId})`,
      nextTask: 'Quality check & contact sheet',
      progress: 4,
      etaSeconds: 20,
      status: 'running',
      createdAt: new Date().toISOString(),
      dismissed: false,
    };
    studioDb.upsertJob(job);

    void (async () => {
      try {
        const resData = await renderProjectToMp4({
          project,
          presetId,
          useRomanSubtitles: useRomanSubtitles ?? (project.language === 'hinglish'),
          signal: abortCtrl.signal,
          onProgress: (progress, taskDetail, etaSeconds) => {
            studioDb.upsertJob({
              ...job,
              progress,
              taskDetail,
              etaSeconds,
              status: 'running',
            });
          },
        });
        studioDb.saveProjectScenes(project.id, project.scenes, { status: 'Exported' });
        studioDb.upsertJob({
          ...job,
          progress: 100,
          etaSeconds: 0,
          taskDetail: `Rendered ${resData.filename} (${resData.sizeMb} MB)`,
          status: 'completed',
          completedAt: new Date().toISOString(),
        });
        studioDb.addNotification({
          title: 'MP4 Render Complete',
          message: `${resData.filename} (${resData.sizeMb} MB) passed QC and is ready to play.`,
          kind: 'success',
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        studioDb.upsertJob({
          ...job,
          status: abortCtrl.signal.aborted ? 'cancelled' : 'failed',
          errorMessage: msg,
          taskDetail: msg,
          completedAt: new Date().toISOString(),
        });
        studioDb.addNotification({
          title: 'Render Failed',
          message: msg,
          kind: 'error',
        });
      } finally {
        activeRenderAborts.delete(jobId);
      }
    })();

    res.status(202).json({ job, project });
  });

  app.post('/api/projects/:projectId/export', (req, res) => {
    const project = studioDb.getProject(req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const { format, presetId } = (req.body ?? {}) as { format?: string; presetId?: RenderPresetId };

    if (format === 'Project Manifest JSON') {
      const versionNumber = studioDb.getNextExportVersion(project.id);
      const safeSlug = project.title.replace(/[^a-zA-Z0-9]+/g, '_');
      const filename = `${safeSlug}_v${versionNumber}_Manifest.json`;
      const expDir = getProjectAssetDir(project.id, 'exports');
      const manifestPath = path.join(expDir, filename);
      fs.writeFileSync(manifestPath, JSON.stringify(project, null, 2), 'utf-8');
      const expId = `exp-${Date.now()}`;
      const artifact = {
        id: expId,
        projectId: project.id,
        projectTitle: project.title,
        versionNumber,
        filename,
        format: 'Project Manifest JSON' as const,
        resolution: `${project.resolution} • ${project.fps}fps • ${project.aspectRatio}`,
        sizeMb: Number((fs.statSync(manifestPath).size / (1024 * 1024)).toFixed(3)),
        durationSec: project.scenes.reduce((a, s) => a + s.durationSec, 0),
        diskPath: manifestPath,
        status: 'Ready' as const,
        createdAt: new Date().toISOString(),
      };
      studioDb.upsertExport(artifact);
      res.status(201).json({ exportArtifact: artifact });
      return;
    }

    const chosenPreset: RenderPresetId =
      presetId ??
      (format?.includes('Shorts') || project.aspectRatio === '9:16'
        ? 'draft-720x1280'
        : 'draft-1280x720');

    const jobId = `job-exp-${Date.now()}`;
    const abortCtrl = new AbortController();
    activeRenderAborts.set(jobId, abortCtrl);

    const job: StudioJob = {
      id: jobId,
      projectId: project.id,
      type: 'export',
      title: `Export ${project.title}`,
      taskDetail: `Rendering playable MP4 (${chosenPreset})`,
      nextTask: 'FFprobe QC & Contact Sheet',
      progress: 5,
      etaSeconds: 22,
      status: 'running',
      createdAt: new Date().toISOString(),
      dismissed: false,
    };
    studioDb.upsertJob(job);
    studioDb.addNotification({
      title: 'Export Started',
      message: `Rendering ${project.title} (${chosenPreset}) to H.264/AAC MP4.`,
      kind: 'info',
    });

    void (async () => {
      try {
        const out = await renderProjectToMp4({
          project,
          presetId: chosenPreset,
          useRomanSubtitles: project.language === 'hinglish',
          signal: abortCtrl.signal,
          onProgress: (progress, taskDetail, etaSeconds) => {
            studioDb.upsertJob({
              ...job,
              progress,
              taskDetail,
              etaSeconds,
              status: 'running',
            });
          },
        });
        studioDb.saveProjectScenes(project.id, project.scenes, { status: 'Exported' });
        studioDb.upsertJob({
          ...job,
          progress: 100,
          etaSeconds: 0,
          taskDetail: `Exported ${out.filename} (${out.sizeMb} MB)`,
          status: 'completed',
          completedAt: new Date().toISOString(),
        });
        studioDb.addNotification({
          title: 'Export Ready',
          message: `${out.filename} (${out.sizeMb} MB) passed QC and is ready to download.`,
          kind: 'success',
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        studioDb.upsertJob({
          ...job,
          status: abortCtrl.signal.aborted ? 'cancelled' : 'failed',
          errorMessage: msg,
          taskDetail: msg,
          completedAt: new Date().toISOString(),
        });
        studioDb.addNotification({
          title: 'Export Failed',
          message: msg,
          kind: 'error',
        });
      } finally {
        activeRenderAborts.delete(jobId);
      }
    })();

    res.status(202).json({ job });
  });

  app.get('/api/projects/:projectId/agent', (req, res) => {
    const existing = studioDb.getAgentState(req.params.projectId);
    res.json({
      agent: existing ?? {
        projectId: req.params.projectId,
        status: 'idle',
        autoMode: false,
        currentStepLabel: 'Idle • Waiting for directive',
        progress: 0,
        topicQuery: '',
        language: 'hinglish',
        renderPreset: 'draft-720x1280',
        lightingPreset: 'Lite',
        voice: 'Kore (Hinglish Storyteller, 1.0x)',
        logs: [],
        updatedAt: new Date().toISOString(),
      },
    });
  });

  app.post('/api/projects/:projectId/agent/start', (req, res) => {
    const state = startAgentForProject(req.params.projectId, req.body ?? {});
    res.status(202).json({ agent: state });
  });

  app.post('/api/projects/:projectId/agent/pause', (req, res) => {
    const state = pauseAgentForProject(req.params.projectId);
    res.json({ agent: state });
  });

  app.post('/api/projects/:projectId/agent/resume', (req, res) => {
    const state = resumeAgentForProject(req.params.projectId);
    res.json({ agent: state });
  });

  app.post('/api/projects/:projectId/agent/cancel', (req, res) => {
    const state = cancelAgentForProject(req.params.projectId);
    res.json({ agent: state });
  });

  app.get('/api/exports', (_req, res) => {
    res.json({ exports: studioDb.listExports() });
  });

  app.get('/api/exports/:exportId/stream', (req, res) => {
    const found = studioDb.getExportDiskPath(req.params.exportId);
    if (!found || !found.diskPath || !fs.existsSync(found.diskPath)) {
      res.status(404).json({ error: 'Exported video file not found on disk.' });
      return;
    }
    const filePath = found.diskPath;
    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;
    const contentType = filePath.endsWith('.mp4') ? 'video/mp4' : 'application/octet-stream';

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const chunksize = end - start + 1;
      const stream = fs.createReadStream(filePath, { start, end });
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunksize,
        'Content-Type': contentType,
      });
      stream.pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': fileSize,
        'Content-Type': contentType,
      });
      fs.createReadStream(filePath).pipe(res);
    }
  });

  app.get('/api/exports/:exportId/download', (req, res) => {
    const found = studioDb.getExportDiskPath(req.params.exportId);
    if (!found) {
      res.status(404).json({ error: 'Export not found' });
      return;
    }
    if (found.diskPath && fs.existsSync(found.diskPath)) {
      res.download(found.diskPath, found.filename);
      return;
    }
    const project = studioDb.getProject(found.projectId);
    res.setHeader('Content-Disposition', `attachment; filename="${found.filename}.manifest.json"`);
    res.json({ project });
  });

  app.get('/api/projects/:projectId/assets/:sub/:filename', (req, res) => {
    const { projectId, sub, filename } = req.params;
    if (sub !== 'audio' && sub !== 'renders' && sub !== 'exports') {
      res.status(400).json({ error: 'Invalid asset folder' });
      return;
    }
    const safeFile = path.basename(filename);
    const fullPath = path.join(getProjectAssetDir(projectId, sub), safeFile);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }
    res.sendFile(fullPath);
  });

  app.get('/api/jobs', (_req, res) => {
    const settings = studioDb.getSettings();
    res.json({
      jobs: studioDb.listJobs(),
      notifications: studioDb.listNotifications(),
      storageUsedGb: settings.storageUsedGb,
      storageLimitGb: settings.storageLimitGb,
    });
  });

  app.post('/api/jobs/:jobId/cancel', (req, res) => {
    const ctrl = activeRenderAborts.get(req.params.jobId);
    if (ctrl) ctrl.abort();
    res.json({ ok: true });
  });

  app.post('/api/jobs/:jobId/dismiss', (req, res) => {
    studioDb.dismissJob(req.params.jobId);
    res.json({ ok: true });
  });

  app.post('/api/notifications/read-all', (_req, res) => {
    studioDb.markAllNotificationsRead();
    res.json({ notifications: studioDb.listNotifications() });
  });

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
