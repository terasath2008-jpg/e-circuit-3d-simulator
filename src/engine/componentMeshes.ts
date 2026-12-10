import * as THREE from 'three';
import { COMPONENT_CATALOG } from '../data/componentCatalog';
import type { ComponentInstance, ComponentSimOutput, PinDefinition } from '../types/circuit';
import {
  createBrushedMetalTexture,
  createContactShadowTexture,
  createResistorTexture,
  createSolarCellTexture,
  drawMeterDisplay,
} from './proceduralTextures';

export interface SharedLabMaterials {
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  shadowTex: THREE.CanvasTexture;
  brushedTex: THREE.CanvasTexture;
  solarTex: THREE.CanvasTexture;
  copper: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  brushedSteel: THREE.MeshStandardMaterial;
  darkCastIron: THREE.MeshStandardMaterial;
  matteBlackPlastic: THREE.MeshStandardMaterial;
  glossyRedPlastic: THREE.MeshStandardMaterial;
  glossyGreenPlastic: THREE.MeshStandardMaterial;
  glossyBluePlastic: THREE.MeshStandardMaterial;
  yellowHolster: THREE.MeshStandardMaterial;
  pcbGreen: THREE.MeshStandardMaterial;
  pcbBlue: THREE.MeshStandardMaterial;
  ceramicWhite: THREE.MeshStandardMaterial;
  rubberBlade: THREE.MeshStandardMaterial;
  clearGlass: THREE.MeshPhysicalMaterial;
  waterClear: THREE.MeshPhysicalMaterial;
  solarPanelMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createSharedMaterials(
  isSoftwareGl: boolean,
  maxAnisotropy: number
): SharedLabMaterials {
  const shadowTex = createContactShadowTexture();
  const brushedTex = createBrushedMetalTexture(maxAnisotropy);
  const solarTex = createSolarCellTexture(maxAnisotropy);

  const copper = new THREE.MeshStandardMaterial({
    color: 0xd97742,
    metalness: 0.8,
    roughness: 0.34,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    metalness: 0.8,
    roughness: 0.32,
  });
  const brushedSteel = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.8,
    roughness: 0.36,
    bumpMap: brushedTex,
    bumpScale: 0.015,
  });
  const darkCastIron = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.65,
    roughness: 0.58,
    bumpMap: brushedTex,
    bumpScale: 0.02,
  });
  const matteBlackPlastic = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.08,
    roughness: 0.78,
  });
  const glossyRedPlastic = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    metalness: 0.05,
    roughness: 0.3,
  });
  const glossyGreenPlastic = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    metalness: 0.05,
    roughness: 0.3,
  });
  const glossyBluePlastic = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    metalness: 0.05,
    roughness: 0.32,
  });
  const yellowHolster = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    metalness: 0.05,
    roughness: 0.65,
  });
  const pcbGreen = new THREE.MeshStandardMaterial({
    color: 0x14532d,
    metalness: 0.15,
    roughness: 0.42,
  });
  const pcbBlue = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    metalness: 0.18,
    roughness: 0.4,
  });
  const ceramicWhite = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.02,
    roughness: 0.35,
  });
  const rubberBlade = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.04,
    roughness: 0.85,
  });
  const clearGlass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.1,
    transmission: isSoftwareGl ? 0 : 0.9,
    transparent: true,
    opacity: isSoftwareGl ? 0.38 : 1.0,
    ior: 1.52,
    thickness: 0.35,
    clearcoat: 0.4,
    depthWrite: false,
  });
  const waterClear = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    metalness: 0,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.85,
    transparent: true,
    opacity: isSoftwareGl ? 0.48 : 0.9,
    ior: 1.33,
    depthWrite: false,
  });
  const solarPanelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: solarTex,
    metalness: 0.35,
    roughness: 0.28,
  });

  const allMats = [
    copper,
    brass,
    brushedSteel,
    darkCastIron,
    matteBlackPlastic,
    glossyRedPlastic,
    glossyGreenPlastic,
    glossyBluePlastic,
    yellowHolster,
    pcbGreen,
    pcbBlue,
    ceramicWhite,
    rubberBlade,
    clearGlass,
    waterClear,
    solarPanelMat,
  ];

  return {
    isSoftwareGl,
    maxAnisotropy,
    shadowTex,
    brushedTex,
    solarTex,
    copper,
    brass,
    brushedSteel,
    darkCastIron,
    matteBlackPlastic,
    glossyRedPlastic,
    glossyGreenPlastic,
    glossyBluePlastic,
    yellowHolster,
    pcbGreen,
    pcbBlue,
    ceramicWhite,
    rubberBlade,
    clearGlass,
    waterClear,
    solarPanelMat,
    dispose: () => {
      shadowTex.dispose();
      brushedTex.dispose();
      solarTex.dispose();
      for (const m of allMats) m.dispose();
    },
  };
}

export interface PinVisual {
  pinId: string;
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
}

export interface BuiltComponentVisual {
  group: THREE.Group;
  pinVisuals: Map<string, PinVisual>;
  hitBox: THREE.Mesh;
  selectionRing: THREE.Mesh;
  rotor?: THREE.Object3D;
  lever?: THREE.Object3D;
  plunger?: THREE.Object3D;
  knob?: THREE.Object3D;
  craneHook?: THREE.Object3D;
  waterDroplets?: THREE.Object3D[];
  glowMats: THREE.MeshStandardMaterial[];
  light?: THREE.PointLight;
  displayCanvas?: HTMLCanvasElement;
  displayTex?: THREE.CanvasTexture;
  resistorBodyMat?: THREE.MeshStandardMaterial;
  lastResistorOhms?: number;
  lastDisplayTime?: number;
  dispose: () => void;
}

