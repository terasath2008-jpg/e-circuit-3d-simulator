export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'free' | 'challenge' | 'learn';

export type ComponentCategory =
  | 'power'
  | 'switches'
  | 'output'
  | 'passive'
  | 'machines'
  | 'meters'
  | 'wires';

export type ComponentTypeId =
  // Power
  | 'battery_aa'
  | 'battery_car'
  | 'dc_supply'
  | 'ac_generator'
  | 'solar_panel'
  | 'power_bank'
  // Switches & Controls
  | 'switch_spst'
  | 'switch_spdt'
  | 'switch_dpdt'
  | 'push_button'
  | 'relay_module'
  | 'joystick'
  // Output Devices
  | 'led'
  | 'bulb'
  | 'dc_fan'
  | 'dc_motor'
  | 'buzzer'
  | 'heater_coil'
  | 'vibration_motor'
  // Passive
  | 'resistor'
  | 'capacitor'
  | 'inductor'
  | 'potentiometer'
  | 'ldr_sensor'
  | 'thermistor'
  | 'pir_sensor'
  // Heavy Machines
  | 'ac_induction_motor'
  | 'water_pump'
  | 'air_cooler'
  | 'washing_motor'
  | 'transformer'
  | 'inverter'
  | 'electric_drill'
  | 'crane_motor'
  // Meters & Tools
  | 'voltmeter'
  | 'ammeter'
  | 'multimeter'
  | 'oscilloscope'
  | 'breadboard'
  | 'pcb_board'
  | 'soldering_iron';

export type WireColorId = 'red' | 'black' | 'yellow' | 'blue' | 'green' | 'white';

export interface PinDefinition {
  id: string;
  label: string;
  polarity?: '+' | '-' | 'AC' | 'COM' | 'NO' | 'NC' | 'IN' | 'OUT' | 'WIPER' | 'SIG';
  /** Local position relative to component origin [x, y, z] in world units */
  offset: [number, number, number];
}

export interface ComponentDefinition {
  type: ComponentTypeId;
  name: string;
  category: Exclude<ComponentCategory, 'wires'>;
  shortDesc: string;
  pins: PinDefinition[];
  defaultVoltage?: number;
  minVoltage?: number;
  maxVoltageSetting?: number;
  defaultResistance?: number;
  maxSafeVoltage: number;
  maxSafeCurrent: number;
  isAC?: boolean;
  supportsColor?: boolean;
  /** Learn Mode Metadata */
  learn: {
    functionDesc: string;
    realLifeUse: string;
    howToConnect: string;
    symbolCode: string;
  };
}

export interface ComponentInstance {
  id: string;
  type: ComponentTypeId;
  name: string;
  /** World X/Z grid coordinates on the workbench */
  x: number;
  z: number;
  /** Rotation in radians around Y (0, PI/2, PI, 3*PI/2) */
  rotationY: number;
  /** Electrical adjustable properties */
  voltage: number;
  resistance: number;
  color: string;
  /** Interactive component states */
  switchOn: boolean;
  dpdtState: boolean;
  pressed: boolean;
  potPosition: number; // 0..1
  sensorValue: number; // 0..1 (light for LDR, temp for thermistor, motion for PIR)
  /** Failure state */
  burned: boolean;
  burnReason?: string;
  /** Capacitor / dynamic state */
  storedVoltage?: number;
}

export interface WireInstance {
  id: string;
  fromCompId: string;
  fromPinId: string;
  toCompId: string;
  toPinId: string;
  color: WireColorId;
}

export interface ComponentSimOutput {
  id: string;
  voltageDrop: number;
  current: number;
  powerWatts: number;
  active: boolean;
  /** -1 reverse, 0 stopped, +1 forward */
  direction: -1 | 0 | 1;
  /** Normalized intensity 0..1+ for LED glow, fan RPM, heater heat */
  intensity: number;
  /** RPM for motors/fans */
  rpm: number;
  /** Relay energized state */
  relayEnergized: boolean;
  /** Newly burned on this step */
  newlyBurned: boolean;
  overVoltage: boolean;
  isAC: boolean;
  pinVoltages: Record<string, number>;
}

export interface WireSimOutput {
  id: string;
  current: number; // signed: >0 means from -> to, <0 means to -> from
  voltage: number;
  isShorted: boolean;
  isAC: boolean;
}

export interface CircuitSimulationResult {
  masterPowerOn: boolean;
  totalVoltage: number;
  totalCurrent: number;
  totalPower: number;
  equivalentResistance: number;
  shortCircuit: boolean;
  shortCircuitMessage: string | null;
  overVoltageAlert: string | null;
  components: Record<string, ComponentSimOutput>;
  wires: Record<string, WireSimOutput>;
  newlyBurnedIds: string[];
}

export interface ChallengeCheckResult {
  passed: boolean;
  summary: string;
  issues: string[];
  hints: string[];
}

export interface ChallengeDefinition {
  id: number;
  title: string;
  tier: 'Fundamentals' | 'Switching & Control' | 'Sensors & Passives' | 'Heavy Industrial' | 'Master Lab';
  description: string;
  goalSummary: string;
  hint: string;
  requiredTypes: ComponentTypeId[];
  evaluate: (
    components: ComponentInstance[],
    wires: WireInstance[],
    sim: CircuitSimulationResult
  ) => ChallengeCheckResult;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}
