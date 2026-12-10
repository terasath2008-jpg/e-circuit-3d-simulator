import { COMPONENT_CATALOG } from '../data/componentCatalog';
import { solveCircuit } from './circuitSolver';
import type {
  ChallengeCheckResult,
  ChallengeDefinition,
  ComponentInstance,
  ComponentTypeId,
  CircuitSimulationResult,
  WireInstance,
} from '../types/circuit';

function checkBaseFaults(
  components: ComponentInstance[],
  sim: CircuitSimulationResult,
  requiredTypes: ComponentTypeId[]
): { ok: boolean; issues: string[]; hints: string[] } {
  const issues: string[] = [];
  const hints: string[] = [];

  if (!sim.masterPowerOn) {
    issues.push('Master Power switch is OFF.');
    hints.push('Click the big green/red POWER button in the top bar to energize the workbench.');
  }
  if (sim.shortCircuit) {
    issues.push('Short circuit detected across power terminals!');
    hints.push('Remove the direct red-highlighted wire bridging (+) and (-) and place a load or resistor in series.');
  }
  const burned = components.filter((c) => c.burned);
  if (burned.length > 0) {
    for (const b of burned) {
      issues.push(`${b.name} burned out: ${b.burnReason ?? 'Over-voltage'}`);
    }
    hints.push('Delete and replace burned components, lower the supply voltage, or add a current-limiting Resistor.');
  }

  for (const req of requiredTypes) {
    if (!components.some((c) => c.type === req)) {
      const def = COMPONENT_CATALOG[req];
      issues.push(`Missing required component: ${def.name}.`);
      hints.push(`Drag or click "${def.name}" from the left Toolbox onto the workbench.`);
    }
  }

  return { ok: issues.length === 0, issues, hints };
}

function makeTargetChallenge(
  id: number,
  title: string,
  tier: ChallengeDefinition['tier'],
  description: string,
  goalSummary: string,
  hint: string,
  requiredTypes: ComponentTypeId[],
  targetType: ComponentTypeId,
  opts?: {
    requirePowerTypes?: ComponentTypeId[];
    requireMinVoltage?: number;
    requireMaxVoltage?: number;
    requireReversible?: boolean;
    requireSwitchActive?: ComponentTypeId;
    requireMeterReading?: boolean;
    customCheck?: (
      comps: ComponentInstance[],
      wires: WireInstance[],
      sim: CircuitSimulationResult
    ) => string | null;
  }
): ChallengeDefinition {
  return {
    id,
    title,
    tier,
    description,
    goalSummary,
    hint,
    requiredTypes,
    evaluate: (components, wires, sim): ChallengeCheckResult => {
      const base = checkBaseFaults(components, sim, requiredTypes);
      const issues = [...base.issues];
      const hints = [...base.hints];

      if (opts?.requirePowerTypes) {
        const hasAny = opts.requirePowerTypes.some((pt) =>
          components.some((c) => c.type === pt)
        );
        if (!hasAny) {
          const names = opts.requirePowerTypes.map((pt) => COMPONENT_CATALOG[pt].name).join(' or ');
          issues.push(`Circuit needs power from ${names}.`);
          hints.push(`Add ${names} and wire its terminals into the loop.`);
        }
      }

      const targets = components.filter((c) => c.type === targetType);
      const activeTarget = targets.find((t) => sim.components[t.id]?.active);

      if (targets.length > 0 && !activeTarget && sim.masterPowerOn && !sim.shortCircuit) {
        const tName = COMPONENT_CATALOG[targetType].name;
        issues.push(`${tName} is not receiving power (0 mA current).`);
        // Give pinpoint wiring diagnostic
        const hasClosedSwitch = components.some(
          (c) =>
            (c.type === 'switch_spst' && !c.switchOn) ||
            (c.type === 'push_button' && !c.pressed && !c.switchOn)
        );
        if (hasClosedSwitch) {
          hints.push('One of your switches or push buttons is currently OPEN — click it in 3D to close the circuit.');
        } else if (wires.length < 2) {
          hints.push(`Connect both terminals of ${tName} in a complete closed loop back to your power source (-).`);
        } else if (targetType === 'led') {
          hints.push('Check LED polarity: connect (+) Anode toward Power (+) and (-) Cathode toward Power (-).');
        } else {
          hints.push(`Verify every wire forms an unbroken path from Power (+) through ${tName} back to Power (-).`);
        }
      }

      if (activeTarget && opts?.requireMinVoltage !== undefined) {
        const v = Math.abs(sim.components[activeTarget.id]?.voltageDrop ?? 0);
        if (v < opts.requireMinVoltage) {
          issues.push(
            `${COMPONENT_CATALOG[targetType].name} voltage is too low (${v.toFixed(1)}V < ${opts.requireMinVoltage}V required).`
          );
          hints.push(`Increase the battery/supply voltage to at least ${opts.requireMinVoltage}V.`);
        }
      }

      if (activeTarget && opts?.requireMaxVoltage !== undefined) {
        const v = Math.abs(sim.components[activeTarget.id]?.voltageDrop ?? 0);
        if (v > opts.requireMaxVoltage) {
          issues.push(
            `${COMPONENT_CATALOG[targetType].name} voltage is too high (${v.toFixed(1)}V > ${opts.requireMaxVoltage}V).`
          );
          hints.push(`Add a Resistor or lower voltage below ${opts.requireMaxVoltage}V.`);
        }
      }

      if (opts?.requireReversible && activeTarget) {
        const dpdt = components.find((c) => c.type === 'switch_dpdt');
        if (!dpdt) {
          issues.push('Missing a 6-pin DPDT Switch to reverse polarity.');
        } else {
          const flippedComps = components.map((c) =>
            c.id === dpdt.id ? { ...c, dpdtState: !c.dpdtState } : c
          );
          const flippedSim = solveCircuit(flippedComps, wires, true);
          const dir1 = sim.components[activeTarget.id]?.direction ?? 0;
          const dir2 = flippedSim.components[activeTarget.id]?.direction ?? 0;
          if (dir1 === 0 || dir2 === 0 || dir1 === dir2) {
            issues.push('Flipping the DPDT switch does not reverse the output direction yet.');
            hints.push(
              'Cross-wire the DPDT outer pins (A1<->B2 and B1<->A2), feed Power (+/-) to A1/A2, and wire COM1/COM2 to the motor/fan.'
            );
          }
        }
      }

      if (opts?.requireMeterReading) {
        const meter = components.find(
          (c) => c.type === 'voltmeter' || c.type === 'ammeter' || c.type === 'multimeter' || c.type === 'oscilloscope'
        );
        if (meter) {
          const mOut = sim.components[meter.id];
          if (!mOut || (Math.abs(mOut.voltageDrop) < 0.2 && Math.abs(mOut.current) < 0.002)) {
            issues.push(`${meter.name} is reading zero — connect its probes to measure the live circuit.`);
            hints.push('Wire Voltmeter/Multimeter in parallel across a load, or Ammeter in series.');
          }
        }
      }

      if (opts?.customCheck && issues.length === 0) {
        const err = opts.customCheck(components, wires, sim);
        if (err) {
          issues.push(err);
          hints.push(hint);
        }
      }

      const passed = issues.length === 0;
      return {
        passed,
        summary: passed
          ? `Challenge #${id} "${title}" PASSED! Circuit verified under live Ohm's Law simulation.`
          : `Found ${issues.length} issue${issues.length > 1 ? 's' : ''} to fix before passing:`,
        issues,
        hints,
      };
    },
  };
}

