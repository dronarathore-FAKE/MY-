import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileAudio,
  Film,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  FORMAT_RULES,
  RENDER_PRESETS,
  formatTimeMMSS,
  validateFormatDuration,
  type ExportArtifact,
  type LightingPreset,
  type RenderPresetId,
  type ScriptLanguage,
  type StudioJob,
  type VideoFormatType,
} from '../lib/timeline';

interface QuickAudioToVideoViewProps {
  workspace: string;
  jobs: StudioJob[];
  exports: ExportArtifact[];
  onProjectCreatedAndOpen: (projectId: string) => Promise<void>;
  onJumpToExports: () => void;
}

export function QuickAudioToVideoView({
  workspace,
  jobs,
  exports,
  onProjectCreatedAndOpen,
  onJumpToExports,
}: QuickAudioToVideoViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [measuredDurationSec, setMeasuredDurationSec] = useState<number | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [audioPrompt, setAudioPrompt] = useState('');
  const [videoFormat, setVideoFormat] = useState<VideoFormatType>('short');
  const [language, setLanguage] = useState<ScriptLanguage>('hinglish');
  const [presetId, setPresetId] = useState<RenderPresetId>('draft-720x1280');
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('Lite');
  const [runVoiceCleanup, setRunVoiceCleanup] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [createdProjectId, setCreatedProjectId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    return () => {
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    };
  }, [previewObjectUrl]);

  const handleSelectFile = (file: File) => {
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    const objUrl = URL.createObjectURL(file);
    setAudioFile(file);
    setPreviewObjectUrl(objUrl);
    setErrorMsg(null);
    if (!title.trim()) {
      const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setTitle(cleanName || 'Audio Narration Video');
    }

    const probeAudio = document.createElement('audio');
    probeAudio.preload = 'metadata';
    probeAudio.src = objUrl;
    probeAudio.onloadedmetadata = () => {
      if (Number.isFinite(probeAudio.duration) && probeAudio.duration > 0) {
        setMeasuredDurationSec(Number(probeAudio.duration.toFixed(1)));
      }
    };
  };

  const handleSwitchFormat = (fmt: VideoFormatType) => {
    setVideoFormat(fmt);
    setPresetId(FORMAT_RULES[fmt].defaultPreset);
  };

  const formatValidation =
    measuredDurationSec !== null ? validateFormatDuration(videoFormat, measuredDurationSec) : null;

  const activeJob = activeJobId ? jobs.find((j) => j.id === activeJobId) : undefined;
  const completedExport = createdProjectId
    ? exports.find((e) => e.projectId === createdProjectId && Boolean(e.videoUrl) && e.status === 'Ready')
    : undefined;

  const availablePresets = RENDER_PRESETS.filter((p) =>
    videoFormat === 'short' ? p.aspectRatio === '9:16' : p.aspectRatio === '16:9'
  );

  const handleConvert = async () => {
    if (!audioFile) {
      setErrorMsg('Please upload an MP3/WAV/M4A voiceover file first.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const form = new FormData();
      form.append('audio', audioFile);
      form.append('title', title.trim() || audioFile.name.replace(/\.[^.]+$/, ''));
      form.append('audioPrompt', audioPrompt.trim());
      form.append('videoFormat', videoFormat);
      form.append('language', language);
      form.append('presetId', presetId);
      form.append('lightingPreset', lightingPreset);
      form.append('runVoiceCleanup', String(runVoiceCleanup));
      form.append('workspace', workspace);

      const res = await fetch('/api/quick-audio-to-video', {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to start Audio-to-Video conversion');
      }
      setCreatedProjectId(data.project?.id ?? null);
      setActiveJobId(data.job?.id ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-5">
      <div className="border-b border-[#292A32] pb-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-semibold text-white">Quick Audio-to-Video Studio</h1>
            <span className="px-2 py-0.5 rounded bg-[#9560F5]/15 border border-[#9560F5]/30 text-[10.5px] text-[#C4A7FF] font-medium">
              MP3 → 3D Animated MP4
            </span>
          </div>
          <p className="text-xs text-[#8B8E98] mt-1">
            Upload your narration MP3, describe the visuals you want, choose Short (min 60s) or Long Video (min 5 min), and convert straight to a playable MP4.
          </p>
        </div>
        {createdProjectId && (
          <button
            type="button"
            onClick={() => void onProjectCreatedAndOpen(createdProjectId)}
            className="h-8 px-3 rounded-md bg-[#1B1C23] hover:bg-[#242630] border border-[#2E303B] text-xs text-white flex items-center gap-1.5"
          >
            <Film className="w-3.5 h-3.5 text-[#9560F5]" />
            <span>Open in Scene Editor</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="px-3.5 py-2.5 rounded-md bg-red-500/10 border border-red-500/35 text-xs text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-4">
        {/* Left: Upload + Prompt */}
        <div className="p-4 rounded-md bg-[#17181D] border border-[#292A32] space-y-4">
          <div className="space-y-1.5">
            <label className="block text-[11.5px] font-medium text-[#E5E7EB]">
              1. Upload Voiceover Narration (MP3 / WAV / M4A / OGG)
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".mp3,.wav,.m4a,.ogg,.webm,audio/*"
              data-testid="quick-audio-file-input"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleSelectFile(f);
              }}
            />
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleSelectFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`p-5 rounded-md border border-dashed cursor-pointer transition-colors flex flex-col items-center justify-center gap-2 text-center ${
                isDragging
                  ? 'border-[#9560F5] bg-[#211A33]'
                  : audioFile
                    ? 'border-emerald-500/45 bg-[#121614]'
                    : 'border-[#343746] bg-[#121318] hover:border-[#9560F5]/60'
              }`}
            >
              <FileAudio className={`w-7 h-7 ${audioFile ? 'text-emerald-400' : 'text-[#9560F5]'}`} />
              {audioFile ? (
                <>
                  <div className="text-xs font-semibold text-white">{audioFile.name}</div>
                  <div className="text-[11px] text-[#9CA3AF] font-mono-tabular">
                    {(audioFile.size / (1024 * 1024)).toFixed(2)} MB
                    {measuredDurationSec !== null ? ` • ${formatTimeMMSS(measuredDurationSec)} (${measuredDurationSec}s)` : ''}
                    {' • Click to replace'}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-xs font-medium text-[#E5E7EB]">
                    Drop your MP3 narration here, or click to browse
                  </div>
                  <div className="text-[11px] text-[#8B8E98]">
                    Kept untouched as the master audio source unless you opt in to Voice Cleanup
                  </div>
                </>
              )}
            </div>
            {previewObjectUrl && (
              <audio controls src={previewObjectUrl} className="w-full h-8 mt-2" />
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="quick-audio-title" className="block text-[11.5px] font-medium text-[#E5E7EB]">
              2. Video Title
            </label>
            <input
              id="quick-audio-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., The Real Story of Lal Bihari Mritak"
              className="w-full h-9 px-3 rounded-md bg-[#121318] border border-[#292A32] focus:border-[#9560F5] focus:outline-none text-xs text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="quick-audio-prompt" className="block text-[11.5px] font-medium text-[#E5E7EB]">
              3. Prompt Describing Your Audio &amp; Visual Style
            </label>
            <textarea
              id="quick-audio-prompt"
              data-testid="quick-audio-prompt"
              rows={4}
              value={audioPrompt}
              onChange={(e) => setAudioPrompt(e.target.value)}
              placeholder="Describe what your audio is about, the characters, setting, mood, and camera feel. Example: Warm Indian street & government registry office setting, curious narrator Arjun with Lal Bihari holding official papers, slow dramatic dolly tracking shots, expressive surprised reactions."
              className="w-full rounded-md bg-[#121318] border border-[#292A32] focus:border-[#9560F5] focus:outline-none p-3 text-xs text-[#E5E7EB] leading-relaxed resize-none"
            />
            <p className="text-[11px] text-[#8B8E98]">
              This prompt guides both transcription context and the 3D stick-figure character, environment, lighting, and camera plan for every beat of your narration.
            </p>
          </div>
        </div>

        {/* Right: Format Rules (Short min 60s / Long min 5 min) + Options + Convert */}
        <div className="p-4 rounded-md bg-[#17181D] border border-[#292A32] flex flex-col justify-between space-y-4">
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <span className="block text-[11.5px] font-medium text-[#E5E7EB]">
                4. Video Format &amp; Minimum Duration Rule
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="format-btn-short"
                  onClick={() => handleSwitchFormat('short')}
                  className={`p-2.5 rounded-md border text-left transition-colors ${
                    videoFormat === 'short'
                      ? 'bg-[#221B35] border-[#9560F5] text-white'
                      : 'bg-[#121318] border-[#292A32] text-[#D1D5DB] hover:border-[#3A3D4A]'
                  }`}
                >
                  <div className="text-xs font-semibold">Short (9:16)</div>
                  <div className="text-[10.5px] text-[#A57AFF] mt-0.5">Minimum 60 sec</div>
                </button>
                <button
                  type="button"
                  data-testid="format-btn-long"
                  onClick={() => handleSwitchFormat('long')}
                  className={`p-2.5 rounded-md border text-left transition-colors ${
                    videoFormat === 'long'
                      ? 'bg-[#221B35] border-[#9560F5] text-white'
                      : 'bg-[#121318] border-[#292A32] text-[#D1D5DB] hover:border-[#3A3D4A]'
                  }`}
                >
                  <div className="text-xs font-semibold">Long Video (16:9)</div>
                  <div className="text-[10.5px] text-[#A57AFF] mt-0.5">Minimum 5 min (300s)</div>
                </button>
              </div>

              {formatValidation && (
                <div
                  className={`px-3 py-2 rounded-md border text-[11px] flex items-start gap-2 ${
                    formatValidation.meetsMinimum
                      ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                      : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                  }`}
                >
                  {formatValidation.meetsMinimum ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  )}
                  <span>
                    {formatValidation.message}
                    {!formatValidation.meetsMinimum && ' Video will still convert at exact audio length.'}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10.5px] text-[#9CA3AF] mb-1">Spoken Language</label>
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
                <label className="block text-[10.5px] text-[#9CA3AF] mb-1">3D Lighting</label>
                <select
                  value={lightingPreset}
                  onChange={(e) => setLightingPreset(e.target.value as LightingPreset)}
                  className="w-full h-8 px-2 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
                >
                  <option value="Lite">Lite (Faster Render)</option>
                  <option value="Full">Full (Cinematic Rim)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[10.5px] text-[#9CA3AF] mb-1">Export Resolution &amp; FPS</label>
              <select
                value={presetId}
                onChange={(e) => setPresetId(e.target.value as RenderPresetId)}
                className="w-full h-8 px-2 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
              >
                {availablePresets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-start gap-2 p-2.5 rounded-md bg-[#121318] border border-[#262834] text-[11px] text-[#D1D5DB] cursor-pointer">
              <input
                type="checkbox"
                checked={runVoiceCleanup}
                onChange={(e) => setRunVoiceCleanup(e.target.checked)}
                className="accent-[#9560F5] mt-0.5"
              />
              <span>
                <span className="font-medium text-white inline-flex items-center gap-1">
                  <Wand2 className="w-3 h-3 text-[#A57AFF]" />
                  Optional: Run FFmpeg Voice Cleanup (-16 LUFS)
                </span>
                <span className="block text-[#8B8E98] mt-0.5">
                  Off by default so your uploaded voiceover stays untouched as master. Original file is always kept safely.
                </span>
              </span>
            </label>
          </div>

          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              data-testid="quick-convert-btn"
              disabled={submitting || !audioFile}
              onClick={handleConvert}
              className="w-full h-10 px-4 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              {submitting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? 'Uploading & Transcribing Audio...'
                  : 'Convert Audio MP3 to Animated MP4'}
              </span>
            </button>
            <div className="flex items-center justify-center gap-1.5 text-[10.5px] text-[#8B8E98]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Real Gemini transcription + Three.js 3D render + FFmpeg H.264/AAC MP4</span>
            </div>
          </div>
        </div>
      </div>

      {/* Live Progress Bar for Active Conversion */}
      {activeJob && (
        <div className="p-4 rounded-md bg-[#17181D] border border-[#292A32] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white flex items-center gap-2">
              {activeJob.status === 'completed' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : activeJob.status === 'failed' ? (
                <AlertTriangle className="w-4 h-4 text-red-400" />
              ) : (
                <RefreshCw className="w-4 h-4 text-[#9560F5] animate-spin" />
              )}
              <span>{activeJob.title}</span>
            </span>
            <span className="font-mono-tabular text-[#A57AFF]">
              {activeJob.status === 'completed'
                ? '100% Complete'
                : activeJob.status === 'failed'
                  ? 'Failed'
                  : `${activeJob.progress}% • ETA ${activeJob.etaSeconds}s`}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#242632] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                activeJob.status === 'completed'
                  ? 'bg-emerald-500'
                  : activeJob.status === 'failed'
                    ? 'bg-red-500'
                    : 'bg-[#9560F5]'
              }`}
              style={{ width: `${activeJob.progress}%` }}
            />
          </div>
          <div className="text-[11px] text-[#9CA3AF]">{activeJob.taskDetail}</div>
        </div>
      )}

      {/* Finished Video Result */}
      {completedExport?.videoUrl && (
        <div className="p-4 rounded-md bg-[#17181D] border border-emerald-500/35 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Rendered Video Ready: {completedExport.filename}</span>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={`/api/exports/${completedExport.id}/download`}
                download={completedExport.filename}
                className="h-7 px-3 rounded bg-[#8E55F6] hover:bg-[#9C69F8] text-white text-[11px] font-medium inline-flex items-center gap-1"
              >
                <Download className="w-3 h-3" />
                <span>Download MP4</span>
              </a>
              {completedExport.srtUrl && (
                <a
                  href={completedExport.srtUrl}
                  download
                  className="h-7 px-3 rounded bg-[#232530] hover:bg-[#2E3140] text-white text-[11px] inline-flex items-center gap-1"
                >
                  <Upload className="w-3 h-3" />
                  <span>.SRT</span>
                </a>
              )}
              <button
                type="button"
                onClick={onJumpToExports}
                className="h-7 px-3 rounded bg-[#232530] hover:bg-[#2E3140] text-white text-[11px]"
              >
                Full QC Report
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <video
              controls
              src={completedExport.videoUrl}
              className="w-full max-h-[320px] rounded bg-black"
            />
            {completedExport.contactSheetUrl && (
              <img
                src={completedExport.contactSheetUrl}
                alt="Rendered 4x3 contact sheet"
                className="w-full max-h-[320px] rounded object-contain bg-black border border-[#292A32]"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
