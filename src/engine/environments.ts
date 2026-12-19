import * as THREE from 'three';
import type { EnvironmentId } from '../lib/timeline';

export interface BuiltEnvironment {
  group: THREE.Group;
  bgColor: number;
  fogColor: number;
  fogDensity: number;
  keyLightColor: number;
  keyLightIntensity: number;
  fillLightColor: number;
  rimLightColor: number;
  primaryAnchor: THREE.Vector3;
  secondaryAnchor: THREE.Vector3;
}

function addBox(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  color: number,
  x: number,
  y: number,
  z: number,
  emissive?: number
): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.72,
    metalness: 0.1,
    emissive: emissive ? new THREE.Color(emissive) : new THREE.Color(0x000000),
    emissiveIntensity: emissive ? 0.85 : 0,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function buildEnvironment(envId: EnvironmentId): BuiltEnvironment {
  const group = new THREE.Group();
  group.name = `env-${envId}`;

  if (envId === 'indian-street') {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ color: 0x2a2422, roughness: 0.9 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    addBox(group, 4.2, 2.8, 2.2, 0x3f2e21, -2.5, 1.4, -2.8);
    addBox(group, 2.1, 1.0, 0.8, 0x78350f, -1.6, 0.5, -1.1);
    addBox(group, 2.6, 0.15, 1.5, 0x991b1b, -1.6, 2.5, -1.1);
    addBox(group, 3.8, 3.6, 2.4, 0x2e2a38, 2.8, 1.8, -3.2);
    addBox(group, 0.12, 2.8, 0.12, 0x1e293b, 1.4, 1.4, -1.5);
    addBox(group, 0.34, 0.34, 0.34, 0xfbbf24, 1.4, 2.85, -1.5, 0xf59e0b);
    addBox(group, 0.3, 0.3, 0.3, 0xfbbf24, -0.5, 2.45, -1.2, 0xf59e0b);

    return {
      group,
      bgColor: 0x1b1523,
      fogColor: 0x201829,
      fogDensity: 0.035,
      keyLightColor: 0xffd199,
      keyLightIntensity: 2.3,
      fillLightColor: 0x818cf8,
      rimLightColor: 0xf59e0b,
      primaryAnchor: new THREE.Vector3(-0.35, 0, 0.2),
      secondaryAnchor: new THREE.Vector3(1.1, 0, -0.35),
    };
  }

  if (envId === 'grocery-store') {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 22),
      new THREE.MeshStandardMaterial({ color: 0x282b34, roughness: 0.5 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    addBox(group, 14, 4.2, 0.3, 0x1f2430, 0, 2.1, -3.5);
    addBox(group, 3.2, 2.4, 0.7, 0x334155, -2.5, 1.2, -2.6);
    addBox(group, 2.8, 1.05, 0.85, 0x475569, 1.8, 0.52, -1.5);
    addBox(group, 0.7, 0.45, 0.45, 0x38bdf8, 1.6, 1.25, -1.5, 0x0284c7);
    addBox(group, 2.2, 0.14, 0.4, 0xf8fafc, 0, 3.6, -1.2, 0xe2e8f0);

    return {
      group,
      bgColor: 0x141821,
      fogColor: 0x141821,
      fogDensity: 0.025,
      keyLightColor: 0xf8fafc,
      keyLightIntensity: 2.2,
      fillLightColor: 0x38bdf8,
      rimLightColor: 0x9560f5,
      primaryAnchor: new THREE.Vector3(-0.4, 0, 0.3),
      secondaryAnchor: new THREE.Vector3(1.25, 0, -0.6),
    };
  }

  if (envId === 'downtown-1930s') {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.38, metalness: 0.25 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    addBox(group, 4.5, 5.2, 3.0, 0x2b2121, -3.1, 2.6, -3.4);
    addBox(group, 4.2, 4.6, 2.8, 0x24262e, 3.0, 2.3, -3.6);
    addBox(group, 0.12, 3.2, 0.12, 0x0f172a, 1.5, 1.6, -1.6);
    addBox(group, 0.35, 0.4, 0.35, 0xfef3c7, 1.5, 3.3, -1.6, 0xfde68a);

    return {
      group,
      bgColor: 0x0f1116,
      fogColor: 0x151820,
      fogDensity: 0.045,
      keyLightColor: 0xfde68a,
      keyLightIntensity: 1.9,
      fillLightColor: 0x64748b,
      rimLightColor: 0xfbbf24,
      primaryAnchor: new THREE.Vector3(-0.3, 0, 0.25),
      secondaryAnchor: new THREE.Vector3(1.15, 0, -0.45),
    };
  }

  if (envId === 'mars-outpost') {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 28),
      new THREE.MeshStandardMaterial({ color: 0x5c2c1d, roughness: 0.92 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.35, wireframe: true })
    );
    dome.position.set(1.6, 0, -3.5);
    group.add(dome);
    addBox(group, 1.4, 0.7, 0.9, 0xe2e8f0, -2.1, 0.45, -2.2);
    addBox(group, 2.0, 1.2, 1.2, 0x3f1d14, -4.5, 0.6, -5.0);

    return {
      group,
      bgColor: 0x1f110d,
      fogColor: 0x381b12,
      fogDensity: 0.04,
      keyLightColor: 0xffb38a,
      keyLightIntensity: 2.4,
      fillLightColor: 0x60a5fa,
      rimLightColor: 0xf97316,
      primaryAnchor: new THREE.Vector3(-0.25, 0, 0.3),
      secondaryAnchor: new THREE.Vector3(1.1, 0, -0.4),
    };
  }

  // science-lab default
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 22),
    new THREE.MeshStandardMaterial({ color: 0x161822, roughness: 0.42, metalness: 0.15 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  addBox(group, 12, 4.0, 0.25, 0x1b1e2b, 0, 2.0, -3.2);
  addBox(group, 3.4, 1.8, 0.15, 0x0f172a, 0, 2.1, -3.0);
  addBox(group, 2.4, 0.9, 0.9, 0x262938, 2.1, 0.45, -1.5);
  addBox(group, 0.5, 0.5, 0.5, 0x9560f5, 2.1, 1.15, -1.5, 0x7c3aed);

  return {
    group,
    bgColor: 0x101218,
    fogColor: 0x101218,
    fogDensity: 0.02,
    keyLightColor: 0xeef2ff,
    keyLightIntensity: 2.2,
    fillLightColor: 0x9560f5,
    rimLightColor: 0x38bdf8,
    primaryAnchor: new THREE.Vector3(-0.4, 0, 0.3),
    secondaryAnchor: new THREE.Vector3(1.1, 0, -0.4),
  };
}
