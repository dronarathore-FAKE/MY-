import {
  Camera,
  ChevronDown,
  Film,
  Focus,
  Mic,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CHARACTER_LIBRARY,
  ENVIRONMENT_OPTIONS,
  generateDeterministicWaveform,
  type AIModelId,
  type CameraFraming,
  type CameraMovement,
  type CharacterAction,
  type EnvironmentId,
  type LightingPreset,
  type Scene,
  type SfxCue,
  type VoiceOption,
} from '../lib/timeline';

interface SceneInspectorProps {
  scene: Scene;
  onApplyChanges: (sceneId: string, updates: Partial<Scene>) => Promise<void>;
  onRegenerateScene: (sceneId: string) => Promise<void>;
  onSyncAudio: (sceneId: string) => Promise<void>;
  onCloseInspector: () => void;
  isSaving: boolean;
}

const AI_MODELS: AIModelId[] = [
  'RicksClips-V2-Ultra (Cinematic)',
  'RicksClips-V2-Fast',
  'Veo-3-Cinema',
  'RicksClips-V1-Legacy',
];

const VOICES: VoiceOption[] = [
  'Kore (Hinglish Storyteller, 1.0x)',
  'Puck (Energetic Host, 1.05x)',
  'Arthur (Deep Narrative, 1.05x)',
  'Elena (Documentary Warm, 1.0x)',
  'Marcus (Broadcast, 1.0x)',
];

const CAMERA_MOVEMENTS: Array<{ id: CameraMovement; icon: typeof Camera }> = [
  { id: 'Camera pan left', icon: Camera },
  { id: 'Zoom in slow', icon: Focus },
  { id: 'Dolly tracking', icon: Film },
];

