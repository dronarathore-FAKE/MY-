import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterScenes,
  findSceneAtTime,
  formatTimeMMSS,
  formatTimecodeFrames,
  generateDeterministicWaveform,
  pxToTime,
  recalculateSceneTimestamps,
  timeToPx,
  type Scene,
} from './timeline';

const sampleScenes: Scene[] = [
  {
    id: 'scene-01',
    number: '01',
    title: 'Intro: Red Planet Overview',
    startSec: 0,
    endSec: 8,
    durationSec: 8,
    thumbnailUrl: '/a.jpg',
    model: 'RicksClips-V2-Ultra (Cinematic)',
    visualPrompt: 'Orbital sunrise over Mars',
    cameraMovement: 'Zoom in slow',
    voice: 'Arthur (Deep Narrative, 1.05x)',
    narrationText: 'Mars awaits.',
    subtitleText: 'Mars awaits.',
    status: 'Synced',
    revision: 1,
  },
  {
    id: 'scene-02',
    number: '02',
    title: 'Colony Flyover',
    startSec: 8,
    endSec: 18,
    durationSec: 10,
    thumbnailUrl: '/b.jpg',
    model: 'RicksClips-V2-Ultra (Cinematic)',
    visualPrompt: 'Domes from above',
    cameraMovement: 'Camera pan left',
    voice: 'Arthur (Deep Narrative, 1.05x)',
    narrationText: 'First domes rise.',
    subtitleText: 'First domes rise.',
    status: 'Synced',
    revision: 1,
  },
  {
    id: 'scene-04',
    number: '04',
    title: 'Rover Expedition',
    startSec: 18,
    endSec: 32,
    durationSec: 14,
    thumbnailUrl: '/c.jpg',
    model: 'RicksClips-V2-Ultra (Cinematic)',
    visualPrompt: 'Martian exploration rover approaching biosphere dome',
    cameraMovement: 'Dolly tracking',
    voice: 'Arthur (Deep Narrative, 1.05x)',
    narrationText: 'Under the iron skies of Mars.',
    subtitleText: 'Under the iron skies of Mars.',
    status: 'Active',
    revision: 2,
  },
];

test('formatTimecodeFrames formats seconds and frames accurately at 24fps', () => {
  assert.equal(formatTimecodeFrames(0, 24), '00:00:00');
  assert.equal(formatTimecodeFrames(34.5, 24), '00:34:12');
  assert.equal(formatTimecodeFrames(135, 24), '02:15:00');
});

test('formatTimeMMSS formats integer seconds cleanly', () => {
  assert.equal(formatTimeMMSS(0), '00:00');
  assert.equal(formatTimeMMSS(28), '00:28');
  assert.equal(formatTimeMMSS(72), '01:12');
});

test('recalculateSceneTimestamps builds contiguous intervals', () => {
  const updated = recalculateSceneTimestamps([
    { ...sampleScenes[0], durationSec: 10 },
    { ...sampleScenes[1], durationSec: 15 },
    { ...sampleScenes[2], durationSec: 12 },
  ]);
  assert.equal(updated[0].startSec, 0);
  assert.equal(updated[0].endSec, 10);
  assert.equal(updated[1].startSec, 10);
  assert.equal(updated[1].endSec, 25);
  assert.equal(updated[2].startSec, 25);
  assert.equal(updated[2].endSec, 37);
});

test('findSceneAtTime resolves exact scene interval and clamps bounds', () => {
  assert.equal(findSceneAtTime(sampleScenes, 0)?.id, 'scene-01');
  assert.equal(findSceneAtTime(sampleScenes, 12)?.id, 'scene-02');
  assert.equal(findSceneAtTime(sampleScenes, 24)?.id, 'scene-04');
  assert.equal(findSceneAtTime(sampleScenes, 999)?.id, 'scene-04');
});

test('timeToPx and pxToTime round-trip cleanly across zoom levels', () => {
  for (const zoom of [60, 100, 150, 200]) {
    const px = timeToPx(34.5, zoom);
    const back = pxToTime(px, zoom);
    assert.ok(Math.abs(back - 34.5) < 0.001);
  }
});

test('filterScenes matches title, prompt, and scene numbers', () => {
  assert.equal(filterScenes(sampleScenes, '').length, 3);
  assert.equal(filterScenes(sampleScenes, 'biosphere').length, 1);
  assert.equal(filterScenes(sampleScenes, 'scene 02')[0].id, 'scene-02');
  assert.equal(filterScenes(sampleScenes, 'nonexistent').length, 0);
});

test('generateDeterministicWaveform returns consistent bounded values', () => {
  const a = generateDeterministicWaveform('Arthur-04', 32);
  const b = generateDeterministicWaveform('Arthur-04', 32);
  assert.deepEqual(a, b);
  assert.equal(a.length, 32);
  assert.ok(a.every((v) => v >= 0.16 && v <= 1));
});
