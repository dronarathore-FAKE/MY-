import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  CameraFraming,
  CameraMovement,
  CharacterAction,
  CharacterExpression,
  EnvironmentId,
  LightingPreset,
  Scene,
} from '../lib/timeline';
import { createCharacterRig, poseCharacter, type CharacterRig } from './characters';
import { buildEnvironment, type BuiltEnvironment } from './environments';

function disposeObjectTree(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
      child.geometry?.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        m?.dispose();
      }
    }
  });
}

export class RicksStageRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget;

  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private rimLight: THREE.PointLight;

  private builtEnv: BuiltEnvironment | null = null;
  private activeEnvId: EnvironmentId | null = null;
  private primaryRig: CharacterRig | null = null;
  private activePrimaryId: string | null = null;
  private secondaryRig: CharacterRig | null = null;
  private activeSecondaryId: string | null = null;
  private activeLighting: LightingPreset = 'Lite';
  private isSoftwareGl = false;
  private lastW = 0;
  private lastH = 0;
  private lastDpr = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    const gl = this.renderer.getContext();
    const rendererInfo = String(gl.getParameter(gl.RENDERER) ?? '');
    this.isSoftwareGl = /SwiftShader|llvmpipe|Software Rasterizer/i.test(rendererInfo);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.52;

    this.hemiLight = new THREE.HemisphereLight(0xdde8ff, 0x262030, 0.85);
    this.keyLight = new THREE.DirectionalLight(0xffe4c4, 2.2);
    this.keyLight.position.set(4.5, 6.5, 5.2);

    this.fillLight = new THREE.DirectionalLight(0x9560f5, 0.65);
    this.fillLight.position.set(-5.0, 3.2, 3.0);

    this.rimLight = new THREE.PointLight(0xf59e0b, 1.4, 14);
    this.rimLight.position.set(0, 3.2, -3.4);

    this.scene.add(this.hemiLight, this.keyLight, this.fillLight, this.rimLight);
    this.applyLightingPreset('Lite');
  }

  public setSize(width: number, height: number, forceExactPixelRatio = false): void {
    const safeW = Math.max(160, Math.round(width));
    const safeH = Math.max(90, Math.round(height));
    const dpr = forceExactPixelRatio
      ? 1
      : this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, 2);
    if (this.lastW === safeW && this.lastH === safeH && this.lastDpr === dpr) {
      return;
    }
    this.lastW = safeW;
    this.lastH = safeH;
    this.lastDpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(safeW, safeH, false);
    this.camera.aspect = safeW / safeH;
    this.camera.updateProjectionMatrix();
  }

  private applyLightingPreset(preset: LightingPreset): void {
    this.activeLighting = preset;
    if (preset === 'Full' && !this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 1;
      this.keyLight.shadow.camera.far = 22;
      this.scene.environmentIntensity = 0.72;
      this.rimLight.intensity = 1.9;
    } else {
      this.renderer.shadowMap.enabled = preset === 'Full';
      this.keyLight.castShadow = preset === 'Full';
      if (this.keyLight.castShadow) {
        this.keyLight.shadow.mapSize.set(512, 512);
      }
      this.scene.environmentIntensity = 0.5;
      this.rimLight.intensity = 1.3;
    }
  }

  private ensureSceneEntities(sceneSpec: {
    environmentId: EnvironmentId;
    characterId: string;
    secondaryCharacterId?: string;
    lightingPreset: LightingPreset;
  }): void {
    if (sceneSpec.lightingPreset !== this.activeLighting) {
      this.applyLightingPreset(sceneSpec.lightingPreset);
    }

    if (this.activeEnvId !== sceneSpec.environmentId || !this.builtEnv) {
      if (this.builtEnv) {
        this.scene.remove(this.builtEnv.group);
        disposeObjectTree(this.builtEnv.group);
      }
      this.builtEnv = buildEnvironment(sceneSpec.environmentId);
      this.activeEnvId = sceneSpec.environmentId;
      this.scene.add(this.builtEnv.group);

      this.scene.background = new THREE.Color(this.builtEnv.bgColor);
      this.scene.fog = new THREE.FogExp2(
        this.builtEnv.fogColor,
        this.activeLighting === 'Full' ? this.builtEnv.fogDensity : this.builtEnv.fogDensity * 0.5
      );
      this.keyLight.color.setHex(this.builtEnv.keyLightColor);
      this.keyLight.intensity = this.builtEnv.keyLightIntensity;
      this.fillLight.color.setHex(this.builtEnv.fillLightColor);
      this.rimLight.color.setHex(this.builtEnv.rimLightColor);
    }

    if (this.activePrimaryId !== sceneSpec.characterId || !this.primaryRig) {
      if (this.primaryRig) {
        this.scene.remove(this.primaryRig.root);
        disposeObjectTree(this.primaryRig.root);
      }
      this.primaryRig = createCharacterRig(sceneSpec.characterId);
      this.activePrimaryId = sceneSpec.characterId;
      this.scene.add(this.primaryRig.root);
    }

    const wantedSecondary = sceneSpec.secondaryCharacterId?.trim() || null;
    if (this.activeSecondaryId !== wantedSecondary) {
      if (this.secondaryRig) {
        this.scene.remove(this.secondaryRig.root);
        disposeObjectTree(this.secondaryRig.root);
        this.secondaryRig = null;
      }
      this.activeSecondaryId = wantedSecondary;
      if (wantedSecondary) {
        this.secondaryRig = createCharacterRig(wantedSecondary);
        this.scene.add(this.secondaryRig.root);
      }
    }
  }

  public renderScene(
    sceneItem: Scene,
    globalTimeSec: number,
    mouthLevel = 0.25
  ): void {
    const envId: EnvironmentId = sceneItem.environmentId ?? 'indian-street';
    const charId = sceneItem.characterId ?? 'arjun-narrator';
    const lighting: LightingPreset = sceneItem.lightingPreset ?? 'Lite';
    const framing: CameraFraming = sceneItem.cameraFraming ?? 'Medium';
    const movement: CameraMovement = sceneItem.cameraMovement ?? 'Dolly tracking';
    const action: CharacterAction = sceneItem.action ?? 'talk';
    const expression: CharacterExpression = sceneItem.expression ?? 'neutral';

    this.ensureSceneEntities({
      environmentId: envId,
      characterId: charId,
      secondaryCharacterId: sceneItem.secondaryCharacterId,
      lightingPreset: lighting,
    });

    const span = Math.max(1, sceneItem.endSec - sceneItem.startSec);
    const localTime = Math.max(0, globalTimeSec - sceneItem.startSec);
    const progress = Math.min(1, Math.max(0, localTime / span));

    if (this.primaryRig && this.builtEnv) {
      const anchor = this.builtEnv.primaryAnchor;
      const walkTravel = action === 'walk' ? (progress - 0.5) * 2.1 : 0;
      this.primaryRig.root.position.set(anchor.x + walkTravel, 0, anchor.z);
      this.primaryRig.root.rotation.y = action === 'walk' ? 0.45 : 0.14;
      poseCharacter(this.primaryRig, action, globalTimeSec, mouthLevel, expression);
    }

    if (this.secondaryRig && this.builtEnv) {
      const anchor2 = this.builtEnv.secondaryAnchor;
      this.secondaryRig.root.position.copy(anchor2);
      this.secondaryRig.root.rotation.y = -0.35;
      poseCharacter(this.secondaryRig, 'idle', globalTimeSec + 0.9, 0, 'curious');
    }

    const isPortrait = this.camera.aspect < 0.9;
    let baseZ = framing === 'Wide' ? 5.6 : framing === 'Close-Up' ? 2.7 : 3.9;
    let baseY = framing === 'Wide' ? 1.75 : framing === 'Close-Up' ? 1.52 : 1.55;
    let lookY = framing === 'Close-Up' ? 1.44 : 1.2;

    if (isPortrait) {
      baseZ *= 1.18;
      baseY += 0.06;
    }

    let camX = 0;
    let camZ = baseZ;
    let lookX = this.builtEnv ? this.builtEnv.primaryAnchor.x * 0.4 : 0;

    if (movement === 'Camera pan left') {
      camX = 0.85 - progress * 1.7;
      lookX = 0.45 - progress * 1.2;
    } else if (movement === 'Zoom in slow') {
      camZ = baseZ - progress * 0.9;
    } else {
      camX = -0.65 + progress * 1.3;
      camZ = baseZ - progress * 0.45;
      lookX = -0.2 + progress * 0.45;
    }

    this.camera.position.set(camX, baseY, camZ);
    this.camera.lookAt(lookX, lookY, -0.6);

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    if (this.builtEnv) disposeObjectTree(this.builtEnv.group);
    if (this.primaryRig) disposeObjectTree(this.primaryRig.root);
    if (this.secondaryRig) disposeObjectTree(this.secondaryRig.root);
    this.envRenderTarget.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
  }
}