export const CHALLENGES: ChallengeDefinition[] = [
  // --- TIER 1: FUNDAMENTALS (1-12) ---
  makeTargetChallenge(
    1,
    'First Light',
    'Fundamentals',
    'Power a single LED safely without burning it out using a series protective resistor.',
    'Light up an LED safely using a Battery + Resistor',
    'Wire Battery (+) -> Resistor -> LED (+), and LED (-) -> Battery (-). Use >= 220Ω for a 9V battery.',
    ['battery_aa', 'resistor', 'led'],
    'led'
  ),
  makeTargetChallenge(
    2,
    'Switched Lab Lamp',
    'Fundamentals',
    'Build a classic switched incandescent bulb circuit you can turn on and off at will.',
    'Power an Incandescent Bulb controlled by an SPST Switch',
    'Connect Battery (+) -> SPST Switch -> Bulb -> Battery (-). Make sure the switch lever is ON.',
    ['battery_aa', 'switch_spst', 'bulb'],
    'bulb'
  ),
  makeTargetChallenge(
    3,
    'Make Two-Way Fan',
    'Switching & Control',
    'Build a reversible cooling fan that spins clockwise and counter-clockwise when flipped.',
    'Spin a DC Fan in both directions using a 6-pin DPDT switch',
    'Cross-wire DPDT pins A1<->B2 and B1<->A2, feed Battery (+/-) to A1/A2, and wire COM1/COM2 to the DC Fan.',
    ['battery_car', 'switch_dpdt', 'dc_fan'],
    'dc_fan',
    { requireReversible: true }
  ),
  makeTargetChallenge(
    4,
    'Make LED Blink / Pulse',
    'Switching & Control',
    'Wire a manual pulse/blinker circuit using a Push Button and protective Resistor to flash an LED.',
    'Pulse a Resistor-protected LED via Push Button control',
    'Connect Battery (+) -> Push Button -> 220Ω Resistor -> LED (+) -> Battery (-), then press the button.',
    ['power_bank', 'push_button', 'resistor', 'led'],
    'led'
  ),
  makeTargetChallenge(
    5,
    'Run Motor Both Ways',
    'Switching & Control',
    'Build a bidirectional DC motor drive system that reverses shaft rotation on demand.',
    'Drive a DC Motor forward and reverse with a DPDT switch',
    'Wire a 12V Car Battery into a cross-wired DPDT 6-pin switch and connect COM1/COM2 to the DC Motor.',
    ['battery_car', 'switch_dpdt', 'dc_motor'],
    'dc_motor',
    { requireReversible: true }
  ),
  makeTargetChallenge(
    6,
    'Build Water Pump System',
    'Heavy Industrial',
    'Construct an industrial water pumping station with live current monitoring.',
    'Run the Water Pump with an Ammeter measuring pump draw',
    'Wire 12V Car Battery (+) -> SPST Switch -> Ammeter (series) -> Water Pump -> Battery (-).',
    ['battery_car', 'switch_spst', 'ammeter', 'water_pump'],
    'water_pump',
    { requireMeterReading: true, requireMinVoltage: 8 }
  ),
  makeTargetChallenge(
    7,
    'Doorbell Alarm Circuit',
    'Fundamentals',
    'Build an audible buzzer alarm triggered by a tactile push button.',
    'Sound a Buzzer when the Push Button is pressed',
    'Connect Battery (+) -> Push Button -> Buzzer (+) -> Battery (-).',
    ['battery_aa', 'push_button', 'buzzer'],
    'buzzer'
  ),
  makeTargetChallenge(
    8,
    'Bench Voltage Check',
    'Fundamentals',
    'Measure the live terminal voltage of a powered bulb circuit using a Digital Voltmeter.',
    'Light a Bulb and read its voltage on a Voltmeter',
    'Wire Bulb across Bench DC Supply, then connect Voltmeter V+ and COM in PARALLEL across the Bulb.',
    ['dc_supply', 'bulb', 'voltmeter'],
    'bulb',
    { requireMeterReading: true }
  ),
  makeTargetChallenge(
    9,
    'USB Desk Cooler',
    'Fundamentals',
    'Power a compact DC Fan from a 5V USB Power Bank through an ON/OFF toggle.',
    'Spin a DC Fan from a USB Power Bank',
    'Connect Power Bank (+5V) -> SPST Switch -> DC Fan (+) -> Power Bank GND.',
    ['power_bank', 'switch_spst', 'dc_fan'],
    'dc_fan'
  ),
  makeTargetChallenge(
    10,
    'Dual Parallel LEDs',
    'Fundamentals',
    'Use a Solderless Breadboard to split power cleanly across two protected LEDs.',
    'Power 2 LEDs simultaneously via Breadboard rails',
    'Feed Battery (+) and (-) to Breadboard +A/-A, then run Resistor + LED branches from +B to -B.',
    ['battery_aa', 'breadboard', 'resistor', 'led'],
    'led',
    {
      customCheck: (comps, _wires, sim) => {
        const activeLeds = comps.filter((c) => c.type === 'led' && sim.components[c.id]?.active);
        return activeLeds.length >= 2 ? null : 'Power at least 2 LEDs simultaneously on the board.';
      },
    }
  ),
  makeTargetChallenge(
    11,
    'Series Current Drop',
    'Fundamentals',
    'Compare Ohm’s Law current drop by placing a Resistor in series with an Incandescent Bulb and Ammeter.',
    'Power a Bulb through a Resistor while measuring Amperes',
    'Wire DC Supply -> Ammeter -> Resistor -> Bulb -> DC Supply (-).',
    ['dc_supply', 'ammeter', 'resistor', 'bulb'],
    'bulb',
    { requireMeterReading: true }
  ),
  makeTargetChallenge(
    12,
    'Pocket Haptic Shaker',
    'Fundamentals',
    'Trigger a Vibration Motor using a Push Button and 9V Battery.',
    'Drive a Vibration Motor on button press',
    'Connect Battery (+) -> Push Button -> Vibration Motor (+) -> Battery (-).',
    ['battery_aa', 'push_button', 'vibration_motor'],
    'vibration_motor'
  ),

  // --- TIER 2: SWITCHING & CONTROL (13-24) ---
  makeTargetChallenge(
    13,
    'Two-Way Hallway Selector',
    'Switching & Control',
    'Use an SPDT Switch to route power between an LED indicator and an Incandescent Bulb.',
    'Route power through an SPDT Switch to light a Bulb',
    'Wire Battery (+) -> SPDT COM, connect SPDT A -> Bulb -> Battery (-), and SPDT B -> Resistor -> LED -> (-).',
    ['battery_aa', 'switch_spdt', 'bulb', 'led'],
    'bulb'
  ),
  makeTargetChallenge(
    14,
    'Electromagnetic Relay Starter',
    'Switching & Control',
    'Use a low-power control loop to energize a Relay coil and switch a heavy DC Motor.',
    'Energize a Relay Module to drive a DC Motor via COM -> NO',
    'Wire Battery (+) to Relay COIL+ and COM; Battery (-) to COIL- and Motor (-); Relay NO to Motor (+).',
    ['battery_car', 'relay_module', 'dc_motor'],
    'dc_motor',
    {
      customCheck: (comps, _wires, sim) => {
        const relay = comps.find((c) => c.type === 'relay_module');
        if (!relay || !sim.components[relay.id]?.relayEnergized) {
          return 'Relay coil is not energized (>= 4.5V needed across COIL+ and COIL-).';
        }
        return null;
      },
    }
  ),
  makeTargetChallenge(
    15,
    'Button-Triggered Relay Horn',
    'Switching & Control',
    'Control a Relay coil with a Push Button to sound an industrial Buzzer.',
    'Press Push Button to pull in Relay and sound Buzzer',
    'Wire Battery (+) -> Push Button -> Relay COIL+, COIL- -> (-), and switch Buzzer across COM & NO.',
    ['battery_aa', 'push_button', 'relay_module', 'buzzer'],
    'buzzer'
  ),
  makeTargetChallenge(
    16,
    'Joystick Motor Throttle',
    'Switching & Control',
    'Drive a DC Motor through a 2-Axis Joystick Controller.',
    'Run DC Motor using Joystick deflection',
    'Wire Battery (+) -> Joystick IN -> Joystick OUT -> DC Motor -> (-). Deflect Joystick in Inspector.',
    ['battery_car', 'joystick', 'dc_motor'],
    'dc_motor'
  ),
  makeTargetChallenge(
    17,
    'Reversible Exhaust Blower',
    'Switching & Control',
    'Wire an Industrial Air Cooler / Exhaust Fan so it can both intake and exhaust air.',
    'Run Air Cooler bidirectionally via DPDT Switch',
    'Cross-wire DPDT switch with 12V Car Battery and connect COM1/COM2 to Air Cooler.',
    ['battery_car', 'switch_dpdt', 'air_cooler'],
    'air_cooler',
    { requireReversible: true }
  ),
  makeTargetChallenge(
    18,
    'Master Cutoff Safety Loop',
    'Switching & Control',
    'Place two SPST switches in series so BOTH must be ON for the Electric Drill to run (AND logic).',
    'Power Electric Drill through 2 series SPST switches',
    'Wire Battery -> SPST 1 -> SPST 2 -> Electric Drill -> Battery (-).',
    ['battery_car', 'switch_spst', 'electric_drill'],
    'electric_drill',
    {
      customCheck: (comps) => {
        const switches = comps.filter((c) => c.type === 'switch_spst');
        return switches.length >= 2 ? null : 'Place at least 2 SPST switches in series for dual-safety interlock.';
      },
    }
  ),
  makeTargetChallenge(
    19,
    'Parallel OR Alarm',
    'Switching & Control',
    'Wire two Push Buttons in parallel so either button sounds the Buzzer.',
    'Sound Buzzer via parallel Push Buttons',
    'Connect both Push Buttons across Battery (+) and Buzzer (+), and press either one.',
    ['battery_aa', 'push_button', 'buzzer'],
    'buzzer',
    {
      customCheck: (comps) => {
        const btns = comps.filter((c) => c.type === 'push_button');
        return btns.length >= 2 ? null : 'Use 2 Push Buttons wired in parallel.';
      },
    }
  ),
  makeTargetChallenge(
    20,
    'PCB Power Backplane',
    'Switching & Control',
    'Distribute power across a Large Prototyping PCB to run both a Fan and a Lamp.',
    'Power both a DC Fan and Bulb via Prototyping PCB',
    'Feed Bench DC Supply into PCB B1+/B2-, then tap both DC Fan and Bulb from the opposite PCB buses.',
    ['dc_supply', 'pcb_board', 'dc_fan', 'bulb'],
    'dc_fan',
    {
      customCheck: (comps, _wires, sim) => {
        const bulb = comps.find((c) => c.type === 'bulb');
        return bulb && sim.components[bulb.id]?.active ? null : 'Ensure the Bulb is also lit alongside the DC Fan.';
      },
    }
  ),
  makeTargetChallenge(
    21,
    'Relay Isolated Heater',
    'Switching & Control',
    'Use a 5V Power Bank to trigger a Relay that switches a 24V+ Heater Coil.',
    'Energize Relay coil and glow Nichrome Heater Coil',
    'Power Relay COIL+/COIL- from Power Bank, and switch Bench DC Supply through COM/NO to Heater Coil.',
    ['power_bank', 'dc_supply', 'relay_module', 'heater_coil'],
    'heater_coil'
  ),
  makeTargetChallenge(
    22,
    'Crane Hoist Up & Down',
    'Switching & Control',
    'Wire a Crane Winch Motor through a DPDT switch to raise and lower the load hook.',
    'Raise and lower Crane Motor via DPDT reversing switch',
    'Cross-wire DPDT switch between 12V Car Battery and Crane Motor.',
    ['battery_car', 'switch_dpdt', 'crane_motor'],
    'crane_motor',
    { requireReversible: true }
  ),
  makeTargetChallenge(
    23,
    'Washing Agitator Cycle',
    'Switching & Control',
    'Build a bidirectional Washing Machine Drum Motor control using a DPDT switch.',
    'Spin Washing Motor both directions with DPDT switch',
    'Connect 24V DC Supply -> cross-wired DPDT -> Washing Machine Drum Motor.',
    ['dc_supply', 'switch_dpdt', 'washing_motor'],
    'washing_motor',
    { requireReversible: true }
  ),
  makeTargetChallenge(
    24,
    'Multimeter Bench Diagnostics',
    'Switching & Control',
    'Build a switched DC Motor loop and probe it live with a Digital Multimeter.',
    'Run DC Motor and display live readings on Multimeter',
    'Wire DC Motor across Supply + Switch, then probe Multimeter across the Motor terminals.',
    ['dc_supply', 'switch_spst', 'dc_motor', 'multimeter'],
    'dc_motor',
    { requireMeterReading: true }
  ),

  // --- TIER 3: SENSORS & PASSIVES (25-36) ---
  makeTargetChallenge(
    25,
    'Dimmer Knob Lamp',
    'Sensors & Passives',
    'Control Incandescent Bulb brightness smoothly using a Rotary Potentiometer.',
    'Dim/brighten a Bulb with a Potentiometer',
    'Wire DC Supply (+) -> Potentiometer CCW, Potentiometer WIPER -> Bulb -> DC Supply (-).',
    ['dc_supply', 'potentiometer', 'bulb'],
    'bulb'
  ),
  makeTargetChallenge(
    26,
    'Sunlight Streetlamp (LDR)',
    'Sensors & Passives',
    'Use an LDR Light Sensor to feed current to a Bulb depending on ambient brightness.',
    'Power a Bulb through an LDR Sensor',
    'Wire DC Supply (+) -> LDR -> Bulb -> (-). Adjust Light level in Inspector if needed.',
    ['dc_supply', 'ldr_sensor', 'bulb'],
    'bulb'
  ),
  makeTargetChallenge(
    27,
    'Thermal Cooling Fan',
    'Sensors & Passives',
    'Wire an NTC Thermistor in series with a DC Fan so heat speeds up cooling.',
    'Drive a DC Fan via an NTC Thermistor',
    'Connect 12V Supply -> Thermistor -> DC Fan -> (-). Raise Temperature in Inspector if too slow.',
    ['dc_supply', 'thermistor', 'dc_fan'],
    'dc_fan'
  ),
  makeTargetChallenge(
    28,
    'Motion Security Siren',
    'Sensors & Passives',
    'Use a PIR Motion Sensor to trigger a Buzzer alarm when presence is detected.',
    'Sound a Buzzer through a PIR Motion Sensor',
    'Wire Battery (+) -> PIR IN, PIR SIG -> Buzzer (+) -> (-). Ensure Motion is active in Inspector.',
    ['battery_aa', 'pir_sensor', 'buzzer'],
    'buzzer'
  ),
  makeTargetChallenge(
    29,
    'Filtered Power Bus',
    'Sensors & Passives',
    'Connect an Electrolytic Capacitor in parallel across a DC Motor supply rail to smooth transients.',
    'Run DC Motor with parallel Capacitor smoothing',
    'Wire DC Motor across DC Supply, and connect Capacitor (+) to (+) and (-) to (-).',
    ['dc_supply', 'capacitor', 'dc_motor'],
    'dc_motor'
  ),
  makeTargetChallenge(
    30,
    'Inductive Choke Loop',
    'Sensors & Passives',
    'Place a Copper Inductor Coil in series with an Incandescent Bulb.',
    'Light a Bulb through a series Inductor',
    'Wire DC Supply (+) -> Inductor -> Bulb -> DC Supply (-).',
    ['dc_supply', 'inductor', 'bulb'],
    'bulb'
  ),
  makeTargetChallenge(
    31,
    'Solar Water Irrigation',
    'Sensors & Passives',
    'Power a Centrifugal Water Pump cleanly from a Solar Panel.',
    'Run Water Pump using Solar Panel energy',
    'Wire Solar Panel (+) -> SPST Switch -> Water Pump (+) -> Solar Panel (-).',
    ['solar_panel', 'switch_spst', 'water_pump'],
    'water_pump'
  ),
  makeTargetChallenge(
    32,
    'Solar LED Beacon',
    'Sensors & Passives',
    'Build an off-grid solar beacon using Solar Panel, Resistor, and LED.',
    'Light an LED safely from a Solar Panel',
    'Wire Solar Panel (+) -> 1kΩ Resistor -> LED (+) -> Solar Panel (-).',
    ['solar_panel', 'resistor', 'led'],
    'led'
  ),
  makeTargetChallenge(
    33,
    'Variable Speed Drill',
    'Sensors & Passives',
    'Use a Rotary Potentiometer to throttle an Electric Drill Machine.',
    'Spin Electric Drill through Potentiometer',
    'Wire 24V Supply -> Potentiometer (CCW to WIPER) -> Electric Drill -> (-).',
    ['dc_supply', 'potentiometer', 'electric_drill'],
    'electric_drill'
  ),
  makeTargetChallenge(
    34,
    'Oscilloscope DC Inspection',
    'Sensors & Passives',
    'Inspect a DC circuit voltage trace on the Digital Oscilloscope screen.',
    'Display live DC waveform on Oscilloscope',
    'Power a Bulb from DC Supply and connect Oscilloscope CH1+ and GND across it.',
    ['dc_supply', 'bulb', 'oscilloscope'],
    'bulb',
    { requireMeterReading: true }
  ),
  makeTargetChallenge(
    35,
    'Motion-Activated Floodlight',
    'Sensors & Passives',
    'Trigger a bright Incandescent Bulb whenever the PIR Sensor detects motion.',
    'Light a Bulb via PIR Motion Sensor',
    'Connect 12V Battery -> PIR IN/SIG -> Bulb -> Battery (-).',
    ['battery_car', 'pir_sensor', 'bulb'],
    'bulb'
  ),
  makeTargetChallenge(
    36,
    'Soldering Bench Station',
    'Sensors & Passives',
    'Power up the Electric Soldering Iron safely through an SPST switch and Ammeter.',
    'Heat Soldering Iron with live Ammeter monitoring',
    'Connect Bench DC Supply (24V) -> SPST Switch -> Ammeter -> Soldering Iron -> (-).',
    ['dc_supply', 'switch_spst', 'ammeter', 'soldering_iron'],
    'soldering_iron',
    { requireMeterReading: true }
  ),

  // --- TIER 4: HEAVY INDUSTRIAL (37-48) ---
  makeTargetChallenge(
    37,
    '3-Phase Induction Drive',
    'Heavy Industrial',
    'Power an industrial AC Induction Motor using an AC Generator.',
    'Spin AC Induction Motor from AC Generator',
    'Wire AC Generator L/N through an SPST switch to AC Induction Motor L1/L2.',
    ['ac_generator', 'switch_spst', 'ac_induction_motor'],
    'ac_induction_motor'
  ),
  makeTargetChallenge(
    38,
    'Step-Up Transformer Mains',
    'Heavy Industrial',
    'Feed an AC Generator into a Transformer primary and light a Bulb from the secondary windings.',
    'Transfer AC power across Transformer to light a Bulb',
    'Wire AC Generator to Transformer PRI1/PRI2, and Bulb across SEC1/SEC2.',
    ['ac_generator', 'transformer', 'bulb'],
    'bulb'
  ),
  makeTargetChallenge(
    39,
    'Off-Grid Solar Inverter',
    'Heavy Industrial',
    'Convert 18V Solar DC into AC power via an Inverter to spin an AC Induction Motor.',
    'Power AC Induction Motor from Solar Panel via Inverter',
    'Wire Solar Panel to Inverter DC+/DC-, and AC Induction Motor across Inverter AC L / AC N.',
    ['solar_panel', 'inverter', 'ac_induction_motor'],
    'ac_induction_motor'
  ),
  makeTargetChallenge(
    40,
    'Battery Backup AC Pump',
    'Heavy Industrial',
    'Use a 12V Car Battery + Inverter to run a high-voltage Water Pump.',
    'Run Water Pump from Inverter AC output',
    'Wire 12V Car Battery to Inverter DC+/DC-, and Water Pump to Inverter AC L / AC N.',
    ['battery_car', 'inverter', 'water_pump'],
    'water_pump'
  ),
  makeTargetChallenge(
    41,
    'Oscilloscope AC Sine Wave',
    'Heavy Industrial',
    'Observe a live 50Hz/60Hz alternating sine wave on the Oscilloscope from an AC Generator.',
    'Display live AC sine waveform on Oscilloscope',
    'Wire AC Generator to Bulb/Motor load and connect Oscilloscope CH1+ and GND across the AC lines.',
    ['ac_generator', 'bulb', 'oscilloscope'],
    'bulb',
    { requireMeterReading: true }
  ),
  makeTargetChallenge(
    42,
    'Industrial Kiln Heater',
    'Heavy Industrial',
    'Energize a Nichrome Heater Coil at high voltage (48V+) so it glows intense cherry-red.',
    'Glow Nichrome Heater Coil above 48V',
    'Set Bench DC Supply or AC Generator to >= 48V and wire through SPST Switch to Heater Coil.',
    ['dc_supply', 'switch_spst', 'heater_coil'],
    'heater_coil',
    { requireMinVoltage: 48 }
  ),
  makeTargetChallenge(
    43,
    'Factory Exhaust Ventilation',
    'Heavy Industrial',
    'Build an industrial Air Cooler system monitored by both Voltmeter and Ammeter.',
    'Run Air Cooler with live Voltmeter & Ammeter telemetry',
    'Insert Ammeter in series with Air Cooler, and place Voltmeter in parallel across the Air Cooler.',
    ['dc_supply', 'ammeter', 'voltmeter', 'air_cooler'],
    'air_cooler',
    { requireMeterReading: true }
  ),
  makeTargetChallenge(
    44,
    'Transformer AC Motor Rig',
    'Heavy Industrial',
    'Step AC Generator output through a Transformer to drive an AC Induction Motor.',
    'Drive AC Induction Motor from Transformer secondary',
    'Connect AC Generator -> Transformer PRI1/PRI2, and SEC1/SEC2 -> AC Induction Motor.',
    ['ac_generator', 'transformer', 'ac_induction_motor'],
    'ac_induction_motor'
  ),
  makeTargetChallenge(
    45,
    'Heavy Workshop Drill Press',
    'Heavy Industrial',
    'Wire a 24V+ Electric Drill Machine controlled by an Electromagnetic Relay and Push Button.',
    'Start Electric Drill via Push Button + Relay',
    'Use Push Button to energize Relay coil; switch 24V Supply through COM/NO to Electric Drill.',
    ['dc_supply', 'push_button', 'relay_module', 'electric_drill'],
    'electric_drill',
    { requireMinVoltage: 18 }
  ),
  makeTargetChallenge(
    46,
    'Laundry Drum Reverser',
    'Heavy Industrial',
    'Wire a Washing Machine Drum Motor with an Ammeter and DPDT reversing switch.',
    'Run reversible Washing Motor with live current meter',
    'Wire Supply -> Ammeter -> cross-wired DPDT -> Washing Motor.',
    ['dc_supply', 'ammeter', 'switch_dpdt', 'washing_motor'],
    'washing_motor',
    { requireReversible: true, requireMeterReading: true }
  ),
  makeTargetChallenge(
    47,
    'Gantry Crane Hoist Control',
    'Heavy Industrial',
    'Power a Crane Winch Motor with a DPDT reverser and emergency SPST cutoff switch.',
    'Operate reversible Crane Motor with master SPST cutoff',
    'Wire 24V Supply -> SPST Cutoff -> cross-wired DPDT -> Crane Motor.',
    ['dc_supply', 'switch_spst', 'switch_dpdt', 'crane_motor'],
    'crane_motor',
    { requireReversible: true }
  ),
  makeTargetChallenge(
    48,
    'Inverter Sine Probe',
    'Heavy Industrial',
    'Verify the AC waveform generated by a DC-to-AC Power Inverter on the Oscilloscope.',
    'Convert 12V DC to AC and plot waveform on Oscilloscope',
    'Feed 12V Car Battery into Inverter DC+/DC-, connect Bulb + Oscilloscope across AC L / AC N.',
    ['battery_car', 'inverter', 'bulb', 'oscilloscope'],
    'bulb',
    { requireMeterReading: true }
  ),

  // --- TIER 5: MASTER LAB (49-54) ---
  makeTargetChallenge(
    49,
    'Automated Cooling Pump Station',
    'Master Lab',
    'Build an automated cooling loop: Thermistor + Relay triggers Water Pump & Exhaust Fan.',
    'Energize Relay to power both Water Pump and Air Cooler',
    'Power Relay coil, then feed both Water Pump and Air Cooler from Relay NO.',
    ['dc_supply', 'relay_module', 'water_pump', 'air_cooler'],
    'water_pump',
    {
      customCheck: (comps, _wires, sim) => {
        const cooler = comps.find((c) => c.type === 'air_cooler');
        return cooler && sim.components[cooler.id]?.active
          ? null
          : 'Air Cooler must also run alongside the Water Pump.';
      },
    }
  ),
  makeTargetChallenge(
    50,
    'Solar Microgrid Factory',
    'Master Lab',
    'Combine Solar Panel -> Inverter -> Transformer to run an AC Induction Motor.',
    'Chain Solar -> Inverter -> Transformer -> AC Motor',
    'Solar -> Inverter DC+/DC- -> Inverter AC L/N -> Transformer PRI -> Transformer SEC -> AC Induction Motor.',
    ['solar_panel', 'inverter', 'transformer', 'ac_induction_motor'],
    'ac_induction_motor'
  ),
  makeTargetChallenge(
    51,
    'Full Instrumentation Bench',
    'Master Lab',
    'Build a switched Motor test stand featuring simultaneous Voltmeter, Ammeter, and Oscilloscope.',
    'Run DC Motor with all 3 live meters active',
    'Ammeter in series, Voltmeter & Oscilloscope in parallel across the DC Motor.',
    ['dc_supply', 'switch_spst', 'dc_motor', 'voltmeter', 'ammeter', 'oscilloscope'],
    'dc_motor',
    { requireMeterReading: true }
  ),
  makeTargetChallenge(
    52,
    'Factory Assembly Line',
    'Master Lab',
    'Power a Crane Motor, Electric Drill, and Warning LED Indicator simultaneously from a PCB bus.',
    'Operate Crane, Drill, and protected LED on one PCB',
    'Feed 24V DC Supply into Prototyping PCB; branch Crane, Drill, and Resistor+LED off the PCB buses.',
    ['dc_supply', 'pcb_board', 'crane_motor', 'electric_drill', 'resistor', 'led'],
    'crane_motor',
    {
      customCheck: (comps, _wires, sim) => {
        const drill = comps.find((c) => c.type === 'electric_drill');
        const led = comps.find((c) => c.type === 'led');
        if (!drill || !sim.components[drill.id]?.active) return 'Electric Drill is not running yet.';
        if (!led || !sim.components[led.id]?.active) return 'Indicator LED is not lit yet (remember a Resistor!).';
        return null;
      },
    }
  ),
  makeTargetChallenge(
    53,
    'Smart Security Plant',
    'Master Lab',
    'Trigger a Relay via PIR Sensor to simultaneously light a Bulb and sound a Buzzer.',
    'PIR + Relay activates Bulb and Buzzer together',
    'Wire Supply -> PIR -> Relay COIL, and branch Bulb + Buzzer from Relay NO.',
    ['dc_supply', 'pir_sensor', 'relay_module', 'bulb', 'buzzer'],
    'bulb',
    {
      customCheck: (comps, _wires, sim) => {
        const buz = comps.find((c) => c.type === 'buzzer');
        return buz && sim.components[buz.id]?.active ? null : 'Buzzer must also sound when motion triggers the Relay.';
      },
    }
  ),
  makeTargetChallenge(
    54,
    'Grand Power Plant Master',
    'Master Lab',
    'Power the ultimate multi-machine lab: AC Generator -> Transformer -> AC Motor + Heater + Bulb + Oscilloscope.',
    'Run AC Motor, Heater Coil, Bulb, and Oscilloscope simultaneously',
    'Feed AC Generator into Transformer, and distribute SEC1/SEC2 across AC Motor, Heater, Bulb, and Scope.',
    ['ac_generator', 'transformer', 'ac_induction_motor', 'heater_coil', 'bulb', 'oscilloscope'],
    'ac_induction_motor',
    {
      customCheck: (comps, _wires, sim) => {
        const h = comps.find((c) => c.type === 'heater_coil');
        const b = comps.find((c) => c.type === 'bulb');
        if (!h || !sim.components[h.id]?.active) return 'Heater Coil must also be glowing.';
        if (!b || !sim.components[b.id]?.active) return 'Incandescent Bulb must also be lit.';
        return null;
      },
    }
  ),
];

