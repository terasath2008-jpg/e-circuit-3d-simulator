import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { COMPONENT_CATALOG, WIRE_COLORS } from '../data/componentCatalog';
import {
  buildComponentVisual,
  createSharedMaterials,
  updateComponentVisual,
  type BuiltComponentVisual,
  type SharedLabMaterials,
} from './componentMeshes';
import { LabParticleSystem } from './particleSystem';
import { createEsdMatTexture } from './proceduralTextures';
import type {
  CircuitSimulationResult,
  ComponentInstance,
  ComponentTypeId,
  GameScreenState,
  WireColorId,
  WireInstance,
} from '../types/circuit';

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecMid = new THREE.Vector3();
const _axisY = new THREE.Vector3(0, 1, 0);
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

// Wires run as neat right-angle lines close to the bench top. Each wire gets its own
// small sideways offset (a "lane") so parallel runs do not sit on top of each other.
const WIRE_ROUTE_Y = 0.09;
const WIRE_LANE_GAP = 0.09;
const WIRE_CORNER_RADIUS = 0.14;
const WIRE_TUBE_SEGMENTS = 48;

/** Drops repeated points and rounds each right-angle corner with a short chamfer. */
function softenWireCorners(points: THREE.Vector3[]): THREE.Vector3[] {
  const clean: THREE.Vector3[] = [];
  for (const p of points) {
    if (clean.length === 0 || clean[clean.length - 1].distanceTo(p) > 1e-4) clean.push(p);
  }
  if (clean.length < 3) return clean;
  const out: THREE.Vector3[] = [clean[0]];
  for (let i = 1; i < clean.length - 1; i++) {
    const prev = clean[i - 1];
    const corner = clean[i];
    const next = clean[i + 1];
    const inLen = prev.distanceTo(corner);
    const outLen = corner.distanceTo(next);
    const r = Math.min(WIRE_CORNER_RADIUS, inLen / 2, outLen / 2);
    if (r < 1e-3) {
      out.push(corner);
    } else {
      out.push(corner.clone().lerp(prev, r / inLen), corner.clone().lerp(next, r / outLen));
    }
  }
  out.push(clean[clean.length - 1]);
  return out;
}

export interface WorkbenchCallbacks {
  onSelectComponent: (compId: string | null) => void;
  onMoveComponent: (compId: string, x: number, z: number) => void;
  onPlaceFromToolbox: (type: ComponentTypeId, x: number, z: number) => void;
  onConnectPins: (fromCompId: string, fromPinId: string, toCompId: string, toPinId: string) => void;
  onDeleteWire: (wireId: string) => void;
  onDeleteComponent: (compId: string) => void;
  onToggleInteractive: (compId: string) => void;
  onHoverPin: (info: { label: string; polarity?: string; x: number; y: number } | null) => void;
  onErrorNotice?: (msg: string) => void;
}

interface WireVisualRecord {
  wire: WireInstance;
  mesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  material: THREE.MeshStandardMaterial;
  lastKey: string;
}

