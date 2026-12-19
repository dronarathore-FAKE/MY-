import {
  Activity,
  CheckCircle2,
  Download,
  FileAudio,
  Mic,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type {
  AudioAsset,
  ProjectDetail,
  Scene,
  ScriptLanguage,
  VoiceOption,
} from '../lib/timeline';

interface VoiceStudioViewProps {
  project: ProjectDetail;
  onRefreshProject: () => Promise<void>;
  onUpdateScene: (sceneId: string, updates: Partial<Scene>) => Promise<void>;
  onBackToEditor: () => void;
}

const VOICES: VoiceOption[] = [
  'Kore (Hinglish Storyteller, 1.0x)',
  'Puck (Energetic Host, 1.05x)',
  'Arthur (Deep Narrative, 1.05x)',
  'Elena (Documentary Warm, 1.0x)',
  'Marcus (Broadcast, 1.0x)',
];

interface InspectTelemetry {
  assetId: string;
  durationSec: number;
  sampleRate: number;
  channels: number;
  silenceCount: number;
  integratedLufs: number;
  truePeakDb: number;
}

export function VoiceStudioView({
  project,
  onRefreshProject,
  onUpdateScene,
  onBackToEditor,
}: VoiceStudioViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [ttsText, setTtsText] = useState(
    project.scenes[0]?.narrationText ||
      'Aaj hum ek aisi real story dekhne wale hain jisme system ne ek zinda insaan ko dead declare kar diya.'
  );
  const [ttsVoice, setTtsVoice] = useState<VoiceOption>('Kore (Hinglish Storyteller, 1.0x)');
  const [ttsLanguage, setTtsLanguage] = useState<ScriptLanguage>(project.language ?? 'hinglish');
  const [ttsSpeed, setTtsSpeed] = useState<number>(1.0);
  const [ttsSceneId, setTtsSceneId] = useState<string>(project.scenes[0]?.id ?? '');
  const [isGeneratingTts, setIsGeneratingTts] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadAudioPrompt, setUploadAudioPrompt] = useState('');
  const [cleaningId, setCleaningId] = useState<string | null>(null);
  const [inspectingId, setInspectingId] = useState<string | null>(null);
  const [telemetryByAsset, setTelemetryByAsset] = useState<Record<string, InspectTelemetry>>({});
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const handleGenerateTts = async () => {
    if (!ttsText.trim()) return;
    setIsGeneratingTts(true);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      const res = await fetch(`/api/projects/${project.id}/voice/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: ttsText.trim(),
          voice: ttsVoice,
          language: ttsLanguage,
          speed: ttsSpeed,
          sceneId: ttsSceneId || undefined,
          label: ttsSceneId ? `Scene TTS (${ttsVoice.split(' ')[0]})` : `Master TTS (${ttsVoice.split(' ')[0]})`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to synthesize TTS');
      await onRefreshProject();
      setStatusBanner(`Synthesized ${data.asset?.durationSec ?? ''}s WAV track successfully.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGeneratingTts(false);
    }
  };

  const handleUploadMasterAudio = async (file: File) => {
    setIsUploading(true);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      const form = new FormData();
      form.append('audio', file);
      if (uploadAudioPrompt.trim()) {
        form.append('audioDescriptionPrompt', uploadAudioPrompt.trim());
      }
      const res = await fetch(`/api/projects/${project.id}/voice/upload`, {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      await onRefreshProject();
      setStatusBanner(
        `Uploaded untouched master "${file.name}" (${data.asset?.durationSec ?? 0}s), transcribed audio, and synced ${data.project?.scenes?.length ?? 0} 3D scenes.`
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleInspect = async (asset: AudioAsset) => {
    setInspectingId(asset.id);
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/projects/${project.id}/voice/${asset.id}/inspect`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Inspect failed');
      setTelemetryByAsset((prev) => ({
        ...prev,
        [asset.id]: {
          assetId: asset.id,
          durationSec: data.probe?.durationSec ?? asset.durationSec,
          sampleRate: data.probe?.sampleRate ?? asset.sampleRate,
          channels: data.probe?.channels ?? asset.channels,
          silenceCount: Array.isArray(data.silences) ? data.silences.length : 0,
          integratedLufs: data.loudness?.integratedLufs ?? -20,
          truePeakDb: data.loudness?.truePeakDb ?? -2,
        },
      }));
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setInspectingId(null);
    }
  };

  const handleCleanup = async (asset: AudioAsset) => {
    setCleaningId(asset.id);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      const res = await fetch(`/api/projects/${project.id}/voice/${asset.id}/cleanup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          noiseThresholdDb: -35,
          minPauseSec: 0.3,
          targetPauseSec: 0.22,
          targetLufs: -16,
          truePeakLimitDb: -1.2,
          setAsMaster: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Voice cleanup failed');
      await onRefreshProject();
      setStatusBanner(
        `Opt-In Voice Cleanup finished: ${data.result?.beforeLoudness?.integratedLufs} LUFS -> ${data.result?.afterLoudness?.integratedLufs} LUFS, shortened ${data.result?.shortenedSilences ?? 0} pauses (original master untouched).`
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setCleaningId(null);
    }
  };

  const assets = project.audioAssets ?? [];

  return (
    <div className="flex-1 overflow-y-auto p-5 bg-[#101114] space-y-5">
      <div className="border-b border-[#292A32] pb-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold text-white">Voice Studio — {project.title}</h1>
          <p className="text-xs text-[#8B8E98]">
            Synthesize Hinglish/English TTS WAVs or upload your own voiceover as the untouched master track with optional FFmpeg Voice Cleanup.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToEditor}
          className="h-8 px-3 rounded-md bg-[#1B1C23] border border-[#2E303B] text-xs text-white hover:bg-[#232530]"
        >
          Back to Scene Editor
        </button>
      </div>

      {statusBanner && (
        <div className="px-3.5 py-2.5 rounded-md bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusBanner}</span>
        </div>
      )}
      {errorBanner && (
        <div className="px-3.5 py-2.5 rounded-md bg-red-500/10 border border-red-500/35 text-xs text-red-300">
          {errorBanner}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Gemini TTS Synthesis */}
        <div className="p-4 rounded-md bg-[#17181D] border border-[#292A32] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-white flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#9560F5]" />
              <span>AI Voiceover Synthesis (WAV)</span>
            </h2>
            <span className="text-[10.5px] text-[#8B8E98]">Gemini TTS • 24kHz PCM WAV</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10.5px] text-[#9CA3AF] mb-1">Voice Actor</label>
              <select
                value={ttsVoice}
                onChange={(e) => setTtsVoice(e.target.value as VoiceOption)}
                className="w-full h-8 px-2 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
              >
                {VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] text-[#9CA3AF] mb-1">Language</label>
              <select
                value={ttsLanguage}
                onChange={(e) => setTtsLanguage(e.target.value as ScriptLanguage)}
                className="w-full h-8 px-2 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
              >
                <option value="hinglish">Hinglish (Hindi + English)</option>
                <option value="english">English</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10.5px] text-[#9CA3AF] mb-1">
                Target Scene (optional)
              </label>
              <select
                value={ttsSceneId}
                onChange={(e) => {
                  const sid = e.target.value;
                  setTtsSceneId(sid);
                  const found = project.scenes.find((s) => s.id === sid);
                  if (found?.narrationText) setTtsText(found.narrationText);
                }}
                className="w-full h-8 px-2 rounded bg-[#121318] border border-[#292A32] text-xs text-white"
              >
                <option value="">Master Voice Track (Full Project)</option>
                {project.scenes.map((s) => (
                  <option key={s.id} value={s.id}>
                    Scene {s.number}: {s.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] text-[#9CA3AF] mb-1">
                Speaking Speed ({ttsSpeed.toFixed(2)}x)
              </label>
              <input
                type="range"
                min={0.85}
                max={1.25}
                step={0.05}
                value={ttsSpeed}
                onChange={(e) => setTtsSpeed(Number(e.target.value))}
                className="studio-slider w-full mt-2"
              />
            </div>
          </div>

          <textarea
            rows={3}
            value={ttsText}
            onChange={(e) => setTtsText(e.target.value)}
            placeholder="Enter narration text in Hinglish or English..."
            className="w-full rounded bg-[#121318] border border-[#292A32] focus:border-[#9560F5] focus:outline-none p-2.5 text-xs text-[#E5E7EB] resize-none"
          />

          <button
            type="button"
            disabled={isGeneratingTts}
            onClick={handleGenerateTts}
            className="h-8 px-3.5 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] disabled:opacity-60 text-white text-xs font-medium flex items-center gap-1.5"
          >
            {isGeneratingTts ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
            <span>{isGeneratingTts ? 'Synthesizing WAV...' : 'Generate Speech WAV'}</span>
          </button>
        </div>

        {/* Upload User Voiceover Master */}
        <div className="p-4 rounded-md bg-[#17181D] border border-[#292A32] flex flex-col justify-between space-y-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-white flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Upload User Voiceover (Untouched Master)</span>
              </h2>
              <span className="text-[10.5px] text-emerald-300">Zero Auto-Modification</span>
            </div>
            <p className="text-[11.5px] text-[#9CA3AF] leading-relaxed">
              Your uploaded recording stays the untouched master source for timing, transcription, 3D scene planning, and final MP4 export. Voice Cleanup runs only if you explicitly click it below.
            </p>
            <textarea
              rows={2}
              value={uploadAudioPrompt}
              onChange={(e) => setUploadAudioPrompt(e.target.value)}
              placeholder="Optional: describe the audio, characters, environment & mood for 3D scene direction..."
              className="w-full rounded bg-[#121318] border border-[#292A32] focus:border-[#9560F5] focus:outline-none p-2 text-[11.5px] text-[#E5E7EB] resize-none"
            />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".wav,.mp3,.m4a,.ogg,.webm,audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUploadMasterAudio(f);
            }}
          />

          <div className="p-4 rounded-md border border-dashed border-[#343746] bg-[#121318] flex flex-col items-center justify-center gap-2 text-center">
            <FileAudio className="w-6 h-6 text-[#9560F5]" />
            <div className="text-xs text-[#E5E7EB]">
              Drop or upload WAV, MP3, M4A, or OGG voiceover
            </div>
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-3.5 rounded-md bg-[#232530] hover:bg-[#2F3242] border border-[#353848] text-xs text-white font-medium flex items-center gap-1.5"
            >
              {isUploading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{isUploading ? 'Transcribing & Syncing 3D Scenes...' : 'Upload Master Voiceover'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Audio Library + Opt-In Voice Cleanup */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-semibold text-[#E5E7EB]">
          Audio Tracks &amp; Opt-In Voice Cleanup ({assets.length})
        </h2>

        {assets.length === 0 ? (
          <div className="p-4 rounded-md bg-[#17181D] border border-[#292A32] text-xs text-[#8B8E98]">
            No synthesized or uploaded audio tracks yet. Generate speech above, upload a voiceover, or run Plan 3D Scenes from Script Studio.
          </div>
        ) : (
          <div className="space-y-2.5">
            {assets.map((asset) => {
              const tel = telemetryByAsset[asset.id];
              return (
                <div
                  key={asset.id}
                  className="p-3.5 rounded-md bg-[#17181D] border border-[#292A32] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Mic className="w-3.5 h-3.5 text-[#9560F5] shrink-0" />
                      <span className="text-xs font-semibold text-white truncate">{asset.label}</span>
                      {asset.isMaster && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] border border-emerald-500/30">
                          Master Source
                        </span>
                      )}
                      {asset.sourceType === 'cleanup' && (
                        <span className="px-1.5 py-0.5 rounded bg-[#9560F5]/15 text-[#C4A7FF] text-[10px] border border-[#9560F5]/30">
                          FFmpeg Cleaned (-16 LUFS)
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-mono-tabular text-[#8B8E98]">
                      {asset.durationSec.toFixed(2)}s • {asset.sampleRate} Hz • {asset.channels}ch
                    </span>
                  </div>

                  <audio controls src={asset.fileUrl} className="w-full h-8" />

                  {asset.transcriptText && (
                    <div className="p-2 rounded bg-[#121318] border border-[#242632] text-[11px] text-[#D1D5DB]">
                      <span className="text-[#8B8E98] font-medium">Transcript: </span>
                      {asset.transcriptText}
                    </div>
                  )}

                  {asset.cleanupMetrics && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2 rounded bg-[#121318] border border-[#242632] text-[11px]">
                      <div>
                        <span className="text-[#8B8E98]">Before LUFS: </span>
                        <span className="text-white font-mono-tabular">{asset.cleanupMetrics.beforeLufs}</span>
                      </div>
                      <div>
                        <span className="text-[#8B8E98]">After LUFS: </span>
                        <span className="text-emerald-300 font-mono-tabular">{asset.cleanupMetrics.afterLufs}</span>
                      </div>
                      <div>
                        <span className="text-[#8B8E98]">Silences Tightened: </span>
                        <span className="text-white font-mono-tabular">{asset.cleanupMetrics.shortenedSilences}</span>
                      </div>
                      <div>
                        <a
                          href={asset.cleanupMetrics.mp3Url}
                          download
                          className="text-[#A57AFF] hover:underline inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>192kbps MP3</span>
                        </a>
                      </div>
                    </div>
                  )}

                  {tel && (
                    <div className="p-2 rounded bg-[#121318] border border-[#242632] text-[11px] text-[#D1D5DB] flex flex-wrap gap-4 font-mono-tabular">
                      <span>Integrated: {tel.integratedLufs} LUFS</span>
                      <span>True Peak: {tel.truePeakDb} dBTP</span>
                      <span>Detected Pauses: {tel.silenceCount}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={inspectingId === asset.id}
                      onClick={() => handleInspect(asset)}
                      className="h-7 px-2.5 rounded bg-[#21232D] hover:bg-[#2A2D39] border border-[#313443] text-[11px] text-[#E5E7EB] flex items-center gap-1.5"
                    >
                      <Activity className="w-3 h-3 text-[#9560F5]" />
                      <span>{inspectingId === asset.id ? 'Inspecting...' : 'Inspect Audio (FFprobe)'}</span>
                    </button>

                    {asset.sourceType !== 'cleanup' && (
                      <button
                        type="button"
                        disabled={cleaningId === asset.id}
                        onClick={() => handleCleanup(asset)}
                        className="h-7 px-2.5 rounded bg-[#241B38] hover:bg-[#31244D] border border-[#9560F5]/40 text-[11px] text-[#E9DDFF] flex items-center gap-1.5"
                      >
                        <Wand2 className="w-3 h-3 text-[#A57AFF]" />
                        <span>
                          {cleaningId === asset.id ? 'Cleaning (-16 LUFS)...' : 'Run Opt-In Voice Cleanup'}
                        </span>
                      </button>
                    )}

                    <a
                      href={asset.fileUrl}
                      download={asset.filename}
                      className="h-7 px-2.5 rounded bg-[#1B1C23] hover:bg-[#252732] border border-[#2D303C] text-[11px] text-[#D1D5DB] inline-flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download WAV</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Per-scene voice selector */}
      <div className="space-y-2">
        <h2 className="text-xs font-semibold text-[#E5E7EB]">Scene Voice Assignments</h2>
        <div className="space-y-2">
          {project.scenes.map((scene) => (
            <div
              key={scene.id}
              className="p-3 rounded-md bg-[#17181D] border border-[#292A32] flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-white">
                  Scene {scene.number}: {scene.title}
                </div>
                <p className="text-[11px] text-[#9CA3AF] truncate">{scene.narrationText}</p>
              </div>
              <select
                aria-label={`Voice for Scene ${scene.number}`}
                value={scene.voice}
                onChange={(e) => onUpdateScene(scene.id, { voice: e.target.value as VoiceOption })}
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
    </div>
  );
}
