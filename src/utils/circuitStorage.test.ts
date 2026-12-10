import test from 'node:test';
import assert from 'node:assert/strict';
import { createComponentInstance } from '../data/componentCatalog';
import {
  calculateEngineerRank,
  deleteSavedCircuit,
  LEGACY_SAVED_KEY,
  listSavedCircuits,
  parseCircuitJson,
  saveCircuitEntry,
  SAVED_CIRCUITS_STORAGE_KEY,
  serializeCircuitState,
  type StorageLike,
} from './circuitStorage';

function createMemoryStorage(initial?: Record<string, string>): StorageLike {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

test('serializeCircuitState and parseCircuitJson round-trip valid JSON circuit', () => {
  const bat = { ...createComponentInstance('battery_aa', 'b1', -2, 0, 0), voltage: 9 };
  const res = { ...createComponentInstance('resistor', 'r1', 0, 0, 0), resistance: 330 };
  const led = createComponentInstance('led', 'l1', 2, 0, 0);
  const wires = [
    { id: 'w1', fromCompId: 'b1', fromPinId: 'pos', toCompId: 'r1', toPinId: 'a', color: 'red' as const },
    { id: 'w2', fromCompId: 'r1', fromPinId: 'b', toCompId: 'l1', toPinId: 'pos', color: 'green' as const },
    { id: 'w3', fromCompId: 'l1', fromPinId: 'neg', toCompId: 'b1', toPinId: 'neg', color: 'black' as const },
  ];

  const payload = serializeCircuitState({
    name: 'My First LED',
    components: [bat, res, led],
    wires,
    masterVoltage: 9,
    useMasterVoltage: false,
    resistanceScale: 1.2,
    masterPowerOn: true,
    now: new Date('2026-12-10T01:00:00.000Z'),
  });

  const json = JSON.stringify(payload);
  const parsed = parseCircuitJson(json);

  assert.equal(parsed.ok, true);
  assert.equal(parsed.payload?.name, 'My First LED');
  assert.equal(parsed.payload?.components.length, 3);
  assert.equal(parsed.payload?.wires.length, 3);
  assert.equal(parsed.payload?.resistanceScale, 1.2);
});

test('parseCircuitJson rejects invalid JSON, missing arrays, and broken wire references', () => {
  assert.equal(parseCircuitJson('').ok, false);
  assert.equal(parseCircuitJson('{bad json').ok, false);
  assert.equal(parseCircuitJson('{"components":[]}').ok, false);

  const orphanWireJson = JSON.stringify({
    components: [createComponentInstance('battery_aa', 'b1', 0, 0)],
    wires: [{ id: 'w1', fromCompId: 'b1', fromPinId: 'pos', toCompId: 'missing', toPinId: 'neg' }],
  });
  const orphanRes = parseCircuitJson(orphanWireJson);
  assert.equal(orphanRes.ok, false);
  assert.match(orphanRes.error ?? '', /missing component/i);
});

test('saveCircuitEntry, listSavedCircuits, and deleteSavedCircuit persist across reads', () => {
  const storage = createMemoryStorage();
  const c1 = createComponentInstance('battery_car', 'c1', 0, 0);
  const p1 = serializeCircuitState({
    name: 'Car Battery Rig',
    components: [c1],
    wires: [],
    masterVoltage: 12,
    useMasterVoltage: false,
    resistanceScale: 1,
    masterPowerOn: true,
    now: new Date('2026-12-10T01:00:00.000Z'),
  });
  const p2 = serializeCircuitState({
    name: 'Buzzer Alarm',
    components: [c1],
    wires: [],
    masterVoltage: 9,
    useMasterVoltage: true,
    resistanceScale: 1,
    masterPowerOn: true,
    now: new Date('2026-12-10T02:00:00.000Z'),
  });

  saveCircuitEntry(storage, p1);
  saveCircuitEntry(storage, p2);

  const listed = listSavedCircuits(storage);
  assert.equal(listed.length, 2);
  assert.equal(listed[0].name, 'Buzzer Alarm');
  assert.equal(listed[1].name, 'Car Battery Rig');

  // Saving same name updates existing slot cleanly instead of duplicating
  saveCircuitEntry(storage, { ...p1, savedAt: '2026-12-10T03:00:00.000Z' });
  const updatedList = listSavedCircuits(storage);
  assert.equal(updatedList.length, 2);
  assert.equal(updatedList[0].name, 'Car Battery Rig');

  // Delete one creation
  const afterDelete = deleteSavedCircuit(storage, updatedList[0].id);
  assert.equal(afterDelete.length, 1);
  assert.equal(afterDelete[0].name, 'Buzzer Alarm');
});

test('listSavedCircuits migrates legacy single-slot save and survives corrupt storage', () => {
  const bat = createComponentInstance('battery_aa', 'b1', 0, 0);
  const legacyStorage = createMemoryStorage({
    [LEGACY_SAVED_KEY]: JSON.stringify({ components: [bat], wires: [], masterVoltage: 9 }),
  });

  const migrated = listSavedCircuits(legacyStorage);
  assert.equal(migrated.length, 1);
  assert.equal(migrated[0].componentCount, 1);

  const corruptStorage = createMemoryStorage({
    [SAVED_CIRCUITS_STORAGE_KEY]: 'not-valid-json{{{',
  });
  assert.deepEqual(listSavedCircuits(corruptStorage), []);
});

test('calculateEngineerRank awards XP and progression tiers', () => {
  assert.deepEqual(calculateEngineerRank(0), { xp: 0, rank: 'Apprentice Builder', nextRankXp: 500 });
  assert.deepEqual(calculateEngineerRank(5), { xp: 500, rank: 'Lab Technician', nextRankXp: 1200 });
  assert.deepEqual(calculateEngineerRank(40), {
    xp: 4000,
    rank: 'Chief Power Architect',
    nextRankXp: null,
  });
});
