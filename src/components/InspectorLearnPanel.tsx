import React from 'react';
import { BookOpen, Flame, RotateCw, Trash2, X } from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/componentCatalog';
import type { ComponentInstance, ComponentSimOutput } from '../types/circuit';

interface InspectorLearnPanelProps {
  component: ComponentInstance | null;
  simOut: ComponentSimOutput | undefined;
  showLearnCard: boolean;
  onToggleLearnCard: () => void;
  onUpdate: (id: string, patch: Partial<ComponentInstance>) => void;
  onRotate: (id: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const LED_COLORS = [
  { label: 'Red', hex: '#ef4444' },
  { label: 'Green', hex: '#22c55e' },
  { label: 'Blue', hex: '#3b82f6' },
  { label: 'Yellow', hex: '#eab308' },
  { label: 'White', hex: '#f8fafc' },
  { label: 'RGB Cyan', hex: '#06b6d4' },
];

export const InspectorLearnPanel: React.FC<InspectorLearnPanelProps> = ({
  component,
  simOut,
  showLearnCard,
  onToggleLearnCard,
  onUpdate,
  onRotate,
  onDelete,
  onClose,
}) => {
  if (!component) return null;
  const def = COMPONENT_CATALOG[component.type];
  const isPower = def.category === 'power';
  const hasResistance =
    component.type === 'resistor' ||
    component.type === 'potentiometer' ||
    component.type === 'inductor';

  return (
    <aside
      aria-label="Component Inspector"
      className="pointer-events-auto w-72 max-w-[85vw] max-h-full flex flex-col rounded-xl border border-sky-500/30 bg-[#090e1a]/94 shadow-[0_12px_40px_rgba(0,0,0,0.7)] overflow-hidden"
    >
      {/* Header */}
      <div className="px-3 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] font-mono-tech uppercase tracking-widest text-sky-400">
            {def.category}
          </div>
          <h3 className="text-sm font-display font-bold text-white truncate">
            {def.name}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Inspector"
          className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3 overflow-y-auto lab-scroll space-y-3">
        {/* Burned Fault Banner */}
        {component.burned && (
          <div className="p-2.5 rounded-lg bg-red-500/20 border border-red-500/60 text-xs text-red-200 flex items-start gap-2">
            <Flame className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-red-300">COMPONENT BURNED</div>
              <div className="text-[11px] text-red-200/90 mt-0.5">
                {component.burnReason ?? 'Exceeded safe voltage/current limit.'}
              </div>
              <button
                type="button"
                onClick={() => onUpdate(component.id, { burned: false, burnReason: undefined })}
                className="mt-1.5 px-2 py-0.5 rounded bg-red-500/30 hover:bg-red-500/50 text-[11px] font-semibold cursor-pointer"
              >
                Repair Component
              </button>
            </div>
          </div>
        )}

        {/* Live Electrical Readout */}
        <div className="grid grid-cols-3 gap-1.5 p-2 rounded-lg bg-slate-900/90 border border-slate-800 text-center">
          <div>
            <div className="text-[10px] text-slate-400">VOLTS</div>
            <div className="text-xs font-mono-tech font-bold text-sky-300">
              {(simOut?.voltageDrop ?? 0).toFixed(2)}V
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">CURRENT</div>
            <div className="text-xs font-mono-tech font-bold text-amber-300">
              {Math.abs(simOut?.current ?? 0) < 1
                ? `${(Math.abs(simOut?.current ?? 0) * 1000).toFixed(0)}mA`
                : `${Math.abs(simOut?.current ?? 0).toFixed(2)}A`}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">STATUS</div>
            <div
              className={`text-xs font-mono-tech font-bold ${
                component.burned
                  ? 'text-red-400'
                  : simOut?.active
                    ? 'text-emerald-400'
                    : 'text-slate-500'
              }`}
            >
              {component.burned ? 'BURNED' : simOut?.active ? 'ACTIVE' : 'IDLE'}
            </div>
          </div>
        </div>

        {/* Adjustable Voltage for Power Sources & Inverter */}
        {(isPower || component.type === 'inverter') && (
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Voltage Output</span>
              <span className="font-mono-tech font-bold text-sky-300">
                {component.voltage.toFixed(1)} V
              </span>
            </div>
            <input
              type="range"
              min={def.minVoltage ?? 1.5}
              max={def.maxVoltageSetting ?? 220}
              step={0.5}
              value={component.voltage}
              onChange={(e) => onUpdate(component.id, { voltage: Number(e.target.value) })}
              aria-label="Component Voltage"
              className="w-full lab-slider"
            />
          </div>
        )}

        {/* Adjustable Resistance */}
        {hasResistance && (
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Resistance</span>
              <span className="font-mono-tech font-bold text-amber-300">
                {component.resistance >= 1000
                  ? `${(component.resistance / 1000).toFixed(1)} kΩ`
                  : `${component.resistance} Ω`}
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={10000}
              step={10}
              value={component.resistance}
              onChange={(e) => onUpdate(component.id, { resistance: Number(e.target.value) })}
              aria-label="Component Resistance"
              className="w-full lab-slider"
            />
          </div>
        )}

        {/* Potentiometer / Joystick Wiper */}
        {(component.type === 'potentiometer' || component.type === 'joystick') && (
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">
                {component.type === 'joystick' ? 'Stick Deflection' : 'Rotary Dial'}
              </span>
              <span className="font-mono-tech text-sky-300">
                {Math.round(component.potPosition * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={component.potPosition}
              onChange={(e) => onUpdate(component.id, { potPosition: Number(e.target.value) })}
              aria-label="Dial position"
              className="w-full lab-slider"
            />
          </div>
        )}

        {/* Sensors (Solar, LDR, Thermistor, PIR) */}
        {(component.type === 'solar_panel' ||
          component.type === 'ldr_sensor' ||
          component.type === 'thermistor' ||
          component.type === 'pir_sensor') && (
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">
                {component.type === 'thermistor'
                  ? 'Temperature'
                  : component.type === 'pir_sensor'
                    ? 'Motion Trigger'
                    : 'Light Intensity'}
              </span>
              <span className="font-mono-tech text-emerald-300">
                {Math.round(component.sensorValue * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={component.sensorValue}
              onChange={(e) => onUpdate(component.id, { sensorValue: Number(e.target.value) })}
              aria-label="Sensor Input"
              className="w-full lab-slider"
            />
          </div>
        )}

        {/* Interactive Switch / Button Toggles */}
        {(component.type === 'switch_spst' ||
          component.type === 'switch_spdt' ||
          component.type === 'push_button') && (
          <button
            type="button"
            onClick={() => onUpdate(component.id, { switchOn: !component.switchOn })}
            className={`w-full py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              component.switchOn
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                : 'bg-slate-800 border-slate-600 text-slate-300'
            }`}
          >
            {component.type === 'switch_spdt'
              ? `Throw: ${component.switchOn ? 'Terminal B' : 'Terminal A'}`
              : component.switchOn
                ? 'State: CLOSED (ON)'
                : 'State: OPEN (OFF)'}
          </button>
        )}

        {component.type === 'switch_dpdt' && (
          <button
            type="button"
            onClick={() => onUpdate(component.id, { dpdtState: !component.dpdtState })}
            className="w-full py-2 rounded-lg text-xs font-semibold border bg-sky-500/20 border-sky-400 text-sky-200 hover:bg-sky-500/30 transition cursor-pointer"
          >
            Flip DPDT Polarity ({component.dpdtState ? 'B-Side / REV' : 'A-Side / FWD'})
          </button>
        )}

        {/* Color Swatches for LED & Push Button */}
        {def.supportsColor && (
          <div className="space-y-1.5">
            <div className="text-xs text-slate-300">Component Color</div>
            <div className="flex flex-wrap gap-1.5">
              {(component.type === 'push_button'
                ? LED_COLORS.slice(0, 2)
                : LED_COLORS
              ).map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => onUpdate(component.id, { color: c.hex })}
                  className={`px-2 py-1 rounded text-[10px] border flex items-center gap-1 cursor-pointer ${
                    component.color === c.hex
                      ? 'border-white bg-slate-800 text-white'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: c.hex }}
                  />
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Action Row: Rotate / Learn Card / Delete */}
        <div className="grid grid-cols-3 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => onRotate(component.id)}
            className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs border border-slate-700 cursor-pointer"
            title="Rotate 90° (R)"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Rotate
          </button>
          <button
            type="button"
            onClick={onToggleLearnCard}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs border cursor-pointer ${
              showLearnCard
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Learn
          </button>
          <button
            type="button"
            onClick={() => onDelete(component.id)}
            className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/30 text-red-300 text-xs border border-red-500/35 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>

        {/* Learn Mode Pin Diagram & Engineering Card */}
        {showLearnCard && (
          <div className="p-2.5 rounded-lg bg-emerald-950/35 border border-emerald-500/40 space-y-2 text-xs">
            <div className="font-display font-bold text-emerald-300 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              Engineering Pin Guide
            </div>

            {/* Interactive SVG Pinout Diagram */}
            <svg viewBox="0 0 220 76" className="w-full h-18 rounded bg-slate-950/90 border border-slate-800">
              <rect x="60" y="16" width="100" height="44" rx="6" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
              <text x="110" y="42" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontFamily="monospace">
                {def.learn.symbolCode}
              </text>
              {def.pins.slice(0, 6).map((p, idx) => {
                const isLeft = idx % 2 === 0;
                const row = Math.floor(idx / 2);
                const y = 24 + row * 14;
                const x1 = isLeft ? 34 : 160;
                const x2 = isLeft ? 60 : 186;
                const tx = isLeft ? 30 : 190;
                return (
                  <g key={p.id}>
                    <line x1={x1} y1={y} x2={x2} y2={y} stroke="#eab308" strokeWidth="2" />
                    <circle cx={isLeft ? x1 : x2} cy={y} r="3" fill={p.polarity === '+' ? '#ef4444' : '#38bdf8'} />
                    <text
                      x={tx}
                      y={y + 3}
                      textAnchor={isLeft ? 'end' : 'start'}
                      fill="#94a3b8"
                      fontSize="8.5"
                      fontFamily="monospace"
                    >
                      {p.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div>
              <div className="text-[10px] uppercase tracking-wider text-emerald-400 font-semibold">Function</div>
              <p className="text-[11px] text-slate-300 leading-relaxed">{def.learn.functionDesc}</p>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-emerald-400 font-semibold">Real-Life Use</div>
              <p className="text-[11px] text-slate-300 leading-relaxed">{def.learn.realLifeUse}</p>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-emerald-400 font-semibold">How to Connect</div>
              <p className="text-[11px] text-sky-200 leading-relaxed">{def.learn.howToConnect}</p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