export function SceneInspector({
  scene,
  onApplyChanges,
  onRegenerateScene,
  onSyncAudio,
  onCloseInspector,
  isSaving,
}: SceneInspectorProps) {
  const [model, setModel] = useState<AIModelId>(scene.model);
  const [visualPrompt, setVisualPrompt] = useState(scene.visualPrompt);
  const [cameraMovement, setCameraMovement] = useState<CameraMovement>(scene.cameraMovement);
  const [voice, setVoice] = useState<VoiceOption>(scene.voice);
  const [narrationText, setNarrationText] = useState(scene.narrationText);
  const [subtitleText, setSubtitleText] = useState(scene.subtitleText);

  const [characterId, setCharacterId] = useState(scene.characterId ?? 'arjun-narrator');
  const [environmentId, setEnvironmentId] = useState<EnvironmentId>(scene.environmentId ?? 'indian-street');
  const [action, setAction] = useState<CharacterAction>(scene.action ?? 'talk');
  const [cameraFraming, setCameraFraming] = useState<CameraFraming>(scene.cameraFraming ?? 'Medium');
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>(scene.lightingPreset ?? 'Lite');
  const [sfxCue, setSfxCue] = useState<SfxCue>(scene.sfxCue ?? 'whoosh');

  const [isAuditioningVoice, setIsAuditioningVoice] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setModel(scene.model);
    setVisualPrompt(scene.visualPrompt);
    setCameraMovement(scene.cameraMovement);
    setVoice(scene.voice);
    setNarrationText(scene.narrationText);
    setSubtitleText(scene.subtitleText);
    setCharacterId(scene.characterId ?? 'arjun-narrator');
    setEnvironmentId(scene.environmentId ?? 'indian-street');
    setAction(scene.action ?? 'talk');
    setCameraFraming(scene.cameraFraming ?? 'Medium');
    setLightingPreset(scene.lightingPreset ?? 'Lite');
    setSfxCue(scene.sfxCue ?? 'whoosh');
    setIsAuditioningVoice(false);
    previewAudioRef.current?.pause();
  }, [scene]);

  const isDirty =
    model !== scene.model ||
    visualPrompt !== scene.visualPrompt ||
    cameraMovement !== scene.cameraMovement ||
    voice !== scene.voice ||
    narrationText !== scene.narrationText ||
    subtitleText !== scene.subtitleText ||
    characterId !== (scene.characterId ?? 'arjun-narrator') ||
    environmentId !== (scene.environmentId ?? 'indian-street') ||
    action !== (scene.action ?? 'talk') ||
    cameraFraming !== (scene.cameraFraming ?? 'Medium') ||
    lightingPreset !== (scene.lightingPreset ?? 'Lite') ||
    sfxCue !== (scene.sfxCue ?? 'whoosh');

  const waveformBars = useMemo(
    () => generateDeterministicWaveform(`${scene.id}-${voice}-${narrationText.slice(0, 12)}`, 54),
    [scene.id, voice, narrationText]
  );

  const handleToggleAudition = () => {
    if (isAuditioningVoice) {
      previewAudioRef.current?.pause();
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      setIsAuditioningVoice(false);
      return;
    }

    if (scene.audioUrl) {
      const audio = new Audio(scene.audioUrl);
      previewAudioRef.current = audio;
      setIsAuditioningVoice(true);
      audio.onended = () => setIsAuditioningVoice(false);
      audio.onerror = () => setIsAuditioningVoice(false);
      void audio.play().catch(() => setIsAuditioningVoice(false));
      return;
    }

    setIsAuditioningVoice(true);
    if ('speechSynthesis' in window && narrationText.trim()) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(narrationText);
      utter.rate = voice.includes('1.05x') ? 1.05 : 1.0;
      utter.onend = () => setIsAuditioningVoice(false);
      utter.onerror = () => setIsAuditioningVoice(false);
      window.speechSynthesis.speak(utter);
    } else {
      setTimeout(() => setIsAuditioningVoice(false), 1600);
    }
  };

  return (
    <aside
      aria-label={`Scene ${scene.number} Inspector`}
      className="w-[348px] shrink-0 bg-[#17181D] border-l border-[#292A32] flex flex-col h-full"
    >
      <div className="h-[36px] px-3.5 border-b border-[#292A32] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-white">
          <span>Scene {scene.number} Inspector</span>
          <span className="text-[#6B6E78]" aria-hidden="true">•</span>
          <span className="text-[#9560F5] font-medium">{scene.status}</span>
        </div>
        <button
          type="button"
          onClick={onCloseInspector}
          aria-label="Close scene inspector"
          className="w-6 h-6 rounded hover:bg-[#232530] flex items-center justify-center text-[#8B8E98] hover:text-white transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-2 space-y-2">
        <div>
          <label htmlFor="inspector-ai-model" className="block text-[10.5px] font-medium text-[#9CA3AF] mb-1">
            AI Model
          </label>
          <div className="relative">
            <Sparkles className="w-3.5 h-3.5 text-[#9560F5] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              id="inspector-ai-model"
              value={model}
              onChange={(e) => setModel(e.target.value as AIModelId)}
              className="w-full h-[28px] pl-8 pr-7 rounded-md bg-[#121318] border border-[#292A32] focus:border-[#9560F5] focus:outline-none text-[11px] text-[#E5E7EB] appearance-none cursor-pointer"
            >
              {AI_MODELS.map((m) => (
                <option key={m} value={m} className="bg-[#17181D] text-[#E5E7EB]">
                  {m}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#6B6E78] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        <div>
          <label htmlFor="inspector-visual-prompt" className="block text-[10.5px] font-medium text-[#9CA3AF] mb-1">
            Visual Prompt
          </label>
          <textarea
            id="inspector-visual-prompt"
            rows={3}
            value={visualPrompt}
            onChange={(e) => setVisualPrompt(e.target.value)}
            className="w-full rounded-md bg-[#121318] border border-[#292A32] focus:border-[#9560F5] focus:outline-none px-2.5 py-1.5 text-[11px] leading-[1.4] text-[#E5E7EB] resize-none"
          />
        </div>

        <div>
          <span className="block text-[10.5px] font-medium text-[#9CA3AF] mb-1">Camera Movement</span>
          <div className="grid grid-cols-3 gap-1" role="group" aria-label="Camera Movement">
            {CAMERA_MOVEMENTS.map((cam) => {
              const Icon = cam.icon;
              const selected = cameraMovement === cam.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => setCameraMovement(cam.id)}
                  aria-pressed={selected}
                  className={`h-[27px] px-1 rounded-md border flex items-center justify-center gap-1 text-[10px] whitespace-nowrap transition-colors ${
                    selected
                      ? 'bg-[#251E38] border-[#9560F5]/70 text-white font-medium'
                      : 'bg-[#121318] border-[#292A32] text-[#9CA3AF] hover:border-[#3A3D4A] hover:text-[#E5E7EB]'
                  }`}
                >
                  <Icon className={`w-3 h-3 shrink-0 ${selected ? 'text-[#A57AFF]' : 'text-[#767985]'}`} />
                  <span>{cam.id}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="inspector-voice" className="block text-[10.5px] font-medium text-[#9CA3AF] mb-1">
            Narration &amp; Audio
          </label>
          <div className="relative mb-1.5">
            <Mic className="w-3.5 h-3.5 text-[#9560F5] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              id="inspector-voice"
              value={voice}
              onChange={(e) => setVoice(e.target.value as VoiceOption)}
              className="w-full h-[28px] pl-8 pr-7 rounded-md bg-[#121318] border border-[#292A32] focus:border-[#9560F5] focus:outline-none text-[11px] text-[#E5E7EB] appearance-none cursor-pointer"
            >
              {VOICES.map((v) => (
                <option key={v} value={v} className="bg-[#17181D] text-[#E5E7EB]">
                  {v}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#6B6E78] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="rounded-md bg-[#121318] border border-[#292A32] focus-within:border-[#9560F5] overflow-hidden">
            <textarea
              aria-label="Narration text"
              rows={2}
              value={narrationText}
              onChange={(e) => setNarrationText(e.target.value)}
              className="w-full bg-transparent px-2.5 pt-1.5 pb-1 text-[11px] leading-[1.38] text-[#E5E7EB] focus:outline-none resize-none"
            />
            <div className="px-2 py-1 border-t border-[#22242D] bg-[#15161C] flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleAudition}
                aria-label={isAuditioningVoice ? 'Stop voice preview' : 'Play voice preview'}
                title={scene.audioUrl ? 'Play synthesized WAV' : 'Preview narration'}
                className="w-5 h-5 rounded bg-[#232530] hover:bg-[#9560F5]/25 flex items-center justify-center text-[#D1D5DB] hover:text-white shrink-0 transition-colors"
              >
                {isAuditioningVoice ? <Pause className="w-2.5 h-2.5 fill-current" /> : <Play className="w-2.5 h-2.5 fill-current" />}
              </button>
              <div onClick={handleToggleAudition} className="flex-1 h-[16px] flex items-center gap-[2px] cursor-pointer" aria-hidden="true">
                {waveformBars.map((height, idx) => (
                  <span
                    key={idx}
                    className={`flex-1 rounded-full transition-colors ${
                      isAuditioningVoice && idx % 3 === 0 ? 'bg-[#9560F5]' : 'bg-[#4E5262]'
                    }`}
                    style={{ height: `${Math.round(height * 100)}%` }}
                  />
                ))}
              </div>
              <Volume2 className="w-3 h-3 text-[#6B6E78] shrink-0" />
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="inspector-subtitle" className="block text-[10.5px] font-medium text-[#9CA3AF] mb-1">
            Subtitle track
          </label>
          <input
            id="inspector-subtitle"
            type="text"
            value={subtitleText}
            onChange={(e) => setSubtitleText(e.target.value)}
            className="w-full h-[28px] px-2.5 rounded-md bg-[#121318] border border-[#292A32] focus:border-[#9560F5] focus:outline-none text-[11px] text-[#E5E7EB]"
          />
        </div>

        {/* 3D Rig & Stage Staging */}
        <div className="pt-1 border-t border-[#24252E] space-y-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7C808E]">3D Stick-Figure Stage</div>
          <div className="grid grid-cols-2 gap-1.5">
            <select
              aria-label="3D Character"
              value={characterId}
              onChange={(e) => setCharacterId(e.target.value)}
              className="h-[26px] px-2 rounded bg-[#121318] border border-[#292A32] text-[10.5px] text-[#E5E7EB]"
            >
              {CHARACTER_LIBRARY.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.role.split(' ')[0]})
                </option>
              ))}
            </select>
            <select
              aria-label="3D Environment"
              value={environmentId}
              onChange={(e) => setEnvironmentId(e.target.value as EnvironmentId)}
              className="h-[26px] px-2 rounded bg-[#121318] border border-[#292A32] text-[10.5px] text-[#E5E7EB]"
            >
              {ENVIRONMENT_OPTIONS.map((env) => (
                <option key={env.id} value={env.id}>
                  {env.label.split(' (')[0]}
                </option>
              ))}
            </select>
            <select
              aria-label="Character Action"
              value={action}
              onChange={(e) => setAction(e.target.value as CharacterAction)}
              className="h-[26px] px-2 rounded bg-[#121318] border border-[#292A32] text-[10.5px] text-[#E5E7EB]"
            >
              <option value="talk">Action: Talk</option>
              <option value="walk">Action: Walk</option>
              <option value="carry">Action: Carry</option>
              <option value="grip">Action: Grip</option>
              <option value="gaze">Action: Gaze</option>
              <option value="idle">Action: Idle</option>
            </select>
            <select
              aria-label="Camera Framing"
              value={cameraFraming}
              onChange={(e) => setCameraFraming(e.target.value as CameraFraming)}
              className="h-[26px] px-2 rounded bg-[#121318] border border-[#292A32] text-[10.5px] text-[#E5E7EB]"
            >
              <option value="Wide">Framing: Wide</option>
              <option value="Medium">Framing: Medium</option>
              <option value="Close-Up">Framing: Close-Up</option>
            </select>
            <select
              aria-label="Lighting Preset"
              value={lightingPreset}
              onChange={(e) => setLightingPreset(e.target.value as LightingPreset)}
              className="h-[26px] px-2 rounded bg-[#121318] border border-[#292A32] text-[10.5px] text-[#E5E7EB]"
            >
              <option value="Lite">Lighting: Lite</option>
              <option value="Full">Lighting: Full</option>
            </select>
            <select
              aria-label="SFX Cue"
              value={sfxCue}
              onChange={(e) => setSfxCue(e.target.value as SfxCue)}
              className="h-[26px] px-2 rounded bg-[#121318] border border-[#292A32] text-[10.5px] text-[#E5E7EB]"
            >
              <option value="none">SFX: None</option>
              <option value="whoosh">SFX: Whoosh</option>
              <option value="pop">SFX: Pop</option>
              <option value="chime">SFX: Chime</option>
              <option value="footsteps">SFX: Footsteps</option>
              <option value="ambient-hum">SFX: Ambient Hum</option>
            </select>
          </div>
        </div>
      </div>

      <div className="px-3 py-2 border-t border-[#292A32] flex items-center gap-1.5 shrink-0 bg-[#17181D]">
        <button
          type="button"
          onClick={() => onRegenerateScene(scene.id)}
          className="h-[28px] px-2 rounded-md bg-[#1D1F27] hover:bg-[#252833] border border-[#2E303C] text-[10.5px] text-[#E5E7EB] font-medium flex items-center justify-center gap-1 whitespace-nowrap transition-colors shrink-0"
        >
          <RefreshCw className="w-3 h-3 text-[#9CA3AF] shrink-0" />
          <span>Regenerate Scene</span>
        </button>

        <button
          type="button"
          disabled={isSaving}
          onClick={() =>
            onApplyChanges(scene.id, {
              model,
              visualPrompt,
              cameraMovement,
              voice,
              narrationText,
              subtitleText,
              characterId,
              environmentId,
              action,
              cameraFraming,
              lightingPreset,
              sfxCue,
              renderMode: '3d',
            })
          }
          className="flex-1 h-[28px] px-2 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] disabled:opacity-60 text-white text-[10.5px] font-medium flex items-center justify-center gap-1 whitespace-nowrap transition-colors relative"
        >
          <Pencil className="w-3 h-3 shrink-0" />
          <span>{isSaving ? 'Saving...' : 'Apply Changes'}</span>
          {isDirty && !isSaving && (
            <span className="w-1.5 h-1.5 rounded-full bg-amber-300 ml-0.5 shrink-0" title="Unsaved edits" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onSyncAudio(scene.id)}
          className="h-[28px] px-2 rounded-md bg-[#1D1F27] hover:bg-[#252833] border border-[#2E303C] text-[10.5px] text-[#E5E7EB] font-medium flex items-center justify-center gap-1 whitespace-nowrap transition-colors shrink-0"
        >
          <RefreshCw className="w-3 h-3 text-[#9CA3AF] shrink-0" />
          <span>Sync Audio</span>
        </button>
      </div>
    </aside>
  );
}
