// بافت‌های رویه‌ای؛ بدون نیاز به فایل تصویر.
import * as THREE from 'three';

function canvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  return c;
}

function noise(g, s, base, spread, count, dot = 2) {
  g.fillStyle = `rgb(${base})`;
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < count; i++) {
    const v = (Math.random() - 0.5) * spread;
    g.fillStyle = `rgba(${base.map((b) => Math.max(0, Math.min(255, b + v))).join(',')},0.8)`;
    g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * dot, 1 + Math.random() * dot);
  }
}

function stains(g, s, color, count, max) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * s, y = Math.random() * s, r = 8 + Math.random() * max;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${color},${0.15 + Math.random() * 0.35})`);
    grad.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function cracks(g, s, count) {
  g.strokeStyle = 'rgba(10,8,6,0.55)';
  for (let i = 0; i < count; i++) {
    let x = Math.random() * s, y = Math.random() * s;
    g.lineWidth = 0.5 + Math.random();
    g.beginPath();
    g.moveTo(x, y);
    for (let j = 0; j < 8; j++) {
      x += (Math.random() - 0.5) * 30;
      y += Math.random() * 18;
      g.lineTo(x, y);
    }
    g.stroke();
  }
}

function toTexture(c, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function concreteTexture() {
  return toTexture(canvas(512, (g, s) => {
    noise(g, s, [112, 108, 100], 70, 14000);
    stains(g, s, '40,32,22', 30, 70);
    stains(g, s, '150,148,140', 10, 50);
    cracks(g, s, 7);
    g.fillStyle = 'rgba(20,18,15,0.5)';
    g.fillRect(0, s / 2, s, 3); // درز قالب بتن
    for (let x = 64; x < s; x += 128) for (const y of [s / 4, (s * 3) / 4]) {
      g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
    }
    const damp = g.createLinearGradient(0, s * 0.7, 0, s);
    damp.addColorStop(0, 'rgba(25,30,20,0)');
    damp.addColorStop(1, 'rgba(25,30,20,0.75)');
    g.fillStyle = damp;
    g.fillRect(0, s * 0.7, s, s * 0.3);
  }));
}

export function floorTexture(rx, ry) {
  return toTexture(canvas(512, (g, s) => {
    noise(g, s, [82, 76, 68], 60, 16000, 3);
    stains(g, s, '20,14,8', 45, 60);
    stains(g, s, '70,20,10', 6, 30);
    cracks(g, s, 12);
  }), rx, ry);
}

export function woodTexture() {
  return toTexture(canvas(256, (g, s) => {
    noise(g, s, [112, 78, 46], 50, 5000);
    g.strokeStyle = 'rgba(40,22,10,0.9)';
    g.lineWidth = 3;
    for (let y = 0; y <= s; y += 42) { g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); }
    g.lineWidth = 22;
    g.strokeStyle = '#4a3019';
    g.strokeRect(11, 11, s - 22, s - 22);
    g.beginPath(); g.moveTo(20, 20); g.lineTo(s - 20, s - 20); g.stroke();
    g.fillStyle = '#1b1612';
    for (const x of [12, s - 12]) for (const y of [12, s - 12]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
    stains(g, s, '15,10,5', 12, 50);
  }));
}

export function metalTexture(base = [92, 96, 98]) {
  return toTexture(canvas(256, (g, s) => {
    noise(g, s, base, 35, 6000);
    stains(g, s, '130,60,20', 35, 35);
    stains(g, s, '20,15,10', 12, 45);
  }));
}

export function signTexture(text) {
  return toTexture(canvas(256, (g, s) => {
    g.fillStyle = '#06180c'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#7dffa0';
    g.font = 'bold 96px Tahoma, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    g.fillText(text, s / 2, s / 2);
  }));
}
