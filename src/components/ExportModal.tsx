import { Download, Film, X } from 'lucide-react';
import { useState } from 'react';
import { RENDER_PRESETS, type ExportArtifact, type RenderPresetId } from '../lib/timeline';

interface ExportModalProps {
  open: boolean;
  projectTitle: string;
  resolution: string;
  fps: number;
  aspectRatio: string;
  sceneCount: number;
  onClose: () => void;
  onStartExport: (format: ExportArtifact['format'], presetId?: RenderPresetId) => Promise<void>;
}

export function ExportModal({
  open,
  projectTitle,
  resolution,
  fps,
  aspectRatio,
  sceneCount,
  onClose,
  onStartExport,
}: ExportModalProps) {
  const [selectedPreset, setSelectedPreset] = useState<RenderPresetId | 'manifest'>(
    aspectRatio === '9:16' ? 'draft-720x1280' : 'draft-1280x720'
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  if (!open) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    setErrorText(null);
    try {
      if (selectedPreset === 'manifest') {
        await onStartExport('Project Manifest JSON');
      } else {
        const fmt: ExportArtifact['format'] =
          selectedPreset.includes('1080x1920') || selectedPreset.includes('720x1280')
            ? 'MP4 (Shorts 9:16)'
            : 'MP4 (H.264 1080p)';
        await onStartExport(fmt, selectedPreset);
      }
      onClose();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Export failed to start.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[460px] bg-[#17181D] border border-[#2C2E39] rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#292A32] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-[#9560F5]" />
            <h2 id="export-modal-title" className="text-[13.5px] font-semibold text-white">
              Render &amp; Export Real MP4
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="text-[#8B8E98] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {errorText && (
            <div className="p-2.5 rounded-md bg-red-500/10 border border-red-500/35 text-[11.5px] text-red-300">
              {errorText}
            </div>
          )}
          <div className="p-2.5 rounded-md bg-[#121318] border border-[#262832] flex items-center justify-between text-[11.5px]">
            <span className="text-[#E5E7EB] font-medium truncate">{projectTitle}</span>
            <span className="text-[#8B8E98] font-mono-tabular shrink-0">
              {sceneCount} scenes • {resolution} • {fps}fps • {aspectRatio}
            </span>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-[#9CA3AF]">
              Render Preset (FFmpeg H.264 + AAC + ASS Subtitles + QC)
            </span>
            {RENDER_PRESETS.map((p) => {
              const active = selectedPreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPreset(p.id)}
                  className={`w-full text-left px-3 py-2 rounded-md border transition-colors ${
                    active
                      ? 'bg-[#221B35] border-[#9560F5]/70 text-white'
                      : 'bg-[#121318] border-[#292A32] text-[#D1D5DB] hover:border-[#3A3D4A]'
                  }`}
                >
                  <div className="text-[12px] font-medium">{p.label}</div>
                  <div className="text-[10.5px] text-[#8B8E98]">
                    {p.aspectRatio} • Real Three.js 3D frame render &amp; 4×3 contact sheet
                  </div>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedPreset('manifest')}
              className={`w-full text-left px-3 py-2 rounded-md border transition-colors ${
                selectedPreset === 'manifest'
                  ? 'bg-[#221B35] border-[#9560F5]/70 text-white'
                  : 'bg-[#121318] border-[#292A32] text-[#D1D5DB] hover:border-[#3A3D4A]'
              }`}
            >
              <div className="text-[12px] font-medium">Project Manifest JSON</div>
              <div className="text-[10.5px] text-[#8B8E98]">Full scene prompts, 3D rigs, timecodes &amp; audio sync map</div>
            </button>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-[#292A32] flex items-center justify-end gap-2 bg-[#14151A]">
          <button
            type="button"
            onClick={onClose}
            className="h-[32px] px-3 rounded-md bg-[#1B1C23] hover:bg-[#242630] border border-[#2E303B] text-[12px] text-[#D1D5DB]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className="h-[32px] px-3.5 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] disabled:opacity-60 text-white text-[12px] font-medium flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{submitting ? 'Starting Render...' : 'Start Real Export'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
