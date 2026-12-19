import type {
  ExportArtifact,
  NotificationItem,
  ProjectDetail,
  ProjectSummary,
  Scene,
  StudioJob,
} from './timeline';

export const SCENE_IMAGES = {
  scene01: '/src/assets/images/mars_scene_01_orbit_1797605663953.jpg',
  scene02: '/src/assets/images/mars_scene_02_flyover_1797605663761.jpg',
  scene03: '/src/assets/images/mars_scene_03_geothermal_1797605665195.jpg',
  scene04: '/src/assets/images/mars_scene_04_rover_dome_1797605666730.jpg',
  scene05: '/src/assets/images/mars_scene_05_dome_interior_1797605666189.jpg',
  scene06: '/src/assets/images/mars_scene_06_dust_storm_1797605668919.jpg',
} as const;

export const INITIAL_MARS_SCENES: Scene[] = [
  {
    id: 'scene-01',
    number: '01',
    title: 'Intro: Red Planet Overview',
    startSec: 0,
    endSec: 8,
    durationSec: 8,
    thumbnailUrl: SCENE_IMAGES.scene01,
    model: 'RicksClips-V2-Ultra (Cinematic)',
    visualPrompt:
      'Orbital sunrise cresting over Valles Marineris, crisp atmospheric amber limb glow, 35mm anamorphic lens, photorealistic deep space cinematography.',
    cameraMovement: 'Zoom in slow',
    voice: 'Arthur (Deep Narrative, 1.05x)',
    narrationText:
      'For centuries, Mars stood silent across the void—waiting for humanity to cross the threshold.',
    subtitleText: 'For centuries, Mars stood silent across the void...',
    status: 'Synced',
    revision: 3,
    audioSyncedAt: '2026-12-18T06:42:00Z',
  },
  {
    id: 'scene-02',
    number: '02',
    title: 'Colony Flyover',
    startSec: 8,
    endSec: 18,
    durationSec: 10,
    thumbnailUrl: SCENE_IMAGES.scene02,
    model: 'RicksClips-V2-Ultra (Cinematic)',
    visualPrompt:
      'Aerial flyover across Arcadia Planitia showing clustered white geodesic habitat domes, pressurized corridors, and vast solar arrays at golden hour.',
    cameraMovement: 'Camera pan left',
    voice: 'Arthur (Deep Narrative, 1.05x)',
    narrationText:
      'Today, the first modular habitats anchor themselves into the iron-rich regolith of Arcadia Planitia.',
    subtitleText: 'Today, the first modular habitats anchor into Arcadia Planitia.',
    status: 'Synced',
    revision: 2,
    audioSyncedAt: '2026-12-18T06:44:00Z',
  },
  {
    id: 'scene-03',
    number: '03',
    title: 'Geothermal Pods',
    startSec: 18,
    endSec: 28,
    durationSec: 10,
    thumbnailUrl: SCENE_IMAGES.scene03,
    model: 'RicksClips-V2-Ultra (Cinematic)',
    visualPrompt:
      'Wide industrial shot of Martian geothermal power pods and glowing amber thermal vents in dark basalt terrain, drifting red dust at twilight.',
    cameraMovement: 'Camera pan left',
    voice: 'Arthur (Deep Narrative, 1.05x)',
    narrationText:
      'Deep thermal conduits draw clean baseload power from beneath the frozen crust.',
    subtitleText: 'Deep thermal conduits draw clean baseload power beneath the crust.',
    status: 'Synced',
    revision: 2,
    audioSyncedAt: '2026-12-18T06:46:00Z',
  },
  {
    id: 'scene-04',
    number: '04',
    title: 'Rover Expedition',
    startSec: 28,
    endSec: 42,
    durationSec: 14,
    thumbnailUrl: SCENE_IMAGES.scene04,
    model: 'RicksClips-V2-Ultra (Cinematic)',
    visualPrompt:
      'Cinematic tracking shot following a Martian exploration rover as it approaches the primary pressurized biosphere dome at twilight, swirling red dust, glowing interior lights, 35mm anamorphic lens, hyper-realistic, photorealistic lighting.',
    cameraMovement: 'Dolly tracking',
    voice: 'Arthur (Deep Narrative, 1.05x)',
    narrationText:
      "Under the iron skies of Mars, humanity's first permanent outpost rises—not as a temporary shelter, but as a thriving new civilization.",
    subtitleText: "Under the iron skies of Mars, humanity's first permanent outpost rises...",
    status: 'Active',
    revision: 4,
    audioSyncedAt: '2026-12-18T06:50:00Z',
  },
  {
    id: 'scene-05',
    number: '05',
    title: 'Dome Interior Life',
    startSec: 42,
    endSec: 55,
    durationSec: 13,
    thumbnailUrl: SCENE_IMAGES.scene05,
    model: 'RicksClips-V2-Ultra (Cinematic)',
    visualPrompt:
      'Interior architectural wide shot inside the pressurized glass biosphere dome, lush vertical botanical towers, elevated walkways, Martian mountains outside.',
    cameraMovement: 'Zoom in slow',
    voice: 'Arthur (Deep Narrative, 1.05x)',
    narrationText:
      'Inside the lattice domes, closed-loop agriculture turns barren dust into living oxygen and harvest.',
    subtitleText: 'Inside the lattice domes, closed-loop agriculture creates living oxygen.',
    status: 'Synced',
    revision: 1,
    audioSyncedAt: '2026-12-18T06:48:00Z',
  },
  {
    id: 'scene-06',
    number: '06',
    title: 'Dust Storm Horizon',
    startSec: 55,
    endSec: 72,
    durationSec: 17,
    thumbnailUrl: SCENE_IMAGES.scene06,
    model: 'RicksClips-V2-Ultra (Cinematic)',
    visualPrompt:
      'Towering Martian dust storm rolling across red canyon mesas at dusk, distant warm colony beacons glowing through amber haze, 35mm anamorphic.',
    cameraMovement: 'Camera pan left',
    voice: 'Arthur (Deep Narrative, 1.05x)',
    narrationText:
      'Even as regional dust fronts sweep across the canyons, the colony lights hold steady against the night.',
    subtitleText: 'As dust fronts sweep across the canyons, the colony lights hold steady.',
    status: 'Synced',
    revision: 2,
    audioSyncedAt: '2026-12-18T06:49:00Z',
  },
];

