import {
  CheckCircle2,
  Clock,
  Download,
  Film,
  FolderOpen,
  Mic,
  Play,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import {
  formatTimeMMSS,
  type ExportArtifact,
  type ProjectDetail,
  type ProjectSummary,
  type Scene,
  type StudioJob,
  type StudioSection,
  type VoiceOption,
} from '../lib/timeline';

interface StudioSubViewsProps {
  section: Exclude<StudioSection, 'editor'>;
  project: ProjectDetail;
  projects: ProjectSummary[];
  jobs: StudioJob[];
  exports: ExportArtifact[];
  workspace: string;
  activeModel: string;
  storageUsedGb: number;
  storageLimitGb: number;
  onSelectSection: (section: StudioSection) => void;
  onSwitchProject: (projectId: string) => void;
  onOpenSceneInEditor: (scene: Scene) => void;
  onUpdateScene: (sceneId: string, updates: Partial<Scene>) => Promise<void>;
  onTriggerRender: () => void;
  onOpenExportModal: () => void;
  onUpdateStudioSettings: (workspace: string, activeModel: string) => Promise<void>;
}

const VOICES: VoiceOption[] = [
  'Arthur (Deep Narrative, 1.05x)',
  'Elena (Documentary Warm, 1.0x)',
  'Marcus (Broadcast, 1.0x)',
  'Nova (Studio Clear, 1.1x)',
];

export function StudioSubViews({
  section,
  project,
  projects,
  jobs,
  exports,
  workspace,
  activeModel,
  storageUsedGb,
  storageLimitGb,
  onSelectSection,
  onSwitchProject,
  onOpenSceneInEditor,
  onUpdateScene,
  onTriggerRender,
  onOpenExportModal,
  onUpdateStudioSettings,
}: StudioSubViewsProps) {
  const [projectFilter, setProjectFilter] = useState('');
  const [selectedModelSetting, setSelectedModelSetting] = useState(activeModel);
  const [selectedWsSetting, setSelectedWsSetting] = useState(workspace);
  const [savedNotice, setSavedNotice] = useState(false);

  if (section === 'overview') {
    const totalDuration = project.scenes.reduce((acc, s) => acc + s.durationSec, 0);
    return (
      <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-5">
        <div className="flex items-center justify-between gap-4 border-b border-[#292A32] pb-4">
          <div>
            <h1 className="text-lg font-semibold text-white">{project.title}</h1>
            <p className="text-xs text-[#8B8E98] mt-1">
              {project.workspace} • {project.resolution} • {project.fps}fps •{' '}
              {project.aspectRatio}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectSection('editor')}
            className="h-8 px-3.5 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] text-white text-xs font-medium flex items-center gap-1.5"
          >
            <Film className="w-3.5 h-3.5" />
            <span>Open Scene Editor</span>
          </button>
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

        <div>
          <h2 className="text-xs font-semibold text-[#E5E7EB] mb-2.5">
            Scene Storyboard
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {project.scenes.map((scene) => (
              <button
                key={scene.id}
                type="button"
                onClick={() => onOpenSceneInEditor(scene)}
                className="text-left rounded-md bg-[#17181D] border border-[#292A32] hover:border-[#9560F5] overflow-hidden transition-colors"
              >
                <div className="aspect-video w-full overflow-hidden bg-[#0C0D10]">
                  <img
                    src={scene.thumbnailUrl}
                    alt={scene.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-3">
                  <div className="flex items-center justify-between text-xs font-medium text-white">
                    <span>
                      Scene {scene.number} • {scene.title}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#8B8E98]">
                      {formatTimeMMSS(scene.startSec)}–{formatTimeMMSS(scene.endSec)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9CA3AF] mt-1 line-clamp-2">
                    {scene.visualPrompt}
                  </p>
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
        <div className="flex items-center justify-between gap-4 border-b border-[#292A32] pb-3.5">
          <div>
            <h1 className="text-base font-semibold text-white">
              My Projects ({projects.length})
            </h1>
            <p className="text-xs text-[#8B8E98]">
              Select any production to open it in the Scene Editor.
            </p>
          </div>
          <div className="relative w-60">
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
                <div className="aspect-video w-full bg-[#0C0D10] overflow-hidden">
                  <img
                    src={p.thumbnailUrl}
                    alt={p.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-white truncate">
                      {p.title}
                    </span>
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
      </div>
    );
  }

  if (section === 'research') {
    return (
      <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-4">
        <div className="border-b border-[#292A32] pb-3.5 flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold text-white">
              AI Research — {project.title}
            </h1>
            <p className="text-xs text-[#8B8E98]">
              Verified reference briefs informing scene prompts and architectural accuracy.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectSection('editor')}
            className="h-8 px-3 rounded-md bg-[#1B1C23] border border-[#2E303B] text-xs text-white hover:bg-[#232530]"
          >
            Back to Scene Editor
          </button>
        </div>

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
      </div>
    );
  }

  if (section === 'script') {
    return (
      <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-4">
        <div className="border-b border-[#292A32] pb-3.5 flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold text-white">
              Script Studio — {project.title}
            </h1>
            <p className="text-xs text-[#8B8E98]">
              Edit scene narration and jump directly to any shot in the Scene Editor.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectSection('editor')}
            className="h-8 px-3 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] text-xs text-white font-medium"
          >
            Scene Editor
          </button>
        </div>

        <div className="space-y-2.5">
          {project.scenes.map((scene) => (
            <div
              key={scene.id}
              className="p-3.5 rounded-md bg-[#17181D] border border-[#292A32] grid grid-cols-1 md:grid-cols-[180px_1fr_auto] gap-3 items-start"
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
                    onUpdateScene(scene.id, { narrationText: e.target.value });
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

  if (section === 'voice') {
    return (
      <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-4">
        <div className="border-b border-[#292A32] pb-3.5 flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold text-white">Voice Studio</h1>
            <p className="text-xs text-[#8B8E98]">
              Assign neural voice models per scene and audition narration pacing.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectSection('editor')}
            className="h-8 px-3 rounded-md bg-[#1B1C23] border border-[#2E303B] text-xs text-white"
          >
            Back to Scene Editor
          </button>
        </div>

        <div className="space-y-2.5">
          {project.scenes.map((scene) => (
            <div
              key={scene.id}
              className="p-3.5 rounded-md bg-[#17181D] border border-[#292A32] flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs font-medium text-white">
                  <Mic className="w-3.5 h-3.5 text-[#9560F5]" />
                  <span>
                    Scene {scene.number}: {scene.title}
                  </span>
                </div>
                <p className="text-[11.5px] text-[#9CA3AF] mt-1 truncate">
                  {scene.narrationText}
                </p>
              </div>
              <select
                aria-label={`Voice for Scene ${scene.number}`}
                value={scene.voice}
                onChange={(e) =>
                  onUpdateScene(scene.id, { voice: e.target.value as VoiceOption })
                }
                className="h-8 px-2.5 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
              >
                {VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'queue') {
    return (
      <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-4">
        <div className="border-b border-[#292A32] pb-3.5 flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold text-white">Render Queue</h1>
            <p className="text-xs text-[#8B8E98]">
              Live backend job pipeline for scene synthesis, audio sync, and master renders.
            </p>
          </div>
          <button
            type="button"
            onClick={onTriggerRender}
            className="h-8 px-3.5 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] text-xs text-white font-medium flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Queue Master Render</span>
          </button>
        </div>

        <div className="space-y-2.5">
          {jobs.map((job) => (
            <div
              key={job.id}
              className="p-3.5 rounded-md bg-[#17181D] border border-[#292A32] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-white">
                  {job.status === 'completed' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <RefreshCw className="w-4 h-4 text-[#9560F5] animate-spin" />
                  )}
                  <span>{job.title}</span>
                </div>
                <span className="text-[11px] font-mono-tabular text-[#9CA3AF]">
                  {job.status === 'completed'
                    ? 'Completed • 100%'
                    : `${job.progress}% • ETA ${job.etaSeconds}s`}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#242632] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    job.status === 'completed' ? 'bg-emerald-500' : 'bg-[#9560F5]'
                  }`}
                  style={{ width: `${job.progress}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#8B8E98]">
                <span>{job.taskDetail}</span>
                <span>Next: {job.nextTask}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'exports') {
    return (
      <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-4">
        <div className="border-b border-[#292A32] pb-3.5 flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold text-white">Exports</h1>
            <p className="text-xs text-[#8B8E98]">
              Download packaged video deliverables and production timeline manifests.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenExportModal}
            className="h-8 px-3.5 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] text-xs text-white font-medium flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>New Export</span>
          </button>
        </div>

        <div className="rounded-md bg-[#17181D] border border-[#292A32] overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#14151A] border-b border-[#292A32] text-[#8B8E98]">
              <tr>
                <th className="py-2.5 px-3.5 font-medium">File</th>
                <th className="py-2.5 px-3.5 font-medium">Format</th>
                <th className="py-2.5 px-3.5 font-medium">Specs</th>
                <th className="py-2.5 px-3.5 font-medium">Size</th>
                <th className="py-2.5 px-3.5 font-medium">Status</th>
                <th className="py-2.5 px-3.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#23242D]">
              {exports.map((exp) => (
                <tr key={exp.id} className="hover:bg-[#1B1C23]">
                  <td className="py-2.5 px-3.5 text-white font-medium">
                    {exp.filename}
                  </td>
                  <td className="py-2.5 px-3.5 text-[#D1D5DB]">{exp.format}</td>
                  <td className="py-2.5 px-3.5 text-[#9CA3AF] font-mono-tabular">
                    {exp.resolution}
                  </td>
                  <td className="py-2.5 px-3.5 text-[#9CA3AF] font-mono-tabular">
                    {exp.sizeMb.toFixed(1)} MB
                  </td>
                  <td className="py-2.5 px-3.5 text-[#9560F5]">{exp.status}</td>
                  <td className="py-2.5 px-3.5 text-right">
                    <a
                      href={`/api/exports/${exp.id}/download`}
                      download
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
        <h1 className="text-base font-semibold text-white">Studio Settings</h1>
        <p className="text-xs text-[#8B8E98]">
          Configure workspace defaults, active AI synthesis engine, and storage allocation.
        </p>
      </div>

      <div className="max-w-lg p-4 rounded-md bg-[#17181D] border border-[#292A32] space-y-3.5">
        <div>
          <label className="block text-[11px] text-[#9CA3AF] mb-1">
            Active Workspace
          </label>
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
          {savedNotice && (
            <span className="text-xs text-emerald-400">Preferences saved</span>
          )}
        </div>
      </div>
    </div>
  );
}
