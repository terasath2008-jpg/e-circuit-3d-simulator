import { COMPONENT_CATALOG } from '../data/componentCatalog';
import type { ComponentInstance, WireInstance } from '../types/circuit';

export const SAVED_CIRCUITS_STORAGE_KEY = 'ecircuit_saved_circuits_v2';
export const LEGACY_SAVED_KEY = 'ecircuit_saved_workbench_v1';

export interface SerializedCircuitPayload {
  version: 1;
  name: string;
  savedAt: string;
  masterVoltage: number;
  useMasterVoltage: boolean;
  resistanceScale: number;
  masterPowerOn: boolean;
  components: ComponentInstance[];
  wires: WireInstance[];
}

export interface SavedCircuitEntry {
  id: string;
  name: string;
  savedAt: string;
  componentCount: number;
  wireCount: number;
  payload: SerializedCircuitPayload;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface CircuitParseResult {
  ok: boolean;
  payload?: SerializedCircuitPayload;
  error?: string;
}

export interface EngineerRankInfo {
  xp: number;
  rank: string;
  nextRankXp: number | null;
}

export function serializeCircuitState(params: {
  name: string;
  components: ComponentInstance[];
  wires: WireInstance[];
  masterVoltage: number;
  useMasterVoltage: boolean;
  resistanceScale: number;
  masterPowerOn: boolean;
  now?: Date;
}): SerializedCircuitPayload {
  const cleanName = params.name.trim() || 'Untitled Circuit';
  return {
    version: 1,
    name: cleanName,
    savedAt: (params.now ?? new Date()).toISOString(),
    masterVoltage: Number.isFinite(params.masterVoltage) ? params.masterVoltage : 12,
    useMasterVoltage: Boolean(params.useMasterVoltage),
    resistanceScale: Number.isFinite(params.resistanceScale) ? params.resistanceScale : 1,
    masterPowerOn: Boolean(params.masterPowerOn),
    components: params.components.map((c) => ({ ...c })),
    wires: params.wires.map((w) => ({ ...w })),
  };
}

export function parseCircuitJson(rawJson: string): CircuitParseResult {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { ok: false, error: 'JSON input is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Circuit JSON must be an object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.components) || !Array.isArray(obj.wires)) {
    return { ok: false, error: 'Circuit JSON must include "components" and "wires" arrays.' };
  }

  const validComponents: ComponentInstance[] = [];
  for (const item of obj.components) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Each component entry must be an object.' };
    }
    const c = item as Partial<ComponentInstance>;
    if (typeof c.id !== 'string' || typeof c.type !== 'string' || !(c.type in COMPONENT_CATALOG)) {
      return { ok: false, error: `Unknown or invalid component type: ${String(c.type)}.` };
    }
    const def = COMPONENT_CATALOG[c.type];
    validComponents.push({
      id: c.id,
      type: c.type,
      name: typeof c.name === 'string' && c.name.trim() ? c.name : def.name,
      x: typeof c.x === 'number' && Number.isFinite(c.x) ? c.x : 0,
      z: typeof c.z === 'number' && Number.isFinite(c.z) ? c.z : 0,
      rotationY: typeof c.rotationY === 'number' && Number.isFinite(c.rotationY) ? c.rotationY : 0,
      voltage: typeof c.voltage === 'number' && Number.isFinite(c.voltage) ? c.voltage : (def.defaultVoltage ?? 12),
      resistance:
        typeof c.resistance === 'number' && Number.isFinite(c.resistance)
          ? c.resistance
          : (def.defaultResistance ?? 100),
      color: typeof c.color === 'string' ? c.color : c.type === 'led' ? '#ef4444' : '#38bdf8',
      switchOn: Boolean(c.switchOn),
      dpdtState: Boolean(c.dpdtState),
      pressed: Boolean(c.pressed),
      potPosition: typeof c.potPosition === 'number' ? c.potPosition : 0.5,
      sensorValue: typeof c.sensorValue === 'number' ? c.sensorValue : 0.8,
      burned: Boolean(c.burned),
      burnReason: typeof c.burnReason === 'string' ? c.burnReason : undefined,
    });
  }

  const compIds = new Set(validComponents.map((c) => c.id));
  const validWires: WireInstance[] = [];
  for (const item of obj.wires) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Each wire entry must be an object.' };
    }
    const w = item as Partial<WireInstance>;
    if (
      typeof w.id !== 'string' ||
      typeof w.fromCompId !== 'string' ||
      typeof w.fromPinId !== 'string' ||
      typeof w.toCompId !== 'string' ||
      typeof w.toPinId !== 'string'
    ) {
      return { ok: false, error: 'Wire entry is missing required endpoint fields.' };
    }
    if (!compIds.has(w.fromCompId) || !compIds.has(w.toCompId)) {
      return { ok: false, error: `Wire ${w.id} references a missing component.` };
    }
    const color =
      w.color === 'red' ||
      w.color === 'black' ||
      w.color === 'yellow' ||
      w.color === 'blue' ||
      w.color === 'green' ||
      w.color === 'white'
        ? w.color
        : 'red';
    validWires.push({
      id: w.id,
      fromCompId: w.fromCompId,
      fromPinId: w.fromPinId,
      toCompId: w.toCompId,
      toPinId: w.toPinId,
      color,
    });
  }

  const payload: SerializedCircuitPayload = {
    version: 1,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Imported Circuit',
    savedAt: typeof obj.savedAt === 'string' ? obj.savedAt : new Date().toISOString(),
    masterVoltage:
      typeof obj.masterVoltage === 'number' && Number.isFinite(obj.masterVoltage)
        ? obj.masterVoltage
        : 12,
    useMasterVoltage: Boolean(obj.useMasterVoltage),
    resistanceScale:
      typeof obj.resistanceScale === 'number' && Number.isFinite(obj.resistanceScale)
        ? obj.resistanceScale
        : 1,
    masterPowerOn: obj.masterPowerOn !== undefined ? Boolean(obj.masterPowerOn) : true,
    components: validComponents,
    wires: validWires,
  };

  return { ok: true, payload };
}