export const INITIAL_PROJECT_DETAIL: ProjectDetail = {
  id: 'mars-colony',
  title: 'The Future of Mars Colony',
  workspace: 'Personal Studio • V2',
  resolution: '4K',
  fps: 24,
  aspectRatio: '16:9',
  totalDurationSec: 135,
  sceneCount: 6,
  updatedAt: '2026-12-18T06:51:00Z',
  thumbnailUrl: SCENE_IMAGES.scene04,
  status: 'In Production',
  isDemo: true,
  language: 'english',
  backgroundMusic: {
    filename: 'Ambient Mars Cinematic.mp3',
    durationSec: 135,
    volume: 0.35,
  },
  researchNotes: [
    {
      id: 'res-1',
      topic: 'Arcadia Planitia Subsurface Ice',
      source: 'NASA MRO SHARAD Telemetry',
      summary: 'Shallow water-ice sheets located 1–3m below regolith provide primary propellant and life-support reserves.',
      confidence: 'Verified • Primary Reference',
    },
    {
      id: 'res-2',
      topic: 'Geodesic Glass-Composite Tensile Spec',
      source: 'Mars Structural Engineering Brief',
      summary: 'Triangulated silicon-carbide lattice supports 101.3 kPa interior pressure differential under low Martian gravity.',
      confidence: 'Verified • Architectural Spec',
    },
    {
      id: 'res-3',
      topic: 'Dust Storm Solar Attenuation',
      source: 'JPL Atmospheric Archive',
      summary: 'Regional dust storms reduce photovoltaic yield by 65%, making closed-loop geothermal pods essential.',
      confidence: 'Verified • Environmental Model',
    },
  ],
  scenes: INITIAL_MARS_SCENES,
};

export const INITIAL_PROJECTS_LIST: ProjectSummary[] = [
  {
    id: INITIAL_PROJECT_DETAIL.id,
    title: INITIAL_PROJECT_DETAIL.title,
    workspace: INITIAL_PROJECT_DETAIL.workspace,
    resolution: INITIAL_PROJECT_DETAIL.resolution,
    fps: INITIAL_PROJECT_DETAIL.fps,
    aspectRatio: INITIAL_PROJECT_DETAIL.aspectRatio,
    totalDurationSec: INITIAL_PROJECT_DETAIL.totalDurationSec,
    sceneCount: INITIAL_PROJECT_DETAIL.sceneCount,
    updatedAt: INITIAL_PROJECT_DETAIL.updatedAt,
    thumbnailUrl: INITIAL_PROJECT_DETAIL.thumbnailUrl,
    status: INITIAL_PROJECT_DETAIL.status,
    isDemo: true,
    language: 'english',
  },
];

export const INITIAL_JOBS: StudioJob[] = [];

export const INITIAL_EXPORTS: ExportArtifact[] = [
  {
    id: 'exp-demo-manifest',
    projectId: 'mars-colony',
    projectTitle: 'The Future of Mars Colony',
    versionNumber: 1,
    filename: 'Mars_Colony_Demo_Manifest.json',
    format: 'Project Manifest JSON',
    resolution: '4K • 24fps • 16:9',
    sizeMb: 0.04,
    durationSec: 72,
    createdAt: '2026-12-18T05:30:00Z',
    status: 'Ready',
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: 'Scene 04 Synthesis Active',
    message: 'AI Agent is finalizing volumetric red dust passes for Rover Expedition.',
    timestamp: 'Just now',
    read: false,
    kind: 'job',
  },
  {
    id: 'notif-2',
    title: 'Voice Track Synced',
    message: 'Arthur (Deep Narrative, 1.05x) aligned to Scenes 01–04.',
    timestamp: '8m ago',
    read: false,
    kind: 'success',
  },
  {
    id: 'notif-3',
    title: 'Rough Cut Export Ready',
    message: 'Mars_Colony_RoughCut_v3.mp4 is available in Exports.',
    timestamp: '9h ago',
    read: true,
    kind: 'info',
  },
];
