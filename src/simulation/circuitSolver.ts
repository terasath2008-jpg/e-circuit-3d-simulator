import { COMPONENT_CATALOG } from '../data/componentCatalog';
import type {
  CircuitSimulationResult,
  ComponentInstance,
  ComponentSimOutput,
  WireInstance,
  WireSimOutput,
} from '../types/circuit';

const POWER_SOURCE_TYPES = new Set([
  'battery_aa',
  'battery_car',
  'dc_supply',
  'ac_generator',
  'solar_panel',
  'power_bank',
]);

function pinKey(compId: string, pinId: string): string {
  return `${compId}::${pinId}`;
}

/**
 * Union-Find Disjoint Set for electrical net merging
 */
class UnionFind {
  private parent = new Map<string, string>();

  add(x: string) {
    if (!this.parent.has(x)) {
      this.parent.set(x, x);
    }
  }

  find(x: string): string {
    this.add(x);
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let cur = x;
    while (cur !== root) {
      const nxt = this.parent.get(cur)!;
      this.parent.set(cur, root);
      cur = nxt;
    }
    return root;
  }

  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent.set(rb, ra);
    }
  }
}

/**
 * Dense Gaussian elimination with partial pivoting for small nodal conductance matrices (N <= 150)
 */
function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  if (n === 0) return [];
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        maxRow = r;
      }
    }
    if (maxRow !== col) {
      const tmp = M[col];
      M[col] = M[maxRow];
      M[maxRow] = tmp;
    }
    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-12) continue;
    for (let j = col; j <= n; j++) {
      M[col][j] /= pivot;
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      if (factor === 0) continue;
      for (let j = col; j <= n; j++) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }
  return M.map((row) => (Number.isFinite(row[n]) ? row[n] : 0));
}

function getLedForwardVoltage(color: string): number {
  const c = color.toLowerCase();
  if (c === '#ef4444' || c === '#eab308' || c === 'red' || c === 'yellow') return 1.8;
  if (c === '#22c55e' || c === 'green') return 2.2;
  return 2.9; // blue, white, rgb
}

interface BranchStamp {
  compId: string;
  pinA: string;
  pinB: string;
  conductance: number;
  sourceVoltage: number; // positive from pinB to pinA: I = G * (Va - Vb - sourceVoltage)
}

/**
 * Pure deterministic circuit physics solver (Modified Nodal Analysis + KCL wire current distribution).
 * Zero Three.js or DOM dependencies so it runs identically in Node unit tests and browser simulation.
 */
