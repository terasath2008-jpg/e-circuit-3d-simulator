import test from 'node:test';
import assert from 'node:assert/strict';
import { createComponentInstance } from '../data/componentCatalog';
import { solveCircuit } from './circuitSolver';
import { CHALLENGES, CIRCUIT_PRESETS } from './challenges';
import type { WireInstance } from '../types/circuit';

test('Ohm Law series resistor divider yields exact current and voltage drops', () => {
  const bat = createComponentInstance('battery_aa', 'bat', 0, 0);
  bat.voltage = 12;
  const r1 = createComponentInstance('resistor', 'r1', 2, 0);
  r1.resistance = 100;
  const r2 = createComponentInstance('resistor', 'r2', 4, 0);
  r2.resistance = 200;

  const wires: WireInstance[] = [
    { id: 'w1', fromCompId: 'bat', fromPinId: 'pos', toCompId: 'r1', toPinId: 'a', color: 'red' },
    { id: 'w2', fromCompId: 'r1', fromPinId: 'b', toCompId: 'r2', toPinId: 'a', color: 'yellow' },
    { id: 'w3', fromCompId: 'r2', fromPinId: 'b', toCompId: 'bat', toPinId: 'neg', color: 'black' },
  ];

  const sim = solveCircuit([bat, r1, r2], wires, true);
  assert.equal(sim.shortCircuit, false);
  // I = 12 / 300 = 0.04 A
  assert.ok(Math.abs(sim.components['r1'].current - 0.04) < 0.002);
  assert.ok(Math.abs(sim.components['r1'].voltageDrop - 4.0) < 0.1);
  assert.ok(Math.abs(sim.components['r2'].voltageDrop - 8.0) < 0.1);
});

test('SPST switch opens and closes circuit current', () => {
  const bat = createComponentInstance('battery_aa', 'bat', 0, 0);
  bat.voltage = 12;
  const sw = createComponentInstance('switch_spst', 'sw', 2, 0);
  sw.switchOn = false;
  const bulb = createComponentInstance('bulb', 'bulb', 4, 0);

  const wires: WireInstance[] = [
    { id: 'w1', fromCompId: 'bat', fromPinId: 'pos', toCompId: 'sw', toPinId: 'in', color: 'red' },
    { id: 'w2', fromCompId: 'sw', fromPinId: 'out', toCompId: 'bulb', toPinId: 'a', color: 'red' },
    { id: 'w3', fromCompId: 'bulb', fromPinId: 'b', toCompId: 'bat', toPinId: 'neg', color: 'black' },
  ];

  const openSim = solveCircuit([bat, sw, bulb], wires, true);
  assert.equal(openSim.components['bulb'].active, false);

  sw.switchOn = true;
  const closedSim = solveCircuit([bat, sw, bulb], wires, true);
  assert.equal(closedSim.components['bulb'].active, true);
  assert.ok(closedSim.components['bulb'].voltageDrop > 11);
});

test('DPDT 6-pin switch cleanly reverses DC Fan rotation direction', () => {
  const dpdtPreset = CIRCUIT_PRESETS.find((p) => p.id === 'dpdt_reverser')!;
  const comps1 = dpdtPreset.components.map((c) => ({ ...c }));
  const sim1 = solveCircuit(comps1, dpdtPreset.wires, true);
  assert.equal(sim1.components['p_fan'].active, true);
  const dir1 = sim1.components['p_fan'].direction;
  assert.notEqual(dir1, 0);

  const comps2 = dpdtPreset.components.map((c) =>
    c.id === 'p_dpdt' ? { ...c, dpdtState: true } : { ...c }
  );
  const sim2 = solveCircuit(comps2, dpdtPreset.wires, true);
  assert.equal(sim2.components['p_fan'].active, true);
  assert.equal(sim2.components['p_fan'].direction, -dir1);
});

test('Short circuit directly across battery triggers fault and flags fault wire', () => {
  const bat = createComponentInstance('battery_car', 'bat', 0, 0);
  bat.voltage = 12;
  const wires: WireInstance[] = [
    { id: 'w_short', fromCompId: 'bat', fromPinId: 'pos', toCompId: 'bat', toPinId: 'neg', color: 'red' },
  ];

  const sim = solveCircuit([bat], wires, true);
  assert.equal(sim.shortCircuit, true);
  assert.equal(sim.wires['w_short'].isShorted, true);
  assert.match(sim.shortCircuitMessage ?? '', /SHORT CIRCUIT/i);
});

test('Over-voltage LED without resistor burns out with alert', () => {
  const bat = createComponentInstance('battery_car', 'bat', 0, 0);
  bat.voltage = 24;
  const led = createComponentInstance('led', 'led', 2, 0);
  const wires: WireInstance[] = [
    { id: 'w1', fromCompId: 'bat', fromPinId: 'pos', toCompId: 'led', toPinId: 'pos', color: 'red' },
    { id: 'w2', fromCompId: 'led', fromPinId: 'neg', toCompId: 'bat', toPinId: 'neg', color: 'black' },
  ];

  const sim = solveCircuit([bat, led], wires, true);
  assert.equal(led.burned, true);
  assert.ok(sim.newlyBurnedIds.includes('led'));
  assert.match(sim.overVoltageAlert ?? '', /OVER VOLTAGE/i);
});

test('Relay coil energizes at >= 5V and closes COM -> NO to drive motor', () => {
  const bat = createComponentInstance('battery_car', 'bat', 0, 0);
  bat.voltage = 12;
  const relay = createComponentInstance('relay_module', 'rel', 2, 0);
  const motor = createComponentInstance('dc_motor', 'mtr', 4, 0);

  const wires: WireInstance[] = [
    { id: 'w1', fromCompId: 'bat', fromPinId: 'pos', toCompId: 'rel', toPinId: 'coil_pos', color: 'red' },
    { id: 'w2', fromCompId: 'bat', fromPinId: 'neg', toCompId: 'rel', toPinId: 'coil_neg', color: 'black' },
    { id: 'w3', fromCompId: 'bat', fromPinId: 'pos', toCompId: 'rel', toPinId: 'com', color: 'yellow' },
    { id: 'w4', fromCompId: 'rel', fromPinId: 'no', toCompId: 'mtr', toPinId: 'pos', color: 'green' },
    { id: 'w5', fromCompId: 'mtr', fromPinId: 'neg', toCompId: 'bat', toPinId: 'neg', color: 'black' },
  ];

  const sim = solveCircuit([bat, relay, motor], wires, true);
  assert.equal(sim.components['rel'].relayEnergized, true);
  assert.equal(sim.components['mtr'].active, true);
});

test('Challenge Mode includes 50+ levels and Challenge #3 passes with DPDT preset', () => {
  assert.ok(CHALLENGES.length >= 50, `Expected >= 50 challenges, got ${CHALLENGES.length}`);
  const ch3 = CHALLENGES.find((c) => c.id === 3)!;
  const dpdtPreset = CIRCUIT_PRESETS.find((p) => p.id === 'dpdt_reverser')!;
  const comps = dpdtPreset.components.map((c) => ({ ...c }));
  const sim = solveCircuit(comps, dpdtPreset.wires, true);
  const result = ch3.evaluate(comps, dpdtPreset.wires, sim);
  assert.equal(result.passed, true, result.issues.join('; '));
});
