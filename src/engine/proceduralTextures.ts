import * as THREE from 'three';

const RESISTOR_BAND_COLORS = [
  '#111827', // 0 Black
  '#78350f', // 1 Brown
  '#dc2626', // 2 Red
  '#f97316', // 3 Orange
  '#eab308', // 4 Yellow
  '#16a34a', // 5 Green
  '#2563eb', // 6 Blue
  '#9333ea', // 7 Violet
  '#6b7280', // 8 Grey
  '#f8fafc', // 9 White
];

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEsdMatTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep matte slate-teal ESD rubber base
  ctx.fillStyle = '#0d1520';
  ctx.fillRect(0, 0, size, size);

  // Subtle rubber micro-speckle
  for (let i = 0; i < 6500; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * size;
    const py = Math.abs(y) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(px, py, 2, 2);
  }

  // Minor grid (16 subdivisions)
  const step = size / 16;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.11)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 16; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Major grid (4 subdivisions)
  const major = size / 4;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    const p = i * major;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Fiducial crosshairs at major intersections
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
  ctx.lineWidth = 2;
  for (let ix = 1; ix < 4; ix++) {
    for (let iy = 1; iy < 4; iy++) {
      const cx = ix * major;
      const cy = iy * major;
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy);
      ctx.lineTo(cx + 8, cy);
      ctx.moveTo(cx, cy - 8);
      ctx.lineTo(cx, cy + 8);
      ctx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 5);
  map.anisotropy = maxAnisotropy;

  // Roughness map (linear)
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 256;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#c8c8c8'; // ~0.78 roughness
  rCtx.fillRect(0, 0, 256, 256);
  rCtx.strokeStyle = '#a0a0a0';
  rCtx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    const p = i * 64;
    rCtx.beginPath();
    rCtx.moveTo(p, 0);
    rCtx.lineTo(p, 256);
    rCtx.moveTo(0, p);
    rCtx.lineTo(256, p);
    rCtx.stroke();
  }
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(8, 5);

  return { map, roughnessMap };
}

export function createBrushedMetalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = 135 + Math.floor(Math.sin(y * 1.7) * 18 + ((y * 37) % 23));
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSolarCellTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0a1f4d';
  ctx.fillRect(0, 0, 512, 512);

  const cols = 6;
  const rows = 4;
  const cw = 512 / cols;
  const ch = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw + 3;
      const y = r * ch + 3;
      const w = cw - 6;
      const h = ch - 6;
      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, '#0f2d6e');
      grad.addColorStop(0.5, '#173d8f');
      grad.addColorStop(1, '#0b2254');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Fine silver fingers
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)';
      ctx.lineWidth = 1;
      for (let fy = y + 8; fy < y + h; fy += 10) {
        ctx.beginPath();
        ctx.moveTo(x, fy);
        ctx.lineTo(x + w, fy);
        ctx.stroke();
      }
      // Two vertical silver busbars per cell
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(x + w * 0.3, y, 2.5, h);
      ctx.fillRect(x + w * 0.7, y, 2.5, h);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createResistorTexture(ohms: number, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Beige-tan ceramic body
  ctx.fillStyle = '#d6b88d';
  ctx.fillRect(0, 0, 256, 128);

  // Compute 4-band IEC color code
  const val = Math.max(1, Math.round(ohms));
  const digits = String(val);
  const d1 = Number(digits[0] ?? '1');
  const d2 = Number(digits[1] ?? '0');
  const mult = Math.max(0, Math.min(9, digits.length - 2));

  const bands = [
    { x: 48, w: 18, color: RESISTOR_BAND_COLORS[d1] ?? '#78350f' },
    { x: 84, w: 18, color: RESISTOR_BAND_COLORS[d2] ?? '#111827' },
    { x: 120, w: 18, color: RESISTOR_BAND_COLORS[mult] ?? '#78350f' },
    { x: 186, w: 16, color: '#d4af37' }, // 5% Gold tolerance band
  ];

  for (const b of bands) {
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, 0, b.w, 128);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function drawMeterDisplay(
  canvas: HTMLCanvasElement,
  kind: 'voltmeter' | 'ammeter' | 'multimeter' | 'dc_supply' | 'oscilloscope',
  voltage: number,
  current: number,
  isAC: boolean,
  time: number,
  active: boolean
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  if (kind === 'oscilloscope') {
    ctx.fillStyle = '#04121b';
    ctx.fillRect(0, 0, w, h);

    // Graticule grid
    ctx.strokeStyle = 'rgba(14, 116, 144, 0.35)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += w / 8) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += h / 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Center axis
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    // Waveform trace
    ctx.strokeStyle = active ? '#22d3ee' : '#164e63';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const amp = Math.min(h * 0.38, (Math.abs(voltage) / 24) * (h * 0.28) + (active ? 6 : 0));
    for (let x = 0; x <= w; x += 4) {
      const tNorm = x / w;
      let y = h / 2;
      if (isAC && Math.abs(voltage) > 0.2) {
        y = h / 2 - Math.sin(tNorm * Math.PI * 6 - time * 8) * amp;
      } else if (Math.abs(voltage) > 0.2) {
        const sign = voltage >= 0 ? -1 : 1;
        const ripple = Math.sin(tNorm * Math.PI * 16 + time * 12) * 1.5;
        y = h / 2 + sign * amp + ripple;
      }
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`CH1 ${voltage.toFixed(1)}V ${isAC ? 'AC' : 'DC'}`, 10, 22);
    return;
  }

  // Digital LCD background
  ctx.fillStyle = kind === 'dc_supply' ? '#091526' : '#0f2318';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = kind === 'dc_supply' ? '#0ea5e9' : '#22c55e';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  ctx.fillStyle = kind === 'dc_supply' ? '#38bdf8' : '#bbf7d0';
  if (kind === 'voltmeter') {
    ctx.font = 'bold 20px monospace';
    ctx.fillText('VOLTMETER', 14, 28);
    ctx.font = 'bold 46px monospace';
    ctx.fillText(`${voltage.toFixed(2)} V`, 14, 86);
  } else if (kind === 'ammeter') {
    ctx.font = 'bold 20px monospace';
    ctx.fillText('AMMETER', 14, 28);
    ctx.font = 'bold 42px monospace';
    const absI = Math.abs(current);
    const label = absI < 1 ? `${(absI * 1000).toFixed(0)} mA` : `${absI.toFixed(2)} A`;
    ctx.fillText(label, 14, 86);
  } else if (kind === 'dc_supply') {
    ctx.font = 'bold 18px monospace';
    ctx.fillText('DC LAB SUPPLY', 14, 26);
    ctx.font = 'bold 34px monospace';
    ctx.fillText(`${voltage.toFixed(1)} V`, 14, 68);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`${Math.abs(current).toFixed(2)} A`, 14, 108);
  } else {
    // Multimeter
    ctx.font = 'bold 18px monospace';
    ctx.fillText('MULTIMETER', 14, 26);
    ctx.font = 'bold 34px monospace';
    ctx.fillText(`${voltage.toFixed(2)} V`, 14, 68);
    ctx.font = 'bold 24px monospace';
    ctx.fillStyle = '#a3e635';
    const power = Math.abs(voltage * current);
    ctx.fillText(`P: ${power.toFixed(2)} W`, 14, 106);
  }
}