function addShadowDisc(group: THREE.Group, mats: SharedLabMaterials, sx = 1.4, sz = 1.4) {
  const geo = new THREE.PlaneGeometry(sx, sz);
  const mat = new THREE.MeshBasicMaterial({
    map: mats.shadowTex,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(geo, mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.005;
  group.add(disc);
}

function createPinPost(
  compId: string,
  pin: PinDefinition,
  mats: SharedLabMaterials
): { group: THREE.Group; visual: PinVisual } {
  const g = new THREE.Group();
  g.position.set(pin.offset[0], pin.offset[1], pin.offset[2]);

  const collarColor =
    pin.polarity === '+'
      ? 0xef4444
      : pin.polarity === '-'
        ? 0x0f172a
        : pin.polarity === 'COM'
          ? 0xf59e0b
          : 0x06b6d4;

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.095, 0.06, 16),
    new THREE.MeshStandardMaterial({ color: collarColor, roughness: 0.35, metalness: 0.1 })
  );
  collar.position.y = -0.02;

  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.055, 0.14, 16),
    mats.brass
  );
  post.position.y = 0.05;
  post.castShadow = true;

  // Invisible larger pick sphere for effortless mouse/touch pin wiring
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.y = 0.06;
  hitMesh.userData = {
    isPin: true,
    compId,
    pinId: pin.id,
    label: pin.label,
    polarity: pin.polarity,
  };

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.16, 20),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;

  g.add(collar, post, hitMesh, ring);
  return {
    group: g,
    visual: { pinId: pin.id, mesh: hitMesh, ring },
  };
}

