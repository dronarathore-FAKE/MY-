import { Download, Film, X } from 'lucide-react';
import { useState } from 'react';
import type { ExportArtifact } from '../lib/timeline';

interface ExportModalProps {
  open: boolean;
  projectTitle: string;
  resolution: string;
  fps: number;
  aspectRatio: string;
  sceneCount: number;
  onClose: () => void;
  onStartExport: (format: ExportArtifact['format']) => Promise<void>;
}

const FORMATS: Array<{
  id: ExportArtifact['format'];
  detail: string;
}> = [
  { id: 'MP4 (4K H.265)', detail: '3840 × 2160 • Hardware encoded master' },
  { id: 'ProRes 422 HQ', detail: '10-bit editing mezzanine container' },
  { id: 'WebM VP9', detail: 'Web-optimized adaptive stream' },
  { id: 'Project Manifest JSON', detail: 'Full scene prompts, timecodes & audio sync map' },
];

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
  const [selectedFormat, setSelectedFormat] =
    useState<ExportArtifact['format']>('MP4 (4K H.265)');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onStartExport(selectedFormat);
      onClose();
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
      <div className="w-full max-w-[440px] bg-[#17181D] border border-[#2C2E39] rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#292A32] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-[#9560F5]" />
            <h2 id="export-modal-title" className="text-[13.5px] font-semibold text-white">
              Export Video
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
          <div className="p-2.5 rounded-md bg-[#121318] border border-[#262832] flex items-center justify-between text-[11.5px]">
            <span className="text-[#E5E7EB] font-medium truncate">{projectTitle}</span>
            <span className="text-[#8B8E98] font-mono-tabular shrink-0">
              {sceneCount} scenes • {resolution} • {fps}fps • {aspectRatio}
            </span>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-[#9CA3AF]">
              Delivery Format
            </span>
            {FORMATS.map((fmt) => {
              const active = selectedFormat === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setSelectedFormat(fmt.id)}
                  className={`w-full text-left px-3 py-2 rounded-md border transition-colors ${
                    active
                      ? 'bg-[#221B35] border-[#9560F5]/70 text-white'
                      : 'bg-[#121318] border-[#292A32] text-[#D1D5DB] hover:border-[#3A3D4A]'
                  }`}
                >
                  <div className="text-[12px] font-medium">{fmt.id}</div>
                  <div className="text-[10.5px] text-[#8B8E98]">{fmt.detail}</div>
                </button>
              );
            })}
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
            <span>{submitting ? 'Starting Export...' : 'Start Export'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