function makeEntryFromPayload(id: string, payload: SerializedCircuitPayload): SavedCircuitEntry {
  return {
    id,
    name: payload.name,
    savedAt: payload.savedAt,
    componentCount: payload.components.length,
    wireCount: payload.wires.length,
    payload,
  };
}

export function listSavedCircuits(storage: StorageLike): SavedCircuitEntry[] {
  let entries: SavedCircuitEntry[] = [];
  try {
    const raw = storage.getItem(SAVED_CIRCUITS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Partial<SavedCircuitEntry>;
          if (typeof rec.id !== 'string' || !rec.payload) continue;
          const check = parseCircuitJson(JSON.stringify(rec.payload));
          if (check.ok && check.payload) {
            entries.push(makeEntryFromPayload(rec.id, check.payload));
          }
        }
      }
    }
  } catch {
    entries = [];
  }

  // Migrate legacy single-slot save if v2 list is empty
  if (entries.length === 0) {
    try {
      const legacyRaw = storage.getItem(LEGACY_SAVED_KEY);
      if (legacyRaw) {
        const check = parseCircuitJson(legacyRaw);
        if (check.ok && check.payload) {
          const migrated = makeEntryFromPayload('legacy_slot_1', {
            ...check.payload,
            name: check.payload.name === 'Imported Circuit' ? 'Quick Saved Workbench' : check.payload.name,
          });
          entries = [migrated];
          storage.setItem(SAVED_CIRCUITS_STORAGE_KEY, JSON.stringify(entries));
        }
      }
    } catch {
      // Ignore corrupt legacy data
    }
  }

  return entries.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function saveCircuitEntry(
  storage: StorageLike,
  payload: SerializedCircuitPayload,
  overwriteId?: string
): SavedCircuitEntry[] {
  const existing = listSavedCircuits(storage);
  const cleanName = payload.name.trim() || 'Untitled Circuit';
  const normalizedPayload: SerializedCircuitPayload = { ...payload, name: cleanName };

  // Match explicit overwriteId or exact case-insensitive name match
  const matchIdx = existing.findIndex(
    (e) =>
      (overwriteId && e.id === overwriteId) ||
      e.name.toLowerCase() === cleanName.toLowerCase()
  );

  const id =
    matchIdx >= 0
      ? existing[matchIdx].id
      : `save_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const newEntry = makeEntryFromPayload(id, normalizedPayload);
  const next =
    matchIdx >= 0
      ? [newEntry, ...existing.filter((_, idx) => idx !== matchIdx)]
      : [newEntry, ...existing];

  storage.setItem(SAVED_CIRCUITS_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function deleteSavedCircuit(storage: StorageLike, id: string): SavedCircuitEntry[] {
  const existing = listSavedCircuits(storage);
  const next = existing.filter((e) => e.id !== id);
  storage.setItem(SAVED_CIRCUITS_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function calculateEngineerRank(completedCount: number): EngineerRankInfo {
  const xp = Math.max(0, completedCount) * 100;
  if (xp >= 4000) return { xp, rank: 'Chief Power Architect', nextRankXp: null };
  if (xp >= 2500) return { xp, rank: 'Master Systems Engineer', nextRankXp: 4000 };
  if (xp >= 1200) return { xp, rank: 'Senior Circuit Engineer', nextRankXp: 2500 };
  if (xp >= 500) return { xp, rank: 'Lab Technician', nextRankXp: 1200 };
  return { xp, rank: 'Apprentice Builder', nextRankXp: 500 };
}
