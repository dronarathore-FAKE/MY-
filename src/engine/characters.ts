import * as THREE from 'three';
import {
  CHARACTER_LIBRARY,
  type CharacterAction,
  type CharacterDefinition,
  type CharacterExpression,
} from '../lib/timeline';

export interface CharacterRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  mouth: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  propGroup: THREE.Group;
}

function getCharacterDef(characterId?: string): CharacterDefinition {
  return CHARACTER_LIBRARY.find((c) => c.id === characterId) ?? CHARACTER_LIBRARY[0];
}

export function createCharacterRig(characterId?: string): CharacterRig {
  const def = getCharacterDef(characterId);
  const root = new THREE.Group();
  root.name = `char-${def.id}`;

  const stickMat = new THREE.MeshStandardMaterial({
    color: 0x1e2028,
    roughness: 0.55,
    metalness: 0.08,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.35,
    metalness: 0.02,
  });
  const rimMat = new THREE.MeshBasicMaterial({
    color: 0x111216,
    side: THREE.BackSide,
  });
  const outfitMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(def.outfitColor),
    roughness: 0.55,
    metalness: 0.08,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(def.accentColor),
    roughness: 0.45,
    metalness: 0.12,
  });
  const faceDetailMat = new THREE.MeshBasicMaterial({ color: 0x111216 });

  const hips = new THREE.Group();
  hips.position.y = 0.78; // Bottom-center foot pivot stays cleanly at y = 0
  root.add(hips);

  // Legs (upper + lower cylinder + shoe sphere)
  const makeLeg = (xOffset: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0, 0);
    const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.72, 10), stickMat);
    legMesh.position.y = -0.36;
    legMesh.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), stickMat);
    shoe.scale.set(0.95, 0.65, 1.5);
    shoe.position.set(0, -0.73, 0.035);
    shoe.castShadow = true;
    legPivot.add(legMesh, shoe);
    return legPivot;
  };

  const leftLeg = makeLeg(-0.11);
  const rightLeg = makeLeg(0.11);
  hips.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Group();
  torso.position.y = 0.02;
  hips.add(torso);

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.042, 0.58, 12), stickMat);
  spine.position.y = 0.29;
  spine.castShadow = true;
  torso.add(spine);

  const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.185, 0.46, 16), outfitMat);
  tunic.position.y = 0.27;
  tunic.castShadow = true;
  torso.add(tunic);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 18), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.5;
  torso.add(collar);

  // Arms
  const makeArm = (xOffset: number): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOffset, 0.48, 0);
    const armStick = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.48, 10), stickMat);
    armStick.position.y = -0.24;
    armStick.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 12), headMat);
    hand.position.y = -0.49;
    hand.castShadow = true;
    armPivot.add(armStick, hand);
    return armPivot;
  };

  const leftArm = makeArm(-0.19);
  const rightArm = makeArm(0.19);
  torso.add(leftArm, rightArm);

  // Prop mounted to right hand
  const propGroup = new THREE.Group();
  propGroup.position.set(0, -0.49, 0.05);
  rightArm.add(propGroup);

  if (def.prop === 'mic') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 8), stickMat);
    stem.rotation.x = Math.PI / 3;
    const micHead = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), accentMat);
    micHead.position.set(0, 0.07, 0.09);
    propGroup.add(stem, micHead);
  } else if (def.prop === 'folder' || def.prop === 'clip') {
    const doc = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.025), accentMat);
    doc.rotation.x = -0.4;
    doc.position.set(0, 0.05, 0.07);
    propGroup.add(doc);
  } else if (def.prop === 'coffee') {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.11, 10), accentMat);
    cup.position.set(0, 0.04, 0.04);
    propGroup.add(cup);
  } else if (def.prop === 'magnifying' || def.prop === 'wrench') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 8), stickMat);
    handle.rotation.x = Math.PI / 3;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 16), accentMat);
    ring.position.set(0, 0.08, 0.11);
    propGroup.add(handle, ring);
  }

  // Head + Cartoon Outline Rim + Eyes + Mouth + Hat/Glasses
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.77;
  torso.add(headGroup);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.23, 24, 24), headMat);
  headSphere.castShadow = true;
  const headRim = new THREE.Mesh(new THREE.SphereGeometry(0.244, 24, 24), rimMat);
  headGroup.add(headSphere, headRim);

  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), faceDetailMat);
  leftEye.position.set(-0.075, 0.04, 0.212);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), faceDetailMat);
  rightEye.position.set(0.075, 0.04, 0.212);

  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), faceDetailMat);
  mouth.scale.set(1.3, 0.45, 0.6);
  mouth.position.set(0, -0.075, 0.212);
  headGroup.add(leftEye, rightEye, mouth);

  if (def.glasses) {
    const glassMat = new THREE.MeshBasicMaterial({ color: 0x18181b });
    const lFrame = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.008, 6, 14), glassMat);
    lFrame.position.set(-0.078, 0.04, 0.222);
    const rFrame = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.008, 6, 14), glassMat);
    rFrame.position.set(0.078, 0.04, 0.222);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.01, 0.01), glassMat);
    bridge.position.set(0, 0.042, 0.222);
    headGroup.add(lFrame, rFrame, bridge);
  }

  if (def.hat === 'gandhi-cap') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.34), new THREE.MeshStandardMaterial({ color: 0xf1f5f9 }));
    cap.position.set(0, 0.22, 0);
    headGroup.add(cap);
  } else if (def.hat === 'cap') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.235, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), outfitMat);
    dome.position.y = 0.05;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.025, 0.18), accentMat);
    brim.position.set(0, 0.08, 0.21);
    headGroup.add(dome, brim);
  } else if (def.hat === 'helmet') {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 16), accentMat);
    helmet.position.y = 0.05;
    headGroup.add(helmet);
  } else if (def.hat === 'fedora') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.02, 18), stickMat);
    brim.position.y = 0.17;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.16, 16), stickMat);
    crown.position.y = 0.25;
    headGroup.add(brim, crown);
  } else if (def.hat === 'turban') {
    const turban = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.07, 10, 18), outfitMat);
    turban.rotation.x = Math.PI / 2;
    turban.position.y = 0.18;
    headGroup.add(turban);
  } else if (def.hat === 'beanie' || def.hat === 'headband') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.032, 8, 20), accentMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.12;
    headGroup.add(band);
  }

  return {
    root,
    hips,
    torso,
    headGroup,
    leftEye,
    rightEye,
    mouth,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    propGroup,
  };
}

