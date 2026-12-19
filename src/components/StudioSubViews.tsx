import {
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  Layers,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  FORMAT_RULES,
  RENDER_PRESETS,
  estimateReadingDurationSec,
  formatTimeMMSS,
  type AutonomousAgentState,
  type ExportArtifact,
  type LightingPreset,
  type ProjectDetail,
  type ProjectSummary,
  type RenderPresetId,
  type ResearchIdea,
  type Scene,
  type ScriptLanguage,
  type StudioJob,
  type StudioSection,
  type VoiceOption,
} from '../lib/timeline';
import { AgentQueueView } from './AgentQueueView';
import { QuickAudioToVideoView } from './QuickAudioToVideoView';
import { VoiceStudioView } from './VoiceStudioView';

interface StudioSubViewsProps {
  section: Exclude<StudioSection, 'editor'>;
  project: ProjectDetail;
  projects: ProjectSummary[];
  jobs: StudioJob[];
  exports: ExportArtifact[];
  agentState?: AutonomousAgentState;
  workspace: string;
  activeModel: string;
  storageUsedGb: number;
  storageLimitGb: number;
  onSelectSection: (section: StudioSection) => void;
  onSwitchProject: (projectId: string) => void;
  onProjectCreated: (projectId: string) => Promise<void>;
  onRefreshProject: () => Promise<void>;
  onRefreshAgent: () => Promise<void>;
  onOpenSceneInEditor: (scene: Scene) => void;
  onUpdateScene: (sceneId: string, updates: Partial<Scene>) => Promise<void>;
  onTriggerRender: () => void;
  onOpenExportModal: () => void;
  onUpdateStudioSettings: (workspace: string, activeModel: string) => Promise<void>;
}

interface DiagnosticsInfo {
  platform: string;
  nodeVersion: string;
  geminiConfigured: boolean;
  elevenLabsConfigured?: boolean;
  ttsEngine: string;
  kokoroAvailable: boolean;
  remotionBundled: boolean;
  externalSkillsBundled: boolean;
  renderEngine: string;
  database: string;
}

