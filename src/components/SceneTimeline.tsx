import {
  Film,
  Layers,
  Mic,
  Music,
  SlidersHorizontal,
  Type,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  formatTimeMMSS,
  generateDeterministicWaveform,
  pxToTime,
  timeToPx,
  type Scene,
} from '../lib/timeline';

interface SceneTimelineProps {
  scenes: Scene[];
  selectedSceneId: string;
  currentTime: number;
  backgroundMusic: {
    filename: string;
    durationSec: number;
    volume: number;
  };
  searchQuery: string;
  onSelectScene: (scene: Scene) => void;
  onSeek: (timeSec: number) => void;
}

export function SceneTimeline({
  scenes,
  selectedSceneId,
  currentTime,
  backgroundMusic,
  searchQuery,
  onSelectScene,
  onSeek,
}: SceneTimelineProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const trackAreaRef = useRef<HTMLDivElement>(null);
  const [zoomPercent, setZoomPercent] = useState(118);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showWaveforms, setShowWaveforms] = useState(true);
  const [showSubtitlesTrack, setShowSubtitlesTrack] = useState(true);
  const [mutedTracks, setMutedTracks] = useState<{
    narration: boolean;
    music: boolean;
  }>({ narration: false, music: false });

  const scenesEndSec = scenes.length > 0 ? scenes[scenes.length - 1].endSec : 72;
  const timelineSpanSec = Math.max(84, scenesEndSec + 12);
  const timelineWidthPx = Math.max(960, timeToPx(timelineSpanSec, zoomPercent));

  const majorTicks = useMemo(() => {
    const ticks: number[] = [];
    for (let t = 0; t <= timelineSpanSec; t += 10) {
      ticks.push(t);
    }
    return ticks;
  }, [timelineSpanSec]);

  const minorTicks = useMemo(() => {
    const ticks: number[] = [];
    for (let t = 0; t <= timelineSpanSec; t += 2) {
      if (t % 10 !== 0) ticks.push(t);
    }
    return ticks;
  }, [timelineSpanSec]);

  const narrationEndSec = scenes.length >= 4 ? scenes[3].endSec : scenesEndSec;
  const narrationBars = useMemo(
    () => generateDeterministicWaveform('Arthur-Narration-01-04', 96),
    []
  );
  const musicBars = useMemo(
    () => generateDeterministicWaveform(backgroundMusic.filename, 140),
    [backgroundMusic.filename]
  );

  const selectedScene = scenes.find((s) => s.id === selectedSceneId) ?? scenes[0];
  const playheadLeftPx = timeToPx(currentTime, zoomPercent);

  const seekFromClientX = (clientX: number) => {
    const el = trackAreaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left);
    let nextTime = pxToTime(x, zoomPercent);
    if (snapEnabled) {
      // Snap softly within 0.45s of scene boundaries
      for (const s of scenes) {
        if (Math.abs(nextTime - s.startSec) < 0.45) {
          nextTime = s.startSec;
          break;
        }
      }
    }
    onSeek(Math.min(timelineSpanSec, Math.max(0, nextTime)));
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();

  return (
    <section
      aria-label="Scene Timeline"
      className="h-[208px] shrink-0 bg-[#131419] border-t border-[#292A32] flex flex-col select-none relative"
    >
      {/* Timeline Toolbar */}
      <div className="h-[32px] px-3.5 bg-[#17181D] border-b border-[#292A32] flex items-center justify-between shrink-0 relative">
        <div className="flex items-center gap-3">
          <h2 className="text-[12px] font-semibold text-[#E5E7EB]">
            Scene Timeline
          </h2>
          {normalizedSearch && (
            <span className="text-[10.5px] text-[#9560F5]">
              Highlighting matches for "{searchQuery}"
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoomPercent((z) => Math.max(60, z - 15))}
            aria-label="Zoom out timeline"
            title="Zoom out"
            className="w-6 h-6 rounded hover:bg-[#232530] flex items-center justify-center text-[#9CA3AF] hover:text-white transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <input
            type="range"
            min={60}
            max={200}
            value={zoomPercent}
            onChange={(e) => setZoomPercent(Number(e.target.value))}
            aria-label="Timeline zoom level"
            className="studio-slider w-20"
          />

          <button
            type="button"
            onClick={() => setZoomPercent((z) => Math.min(200, z + 15))}
            aria-label="Zoom in timeline"
            title="Zoom in"
            className="w-6 h-6 rounded hover:bg-[#232530] flex items-center justify-center text-[#9CA3AF] hover:text-white transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-3.5 bg-[#292A32] mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setSnapEnabled((v) => !v)}
            aria-pressed={snapEnabled}
            aria-label="Toggle timeline snapping"
            title={snapEnabled ? 'Snapping enabled' : 'Snapping disabled'}
            className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
              snapEnabled
                ? 'text-[#A57AFF] bg-[#9560F5]/15'
                : 'text-[#8B8E98] hover:bg-[#232530] hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-expanded={settingsOpen}
            aria-label="Timeline settings"
            title="Timeline settings"
            className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
              settingsOpen
                ? 'text-white bg-[#252732]'
                : 'text-[#8B8E98] hover:bg-[#232530] hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>

        {settingsOpen && (
          <div className="absolute right-3 top-9 z-40 w-[210px] bg-[#1B1C24] border border-[#2E303C] rounded-md p-2.5 shadow-2xl space-y-2 text-[11px]">
            <div className="font-semibold text-white pb-1 border-b border-[#292A32]">
              Timeline Track Options
            </div>
            <label className="flex items-center justify-between text-[#D1D5DB] cursor-pointer">
              <span>Show audio waveforms</span>
              <input
                type="checkbox"
                checked={showWaveforms}
                onChange={(e) => setShowWaveforms(e.target.checked)}
                className="accent-[#9560F5]"
              />
            </label>
            <label className="flex items-center justify-between text-[#D1D5DB] cursor-pointer">
              <span>Show subtitle lane</span>
              <input
                type="checkbox"
                checked={showSubtitlesTrack}
                onChange={(e) => setShowSubtitlesTrack(e.target.checked)}
                className="accent-[#9560F5]"
              />
            </label>
            <label className="flex items-center justify-between text-[#D1D5DB] cursor-pointer">
              <span>Magnetic scene snap</span>
              <input
                type="checkbox"
                checked={snapEnabled}
                onChange={(e) => setSnapEnabled(e.target.checked)}
                className="accent-[#9560F5]"
              />
            </label>
          </div>
        )}
      </div>

      {/* Scrollable Multitrack Canvas */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-x-auto overflow-y-hidden flex bg-[#111216]"
      >
        {/* Sticky Left Track Header Icons */}
        <div className="w-[42px] shrink-0 bg-[#14151A] border-r border-[#292A32] sticky left-0 z-20 flex flex-col">
          <div className="h-[22px] border-b border-[#292A32] bg-[#121318]" />
          <div
            className="h-[52px] border-b border-[#22242C] flex items-center justify-center text-[#767985]"
            title="Video track"
          >
            <Film className="w-3.5 h-3.5" />
          </div>
          <button
            type="button"
            onClick={() =>
              setMutedTracks((m) => ({ ...m, narration: !m.narration }))
            }
            aria-label={
              mutedTracks.narration
                ? 'Unmute narration track'
                : 'Mute narration track'
            }
            title={
              mutedTracks.narration ? 'Narration muted' : 'Narration track active'
            }
            className={`h-[32px] border-b border-[#22242C] flex items-center justify-center transition-colors ${
              mutedTracks.narration
                ? 'text-[#EF4444]'
                : 'text-[#8B8E98] hover:text-white'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
          {showSubtitlesTrack && (
            <div
              className="h-[28px] border-b border-[#22242C] flex items-center justify-center text-[#767985]"
              title="Subtitle track"
            >
              <Type className="w-3.5 h-3.5" />
            </div>
          )}
          <button
            type="button"
            onClick={() => setMutedTracks((m) => ({ ...m, music: !m.music }))}
            aria-label={
              mutedTracks.music
                ? 'Unmute background music track'
                : 'Mute background music track'
            }
            title={mutedTracks.music ? 'Music muted' : 'Background music active'}
            className={`h-[32px] flex items-center justify-center transition-colors ${
              mutedTracks.music
                ? 'text-[#EF4444]'
                : 'text-[#8B8E98] hover:text-white'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right Track Lanes + Time Ruler + Playhead */}
        <div
          ref={trackAreaRef}
          style={{ width: `${timelineWidthPx}px` }}
          className="relative shrink-0"
        >
          {/* Time Ruler */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Time ruler playhead"
            aria-valuemin={0}
            aria-valuemax={timelineSpanSec}
            aria-valuenow={Math.round(currentTime)}
            onMouseDown={(e) => {
              seekFromClientX(e.clientX);
              const onMove = (ev: MouseEvent) => seekFromClientX(ev.clientX);
              const onUp = () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
              };
              window.addEventListener('mousemove', onMove);
              window.addEventListener('mouseup', onUp);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') onSeek(Math.min(timelineSpanSec, currentTime + 1));
              if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 1));
            }}
            className="h-[22px] bg-[#121318] border-b border-[#292A32] relative cursor-pointer"
          >
            {minorTicks.map((t) => (
              <div
                key={`minor-${t}`}
                className="absolute bottom-0 w-px h-1 bg-[#2A2C36]"
                style={{ left: `${timeToPx(t, zoomPercent)}px` }}
              />
            ))}
            {majorTicks.map((t) => (
              <div
                key={`major-${t}`}
                className="absolute top-0 bottom-0 flex flex-col justify-between"
                style={{ left: `${timeToPx(t, zoomPercent)}px` }}
              >
                <span className="text-[10px] font-mono-tabular text-[#8B8E98] pl-1 pt-0.5 leading-none">
                  {formatTimeMMSS(t)}
                </span>
                <span className="w-px h-1.5 bg-[#3D404E]" />
              </div>
            ))}
          </div>

          {/* Track 1: Video Scene Blocks */}
          <div className="h-[52px] border-b border-[#22242C] relative bg-[#121317]">
            {scenes.map((scene) => {
              const leftPx = timeToPx(scene.startSec, zoomPercent);
              const widthPx = Math.max(82, timeToPx(scene.durationSec, zoomPercent) - 3);
              const isSelected = scene.id === selectedSceneId;
              const isMatched =
                !normalizedSearch ||
                `${scene.number} ${scene.title} ${scene.visualPrompt} ${scene.subtitleText}`
                  .toLowerCase()
                  .includes(normalizedSearch);

              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => onSelectScene(scene)}
                  aria-label={`Select Scene ${scene.number}: ${scene.title}`}
                  aria-pressed={isSelected}
                  style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                  className={`absolute top-1 bottom-1 rounded-[4px] border overflow-hidden flex items-stretch justify-between text-left transition-colors ${
                    isSelected
                      ? 'bg-[#211A34] border-[#9560F5] ring-1 ring-[#9560F5]/45 z-10'
                      : 'bg-[#191B22] border-[#2C2E38] hover:border-[#434656]'
                  } ${!isMatched ? 'opacity-40' : ''}`}
                >
                  <div className="px-1.5 py-0.5 min-w-0 flex-1 flex flex-col justify-center leading-tight">
                    <div className="text-[10px] font-semibold text-[#E5E7EB] truncate">
                      Scene {scene.number}
                    </div>
                    <div className="text-[9.5px] text-[#B4B7C2] truncate">
                      {scene.title}
                    </div>
                    <div className="text-[8.5px] font-mono-tabular text-[#7C808E] truncate mt-0.5">
                      {formatTimeMMSS(scene.startSec)} - {formatTimeMMSS(scene.endSec)}
                    </div>
                  </div>
                  <img
                    src={scene.thumbnailUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-[42px] h-full object-cover shrink-0 border-l border-[#292A32]"
                  />
                </button>
              );
            })}
          </div>

          {/* Track 2: Narration Audio Waveform */}
          <div className="h-[32px] border-b border-[#22242C] relative bg-[#111216]">
            <div
              style={{
                left: `${timeToPx(0, zoomPercent)}px`,
                width: `${Math.max(180, timeToPx(narrationEndSec, zoomPercent) - 3)}px`,
              }}
              className={`absolute top-1 bottom-1 rounded-[4px] bg-[#191B22] border border-[#292A32] px-2 flex items-center gap-2 overflow-hidden ${
                mutedTracks.narration ? 'opacity-40' : ''
              }`}
            >
              <div className="flex items-center gap-1.5 shrink-0 text-[10.5px] text-[#D1D5DB] whitespace-nowrap">
                <Mic className="w-3 h-3 text-[#8B8E98]" />
                <span>{(scenes[0]?.voice || 'Narration').split(' ')[0]} • Scene 01–{String(Math.max(1, scenes.length)).padStart(2, '0')}</span>
              </div>
              {showWaveforms && (
                <div className="flex-1 h-[18px] flex items-center gap-[2px] overflow-hidden" aria-hidden="true">
                  {narrationBars.map((h, i) => (
                    <span
                      key={i}
                      className="flex-1 min-w-[1px] rounded-full bg-[#4F5466]"
                      style={{ height: `${Math.round(h * 100)}%` }}
                    />
                  ))}
                </div>
              )}
              <span className="text-[9.5px] font-mono-tabular text-[#7C808E] shrink-0">
                {formatTimeMMSS(narrationEndSec)}
              </span>
            </div>
          </div>

          {/* Track 3: Subtitle Track */}
          {showSubtitlesTrack && (
            <div className="h-[28px] border-b border-[#22242C] relative bg-[#111216]">
              {selectedScene && (
                <button
                  type="button"
                  onClick={() => onSelectScene(selectedScene)}
                  style={{
                    left: `${timeToPx(selectedScene.startSec, zoomPercent)}px`,
                    width: `${Math.max(140, timeToPx(selectedScene.durationSec, zoomPercent) + 70)}px`,
                  }}
                  className="absolute top-0.5 bottom-0.5 rounded-[4px] bg-[#1B1D25] border border-[#2F313E] hover:border-[#9560F5]/60 px-2.5 flex items-center text-left overflow-hidden"
                >
                  <span className="text-[10.5px] text-[#D1D5DB] truncate">
                    {selectedScene.subtitleText}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Track 4: Background Music Track */}
          <div className="h-[32px] relative bg-[#111216]">
            <div
              style={{
                left: `${timeToPx(0, zoomPercent)}px`,
                width: `${Math.max(400, timelineWidthPx - 24)}px`,
              }}
              className={`absolute top-1 bottom-1 rounded-[4px] bg-[#181A21] border border-[#272933] px-2 flex items-center gap-2 overflow-hidden ${
                mutedTracks.music ? 'opacity-40' : ''
              }`}
            >
              <div className="flex items-center gap-1.5 shrink-0 text-[10.5px] text-[#C4C7D0] whitespace-nowrap">
                <Music className="w-3 h-3 text-[#7E8290]" />
                <span>{backgroundMusic.filename}</span>
              </div>
              {showWaveforms && (
                <div className="flex-1 h-[16px] flex items-center gap-[2px] overflow-hidden" aria-hidden="true">
                  {musicBars.map((h, i) => (
                    <span
                      key={i}
                      className="flex-1 min-w-[1px] rounded-full bg-[#3E4352]"
                      style={{ height: `${Math.round(h * 88)}%` }}
                    />
                  ))}
                </div>
              )}
              <span className="text-[9.5px] font-mono-tabular text-[#7C808E] shrink-0">
                {formatTimeMMSS(backgroundMusic.durationSec)}
              </span>
            </div>
          </div>

          {/* Continuous Violet Playhead */}
          <div
            className="absolute top-0 bottom-0 pointer-events-none z-30"
            style={{ left: `${playheadLeftPx}px` }}
          >
            <div className="w-2.5 h-3 -translate-x-1/2 rounded-b-[3px] bg-[#9560F5]" />
            <div className="w-[1.5px] h-full -translate-x-1/2 bg-[#9560F5]" />
          </div>
        </div>
      </div>
    </section>
  );
}
