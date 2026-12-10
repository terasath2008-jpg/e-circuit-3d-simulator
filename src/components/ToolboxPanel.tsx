import React, { useMemo, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Cable,
  Cog,
  Cpu,
  Lightbulb,
  Search,
  ToggleRight,
  X,
} from 'lucide-react';
import {
  CATEGORY_META,
  COMPONENT_LIST,
  WIRE_COLORS,
} from '../data/componentCatalog';
import type {
  ComponentCategory,
  ComponentTypeId,
  WireColorId,
} from '../types/circuit';

interface ToolboxPanelProps {
  pendingPlaceType: ComponentTypeId | null;
  onSelectPlaceType: (type: ComponentTypeId | null) => void;
  onQuickAdd: (type: ComponentTypeId) => void;
  activeWireColor: WireColorId;
  onSelectWireColor: (c: WireColorId) => void;
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORY_ICONS: Record<ComponentCategory, React.ReactNode> = {
  power: <BatteryCharging className="w-3.5 h-3.5" />,
  switches: <ToggleRight className="w-3.5 h-3.5" />,
  output: <Lightbulb className="w-3.5 h-3.5" />,
  passive: <Cpu className="w-3.5 h-3.5" />,
  machines: <Cog className="w-3.5 h-3.5" />,
  meters: <Activity className="w-3.5 h-3.5" />,
  wires: <Cable className="w-3.5 h-3.5" />,
};

export const ToolboxPanel: React.FC<ToolboxPanelProps> = ({
  pendingPlaceType,
  onSelectPlaceType,
  onQuickAdd,
  activeWireColor,
  onSelectWireColor,
  isOpen,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<ComponentCategory>('power');

  const filteredComponents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q) {
      return COMPONENT_LIST.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.shortDesc.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
      );
    }
    if (activeCategory === 'wires') return [];
    return COMPONENT_LIST.filter((c) => c.category === activeCategory);
  }, [search, activeCategory]);

  if (!isOpen) return null;

  return (
    <aside
      aria-label="Component Toolbox"
      className="pointer-events-auto w-64 max-w-[82vw] h-full flex flex-col rounded-xl border border-sky-500/25 bg-[#090e1a]/94 shadow-[0_12px_40px_rgba(0,0,0,0.65)] overflow-hidden"
    >
      {/* Header + Search */}
      <div className="p-2.5 border-b border-slate-800 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-mono-tech uppercase tracking-widest text-sky-400 font-semibold">
            Lab Toolbox · Free
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Toolbox"
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search 38+ parts..."
            aria-label="Search components"
            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-md bg-slate-900 border border-slate-700/80 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
        </div>
      </div>

      {/* Category Tabs */}
      {!search.trim() && (
        <div className="grid grid-cols-2 gap-1 p-2 border-b border-slate-800/80 bg-slate-950/40">
          {CATEGORY_META.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded text-[11px] font-medium transition cursor-pointer ${
                activeCategory === cat.id
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-400/50'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 border border-transparent'
              }`}
            >
              <span style={{ color: cat.accent }}>{CATEGORY_ICONS[cat.id]}</span>
              <span className="truncate">{cat.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Wire Color Selector */}
      <div className="px-2.5 py-2 border-b border-slate-800/80 flex items-center justify-between gap-2 bg-slate-900/40">
        <span className="text-[10px] font-mono-tech uppercase tracking-wider text-slate-400">
          Wire Color
        </span>
        <div className="flex items-center gap-1.5">
          {WIRE_COLORS.map((wc) => (
            <button
              key={wc.id}
              type="button"
              title={wc.label}
              aria-label={`Select ${wc.label} wire`}
              onClick={() => onSelectWireColor(wc.id)}
              className={`w-4 h-4 rounded-full border transition cursor-pointer ${
                activeWireColor === wc.id
                  ? 'ring-2 ring-sky-400 border-white scale-110'
                  : 'border-slate-600 opacity-75 hover:opacity-100'
              }`}
              style={{ backgroundColor: wc.hex }}
            />
          ))}
        </div>
      </div>

      {/* Component List */}
      <div className="flex-1 overflow-y-auto lab-scroll p-2 space-y-1.5">
        {activeCategory === 'wires' && !search.trim() ? (
          <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 text-xs text-slate-300 space-y-2">
            <div className="font-semibold text-sky-300">3D Curved Copper Wires</div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Pick a wire color above, then click or drag from any component pin (+) to another pin on the 3D workbench.
            </p>
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {WIRE_COLORS.map((wc) => (
                <button
                  key={wc.id}
                  type="button"
                  onClick={() => onSelectWireColor(wc.id)}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded border text-[11px] cursor-pointer ${
                    activeWireColor === wc.id
                      ? 'border-sky-400 bg-sky-500/15 text-white'
                      : 'border-slate-700 bg-slate-900 text-slate-300'
                  }`}
                >
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: wc.hex }} />
                  {wc.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          filteredComponents.map((item) => {
            const isArmed = pendingPlaceType === item.type;
            return (
              <div
                key={item.type}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/ecircuit-type', item.type);
                  onSelectPlaceType(item.type);
                }}
                className={`group rounded-lg border p-2 transition ${
                  isArmed
                    ? 'bg-sky-500/20 border-sky-400'
                    : 'bg-slate-900/75 border-slate-800 hover:border-sky-500/45'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectPlaceType(isArmed ? null : item.type)}
                    className="text-left flex-1 cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-slate-100 leading-tight">
                      {item.name}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                      {item.shortDesc}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickAdd(item.type)}
                    aria-label={`Add ${item.name} to workbench`}
                    className="shrink-0 px-2 py-1 rounded text-[10px] font-mono-tech font-semibold bg-sky-500/20 hover:bg-sky-500 text-sky-300 hover:text-slate-950 border border-sky-500/40 transition cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Placement Hint Footer */}
      {pendingPlaceType && (
        <div className="px-2.5 py-2 bg-sky-500/20 border-t border-sky-400/40 flex items-center justify-between text-[11px] text-sky-200">
          <span>Click workbench to place</span>
          <button
            type="button"
            onClick={() => onSelectPlaceType(null)}
            className="text-sky-300 underline cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}
    </aside>
  );
};
