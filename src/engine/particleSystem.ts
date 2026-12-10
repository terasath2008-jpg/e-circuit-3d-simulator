import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
}

const _dummy = new THREE.Object3D();
const _vec = new THREE.Vector3();

/**
 * Zero-GC pooled particle system using THREE.InstancedMesh for sparks, smoke, ambient dust, and current flow beads.
 */
export class LabParticleSystem {
  public readonly group = new THREE.Group();

  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparks: ParticleSlot[];
  private sparkCursor = 0;

  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly smoke: ParticleSlot[];
  private smokeCursor = 0;

  private readonly dustMesh: THREE.InstancedMesh;
  private readonly dust: Array<{ x: number; y: number; z: number; phase: number; speed: number; size: number }>;

  public readonly pulseMesh: THREE.InstancedMesh;
  public readonly maxPulses = 240;

  constructor() {
    // 1. Sparks Pool (160)
    const sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.22);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffb703,
      toneMapped: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, 160);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.count = 160;
    this.sparks = Array.from({ length: 160 }, () => ({
      active: false,
      life: 0,
      maxLife: 1,
      px: 0,
      py: -50,
      pz: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      scale: 0,
    }));

    // 2. Smoke Pool (96)
    const smokeGeo = new THREE.IcosahedronGeometry(0.18, 1);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, 96);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.count = 96;
    this.smoke = Array.from({ length: 96 }, () => ({
      active: false,
      life: 0,
      maxLife: 1,
      px: 0,
      py: -50,
      pz: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      scale: 0,
    }));

    // 3. Ambient Lab Dust (100)
    const dustGeo = new THREE.SphereGeometry(0.025, 6, 6);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, 100);
    this.dustMesh.frustumCulled = false;
    this.dustMesh.count = 100;
    this.dust = Array.from({ length: 100 }, (_, i) => ({
      x: ((Math.sin(i * 17.3) * 0.5 + 0.5) - 0.5) * 26,
      y: 0.5 + (Math.cos(i * 9.7) * 0.5 + 0.5) * 6.5,
      z: ((Math.sin(i * 41.1) * 0.5 + 0.5) - 0.5) * 16,
      phase: i * 0.7,
      speed: 0.15 + (i % 5) * 0.05,
      size: 0.5 + (i % 4) * 0.25,
    }));

    // 4. Current Flow Energy Beads (240)
    const pulseGeo = new THREE.SphereGeometry(0.055, 8, 8);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xff9f1c,
      toneMapped: false,
    });
    this.pulseMesh = new THREE.InstancedMesh(pulseGeo, pulseMat, this.maxPulses);
    this.pulseMesh.frustumCulled = false;
    this.pulseMesh.count = 0;

    // Initialize hidden matrices
    _dummy.scale.set(0, 0, 0);
    _dummy.position.set(0, -50, 0);
    _dummy.updateMatrix();
    for (let i = 0; i < 160; i++) this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    for (let i = 0; i < 96; i++) this.smokeMesh.setMatrixAt(i, _dummy.matrix);
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.smokeMesh.instanceMatrix.needsUpdate = true;

    this.group.add(this.sparkMesh, this.smokeMesh, this.dustMesh, this.pulseMesh);
  }

  public emitSparks(x: number, y: number, z: number, count = 24) {
    for (let i = 0; i < count; i++) {
      const slot = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.0 + Math.random() * 5.2;
      slot.active = true;
      slot.life = 0;
      slot.maxLife = 0.28 + Math.random() * 0.35;
      slot.px = x;
      slot.py = y + 0.25;
      slot.pz = z;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = 2.2 + Math.random() * 4.5;
      slot.vz = Math.sin(angle) * speed;
      slot.scale = 0.7 + Math.random() * 0.9;
    }
  }

  public emitSmoke(x: number, y: number, z: number, count = 2) {
    for (let i = 0; i < count; i++) {
      const slot = this.smoke[this.smokeCursor];
      this.smokeCursor = (this.smokeCursor + 1) % this.smoke.length;
      slot.active = true;
      slot.life = 0;
      slot.maxLife = 1.4 + Math.random() * 0.9;
      slot.px = x + (Math.random() - 0.5) * 0.25;
      slot.py = y + 0.35;
      slot.pz = z + (Math.random() - 0.5) * 0.25;
      slot.vx = (Math.random() - 0.5) * 0.35;
      slot.vy = 0.9 + Math.random() * 0.65;
      slot.vz = (Math.random() - 0.5) * 0.35;
      slot.scale = 0.45 + Math.random() * 0.4;
    }
  }

  public update(dt: number, elapsed: number) {
    // Update Sparks
    let sparkDirty = false;
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.active) continue;
      sparkDirty = true;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        _dummy.scale.set(0, 0, 0);
        _dummy.position.set(0, -50, 0);
        _dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      s.vy -= 14.5 * dt;
      s.px += s.vx * dt;
      s.py += s.vy * dt;
      s.pz += s.vz * dt;
      if (s.py < 0.04) {
        s.py = 0.04;
        s.vy *= -0.42;
        s.vx *= 0.75;
        s.vz *= 0.75;
      }
      const t = 1 - s.life / s.maxLife;
      _dummy.position.set(s.px, s.py, s.pz);
      _vec.set(s.px + s.vx, s.py + s.vy, s.pz + s.vz);
      _dummy.lookAt(_vec);
      _dummy.scale.setScalar(s.scale * t);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (sparkDirty) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }

    // Update Smoke
    let smokeDirty = false;
    for (let i = 0; i < this.smoke.length; i++) {
      const s = this.smoke[i];
      if (!s.active) continue;
      smokeDirty = true;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        _dummy.scale.set(0, 0, 0);
        _dummy.position.set(0, -50, 0);
        _dummy.updateMatrix();
        this.smokeMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      s.px += s.vx * dt;
      s.py += s.vy * dt;
      s.pz += s.vz * dt;
      const p = s.life / s.maxLife;
      const scale = s.scale * (0.6 + p * 1.8) * (1 - p * 0.65);
      _dummy.position.set(s.px, s.py, s.pz);
      _dummy.rotation.set(elapsed * 0.5 + i, elapsed * 0.3, 0);
      _dummy.scale.setScalar(Math.max(0.01, scale));
      _dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (smokeDirty) {
      this.smokeMesh.instanceMatrix.needsUpdate = true;
    }

    // Update Ambient Dust
    for (let i = 0; i < this.dust.length; i++) {
      const d = this.dust[i];
      const y = d.y + Math.sin(elapsed * d.speed + d.phase) * 0.25;
      const x = d.x + Math.cos(elapsed * d.speed * 0.7 + d.phase) * 0.2;
      _dummy.position.set(x, y, d.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(d.size);
      _dummy.updateMatrix();
      this.dustMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.dustMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose() {
    this.sparkMesh.geometry.dispose();
    (this.sparkMesh.material as THREE.Material).dispose();
    this.smokeMesh.geometry.dispose();
    (this.smokeMesh.material as THREE.Material).dispose();
    this.dustMesh.geometry.dispose();
    (this.dustMesh.material as THREE.Material).dispose();
    this.pulseMesh.geometry.dispose();
    (this.pulseMesh.material as THREE.Material).dispose();
  }
}
