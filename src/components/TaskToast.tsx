import { Bot, X } from 'lucide-react';
import type { StudioJob } from '../lib/timeline';

interface TaskToastProps {
  job?: StudioJob;
  onDismiss: (jobId: string) => void;
  onOpenQueue: () => void;
}

export function TaskToast({ job, onDismiss, onOpenQueue }: TaskToastProps) {
  if (!job || job.dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-3 right-3 z-40 max-w-[440px] bg-[#181920]/95 border border-[#2D2F3B] rounded-lg px-3 py-2 shadow-2xl flex items-start gap-2.5"
    >
      <button
        type="button"
        onClick={onOpenQueue}
        aria-label="Open render queue"
        className="w-7 h-7 rounded-md bg-[#231D36] border border-[#9560F5]/35 flex items-center justify-center shrink-0 mt-0.5 text-[#A57AFF] hover:bg-[#2E2447] transition-colors"
      >
        <Bot className="w-3.5 h-3.5" />
      </button>

      <div className="min-w-0 flex-1 overflow-hidden">
        <div className="text-[11px] font-medium text-[#E5E7EB] font-mono-tabular truncate">
          Task: {job.taskDetail} • {job.progress}% completed • ETA: {job.etaSeconds}s.
        </div>
        <div className="text-[10.5px] text-[#8B8E98] truncate mt-0.5">
          Next: {job.nextTask}
        </div>
      </div>

      <button
        type="button"
        onClick={() => onDismiss(job.id)}
        aria-label="Dismiss task notification"
        className="text-[#6B6E78] hover:text-white transition-colors shrink-0 mt-0.5 ml-1"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