export class WorkbenchEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: WorkbenchCallbacks;

  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly composer: EffectComposer | null = null;
  private readonly bloomPass: UnrealBloomPass | null = null;
  private readonly mats: SharedLabMaterials;
  private readonly particles: LabParticleSystem;
  private readonly clock = new THREE.Clock();

  private readonly workbenchPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();

  private compVisuals = new Map<string, BuiltComponentVisual>();
  private wireVisuals = new Map<string, WireVisualRecord>();
  private previewWireMesh: THREE.Mesh | null = null;

  // Live synced state refs
  private components: ComponentInstance[] = [];
  private wires: WireInstance[] = [];
  private simResult: CircuitSimulationResult | null = null;
  private selectedId: string | null = null;
  private screenState: GameScreenState = 'title';
  private pendingPlaceType: ComponentTypeId | null = null;
  private activeWireColor: WireColorId = 'red';
  private gridSnap = true;
  private wiresHidden = false;

  // Interactive gesture state
  private draggingCompId: string | null = null;
  private dragOffset = new THREE.Vector3();
  private wiringFrom: { compId: string; pinId: string; worldPos: THREE.Vector3 } | null = null;
  private hoveredPinKey: string | null = null;
  private pointerDownPos = { x: 0, y: 0 };
  private isPointerDown = false;

  // Juice / camera shake
  private cameraTrauma = 0;
  private cameraGoalPos: THREE.Vector3 | null = null;
  private cameraGoalTarget: THREE.Vector3 | null = null;
  private lastShortSparkTime = -10;
  private lastSmokeEmitTime = -10;

  // Loop / lifecycle
  private frameId = 0;
  private disposed = false;
  private elapsed = 0;
  private resizeObserver: ResizeObserver;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(container: HTMLElement, callbacks: WorkbenchCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b14);
    this.scene.fog = new THREE.FogExp2(0x070b14, 0.015);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 1.0;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 200);
    this.camera.position.set(0, 11.5, 13.5);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.08;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 42;
    this.controls.target.set(0, 0.2, 0);
    this.controls.addEventListener('start', () => {
      this.cameraGoalPos = null;
      this.cameraGoalTarget = null;
    });

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.2,
        0.35,
        0.9
      );
      this.composer.addPass(this.bloomPass);
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.mats = createSharedMaterials(this.isSoftwareGl, maxAniso);

    this.setupLighting();
    this.buildLabEnvironment(maxAniso);

    this.particles = new LabParticleSystem();
    this.scene.add(this.particles.group);

    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.frameId = requestAnimationFrame(this.tick);
  }

  private setupLighting() {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.6);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1e0, 2.2);
    key.position.set(10, 18, 11);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -16;
    key.shadow.camera.right = 16;
    key.shadow.camera.top = 14;
    key.shadow.camera.bottom = -14;
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 45;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rim.position.set(-14, 10, -12);
    this.scene.add(rim);

    const fill = new THREE.DirectionalLight(0xe2e8f0, 0.8);
    fill.position.set(-12, 9, 14);
    this.scene.add(fill);
  }

  private buildLabEnvironment(maxAniso: number) {
    // 1. Massive Oak/Walnut Workbench Table (42 x 28 meters virtual lab scale)
    const loader = new THREE.TextureLoader();
    const woodTex = loader.load('/src/assets/images/workbench_wood_1796887176946.jpg');
    woodTex.colorSpace = THREE.SRGBColorSpace;
    woodTex.wrapS = THREE.RepeatWrapping;
    woodTex.wrapT = THREE.RepeatWrapping;
    woodTex.repeat.set(6, 4);
    woodTex.anisotropy = maxAniso;
    this.disposables.push(woodTex);

    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: woodTex,
      roughness: 0.42,
      metalness: 0.05,
    });
    const tableGeo = new THREE.BoxGeometry(44, 0.8, 28);
    const tableMesh = new THREE.Mesh(tableGeo, woodMat);
    tableMesh.position.y = -0.45;
    tableMesh.receiveShadow = true;
    this.scene.add(tableMesh);
    this.disposables.push(woodMat, tableGeo);

    // Anodized Aluminum Edge Bezel Trim around Workbench
    const trimGeo = new THREE.BoxGeometry(44.4, 0.88, 28.4);
    const trimMesh = new THREE.Mesh(trimGeo, this.mats.darkCastIron);
    trimMesh.position.y = -0.5;
    this.scene.add(trimMesh);
    this.disposables.push(trimGeo);

    // 2. Massive ESD Precision Grid Mat on top of wood table
    const esd = createEsdMatTexture(maxAniso);
    const esdMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: esd.map,
      roughnessMap: esd.roughnessMap,
      roughness: 0.75,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const esdGeo = new THREE.BoxGeometry(36, 0.04, 22);
    const esdMesh = new THREE.Mesh(esdGeo, esdMat);
    esdMesh.position.y = -0.025;
    esdMesh.receiveShadow = true;
    this.scene.add(esdMesh);
    this.disposables.push(esd.map, esd.roughnessMap, esdMat, esdGeo);

    // 3. Background Studio Bench Shelf & Overhead Studio Light Rig (for depth & landmarks)
    const backRailGeo = new THREE.BoxGeometry(44, 1.4, 0.45);
    const backRail = new THREE.Mesh(backRailGeo, this.mats.darkCastIron);
    backRail.position.set(0, 0.7, -14.2);
    this.scene.add(backRail);
    this.disposables.push(backRailGeo);

    // Subtle glowing studio light bar overhead
    const lampBarGeo = new THREE.BoxGeometry(22, 0.16, 0.35);
    const lampBarMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.35,
    });
    const lampBar = new THREE.Mesh(lampBarGeo, lampBarMat);
    lampBar.position.set(0, 7.2, -13.6);
    this.scene.add(lampBar);
    this.disposables.push(lampBarGeo, lampBarMat);
  }

  public syncState(params: {
    components: ComponentInstance[];
    wires: WireInstance[];
    simResult: CircuitSimulationResult;
    selectedId: string | null;
    screenState: GameScreenState;
    pendingPlaceType: ComponentTypeId | null;
    activeWireColor: WireColorId;
    gridSnap: boolean;
    wiresHidden: boolean;
  }) {
    this.components = params.components;
    this.wires = params.wires;
    this.simResult = params.simResult;
    this.selectedId = params.selectedId;
    this.screenState = params.screenState;
    this.pendingPlaceType = params.pendingPlaceType;
    this.activeWireColor = params.activeWireColor;
    this.gridSnap = params.gridSnap;
    this.wiresHidden = params.wiresHidden;

    // Trigger juice on newly burned components
    if (params.simResult.newlyBurnedIds.length > 0) {
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.65);
      for (const bid of params.simResult.newlyBurnedIds) {
        const comp = this.components.find((c) => c.id === bid);
        if (comp) this.particles.emitSparks(comp.x, 0.35, comp.z, 28);
      }
    }
    if (params.simResult.shortCircuit && this.cameraTrauma < 0.2) {
      this.cameraTrauma = 0.45;
    }

    this.reconcileComponents();
    this.reconcileWires();
    if (this.previewWireMesh) this.previewWireMesh.visible = !this.wiresHidden;
  }

  private reconcileComponents() {
    const activeIds = new Set(this.components.map((c) => c.id));

    for (const [id, vis] of this.compVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        vis.dispose();
        this.compVisuals.delete(id);
      }
    }

    for (const comp of this.components) {
      let vis = this.compVisuals.get(comp.id);
      if (!vis) {
        vis = buildComponentVisual(comp, this.mats);
        this.scene.add(vis.group);
        this.compVisuals.set(comp.id, vis);
      }
      // Update selection halo opacity
      const selMat = vis.selectionRing.material as THREE.MeshBasicMaterial;
      if (comp.burned) {
        selMat.color.setHex(0xef4444);
        selMat.opacity = 0.75;
      } else if (comp.id === this.selectedId) {
        selMat.color.setHex(0x38bdf8);
        selMat.opacity = 0.9;
      } else {
        selMat.opacity = 0;
      }
    }
  }

  private getPinWorldPosition(compId: string, pinId: string, out = new THREE.Vector3()): THREE.Vector3 {
    const comp = this.components.find((c) => c.id === compId);
    if (!comp) return out.set(0, 0.2, 0);
    const def = COMPONENT_CATALOG[comp.type];
    const pin = def.pins.find((p) => p.id === pinId) ?? def.pins[0];
    if (!pin) return out.set(comp.x, 0.2, comp.z);
    out.set(pin.offset[0], pin.offset[1] + 0.08, pin.offset[2]);
    out.applyAxisAngle(_axisY, comp.rotationY);
    out.x += comp.x;
    out.z += comp.z;
    return out;
  }

  /** Right-angle route between two pins. `lane` spreads parallel runs apart (render only). */
  private createWireCurve(pA: THREE.Vector3, pB: THREE.Vector3, lane = 2): THREE.CatmullRomCurve3 {
    const xMid = (pA.x + pB.x) / 2 + ((lane % 5) - 2) * WIRE_LANE_GAP;
    const rowOffset = (Math.floor(lane / 5) % 5) - 2;
    const zA = pA.z + rowOffset * WIRE_LANE_GAP;
    const zB = pB.z + rowOffset * WIRE_LANE_GAP;
    const pts = [
      pA.clone(),
      new THREE.Vector3(pA.x, WIRE_ROUTE_Y, pA.z),
      new THREE.Vector3(pA.x, WIRE_ROUTE_Y, zA),
      new THREE.Vector3(xMid, WIRE_ROUTE_Y, zA),
      new THREE.Vector3(xMid, WIRE_ROUTE_Y, zB),
      new THREE.Vector3(pB.x, WIRE_ROUTE_Y, zB),
      new THREE.Vector3(pB.x, WIRE_ROUTE_Y, pB.z),
      pB.clone(),
    ];
    return new THREE.CatmullRomCurve3(softenWireCorners(pts), false, 'centripetal');
  }

  private reconcileWires() {
    const activeWireIds = new Set(this.wires.map((w) => w.id));

    for (const [id, rec] of this.wireVisuals.entries()) {
      if (!activeWireIds.has(id)) {
        this.scene.remove(rec.mesh);
        rec.mesh.geometry.dispose();
        rec.material.dispose();
        this.wireVisuals.delete(id);
      }
    }

    for (const [lane, w] of this.wires.entries()) {
      const pA = this.getPinWorldPosition(w.fromCompId, w.fromPinId, _vecA);
      const pB = this.getPinWorldPosition(w.toCompId, w.toPinId, _vecB);
      const geoKey = `${pA.x.toFixed(2)},${pA.z.toFixed(2)}->${pB.x.toFixed(2)},${pB.z.toFixed(2)}#${lane}`;
      const colorInfo = WIRE_COLORS.find((c) => c.id === w.color) ?? WIRE_COLORS[0];

      let rec = this.wireVisuals.get(w.id);
      if (!rec) {
        const curve = this.createWireCurve(pA, pB, lane);
        const geo = new THREE.TubeGeometry(curve, WIRE_TUBE_SEGMENTS, 0.036, 8, false);
        const mat = new THREE.MeshStandardMaterial({
          color: colorInfo.hex,
          roughness: 0.4,
          metalness: 0.15,
          emissive: 0x000000,
          emissiveIntensity: 0,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.userData = { isWire: true, wireId: w.id };
        this.scene.add(mesh);
        rec = { wire: w, mesh, curve, material: mat, lastKey: geoKey };
        this.wireVisuals.set(w.id, rec);
      } else if (rec.lastKey !== geoKey) {
        rec.curve = this.createWireCurve(pA, pB, lane);
        rec.mesh.geometry.dispose();
        rec.mesh.geometry = new THREE.TubeGeometry(rec.curve, WIRE_TUBE_SEGMENTS, 0.036, 8, false);
        rec.lastKey = geoKey;
      }
      rec.mesh.visible = !this.wiresHidden;

      // Wire glow / short-circuit red warning highlight
      const simW = this.simResult?.wires[w.id];
      if (simW?.isShorted && this.simResult?.masterPowerOn) {
        rec.material.color.setHex(0xff1e1e);
        rec.material.emissive.setHex(0xff0000);
        rec.material.emissiveIntensity = 2.4;
      } else if (simW && Math.abs(simW.current) > 0.002 && this.simResult?.masterPowerOn) {
        rec.material.color.set(colorInfo.hex);
        rec.material.emissive.setHex(0xff8c00);
        rec.material.emissiveIntensity = Math.min(1.6, 0.35 + Math.abs(simW.current) * 0.45);
      } else {
        rec.material.color.set(colorInfo.hex);
        rec.material.emissive.setHex(0x000000);
        rec.material.emissiveIntensity = 0;
      }
    }
  }

  public snapCoord(v: number): number {
    return this.gridSnap ? Math.round(v * 2) / 2 : v;
  }

  public screenToWorkbench(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const out = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(this.workbenchPlane, out);
    if (!hit) return null;
    out.x = THREE.MathUtils.clamp(out.x, -16, 16);
    out.z = THREE.MathUtils.clamp(out.z, -9.5, 9.5);
    return out;
  }

  public setCameraPreset(preset: 'iso' | 'top' | 'front' | 'reset') {
    if (preset === 'top') {
      this.cameraGoalPos = new THREE.Vector3(0, 17.5, 0.5);
      this.cameraGoalTarget = new THREE.Vector3(0, 0, 0);
    } else if (preset === 'front') {
      this.cameraGoalPos = new THREE.Vector3(0, 5.5, 13.5);
      this.cameraGoalTarget = new THREE.Vector3(0, 0.3, 0);
    } else {
      this.cameraGoalPos = new THREE.Vector3(0, 11.5, 13.5);
      this.cameraGoalTarget = new THREE.Vector3(0, 0.2, 0);
    }
  }

  private getRaycastTargets(): THREE.Object3D[] {
    const targets: THREE.Object3D[] = [];
    for (const vis of this.compVisuals.values()) {
      for (const pv of vis.pinVisuals.values()) targets.push(pv.mesh);
      targets.push(vis.hitBox);
    }
    if (!this.wiresHidden) {
      for (const w of this.wireVisuals.values()) {
        targets.push(w.mesh);
      }
    }
    return targets;
  }

  private updatePinHighlights(hoveredKey: string | null) {
    for (const [compId, vis] of this.compVisuals.entries()) {
      for (const [pinId, pv] of vis.pinVisuals.entries()) {
        const key = `${compId}::${pinId}`;
        const mat = pv.ring.material as THREE.MeshBasicMaterial;
        if (this.wiringFrom) {
          if (this.wiringFrom.compId === compId && this.wiringFrom.pinId === pinId) {
            mat.color.setHex(0x38bdf8);
            mat.opacity = 0.95;
          } else if (this.wiringFrom.compId === compId) {
            // Same component warning
            mat.color.setHex(key === hoveredKey ? 0xef4444 : 0x64748b);
            mat.opacity = key === hoveredKey ? 0.9 : 0.25;
          } else {
            mat.color.setHex(key === hoveredKey ? 0x22c55e : 0x4ade80);
            mat.opacity = key === hoveredKey ? 1.0 : 0.45;
          }
        } else if (key === hoveredKey) {
          mat.color.setHex(0x22c55e);
          mat.opacity = 0.95;
        } else {
          mat.opacity = 0.0;
        }
      }
    }
  }

  private updatePreviewWire(targetPoint: THREE.Vector3) {
    if (!this.wiringFrom) {
      if (this.previewWireMesh) {
        this.scene.remove(this.previewWireMesh);
        this.previewWireMesh.geometry.dispose();
        (this.previewWireMesh.material as THREE.Material).dispose();
        this.previewWireMesh = null;
      }
      return;
    }
    const curve = this.createWireCurve(this.wiringFrom.worldPos, targetPoint);
    const geo = new THREE.TubeGeometry(curve, 20, 0.035, 8, false);
    if (this.previewWireMesh) this.previewWireMesh.visible = !this.wiresHidden;
    const colorInfo = WIRE_COLORS.find((c) => c.id === this.activeWireColor) ?? WIRE_COLORS[0];
    if (!this.previewWireMesh) {
      const mat = new THREE.MeshStandardMaterial({
        color: colorInfo.hex,
        emissive: colorInfo.hex,
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.78,
      });
      this.previewWireMesh = new THREE.Mesh(geo, mat);
      this.previewWireMesh.visible = !this.wiresHidden;
      this.scene.add(this.previewWireMesh);
    } else {
      this.previewWireMesh.geometry.dispose();
      this.previewWireMesh.geometry = geo;
      const mat = this.previewWireMesh.material as THREE.MeshStandardMaterial;
      mat.color.set(colorInfo.hex);
      mat.emissive.set(colorInfo.hex);
    }
  }

  private bindEvents() {
    const dom = this.renderer.domElement;

    const updateMouseNDC = (clientX: number, clientY: number) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (this.screenState !== 'playing') return;
      this.isPointerDown = true;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };

      // Right-click deletes hovered wire or component
      if (e.button === 2) {
        updateMouseNDC(e.clientX, e.clientY);
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const hits = this.raycaster.intersectObjects(this.getRaycastTargets(), false);
        if (hits.length > 0) {
          const ud = hits[0].object.userData;
          if (ud.isWire) {
            this.callbacks.onDeleteWire(ud.wireId);
          } else if (ud.isComponentHitBox) {
            this.callbacks.onDeleteComponent(ud.compId);
          }
        }
        this.wiringFrom = null;
        this.updatePreviewWire(_vecA);
        return;
      }

      if (e.button !== 0) return;

      // Pending placement mode from Toolbox
      if (this.pendingPlaceType) {
        const pt = this.screenToWorkbench(e.clientX, e.clientY);
        if (pt) {
          this.callbacks.onPlaceFromToolbox(
            this.pendingPlaceType,
            this.snapCoord(pt.x),
            this.snapCoord(pt.z)
          );
        }
        return;
      }

      updateMouseNDC(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.getRaycastTargets(), false);

      if (hits.length > 0) {
        const pinHit = hits.find((h) => h.object.userData?.isPin);
        const hit = pinHit ?? hits[0];
        const ud = hit.object.userData;

        // Pin clicked -> start or finish wire
        if (ud.isPin) {
          this.controls.enabled = false;
          const pinPos = this.getPinWorldPosition(ud.compId, ud.pinId);
          if (!this.wiringFrom) {
            this.wiringFrom = { compId: ud.compId, pinId: ud.pinId, worldPos: pinPos };
            this.updatePinHighlights(`${ud.compId}::${ud.pinId}`);
            this.updatePreviewWire(pinPos);
          } else {
            if (this.wiringFrom.compId === ud.compId && this.wiringFrom.pinId === ud.pinId) {
              this.wiringFrom = null;
              this.updatePreviewWire(pinPos);
            } else {
              this.callbacks.onConnectPins(
                this.wiringFrom.compId,
                this.wiringFrom.pinId,
                ud.compId,
                ud.pinId
              );
              this.wiringFrom = null;
              this.updatePreviewWire(pinPos);
            }
          }
          return;
        }

        // Component clicked -> select & begin drag
        if (ud.isComponentHitBox) {
          if (this.wiringFrom) {
            this.wiringFrom = null;
            this.updatePreviewWire(_vecA);
          }
          this.controls.enabled = false;
          this.callbacks.onSelectComponent(ud.compId);
          const comp = this.components.find((c) => c.id === ud.compId);
          const floorPt = this.screenToWorkbench(e.clientX, e.clientY);
          if (comp && floorPt) {
            this.draggingCompId = comp.id;
            this.dragOffset.set(comp.x - floorPt.x, 0, comp.z - floorPt.z);
          }
          return;
        }
      } else {
        if (this.wiringFrom) {
          this.wiringFrom = null;
          this.updatePreviewWire(_vecA);
        }
        this.callbacks.onSelectComponent(null);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.screenState !== 'playing') return;

      if (this.draggingCompId && this.isPointerDown) {
        const pt = this.screenToWorkbench(e.clientX, e.clientY);
        if (pt) {
          const nx = this.snapCoord(pt.x + this.dragOffset.x);
          const nz = this.snapCoord(pt.z + this.dragOffset.z);
          this.callbacks.onMoveComponent(this.draggingCompId, nx, nz);
        }
        return;
      }

      if (this.wiringFrom) {
        const pt = this.screenToWorkbench(e.clientX, e.clientY);
        if (pt) {
          pt.y = 0.25;
          this.updatePreviewWire(pt);
        }
      }

      updateMouseNDC(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.getRaycastTargets(), false);
      const pinHit = hits.find((h) => h.object.userData?.isPin);
      if (pinHit) {
        const ud = pinHit.object.userData;
        const k = `${ud.compId}::${ud.pinId}`;
        this.hoveredPinKey = k;
        this.updatePinHighlights(k);
        this.callbacks.onHoverPin({
          label: ud.label,
          polarity: ud.polarity,
          x: e.clientX,
          y: e.clientY,
        });
        dom.style.cursor = 'crosshair';
      } else {
        if (this.hoveredPinKey !== null) {
          this.hoveredPinKey = null;
          this.updatePinHighlights(null);
          this.callbacks.onHoverPin(null);
        }
        const compHit = hits.find((h) => h.object.userData?.isComponentHitBox);
        dom.style.cursor = this.pendingPlaceType ? 'copy' : compHit ? 'grab' : 'default';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      this.isPointerDown = false;
      this.controls.enabled = true;

      const movedDist = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );

      // If dragging a wire and released over another pin -> connect!
      if (this.wiringFrom && movedDist > 12) {
        updateMouseNDC(e.clientX, e.clientY);
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const hits = this.raycaster.intersectObjects(this.getRaycastTargets(), false);
        const pinHit = hits.find((h) => h.object.userData?.isPin);
        if (pinHit) {
          const ud = pinHit.object.userData;
          if (!(ud.compId === this.wiringFrom.compId && ud.pinId === this.wiringFrom.pinId)) {
            this.callbacks.onConnectPins(
              this.wiringFrom.compId,
              this.wiringFrom.pinId,
              ud.compId,
              ud.pinId
            );
            this.wiringFrom = null;
            this.updatePreviewWire(_vecA);
          }
        }
      }

      // If clicked cleanly on a switch/push button without dragging -> toggle in 3D!
      if (this.draggingCompId && movedDist < 6) {
        this.callbacks.onToggleInteractive(this.draggingCompId);
      }

      this.draggingCompId = null;
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('contextmenu', onContextMenu);

    this.disposables.push({
      dispose: () => {
        dom.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        dom.removeEventListener('contextmenu', onContextMenu);
      },
    });
  }

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) this.composer.setSize(width, height);
    if (this.bloomPass) this.bloomPass.resolution.set(width, height);
  }

  private updateCurrentPulses() {
    let idx = 0;
    const maxP = this.particles.maxPulses;
    if (!this.simResult?.masterPowerOn || this.wiresHidden) {
      this.particles.pulseMesh.count = 0;
      return;
    }

    for (const rec of this.wireVisuals.values()) {
      const wOut = this.simResult.wires[rec.wire.id];
      if (!wOut) continue;
      const absI = Math.abs(wOut.current);
      if (absI < 0.002 && !wOut.isShorted) continue;

      const dir = wOut.current >= 0 ? 1 : -1;
      const speed = Math.min(2.2, 0.35 + absI * 0.35);
      const countOnWire = wOut.isShorted ? 5 : 3;

      for (let b = 0; b < countOnWire && idx < maxP; b++) {
        const rawT = (this.elapsed * speed * dir + b / countOnWire) % 1;
        const t = rawT < 0 ? rawT + 1 : rawT;
        rec.curve.getPointAt(t, _vecMid);
        _dummy.position.copy(_vecMid);
        _dummy.scale.setScalar(wOut.isShorted ? 1.45 : 0.95);
        _dummy.updateMatrix();
        this.particles.pulseMesh.setMatrixAt(idx, _dummy.matrix);
        _color.setHex(wOut.isShorted ? 0xff2a2a : wOut.isAC ? 0x38bdf8 : 0xffaa00);
        this.particles.pulseMesh.setColorAt(idx, _color);
        idx++;
      }
    }
    this.particles.pulseMesh.count = idx;
    if (idx > 0) {
      this.particles.pulseMesh.instanceMatrix.needsUpdate = true;
      if (this.particles.pulseMesh.instanceColor) {
        this.particles.pulseMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;

    // Title Screen live smooth orbital flyover framing showcase circuit on right 2/3
    if (this.screenState === 'title') {
      const angle = 0.35 + this.elapsed * 0.18;
      this.camera.position.set(
        Math.sin(angle) * 10.5,
        6.2 + Math.sin(this.elapsed * 0.35) * 0.6,
        Math.cos(angle) * 10.5
      );
      this.camera.lookAt(-1.2, 0.4, 0);
    } else {
      // Smooth camera preset transitions
      if (this.cameraGoalPos && this.cameraGoalTarget) {
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.cameraGoalPos.x, 6, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.cameraGoalPos.y, 6, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.cameraGoalPos.z, 6, dt);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.cameraGoalTarget.x, 6, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.cameraGoalTarget.y, 6, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.cameraGoalTarget.z, 6, dt);
        if (this.camera.position.distanceTo(this.cameraGoalPos) < 0.06) {
          this.cameraGoalPos = null;
          this.cameraGoalTarget = null;
        }
      }
      this.controls.update();
    }

    // Update all component animations & live 3D displays
    for (const comp of this.components) {
      const vis = this.compVisuals.get(comp.id);
      if (vis) {
        updateComponentVisual(
          vis,
          comp,
          this.simResult?.components[comp.id],
          dt,
          this.elapsed,
          this.mats
        );
      }
      // Emit continuous smoke on burned components
      if (comp.burned && this.elapsed - this.lastSmokeEmitTime > 0.28) {
        this.particles.emitSmoke(comp.x, 0.25, comp.z, 1);
      }
    }
    if (this.elapsed - this.lastSmokeEmitTime > 0.28) {
      this.lastSmokeEmitTime = this.elapsed;
    }

    // Periodic short circuit sparks
    if (this.simResult?.shortCircuit && this.simResult.masterPowerOn) {
      if (this.elapsed - this.lastShortSparkTime > 0.45) {
        this.lastShortSparkTime = this.elapsed;
        const src = this.components.find(
          (c) =>
            c.type === 'battery_aa' ||
            c.type === 'battery_car' ||
            c.type === 'dc_supply' ||
            c.type === 'ac_generator'
        );
        if (src) {
          this.particles.emitSparks(src.x, 0.4, src.z, 16);
        }
      }
    }

    // Decaying camera shake (trauma * trauma)
    if (this.cameraTrauma > 0.001) {
      const shake = this.cameraTrauma * this.cameraTrauma * 0.22;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.4);
    }

    this.updateCurrentPulses();
    this.particles.update(dt, this.elapsed);

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    for (const vis of this.compVisuals.values()) vis.dispose();
    for (const rec of this.wireVisuals.values()) {
      rec.mesh.geometry.dispose();
      rec.material.dispose();
    }
    if (this.previewWireMesh) {
      this.previewWireMesh.geometry.dispose();
      (this.previewWireMesh.material as THREE.Material).dispose();
    }
    for (const d of this.disposables) d.dispose();
    this.particles.dispose();
    this.mats.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
