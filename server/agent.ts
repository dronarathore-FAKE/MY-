import path from 'path';
import type {
  AgentLogEntry,
  AutonomousAgentState,
  LightingPreset,
  RenderPresetId,
  ScriptLanguage,
  VoiceOption,
} from '../src/lib/timeline';
import { getProjectAssetDir, studioDb } from './db';
import {
  generateProductionScript,
  generateSpeechWav,
  planScenesFromScriptOrAudio,
  researchTopicIdeas,
} from './geminiService';
import { renderProjectToMp4 } from './renderPipeline';

interface AgentControl {
  paused: boolean;
  cancelled: boolean;
  abortCtrl: AbortController;
}

const activeAgents = new Map<string, AgentControl>();

function appendLog(
  state: AutonomousAgentState,
  step: string,
  message: string,
  level: AgentLogEntry['level'] = 'info'
): AutonomousAgentState {
  const entry: AgentLogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: new Date().toISOString(),
    step,
    message,
    level,
  };
  const next: AutonomousAgentState = {
    ...state,
    logs: [...state.logs.slice(-60), entry],
    updatedAt: new Date().toISOString(),
  };
  studioDb.saveAgentState(next);
  return next;
}

async function waitIfPausedOrCancelled(projectId: string, state: AutonomousAgentState): Promise<void> {
  const ctrl = activeAgents.get(projectId);
  if (!ctrl) return;
  while (ctrl.paused && !ctrl.cancelled) {
    studioDb.saveAgentState({
      ...state,
      status: 'paused',
      currentStepLabel: 'Paused by user',
      updatedAt: new Date().toISOString(),
    });
    await new Promise((r) => setTimeout(r, 400));
  }
  if (ctrl.cancelled) {
    throw new Error('Agent workflow cancelled by user.');
  }
}

export function startAgentForProject(
  projectId: string,
  options: {
    topicQuery?: string;
    language?: ScriptLanguage;
    renderPreset?: RenderPresetId;
    lightingPreset?: LightingPreset;
    voice?: VoiceOption;
    autoMode?: boolean;
  }
): AutonomousAgentState {
  const existingCtrl = activeAgents.get(projectId);
  if (existingCtrl) {
    existingCtrl.cancelled = true;
    existingCtrl.abortCtrl.abort();
  }

  const project = studioDb.getProject(projectId);
  if (!project) throw new Error('Project not found');

  const ctrl: AgentControl = {
    paused: false,
    cancelled: false,
    abortCtrl: new AbortController(),
  };
  activeAgents.set(projectId, ctrl);

  const prev = studioDb.getAgentState(projectId);
  let state: AutonomousAgentState = {
    projectId,
    status: 'researching',
    autoMode: Boolean(options.autoMode),
    currentStepLabel: 'Starting autonomous production pipeline',
    progress: 5,
    topicQuery: options.topicQuery?.trim() || project.topicBrief || project.title,
    language: options.language ?? prev?.language ?? project.language ?? 'hinglish',
    renderPreset: options.renderPreset ?? prev?.renderPreset ?? 'draft-720x1280',
    lightingPreset: options.lightingPreset ?? prev?.lightingPreset ?? 'Lite',
    voice: options.voice ?? prev?.voice ?? 'Kore (Hinglish Storyteller, 1.0x)',
    logs: prev?.logs ?? [],
    updatedAt: new Date().toISOString(),
  };
  state = appendLog(state, 'Agent Init', `Started pipeline (${state.autoMode ? 'Full Auto' : 'Approval Gate'} mode)`);

  void runAgentLoop(projectId, state, ctrl);
  return state;
}

