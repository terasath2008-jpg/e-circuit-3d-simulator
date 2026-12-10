import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  Grid,
  HelpCircle,
  Pause,
  Play,
  Power,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { ChallengeModal } from './components/ChallengeModal';
import { InspectorLearnPanel } from './components/InspectorLearnPanel';
import { LabAssistantDrawer } from './components/LabAssistantDrawer';
import { SaveLoadModal, type SaveLoadTab } from './components/SaveLoadModal';
import { TitleOverlay } from './components/TitleOverlay';
import { ToolboxPanel } from './components/ToolboxPanel';
import { COMPONENT_CATALOG, createComponentInstance } from './data/componentCatalog';
import { WorkbenchEngine } from './engine/WorkbenchEngine';
import { CHALLENGES, DEMO_SHOWCASE_CIRCUIT, type CircuitPreset } from './simulation/challenges';
import { solveCircuit } from './simulation/circuitSolver';
import {
  calculateEngineerRank,
  deleteSavedCircuit,
  listSavedCircuits,
  saveCircuitEntry,
  type SavedCircuitEntry,
  type SerializedCircuitPayload,
} from './utils/circuitStorage';
import type {
  ChallengeCheckResult,
  ChallengeDefinition,
  CircuitSimulationResult,
  ComponentInstance,
  ComponentTypeId,
  GameMode,
  GameScreenState,
  WireColorId,
  WireInstance,
} from './types/circuit';

const STORAGE_PROGRESS_KEY = 'ecircuit_completed_challenges_v1';

interface HistorySnapshot {
  components: ComponentInstance[];
  wires: WireInstance[];
}

