import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FolderOpen,
  Layers,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CIRCUIT_PRESETS, type CircuitPreset } from '../simulation/challenges';
import {
  parseCircuitJson,
  serializeCircuitState,
  type SavedCircuitEntry,
  type SerializedCircuitPayload,
} from '../utils/circuitStorage';
import type { ComponentInstance, WireInstance } from '../types/circuit';

export type SaveLoadTab = 'save' | 'saved' | 'presets';

interface SaveLoadModalProps {
  isOpen: boolean;
  initialTab: SaveLoadTab;
  savedEntries: SavedCircuitEntry[];
  currentComponents: ComponentInstance[];
  currentWires: WireInstance[];
  masterVoltage: number;
  useMasterVoltage: boolean;
  resistanceScale: number;
  masterPowerOn: boolean;
  onSaveEntry: (payload: SerializedCircuitPayload) => void;
  onLoadEntry: (entry: SavedCircuitEntry) => void;
  onDeleteEntry: (id: string) => void;
  onImportPayload: (payload: SerializedCircuitPayload) => void;
  onLoadPreset: (preset: CircuitPreset) => void;
  onClose: () => void;
}

function downloadJsonFile(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const SaveLoadModal: React.FC<SaveLoadModalProps> = ({
  isOpen,
  initialTab,
  savedEntries,
  currentComponents,
  currentWires,
  masterVoltage,
  useMasterVoltage,
  resistanceScale,
  masterPowerOn,
  onSaveEntry,
  onLoadEntry,
  onDeleteEntry,
  onImportPayload,
  onLoadPreset,
  onClose,
}) => {
  const [tab, setTab] = useState<SaveLoadTab>(initialTab);
  const [circuitName, setCircuitName] = useState('My Lab Circuit');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setSaveError(null);
      setImportError(null);
      setCopiedJson(false);
      setCircuitName((prev) =>
        prev.trim() ? prev : `Lab Circuit #${savedEntries.length + 1}`
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTab]);

  const previewPayload = useMemo(
    () =>
      serializeCircuitState({
        name: circuitName.trim() || 'Untitled Circuit',
        components: currentComponents,
        wires: currentWires,
        masterVoltage,
        useMasterVoltage,
        resistanceScale,
        masterPowerOn,
      }),
    [
      circuitName,
      currentComponents,
      currentWires,
      masterVoltage,
      useMasterVoltage,
      resistanceScale,
      masterPowerOn,
    ]
  );

  const formattedJson = useMemo(() => JSON.stringify(previewPayload, null, 2), [previewPayload]);

  if (!isOpen) return null;

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = circuitName.trim();
    if (!trimmed) {
      setSaveError('Please enter a name for your circuit before saving.');
      return;
    }
    setSaveError(null);
    onSaveEntry({ ...previewPayload, name: trimmed });
    setTab('saved');
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(formattedJson);
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      setSaveError('Clipboard copy was blocked; use Download .json instead.');
    }
  };

  const handleImportSubmit = () => {
    const parsed = parseCircuitJson(importText);
    if (!parsed.ok || !parsed.payload) {
      setImportError(parsed.error ?? 'Could not parse JSON.');
      return;
    }
    setImportError(null);
    onImportPayload(parsed.payload);
    setImportText('');
    setShowImport(false);
    onClose();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseCircuitJson(content);
      if (!parsed.ok || !parsed.payload) {
        setImportError(parsed.error ?? 'Invalid circuit JSON file.');
        return;
      }
      setImportError(null);
      onImportPayload(parsed.payload);
      onClose();
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 pointer-events-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Save & Load Circuits"
        className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-xl border border-sky-500/40 bg-[#090e1a] shadow-[0_24px_70px_rgba(0,0,0,0.88)] overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-900/70">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-sky-400" />
            <h2 className="font-display font-bold text-base text-white">
              Circuit Storage & Presets
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close storage modal"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-slate-800 bg-slate-950/60">
          <button
            type="button"
            onClick={() => setTab('save')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              tab === 'save'
                ? 'bg-sky-500 text-slate-950'
                : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            Save Current
          </button>
          <button
            type="button"
            onClick={() => setTab('saved')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              tab === 'saved'
                ? 'bg-sky-500 text-slate-950'
                : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Saved Circuits ({savedEntries.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('presets')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              tab === 'presets'
                ? 'bg-sky-500 text-slate-950'
                : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Starter Presets ({CIRCUIT_PRESETS.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto lab-scroll p-4">
          {tab === 'save' && (
            <form onSubmit={handleSaveSubmit} className="space-y-4">
              <div className="p-3.5 rounded-lg bg-slate-900/90 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-medium">Current Workbench Snapshot</span>
                  <span className="font-mono-tech text-sky-300">
                    {currentComponents.length} parts · {currentWires.length} wires
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="circuit-save-name"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Circuit Name
                  </label>
                  <input
                    id="circuit-save-name"
                    type="text"
                    value={circuitName}
                    onChange={(e) => {
                      setCircuitName(e.target.value);
                      if (saveError) setSaveError(null);
                    }}
                    placeholder="e.g. Dual Fan DPDT Rig"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  {saveError && (
                    <p className="text-xs text-red-400 mt-1.5">{saveError}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-xs cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save to Browser
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const slug = (circuitName.trim() || 'ecircuit')
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-');
                      downloadJsonFile(`${slug}.json`, previewPayload);
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-medium border border-slate-700 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download .json
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 cursor-pointer"
                  >
                    {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedJson ? 'Copied!' : 'Copy JSON'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRawJson((v) => !v)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs border border-slate-700 cursor-pointer ml-auto"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    {showRawJson ? 'Hide JSON' : 'View Raw JSON'}
                  </button>
                </div>
              </div>

              {showRawJson && (
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="text-[11px] font-mono-tech text-slate-400 mb-1.5">
                    Serialized JSON Payload
                  </div>
                  <pre className="max-h-48 overflow-auto lab-scroll text-[11px] font-mono-tech text-emerald-300 leading-relaxed">
                    {formattedJson}
                  </pre>
                </div>
              )}
            </form>
          )}

          {tab === 'saved' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-400">
                  Saved in browser localStorage as structured JSON.
                </p>
                <button
                  type="button"
                  onClick={() => setShowImport((v) => !v)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs border border-slate-700 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {showImport ? 'Hide JSON Import' : 'Import JSON'}
                </button>
              </div>

              {showImport && (
                <div className="p-3 rounded-lg bg-slate-900 border border-sky-500/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="import-json-text" className="text-xs font-semibold text-white">
                      Paste Circuit JSON or Upload File
                    </label>
                    <label className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-sky-300 border border-slate-700 cursor-pointer">
                      Choose .json File
                      <input
                        type="file"
                        accept=".json,application/json"
                        onChange={handleFileUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <textarea
                    id="import-json-text"
                    rows={4}
                    value={importText}
                    onChange={(e) => {
                      setImportText(e.target.value);
                      if (importError) setImportError(null);
                    }}
                    placeholder='{"version":1,"name":"My Circuit","components":[...],"wires":[...]}'
                    className="w-full p-2 rounded bg-slate-950 border border-slate-700 text-[11px] font-mono-tech text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-sky-400"
                  />
                  {importError && <p className="text-xs text-red-400">{importError}</p>}
                  <button
                    type="button"
                    onClick={handleImportSubmit}
                    className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer"
                  >
                    Load Pasted JSON
                  </button>
                </div>
              )}

              {savedEntries.length === 0 ? (
                <div className="p-8 rounded-xl border border-dashed border-slate-800 bg-slate-900/40 text-center space-y-2">
                  <FolderOpen className="w-8 h-8 text-slate-500 mx-auto" />
                  <div className="font-display font-semibold text-sm text-slate-200">
                    No Saved Circuits Yet
                  </div>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    Build a circuit on the 3D workbench and click Save Current to store it in your browser.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('save')}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Current Circuit
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {savedEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-3 rounded-lg border border-slate-800 bg-slate-900/80 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-display font-bold text-sm text-white truncate">
                          {entry.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tech text-slate-400 mt-0.5">
                          <span className="text-sky-300">{entry.componentCount} parts</span>
                          <span>·</span>
                          <span className="text-amber-300">{entry.wireCount} wires</span>
                          <span>·</span>
                          <span>{new Date(entry.savedAt).toLocaleString()}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          aria-label={`Load ${entry.name}`}
                          onClick={() => {
                            onLoadEntry(entry);
                            onClose();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer"
                        >
                          Load
                        </button>
                        <button
                          type="button"
                          aria-label={`Download JSON for ${entry.name}`}
                          title="Export JSON"
                          onClick={() => {
                            const slug = entry.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                            downloadJsonFile(`${slug || 'circuit'}.json`, entry.payload);
                          }}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${entry.name}`}
                          title={`Delete ${entry.name}`}
                          onClick={() => onDeleteEntry(entry.id)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-600/30 text-slate-300 hover:text-red-300 border border-slate-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'presets' && (
            <div className="space-y-2.5">
              {CIRCUIT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onLoadPreset(preset);
                    onClose();
                  }}
                  className="w-full p-3.5 rounded-lg border border-slate-800 hover:border-sky-400 bg-slate-900/80 text-left transition cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-display font-bold text-sm text-white">
                      {preset.name}
                    </div>
                    <span className="text-[11px] font-mono-tech text-sky-300">
                      {preset.components.length} parts · {preset.wires.length} wires
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-1">{preset.description}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