export function solveCircuit(
  components: ComponentInstance[],
  wires: WireInstance[],
  masterPowerOn: boolean,
  dt = 0.016,
  globalVoltageOverride?: number,
  globalResistanceScale = 1
): CircuitSimulationResult {
  const uf = new UnionFind();
  const compMap = new Map<string, ComponentInstance>();

  for (const c of components) {
    compMap.set(c.id, c);
    const def = COMPONENT_CATALOG[c.type];
    for (const p of def.pins) {
      uf.add(pinKey(c.id, p.id));
    }
    // Internal static bus connections on breadboard & PCB
    if (c.type === 'breadboard') {
      uf.union(pinKey(c.id, 'rail_pos_a'), pinKey(c.id, 'rail_pos_b'));
      uf.union(pinKey(c.id, 'rail_neg_a'), pinKey(c.id, 'rail_neg_b'));
      uf.union(pinKey(c.id, 'bus_1a'), pinKey(c.id, 'bus_1b'));
      uf.union(pinKey(c.id, 'bus_2a'), pinKey(c.id, 'bus_2b'));
    } else if (c.type === 'pcb_board') {
      uf.union(pinKey(c.id, 'bus_a1'), pinKey(c.id, 'bus_a2'));
      uf.union(pinKey(c.id, 'bus_b1'), pinKey(c.id, 'bus_b2'));
    }
  }

  for (const w of wires) {
    if (compMap.has(w.fromCompId) && compMap.has(w.toCompId)) {
      uf.union(pinKey(w.fromCompId, w.fromPinId), pinKey(w.toCompId, w.toPinId));
    }
  }

  // Assign net indices
  const rootToIdx = new Map<string, number>();
  const getNet = (compId: string, pId: string): number => {
    const r = uf.find(pinKey(compId, pId));
    if (!rootToIdx.has(r)) {
      rootToIdx.set(r, rootToIdx.size);
    }
    return rootToIdx.get(r)!;
  };

  for (const c of components) {
    const def = COMPONENT_CATALOG[c.type];
    for (const p of def.pins) {
      getNet(c.id, p.id);
    }
  }

  const numNets = rootToIdx.size;
  const relayEnergizedMap = new Map<string, boolean>();
  const ledConductingMap = new Map<string, boolean>();

  // Run 4 iterative passes for nonlinear elements (LED diodes, Relays, Inverters)
  let nodeVoltages = new Array<number>(numNets).fill(0);
  let lastBranches: BranchStamp[] = [];

  for (let iter = 0; iter < 4; iter++) {
    const G = Array.from({ length: numNets }, () => new Array<number>(numNets).fill(0));
    const I = new Array<number>(numNets).fill(0);
    const branches: BranchStamp[] = [];

    // Weak leakage to ground reference so disconnected islands never cause singular matrix
    for (let i = 0; i < numNets; i++) {
      G[i][i] += 1e-8;
    }

    // Pin first active power source negative terminal to 0V reference
    let groundedRef = false;
    for (const c of components) {
      if (POWER_SOURCE_TYPES.has(c.type)) {
        const negNet = getNet(c.id, 'neg');
        G[negNet][negNet] += 1e4;
        groundedRef = true;
        break;
      }
    }
    if (!groundedRef && numNets > 0) {
      G[0][0] += 1e4;
    }

    const stampResistor = (
      compId: string,
      pinA: string,
      pinB: string,
      resistance: number
    ) => {
      const a = getNet(compId, pinA);
      const b = getNet(compId, pinB);
      const r = Math.max(0.005, resistance);
      const g = 1 / r;
      if (a !== b) {
        G[a][a] += g;
        G[b][b] += g;
        G[a][b] -= g;
        G[b][a] -= g;
      }
      branches.push({ compId, pinA, pinB, conductance: g, sourceVoltage: 0 });
    };

    const stampVoltageSource = (
      compId: string,
      pinPos: string,
      pinNeg: string,
      voltage: number,
      internalR = 0.08
    ) => {
      const a = getNet(compId, pinPos);
      const b = getNet(compId, pinNeg);
      const g = 1 / Math.max(0.01, internalR);
      if (a !== b) {
        G[a][a] += g;
        G[b][b] += g;
        G[a][b] -= g;
        G[b][a] -= g;
        I[a] += voltage * g;
        I[b] -= voltage * g;
      }
      branches.push({ compId, pinA: pinPos, pinB: pinNeg, conductance: g, sourceVoltage: voltage });
    };

    for (const c of components) {
      if (c.burned) {
        // Burned components behave as open circuits
        continue;
      }

      if (POWER_SOURCE_TYPES.has(c.type)) {
        let v = globalVoltageOverride !== undefined ? globalVoltageOverride : c.voltage;
        if (c.type === 'solar_panel') {
          v = v * (0.2 + 0.8 * c.sensorValue);
        }
        const activeV = masterPowerOn ? v : 0;
        stampVoltageSource(c.id, 'pos', 'neg', activeV, 0.08);
        continue;
      }

      switch (c.type) {
        case 'switch_spst': {
          stampResistor(c.id, 'in', 'out', c.switchOn ? 0.02 : 1e8);
          break;
        }
        case 'switch_spdt': {
          if (!c.switchOn) {
            stampResistor(c.id, 'com', 'a', 0.02);
            stampResistor(c.id, 'com', 'b', 1e8);
          } else {
            stampResistor(c.id, 'com', 'a', 1e8);
            stampResistor(c.id, 'com', 'b', 0.02);
          }
          break;
        }
        case 'switch_dpdt': {
          if (!c.dpdtState) {
            stampResistor(c.id, 'com1', 'a1', 0.02);
            stampResistor(c.id, 'com2', 'a2', 0.02);
            stampResistor(c.id, 'com1', 'b1', 1e8);
            stampResistor(c.id, 'com2', 'b2', 1e8);
          } else {
            stampResistor(c.id, 'com1', 'b1', 0.02);
            stampResistor(c.id, 'com2', 'b2', 0.02);
            stampResistor(c.id, 'com1', 'a1', 1e8);
            stampResistor(c.id, 'com2', 'a2', 1e8);
          }
          break;
        }
        case 'push_button': {
          const closed = c.pressed || c.switchOn;
          stampResistor(c.id, 'in', 'out', closed ? 0.02 : 1e8);
          break;
        }
        case 'relay_module': {
          stampResistor(c.id, 'coil_pos', 'coil_neg', 120);
          const energized = relayEnergizedMap.get(c.id) ?? false;
          if (energized) {
            stampResistor(c.id, 'com', 'no', 0.02);
            stampResistor(c.id, 'com', 'nc', 1e8);
          } else {
            stampResistor(c.id, 'com', 'nc', 0.02);
            stampResistor(c.id, 'com', 'no', 1e8);
          }
          break;
        }
        case 'joystick': {
          const rJoy = Math.max(0.05, (1 - Math.abs(c.potPosition - 0.5) * 2) * 200);
          stampResistor(c.id, 'in', 'out', Math.abs(c.potPosition - 0.5) < 0.08 ? 1e8 : rJoy);
          break;
        }
        case 'led': {
          const vf = getLedForwardVoltage(c.color);
          const isConducting = ledConductingMap.get(c.id) ?? false;
          if (isConducting) {
            stampVoltageSource(c.id, 'pos', 'neg', vf, 15);
          } else {
            stampResistor(c.id, 'pos', 'neg', 1e7);
          }
          break;
        }
        case 'resistor': {
          stampResistor(c.id, 'a', 'b', Math.max(1, c.resistance * globalResistanceScale));
          break;
        }
        case 'potentiometer': {
          const totalR = Math.max(10, c.resistance * globalResistanceScale);
          const pos = Math.min(0.98, Math.max(0.02, c.potPosition));
          stampResistor(c.id, 'a', 'wiper', totalR * pos);
          stampResistor(c.id, 'wiper', 'b', totalR * (1 - pos));
          break;
        }
        case 'ldr_sensor': {
          const rLdr = 50 + Math.pow(1 - c.sensorValue, 2) * 9950;
          stampResistor(c.id, 'a', 'b', rLdr * globalResistanceScale);
          break;
        }
        case 'thermistor': {
          const rTherm = 40 + Math.pow(1 - c.sensorValue, 2) * 4960;
          stampResistor(c.id, 'a', 'b', rTherm * globalResistanceScale);
          break;
        }
        case 'pir_sensor': {
          stampResistor(c.id, 'in', 'out', c.sensorValue > 0.5 || c.switchOn ? 0.05 : 1e8);
          break;
        }
        case 'capacitor': {
          // Model DC steady/charging branch with gentle leakage + stored voltage
          const vCap = c.storedVoltage ?? 0;
          stampVoltageSource(c.id, 'pos', 'neg', vCap, 8);
          break;
        }
        case 'inductor': {
          stampResistor(c.id, 'a', 'b', Math.max(0.5, c.resistance));
          break;
        }
        case 'transformer': {
          stampResistor(c.id, 'p1', 'p2', 12);
          const vp1 = nodeVoltages[getNet(c.id, 'p1')];
          const vp2 = nodeVoltages[getNet(c.id, 'p2')];
          const vPri = vp1 - vp2;
          // Check if primary is fed by AC source
          const hasAC = components.some(
            (src) => (src.type === 'ac_generator' || src.type === 'inverter') && !src.burned
          );
          const vSec = hasAC ? vPri * 2.0 : 0;
          stampVoltageSource(c.id, 's1', 's2', vSec, 0.5);
          break;
        }
        case 'inverter': {
          stampResistor(c.id, 'dc_pos', 'dc_neg', 14);
          const vDc = nodeVoltages[getNet(c.id, 'dc_pos')] - nodeVoltages[getNet(c.id, 'dc_neg')];
          const acOut = masterPowerOn && Math.abs(vDc) >= 9 ? c.voltage : 0;
          stampVoltageSource(c.id, 'ac_l', 'ac_n', acOut, 0.2);
          break;
        }
        case 'bulb':
        case 'heater_coil':
        case 'inductor':
        case 'soldering_iron':
        case 'ac_induction_motor': {
          const def = COMPONENT_CATALOG[c.type];
          stampResistor(
            c.id,
            def.pins[0].id,
            def.pins[1].id,
            Math.max(2, (c.resistance || def.defaultResistance || 18) * globalResistanceScale)
          );
          break;
        }
        case 'dc_fan':
        case 'dc_motor':
        case 'buzzer':
        case 'vibration_motor':
        case 'water_pump':
        case 'air_cooler':
        case 'washing_motor':
        case 'electric_drill':
        case 'crane_motor':
        case 'voltmeter':
        case 'ammeter':
        case 'multimeter':
        case 'oscilloscope': {
          const def = COMPONENT_CATALOG[c.type];
          stampResistor(
            c.id,
            def.pins[0].id,
            def.pins[1].id,
            Math.max(0.01, c.resistance || def.defaultResistance || 16)
          );
          break;
        }
        case 'breadboard':
        case 'pcb_board': {
          // Pure passive conductors handled via Union-Find
          break;
        }
      }
    }

    nodeVoltages = solveLinearSystem(G, I);
    lastBranches = branches;

    // Update nonlinear states for next iteration
    for (const c of components) {
      if (c.burned) continue;
      if (c.type === 'led') {
        const va = nodeVoltages[getNet(c.id, 'pos')];
        const vb = nodeVoltages[getNet(c.id, 'neg')];
        const vf = getLedForwardVoltage(c.color);
        ledConductingMap.set(c.id, va - vb > vf * 0.95);
      } else if (c.type === 'relay_module') {
        const va = nodeVoltages[getNet(c.id, 'coil_pos')];
        const vb = nodeVoltages[getNet(c.id, 'coil_neg')];
        relayEnergizedMap.set(c.id, Math.abs(va - vb) >= 4.5);
      }
    }
  }

  // Evaluate component outputs, short circuit detection, and over-voltage burns
  const compOutputs: Record<string, ComponentSimOutput> = {};
  let totalSourcePower = 0;
  let totalSourceCurrent = 0;
  let maxActiveVoltage = 0;
  let shortCircuit = false;
  let shortCircuitMessage: string | null = null;
  let overVoltageAlert: string | null = null;
  const newlyBurnedIds: string[] = [];

  const hasACSource = components.some(
    (c) => (c.type === 'ac_generator' || c.type === 'inverter') && !c.burned && masterPowerOn
  );

  // Pin current injection per net-edge calculation:
  // pinNetCurrent.get(pinKey(compId, pinId)) = current leaving component into the wire net
  const pinCurrentIntoNet = new Map<string, number>();
  const addPinCurrent = (compId: string, pinId: string, amps: number) => {
    const k = pinKey(compId, pinId);
    pinCurrentIntoNet.set(k, (pinCurrentIntoNet.get(k) ?? 0) + amps);
  };

  for (const b of lastBranches) {
    const va = nodeVoltages[getNet(b.compId, b.pinA)];
    const vb = nodeVoltages[getNet(b.compId, b.pinB)];
    // Current flowing through branch from pinA to pinB:
    const iAB = b.conductance * (va - vb - b.sourceVoltage);
    addPinCurrent(b.compId, b.pinA, -iAB);
    addPinCurrent(b.compId, b.pinB, iAB);
  }

  // Summarize per-component metrics
  for (const c of components) {
    const def = COMPONENT_CATALOG[c.type];
    const pinVoltages: Record<string, number> = {};
    for (const p of def.pins) {
      pinVoltages[p.id] = nodeVoltages[getNet(c.id, p.id)] ?? 0;
    }

    const p0 = def.pins[0]?.id;
    const p1 = def.pins[1]?.id;
    const v0 = p0 ? pinVoltages[p0] ?? 0 : 0;
    const v1 = p1 ? pinVoltages[p1] ?? 0 : 0;
    let vDrop = v0 - v1;
    let current = 0;

    if (c.type === 'transformer') {
      const vp = (pinVoltages['p1'] ?? 0) - (pinVoltages['p2'] ?? 0);
      const vs = (pinVoltages['s1'] ?? 0) - (pinVoltages['s2'] ?? 0);
      vDrop = Math.abs(vs) > 0.1 ? vs : vp;
      current = Math.abs(pinCurrentIntoNet.get(pinKey(c.id, 's2')) ?? 0);
    } else if (c.type === 'inverter') {
      const vDc = (pinVoltages['dc_pos'] ?? 0) - (pinVoltages['dc_neg'] ?? 0);
      const vAc = (pinVoltages['ac_l'] ?? 0) - (pinVoltages['ac_n'] ?? 0);
      vDrop = Math.abs(vAc) > 0.1 ? vAc : vDc;
      current = Math.abs(pinCurrentIntoNet.get(pinKey(c.id, 'ac_n')) ?? 0);
    } else if (c.type === 'potentiometer') {
      const va = pinVoltages['a'] ?? 0;
      const vw = pinVoltages['wiper'] ?? 0;
      vDrop = va - vw;
      current = Math.abs(pinCurrentIntoNet.get(pinKey(c.id, 'wiper')) ?? 0);
    } else if (c.type === 'relay_module') {
      vDrop = (pinVoltages['coil_pos'] ?? 0) - (pinVoltages['coil_neg'] ?? 0);
      current = Math.abs(pinCurrentIntoNet.get(pinKey(c.id, 'com')) ?? 0);
    } else if (p0 && p1) {
      current = -(pinCurrentIntoNet.get(pinKey(c.id, p0)) ?? 0);
    }

    const absV = Math.abs(vDrop);
    const absI = Math.abs(current);
    const powerWatts = absV * absI;
    const isSource = POWER_SOURCE_TYPES.has(c.type);

    // Update capacitor charge gently
    if (c.type === 'capacitor' && !c.burned) {
      const targetV = vDrop;
      c.storedVoltage = (c.storedVoltage ?? 0) + (targetV - (c.storedVoltage ?? 0)) * Math.min(1, dt * 3);
    }

    if (isSource && masterPowerOn && !c.burned) {
      const targetV = globalVoltageOverride !== undefined ? globalVoltageOverride : c.voltage;
      const effV = c.type === 'solar_panel' ? targetV * (0.2 + 0.8 * c.sensorValue) : targetV;
      maxActiveVoltage = Math.max(maxActiveVoltage, effV);
      totalSourceCurrent += absI;
      totalSourcePower += effV * absI;

      // Short circuit detection on power source: huge current and collapsed terminal voltage, OR same net
      const posNet = getNet(c.id, 'pos');
      const negNet = getNet(c.id, 'neg');
      const shortedDirectly = posNet === negNet && effV > 0.5;
      const collapsedLoop = effV > 1.0 && absI > effV / 0.35 && absV < effV * 0.45;
      if (shortedDirectly || collapsedLoop) {
        shortCircuit = true;
        shortCircuitMessage = 'SHORT CIRCUIT DETECTED! Check Wiring';
      }
    }

    // Over-voltage / over-current burn check on non-source components
    let newlyBurned = false;
    let overVoltage = false;
    if (!isSource && !c.burned && masterPowerOn) {
      const exceedsV = absV > def.maxSafeVoltage;
      const exceedsI = c.type === 'led' && absI > def.maxSafeCurrent && absV > 3.2;
      if (exceedsV || exceedsI) {
        overVoltage = true;
        c.burned = true;
        c.burnReason = exceedsI
          ? `Over-current (${(absI * 1000).toFixed(0)}mA > ${(def.maxSafeCurrent * 1000).toFixed(0)}mA) — add a resistor!`
          : `Over-voltage (${absV.toFixed(1)}V > ${def.maxSafeVoltage}V max)`;
        newlyBurned = true;
        newlyBurnedIds.push(c.id);
        overVoltageAlert = 'OVER VOLTAGE! Component Burned';
      }
    }

    const active =
      !c.burned &&
      masterPowerOn &&
      (c.type === 'led'
        ? (ledConductingMap.get(c.id) ?? false) && absI > 0.001
        : isSource
          ? absI > 0.001
          : absV > 0.4 && absI > 0.001);

    let direction: -1 | 0 | 1 = 0;
    if (active) {
      direction = vDrop >= 0 ? 1 : -1;
    }

    let intensity = 0;
    if (active) {
      if (c.type === 'led') {
        intensity = Math.min(2.0, absI / 0.02);
      } else if (c.type === 'bulb' || c.type === 'heater_coil' || c.type === 'soldering_iron') {
        intensity = Math.min(2.0, absV / 12);
      } else {
        intensity = Math.min(2.0, absV / 12);
      }
    }

    const rpm =
      active &&
      (c.type === 'dc_fan' ||
        c.type === 'dc_motor' ||
        c.type === 'ac_induction_motor' ||
        c.type === 'air_cooler' ||
        c.type === 'washing_motor' ||
        c.type === 'electric_drill' ||
        c.type === 'vibration_motor' ||
        c.type === 'crane_motor' ||
        c.type === 'water_pump')
        ? Math.min(4800, absV * 140)
        : 0;

    compOutputs[c.id] = {
      id: c.id,
      voltageDrop: vDrop,
      current,
      powerWatts,
      active,
      direction,
      intensity,
      rpm,
      relayEnergized: relayEnergizedMap.get(c.id) ?? false,
      newlyBurned,
      overVoltage,
      isAC: Boolean(def.isAC) || hasACSource,
      pinVoltages,
    };
  }

  // Solve wire currents along spanning forest of wires inside each net using KCL
  const wireOutputs: Record<string, WireSimOutput> = {};
  const adj = new Map<string, Array<{ neighbor: string; wire: WireInstance; forward: boolean }>>();
  const ensureAdj = (k: string) => {
    if (!adj.has(k)) adj.set(k, []);
  };
  for (const w of wires) {
    if (!compMap.has(w.fromCompId) || !compMap.has(w.toCompId)) continue;
    const ka = pinKey(w.fromCompId, w.fromPinId);
    const kb = pinKey(w.toCompId, w.toPinId);
    ensureAdj(ka);
    ensureAdj(kb);
    adj.get(ka)!.push({ neighbor: kb, wire: w, forward: true });
    adj.get(kb)!.push({ neighbor: ka, wire: w, forward: false });
  }

  // Identify low-resistance short-circuit path wires if shortCircuit is active
  const shortedWireSet = new Set<string>();
  if (shortCircuit) {
    for (const c of components) {
      if (!POWER_SOURCE_TYPES.has(c.type)) continue;
      const start = pinKey(c.id, 'pos');
      const goal = pinKey(c.id, 'neg');
      // BFS across wires + closed low-R switches/buses
      const prev = new Map<string, { parent: string; wireId?: string }>();
      const queue: string[] = [start];
      prev.set(start, { parent: '' });

      const addInternal = (u: string, v: string) => {
        if (!prev.has(v)) {
          prev.set(v, { parent: u });
          queue.push(v);
        }
      };

      while (queue.length > 0) {
        const u = queue.shift()!;
        if (u === goal) break;

        for (const edge of adj.get(u) ?? []) {
          if (!prev.has(edge.neighbor)) {
            prev.set(edge.neighbor, { parent: u, wireId: edge.wire.id });
            queue.push(edge.neighbor);
          }
        }
        // Traverse closed switches / ammeters / breadboards
        const [cid, pid] = u.split('::');
        const comp = compMap.get(cid);
        if (comp) {
          if (comp.type === 'switch_spst' && comp.switchOn) {
            addInternal(u, pinKey(cid, pid === 'in' ? 'out' : 'in'));
          } else if (comp.type === 'push_button' && (comp.pressed || comp.switchOn)) {
            addInternal(u, pinKey(cid, pid === 'in' ? 'out' : 'in'));
          } else if (comp.type === 'ammeter') {
            addInternal(u, pinKey(cid, pid === 'pos' ? 'neg' : 'pos'));
          } else if (comp.type === 'switch_spdt') {
            const activeThrow = comp.switchOn ? 'b' : 'a';
            if (pid === 'com') addInternal(u, pinKey(cid, activeThrow));
            if (pid === activeThrow) addInternal(u, pinKey(cid, 'com'));
          } else if (comp.type === 'switch_dpdt') {
            const pairs: Array<[string, string]> = comp.dpdtState
              ? [['com1', 'b1'], ['com2', 'b2']]
              : [['com1', 'a1'], ['com2', 'a2']];
            for (const [x, y] of pairs) {
              if (pid === x) addInternal(u, pinKey(cid, y));
              if (pid === y) addInternal(u, pinKey(cid, x));
            }
          } else if (comp.type === 'breadboard') {
            if (pid === 'rail_pos_a') addInternal(u, pinKey(cid, 'rail_pos_b'));
            if (pid === 'rail_pos_b') addInternal(u, pinKey(cid, 'rail_pos_a'));
            if (pid === 'rail_neg_a') addInternal(u, pinKey(cid, 'rail_neg_b'));
            if (pid === 'rail_neg_b') addInternal(u, pinKey(cid, 'rail_neg_a'));
            if (pid === 'bus_1a') addInternal(u, pinKey(cid, 'bus_1b'));
            if (pid === 'bus_1b') addInternal(u, pinKey(cid, 'bus_1a'));
            if (pid === 'bus_2a') addInternal(u, pinKey(cid, 'bus_2b'));
            if (pid === 'bus_2b') addInternal(u, pinKey(cid, 'bus_2a'));
          } else if (comp.type === 'pcb_board') {
            if (pid === 'bus_a1') addInternal(u, pinKey(cid, 'bus_a2'));
            if (pid === 'bus_a2') addInternal(u, pinKey(cid, 'bus_a1'));
            if (pid === 'bus_b1') addInternal(u, pinKey(cid, 'bus_b2'));
            if (pid === 'bus_b2') addInternal(u, pinKey(cid, 'bus_b1'));
          }
        }
      }

      if (prev.has(goal)) {
        let cur = goal;
        while (cur && cur !== start) {
          const step = prev.get(cur);
          if (!step) break;
          if (step.wireId) shortedWireSet.add(step.wireId);
          cur = step.parent;
        }
      }
    }
  }

  // DFS spanning tree per wire cluster to compute exact signed current per wire
  const visitedNodes = new Set<string>();
  const wireCurrentMap = new Map<string, number>();

  function dfsCurrent(node: string): number {
    visitedNodes.add(node);
    // Net current injected into wire graph at this pin
    let netOut = pinCurrentIntoNet.get(node) ?? 0;

    // Include internal static breadboard/PCB bridge currents if needed
    for (const edge of adj.get(node) ?? []) {
      if (!visitedNodes.has(edge.neighbor)) {
        const childFlow = dfsCurrent(edge.neighbor);
        // childFlow flows from neighbor into node
        wireCurrentMap.set(edge.wire.id, edge.forward ? -childFlow : childFlow);
        netOut += childFlow;
      }
    }
    return netOut;
  }

  for (const k of adj.keys()) {
    if (!visitedNodes.has(k)) {
      dfsCurrent(k);
    }
  }

  for (const w of wires) {
    const [cid, pid] = [w.fromCompId, w.fromPinId];
    const v = compMap.has(cid) ? compOutputs[cid]?.pinVoltages[pid] ?? 0 : 0;
    const isShorted = shortedWireSet.has(w.id);
    const cur = isShorted ? 25 : wireCurrentMap.get(w.id) ?? 0;
    wireOutputs[w.id] = {
      id: w.id,
      current: masterPowerOn ? cur : 0,
      voltage: v,
      isShorted,
      isAC: hasACSource,
    };
  }

  const eqR =
    totalSourceCurrent > 0.0001 ? maxActiveVoltage / totalSourceCurrent : Infinity;

  return {
    masterPowerOn,
    totalVoltage: maxActiveVoltage,
    totalCurrent: totalSourceCurrent,
    totalPower: totalSourcePower,
    equivalentResistance: eqR,
    shortCircuit,
    shortCircuitMessage,
    overVoltageAlert,
    components: compOutputs,
    wires: wireOutputs,
    newlyBurnedIds,
  };
}
