import { GoogleGenAI } from '@google/genai';
import { execFile } from 'child_process';
import fs from 'fs';
import { promisify } from 'util';
import {
  CHARACTER_LIBRARY,
  ENVIRONMENT_OPTIONS,
  estimateReadingDurationSec,
  type CameraFraming,
  type CameraMovement,
  type CharacterAction,
  type CharacterExpression,
  type EnvironmentId,
  type LightingPreset,
  type ResearchIdea,
  type Scene,
  type ScriptLanguage,
  type SfxCue,
  type VoiceOption,
} from '../src/lib/timeline';

const execFileAsync = promisify(execFile);

const apiKey = process.env.GEMINI_API_KEY;

export const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const audioAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function ensureApiKey(): void {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
}

async function withTransientRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.toLowerCase().includes('high demand') ||
        msg.toLowerCase().includes('temporarily');
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw lastErr;
}

export function mapVoiceToGeminiVoice(voice: VoiceOption | string): {
  geminiVoice: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
  style: string;
} {
  const v = voice.toLowerCase();
  if (v.includes('puck')) return { geminiVoice: 'Puck', style: 'Energetic, curious storyteller' };
  if (v.includes('charon') || v.includes('arthur'))
    return { geminiVoice: 'Charon', style: 'Deep, authoritative narrative documentary voice' };
  if (v.includes('fenrir') || v.includes('marcus'))
    return { geminiVoice: 'Fenrir', style: 'Dramatic, broadcast clarity narrator' };
  if (v.includes('zephyr') || v.includes('elena'))
    return { geminiVoice: 'Zephyr', style: 'Warm, articulate documentary narrator' };
  return { geminiVoice: 'Kore', style: 'Clear, engaging Hinglish and English storyteller' };
}

function extractJsonObject<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const startObj = candidate.indexOf('{');
    const endObj = candidate.lastIndexOf('}');
    if (startObj !== -1 && endObj > startObj) {
      return JSON.parse(candidate.slice(startObj, endObj + 1)) as T;
    }
    throw new Error('Model returned non-JSON output.');
  }
}