export function poseCharacter(
  rig: CharacterRig,
  action: CharacterAction,
  timeSec: number,
  mouthLevel = 0,
  expression: CharacterExpression = 'neutral'
): void {
  const breathe = Math.sin(timeSec * 2.2) * 0.014;
  rig.hips.position.y = 0.78 + breathe;

  // Deterministic blink cycle every ~3.4s
  const blinkPhase = timeSec % 3.4;
  const isBlinking = blinkPhase > 3.24;
  const eyeScaleY = isBlinking ? 0.12 : expression === 'surprised' ? 1.35 : 1.0;
  rig.leftEye.scale.set(1, eyeScaleY, 1);
  rig.rightEye.scale.set(1, eyeScaleY, 1);

  // Mouth talk lip-sync
  const openY = action === 'talk' ? 0.45 + Math.min(1, mouthLevel) * 1.15 : 0.42;
  rig.mouth.scale.set(expression === 'excited' ? 1.45 : 1.2, openY, 0.6);

  if (action === 'walk') {
    const swing = Math.sin(timeSec * 5.2);
    rig.leftLeg.rotation.x = swing * 0.48;
    rig.rightLeg.rotation.x = -swing * 0.48;
    rig.leftArm.rotation.x = -swing * 0.36;
    rig.rightArm.rotation.x = swing * 0.36;
    rig.hips.position.y = 0.78 + Math.abs(Math.cos(timeSec * 5.2)) * 0.04;
    rig.torso.rotation.x = 0.06;
    rig.headGroup.rotation.y = Math.sin(timeSec * 1.7) * 0.08;
  } else if (action === 'carry') {
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.set(-0.95, 0, -0.18);
    rig.rightArm.rotation.set(-0.95, 0, 0.18);
    rig.torso.rotation.x = 0.05;
  } else if (action === 'grip') {
    rig.leftArm.rotation.set(-0.2, 0, -0.14);
    rig.rightArm.rotation.set(-1.12, 0, 0.1);
    rig.headGroup.rotation.x = -0.05;
  } else if (action === 'gaze') {
    rig.leftArm.rotation.set(0.05, 0, -0.1);
    rig.rightArm.rotation.set(-0.35, 0, 0.25);
    rig.headGroup.rotation.y = Math.sin(timeSec * 0.9) * 0.32;
    rig.headGroup.rotation.x = -0.12;
  } else if (action === 'talk') {
    rig.leftLeg.rotation.x = 0.04;
    rig.rightLeg.rotation.x = -0.04;
    rig.leftArm.rotation.set(-0.42 + Math.sin(timeSec * 3.4) * 0.22, 0, -0.16);
    rig.rightArm.rotation.set(-0.68 + Math.cos(timeSec * 4.1) * 0.26, 0, 0.22);
    rig.torso.rotation.y = Math.sin(timeSec * 1.5) * 0.08;
    rig.headGroup.rotation.y = Math.sin(timeSec * 2.1) * 0.12;
    rig.headGroup.rotation.z = Math.cos(timeSec * 1.8) * 0.05;
  } else {
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.set(0.05, 0, -0.12);
    rig.rightArm.rotation.set(-0.1, 0, 0.12);
    rig.torso.rotation.set(0, 0, 0);
    rig.headGroup.rotation.set(0, Math.sin(timeSec * 0.8) * 0.06, 0);
  }
}