export interface CircuitPreset {
  id: string;
  name: string;
  description: string;
  components: ComponentInstance[];
  wires: WireInstance[];
}

export const DEMO_SHOWCASE_CIRCUIT: CircuitPreset = {
  id: 'showcase',
  name: 'Lab Showcase (Fan + LED + Bulb)',
  description: 'Ready-to-run starter lab demonstrating DC Fan, Bulb, protected LED, and Multimeter.',
  components: [
    {
      id: 'c_bat',
      type: 'battery_car',
      name: '12V Car Battery',
      x: -3.5,
      z: 0,
      rotationY: 0,
      voltage: 12,
      resistance: 0.08,
      color: '#38bdf8',
      switchOn: true,
      dpdtState: false,
      pressed: false,
      potPosition: 0.5,
      sensorValue: 0.8,
      burned: false,
    },
    {
      id: 'c_sw',
      type: 'switch_spst',
      name: 'SPST Switch (ON/OFF)',
      x: -0.5,
      z: -2,
      rotationY: 0,
      voltage: 0,
      resistance: 0.02,
      color: '#38bdf8',
      switchOn: true,
      dpdtState: false,
      pressed: false,
      potPosition: 0.5,
      sensorValue: 0.8,
      burned: false,
    },
    {
      id: 'c_fan',
      type: 'dc_fan',
      name: 'Two-Way DC Fan',
      x: 2.5,
      z: -2,
      rotationY: 0,
      voltage: 0,
      resistance: 14,
      color: '#38bdf8',
      switchOn: false,
      dpdtState: false,
      pressed: false,
      potPosition: 0.5,
      sensorValue: 0.8,
      burned: false,
    },
    {
      id: 'c_res',
      type: 'resistor',
      name: 'Resistor (Color-Coded)',
      x: 2.5,
      z: 2,
      rotationY: 0,
      voltage: 0,
      resistance: 470,
      color: '#38bdf8',
      switchOn: false,
      dpdtState: false,
      pressed: false,
      potPosition: 0.5,
      sensorValue: 0.8,
      burned: false,
    },
    {
      id: 'c_led',
      type: 'led',
      name: 'LED Diode',
      x: 5.5,
      z: 2,
      rotationY: 0,
      voltage: 2.2,
      resistance: 15,
      color: '#22c55e',
      switchOn: false,
      dpdtState: false,
      pressed: false,
      potPosition: 0.5,
      sensorValue: 0.8,
      burned: false,
    },
    {
      id: 'c_bulb',
      type: 'bulb',
      name: 'Incandescent Glass Bulb',
      x: 5.5,
      z: -2,
      rotationY: 0,
      voltage: 0,
      resistance: 18,
      color: '#f59e0b',
      switchOn: false,
      dpdtState: false,
      pressed: false,
      potPosition: 0.5,
      sensorValue: 0.8,
      burned: false,
    },
    {
      id: 'c_dmm',
      type: 'multimeter',
      name: 'Digital Multimeter',
      x: -0.5,
      z: 2.5,
      rotationY: 0,
      voltage: 0,
      resistance: 10000000,
      color: '#eab308',
      switchOn: false,
      dpdtState: false,
      pressed: false,
      potPosition: 0.5,
      sensorValue: 0.8,
      burned: false,
    },
  ],
  wires: [
    { id: 'w1', fromCompId: 'c_bat', fromPinId: 'pos', toCompId: 'c_sw', toPinId: 'in', color: 'red' },
    { id: 'w2', fromCompId: 'c_sw', fromPinId: 'out', toCompId: 'c_fan', toPinId: 'pos', color: 'red' },
    { id: 'w3', fromCompId: 'c_fan', fromPinId: 'neg', toCompId: 'c_bat', toPinId: 'neg', color: 'black' },
    { id: 'w4', fromCompId: 'c_sw', fromPinId: 'out', toCompId: 'c_bulb', toPinId: 'a', color: 'yellow' },
    { id: 'w5', fromCompId: 'c_bulb', fromPinId: 'b', toCompId: 'c_bat', toPinId: 'neg', color: 'black' },
    { id: 'w6', fromCompId: 'c_sw', fromPinId: 'out', toCompId: 'c_res', toPinId: 'a', color: 'green' },
    { id: 'w7', fromCompId: 'c_res', fromPinId: 'b', toCompId: 'c_led', toPinId: 'pos', color: 'green' },
    { id: 'w8', fromCompId: 'c_led', fromPinId: 'neg', toCompId: 'c_bat', toPinId: 'neg', color: 'black' },
    { id: 'w9', fromCompId: 'c_dmm', fromPinId: 'pos', toCompId: 'c_sw', toPinId: 'out', color: 'blue' },
    { id: 'w10', fromCompId: 'c_dmm', fromPinId: 'neg', toCompId: 'c_bat', toPinId: 'neg', color: 'black' },
  ],
};