function cloneSnapshot(components: ComponentInstance[], wires: WireInstance[]): HistorySnapshot {
  return {
    components: components.map((c) => ({ ...c })),
    wires: wires.map((w) => ({ ...w })),
  };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<WorkbenchEngine | null>(null);

  // Loading splash on first load (skip immediately on ?autostart=1)
  const [booting, setBooting] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return false;
    }
    return true;
  });

  // Game State Machine
  const [screenState, setScreenState] = useState<GameScreenState>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'playing';
    }
    return 'title';
  });
  const [gameMode, setGameMode] = useState<GameMode>('free');

  // Workbench Circuit State
  const [components, setComponents] = useState<ComponentInstance[]>(() =>
    DEMO_SHOWCASE_CIRCUIT.components.map((c) => ({ ...c }))
  );
  const [wires, setWires] = useState<WireInstance[]>(() =>
    DEMO_SHOWCASE_CIRCUIT.wires.map((w) => ({ ...w }))
  );
  const [masterPowerOn, setMasterPowerOn] = useState(true);
  const [masterVoltage, setMasterVoltage] = useState(12);
  const [useMasterVoltage, setUseMasterVoltage] = useState(false);
  const [resistanceScale, setResistanceScale] = useState(1);

  // History Undo/Redo
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  // Selection & UI Panels
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingPlaceType, setPendingPlaceType] = useState<ComponentTypeId | null>(null);
  const [activeWireColor, setActiveWireColor] = useState<WireColorId>('red');
  const [gridSnap, setGridSnap] = useState(true);
  const [toolboxOpen, setToolboxOpen] = useState(true);
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [wiresHidden, setWiresHidden] = useState(false);
  const [showLearnCard, setShowLearnCard] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [hoveredPin, setHoveredPin] = useState<{
    label: string;
    polarity?: string;
    x: number;
    y: number;
  } | null>(null);

  // Challenge Mode, Save/Load Storage & Diagnostics
  const [activeChallengeId, setActiveChallengeId] = useState<number>(1);
  const [completedChallengeIds, setCompletedChallengeIds] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_PROGRESS_KEY);
      return raw ? (JSON.parse(raw) as number[]) : [];
    } catch {
      return [];
    }
  });
  const [savedEntries, setSavedEntries] = useState<SavedCircuitEntry[]>(() => {
    try {
      return listSavedCircuits(localStorage);
    } catch {
      return [];
    }
  });
  const [modalKind, setModalKind] = useState<'challenges' | null>(null);
  const [storageModalTab, setStorageModalTab] = useState<SaveLoadTab | null>(null);
  const [checkFeedback, setCheckFeedback] = useState<ChallengeCheckResult | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(
    'Welcome to E-CIRCUIT — Drag or click a Battery to start, or flip switches directly in 3D!'
  );

  const idCounterRef = useRef(100);
  const nextId = (prefix: string) => {
    idCounterRef.current += 1;
    return `${prefix}_${Date.now().toString(36)}_${idCounterRef.current}`;
  };

  // Sync document.body.dataset.state for testability
  useEffect(() => {
    document.body.dataset.state = screenState;
  }, [screenState]);

  // Brief E-CIRCUIT loading logo splash
  useEffect(() => {
    const t = window.setTimeout(() => setBooting(false), 420);
    return () => window.clearTimeout(t);
  }, []);

  // Run physics solver whenever circuit state changes
  const simResult: CircuitSimulationResult = useMemo(() => {
    return solveCircuit(
      components,
      wires,
      masterPowerOn,
      0.016,
      useMasterVoltage ? masterVoltage : undefined,
      resistanceScale
    );
  }, [components, wires, masterPowerOn, useMasterVoltage, masterVoltage, resistanceScale]);

  // Sound feedback for faults & continuous motors/buzzers
  const prevShortRef = useRef(false);
  useEffect(() => {
    if (simResult.shortCircuit && !prevShortRef.current && screenState === 'playing') {
      soundEngine.playShortSpark();
    }
    prevShortRef.current = simResult.shortCircuit;

    if (simResult.newlyBurnedIds.length > 0 && screenState === 'playing') {
      soundEngine.playBurnPop();
    }

    let maxRpm = 0;
    let buzzerV = 0;
    for (const c of components) {
      const out = simResult.components[c.id];
      if (!out?.active) continue;
      if (out.rpm > maxRpm) maxRpm = out.rpm;
      if (c.type === 'buzzer') {
        buzzerV = Math.max(buzzerV, Math.abs(out.voltageDrop));
      }
    }
    soundEngine.updateContinuous(maxRpm, buzzerV, screenState === 'playing');
  }, [simResult, components, screenState]);

  // Push history helper
  const commitHistory = useCallback(
    (currComps: ComponentInstance[], currWires: WireInstance[]) => {
      setUndoStack((prev) => [...prev.slice(-29), cloneSnapshot(currComps, currWires)]);
      setRedoStack([]);
    },
    []
  );

  // Refs for stable 3D engine callbacks without remounting WebGL canvas
  const stateRef = useRef({
    components,
    wires,
    activeWireColor,
    gameMode,
    commitHistory,
  });
  stateRef.current = { components, wires, activeWireColor, gameMode, commitHistory };

  // Mount Three.js WorkbenchEngine ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new WorkbenchEngine(mount, {
      onSelectComponent: (compId) => {
        setSelectedId(compId);
        if (compId && stateRef.current.gameMode === 'learn') {
          setShowLearnCard(true);
        }
      },
      onMoveComponent: (compId, x, z) => {
        setComponents((prev) =>
          prev.map((c) => (c.id === compId ? { ...c, x, z } : c))
        );
      },
      onPlaceFromToolbox: (type, x, z) => {
        const { components: curC, wires: curW, commitHistory: pushH } = stateRef.current;
        pushH(curC, curW);
        const created = createComponentInstance(type, nextId('comp'), x, z, 0);
        setComponents((prev) => [...prev, created]);
        setSelectedId(created.id);
        setPendingPlaceType(null);
        soundEngine.playPlace();
        setToastMessage(`Placed ${created.name}. Click its brass pins to connect 3D wires.`);
      },
      onConnectPins: (fromCompId, fromPinId, toCompId, toPinId) => {
        const { components: curC, wires: curW, activeWireColor: color, commitHistory: pushH } =
          stateRef.current;
        // Avoid exact duplicate wire
        const exists = curW.some(
          (w) =>
            (w.fromCompId === fromCompId &&
              w.fromPinId === fromPinId &&
              w.toCompId === toCompId &&
              w.toPinId === toPinId) ||
            (w.fromCompId === toCompId &&
              w.fromPinId === toPinId &&
              w.toCompId === fromCompId &&
              w.toPinId === fromPinId)
        );
        if (exists) return;
        pushH(curC, curW);
        const newWire: WireInstance = {
          id: nextId('wire'),
          fromCompId,
          fromPinId,
          toCompId,
          toPinId,
          color,
        };
        setWires((prev) => [...prev, newWire]);
        soundEngine.playWireSnap();
      },
      onDeleteWire: (wireId) => {
        const { components: curC, wires: curW, commitHistory: pushH } = stateRef.current;
        pushH(curC, curW);
        setWires((prev) => prev.filter((w) => w.id !== wireId));
        soundEngine.playSwitchClick();
      },
      onDeleteComponent: (compId) => {
        const { components: curC, wires: curW, commitHistory: pushH } = stateRef.current;
        pushH(curC, curW);
        setComponents((prev) => prev.filter((c) => c.id !== compId));
        setWires((prev) =>
          prev.filter((w) => w.fromCompId !== compId && w.toCompId !== compId)
        );
        setSelectedId((prev) => (prev === compId ? null : prev));
        soundEngine.playSwitchClick();
      },
      onToggleInteractive: (compId) => {
        setComponents((prev) =>
          prev.map((c) => {
            if (c.id !== compId) return c;
            if (c.type === 'switch_spst' || c.type === 'switch_spdt' || c.type === 'push_button' || c.type === 'pir_sensor') {
              soundEngine.playSwitchClick();
              return { ...c, switchOn: !c.switchOn };
            }
            if (c.type === 'switch_dpdt') {
              soundEngine.playSwitchClick();
              return { ...c, dpdtState: !c.dpdtState };
            }
            return c;
          })
        );
      },
      onHoverPin: (info) => {
        setHoveredPin(info);
      },
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Push React state updates to Three.js engine cleanly
  useEffect(() => {
    engineRef.current?.syncState({
      components,
      wires,
      simResult,
      selectedId,
      screenState,
      pendingPlaceType,
      activeWireColor,
      gridSnap,
      wiresHidden,
    });
  }, [
    components,
    wires,
    simResult,
    selectedId,
    screenState,
    pendingPlaceType,
    activeWireColor,
    gridSnap,
    wiresHidden,
  ]);

  // Actions
  const handleStartGame = useCallback((mode: GameMode) => {
    setGameMode(mode);
    setScreenState('playing');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (mode === 'challenge') {
      setComponents([]);
      setWires([]);
      setCheckFeedback(null);
      setToastMessage('Challenge Mode: Build the target circuit and click Check Circuit!');
    } else if (mode === 'learn') {
      setShowLearnCard(true);
      setToastMessage('Learn Mode: Click any 3D component on the table to inspect its Pin Diagram!');
    } else {
      setToastMessage('Free Build: All 38+ components & wires unlocked! Click pins to wire.');
    }
  }, []);

  const handleQuickAdd = (type: ComponentTypeId) => {
    commitHistory(components, wires);
    const offsetIndex = components.length % 8;
    const x = -3 + (offsetIndex % 4) * 2;
    const z = -1.5 + Math.floor(offsetIndex / 4) * 3;
    const created = createComponentInstance(type, nextId('comp'), x, z, 0);
    setComponents((prev) => [...prev, created]);
    setSelectedId(created.id);
    if (gameMode === 'learn') setShowLearnCard(true);
    soundEngine.playPlace();
    setToastMessage(`Added ${created.name} to workbench.`);
  };

  const handleRotateComponent = useCallback(
    (id: string) => {
      commitHistory(components, wires);
      setComponents((prev) =>
        prev.map((c) =>
          c.id === id ? { ...c, rotationY: (c.rotationY + Math.PI / 2) % (Math.PI * 2) } : c
        )
      );
      soundEngine.playSwitchClick();
    },
    [components, wires, commitHistory]
  );

  const handleDeleteComponent = useCallback(
    (id: string) => {
      commitHistory(components, wires);
      setComponents((prev) => prev.filter((c) => c.id !== id));
      setWires((prev) => prev.filter((w) => w.fromCompId !== id && w.toCompId !== id));
      setSelectedId((prev) => (prev === id ? null : prev));
      soundEngine.playSwitchClick();
    },
    [components, wires, commitHistory]
  );

  const handleUpdateComponent = (id: string, patch: Partial<ComponentInstance>) => {
    setComponents((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, cloneSnapshot(components, wires)]);
    setUndoStack((u) => u.slice(0, -1));
    setComponents(prev.components);
    setWires(prev.wires);
    soundEngine.playSwitchClick();
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, cloneSnapshot(components, wires)]);
    setRedoStack((r) => r.slice(0, -1));
    setComponents(next.components);
    setWires(next.wires);
    soundEngine.playSwitchClick();
  };

  const handleClearAll = () => {
    commitHistory(components, wires);
    setComponents([]);
    setWires([]);
    setSelectedId(null);
    setCheckFeedback(null);
    soundEngine.playSwitchClick();
    setToastMessage('Workbench cleared. Drag or add components from the Toolbox.');
  };

  const handleSaveEntry = (payload: SerializedCircuitPayload) => {
    try {
      const updated = saveCircuitEntry(localStorage, payload);
      setSavedEntries(updated);
      setToastMessage(`Saved "${payload.name}" (${payload.components.length} parts, ${payload.wires.length} wires) to localStorage!`);
      soundEngine.playWireSnap();
    } catch {
      setToastMessage('Could not save circuit to browser localStorage.');
    }
  };

  const applySerializedCircuit = (payload: SerializedCircuitPayload, labelPrefix: string) => {
    commitHistory(components, wires);
    setComponents(payload.components.map((c) => ({ ...c })));
    setWires(payload.wires.map((w) => ({ ...w })));
    setMasterVoltage(payload.masterVoltage);
    setUseMasterVoltage(payload.useMasterVoltage);
    setResistanceScale(payload.resistanceScale);
    setMasterPowerOn(payload.masterPowerOn);
    setSelectedId(null);
    setCheckFeedback(null);
    soundEngine.playPlace();
    setToastMessage(`${labelPrefix}: "${payload.name}"`);
  };

  const handleLoadEntry = (entry: SavedCircuitEntry) => {
    applySerializedCircuit(entry.payload, 'Loaded saved circuit');
  };

  const handleDeleteEntry = (id: string) => {
    try {
      const removed = savedEntries.find((e) => e.id === id);
      const updated = deleteSavedCircuit(localStorage, id);
      setSavedEntries(updated);
      soundEngine.playSwitchClick();
      if (removed) setToastMessage(`Deleted saved circuit "${removed.name}".`);
    } catch {
      setToastMessage('Could not remove saved circuit from localStorage.');
    }
  };

  const handleImportPayload = (payload: SerializedCircuitPayload) => {
    applySerializedCircuit(payload, 'Imported JSON circuit');
  };

  const handleLoadPreset = (preset: CircuitPreset) => {
    commitHistory(components, wires);
    setComponents(preset.components.map((c) => ({ ...c })));
    setWires(preset.wires.map((w) => ({ ...w })));
    setUseMasterVoltage(false);
    setMasterPowerOn(true);
    setSelectedId(null);
    setCheckFeedback(null);
    soundEngine.playPlace();
    setToastMessage(`Loaded preset: ${preset.name}`);
  };

  const engineerRank = useMemo(
    () => calculateEngineerRank(completedChallengeIds.length),
    [completedChallengeIds.length]
  );

  const activeChallenge: ChallengeDefinition = useMemo(
    () => CHALLENGES.find((c) => c.id === activeChallengeId) ?? CHALLENGES[0],
    [activeChallengeId]
  );

  const handleCheckCircuit = () => {
    if (gameMode === 'challenge') {
      const result = activeChallenge.evaluate(components, wires, simResult);
      setCheckFeedback(result);
      if (result.passed) {
        soundEngine.playVictory();
        setCompletedChallengeIds((prev) => {
          const next = prev.includes(activeChallenge.id) ? prev : [...prev, activeChallenge.id];
          try {
            localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
        setScreenState('gameover');
      } else {
        soundEngine.playSwitchClick();
      }
      return;
    }

    // Free / Learn mode general circuit diagnostics
    const issues: string[] = [];
    const hints: string[] = [];
    if (!masterPowerOn) {
      issues.push('Master Power is OFF.');
      hints.push('Press the POWER button to energize your circuit.');
    }
    if (simResult.shortCircuit) {
      issues.push('SHORT CIRCUIT DETECTED! Check red-highlighted wire.');
      hints.push('Remove the direct (+) to (-) bridge and insert a load or resistor.');
    }
    const burned = components.filter((c) => c.burned);
    if (burned.length > 0) {
      issues.push(`${burned.length} component(s) burned due to over-voltage/over-current.`);
      hints.push('Lower voltage or place a Resistor in series with LEDs.');
    }
    if (components.length === 0) {
      issues.push('Workbench is empty.');
      hints.push('Add a Battery and an LED/Fan/Bulb from the left Toolbox.');
    }
    const activeLoads = components.filter((c) => simResult.components[c.id]?.active).length;
    setCheckFeedback({
      passed: issues.length === 0 && activeLoads > 0,
      summary:
        issues.length === 0
          ? activeLoads > 0
            ? `Circuit Healthy! ${activeLoads} active component(s) running at ${simResult.totalVoltage.toFixed(1)}V / ${simResult.totalCurrent.toFixed(2)}A.`
            : 'No faults detected, but no loads are currently drawing power.'
          : 'Circuit Diagnostics:',
      issues,
      hints,
    });
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (screenState === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStartGame(gameMode);
        }
        return;
      }

      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        if (screenState === 'playing') {
          setScreenState('paused');
          soundEngine.silenceLoops();
        } else if (screenState === 'paused') {
          setScreenState('playing');
        }
      } else if (e.key.toLowerCase() === 'r' && selectedId && screenState === 'playing') {
        handleRotateComponent(selectedId);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId && screenState === 'playing') {
        handleDeleteComponent(selectedId);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((prev) => {
          soundEngine.setMuted(!prev);
          return !prev;
        });
      } else if (
        e.key.toLowerCase() === 'h' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        screenState === 'playing'
      ) {
        // Visual only: hiding wires never changes connections or the simulation
        const nextHidden = !wiresHidden;
        setWiresHidden(nextHidden);
        setToastMessage(
          nextHidden ? 'Wires hidden. Press H to show them again.' : 'Wires are visible again.',
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    screenState,
    gameMode,
    selectedId,
    wiresHidden,
    handleStartGame,
    handleRotateComponent,
    handleDeleteComponent,
  ]);

  // Live Circuit Summary string for AI Lab Engineer
  const circuitSummary = useMemo(() => {
    const compLines = components.map((c) => {
      const out = simResult.components[c.id];
      const def = COMPONENT_CATALOG[c.type];
      return `- ${def.name} [${c.id}]: V=${(out?.voltageDrop ?? 0).toFixed(2)}V, I=${(out?.current ?? 0).toFixed(3)}A, active=${Boolean(out?.active)}, burned=${c.burned}${c.switchOn ? ', switchOn=true' : ''}${c.dpdtState ? ', dpdtRev=true' : ''}`;
    });
    const wireLines = wires.map(
      (w) => `- Wire ${w.id} (${w.color}): ${w.fromCompId}.${w.fromPinId} -> ${w.toCompId}.${w.toPinId}${simResult.wires[w.id]?.isShorted ? ' [SHORTED!]' : ''}`
    );
    return [
      `Mode: ${gameMode}${gameMode === 'challenge' ? ` (Challenge #${activeChallenge.id}: ${activeChallenge.title} — ${activeChallenge.goalSummary})` : ''}`,
      `Master Power: ${masterPowerOn ? 'ON' : 'OFF'} | Short Circuit: ${simResult.shortCircuit ? 'YES' : 'NO'} | Over-Voltage Alert: ${simResult.overVoltageAlert ?? 'None'}`,
      `Components (${components.length}):`,
      ...compLines,
      `Wires (${wires.length}):`,
      ...wireLines,
    ].join('\n');
  }, [components, wires, simResult, gameMode, activeChallenge, masterPowerOn]);

  const selectedComponent = useMemo(
    () => components.find((c) => c.id === selectedId) ?? null,
    [components, selectedId]
  );

  const smartHintText = useMemo(() => {
    if (simResult.shortCircuit) return 'SHORT CIRCUIT DETECTED! Right-click the glowing RED wire to delete it.';
    if (simResult.overVoltageAlert) return 'OVER VOLTAGE! Lower the Voltage slider or add a Resistor in series.';
    if (pendingPlaceType) {
      return `Click anywhere on the 3D workbench to place ${COMPONENT_CATALOG[pendingPlaceType].name}.`;
    }
    if (gameMode === 'challenge') {
      return `Challenge #${activeChallenge.id} (${activeChallenge.title}): ${activeChallenge.goalSummary}`;
    }
    return toastMessage ?? 'Click any pin (+) or (-) to route a 3D wire. Press R to rotate, Right-Click to delete.';
  }, [simResult, pendingPlaceType, gameMode, activeChallenge, toastMessage]);

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-[#070b14]"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const type = e.dataTransfer.getData('application/ecircuit-type') as ComponentTypeId;
        if (!type || !COMPONENT_CATALOG[type] || !engineRef.current) return;
        const pt = engineRef.current.screenToWorkbench(e.clientX, e.clientY);
        if (pt) {
          commitHistory(components, wires);
          const created = createComponentInstance(
            type,
            nextId('comp'),
            engineRef.current.snapCoord(pt.x),
            engineRef.current.snapCoord(pt.z),
            0
          );
          setComponents((prev) => [...prev, created]);
          setSelectedId(created.id);
          setPendingPlaceType(null);
          soundEngine.playPlace();
        }
      }}
    >
      {/* Isolated 3D WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        data-testid="workbench-canvas"
        className="absolute inset-0 w-full h-full"
      />

      {/* Initial Loading Splash */}
      {booting && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#070b14]">
          <svg viewBox="0 0 120 120" className="w-20 h-20 mb-3">
            <circle cx="60" cy="60" r="46" fill="none" stroke="#0284c7" strokeWidth="3" strokeDasharray="18 8" />
            <polygon points="65,24 42,64 58,64 51,96 78,54 62,54" fill="#f59e0b" />
          </svg>
          <div className="font-display text-2xl font-bold tracking-[0.25em] text-white">E-CIRCUIT</div>
          <div className="text-xs font-mono-tech text-sky-400 mt-1">Initializing 3D Physics Lab...</div>
        </div>
      )}

      {/* Title Screen Overlay */}
      {screenState === 'title' && !booting && (
        <TitleOverlay
          selectedMode={gameMode}
          onSelectMode={setGameMode}
          onStart={handleStartGame}
        />
      )}

      {/* Playing HUD Overlay (pointer-events-none wrapper so center 3D scene stays interactive!) */}
      {screenState === 'playing' && (
        <div className="fixed inset-0 z-20 flex flex-col justify-between p-2.5 md:p-3 pointer-events-none">
          {/* TOP BAR */}
          <header className="pointer-events-auto flex flex-wrap xl:flex-nowrap items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl border border-sky-500/30 bg-[#090e1a]/92 shadow-[0_8px_30px_rgba(0,0,0,0.65)]">
            {/* Left: Brand + Mode */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5">
                <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
                  <rect x="2" y="2" width="28" height="28" rx="6" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
                  <polygon points="18,5 10,17 16,17 13,27 23,14 17,14" fill="#f59e0b" />
                </svg>
                <span className="font-display font-bold text-sm tracking-wider text-white">
                  E-CIRCUIT
                </span>
              </div>

              <div className="hidden sm:flex items-center rounded-lg bg-slate-900 p-0.5 border border-slate-800">
                {(['free', 'challenge', 'learn'] as GameMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setGameMode(m);
                      if (m === 'challenge') setModalKind('challenges');
                      if (m === 'learn') setShowLearnCard(true);
                    }}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize cursor-pointer transition ${
                      gameMode === m
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Center: Master Voltage / Resistance / Power / Telemetry */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Master Voltage Slider */}
              <div className="flex items-center gap-1.5 bg-slate-900/90 px-2 py-1 rounded-lg border border-slate-800">
                <label className="text-[10px] font-mono-tech text-slate-400 uppercase" htmlFor="master-v-slider">
                  V
                </label>
                <input
                  id="master-v-slider"
                  type="range"
                  min={0}
                  max={220}
                  step={1}
                  value={masterVoltage}
                  onChange={(e) => {
                    setMasterVoltage(Number(e.target.value));
                    setUseMasterVoltage(true);
                  }}
                  className="w-16 md:w-20 lab-slider"
                />
                <span className="text-[11px] font-mono-tech font-bold text-sky-300 w-9 text-right">
                  {masterVoltage}V
                </span>
              </div>

              {/* Resistance Multiplier Slider */}
              <div className="hidden lg:flex items-center gap-1.5 bg-slate-900/90 px-2 py-1 rounded-lg border border-slate-800">
                <label className="text-[10px] font-mono-tech text-slate-400 uppercase" htmlFor="master-r-slider">
                  R
                </label>
                <input
                  id="master-r-slider"
                  type="range"
                  min={0.2}
                  max={5}
                  step={0.1}
                  value={resistanceScale}
                  onChange={(e) => setResistanceScale(Number(e.target.value))}
                  className="w-16 lab-slider"
                />
                <span className="text-[11px] font-mono-tech font-bold text-amber-300 w-8 text-right">
                  {resistanceScale.toFixed(1)}x
                </span>
              </div>

              {/* Live Ohm's Law Telemetry */}
              <div className="hidden md:flex items-center gap-2 px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono-tech">
                <span className="text-sky-300">{simResult.totalVoltage.toFixed(1)}V</span>
                <span className="text-slate-600">|</span>
                <span className="text-amber-300">{simResult.totalCurrent.toFixed(2)}A</span>
                <span className="text-slate-600">|</span>
                <span className="text-emerald-300">{simResult.totalPower.toFixed(1)}W</span>
              </div>

              {/* Big Red/Green Power ON/OFF */}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSwitchClick();
                  setMasterPowerOn((p) => !p);
                }}
                aria-label={masterPowerOn ? 'Turn Master Power OFF' : 'Turn Master Power ON'}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-display font-bold text-[11px] tracking-wide border transition cursor-pointer ${
                  masterPowerOn
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.4)]'
                    : 'bg-red-600 hover:bg-red-500 text-white border-red-400'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                {masterPowerOn ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* Right: Check / Undo / Redo / Save / Load / Clear / AI / Mute / Hide */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleCheckCircuit}
                aria-label="Check Circuit"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs cursor-pointer shrink-0 whitespace-nowrap"
                title="Check Circuit"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Check Circuit</span>
              </button>

              {gameMode === 'challenge' && (
                <button
                  type="button"
                  onClick={() => setModalKind('challenges')}
                  className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs border border-slate-700 cursor-pointer shrink-0 whitespace-nowrap"
                  title="Select Challenge (54 Levels)"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span className="font-mono-tech">#{activeChallenge.id}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                aria-label="Undo"
                title="Undo"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                aria-label="Redo"
                title="Redo"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setStorageModalTab('save')}
                aria-label="Save Circuit"
                title="Save Circuit as JSON"
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs border border-slate-700/80 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Save</span>
              </button>
              <button
                type="button"
                onClick={() => setStorageModalTab('saved')}
                aria-label="Saved Circuits"
                title="Load or Delete Saved Circuits"
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs border border-slate-700/80 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Load</span>
                {savedEntries.length > 0 && (
                  <span className="px-1 rounded bg-sky-500/25 text-sky-300 font-mono-tech text-[10px]">
                    {savedEntries.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setStorageModalTab('presets')}
                aria-label="Browse Demo Presets"
                title="Browse Starter Presets"
                className="hidden md:inline-flex px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-sky-300 border border-slate-700 cursor-pointer shrink-0 whitespace-nowrap"
              >
                Presets
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                aria-label="Clear All"
                title="Clear Workbench"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-600/30 text-slate-200 hover:text-red-300 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setAiOpen((v) => !v)}
                aria-label="Toggle AI Lab Engineer"
                title="AI Lab Engineer Assistant"
                className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium border cursor-pointer shrink-0 whitespace-nowrap ${
                  aiOpen
                    ? 'bg-sky-500 text-slate-950 border-sky-300'
                    : 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border-sky-500/40'
                }`}
              >
                <Bot className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">AI Help</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !muted;
                  setMuted(next);
                  soundEngine.setMuted(next);
                }}
                aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
                title="Mute [M]"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setHudCollapsed((v) => !v)}
                aria-label={hudCollapsed ? 'Expand Panels' : 'Collapse Panels'}
                title="Hide Side Panels"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              >
                {hudCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.silenceLoops();
                  setScreenState('paused');
                }}
                aria-label="Pause Game"
                title="Pause [Esc]"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
            </div>
          </header>

          {/* CRITICAL FAULT & CHECK CIRCUIT ALERTS (Top Center below bar) */}
          <div className="flex flex-col items-center gap-2 my-1 pointer-events-none">
            {simResult.shortCircuit && (
              <div
                role="alert"
                className="pointer-events-auto flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 text-white font-display font-bold text-xs md:text-sm shadow-[0_0_24px_rgba(220,38,38,0.8)] border border-red-300"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                SHORT CIRCUIT DETECTED! Check Wiring
              </div>
            )}

            {simResult.overVoltageAlert && (
              <div
                role="alert"
                className="pointer-events-auto flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-600 text-white font-display font-bold text-xs md:text-sm shadow-[0_0_24px_rgba(217,119,6,0.75)] border border-amber-300"
              >
                <Zap className="w-4 h-4 shrink-0" />
                OVER VOLTAGE! Component Burned
              </div>
            )}

            {checkFeedback && !checkFeedback.passed && (
              <div className="pointer-events-auto max-w-lg w-full p-3 rounded-xl bg-[#090e1a]/95 border border-amber-400/60 shadow-xl text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-amber-300">
                    {checkFeedback.summary}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCheckFeedback(null)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
                {checkFeedback.issues.map((iss, i) => (
                  <div key={i} className="text-red-300">
                    • {iss}
                  </div>
                ))}
                {checkFeedback.hints.map((h, i) => (
                  <div key={i} className="text-sky-300">
                    Tip: {h}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* MIDDLE WORKSPACE ROW: Left Toolbox | Unobstructed 3D Center | Right Inspector / AI */}
          <div className="flex-1 min-h-0 flex items-stretch justify-between gap-3 py-1 pointer-events-none">
            {/* Left Toolbox */}
            <div className="flex flex-col items-start h-full min-h-0">
              {!hudCollapsed && toolboxOpen ? (
                <ToolboxPanel
                  pendingPlaceType={pendingPlaceType}
                  onSelectPlaceType={setPendingPlaceType}
                  onQuickAdd={handleQuickAdd}
                  activeWireColor={activeWireColor}
                  onSelectWireColor={setActiveWireColor}
                  isOpen={toolboxOpen}
                  onClose={() => setToolboxOpen(false)}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setHudCollapsed(false);
                    setToolboxOpen(true);
                  }}
                  className="pointer-events-auto flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-500/35 bg-[#090e1a]/92 text-sky-300 hover:text-white text-xs font-semibold shadow-lg cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Parts Toolbox
                </button>
              )}
            </div>

            {/* Right Inspector / AI Assistant */}
            <div className="flex items-stretch gap-2.5 h-full min-h-0">
              {!hudCollapsed && selectedComponent && (
                <InspectorLearnPanel
                  component={selectedComponent}
                  simOut={simResult.components[selectedComponent.id]}
                  showLearnCard={showLearnCard}
                  onToggleLearnCard={() => setShowLearnCard((v) => !v)}
                  onUpdate={handleUpdateComponent}
                  onRotate={handleRotateComponent}
                  onDelete={handleDeleteComponent}
                  onClose={() => setSelectedId(null)}
                />
              )}
              {aiOpen && (
                <LabAssistantDrawer
                  isOpen={aiOpen}
                  onClose={() => setAiOpen(false)}
                  circuitSummary={circuitSummary}
                />
              )}
            </div>
          </div>

          {/* BOTTOM HINT & CAMERA BAR */}
          <footer className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl border border-slate-800 bg-[#090e1a]/92 text-xs">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <HelpCircle className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="text-slate-200 truncate">{smartHintText}</span>
              {gameMode === 'challenge' && (
                <button
                  type="button"
                  onClick={() => setToastMessage(`Wiring Hint (#${activeChallenge.id}): ${activeChallenge.hint}`)}
                  className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 text-[11px] font-medium shrink-0 cursor-pointer"
                >
                  Hint
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setGridSnap((g) => !g)}
                className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] border cursor-pointer ${
                  gridSnap
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                <Grid className="w-3 h-3" />
                Snap {gridSnap ? 'ON' : 'OFF'}
              </button>
              <span className="text-slate-700">|</span>
              <Camera className="w-3.5 h-3.5 text-slate-400 hidden sm:inline" />
              {(['iso', 'top', 'front'] as const).map((view) => (
                <button
                  key={view}
                  type="button"
                  onClick={() => engineRef.current?.setCameraPreset(view)}
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 uppercase font-mono-tech cursor-pointer"
                >
                  {view}
                </button>
              ))}
            </div>
          </footer>
        </div>
      )}

      {/* Floating Pin Hover Tooltip */}
      {hoveredPin && screenState === 'playing' && (
        <div
          className="fixed z-40 pointer-events-none px-2 py-1 rounded bg-slate-950/95 border border-sky-400/60 text-[11px] font-mono-tech text-sky-200 shadow-lg"
          style={{ left: hoveredPin.x + 12, top: hoveredPin.y - 28 }}
        >
          Pin: {hoveredPin.label} {hoveredPin.polarity ? `(${hoveredPin.polarity})` : ''}
        </div>
      )}

      {/* Challenge Browser Modal */}
      <ChallengeModal
        isOpen={modalKind === 'challenges'}
        activeChallengeId={activeChallengeId}
        completedIds={completedChallengeIds}
        onSelectChallenge={(ch) => {
          setGameMode('challenge');
          setActiveChallengeId(ch.id);
          setComponents([]);
          setWires([]);
          setCheckFeedback(null);
          setToastMessage(`Challenge #${ch.id}: ${ch.goalSummary}`);
        }}
        onClose={() => setModalKind(null)}
      />

      {/* Save / Load JSON & Presets Modal */}
      <SaveLoadModal
        isOpen={storageModalTab !== null}
        initialTab={storageModalTab ?? 'saved'}
        savedEntries={savedEntries}
        currentComponents={components}
        currentWires={wires}
        masterVoltage={masterVoltage}
        useMasterVoltage={useMasterVoltage}
        resistanceScale={resistanceScale}
        masterPowerOn={masterPowerOn}
        onSaveEntry={handleSaveEntry}
        onLoadEntry={handleLoadEntry}
        onDeleteEntry={handleDeleteEntry}
        onImportPayload={handleImportPayload}
        onLoadPreset={handleLoadPreset}
        onClose={() => setStorageModalTab(null)}
      />

      {/* PAUSE MODAL */}
      {screenState === 'paused' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Workbench Paused"
            className="w-full max-w-sm p-6 rounded-xl border border-sky-500/40 bg-[#090e1a] shadow-2xl text-center space-y-4"
          >
            <h2 className="font-display text-2xl font-bold text-white">Lab Paused</h2>
            <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-slate-900 border border-slate-800 font-mono-tech text-xs">
              <div>
                <div className="text-slate-400">PARTS</div>
                <div className="text-sky-300 font-bold text-sm">{components.length}</div>
              </div>
              <div>
                <div className="text-slate-400">WIRES</div>
                <div className="text-amber-300 font-bold text-sm">{wires.length}</div>
              </div>
              <div>
                <div className="text-slate-400">SOLVED</div>
                <div className="text-emerald-300 font-bold text-sm">{completedChallengeIds.length}/54</div>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setScreenState('playing')}
                className="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Resume Workbench
              </button>
              <button
                type="button"
                onClick={() => {
                  handleClearAll();
                  setScreenState('playing');
                }}
                className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Reset Table
              </button>
              <button
                type="button"
                onClick={() => setScreenState('title')}
                className="w-full py-2 rounded-lg text-slate-400 hover:text-white text-xs cursor-pointer"
              >
                Return to Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / CHALLENGE COMPLETE MODAL */}
      {screenState === 'gameover' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Challenge Passed"
            className="w-full max-w-md p-6 rounded-xl border border-emerald-400/50 bg-[#090e1a] shadow-[0_0_50px_rgba(16,185,129,0.25)] text-center space-y-4"
          >
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center text-emerald-300">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <div className="text-xs font-mono-tech uppercase tracking-widest text-emerald-400">
                Challenge #{activeChallenge.id} Verified
              </div>
              <h2 className="font-display text-2xl font-bold text-white mt-1">
                {activeChallenge.title}
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                {checkFeedback?.summary ?? 'Circuit passed live Ohm’s Law simulation!'}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-slate-900 border border-slate-800 font-mono-tech text-xs">
              <div>
                <div className="text-slate-400">VOLTAGE</div>
                <div className="text-sky-300 font-bold text-sm">{simResult.totalVoltage.toFixed(1)}V</div>
              </div>
              <div>
                <div className="text-slate-400">CURRENT</div>
                <div className="text-amber-300 font-bold text-sm">{simResult.totalCurrent.toFixed(2)}A</div>
              </div>
              <div>
                <div className="text-slate-400">POWER</div>
                <div className="text-emerald-300 font-bold text-sm">{simResult.totalPower.toFixed(1)}W</div>
              </div>
            </div>

            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-400/40 text-xs">
              <span className="font-display font-bold text-amber-300">+100 XP Reward Earned</span>
              <span className="font-mono-tech text-emerald-300">
                {engineerRank.rank} · {engineerRank.xp} XP ({completedChallengeIds.length}/54)
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                data-start="true"
                onClick={() => {
                  const nextCh = CHALLENGES.find((c) => c.id === activeChallenge.id + 1) ?? CHALLENGES[0];
                  setActiveChallengeId(nextCh.id);
                  setComponents([]);
                  setWires([]);
                  setCheckFeedback(null);
                  setScreenState('playing');
                  setToastMessage(`Challenge #${nextCh.id}: ${nextCh.goalSummary}`);
                }}
                className="flex-1 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
              >
                Next Challenge
              </button>
              <button
                type="button"
                onClick={() => {
                  setGameMode('free');
                  setScreenState('playing');
                }}
                className="flex-1 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium cursor-pointer"
              >
                Continue Free Build
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
