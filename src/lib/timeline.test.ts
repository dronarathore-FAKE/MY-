import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHARACTER_LIBRARY,
  FORMAT_RULES,
  estimateReadingDurationSec,
  findSceneAtTime,
  generateAssFromScenes,
  generateSrtFromScenes,
  recalculateSceneTimestamps,
  validateFormatDuration,
  type Scene,
} from './timeline';

const makeScene = (id: string, num: string, dur: number): Scene => ({
  id,
  number: num,
  title: `Shot ${num}`,
  startSec: 0,
  endSec: dur,
  durationSec: dur,
  thumbnailUrl: '/thumb.jpg',
  model: 'RicksClips-V2-Ultra (Cinematic)',
  visualPrompt: 'Prompt',
  cameraMovement: 'Dolly tracking',
  voice: 'Kore (Hinglish Storyteller, 1.0x)',
  narrationText: `Narration line ${num}`,
  subtitleText: `Subtitle ${num}`,
  status: 'Active',
  revision: 1,
});

test('recalculateSceneTimestamps chains contiguous timestamps cleanly', () => {
  const scenes = recalculateSceneTimestamps([
    makeScene('s1', '01', 5),
    makeScene('s2', '02', 7),
    makeScene('s3', '03', 4),
  ]);
  assert.equal(scenes[0].startSec, 0);
  assert.equal(scenes[0].endSec, 5);
  assert.equal(scenes[1].startSec, 5);
  assert.equal(scenes[1].endSec, 12);
  assert.equal(scenes[2].startSec, 12);
  assert.equal(scenes[2].endSec, 16);
  assert.equal(findSceneAtTime(scenes, 6.2)?.id, 's2');
});

test('SRT and ASS subtitle exporters preserve timing and captions', () => {
  const scenes = recalculateSceneTimestamps([
    { ...makeScene('s1', '01', 4), subtitleText: 'Zinda hoon main!', romanSubtitleText: 'Zinda hoon main!' },
    { ...makeScene('s2', '02', 6), subtitleText: 'Azamgarh file case', romanSubtitleText: 'Azamgarh file case' },
  ]);
  const srt = generateSrtFromScenes(scenes, true);
  assert.match(srt, /00:00:00,000 --> 00:00:04,000/);
  assert.match(srt, /Zinda hoon main!/);

  const ass = generateAssFromScenes(scenes, 1080, 1920, true);
  assert.match(ass, /PlayResX: 1080/);
  assert.match(ass, /Dialogue: 0,0:00:04\.00,0:00:10\.00/);
});

test('estimateReadingDurationSec computes accurate word count & duration', () => {
  const sample = Array.from({ length: 75 }, (_, i) => `word${i}`).join(' ');
  const out = estimateReadingDurationSec(sample, 150);
  assert.equal(out.wordCount, 75);
  assert.equal(out.estimatedDurationSec, 30);
});

test('CHARACTER_LIBRARY exposes 20 distinct 3D stick-figure definitions', () => {
  assert.equal(CHARACTER_LIBRARY.length, 20);
  const uniqueIds = new Set(CHARACTER_LIBRARY.map((c) => c.id));
  assert.equal(uniqueIds.size, 20);
});

test('FORMAT_RULES enforce Short min 60s and Long Video min 5 min (300s)', () => {
  assert.equal(FORMAT_RULES.short.minDurationSec, 60);
  assert.equal(FORMAT_RULES.long.minDurationSec, 300);

  const shortUnder = validateFormatDuration('short', 45);
  assert.equal(shortUnder.meetsMinimum, false);
  assert.equal(shortUnder.deficitSec, 15);
  assert.equal(validateFormatDuration('short', 60).meetsMinimum, true);

  const longUnder = validateFormatDuration('long', 180);
  assert.equal(longUnder.meetsMinimum, false);
  assert.equal(longUnder.deficitSec, 120);
  assert.equal(validateFormatDuration('long', 300).meetsMinimum, true);
});