export const CIRCUIT_PRESETS: CircuitPreset[] = [
  DEMO_SHOWCASE_CIRCUIT,
  {
    id: 'dpdt_reverser',
    name: 'Two-Way Reversible Fan (DPDT)',
    description: 'Click the 6-pin DPDT switch in 3D to reverse the DC Fan spin direction!',
    components: [
      {
        id: 'p_bat',
        type: 'battery_car',
        name: '12V Car Battery',
        x: -4,
        z: 0,
        rotationY: 0,
        voltage: 12,
        resistance: 0.08,
        color: '#38bdf8',
        switchOn: true,
        dpdtState: false,
        pressed: false,
        potPosition: 0.5,
        sensorValue: 0.8,
        burned: false,
      },
      {
        id: 'p_dpdt',
        type: 'switch_dpdt',
        name: 'DPDT 6-Pin Reversing Switch',
        x: 0,
        z: 0,
        rotationY: 0,
        voltage: 0,
        resistance: 0.02,
        color: '#38bdf8',
        switchOn: false,
        dpdtState: false,
        pressed: false,
        potPosition: 0.5,
        sensorValue: 0.8,
        burned: false,
      },
      {
        id: 'p_fan',
        type: 'dc_fan',
        name: 'Two-Way DC Fan',
        x: 4,
        z: 0,
        rotationY: 0,
        voltage: 0,
        resistance: 14,
        color: '#38bdf8',
        switchOn: false,
        dpdtState: false,
        pressed: false,
        potPosition: 0.5,
        sensorValue: 0.8,
        burned: false,
      },
    ],
    wires: [
      { id: 'pw1', fromCompId: 'p_bat', fromPinId: 'pos', toCompId: 'p_dpdt', toPinId: 'a1', color: 'red' },
      { id: 'pw2', fromCompId: 'p_bat', fromPinId: 'neg', toCompId: 'p_dpdt', toPinId: 'a2', color: 'black' },
      { id: 'pw3', fromCompId: 'p_dpdt', fromPinId: 'a1', toCompId: 'p_dpdt', toPinId: 'b2', color: 'yellow' },
      { id: 'pw4', fromCompId: 'p_dpdt', fromPinId: 'a2', toCompId: 'p_dpdt', toPinId: 'b1', color: 'blue' },
      { id: 'pw5', fromCompId: 'p_dpdt', fromPinId: 'com1', toCompId: 'p_fan', toPinId: 'pos', color: 'green' },
      { id: 'pw6', fromCompId: 'p_dpdt', fromPinId: 'com2', toCompId: 'p_fan', toPinId: 'neg', color: 'white' },
    ],
  },
  {
    id: 'industrial_pump',
    name: 'Solar Water Pump + Oscilloscope',
    description: 'Solar panel powers a centrifugal Water Pump through an Inverter & Oscilloscope.',
    components: [
      {
        id: 's_pv',
        type: 'solar_panel',
        name: 'Solar Panel',
        x: -5,
        z: 0,
        rotationY: 0,
        voltage: 18,
        resistance: 0.1,
        color: '#38bdf8',
        switchOn: true,
        dpdtState: false,
        pressed: false,
        potPosition: 0.5,
        sensorValue: 1,
        burned: false,
      },
      {
        id: 's_inv',
        type: 'inverter',
        name: 'DC-to-AC Power Inverter',
        x: -1,
        z: 0,
        rotationY: 0,
        voltage: 110,
        resistance: 12,
        color: '#38bdf8',
        switchOn: true,
        dpdtState: false,
        pressed: false,
        potPosition: 0.5,
        sensorValue: 0.8,
        burned: false,
      },
      {
        id: 's_pump',
        type: 'water_pump',
        name: 'Centrifugal Water Pump',
        x: 3.5,
        z: -1.5,
        rotationY: 0,
        voltage: 0,
        resistance: 16,
        color: '#38bdf8',
        switchOn: false,
        dpdtState: false,
        pressed: false,
        potPosition: 0.5,
        sensorValue: 0.8,
        burned: false,
      },
      {
        id: 's_scope',
        type: 'oscilloscope',
        name: 'Digital Oscilloscope',
        x: 3.5,
        z: 2,
        rotationY: 0,
        voltage: 0,
        resistance: 10000000,
        color: '#06b6d4',
        switchOn: false,
        dpdtState: false,
        pressed: false,
        potPosition: 0.5,
        sensorValue: 0.8,
        burned: false,
      },
    ],
    wires: [
      { id: 'sw1', fromCompId: 's_pv', fromPinId: 'pos', toCompId: 's_inv', toPinId: 'dc_pos', color: 'red' },
      { id: 'sw2', fromCompId: 's_pv', fromPinId: 'neg', toCompId: 's_inv', toPinId: 'dc_neg', color: 'black' },
      { id: 'sw3', fromCompId: 's_inv', fromPinId: 'ac_l', toCompId: 's_pump', toPinId: 'pos', color: 'yellow' },
      { id: 'sw4', fromCompId: 's_inv', fromPinId: 'ac_n', toCompId: 's_pump', toPinId: 'neg', color: 'blue' },
      { id: 'sw5', fromCompId: 's_inv', fromPinId: 'ac_l', toCompId: 's_scope', toPinId: 'pos', color: 'green' },
      { id: 'sw6', fromCompId: 's_inv', fromPinId: 'ac_n', toCompId: 's_scope', toPinId: 'neg', color: 'black' },
    ],
  },
];