export async function researchTopicIdeas(
  topicQuery: string,
  notes?: string
): Promise<{
  ideas: ResearchIdea[];
  sources: Array<{ title?: string; url: string }>;
}> {
  ensureApiKey();

  const prompt = `You are a senior curiosity-driven YouTube Shorts & documentary research director.
Topic / Theme: "${topicQuery}"
Additional creative notes: "${notes?.trim() || 'None'}"

Use Google Search to ground real-world facts, surprising mechanisms, historical incidents, and compelling questions around this topic.

Generate EXACTLY 40 video ideas split across 4 categories (10 in each category):
- "Real Story" (10 ideas)
- "What If" (10 ideas)
- "Why" (10 ideas)
- "How" (10 ideas)

Rank the strongest 5 overall ideas with isTop5: true and top5Rank: 1..5 (all others isTop5: false). Keep coreConcept (1 crisp sentence) and whyItWorks (8-14 words) concise.

Return strictly valid JSON matching this shape (no extra prose outside JSON):
{
  "ideas": [
    {
      "category": "Real Story" | "What If" | "Why" | "How",
      "title": "Video Topic title",
      "coreConcept": "1-sentence curiosity-driven premise",
      "openingHook": "Punchy first 3-second hook line",
      "viralScore": 88,
      "whyItWorks": "1 concise reason why retention stays high",
      "isTop5": false,
      "top5Rank": null
    }
  ]
}`;

  let searchInteraction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
  let searchGrounded = true;

  try {
    searchInteraction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        tools: [{ type: 'google_search' }],
        store: false,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('search_timeout_429')), 8000)
      ),
    ]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes('search_timeout') ||
      msg.includes('429') ||
      msg.includes('503') ||
      msg.toLowerCase().includes('quota') ||
      msg.includes('400')
    ) {
      searchGrounded = false;
      searchInteraction = await withTransientRetry(() =>
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: prompt,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
          },
          store: false,
        })
      );
    } else {
      throw err;
    }
  }

  const sources: Array<{ title?: string; url: string }> = [];
  const seenUrls = new Set<string>();
  for (const step of searchInteraction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && !seenUrls.has(ann.url)) {
              seenUrls.add(ann.url);
              sources.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }

  if (!searchGrounded && sources.length === 0) {
    sources.push({
      title: 'Gemini Knowledge Synthesis (Google Search tool quota unavailable on active key)',
      url: 'https://ai.google.dev',
    });
  }

  let parsed: { ideas: Array<Omit<ResearchIdea, 'id'>> };
  try {
    parsed = extractJsonObject<{ ideas: Array<Omit<ResearchIdea, 'id'>> }>(
      searchInteraction.output_text ?? ''
    );
  } catch {
    const structured = await withTransientRetry(() =>
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: `Convert the following 40 video research ideas into strict JSON matching {"ideas":[...]}. Preserve all 40 items (10 Real Story, 10 What If, 10 Why, 10 How) and Top 5 ranks:\n\n${searchInteraction.output_text ?? ''}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
        store: false,
      })
    );
    parsed = extractJsonObject<{ ideas: Array<Omit<ResearchIdea, 'id'>> }>(
      structured.output_text ?? ''
    );
  }

  const ideasList = Array.isArray(parsed.ideas) ? parsed.ideas : [];
  if (ideasList.length === 0) {
    throw new Error('Research model returned 0 ideas.');
  }

  const normalized: ResearchIdea[] = ideasList.map((item, idx) => ({
    id: `idea-${Date.now()}-${idx + 1}`,
    category:
      item.category === 'Real Story' ||
      item.category === 'What If' ||
      item.category === 'Why' ||
      item.category === 'How'
        ? item.category
        : (['Real Story', 'What If', 'Why', 'How'][idx % 4] as ResearchIdea['category']),
    title: String(item.title || `Topic ${idx + 1}`),
    coreConcept: String(item.coreConcept || ''),
    openingHook: String(item.openingHook || ''),
    viralScore: Math.min(100, Math.max(40, Math.round(Number(item.viralScore) || 80))),
    whyItWorks: String(item.whyItWorks || ''),
    isTop5: Boolean(item.isTop5),
    top5Rank: typeof item.top5Rank === 'number' ? item.top5Rank : undefined,
    selected: false,
  }));

  const top5Count = normalized.filter((i) => i.isTop5).length;
  if (top5Count === 0) {
    const sorted = [...normalized].sort((a, b) => b.viralScore - a.viralScore).slice(0, 5);
    sorted.forEach((item, r) => {
      item.isTop5 = true;
      item.top5Rank = r + 1;
    });
  }

  return { ideas: normalized, sources };
}

export async function generateProductionScript(params: {
  topicTitle: string;
  coreConcept: string;
  openingHook: string;
  language: ScriptLanguage;
  targetDurationSec: number;
  notes?: string;
}): Promise<{
  hookLine: string;
  finalScript: string;
  wordCount: number;
  estimatedDurationSec: number;
}> {
  ensureApiKey();
  const clampedTarget = Math.min(900, Math.max(60, Math.round(params.targetDurationSec)));
  const approxWords = Math.round((clampedTarget / 60) * 145);

  const langRule =
    params.language === 'hinglish'
      ? `Write in natural HINGLISH: Hindi sentences written in crisp Devanagari script (हिंदी), naturally mixing everyday English terms in English/Roman script (e.g. "system", "secret", "experiment", "camera", "government")—just like top Indian curiosity YouTube Shorts creators.`
      : `Write in crisp, conversational, high-retention English suitable for narration.`;

  const isLong = clampedTarget >= 300;
  const formatLabel = isLong
    ? `${Math.round(clampedTarget / 60)}-minute (${clampedTarget}s) long-form YouTube documentary`
    : `${clampedTarget}-second YouTube Short`;

  const prompt = `Write a spoken-only narration script for a ${formatLabel} (~${approxWords} words).
Topic: ${params.topicTitle}
Concept: ${params.coreConcept}
Suggested Hook: ${params.openingHook}
Notes: ${params.notes?.trim() || 'None'}

${langRule}

Rules:
- Start immediately with an irresistible curiosity hook in the first sentence.
- Write pure spoken narration paragraphs/sentences with natural beats (NO stage directions like [Cut to], NO camera tags, NO speaker prefixes).
- Keep pacing tight so total spoken time fits ~${clampedTarget} seconds (~${approxWords} words).

Return strict JSON:
{
  "hookLine": "First hook sentence",
  "finalScript": "Complete spoken narration script"
}`;

  const interaction = await withTransientRetry(() =>
    ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
      },
      store: false,
    })
  );

  const data = extractJsonObject<{ hookLine: string; finalScript: string }>(
    interaction.output_text ?? ''
  );

  const finalScript = (data.finalScript || '').trim();
  if (!finalScript) {
    throw new Error('Generated script was empty.');
  }
  const metrics = estimateReadingDurationSec(finalScript, params.language === 'hinglish' ? 140 : 148);

  return {
    hookLine: (data.hookLine || finalScript.split(/[.।!?]/)[0] || '').trim(),
    finalScript,
    wordCount: metrics.wordCount,
    estimatedDurationSec: metrics.estimatedDurationSec,
  };
}

export async function generateSpeechWav(params: {
  text: string;
  voice: VoiceOption | string;
  language: ScriptLanguage | string;
  speed?: number;
  outWavPath: string;
}): Promise<{ durationSec: number; sampleRate: number; channels: number }> {
  ensureApiKey();
  const { geminiVoice, style } = mapVoiceToGeminiVoice(params.voice);
  const langCode = params.language === 'hinglish' ? 'hi-IN' : 'en-US';

  const interaction = await withTransientRetry(() =>
    audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: params.text,
          annotations: [
            {
              type: 'speech_metadata',
              style,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: langCode,
            voice: geminiVoice,
          },
        ],
      },
      store: false,
    })
  );

  const audioData = interaction.output_audio?.data;
  if (!audioData) {
    throw new Error('Gemini TTS did not return audio data.');
  }

  const rawWav = Buffer.from(audioData, 'base64');
  const speed = Math.max(0.7, Math.min(1.5, params.speed ?? 1.0));

  if (Math.abs(speed - 1.0) > 0.02) {
    const tmpPath = `${params.outWavPath}.raw.wav`;
    fs.writeFileSync(tmpPath, rawWav);
    try {
      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        tmpPath,
        '-filter:a',
        `atempo=${speed.toFixed(2)}`,
        '-ar',
        '24000',
        '-ac',
        '1',
        params.outWavPath,
      ]);
    } finally {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    }
  } else {
    fs.writeFileSync(params.outWavPath, rawWav);
  }

  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'error',
    '-select_streams',
    'a:0',
    '-show_entries',
    'stream=sample_rate,channels,duration:format=duration',
    '-of',
    'json',
    params.outWavPath,
  ]);
  const info = JSON.parse(stdout) as {
    streams?: Array<{ sample_rate?: string; channels?: number; duration?: string }>;
    format?: { duration?: string };
  };
  const st = info.streams?.[0];
  return {
    durationSec: Number(Number(st?.duration ?? info.format?.duration ?? 4).toFixed(2)),
    sampleRate: Number(st?.sample_rate ?? 24000),
    channels: Number(st?.channels ?? 1),
  };
}

export async function transcribeUploadedAudio(params: {
  filePath: string;
  mimeType: string;
  durationSec: number;
  languageHint?: ScriptLanguage;
  audioDescriptionPrompt?: string;
}): Promise<{
  transcriptText: string;
  romanTranscriptText: string;
  segments: Array<{ startSec: number; endSec: number; text: string; romanText: string }>;
}> {
  ensureApiKey();

  const transcribeChunk = async (chunkPath: string, mime: string): Promise<string> => {
    const audioBytes = fs.readFileSync(chunkPath);
    const base64Audio = audioBytes.toString('base64');
    const contextHint = params.audioDescriptionPrompt?.trim()
      ? ` Context about this audio: "${params.audioDescriptionPrompt.trim()}".`
      : '';
    const transcription = await withTransientRetry(() =>
      audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: base64Audio,
            mime_type: mime,
          },
          {
            type: 'text',
            text: `Transcribe this audio verbatim with accurate punctuation. Preserve Hindi/Devanagari and English words naturally.${contextHint}`,
          },
        ],
        store: false,
      })
    );
    return (transcription.output_text ?? '').trim();
  };

  let transcriptText = '';
  const shouldChunk = params.durationSec > 180;
  if (shouldChunk) {
    const chunkLenSec = 120;
    const parts: string[] = [];
    const numChunks = Math.ceil(params.durationSec / chunkLenSec);
    for (let i = 0; i < numChunks; i += 1) {
      const start = i * chunkLenSec;
      const chunkPath = `${params.filePath}.chunk_${i}.mp3`;
      try {
        await execFileAsync('ffmpeg', [
          '-y',
          '-ss',
          String(start),
          '-t',
          String(chunkLenSec),
          '-i',
          params.filePath,
          '-ar',
          '16000',
          '-ac',
          '1',
          '-b:a',
          '64k',
          chunkPath,
        ]);
        const partText = await transcribeChunk(chunkPath, 'audio/mp3');
        if (partText) parts.push(partText);
      } finally {
        if (fs.existsSync(chunkPath)) fs.unlinkSync(chunkPath);
      }
    }
    transcriptText = parts.join(' ').trim();
  } else {
    transcriptText = await transcribeChunk(params.filePath, params.mimeType);
  }

  if (!transcriptText) {
    throw new Error('Transcription returned empty text.');
  }

  // Deterministic proportional sentence segmentation guarantees full audio coverage even for 5-15 min videos
  const targetSegDur = params.durationSec >= 300 ? 12 : params.durationSec >= 60 ? 6 : 4;
  const maxSegments = Math.min(48, Math.max(1, Math.round(params.durationSec / targetSegDur)));

  const splitPrompt = `Split the following exact spoken narration transcript across its total audio duration of ${params.durationSec.toFixed(2)} seconds into ${maxSegments} balanced visual shot segments covering 0 to ${params.durationSec.toFixed(2)} seconds seamlessly without gaps.
For each segment, also produce a crisp Roman-script Hinglish/English caption ("romanText") readable even without Devanagari fonts.
${params.audioDescriptionPrompt?.trim() ? `Audio description context: "${params.audioDescriptionPrompt.trim()}"` : ''}

Transcript:
"${transcriptText}"

Return strictly valid JSON:
{
  "romanFull": "Full Romanized transcript",
  "segments": [
    {
      "startSec": 0,
      "endSec": 6,
      "text": "Exact transcript phrase",
      "romanText": "Romanized phrase"
    }
  ]
}`;

  const aligned = await withTransientRetry(() =>
    ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: splitPrompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
      },
      store: false,
    })
  );

  let parsed: {
    romanFull?: string;
    segments?: Array<{ startSec: number; endSec: number; text: string; romanText?: string }>;
  } = {};
  try {
    parsed = extractJsonObject<{
      romanFull?: string;
      segments?: Array<{ startSec: number; endSec: number; text: string; romanText?: string }>;
    }>(aligned.output_text ?? '');
  } catch {
    // Fallback below
  }

  let rawSegments = parsed.segments && parsed.segments.length > 0 ? parsed.segments : [];
  if (rawSegments.length === 0) {
    const sentences = transcriptText.split(/(?<=[.।!?])\s+/).filter(Boolean);
    const groupSize = Math.max(1, Math.ceil(sentences.length / maxSegments));
    const grouped: string[] = [];
    for (let i = 0; i < sentences.length; i += groupSize) {
      grouped.push(sentences.slice(i, i + groupSize).join(' '));
    }
    const safeGroups = grouped.length > 0 ? grouped : [transcriptText];
    const each = params.durationSec / safeGroups.length;
    rawSegments = safeGroups.map((txt, idx) => ({
      startSec: Number((idx * each).toFixed(2)),
      endSec: Number(((idx + 1) * each).toFixed(2)),
      text: txt,
      romanText: txt,
    }));
  }

  // Normalize exact contiguous span to match uploaded master audio length
  const totalWords = Math.max(
    1,
    rawSegments.reduce((acc, s) => acc + Math.max(1, s.text.split(/\s+/).length), 0)
  );
  let cursor = 0;
  const normalizedSegments = rawSegments.map((s, idx) => {
    const weight = Math.max(1, s.text.split(/\s+/).length) / totalWords;
    const isLast = idx === rawSegments.length - 1;
    const segDur = isLast ? Math.max(2, params.durationSec - cursor) : Math.max(2, Number((weight * params.durationSec).toFixed(2)));
    const startSec = Number(cursor.toFixed(2));
    const endSec = isLast ? Number(params.durationSec.toFixed(2)) : Number(Math.min(params.durationSec, cursor + segDur).toFixed(2));
    cursor = endSec;
    return {
      startSec,
      endSec,
      text: s.text,
      romanText: s.romanText || s.text,
    };
  });

  return {
    transcriptText,
    romanTranscriptText: parsed.romanFull || transcriptText,
    segments: normalizedSegments,
  };
}

export async function planScenesFromScriptOrAudio(params: {
  projectTitle: string;
  scriptText: string;
  language: ScriptLanguage;
  totalDurationSec?: number;
  voice: VoiceOption;
  lightingPreset: LightingPreset;
  audioDescriptionPrompt?: string;
  segmentsOverride?: Array<{ startSec: number; endSec: number; text: string; romanText: string }>;
}): Promise<Scene[]> {
  ensureApiKey();

  const characterIds = CHARACTER_LIBRARY.map((c) => `${c.id} (${c.name} - ${c.role})`).join(', ');
  const envIds = ENVIRONMENT_OPTIONS.map((e) => `${e.id} (${e.label})`).join(', ');
  const validCharIds = new Set(CHARACTER_LIBRARY.map((c) => c.id));
  const validEnvIds = new Set(ENVIRONMENT_OPTIONS.map((e) => e.id));

  const styleDirective = params.audioDescriptionPrompt?.trim()
    ? `USER VISUAL & AUDIO DESCRIPTION PROMPT (follow this closely for character choices, environments, lighting mood, and shot descriptions): "${params.audioDescriptionPrompt.trim()}"`
    : 'Stage expressive 3D stick-figure characters matching the story mood and setting.';

  const planBatch = async (
    batchSegments?: Array<{ startSec: number; endSec: number; text: string; romanText: string }>,
    batchLabel?: string
  ) => {
    const segmentHint = batchSegments
      ? `Use these EXACT ${batchSegments.length} narration segments & timings derived from the master audio${batchLabel ? ` (${batchLabel})` : ''}:\n${JSON.stringify(batchSegments)}`
      : `Split the script by meaning and visual story beats into ${Math.min(18, Math.max(4, Math.round((params.totalDurationSec ?? 60) / 6)))} scenes totaling approximately ${params.totalDurationSec ?? 60} seconds.`;

    const prompt = `You are the Ricks Clips 3D Scene Director. Convert this narration into an animated 3D stick-figure scene plan.

Project: "${params.projectTitle}"
Language: ${params.language}
${styleDirective}
${segmentHint}

Script / Context:
"${params.scriptText.slice(0, 6000)}"

Available 3D Characters (pick IDs ONLY from this list): ${characterIds}
Available 3D Environments (pick IDs ONLY from this list): ${envIds}
Available Actions: "talk", "walk", "carry", "grip", "gaze", "idle"
Available Expressions: "neutral", "curious", "excited", "serious", "surprised"
Available Camera Framing: "Wide", "Medium", "Close-Up"
Available Camera Movements: "Camera pan left", "Zoom in slow", "Dolly tracking"
Available SFX Cues: "none", "whoosh", "pop", "chime", "footsteps", "ambient-hum"

Return strict JSON:
{
  "scenes": [
    {
      "title": "Short 2-4 word scene title",
      "durationSec": 6,
      "characterId": "arjun-narrator",
      "secondaryCharacterId": "",
      "environmentId": "indian-street",
      "action": "talk",
      "expression": "curious",
      "cameraFraming": "Medium",
      "cameraMovement": "Dolly tracking",
      "sfxCue": "whoosh",
      "visualPrompt": "Detailed 3D staging & lighting description matching user prompt",
      "narrationText": "Exact spoken lines for this scene",
      "subtitleText": "Short crisp on-screen subtitle",
      "romanSubtitleText": "Romanized Hinglish/English subtitle"
    }
  ]
}`;

    const interaction = await withTransientRetry(() =>
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
        store: false,
      })
    );

    const parsed = extractJsonObject<{
      scenes: Array<{
        title: string;
        durationSec: number;
        characterId: string;
        secondaryCharacterId?: string;
        environmentId: EnvironmentId;
        action: CharacterAction;
        expression: CharacterExpression;
        cameraFraming: CameraFraming;
        cameraMovement: CameraMovement;
        sfxCue: SfxCue;
        visualPrompt: string;
        narrationText: string;
        subtitleText: string;
        romanSubtitleText?: string;
      }>;
    }>(interaction.output_text ?? '');

    return Array.isArray(parsed.scenes) ? parsed.scenes : [];
  };

  type PlannedRawScene = Awaited<ReturnType<typeof planBatch>>[number];
  const rawScenes: PlannedRawScene[] = [];
  if (params.segmentsOverride && params.segmentsOverride.length > 12) {
    const chunkSize = 12;
    for (let i = 0; i < params.segmentsOverride.length; i += chunkSize) {
      const slice = params.segmentsOverride.slice(i, i + chunkSize);
      const batchOut = await planBatch(slice, `segments ${i + 1}-${i + slice.length}`);
      rawScenes.push(...batchOut);
    }
  } else {
    const singleOut = await planBatch(params.segmentsOverride);
    rawScenes.push(...singleOut);
  }

  if (rawScenes.length === 0) {
    throw new Error('Scene planner returned no scenes.');
  }

  let cursor = 0;
  return rawScenes.map((s, idx) => {
    const segOverride = params.segmentsOverride?.[idx];
    const dur = segOverride
      ? Math.max(2, Math.round(segOverride.endSec - segOverride.startSec))
      : Math.max(3, Math.min(25, Math.round(Number(s.durationSec) || 6)));
    const startSec = segOverride ? Math.round(segOverride.startSec) : cursor;
    const endSec = startSec + dur;
    cursor = endSec;

    return {
      id: `scene-${Date.now()}-${idx + 1}`,
      number: String(idx + 1).padStart(2, '0'),
      title: s.title || `Scene ${idx + 1}`,
      startSec,
      endSec,
      durationSec: dur,
      thumbnailUrl: '/src/assets/images/mars_scene_04_rover_dome_1797605666730.jpg',
      model: 'RicksClips-V2-Ultra (Cinematic)',
      visualPrompt: s.visualPrompt || params.audioDescriptionPrompt || s.title,
      cameraMovement:
        s.cameraMovement === 'Camera pan left' ||
        s.cameraMovement === 'Zoom in slow' ||
        s.cameraMovement === 'Dolly tracking'
          ? s.cameraMovement
          : 'Dolly tracking',
      cameraFraming:
        s.cameraFraming === 'Wide' || s.cameraFraming === 'Medium' || s.cameraFraming === 'Close-Up'
          ? s.cameraFraming
          : 'Medium',
      lightingPreset: params.lightingPreset,
      renderMode: '3d',
      characterId: validCharIds.has(s.characterId) ? s.characterId : CHARACTER_LIBRARY[idx % CHARACTER_LIBRARY.length].id,
      secondaryCharacterId:
        s.secondaryCharacterId && validCharIds.has(s.secondaryCharacterId)
          ? s.secondaryCharacterId
          : undefined,
      environmentId: validEnvIds.has(s.environmentId) ? s.environmentId : 'indian-street',
      action:
        s.action === 'talk' ||
        s.action === 'walk' ||
        s.action === 'carry' ||
        s.action === 'grip' ||
        s.action === 'gaze' ||
        s.action === 'idle'
          ? s.action
          : 'talk',
      expression:
        s.expression === 'neutral' ||
        s.expression === 'curious' ||
        s.expression === 'excited' ||
        s.expression === 'serious' ||
        s.expression === 'surprised'
          ? s.expression
          : 'curious',
      sfxCue:
        s.sfxCue === 'none' ||
        s.sfxCue === 'whoosh' ||
        s.sfxCue === 'pop' ||
        s.sfxCue === 'chime' ||
        s.sfxCue === 'footsteps' ||
        s.sfxCue === 'ambient-hum'
          ? s.sfxCue
          : 'whoosh',
      voice: params.voice,
      narrationText: segOverride ? segOverride.text : s.narrationText,
      subtitleText: segOverride ? segOverride.text : s.subtitleText || s.narrationText,
      romanSubtitleText: segOverride ? segOverride.romanText : s.romanSubtitleText || s.subtitleText,
      status: 'Queued',
      revision: 1,
    };
  });
}

export async function generateSpeechElevenLabsWav(params: {
  text: string;
  voiceId?: string;
  outWavPath: string;
}): Promise<{ durationSec: number; sampleRate: number; channels: number }> {
  const elKey = process.env.ELEVENLABS_API_KEY;
  if (!elKey) {
    throw new Error('ELEVENLABS_API_KEY is not configured in server Secrets.');
  }
  const voiceId = params.voiceId || 'EXAVITQu4vr4xnSDxMaL';
  const resp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: 'POST',
    headers: {
      'xi-api-key': elKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text: params.text,
      model_id: 'eleven_multilingual_v2',
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`ElevenLabs TTS failed (${resp.status}): ${errText.slice(0, 200)}`);
  }
  const mp3Path = `${params.outWavPath}.tmp.mp3`;
  const buf = Buffer.from(await resp.arrayBuffer());
  fs.writeFileSync(mp3Path, buf);
  try {
    await execFileAsync('ffmpeg', ['-y', '-i', mp3Path, '-ar', '24000', '-ac', '1', params.outWavPath]);
  } finally {
    if (fs.existsSync(mp3Path)) fs.unlinkSync(mp3Path);
  }
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'error',
    '-select_streams',
    'a:0',
    '-show_entries',
    'stream=sample_rate,channels,duration:format=duration',
    '-of',
    'json',
    params.outWavPath,
  ]);
  const info = JSON.parse(stdout) as {
    streams?: Array<{ sample_rate?: string; channels?: number; duration?: string }>;
    format?: { duration?: string };
  };
  const st = info.streams?.[0];
  return {
    durationSec: Number(Number(st?.duration ?? info.format?.duration ?? 4).toFixed(2)),
    sampleRate: Number(st?.sample_rate ?? 24000),
    channels: Number(st?.channels ?? 1),
  };
}