async function runAgentLoop(
  projectId: string,
  initialState: AutonomousAgentState,
  ctrl: AgentControl
): Promise<void> {
  let state = initialState;
  try {
    let project = studioDb.getProject(projectId);
    if (!project) throw new Error('Project not found');

    // Step 1: Topic Research if not selected yet
    let research = project.latestResearch;
    let selectedIdea = research?.ideas.find((i) => i.selected || i.id === research?.selectedIdeaId);

    if (!selectedIdea) {
      await waitIfPausedOrCancelled(projectId, state);
      state = { ...state, status: 'researching', currentStepLabel: 'Researching 40 curiosity video ideas', progress: 15 };
      state = appendLog(state, 'Topic Research', `Researching "${state.topicQuery}" with Gemini...`);
      const resData = await researchTopicIdeas(state.topicQuery);
      research = {
        id: `res-${Date.now()}`,
        projectId,
        query: state.topicQuery,
        ideas: resData.ideas,
        sources: resData.sources,
        createdAt: new Date().toISOString(),
      };
      studioDb.saveResearchSession(research);

      const currentResearch = research;
      if (state.autoMode) {
        const best = currentResearch.ideas.find((i) => i.isTop5 && i.top5Rank === 1) ?? currentResearch.ideas[0];
        if (best) {
          studioDb.selectResearchIdea(projectId, currentResearch.id, best.id);
          selectedIdea = best;
          state = appendLog(state, 'Topic Selected', `Auto-selected Top #1 idea: "${best.title}"`, 'success');
        }
      } else {
        state = {
          ...state,
          status: 'awaiting_topic_approval',
          currentStepLabel: 'Waiting for user to select a topic idea in AI Research',
          progress: 22,
        };
        state = appendLog(state, 'Approval Gate', 'Generated 40 ideas + Top 5. Select an idea and click Resume / Continue.', 'warning');
        return;
      }
    }

    // Step 2: Script Writing
    project = studioDb.getProject(projectId)!;
    let latestScript = project.scripts?.[0];
    if (!latestScript || (!latestScript.approved && !state.autoMode)) {
      if (!latestScript) {
        await waitIfPausedOrCancelled(projectId, state);
        const isLongPreset =
          state.renderPreset === 'draft-1280x720' || state.renderPreset === 'landscape-1920x1080';
        const defaultTargetDur = isLongPreset ? 300 : 60;
        state = { ...state, status: 'writing_script', currentStepLabel: `Writing ${isLongPreset ? '5-min Long' : '60s Short'} narration script`, progress: 35 };
        state = appendLog(state, 'Script Studio', `Drafting ${state.language} script (~${defaultTargetDur}s) for "${selectedIdea?.title || project.title}"...`);
        const out = await generateProductionScript({
          topicTitle: selectedIdea?.title || project.title,
          coreConcept: selectedIdea?.coreConcept || project.topicBrief || project.title,
          openingHook: selectedIdea?.openingHook || '',
          language: state.language,
          targetDurationSec: defaultTargetDur,
        });
        latestScript = studioDb.saveScriptVersion({
          id: `script-${Date.now()}`,
          projectId,
          language: state.language,
          targetDurationSec: defaultTargetDur,
          hookLine: out.hookLine,
          finalScript: out.finalScript,
          estimatedDurationSec: out.estimatedDurationSec,
          wordCount: out.wordCount,
          approved: state.autoMode,
          createdAt: new Date().toISOString(),
        });
        state = appendLog(state, 'Script Ready', `Drafted ${out.wordCount} words (~${out.estimatedDurationSec}s)`, 'success');
      }

      if (!latestScript.approved) {
        state = {
          ...state,
          status: 'awaiting_script_approval',
          currentStepLabel: 'Waiting for script review & approval in Script Studio',
          progress: 42,
        };
        state = appendLog(state, 'Script Approval Gate', 'Review or edit the script, then Approve Script & Resume Agent.', 'warning');
        return;
      }
    }

    // Step 3: Scene Planning + TTS Generation
    await waitIfPausedOrCancelled(projectId, state);
    state = { ...state, status: 'planning_scenes', currentStepLabel: 'Planning 3D stick-figure scenes & camera framing', progress: 54 };
    state = appendLog(state, '3D Scene Director', 'Generating scene shotlist, character rigs & camera movements...');
    const planned = await planScenesFromScriptOrAudio({
      projectTitle: project.title,
      scriptText: latestScript.finalScript,
      language: state.language,
      totalDurationSec: latestScript.estimatedDurationSec,
      voice: state.voice,
      lightingPreset: state.lightingPreset,
    });

    const masterAudio = studioDb.getMasterAudioPath(projectId);
    if (!masterAudio) {
      state = { ...state, status: 'generating_voice', currentStepLabel: 'Synthesizing Gemini TTS narration WAVs', progress: 64 };
      state = appendLog(state, 'Voice Studio', `Synthesizing ${planned.length} scene narration WAV tracks...`);
      const audioDir = getProjectAssetDir(projectId, 'audio');
      for (let i = 0; i < planned.length; i += 1) {
        await waitIfPausedOrCancelled(projectId, state);
        const s = planned[i];
        const wavName = `agent_scene_${s.number}_${Date.now()}.wav`;
        const wavPath = path.join(audioDir, wavName);
        const tts = await generateSpeechWav({
          text: s.narrationText,
          voice: state.voice,
          language: state.language,
          speed: 1.0,
          outWavPath: wavPath,
        });
        const assetId = `aud-agent-${Date.now()}-${i + 1}`;
        const fileUrl = `/api/projects/${projectId}/assets/audio/${wavName}`;
        studioDb.addAudioAsset({
          id: assetId,
          projectId,
          sceneId: s.id,
          label: `Agent Scene ${s.number}`,
          sourceType: 'tts',
          voice: state.voice,
          language: state.language,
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
    } else {
      state = appendLog(state, 'Master Audio Preserved', 'Using user-uploaded master voiceover untouched.');
    }

    const savedProject = studioDb.saveProjectScenes(projectId, planned, { status: 'In Production' });
    state = appendLog(state, 'Scenes Planned', `Saved ${savedProject.scenes.length} 3D scenes (${savedProject.totalDurationSec}s)`, 'success');

    // Step 4: Render Real MP4 + FFprobe Quality Check
    await waitIfPausedOrCancelled(projectId, state);
    state = { ...state, status: 'rendering_video', currentStepLabel: `Rendering 3D Three.js video (${state.renderPreset})`, progress: 74 };
    state = appendLog(state, 'Render Engine', `Launching headless WebGL + FFmpeg render (${state.renderPreset})...`);

    const renderRes = await renderProjectToMp4({
      project: savedProject,
      presetId: state.renderPreset,
      useRomanSubtitles: state.language === 'hinglish',
      signal: ctrl.abortCtrl.signal,
      onProgress: (pct, detail) => {
        const mapped = 74 + Math.round((pct / 100) * 24);
        state = { ...state, progress: Math.min(98, mapped), currentStepLabel: detail, updatedAt: new Date().toISOString() };
        studioDb.saveAgentState(state);
      },
    });

    studioDb.saveProjectScenes(projectId, savedProject.scenes, { status: 'Exported' });
    state = {
      ...state,
      status: 'completed',
      currentStepLabel: `Completed • ${renderRes.filename} (${renderRes.sizeMb} MB)`,
      progress: 100,
    };
    state = appendLog(
      state,
      'Quality Check',
      `Export ready (${renderRes.filename}, QC ${renderRes.qualityCheck.passed ? 'PASSED' : 'WARNING'})`,
      renderRes.qualityCheck.passed ? 'success' : 'warning'
    );
    studioDb.addNotification({
      title: 'Autonomous Production Complete',
      message: `${renderRes.filename} (${renderRes.sizeMb} MB) rendered and verified.`,
      kind: 'success',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isCancel = ctrl.cancelled || msg.toLowerCase().includes('cancelled');
    state = {
      ...state,
      status: isCancel ? 'cancelled' : 'failed',
      currentStepLabel: isCancel ? 'Cancelled by user' : `Failed: ${msg}`,
      errorMessage: msg,
    };
    appendLog(state, isCancel ? 'Cancelled' : 'Error', msg, isCancel ? 'warning' : 'error');
  } finally {
    if (activeAgents.get(projectId) === ctrl) {
      activeAgents.delete(projectId);
    }
  }
}

export function pauseAgentForProject(projectId: string): AutonomousAgentState | undefined {
  const ctrl = activeAgents.get(projectId);
  if (ctrl) ctrl.paused = true;
  const st = studioDb.getAgentState(projectId);
  if (!st) return undefined;
  return appendLog({ ...st, status: 'paused', currentStepLabel: 'Paused by user' }, 'Paused', 'Agent execution paused.', 'warning');
}

export function resumeAgentForProject(projectId: string): AutonomousAgentState {
  const ctrl = activeAgents.get(projectId);
  const st = studioDb.getAgentState(projectId);
  if (ctrl && ctrl.paused) {
    ctrl.paused = false;
    return appendLog({ ...(st ?? { projectId, status: 'researching', autoMode: false, currentStepLabel: 'Resuming', progress: 20, topicQuery: '', language: 'hinglish', renderPreset: 'draft-720x1280', lightingPreset: 'Lite', voice: 'Kore (Hinglish Storyteller, 1.0x)', logs: [], updatedAt: new Date().toISOString() }), status: 'researching', currentStepLabel: 'Resuming pipeline' }, 'Resumed', 'Resuming paused pipeline.');
  }
  return startAgentForProject(projectId, {
    topicQuery: st?.topicQuery,
    language: st?.language,
    renderPreset: st?.renderPreset,
    lightingPreset: st?.lightingPreset,
    voice: st?.voice,
    autoMode: st?.autoMode,
  });
}

export function cancelAgentForProject(projectId: string): AutonomousAgentState | undefined {
  const ctrl = activeAgents.get(projectId);
  if (ctrl) {
    ctrl.cancelled = true;
    ctrl.abortCtrl.abort();
  }
  const st = studioDb.getAgentState(projectId);
  if (!st) return undefined;
  return appendLog({ ...st, status: 'cancelled', currentStepLabel: 'Cancelled by user' }, 'Cancelled', 'Workflow cancelled.', 'warning');
}
