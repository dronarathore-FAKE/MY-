import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Pause,
  Play,
  RefreshCw,
  Square,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import {
  RENDER_PRESETS,
  type AutonomousAgentState,
  type LightingPreset,
  type ProjectDetail,
  type RenderPresetId,
  type ScriptLanguage,
  type StudioJob,
  type VoiceOption,
} from '../lib/timeline';

interface AgentQueueViewProps {
  project: ProjectDetail;
  jobs: StudioJob[];
  agentState?: AutonomousAgentState;
  onTriggerRender: () => void;
  onRefreshAgent: () => Promise<void>;
  onJumpToSection: (sec: 'research' | 'script' | 'exports' | 'editor') => void;
}

const VOICES: VoiceOption[] = [
  'Kore (Hinglish Storyteller, 1.0x)',
  'Puck (Energetic Host, 1.05x)',
  'Arthur (Deep Narrative, 1.05x)',
  'Elena (Documentary Warm, 1.0x)',
  'Marcus (Broadcast, 1.0x)',
];

export function AgentQueueView({
  project,
  jobs,
  agentState,
  onTriggerRender,
  onRefreshAgent,
  onJumpToSection,
}: AgentQueueViewProps) {
  const [topicQuery, setTopicQuery] = useState(
    agentState?.topicQuery || project.topicBrief || project.title
  );
  const [language, setLanguage] = useState<ScriptLanguage>(
    agentState?.language || project.language || 'hinglish'
  );
  const [voice, setVoice] = useState<VoiceOption>(
    agentState?.voice || 'Kore (Hinglish Storyteller, 1.0x)'
  );
  const [renderPreset, setRenderPreset] = useState<RenderPresetId>(
    agentState?.renderPreset || 'draft-720x1280'
  );
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>(
    agentState?.lightingPreset || 'Lite'
  );
  const [autoMode, setAutoMode] = useState<boolean>(agentState?.autoMode ?? false);
  const [busy, setBusy] = useState(false);

  const isRunning =
    agentState &&
    ['researching', 'writing_script', 'planning_scenes', 'generating_voice', 'rendering_video', 'quality_checking'].includes(
      agentState.status
    );
  const isWaitingGate =
    agentState &&
    (agentState.status === 'awaiting_topic_approval' ||
      agentState.status === 'awaiting_script_approval' ||
      agentState.status === 'paused');

  const callAgentEndpoint = async (action: 'start' | 'pause' | 'resume' | 'cancel') => {
    setBusy(true);
    try {
      await fetch(`/api/projects/${project.id}/agent/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body:
          action === 'start'
            ? JSON.stringify({
                topicQuery: topicQuery.trim() || project.title,
                language,
                voice,
                renderPreset,
                lightingPreset,
                autoMode,
              })
            : undefined,
      });
      await onRefreshAgent();
    } finally {
      setBusy(false);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    await fetch(`/api/jobs/${jobId}/cancel`, { method: 'POST' });
    await onRefreshAgent();
  };

  return (
    <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-5">
      <div className="border-b border-[#292A32] pb-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold text-white">
            Render Queue &amp; Autonomous AI Production Agent
          </h1>
          <p className="text-xs text-[#8B8E98]">
            Execute end-to-end research, script, TTS, 3D WebGL scene rendering, and FFmpeg MP4 packaging.
          </p>
        </div>
        <button
          type="button"
          onClick={onTriggerRender}
          className="h-8 px-3.5 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] text-xs text-white font-medium flex items-center gap-1.5"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Queue Master MP4 Render</span>
        </button>
      </div>

      {/* Autonomous Producer Agent Console */}
      <div className="p-4 rounded-md bg-[#17181D] border border-[#292A32] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#9560F5]" />
            <h2 className="text-xs font-semibold text-white">
              Autonomous AI Producer — {project.title}
            </h2>
          </div>
          <span className="px-2 py-0.5 rounded bg-[#222430] text-[11px] font-mono-tabular text-[#D1D5DB]">
            {agentState?.status?.replace(/_/g, ' ').toUpperCase() || 'IDLE'} •{' '}
            {agentState?.progress ?? 0}%
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="md:col-span-2 lg:col-span-3">
            <label className="block text-[10.5px] text-[#9CA3AF] mb-1">
              Production Topic Directive
            </label>
            <input
              type="text"
              value={topicQuery}
              onChange={(e) => setTopicQuery(e.target.value)}
              placeholder="e.g., Lal Bihari Mritak: Dead On Paper (Azamgarh true curiosity story)"
              className="w-full h-8 px-2.5 rounded bg-[#121318] border border-[#292A32] focus:border-[#9560F5] focus:outline-none text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[10.5px] text-[#9CA3AF] mb-1">Script Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as ScriptLanguage)}
              className="w-full h-8 px-2 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
            >
              <option value="hinglish">Hinglish (Hindi + English)</option>
              <option value="english">English</option>
            </select>
          </div>

          <div>
            <label className="block text-[10.5px] text-[#9CA3AF] mb-1">
              Render Preset (Short min 60s • Long min 5 min)
            </label>
            <select
              value={renderPreset}
              onChange={(e) => setRenderPreset(e.target.value as RenderPresetId)}
              className="w-full h-8 px-2 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
            >
              {RENDER_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.aspectRatio === '9:16' ? 'Short (min 60s) • ' : 'Long (min 5m) • '}
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10.5px] text-[#9CA3AF] mb-1">Voice &amp; Lighting</label>
            <div className="flex gap-1.5">
              <select
                value={voice}
                onChange={(e) => setVoice(e.target.value as VoiceOption)}
                className="flex-1 h-8 px-2 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
              >
                {VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v.split(' ')[0]}
                  </option>
                ))}
              </select>
              <select
                value={lightingPreset}
                onChange={(e) => setLightingPreset(e.target.value as LightingPreset)}
                className="w-20 h-8 px-2 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
              >
                <option value="Lite">Lite</option>
                <option value="Full">Full</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="flex items-center gap-2 text-xs text-[#D1D5DB] cursor-pointer">
            <input
              type="checkbox"
              checked={autoMode}
              onChange={(e) => setAutoMode(e.target.checked)}
              className="accent-[#9560F5]"
            />
            <span>Full Auto Mode (skip topic &amp; script approval gates)</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => callAgentEndpoint('start')}
              className="h-8 px-3.5 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] disabled:opacity-60 text-white text-xs font-medium flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start Agent</span>
            </button>

            {isRunning && (
              <button
                type="button"
                disabled={busy}
                onClick={() => callAgentEndpoint('pause')}
                className="h-8 px-3 rounded-md bg-[#232530] hover:bg-[#2F3242] text-xs text-white flex items-center gap-1.5"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>
            )}

            {isWaitingGate && (
              <button
                type="button"
                disabled={busy}
                onClick={() => callAgentEndpoint('resume')}
                className="h-8 px-3 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs text-white font-medium flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Resume / Continue</span>
              </button>
            )}

            {(isRunning || isWaitingGate) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => callAgentEndpoint('cancel')}
                className="h-8 px-3 rounded-md bg-[#2A1D24] hover:bg-[#3A242F] border border-red-500/30 text-xs text-red-200 flex items-center gap-1.5"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Cancel</span>
              </button>
            )}
          </div>
        </div>

        {/* Progress + Gate Quick Links */}
        {agentState && agentState.status !== 'idle' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#E5E7EB]">{agentState.currentStepLabel}</span>
              <span className="font-mono-tabular text-[#A57AFF]">{agentState.progress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#242632] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  agentState.status === 'completed'
                    ? 'bg-emerald-500'
                    : agentState.status === 'failed' || agentState.status === 'cancelled'
                      ? 'bg-red-500'
                      : 'bg-[#9560F5]'
                }`}
                style={{ width: `${agentState.progress}%` }}
              />
            </div>

            {agentState.status === 'awaiting_topic_approval' && (
              <div className="p-2.5 rounded bg-amber-500/10 border border-amber-500/30 flex items-center justify-between text-xs text-amber-200">
                <span>40 topic ideas generated. Select your favorite in AI Research, then click Resume.</span>
                <button
                  type="button"
                  onClick={() => onJumpToSection('research')}
                  className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-medium"
                >
                  Open AI Research
                </button>
              </div>
            )}

            {agentState.status === 'awaiting_script_approval' && (
              <div className="p-2.5 rounded bg-amber-500/10 border border-amber-500/30 flex items-center justify-between text-xs text-amber-200">
                <span>Script ready for review. Approve it in Script Studio, then click Resume.</span>
                <button
                  type="button"
                  onClick={() => onJumpToSection('script')}
                  className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-medium"
                >
                  Open Script Studio
                </button>
              </div>
            )}

            {agentState.status === 'completed' && (
              <div className="p-2.5 rounded bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-xs text-emerald-200">
                <span>MP4 rendered &amp; quality-checked! Play or download in Exports.</span>
                <button
                  type="button"
                  onClick={() => onJumpToSection('exports')}
                  className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 font-medium"
                >
                  Open Exports
                </button>
              </div>
            )}

            {agentState.logs.length > 0 && (
              <div className="max-h-40 overflow-y-auto rounded bg-[#111217] border border-[#242632] p-2.5 space-y-1 font-mono-tabular text-[10.5px]">
                {agentState.logs.map((log) => (
                  <div key={log.id} className="flex items-start gap-2">
                    <span className="text-[#6B6E78] shrink-0">[{log.step}]</span>
                    <span
                      className={
                        log.level === 'error'
                          ? 'text-red-400'
                          : log.level === 'warning'
                            ? 'text-amber-300'
                            : log.level === 'success'
                              ? 'text-emerald-300'
                              : 'text-[#D1D5DB]'
                      }
                    >
                      {log.message}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Render & Synthesis Jobs List */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-semibold text-[#E5E7EB]">
          Backend Render &amp; Synthesis Jobs ({jobs.length})
        </h2>
        {jobs.length === 0 ? (
          <div className="p-4 rounded-md bg-[#17181D] border border-[#292A32] text-xs text-[#8B8E98]">
            No background render jobs yet. Start a render or launch the Autonomous Agent above.
          </div>
        ) : (
          jobs.map((job) => (
            <div
              key={job.id}
              className="p-3.5 rounded-md bg-[#17181D] border border-[#292A32] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-white">
                  {job.status === 'completed' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : job.status === 'failed' || job.status === 'cancelled' ? (
                    <XCircle className="w-4 h-4 text-red-400" />
                  ) : (
                    <RefreshCw className="w-4 h-4 text-[#9560F5] animate-spin" />
                  )}
                  <span>{job.title}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono-tabular text-[#9CA3AF]">
                    {job.status === 'completed'
                      ? 'Completed • 100%'
                      : job.status === 'failed' || job.status === 'cancelled'
                        ? job.status.toUpperCase()
                        : `${job.progress}% • ETA ${job.etaSeconds}s`}
                  </span>
                  {(job.status === 'running' || job.status === 'queued') && (
                    <button
                      type="button"
                      onClick={() => handleCancelJob(job.id)}
                      className="px-2 py-0.5 rounded bg-[#2A1D24] text-[10.5px] text-red-200 hover:bg-[#3A242F]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#242632] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    job.status === 'completed'
                      ? 'bg-emerald-500'
                      : job.status === 'failed' || job.status === 'cancelled'
                        ? 'bg-red-500'
                        : 'bg-[#9560F5]'
                  }`}
                  style={{ width: `${job.progress}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#8B8E98]">
                <span className="flex items-center gap-1">
                  {job.status === 'failed' && <AlertTriangle className="w-3 h-3 text-red-400" />}
                  <span>{job.taskDetail}</span>
                </span>
                <span>Next: {job.nextTask}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