export function StudioSubViews({
  section,
  project,
  projects,
  jobs,
  exports,
  agentState,
  workspace,
  activeModel,
  storageUsedGb,
  storageLimitGb,
  onSelectSection,
  onSwitchProject,
  onProjectCreated,
  onRefreshProject,
  onRefreshAgent,
  onOpenSceneInEditor,
  onUpdateScene,
  onTriggerRender,
  onOpenExportModal,
  onUpdateStudioSettings,
}: StudioSubViewsProps) {
  const [projectFilter, setProjectFilter] = useState('');
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTopicBrief, setNewTopicBrief] = useState('');
  const [newLanguage, setNewLanguage] = useState<ScriptLanguage>('hinglish');
  const [newAspect, setNewAspect] = useState<'9:16' | '16:9'>('9:16');
  const [creatingProject, setCreatingProject] = useState(false);

  // Research state
  const [researchQuery, setResearchQuery] = useState(project.topicBrief || project.title);
  const [researchNotes, setResearchNotes] = useState('');
  const [ideaFilter, setIdeaFilter] = useState<'All' | 'Top 5' | ResearchIdea['category']>('All');
  const [runningResearch, setRunningResearch] = useState(false);
  const [researchError, setResearchError] = useState<string | null>(null);

  // Script studio state
  const latestScript = project.scripts?.[0];
  const [scriptLang, setScriptLang] = useState<ScriptLanguage>(
    latestScript?.language ?? project.language ?? 'hinglish'
  );
  const [targetDurationSec, setTargetDurationSec] = useState<number>(
    latestScript?.targetDurationSec ?? FORMAT_RULES.short.defaultDurationSec
  );
  const [scriptDraft, setScriptDraft] = useState<string>(
    latestScript?.finalScript ?? project.scenes.map((s) => s.narrationText).join(' ')
  );
  const [planPreset, setPlanPreset] = useState<RenderPresetId>('draft-720x1280');
  const [planLighting, setPlanLighting] = useState<LightingPreset>('Lite');
  const [planVoice, setPlanVoice] = useState<VoiceOption>('Kore (Hinglish Storyteller, 1.0x)');
  const [generatingScript, setGeneratingScript] = useState(false);
  const [savingScript, setSavingScript] = useState(false);
  const [planningScenes, setPlanningScenes] = useState(false);
  const [scriptError, setScriptError] = useState<string | null>(null);

  // Exports preview state
  const [selectedExportId, setSelectedExportId] = useState<string | null>(null);

  // Settings diagnostics
  const [selectedModelSetting, setSelectedModelSetting] = useState(activeModel);
  const [selectedWsSetting, setSelectedWsSetting] = useState(workspace);
  const [savedNotice, setSavedNotice] = useState(false);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsInfo | null>(null);

  useEffect(() => {
    setResearchQuery(project.topicBrief || project.title);
    const s = project.scripts?.[0];
    if (s) {
      setScriptLang(s.language);
      setTargetDurationSec(s.targetDurationSec);
      setScriptDraft(s.finalScript);
    } else {
      setScriptDraft(project.scenes.map((sc) => sc.narrationText).join(' '));
    }
  }, [project.id, project.title, project.topicBrief, project.scripts]);

  useEffect(() => {
    if (section === 'settings') {
      void fetch('/api/diagnostics')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setDiagnostics(d))
        .catch(() => {});
    }
  }, [section]);

  const handleCreateProject = async () => {
    if (!newTitle.trim()) return;
    setCreatingProject(true);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newTitle.trim(),
          topicBrief: newTopicBrief.trim() || newTitle.trim(),
          workspace,
          language: newLanguage,
          aspectRatio: newAspect,
          resolution: newAspect === '9:16' ? '720×1280' : '1280×720',
          fps: 15,
        }),
      });
      const data = await res.json();
      if (res.ok && data.project) {
        setNewModalOpen(false);
        setNewTitle('');
        setNewTopicBrief('');
        await onProjectCreated(data.project.id);
      }
    } finally {
      setCreatingProject(false);
    }
  };

  if (section === 'overview') {
    const totalDuration = project.scenes.reduce((acc, s) => acc + s.durationSec, 0);
    const hasResearch = Boolean(project.latestResearch?.ideas?.length);
    const hasApprovedScript = Boolean(project.scripts?.some((s) => s.approved));
    const hasAudio = Boolean(project.audioAssets?.length);
    const hasMp4Export = exports.some((e) => e.projectId === project.id && Boolean(e.videoUrl));

    return (
      <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#292A32] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold text-white">{project.title}</h1>
              {project.isDemo && (
                <span className="px-2 py-0.5 rounded bg-[#232530] text-[10.5px] text-[#9CA3AF] border border-[#323442]">
                  Demo Project
                </span>
              )}
            </div>
            <p className="text-xs text-[#8B8E98] mt-1">
              {project.workspace} • {project.resolution} • {project.fps}fps • {project.aspectRatio}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectSection('queue')}
              className="h-8 px-3 rounded-md bg-[#1B1C23] hover:bg-[#242630] border border-[#2E303B] text-white text-xs font-medium"
            >
              Autonomous Agent
            </button>
            <button
              type="button"
              onClick={() => onSelectSection('editor')}
              className="h-8 px-3.5 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] text-white text-xs font-medium flex items-center gap-1.5"
            >
              <Film className="w-3.5 h-3.5" />
              <span>Open Scene Editor</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-md bg-[#17181D] border border-[#292A32]">
            <div className="text-[11px] text-[#8B8E98]">Total Scenes</div>
            <div className="text-xl font-semibold text-white mt-1 font-mono-tabular">
              {project.scenes.length}
            </div>
          </div>
          <div className="p-3.5 rounded-md bg-[#17181D] border border-[#292A32]">
            <div className="text-[11px] text-[#8B8E98]">Sequence Length</div>
            <div className="text-xl font-semibold text-white mt-1 font-mono-tabular">
              {formatTimeMMSS(totalDuration)}
            </div>
          </div>
          <div className="p-3.5 rounded-md bg-[#17181D] border border-[#292A32]">
            <div className="text-[11px] text-[#8B8E98]">Active Jobs</div>
            <div className="text-xl font-semibold text-[#9560F5] mt-1 font-mono-tabular">
              {jobs.filter((j) => j.status === 'running' || j.status === 'queued').length}
            </div>
          </div>
          <div className="p-3.5 rounded-md bg-[#17181D] border border-[#292A32]">
            <div className="text-[11px] text-[#8B8E98]">Exports Ready</div>
            <div className="text-xl font-semibold text-white mt-1 font-mono-tabular">
              {exports.filter((e) => e.status === 'Ready').length}
            </div>
          </div>
        </div>

        {/* Production Pipeline Milestones */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {[
            { label: '1. Topic Research', done: hasResearch, sec: 'research' as const },
            { label: '2. Script Approval', done: hasApprovedScript, sec: 'script' as const },
            { label: '3. Voice / Master', done: hasAudio, sec: 'voice' as const },
            { label: '4. 3D Scene Plan', done: project.scenes.some((s) => s.renderMode === '3d'), sec: 'editor' as const },
            { label: '5. Playable MP4', done: hasMp4Export, sec: 'exports' as const },
          ].map((step) => (
            <button
              key={step.label}
              type="button"
              onClick={() => onSelectSection(step.sec)}
              className="p-3 rounded-md bg-[#17181D] border border-[#292A32] hover:border-[#9560F5] text-left transition-colors"
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-white">
                <span>{step.label}</span>
                {step.done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
              </div>
              <div className="text-[10.5px] text-[#8B8E98] mt-1">
                {step.done ? 'Completed' : 'Open stage'}
              </div>
            </button>
          ))}
        </div>

        <div>
          <h2 className="text-xs font-semibold text-[#E5E7EB] mb-2.5">Scene Storyboard</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {project.scenes.map((scene) => (
              <button
                key={scene.id}
                type="button"
                onClick={() => onOpenSceneInEditor(scene)}
                className="text-left rounded-md bg-[#17181D] border border-[#292A32] hover:border-[#9560F5] overflow-hidden transition-colors"
              >
                <div className="aspect-video w-full overflow-hidden bg-[#0C0D10] relative">
                  <img
                    src={scene.thumbnailUrl}
                    alt={scene.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  {scene.renderMode === '3d' && (
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#9560F5]/85 text-[9.5px] text-white font-medium">
                      3D Rigged
                    </span>
                  )}
                </div>
                <div className="p-3">
                  <div className="flex items-center justify-between text-xs font-medium text-white">
                    <span className="truncate">
                      Scene {scene.number} • {scene.title}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#8B8E98] shrink-0">
                      {formatTimeMMSS(scene.startSec)}–{formatTimeMMSS(scene.endSec)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9CA3AF] mt-1 line-clamp-2">{scene.visualPrompt}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'projects') {
    const filtered = projects.filter((p) =>
      p.title.toLowerCase().includes(projectFilter.trim().toLowerCase())
    );
    return (
      <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#292A32] pb-3.5">
          <div>
            <h1 className="text-base font-semibold text-white">
              My Projects ({projects.length})
            </h1>
            <p className="text-xs text-[#8B8E98]">
              Create a new AI video production or select any project to open in Scene Editor.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 text-[#6B6E78] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                placeholder="Filter projects..."
                aria-label="Filter projects"
                className="w-full h-8 pl-8 pr-3 rounded-md bg-[#17181D] border border-[#292A32] focus:border-[#9560F5] focus:outline-none text-xs text-white"
              />
            </div>
            <button
              type="button"
              onClick={() => setNewModalOpen(true)}
              className="h-8 px-3.5 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] text-white text-xs font-medium flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Production</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filtered.map((p) => {
            const isCurrent = p.id === project.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSwitchProject(p.id)}
                className={`text-left rounded-md border overflow-hidden transition-colors ${
                  isCurrent
                    ? 'bg-[#1D192B] border-[#9560F5]'
                    : 'bg-[#17181D] border-[#292A32] hover:border-[#414454]'
                }`}
              >
                <div className="aspect-video w-full bg-[#0C0D10] overflow-hidden relative">
                  <img
                    src={p.thumbnailUrl}
                    alt={p.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  {p.isDemo && (
                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] text-[#D1D5DB] border border-[#323442]">
                      Demo
                    </span>
                  )}
                </div>
                <div className="p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-white truncate">{p.title}</span>
                    <FolderOpen className="w-3.5 h-3.5 text-[#8B8E98] shrink-0" />
                  </div>
                  <div className="text-[11px] text-[#8B8E98] mt-1 font-mono-tabular">
                    {p.sceneCount} scenes • {p.resolution} • {p.status}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {newModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
            <div className="w-full max-w-[440px] bg-[#17181D] border border-[#2C2E39] rounded-lg shadow-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#292A32] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Create New Video Production</h2>
                <button
                  type="button"
                  onClick={() => setNewModalOpen(false)}
                  className="text-[#8B8E98] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3">
                <div>
                  <label className="block text-[11px] text-[#9CA3AF] mb-1">Project Title</label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g., Lal Bihari Mritak — Dead On Paper"
                    className="w-full h-8 px-2.5 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#9CA3AF] mb-1">
                    Topic / Research Brief
                  </label>
                  <textarea
                    rows={2}
                    value={newTopicBrief}
                    onChange={(e) => setNewTopicBrief(e.target.value)}
                    placeholder="Describe the story, curiosity question, or angle..."
                    className="w-full rounded bg-[#121318] border border-[#292A32] p-2 text-xs text-white resize-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[#9CA3AF] mb-1">Language</label>
                    <select
                      value={newLanguage}
                      onChange={(e) => setNewLanguage(e.target.value as ScriptLanguage)}
                      className="w-full h-8 px-2 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
                    >
                      <option value="hinglish">Hinglish</option>
                      <option value="english">English</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#9CA3AF] mb-1">Format</label>
                    <select
                      value={newAspect}
                      onChange={(e) => setNewAspect(e.target.value as '9:16' | '16:9')}
                      className="w-full h-8 px-2 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
                    >
                      <option value="9:16">Shorts / Reels (9:16)</option>
                      <option value="16:9">YouTube Landscape (16:9)</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="px-4 py-3 border-t border-[#292A32] flex justify-end gap-2 bg-[#14151A]">
                <button
                  type="button"
                  onClick={() => setNewModalOpen(false)}
                  className="h-8 px-3 rounded bg-[#1B1C23] border border-[#2E303B] text-xs text-[#D1D5DB]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={creatingProject || !newTitle.trim()}
                  onClick={handleCreateProject}
                  className="h-8 px-3.5 rounded bg-[#8E55F6] hover:bg-[#9C69F8] disabled:opacity-60 text-xs text-white font-medium"
                >
                  {creatingProject ? 'Creating...' : 'Create Project'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (section === 'research') {
    const session = project.latestResearch;
    const ideas = session?.ideas ?? [];
    const filteredIdeas = ideas.filter((i) => {
      if (ideaFilter === 'All') return true;
      if (ideaFilter === 'Top 5') return i.isTop5;
      return i.category === ideaFilter;
    });

    const handleRunResearch = async () => {
      if (!researchQuery.trim()) return;
      setRunningResearch(true);
      setResearchError(null);
      try {
        const res = await fetch(`/api/projects/${project.id}/research`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: researchQuery.trim(), notes: researchNotes.trim() }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Research failed');
        await onRefreshProject();
      } catch (err) {
        setResearchError(err instanceof Error ? err.message : String(err));
      } finally {
        setRunningResearch(false);
      }
    };

    const handleSelectIdea = async (ideaId: string) => {
      if (!session) return;
      await fetch(`/api/projects/${project.id}/research/${session.id}/select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ideaId }),
      });
      await onRefreshProject();
    };

    return (
      <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-4">
        <div className="border-b border-[#292A32] pb-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold text-white">
              AI Topic Research — {project.title}
            </h1>
            <p className="text-xs text-[#8B8E98]">
              Generate 40 curiosity-driven video angles across Real Story, What If, Why, and How, ranked with Top 5 recommendations.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectSection('script')}
              className="h-8 px-3 rounded-md bg-[#232530] border border-[#323544] text-xs text-white hover:bg-[#2C2F3E]"
            >
              Next: Script Studio
            </button>
            <button
              type="button"
              onClick={() => onSelectSection('editor')}
              className="h-8 px-3 rounded-md bg-[#1B1C23] border border-[#2E303B] text-xs text-white hover:bg-[#232530]"
            >
              Scene Editor
            </button>
          </div>
        </div>

        <div className="p-4 rounded-md bg-[#17181D] border border-[#292A32] space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_240px_auto] gap-2.5">
            <input
              type="text"
              value={researchQuery}
              onChange={(e) => setResearchQuery(e.target.value)}
              placeholder="Topic or domain (e.g. Unbelievable true legal stories in India)"
              className="h-8 px-3 rounded bg-[#121318] border border-[#292A32] focus:border-[#9560F5] focus:outline-none text-xs text-white"
            />
            <input
              type="text"
              value={researchNotes}
              onChange={(e) => setResearchNotes(e.target.value)}
              placeholder="Optional angle notes..."
              className="h-8 px-3 rounded bg-[#121318] border border-[#292A32] focus:border-[#9560F5] focus:outline-none text-xs text-white"
            />
            <button
              type="button"
              disabled={runningResearch}
              onClick={handleRunResearch}
              className="h-8 px-3.5 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] disabled:opacity-60 text-white text-xs font-medium flex items-center gap-1.5"
            >
              {runningResearch ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{runningResearch ? 'Researching 40 Ideas...' : 'Run AI Research (40 Ideas)'}</span>
            </button>
          </div>

          {researchError && (
            <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded p-2">
              {researchError}
            </div>
          )}

          {session?.sources && session.sources.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#9CA3AF]">
              <span className="font-medium text-[#D1D5DB]">Sources:</span>
              {session.sources.map((src, idx) => (
                <span key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#121318] border border-[#262834]">
                  {src.url ? (
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#A57AFF] hover:underline inline-flex items-center gap-1"
                    >
                      <span>{src.title || src.url}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span>{src.title}</span>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>

        {ideas.length > 0 ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', 'Top 5', 'Real Story', 'What If', 'Why', 'How'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setIdeaFilter(tab)}
                  className={`h-7 px-2.5 rounded text-xs font-medium transition-colors ${
                    ideaFilter === tab
                      ? 'bg-[#8E55F6] text-white'
                      : 'bg-[#17181D] border border-[#292A32] text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {tab} {tab === 'All' ? `(${ideas.length})` : ''}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredIdeas.map((idea) => {
                const isSelected = Boolean(idea.selected || idea.id === session?.selectedIdeaId);
                return (
                  <div
                    key={idea.id}
                    className={`p-3.5 rounded-md border space-y-2 ${
                      isSelected
                        ? 'bg-[#211A33] border-[#9560F5]'
                        : 'bg-[#17181D] border-[#292A32]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-[#242632] text-[10px] text-[#D1D5DB]">
                            {idea.category}
                          </span>
                          {idea.isTop5 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] border border-amber-500/30 inline-flex items-center gap-1">
                              <Star className="w-2.5 h-2.5 fill-current" />
                              Top #{idea.top5Rank ?? 1}
                            </span>
                          )}
                          <span className="text-[10.5px] font-mono-tabular text-[#A57AFF]">
                            Score {idea.viralScore}
                          </span>
                        </div>
                        <h3 className="text-xs font-semibold text-white">{idea.title}</h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSelectIdea(idea.id)}
                        className={`h-7 px-2.5 rounded text-[11px] font-medium shrink-0 ${
                          isSelected
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#242632] hover:bg-[#313444] text-white'
                        }`}
                      >
                        {isSelected ? 'Selected' : 'Select Idea'}
                      </button>
                    </div>
                    <p className="text-[11px] text-[#D1D5DB]">{idea.coreConcept}</p>
                    <p className="text-[11px] text-[#9CA3AF] italic">Hook: "{idea.openingHook}"</p>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {project.researchNotes.map((note) => (
              <div
                key={note.id}
                className="p-4 rounded-md bg-[#17181D] border border-[#292A32] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-xs font-semibold text-white">{note.topic}</h2>
                  <span className="text-[11px] text-[#9560F5]">{note.confidence}</span>
                </div>
                <p className="text-xs text-[#D1D5DB] leading-relaxed">{note.summary}</p>
                <div className="text-[11px] text-[#8B8E98]">Source: {note.source}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (section === 'script') {
    const selectedIdea = project.latestResearch?.ideas.find(
      (i) => i.selected || i.id === project.latestResearch?.selectedIdeaId
    );
    const liveMetrics = estimateReadingDurationSec(
      scriptDraft,
      scriptLang === 'english' ? 148 : 140
    );

    const handleGenerateScript = async () => {
      setGeneratingScript(true);
      setScriptError(null);
      try {
        const res = await fetch(`/api/projects/${project.id}/script/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            language: scriptLang,
            targetDurationSec,
            topicTitle: selectedIdea?.title || project.title,
            coreConcept: selectedIdea?.coreConcept || project.topicBrief || project.title,
            openingHook: selectedIdea?.openingHook || '',
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Script generation failed');
        if (data.script?.finalScript) setScriptDraft(data.script.finalScript);
        await onRefreshProject();
      } catch (err) {
        setScriptError(err instanceof Error ? err.message : String(err));
      } finally {
        setGeneratingScript(false);
      }
    };

    const handleSaveAndApproveScript = async (approve: boolean) => {
      if (!latestScript) {
        await handleGenerateScript();
        return;
      }
      setSavingScript(true);
      setScriptError(null);
      try {
        const res = await fetch(`/api/projects/${project.id}/scripts/${latestScript.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            finalScript: scriptDraft,
            approved: approve,
            language: scriptLang,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to update script');
        await onRefreshProject();
      } catch (err) {
        setScriptError(err instanceof Error ? err.message : String(err));
      } finally {
        setSavingScript(false);
      }
    };

    const handlePlan3DScenes = async () => {
      setPlanningScenes(true);
      setScriptError(null);
      try {
        const res = await fetch(`/api/projects/${project.id}/scenes/plan`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scriptText: scriptDraft,
            language: scriptLang,
            voice: planVoice,
            lightingPreset: planLighting,
            generateTts: true,
            presetId: planPreset,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Scene planning failed');
        await onRefreshProject();
        onSelectSection('editor');
      } catch (err) {
        setScriptError(err instanceof Error ? err.message : String(err));
      } finally {
        setPlanningScenes(false);
      }
    };

    return (
      <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-4">
        <div className="border-b border-[#292A32] pb-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold text-white">
              Script Studio — {project.title}
            </h1>
            <p className="text-xs text-[#8B8E98]">
              Write or generate Hinglish/English narration, review &amp; approve at the script gate, then plan 3D stick-figure scenes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectSection('editor')}
            className="h-8 px-3 rounded-md bg-[#1B1C23] border border-[#2E303B] text-xs text-white"
          >
            Scene Editor
          </button>
        </div>

        {selectedIdea && (
          <div className="p-3 rounded-md bg-[#1E1A2C] border border-[#9560F5]/40 text-xs text-[#E5E7EB]">
            <span className="text-[#A57AFF] font-semibold">Selected Research Topic: </span>
            {selectedIdea.title} — {selectedIdea.coreConcept}
          </div>
        )}

        <div className="p-4 rounded-md bg-[#17181D] border border-[#292A32] space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={scriptLang}
              onChange={(e) => setScriptLang(e.target.value as ScriptLanguage)}
              className="h-8 px-2.5 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
            >
              <option value="hinglish">Hinglish (Conversational Curiosity)</option>
              <option value="english">English</option>
            </select>

            <select
              value={targetDurationSec}
              onChange={(e) => setTargetDurationSec(Number(e.target.value))}
              className="h-8 px-2.5 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
            >
              <optgroup label="Short (Vertical 9:16 • min 60s)">
                {FORMAT_RULES.short.durationOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    Short: {opt.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Long Video (Landscape 16:9 • min 5 min)">
                {FORMAT_RULES.long.durationOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    Long: {opt.label}
                  </option>
                ))}
              </optgroup>
            </select>

            <button
              type="button"
              disabled={generatingScript}
              onClick={handleGenerateScript}
              className="h-8 px-3.5 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] disabled:opacity-60 text-white text-xs font-medium flex items-center gap-1.5"
            >
              {generatingScript ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{generatingScript ? 'Writing Script...' : 'Generate AI Script'}</span>
            </button>

            <span className="ml-auto text-[11px] font-mono-tabular text-[#9CA3AF]">
              {liveMetrics.wordCount} words • ~{liveMetrics.estimatedDurationSec}s
              {latestScript?.approved ? ' • APPROVED' : ''}
            </span>
          </div>

          {scriptError && (
            <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded p-2">
              {scriptError}
            </div>
          )}

          <textarea
            rows={6}
            value={scriptDraft}
            onChange={(e) => setScriptDraft(e.target.value)}
            placeholder="Your spoken narration script..."
            className="w-full rounded bg-[#121318] border border-[#292A32] focus:border-[#9560F5] focus:outline-none p-3 text-xs text-[#E5E7EB] leading-relaxed"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {latestScript && (
                <>
                  <button
                    type="button"
                    disabled={savingScript}
                    onClick={() => handleSaveAndApproveScript(latestScript.approved)}
                    className="h-8 px-3 rounded bg-[#232530] hover:bg-[#2E3140] text-xs text-white"
                  >
                    Save Script Edits
                  </button>
                  <button
                    type="button"
                    disabled={savingScript}
                    onClick={() => handleSaveAndApproveScript(true)}
                    className={`h-8 px-3 rounded text-xs font-medium flex items-center gap-1.5 ${
                      latestScript.approved
                        ? 'bg-emerald-600/25 border border-emerald-500/50 text-emerald-300'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{latestScript.approved ? 'Script Approved' : 'Approve Script Gate'}</span>
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={planPreset}
                onChange={(e) => setPlanPreset(e.target.value as RenderPresetId)}
                className="h-8 px-2 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
              >
                {RENDER_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              <select
                value={planLighting}
                onChange={(e) => setPlanLighting(e.target.value as LightingPreset)}
                className="h-8 px-2 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
              >
                <option value="Lite">Lite Light</option>
                <option value="Full">Full Light</option>
              </select>
              <select
                value={planVoice}
                onChange={(e) => setPlanVoice(e.target.value as VoiceOption)}
                className="h-8 px-2 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
              >
                <option value="Kore (Hinglish Storyteller, 1.0x)">Kore</option>
                <option value="Puck (Energetic Host, 1.05x)">Puck</option>
                <option value="Arthur (Deep Narrative, 1.05x)">Arthur</option>
                <option value="Elena (Documentary Warm, 1.0x)">Elena</option>
              </select>
              <button
                type="button"
                disabled={planningScenes || !scriptDraft.trim()}
                onClick={handlePlan3DScenes}
                className="h-8 px-3.5 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] disabled:opacity-60 text-white text-xs font-medium flex items-center gap-1.5"
              >
                {planningScenes ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Layers className="w-3.5 h-3.5" />
                )}
                <span>{planningScenes ? 'Planning 3D + TTS...' : 'Plan 3D Scenes + Voice'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <h2 className="text-xs font-semibold text-[#E5E7EB]">
            Scene Narration Breakdown ({project.scenes.length} Scenes)
          </h2>
          {project.scenes.map((scene) => (
            <div
              key={scene.id}
              className="p-3.5 rounded-md bg-[#17181D] border border-[#292A32] grid grid-cols-1 md:grid-cols-[190px_1fr_auto] gap-3 items-start"
            >
              <div>
                <div className="text-xs font-semibold text-white">
                  Scene {scene.number} • {scene.title}
                </div>
                <div className="text-[11px] text-[#8B8E98] font-mono-tabular mt-0.5">
                  {formatTimeMMSS(scene.startSec)} – {formatTimeMMSS(scene.endSec)} ({scene.durationSec}s)
                </div>
              </div>
              <textarea
                aria-label={`Script narration for Scene ${scene.number}`}
                rows={2}
                defaultValue={scene.narrationText}
                onBlur={(e) => {
                  if (e.target.value !== scene.narrationText) {
                    void onUpdateScene(scene.id, { narrationText: e.target.value });
                  }
                }}
                className="w-full rounded bg-[#121318] border border-[#292A32] focus:border-[#9560F5] focus:outline-none px-2.5 py-1.5 text-xs text-[#D1D5DB] leading-relaxed resize-none"
              />
              <button
                type="button"
                onClick={() => onOpenSceneInEditor(scene)}
                className="h-7 px-2.5 rounded bg-[#1F212A] hover:bg-[#2A2D39] border border-[#2F3240] text-[11px] text-white"
              >
                Edit Scene
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'audio-to-video') {
    return (
      <QuickAudioToVideoView
        workspace={workspace}
        jobs={jobs}
        exports={exports}
        onProjectCreatedAndOpen={async (newId) => {
          await onProjectCreated(newId);
          onSelectSection('editor');
        }}
        onJumpToExports={() => onSelectSection('exports')}
      />
    );
  }

  if (section === 'voice') {
    return (
      <VoiceStudioView
        project={project}
        onRefreshProject={onRefreshProject}
        onUpdateScene={onUpdateScene}
        onBackToEditor={() => onSelectSection('editor')}
      />
    );
  }

  if (section === 'queue') {
    return (
      <AgentQueueView
        project={project}
        jobs={jobs}
        agentState={agentState}
        onTriggerRender={onTriggerRender}
        onRefreshAgent={onRefreshAgent}
        onJumpToSection={(sec) => onSelectSection(sec)}
      />
    );
  }

  if (section === 'exports') {
    const playableExports = exports.filter((e) => Boolean(e.videoUrl));
    const activeExport =
      exports.find((e) => e.id === selectedExportId) ?? playableExports[0] ?? exports[0];
    const activeRenderJobs = jobs.filter(
      (j) => (j.type === 'export' || j.type === 'render') && (j.status === 'running' || j.status === 'queued')
    );

    return (
      <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-4">
        <div className="border-b border-[#292A32] pb-3.5 flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold text-white">Exports &amp; Quality Verification</h1>
            <p className="text-xs text-[#8B8E98]">
              Play rendered H.264/AAC MP4 files, inspect FFprobe QC telemetry, 4×3 contact sheets, and SRT captions.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenExportModal}
            className="h-8 px-3.5 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] text-xs text-white font-medium flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>New MP4 Export</span>
          </button>
        </div>

        {activeRenderJobs.length > 0 && (
          <div className="space-y-2">
            {activeRenderJobs.map((rj) => (
              <div
                key={rj.id}
                className="p-3.5 rounded-md bg-[#1D192B] border border-[#9560F5]/50 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 text-[#A57AFF] animate-spin" />
                    <span>{rj.title}</span>
                  </span>
                  <span className="font-mono-tabular text-[#C4A7FF]">
                    {rj.progress}% • ETA {rj.etaSeconds}s
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#242632] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#9560F5] transition-all duration-300"
                    style={{ width: `${rj.progress}%` }}
                  />
                </div>
                <div className="text-[11px] text-[#D1D5DB]">{rj.taskDetail}</div>
              </div>
            ))}
          </div>
        )}

        {activeExport?.videoUrl && (
          <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-4">
            <div className="p-3.5 rounded-md bg-[#17181D] border border-[#292A32] space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">{activeExport.filename}</span>
                <span className="font-mono-tabular text-[#9CA3AF]">
                  {activeExport.resolution} • {activeExport.sizeMb.toFixed(2)} MB
                </span>
              </div>
              <video
                key={activeExport.id}
                src={activeExport.videoUrl}
                controls
                data-testid="export-video-player"
                className="w-full max-h-[340px] rounded bg-black"
              />
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={`/api/exports/${activeExport.id}/download`}
                  download
                  className="h-7 px-3 rounded bg-[#8E55F6] hover:bg-[#9C69F8] text-white text-[11px] font-medium inline-flex items-center gap-1.5"
                >
                  <Download className="w-3 h-3" />
                  <span>Download MP4</span>
                </a>
                {activeExport.srtUrl && (
                  <a
                    href={activeExport.srtUrl}
                    download
                    className="h-7 px-3 rounded bg-[#232530] hover:bg-[#2E3140] text-white text-[11px] inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download .SRT</span>
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {activeExport.qualityCheck && (
                <div className="p-3.5 rounded-md bg-[#17181D] border border-[#292A32] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">FFprobe Quality Report</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10.5px] font-medium flex items-center gap-1 ${
                        activeExport.qualityCheck.passed
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {activeExport.qualityCheck.passed ? (
                        <ShieldCheck className="w-3 h-3" />
                      ) : (
                        <ShieldAlert className="w-3 h-3" />
                      )}
                      {activeExport.qualityCheck.passed ? 'QC PASSED' : 'QC WARNING'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono-tabular text-[#D1D5DB]">
                    <div>Video: {activeExport.qualityCheck.videoCodec}</div>
                    <div>Audio: {activeExport.qualityCheck.audioCodec}</div>
                    <div>
                      Frame: {activeExport.qualityCheck.width}×{activeExport.qualityCheck.height} @{' '}
                      {activeExport.qualityCheck.fps}fps
                    </div>
                    <div>A/V Delta: {activeExport.qualityCheck.avDeltaSec}s</div>
                    <div>Mean Vol: {activeExport.qualityCheck.meanVolumeDb} dB</div>
                    <div>Black Ratio: {activeExport.qualityCheck.blackFrameRatio}</div>
                  </div>
                  {activeExport.qualityCheck.notes.length > 0 && (
                    <div className="text-[11px] text-[#9CA3AF]">
                      {activeExport.qualityCheck.notes.join(' • ')}
                    </div>
                  )}
                </div>
              )}

              {activeExport.contactSheetUrl && (
                <div className="p-3.5 rounded-md bg-[#17181D] border border-[#292A32] space-y-2">
                  <div className="text-xs font-semibold text-white">4×3 Render Contact Sheet</div>
                  <img
                    src={activeExport.contactSheetUrl}
                    alt={`${activeExport.filename} 4x3 contact sheet`}
                    data-testid="export-contact-sheet"
                    className="w-full rounded border border-[#292A32] object-contain bg-black"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        <div className="rounded-md bg-[#17181D] border border-[#292A32] overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#14151A] border-b border-[#292A32] text-[#8B8E98]">
              <tr>
                <th className="py-2.5 px-3.5 font-medium">File</th>
                <th className="py-2.5 px-3.5 font-medium">Format</th>
                <th className="py-2.5 px-3.5 font-medium">Specs</th>
                <th className="py-2.5 px-3.5 font-medium">Size</th>
                <th className="py-2.5 px-3.5 font-medium">QC / Status</th>
                <th className="py-2.5 px-3.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#23242D]">
              {exports.map((exp) => (
                <tr
                  key={exp.id}
                  onClick={() => setSelectedExportId(exp.id)}
                  className={`cursor-pointer ${
                    activeExport?.id === exp.id ? 'bg-[#211C30]' : 'hover:bg-[#1B1C23]'
                  }`}
                >
                  <td className="py-2.5 px-3.5 text-white font-medium">{exp.filename}</td>
                  <td className="py-2.5 px-3.5 text-[#D1D5DB]">{exp.format}</td>
                  <td className="py-2.5 px-3.5 text-[#9CA3AF] font-mono-tabular">
                    {exp.resolution}
                  </td>
                  <td className="py-2.5 px-3.5 text-[#9CA3AF] font-mono-tabular">
                    {exp.sizeMb.toFixed(2)} MB
                  </td>
                  <td className="py-2.5 px-3.5">
                    {exp.qualityCheck ? (
                      <span
                        className={
                          exp.qualityCheck.passed ? 'text-emerald-400' : 'text-amber-300'
                        }
                      >
                        {exp.qualityCheck.passed ? 'QC Passed' : 'QC Warning'}
                      </span>
                    ) : (
                      <span className="text-[#9560F5]">{exp.status}</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3.5 text-right space-x-1.5">
                    <a
                      href={`/api/exports/${exp.id}/download`}
                      download
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#232530] hover:bg-[#2F3242] text-white text-[11px]"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download</span>
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Settings
  return (
    <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-5">
      <div className="border-b border-[#292A32] pb-3.5">
        <h1 className="text-base font-semibold text-white">Studio Settings &amp; Runtime Diagnostics</h1>
        <p className="text-xs text-[#8B8E98]">
          Configure workspace defaults and inspect live backend rendering capabilities.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-md bg-[#17181D] border border-[#292A32] space-y-3.5">
          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Active Workspace</label>
            <select
              value={selectedWsSetting}
              onChange={(e) => setSelectedWsSetting(e.target.value)}
              className="w-full h-8 px-2.5 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
            >
              <option value="Personal Studio • V2">Personal Studio • V2</option>
              <option value="Commercial Lab • V2">Commercial Lab • V2</option>
              <option value="Sci-Fi Monograph • V2">Sci-Fi Monograph • V2</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">
              Default Generation Engine
            </label>
            <select
              value={selectedModelSetting}
              onChange={(e) => setSelectedModelSetting(e.target.value)}
              className="w-full h-8 px-2.5 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
            >
              <option value="RicksClips-V2-Ultra">RicksClips-V2-Ultra</option>
              <option value="RicksClips-V2-Fast">RicksClips-V2-Fast</option>
              <option value="Veo-3-Cinema">Veo-3-Cinema</option>
            </select>
          </div>

          <div className="pt-1 flex items-center justify-between text-xs text-[#9CA3AF]">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#9560F5]" />
              <span>
                Storage Used: {storageUsedGb.toFixed(1)} GB / {storageLimitGb} GB
              </span>
            </span>
            <span className="flex items-center gap-1 text-[#8B8E98]">
              <Clock className="w-3.5 h-3.5" />
              <span>Rick Sanchez • Pro</span>
            </span>
          </div>

          <div className="pt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={async () => {
                await onUpdateStudioSettings(selectedWsSetting, selectedModelSetting);
                setSavedNotice(true);
                setTimeout(() => setSavedNotice(false), 2000);
              }}
              className="h-8 px-4 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] text-white text-xs font-medium"
            >
              Save Studio Preferences
            </button>
            {savedNotice && <span className="text-xs text-emerald-400">Preferences saved</span>}
          </div>
        </div>

        <div className="p-4 rounded-md bg-[#17181D] border border-[#292A32] space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Cpu className="w-4 h-4 text-[#9560F5]" />
            <span>Runtime Engine Diagnostics</span>
          </div>
          {diagnostics ? (
            <div className="space-y-1.5 text-[11.5px] text-[#D1D5DB]">
              <div>Platform: {diagnostics.platform} ({diagnostics.nodeVersion})</div>
              <div>Database: {diagnostics.database}</div>
              <div>3D &amp; Video Engine: {diagnostics.renderEngine}</div>
              <div>TTS Engine: {diagnostics.ttsEngine}</div>
              <div>Gemini API Key: {diagnostics.geminiConfigured ? 'Configured' : 'Missing'}</div>
              <div>
                ElevenLabs API Key:{' '}
                {diagnostics.elevenLabsConfigured
                  ? 'Configured (Secrets)'
                  : 'Not set (optional — add ELEVENLABS_API_KEY in Secrets)'}
              </div>
              <div className="pt-1 text-[11px] text-[#8B8E98]">
                Note: Local Kokoro TTS and Remotion CLI packages are not bundled in this Linux container; Gemini TTS and Three.js + Playwright WebGL + FFmpeg provide the active local-first synthesis and MP4 rendering pipeline.
              </div>
            </div>
          ) : (
            <div className="text-xs text-[#8B8E98]">Loading diagnostics...</div>
          )}
        </div>
      </div>
    </div>
  );
}