function makeBaseBoard(w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.y = h / 2;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildComponentVisual(
  comp: ComponentInstance,
  mats: SharedLabMaterials
): BuiltComponentVisual {
  const def = COMPONENT_CATALOG[comp.type];
  const group = new THREE.Group();
  group.position.set(comp.x, 0, comp.z);
  group.rotation.y = comp.rotationY;

  const pinVisuals = new Map<string, PinVisual>();
  const glowMats: THREE.MeshStandardMaterial[] = [];
  const localDisposables: Array<{ dispose: () => void }> = [];

  let rotor: THREE.Object3D | undefined;
  let lever: THREE.Object3D | undefined;
  let plunger: THREE.Object3D | undefined;
  let knob: THREE.Object3D | undefined;
  let craneHook: THREE.Object3D | undefined;
  let waterDroplets: THREE.Object3D[] | undefined;
  let light: THREE.PointLight | undefined;
  let displayCanvas: HTMLCanvasElement | undefined;
  let displayTex: THREE.CanvasTexture | undefined;
  let resistorBodyMat: THREE.MeshStandardMaterial | undefined;

  addShadowDisc(group, mats, 1.85, 1.55);

  const attachDisplay = (
    w: number,
    h: number,
    cw = 256,
    ch = 128
  ): THREE.Mesh => {
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    displayCanvas = canvas;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = mats.maxAnisotropy;
    displayTex = tex;
    localDisposables.push(tex);
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.3,
      roughness: 0.5,
      metalness: 0.05,
      envMapIntensity: 0.35,
    });
    localDisposables.push(screenMat);
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenMat);
  };

  switch (comp.type) {
    // --- POWER ---
    case 'battery_aa': {
      group.add(makeBaseBoard(1.3, 0.08, 0.72, mats.matteBlackPlastic));
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.45,
        roughness: 0.35,
      });
      const capMat = new THREE.MeshStandardMaterial({
        color: 0xd97706,
        metalness: 0.7,
        roughness: 0.32,
      });
      localDisposables.push(bodyMat, capMat);

      const cellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.78, 24), bodyMat);
      cellBody.rotation.z = Math.PI / 2;
      cellBody.position.set(-0.08, 0.33, 0);
      cellBody.castShadow = true;

      const copperTop = new THREE.Mesh(new THREE.CylinderGeometry(0.242, 0.242, 0.28, 24), capMat);
      copperTop.rotation.z = Math.PI / 2;
      copperTop.position.set(0.32, 0.33, 0);

      const nub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 16), mats.brushedSteel);
      nub.rotation.z = Math.PI / 2;
      nub.position.set(0.49, 0.33, 0);

      const negPlate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.28), mats.brushedSteel);
      negPlate.position.set(-0.49, 0.33, 0);

      group.add(cellBody, copperTop, nub, negPlate);
      break;
    }

    case 'battery_car': {
      const caseMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.68,
        metalness: 0.08,
      });
      const lidMat = new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        roughness: 0.3,
        metalness: 0.05,
      });
      localDisposables.push(caseMat, lidMat);

      const body = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.62, 0.92), caseMat);
      body.position.y = 0.31;
      body.castShadow = true;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.1, 0.95), lidMat);
      lid.position.y = 0.62;
      lid.castShadow = true;

      // 6 filler vent caps
      for (let i = -2.5; i <= 2.5; i += 1) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12), mats.yellowHolster);
        cap.position.set(i * 0.2, 0.68, 0.18);
        group.add(cap);
      }
      // Carry handle
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 8, 20, Math.PI), mats.matteBlackPlastic);
      handle.position.set(0, 0.66, 0.32);
      group.add(body, lid, handle);
      break;
    }

    case 'dc_supply': {
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 1.15), mats.brushedSteel);
      chassis.position.y = 0.425;
      chassis.castShadow = true;
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.76, 0.06), mats.matteBlackPlastic);
      bezel.position.set(0, 0.44, 0.56);
      const screen = attachDisplay(0.95, 0.42);
      screen.position.set(-0.14, 0.52, 0.6);

      const vKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.1, 18), mats.matteBlackPlastic);
      vKnob.rotation.x = Math.PI / 2;
      vKnob.position.set(0.5, 0.56, 0.62);
      const cKnob = vKnob.clone();
      cKnob.position.set(0.5, 0.3, 0.62);

      const ledMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.4 });
      glowMats.push(ledMat);
      localDisposables.push(ledMat);
      const statusDot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), ledMat);
      statusDot.position.set(-0.56, 0.25, 0.6);

      group.add(chassis, bezel, screen, vKnob, cKnob, statusDot);
      break;
    }

    case 'ac_generator': {
      group.add(makeBaseBoard(1.6, 0.1, 1.1, mats.darkCastIron));
      const stator = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 24), mats.darkCastIron);
      stator.rotation.z = Math.PI / 2;
      stator.position.set(-0.08, 0.55, 0);
      stator.castShadow = true;
      // Cooling fins
      for (let i = -4; i <= 4; i++) {
        const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.03, 24), mats.brushedSteel);
        fin.rotation.z = Math.PI / 2;
        fin.position.set(-0.08 + i * 0.1, 0.55, 0);
        group.add(fin);
      }
      const copperEnd = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 12, 24), mats.copper);
      copperEnd.rotation.y = Math.PI / 2;
      copperEnd.position.set(0.48, 0.55, 0);

      const rotorGroup = new THREE.Group();
      rotorGroup.position.set(0.58, 0.55, 0);
      const flywheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.09, 20), mats.brass);
      flywheel.rotation.z = Math.PI / 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.08), mats.glossyRedPlastic);
      rotorGroup.add(flywheel, spoke);
      rotor = rotorGroup;

      const termBox = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.25, 0.45), mats.matteBlackPlastic);
      termBox.position.set(0, 0.24, 0.44);
      group.add(stator, copperEnd, rotorGroup, termBox);
      break;
    }

    case 'solar_panel': {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.35, 14), mats.darkCastIron);
      stand.position.set(0, 0.175, -0.1);
      const frameGroup = new THREE.Group();
      frameGroup.position.set(0, 0.38, -0.05);
      frameGroup.rotation.x = 0.42;

      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.06, 1.15), mats.brushedSteel);
      frame.castShadow = true;
      const pvFace = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 1.04), mats.solarPanelMat);
      pvFace.rotation.x = -Math.PI / 2;
      pvFace.position.y = 0.032;
      frameGroup.add(frame, pvFace);

      const jBox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.3), mats.matteBlackPlastic);
      jBox.position.set(0, 0.06, 0.62);
      group.add(stand, frameGroup, jBox);
      break;
    }

    case 'power_bank': {
      const shell = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 0.78), mats.brushedSteel);
      shell.position.y = 0.11;
      shell.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.16, 0.2), mats.matteBlackPlastic);
      trim.position.set(0, 0.12, 0.34);
      for (let i = 0; i < 4; i++) {
        const pipMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.7,
        });
        glowMats.push(pipMat);
        localDisposables.push(pipMat);
        const pip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.06), pipMat);
        pip.position.set(-0.24 + i * 0.16, 0.225, -0.1);
        group.add(pip);
      }
      group.add(shell, trim);
      break;
    }

    // --- SWITCHES ---
    case 'switch_spst': {
      group.add(makeBaseBoard(1.15, 0.14, 0.72, mats.matteBlackPlastic));
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.45), mats.brushedSteel);
      plate.position.y = 0.16;
      const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 6), mats.brass);
      nut.position.y = 0.21;

      const leverGroup = new THREE.Group();
      leverGroup.position.y = 0.24;
      const bat = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.4, 14), mats.brushedSteel);
      bat.position.y = 0.2;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 14), mats.glossyRedPlastic);
      tip.position.y = 0.4;
      leverGroup.add(bat, tip);
      lever = leverGroup;

      group.add(plate, nut, leverGroup);
      break;
    }

    case 'switch_spdt': {
      group.add(makeBaseBoard(1.25, 0.14, 0.85, mats.matteBlackPlastic));
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.56), mats.darkCastIron);
      housing.position.y = 0.21;
      const leverGroup = new THREE.Group();
      leverGroup.position.y = 0.28;
      const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.42), mats.glossyBluePlastic);
      rocker.position.y = 0.05;
      leverGroup.add(rocker);
      lever = leverGroup;
      group.add(housing, leverGroup);
      break;
    }

    case 'switch_dpdt': {
      group.add(makeBaseBoard(1.3, 0.16, 0.98, mats.matteBlackPlastic));
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.18, 0.52), mats.ceramicWhite);
      block.position.y = 0.24;
      const leverGroup = new THREE.Group();
      leverGroup.position.y = 0.34;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.44), mats.brass);
      bar.position.y = 0.15;
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.52, 14), mats.glossyRedPlastic);
      grip.rotation.x = Math.PI / 2;
      grip.position.y = 0.32;
      leverGroup.add(bar, grip);
      lever = leverGroup;
      group.add(block, leverGroup);
      break;
    }

    case 'push_button': {
      group.add(makeBaseBoard(1.05, 0.14, 0.82, mats.matteBlackPlastic));
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.14, 24), mats.brushedSteel);
      collar.position.y = 0.21;
      const btnMat = new THREE.MeshStandardMaterial({
        color: comp.color === '#22c55e' ? 0x16a34a : 0xdc2626,
        roughness: 0.3,
        metalness: 0.05,
      });
      localDisposables.push(btnMat);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.14, 24), btnMat);
      cap.position.y = 0.32;
      cap.castShadow = true;
      plunger = cap;
      group.add(collar, cap);
      break;
    }

    case 'relay_module': {
      group.add(makeBaseBoard(1.4, 0.1, 0.98, mats.pcbBlue));
      const relayCover = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.46, 0.56), mats.clearGlass);
      relayCover.position.y = 0.33;
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.32, 18), mats.copper);
      coil.position.set(-0.14, 0.28, 0);
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.12), mats.brushedSteel);
      core.position.set(0.12, 0.28, 0);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.14), mats.brass);
      arm.position.set(0.08, 0.48, 0);
      lever = arm;
      group.add(coil, core, arm, relayCover);
      break;
    }

    case 'joystick': {
      group.add(makeBaseBoard(1.25, 0.16, 1.0, mats.matteBlackPlastic));
      const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.14, 20), mats.rubberBlade);
      boot.position.y = 0.23;
      const stickGroup = new THREE.Group();
      stickGroup.position.y = 0.26;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.48, 12), mats.brushedSteel);
      shaft.position.y = 0.24;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 18), mats.glossyRedPlastic);
      ball.position.y = 0.52;
      stickGroup.add(shaft, ball);
      lever = stickGroup;
      group.add(boot, stickGroup);
      break;
    }

    // --- OUTPUT DEVICES ---
    case 'led': {
      group.add(makeBaseBoard(0.84, 0.1, 0.62, mats.matteBlackPlastic));
      const ledColor = new THREE.Color(comp.color || '#ef4444');
      const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.06), mats.brushedSteel);
      anvil.position.set(0, 0.2, 0);

      const dieMat = new THREE.MeshStandardMaterial({
        color: ledColor,
        emissive: ledColor,
        emissiveIntensity: 0.15,
        roughness: 0.2,
      });
      glowMats.push(dieMat);
      localDisposables.push(dieMat);

      const die = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 14), dieMat);
      die.position.set(0, 0.34, 0);

      const glassTint = mats.clearGlass.clone();
      glassTint.color = ledColor.clone().lerp(new THREE.Color(0xffffff), 0.55);
      localDisposables.push(glassTint);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.06, 24), glassTint);
      rim.position.y = 0.16;
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.26, 24), glassTint);
      barrel.position.y = 0.32;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.175, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
        glassTint
      );
      dome.position.y = 0.45;
      dome.renderOrder = 5;

      light = new THREE.PointLight(ledColor.getHex(), 0, 4.5, 2);
      light.position.set(0, 0.55, 0);

      group.add(anvil, die, rim, barrel, dome, light);
      break;
    }

    case 'bulb': {
      group.add(makeBaseBoard(1.05, 0.1, 0.78, mats.matteBlackPlastic));
      const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.22, 24), mats.brass);
      socket.position.y = 0.21;
      const filamentMat = new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xff9f1c,
        emissiveIntensity: 0.05,
        roughness: 0.3,
      });
      glowMats.push(filamentMat);
      localDisposables.push(filamentMat);

      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 8), mats.brushedSteel);
      postL.position.set(-0.08, 0.44, 0);
      const postR = postL.clone();
      postR.position.set(0.08, 0.44, 0);
      const filament = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 20, Math.PI), filamentMat);
      filament.position.set(0, 0.56, 0);

      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 24), mats.clearGlass);
      globe.position.y = 0.56;
      globe.renderOrder = 5;

      light = new THREE.PointLight(0xffb74d, 0, 7.5, 2);
      light.position.set(0, 0.65, 0);

      group.add(socket, postL, postR, filament, globe, light);
      break;
    }

    case 'dc_fan': {
      group.add(makeBaseBoard(1.25, 0.08, 1.15, mats.matteBlackPlastic));
      const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.075, 14, 32), mats.darkCastIron);
      shroud.position.set(0, 0.62, -0.05);
      shroud.castShadow = true;

      const rotorGroup = new THREE.Group();
      rotorGroup.position.set(0, 0.62, -0.05);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 18), mats.glossyBluePlastic);
      hub.rotation.x = Math.PI / 2;
      rotorGroup.add(hub);

      for (let i = 0; i < 5; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.32, 0.025), mats.rubberBlade);
        const angle = (i / 5) * Math.PI * 2;
        blade.position.set(Math.cos(angle) * 0.24, Math.sin(angle) * 0.24, 0);
        blade.rotation.z = angle + Math.PI / 2;
        blade.rotation.y = 0.35;
        rotorGroup.add(blade);
      }
      rotor = rotorGroup;

      const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.22), mats.matteBlackPlastic);
      pedestal.position.set(0, 0.16, -0.05);
      group.add(shroud, rotorGroup, pedestal);
      break;
    }

    case 'dc_motor': {
      group.add(makeBaseBoard(1.2, 0.08, 1.1, mats.matteBlackPlastic));
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.72, 24), mats.brushedSteel);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.38, -0.05);
      barrel.castShadow = true;

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.22, 24), mats.glossyBluePlastic);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.38, -0.05);

      const shaftGroup = new THREE.Group();
      shaftGroup.position.set(0, 0.38, 0.36);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.35, 16), mats.brushedSteel);
      shaft.rotation.x = Math.PI / 2;
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.04), mats.glossyRedPlastic);
      flag.position.set(0.08, 0, 0.14);
      shaftGroup.add(shaft, flag);
      rotor = shaftGroup;

      group.add(barrel, band, shaftGroup);
      break;
    }

    case 'buzzer': {
      group.add(makeBaseBoard(1.0, 0.1, 0.78, mats.matteBlackPlastic));
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.26, 24), mats.darkCastIron);
      housing.position.y = 0.23;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 10, 24), mats.glossyRedPlastic);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.36;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.08, 20), mats.brushedSteel);
      cone.rotation.x = Math.PI;
      cone.position.y = 0.34;
      rotor = cone;
      group.add(housing, ring, cone);
      break;
    }

    case 'heater_coil': {
      group.add(makeBaseBoard(1.4, 0.12, 0.85, mats.ceramicWhite));
      const coilMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        emissive: 0xff3b00,
        emissiveIntensity: 0.0,
        metalness: 0.7,
        roughness: 0.35,
      });
      glowMats.push(coilMat);
      localDisposables.push(coilMat);

      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 72; i++) {
        const t = i / 72;
        const angle = t * Math.PI * 10;
        pts.push(new THREE.Vector3(-0.45 + t * 0.9, 0.36 + Math.sin(angle) * 0.12, Math.cos(angle) * 0.12));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const coilGeo = new THREE.TubeGeometry(curve, 80, 0.035, 10, false);
      localDisposables.push(coilGeo);
      const coilMesh = new THREE.Mesh(coilGeo, coilMat);
      coilMesh.castShadow = true;

      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.28, 12), mats.ceramicWhite);
      postL.position.set(-0.46, 0.24, 0);
      const postR = postL.clone();
      postR.position.set(0.46, 0.24, 0);

      light = new THREE.PointLight(0xff4500, 0, 5, 2);
      light.position.set(0, 0.45, 0);
      group.add(coilMesh, postL, postR, light);
      break;
    }

    case 'vibration_motor': {
      group.add(makeBaseBoard(1.05, 0.08, 0.9, mats.matteBlackPlastic));
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 20), mats.brushedSteel);
      body.rotation.x = Math.PI / 2;
      body.position.set(0, 0.3, -0.05);
      const rotG = new THREE.Group();
      rotG.position.set(0, 0.3, 0.28);
      const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 16, 1, false, 0, Math.PI), mats.brass);
      weight.rotation.x = Math.PI / 2;
      rotG.add(weight);
      rotor = rotG;
      group.add(body, rotG);
      break;
    }

    // --- PASSIVE COMPONENTS ---
    case 'resistor': {
      group.add(makeBaseBoard(1.32, 0.08, 0.56, mats.matteBlackPlastic));
      const tex = createResistorTexture(comp.resistance, mats.maxAnisotropy);
      localDisposables.push(tex);
      resistorBodyMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        roughness: 0.45,
        metalness: 0.05,
      });
      localDisposables.push(resistorBodyMat);

      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.62, 20), resistorBodyMat);
      core.rotation.z = Math.PI / 2;
      core.position.y = 0.26;
      core.castShadow = true;

      const capL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 16), resistorBodyMat);
      capL.position.set(-0.31, 0.26, 0);
      const capR = capL.clone();
      capR.position.set(0.31, 0.26, 0);

      const leadL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 10), mats.brushedSteel);
      leadL.rotation.z = Math.PI / 2;
      leadL.position.set(-0.44, 0.22, 0);
      const leadR = leadL.clone();
      leadR.position.set(0.44, 0.22, 0);

      group.add(core, capL, capR, leadL, leadR);
      break;
    }

    case 'capacitor': {
      group.add(makeBaseBoard(0.9, 0.08, 0.68, mats.matteBlackPlastic));
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.54, 24), mats.glossyBluePlastic);
      can.position.y = 0.35;
      can.castShadow = true;
      const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.03, 24), mats.brushedSteel);
      topCap.position.y = 0.62;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.04), mats.ceramicWhite);
      stripe.position.set(-0.21, 0.35, 0);
      group.add(can, topCap, stripe);
      break;
    }

    case 'inductor': {
      group.add(makeBaseBoard(1.2, 0.08, 0.72, mats.matteBlackPlastic));
      const core = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.08, 12, 24), mats.darkCastIron);
      core.position.y = 0.34;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const turn = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.018, 8, 16), mats.copper);
        turn.position.set(Math.cos(a) * 0.24, 0.34 + Math.sin(a) * 0.24, 0);
        turn.rotation.z = a;
        group.add(turn);
      }
      group.add(core);
      break;
    }

    case 'potentiometer': {
      group.add(makeBaseBoard(1.18, 0.1, 0.92, mats.pcbGreen));
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 24), mats.glossyBluePlastic);
      body.position.set(0, 0.19, -0.08);
      const knobGroup = new THREE.Group();
      knobGroup.position.set(0, 0.3, -0.08);
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.22, 24), mats.matteBlackPlastic);
      dial.position.y = 0.11;
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.16), mats.ceramicWhite);
      marker.position.set(0, 0.225, -0.06);
      knobGroup.add(dial, marker);
      knob = knobGroup;
      group.add(body, knobGroup);
      break;
    }

    case 'ldr_sensor': {
      group.add(makeBaseBoard(0.95, 0.08, 0.7, mats.matteBlackPlastic));
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 24), mats.ceramicWhite);
      disc.position.y = 0.2;
      const track = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 24), mats.glossyRedPlastic);
      track.position.y = 0.255;
      group.add(disc, track);
      break;
    }

    case 'thermistor': {
      group.add(makeBaseBoard(0.95, 0.08, 0.7, mats.matteBlackPlastic));
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 18), mats.glossyBluePlastic);
      bead.scale.set(1, 1.2, 0.6);
      bead.position.y = 0.32;
      group.add(bead);
      break;
    }

    case 'pir_sensor': {
      group.add(makeBaseBoard(1.15, 0.1, 0.9, mats.pcbGreen));
      const dome = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.3, 1),
        mats.ceramicWhite
      );
      dome.position.set(0, 0.24, -0.06);
      group.add(dome);
      break;
    }

    // --- HEAVY MACHINES ---
    case 'ac_induction_motor': {
      group.add(makeBaseBoard(1.5, 0.12, 1.2, mats.darkCastIron));
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.95, 24), mats.glossyBluePlastic);
      housing.rotation.z = Math.PI / 2;
      housing.position.set(-0.08, 0.54, 0);
      housing.castShadow = true;
      for (let i = -4; i <= 4; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.9), mats.darkCastIron);
        fin.position.set(-0.08 + i * 0.1, 0.54, 0);
        group.add(fin);
      }
      const rotG = new THREE.Group();
      rotG.position.set(0.48, 0.54, 0);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.38, 16), mats.brushedSteel);
      shaft.rotation.z = Math.PI / 2;
      const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 20), mats.brass);
      pulley.rotation.z = Math.PI / 2;
      pulley.position.x = 0.12;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.38, 0.06), mats.yellowHolster);
      bar.position.x = 0.12;
      rotG.add(shaft, pulley, bar);
      rotor = rotG;
      group.add(housing, rotG);
      break;
    }

    case 'water_pump': {
      group.add(makeBaseBoard(1.45, 0.1, 1.15, mats.darkCastIron));
      const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.65, 20), mats.glossyBluePlastic);
      motor.rotation.z = Math.PI / 2;
      motor.position.set(-0.22, 0.4, -0.1);
      const volute = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 24), mats.darkCastIron);
      volute.rotation.z = Math.PI / 2;
      volute.position.set(0.25, 0.4, -0.1);

      // Transparent water sight pipe + animated water droplets
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.72, 18), mats.waterClear);
      pipe.position.set(0.25, 0.78, -0.1);
      pipe.renderOrder = 5;

      const droplets: THREE.Object3D[] = [];
      for (let i = 0; i < 4; i++) {
        const drop = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 8, 16), mats.waterClear);
        drop.rotation.x = Math.PI / 2;
        drop.position.set(0.25, 0.48 + i * 0.16, -0.1);
        droplets.push(drop);
        group.add(drop);
      }
      waterDroplets = droplets;

      const impGroup = new THREE.Group();
      impGroup.position.set(0.4, 0.4, -0.1);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.08), mats.brass);
      impGroup.add(blade);
      rotor = impGroup;
      group.add(motor, volute, pipe, impGroup);
      break;
    }

    case 'air_cooler': {
      group.add(makeBaseBoard(1.45, 0.1, 1.18, mats.darkCastIron));
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.92, 0.78), mats.brushedSteel);
      box.position.set(0, 0.56, -0.1);
      box.castShadow = true;
      const cutout = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.82, 24), mats.matteBlackPlastic);
      cutout.rotation.x = Math.PI / 2;
      cutout.position.set(0, 0.56, -0.1);

      const fanG = new THREE.Group();
      fanG.position.set(0, 0.56, 0.25);
      for (let i = 0; i < 6; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.02), mats.glossyBluePlastic);
        const a = (i / 6) * Math.PI * 2;
        b.position.set(Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0);
        b.rotation.z = a + Math.PI / 2;
        fanG.add(b);
      }
      rotor = fanG;
      group.add(box, cutout, fanG);
      break;
    }

    case 'washing_motor': {
      group.add(makeBaseBoard(1.35, 0.1, 1.18, mats.darkCastIron));
      const frame = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.62, 20), mats.brushedSteel);
      frame.rotation.x = Math.PI / 2;
      frame.position.set(0, 0.46, -0.12);
      const coils = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.26, 20), mats.copper);
      coils.rotation.x = Math.PI / 2;
      coils.position.set(0, 0.46, -0.12);

      const pulleyG = new THREE.Group();
      pulleyG.position.set(0, 0.46, 0.26);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 24), mats.darkCastIron);
      wheel.rotation.x = Math.PI / 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.1), mats.yellowHolster);
      pulleyG.add(wheel, spoke);
      rotor = pulleyG;
      group.add(frame, coils, pulleyG);
      break;
    }

    case 'transformer': {
      group.add(makeBaseBoard(1.5, 0.1, 1.0, mats.darkCastIron));
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.66, 0.56), mats.brushedSteel);
      core.position.y = 0.43;
      core.castShadow = true;
      const priCoil = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.48, 0.72), mats.copper);
      priCoil.position.set(-0.24, 0.43, 0);
      const secCoil = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.48, 0.72), mats.copper);
      secCoil.position.set(0.24, 0.43, 0);
      group.add(core, priCoil, secCoil);
      break;
    }

    case 'inverter': {
      group.add(makeBaseBoard(1.56, 0.08, 1.0, mats.darkCastIron));
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.44, 0.8), mats.glossyBluePlastic);
      body.position.y = 0.3;
      body.castShadow = true;
      for (let i = -3; i <= 3; i++) {
        const sink = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.48, 0.84), mats.brushedSteel);
        sink.position.set(i * 0.14, 0.3, 0);
        group.add(sink);
      }
      const ledMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.2 });
      glowMats.push(ledMat);
      localDisposables.push(ledMat);
      const ind = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.05, 0.08), ledMat);
      ind.position.set(0, 0.54, 0.28);
      group.add(body, ind);
      break;
    }

    case 'electric_drill': {
      group.add(makeBaseBoard(1.25, 0.08, 1.0, mats.matteBlackPlastic));
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.45, 0.24), mats.matteBlackPlastic);
      grip.position.set(-0.15, 0.3, -0.05);
      grip.rotation.z = -0.15;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.7, 20), mats.yellowHolster);
      body.rotation.z = Math.PI / 2;
      body.position.set(-0.05, 0.62, -0.05);
      body.castShadow = true;

      const chuckG = new THREE.Group();
      chuckG.position.set(0.38, 0.62, -0.05);
      const chuck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.22, 16), mats.darkCastIron);
      chuck.rotation.z = Math.PI / 2;
      const bit = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.45, 8), mats.brushedSteel);
      bit.rotation.z = -Math.PI / 2;
      bit.position.x = 0.3;
      const flute = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.03), mats.brushedSteel);
      flute.position.x = 0.22;
      chuckG.add(chuck, bit, flute);
      rotor = chuckG;
      group.add(grip, body, chuckG);
      break;
    }

    case 'crane_motor': {
      group.add(makeBaseBoard(1.45, 0.1, 1.2, mats.darkCastIron));
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.95, 0.22), mats.yellowHolster);
      tower.position.set(-0.35, 0.56, -0.12);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.18), mats.yellowHolster);
      boom.position.set(0.05, 1.02, -0.12);
      const drumG = new THREE.Group();
      drumG.position.set(-0.35, 0.45, 0.1);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.28, 16), mats.copper);
      drum.rotation.x = Math.PI / 2;
      drumG.add(drum);
      rotor = drumG;

      const hookG = new THREE.Group();
      hookG.position.set(0.42, 0.72, -0.12);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), mats.brushedSteel);
      cable.position.y = 0.15;
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 16, Math.PI * 1.4), mats.glossyRedPlastic);
      hook.position.y = -0.12;
      hookG.add(cable, hook);
      craneHook = hookG;

      group.add(tower, boom, drumG, hookG);
      break;
    }

    // --- METERS & TOOLS ---
    case 'voltmeter':
    case 'ammeter':
    case 'multimeter':
    case 'oscilloscope': {
      const isDmm = comp.type === 'multimeter';
      const isScope = comp.type === 'oscilloscope';
      const baseMat = isDmm ? mats.yellowHolster : isScope ? mats.ceramicWhite : mats.darkCastIron;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(isScope ? 1.45 : 1.05, isScope ? 0.88 : 0.65, isScope ? 1.0 : 0.85),
        baseMat
      );
      body.position.y = isScope ? 0.44 : 0.325;
      body.castShadow = true;

      const screen = attachDisplay(isScope ? 1.12 : 0.82, isScope ? 0.56 : 0.4, isScope ? 320 : 256, isScope ? 180 : 128);
      screen.position.set(0, isScope ? 0.52 : 0.38, isScope ? 0.51 : 0.435);

      group.add(body, screen);
      break;
    }

    case 'breadboard': {
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.16, 1.15), mats.ceramicWhite);
      board.position.y = 0.08;
      board.castShadow = true;
      const redLine = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.01, 0.03), mats.glossyRedPlastic);
      redLine.position.set(0, 0.165, -0.36);
      const blueLine = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.01, 0.03), mats.glossyBluePlastic);
      blueLine.position.set(0, 0.165, 0.36);
      const trench = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.02, 0.08), mats.matteBlackPlastic);
      trench.position.set(0, 0.16, 0);
      group.add(board, redLine, blueLine, trench);
      break;
    }

    case 'pcb_board': {
      const fr4 = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.1, 1.25), mats.pcbGreen);
      fr4.position.y = 0.05;
      fr4.castShadow = true;
      const bus1 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.02, 0.08), mats.copper);
      bus1.position.set(0, 0.11, -0.5);
      const bus2 = bus1.clone();
      bus2.position.set(0, 0.11, 0.5);
      group.add(fr4, bus1, bus2);
      break;
    }

    case 'soldering_iron': {
      group.add(makeBaseBoard(1.3, 0.1, 0.9, mats.darkCastIron));
      const holder = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 10, 20), mats.brushedSteel);
      holder.position.set(-0.15, 0.34, 0);
      holder.rotation.y = 0.6;
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.58, 16), mats.glossyBluePlastic);
      handle.rotation.z = -1.1;
      handle.position.set(-0.25, 0.36, 0);
      const tipMat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        emissive: 0xff5400,
        emissiveIntensity: 0.0,
        metalness: 0.8,
        roughness: 0.32,
      });
      glowMats.push(tipMat);
      localDisposables.push(tipMat);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.42, 12), tipMat);
      tip.rotation.z = -2.67;
      tip.position.set(0.22, 0.16, 0);
      group.add(holder, handle, tip);
      break;
    }
  }

  // Add Pins
  for (const pin of def.pins) {
    const { group: pinGroup, visual } = createPinPost(comp.id, pin, mats);
    group.add(pinGroup);
    pinVisuals.set(pin.id, visual);
  }

  // Selection Halo Ring on ESD Mat
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.88, 0.98, 32),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.015;
  group.add(selectionRing);

  // Invisible HitBox for fast raycasting
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.9, 1.3),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.y = 0.45;
  hitBox.userData = { isComponentHitBox: true, compId: comp.id };
  group.add(hitBox);

  return {
    group,
    pinVisuals,
    hitBox,
    selectionRing,
    rotor,
    lever,
    plunger,
    knob,
    craneHook,
    waterDroplets,
    glowMats,
    light,
    displayCanvas,
    displayTex,
    resistorBodyMat,
    lastResistorOhms: comp.resistance,
    lastDisplayTime: -1,
    dispose: () => {
      for (const d of localDisposables) d.dispose();
    },
  };
}

