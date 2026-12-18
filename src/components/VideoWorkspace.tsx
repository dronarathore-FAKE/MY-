import {
  FastForward,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RectangleHorizontal,
  Repeat,
  Rewind,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { formatTimecodeFrames, type Scene } from '../lib/timeline';

interface VideoWorkspaceProps {
  scene: Scene;
  currentTime: number;
  totalDurationSec: number;
  resolution: string;
  fps: number;
  aspectRatio: string;
  isPlaying: boolean;
  isLooping: boolean;
  volume: number;
  isMuted: boolean;
  inspectorCollapsed: boolean;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onPrevScene: () => void;
  onNextScene: () => void;
  onToggleLoop: () => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onOpenInspector: () => void;
}

export function VideoWorkspace({
  scene,
  currentTime,
  totalDurationSec,
  resolution,
  fps,
  aspectRatio,
  isPlaying,
  isLooping,
  volume,
  isMuted,
  inspectorCollapsed,
  onTogglePlay,
  onSeek,
  onPrevScene,
  onNextScene,
  onToggleLoop,
  onVolumeChange,
  onToggleMute,
  onOpenInspector,
}: VideoWorkspaceProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const [showSafeGuides, setShowSafeGuides] = useState(false);
  const [showSubtitles, setShowSubtitles] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showVolumePopover, setShowVolumePopover] = useState(false);

  const safeTotal = Math.max(1, totalDurationSec);
  const progressPct = Math.min(100, Math.max(0, (currentTime / safeTotal) * 100));

  // Compute subtle real-time camera motion transform within the active scene
  const sceneSpan = Math.max(1, scene.endSec - scene.startSec);
  const sceneLocalProgress = Math.min(
    1,
    Math.max(0, (currentTime - scene.startSec) / sceneSpan)
  );

  let cameraTransform = 'scale(1.02)';
  if (scene.cameraMovement === 'Zoom in slow') {
    const s = 1 + sceneLocalProgress * 0.09;
    cameraTransform = `scale(${s.toFixed(4)})`;
  } else if (scene.cameraMovement === 'Camera pan left') {
    const tx = 1.8 - sceneLocalProgress * 3.6;
    cameraTransform = `scale(1.06) translateX(${tx.toFixed(2)}%)`;
  } else if (scene.cameraMovement === 'Dolly tracking') {
    const s = 1.01 + sceneLocalProgress * 0.05;
    const tx = -0.8 + sceneLocalProgress * 1.6;
    cameraTransform = `scale(${s.toFixed(4)}) translateX(${tx.toFixed(2)}%)`;
  }

  const handleScrub = (clientX: number) => {
    const el = progressRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    onSeek(ratio * safeTotal);
  };

  const handleFullscreenToggle = () => {
    const el = stageRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {
        setIsFullscreen((v) => !v);
      });
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {
        setIsFullscreen(false);
      });
    }
  };

  return (
    <section
      aria-label="Video preview workspace"
      className="flex-1 min-w-0 bg-[#101114] flex flex-col items-center justify-center px-4 py-2 overflow-hidden relative"
    >
      {inspectorCollapsed && (
        <button
          type="button"
          onClick={onOpenInspector}
          className="absolute top-3 right-3 z-20 h-[28px] px-2.5 rounded-md bg-[#1B1C23] hover:bg-[#242630] border border-[#2E303B] text-[11px] text-[#E5E7EB] flex items-center gap-1.5"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#9560F5]" />
          <span>Inspector</span>
        </button>
      )}

      <div
        ref={stageRef}
        className={`w-full flex flex-col ${
          isFullscreen ? 'max-w-none h-full justify-center bg-[#090A0D] p-4' : 'max-w-[770px]'
        }`}
      >
        {/* 16:9 Cinema Frame */}
        <div
          onClick={onTogglePlay}
          className="relative w-full aspect-video bg-[#08090C] overflow-hidden rounded-t-[4px] border border-[#23242C] cursor-pointer group"
        >
          <img
            src={scene.thumbnailUrl}
            alt={`Scene ${scene.number}: ${scene.title}`}
            referrerPolicy="no-referrer"
            style={{ transform: cameraTransform }}
            className="w-full h-full object-cover transition-transform duration-150 ease-out select-none"
          />

          {/* Subtle Safe Frame Guide Overlay (toggleable) */}
          {showSafeGuides && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-[90%] h-[90%] border border-dashed border-white/25 relative">
                <div className="absolute inset-[5%] border border-dotted border-[#9560F5]/40" />
              </div>
            </div>
          )}

          {/* Subtle Subtitle Overlay when playing or CC enabled */}
          {(isPlaying || showSubtitles) && scene.subtitleText && (
            <div className="absolute bottom-3 left-6 right-6 flex justify-center pointer-events-none">
              <p className="px-3 py-1 rounded bg-black/75 text-white text-[12px] text-center max-w-[85%] leading-snug">
                {scene.subtitleText}
              </p>
            </div>
          )}
        </div>

        {/* Transport & Scrubber Bar */}
        <div className="bg-[#121318] border-x border-b border-[#23242C] rounded-b-[4px] px-3 pt-2.5 pb-2">
          {/* Scrub Track */}
          <div
            ref={progressRef}
            role="slider"
            tabIndex={0}
            aria-label="Timeline playback scrubber"
            aria-valuemin={0}
            aria-valuemax={safeTotal}
            aria-valuenow={Math.round(currentTime)}
            onClick={(e) => handleScrub(e.clientX)}
            onMouseDown={(e) => {
              handleScrub(e.clientX);
              const onMove = (ev: MouseEvent) => handleScrub(ev.clientX);
              const onUp = () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
              };
              window.addEventListener('mousemove', onMove);
              window.addEventListener('mouseup', onUp);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') onSeek(Math.min(safeTotal, currentTime + 1));
              if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 1));
            }}
            className="h-1.5 w-full bg-[#2B2D37] rounded-full relative cursor-pointer group"
          >
            <div
              className="h-full bg-[#8E55F6] rounded-full"
              style={{ width: `${progressPct}%` }}
            />
            <div
              className="w-2.5 h-2.5 rounded-full bg-[#A57AFF] ring-2 ring-[#121318] absolute top-1/2 -translate-y-1/2 -translate-x-1/2 transition-transform group-hover:scale-125"
              style={{ left: `${progressPct}%` }}
            />
          </div>

          {/* Controls Row */}
          <div className="mt-2 flex items-center justify-between gap-3">
            {/* Left: Timecode + Specs */}
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-mono-tabular text-[11.5px] text-[#E5E7EB] whitespace-nowrap">
                {formatTimecodeFrames(currentTime, fps)}{' '}
                <span className="text-[#6B6E78]">/</span>{' '}
                <span className="text-[#8B8E98]">
                  {formatTimecodeFrames(safeTotal, fps)}
                </span>
              </span>
              <span className="text-[11px] text-[#8B8E98] whitespace-nowrap hidden sm:inline">
                {resolution} <span className="text-[#4B4E5A]">•</span> {fps}fps{' '}
                <span className="text-[#4B4E5A]">•</span> {aspectRatio}
              </span>
              <button
                type="button"
                onClick={() => setShowSafeGuides((v) => !v)}
                title="Toggle broadcast safe guides"
                aria-label="Toggle broadcast safe guides"
                className={`p-1 rounded transition-colors ${
                  showSafeGuides
                    ? 'text-[#9560F5] bg-[#9560F5]/15'
                    : 'text-[#6B6E78] hover:text-[#E5E7EB]'
                }`}
              >
                <RectangleHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowSubtitles((v) => !v)}
                title="Toggle subtitle preview overlay"
                aria-label="Toggle subtitle preview overlay"
                className={`px-1 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                  showSubtitles
                    ? 'text-[#9560F5] bg-[#9560F5]/15'
                    : 'text-[#6B6E78] hover:text-[#E5E7EB]'
                }`}
              >
                CC
              </button>
            </div>

            {/* Center: Transport Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onPrevScene}
                aria-label="Previous scene"
                title="Previous scene"
                className="w-7 h-7 rounded hover:bg-[#1E2028] flex items-center justify-center text-[#9CA3AF] hover:text-white transition-colors"
              >
                <SkipBack className="w-3.5 h-3.5 fill-current" />
              </button>
              <button
                type="button"
                onClick={() => onSeek(Math.max(0, currentTime - 5))}
                aria-label="Rewind 5 seconds"
                title="Rewind 5s"
                className="w-7 h-7 rounded hover:bg-[#1E2028] flex items-center justify-center text-[#9CA3AF] hover:text-white transition-colors"
              >
                <Rewind className="w-3.5 h-3.5 fill-current" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause playback' : 'Play playback'}
                title={isPlaying ? 'Pause' : 'Play'}
                className="w-8 h-7 rounded hover:bg-[#232530] flex items-center justify-center text-white transition-colors"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onSeek(Math.min(safeTotal, currentTime + 5))}
                aria-label="Fast forward 5 seconds"
                title="Fast forward 5s"
                className="w-7 h-7 rounded hover:bg-[#1E2028] flex items-center justify-center text-[#9CA3AF] hover:text-white transition-colors"
              >
                <FastForward className="w-3.5 h-3.5 fill-current" />
              </button>
              <button
                type="button"
                onClick={onNextScene}
                aria-label="Next scene"
                title="Next scene"
                className="w-7 h-7 rounded hover:bg-[#1E2028] flex items-center justify-center text-[#9CA3AF] hover:text-white transition-colors"
              >
                <SkipForward className="w-3.5 h-3.5 fill-current" />
              </button>
            </div>

            {/* Right: Volume, Fullscreen, Loop */}
            <div className="flex items-center gap-1.5 relative">
              <div className="relative flex items-center">
                <button
                  type="button"
                  onClick={onToggleMute}
                  onMouseEnter={() => setShowVolumePopover(true)}
                  aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                  title={isMuted ? 'Unmute' : 'Mute'}
                  className="w-7 h-7 rounded hover:bg-[#1E2028] flex items-center justify-center text-[#9CA3AF] hover:text-white transition-colors"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
                {showVolumePopover && (
                  <div
                    onMouseLeave={() => setShowVolumePopover(false)}
                    className="absolute bottom-8 right-0 z-30 bg-[#1B1C24] border border-[#2E303C] rounded-md px-2.5 py-2 shadow-xl flex items-center gap-2"
                  >
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={isMuted ? 0 : Math.round(volume * 100)}
                      onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                      aria-label="Playback volume"
                      className="studio-slider w-20"
                    />
                    <span className="text-[10px] font-mono-tabular text-[#9CA3AF] w-7 text-right">
                      {isMuted ? 0 : Math.round(volume * 100)}%
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleFullscreenToggle}
                aria-label="Toggle fullscreen preview"
                title="Fullscreen"
                className="w-7 h-7 rounded hover:bg-[#1E2028] flex items-center justify-center text-[#9CA3AF] hover:text-white transition-colors"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onToggleLoop}
                aria-label="Toggle loop playback"
                title="Loop playback"
                className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
                  isLooping
                    ? 'text-[#9560F5] bg-[#9560F5]/15'
                    : 'text-[#9CA3AF] hover:text-white hover:bg-[#1E2028]'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