export function updateComponentVisual(
  vis: BuiltComponentVisual,
  comp: ComponentInstance,
  simOut: ComponentSimOutput | undefined,
  dt: number,
  elapsed: number,
  mats: SharedLabMaterials
) {
  vis.group.position.set(comp.x, 0, comp.z);
  vis.group.rotation.y = comp.rotationY;

  const active = Boolean(simOut?.active) && !comp.burned;
  const intensity = simOut?.intensity ?? 0;
  const dir = simOut?.direction ?? 0;
  const rpm = simOut?.rpm ?? 0;

  // Vibration motor subtle physical shake
  if (comp.type === 'vibration_motor' && active) {
    vis.group.position.x += Math.sin(elapsed * 55) * 0.018;
    vis.group.position.z += Math.cos(elapsed * 49) * 0.018;
  }

  // Spin rotors/fans/shafts/drills
  if (vis.rotor) {
    if (comp.type === 'buzzer') {
      vis.rotor.position.y = active ? 0.34 + Math.sin(elapsed * 75) * 0.012 : 0.34;
    } else if (rpm > 0) {
      const radPerSec = Math.min(28, (rpm / 60) * 0.6 + 4.5);
      const axis =
        comp.type === 'dc_fan' ||
        comp.type === 'dc_motor' ||
        comp.type === 'air_cooler' ||
        comp.type === 'washing_motor' ||
        comp.type === 'vibration_motor' ||
        comp.type === 'crane_motor'
          ? 'z'
          : 'x';
      vis.rotor.rotation[axis] += radPerSec * (dir || 1) * dt;
    }
  }

  // Water pump droplets animation
  if (vis.waterDroplets) {
    for (let i = 0; i < vis.waterDroplets.length; i++) {
      const d = vis.waterDroplets[i];
      d.visible = active;
      if (active) {
        const phase = ((elapsed * 1.8 * (dir || 1) + i * 0.25) % 1 + 1) % 1;
        d.position.y = 0.45 + phase * 0.65;
      }
    }
  }

  // Crane hoist hook raise/lower
  if (vis.craneHook) {
    const targetY = active ? (dir >= 0 ? 0.88 : 0.46) : 0.72;
    vis.craneHook.position.y = THREE.MathUtils.damp(vis.craneHook.position.y, targetY, 4.5, dt);
  }

  // Switches & Push Button mechanical animation
  if (vis.lever) {
    if (comp.type === 'switch_spst' || comp.type === 'switch_spdt') {
      const targetAngle = comp.switchOn ? -0.48 : 0.48;
      vis.lever.rotation.z = THREE.MathUtils.damp(vis.lever.rotation.z, targetAngle, 14, dt);
    } else if (comp.type === 'switch_dpdt') {
      const targetAngle = comp.dpdtState ? 0.52 : -0.52;
      vis.lever.rotation.z = THREE.MathUtils.damp(vis.lever.rotation.z, targetAngle, 14, dt);
    } else if (comp.type === 'relay_module') {
      const targetY = simOut?.relayEnergized ? 0.43 : 0.48;
      vis.lever.position.y = THREE.MathUtils.damp(vis.lever.position.y, targetY, 18, dt);
    } else if (comp.type === 'joystick') {
      const tilt = (comp.potPosition - 0.5) * 0.75;
      vis.lever.rotation.z = THREE.MathUtils.damp(vis.lever.rotation.z, -tilt, 12, dt);
    }
  }

  if (vis.plunger) {
    const targetY = comp.pressed || comp.switchOn ? 0.25 : 0.32;
    vis.plunger.position.y = THREE.MathUtils.damp(vis.plunger.position.y, targetY, 18, dt);
  }

  if (vis.knob) {
    const targetRot = (comp.potPosition - 0.5) * -Math.PI * 1.5;
    vis.knob.rotation.y = THREE.MathUtils.damp(vis.knob.rotation.y, targetRot, 12, dt);
  }

  // Glow & PointLight for LED, Bulb, Heater, Soldering Iron
  for (const gm of vis.glowMats) {
    if (comp.burned) {
      gm.emissiveIntensity = 0;
      gm.color.setHex(0x1e293b);
    } else if (comp.type === 'led') {
      const c = new THREE.Color(comp.color || '#ef4444');
      gm.color.copy(c);
      gm.emissive.copy(c);
      gm.emissiveIntensity = active ? Math.min(4.2, 0.8 + intensity * 2.4) : 0.12;
    } else if (comp.type === 'bulb') {
      gm.emissiveIntensity = active ? Math.min(5.0, 0.6 + intensity * 3.0) : 0.05;
    } else if (comp.type === 'heater_coil' || comp.type === 'soldering_iron') {
      gm.emissiveIntensity = active ? Math.min(3.8, 0.5 + intensity * 1.8) : 0;
    } else {
      gm.emissiveIntensity = active ? 1.2 : 0.2;
    }
  }

  if (vis.light) {
    if (comp.type === 'led') {
      vis.light.color.set(comp.color || '#ef4444');
      vis.light.intensity = active ? Math.min(2.6, 0.4 + intensity * 1.6) : 0;
    } else {
      vis.light.intensity = active ? Math.min(3.5, 0.5 + intensity * 1.8) : 0;
    }
  }

  // Update dynamic resistor color bands if resistance changed
  if (vis.resistorBodyMat && vis.lastResistorOhms !== comp.resistance) {
    vis.lastResistorOhms = comp.resistance;
    const oldMap = vis.resistorBodyMat.map;
    vis.resistorBodyMat.map = createResistorTexture(comp.resistance, mats.maxAnisotropy);
    vis.resistorBodyMat.needsUpdate = true;
    oldMap?.dispose();
  }

  // Update 3D Meter Canvas displays at ~12Hz
  if (vis.displayCanvas && vis.displayTex) {
    if (vis.lastDisplayTime === undefined || elapsed - vis.lastDisplayTime > 0.08) {
      vis.lastDisplayTime = elapsed;
      const v =
        comp.type === 'dc_supply'
          ? comp.voltage
          : simOut?.voltageDrop ?? 0;
      const cur = simOut?.current ?? 0;
      drawMeterDisplay(
        vis.displayCanvas,
        comp.type as 'voltmeter' | 'ammeter' | 'multimeter' | 'dc_supply' | 'oscilloscope',
        v,
        cur,
        Boolean(simOut?.isAC),
        elapsed,
        Boolean(simOut?.active)
      );
      vis.displayTex.needsUpdate = true;
    }
  }
}
