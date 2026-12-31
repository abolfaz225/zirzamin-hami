// ساخت محیط سه‌بعدی، برخوردها و مسیریابی از روی نقشه‌ی متنی.
import * as THREE from 'three';
import { concreteTexture, floorTexture, woodTexture, metalTexture, signTexture } from './textures.js';

export class Level {
  constructor(data, quality) {
    this.data = data;
    this.quality = quality;
    this.cell = data.cell;
    this.rows = data.map.length;
    this.cols = data.map[0].length;
    this.group = new THREE.Group();
    this.colliders = [];
    this.blocked = data.map.map((row) => [...row].map((ch) => '#CBD'.includes(ch)));
    this.lamps = [];
    this.keySpots = [];
    this.time = 0;
    this.doorOpen = 0;
    this.doorOpening = false;
    this.build();
  }

  center(col, row) { return new THREE.Vector3((col + 0.5) * this.cell, 0, (row + 0.5) * this.cell); }
  cellOf(pos) { return [Math.floor(pos.x / this.cell), Math.floor(pos.z / this.cell)]; }
  isBlocked(col, row) { return row < 0 || col < 0 || row >= this.rows || col >= this.cols || this.blocked[row][col]; }

  add(geo, mat, x, y, z, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = shadow;
    this.group.add(m);
    return m;
  }

  collider(x, z, hx, hz) { this.colliders.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz }); }

  build() {
    const { cell, cols, rows } = this;
    const H = this.data.height;
    const W = cols * cell, D = rows * cell;
    const std = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, ...opts });
    const concrete = concreteTexture(), floorTex = floorTexture(cols, rows), rust = metalTexture(), wood = woodTexture();
    this.mats = {
      wall: std({ map: concrete, bumpMap: concrete, bumpScale: 1.5 }),
      floor: std({ map: floorTex, bumpMap: floorTex, bumpScale: 2, roughness: 0.85 }),
      ceil: std({ map: concrete, color: 0x555550 }),
      pipe: std({ map: rust, metalness: 0.65, roughness: 0.45 }),
      barrel: std({ map: metalTexture([110, 52, 34]), metalness: 0.4, roughness: 0.6 }),
      wood: std({ map: wood, bumpMap: wood, bumpScale: 1 }),
      dark: std({ color: 0x151515, metalness: 0.6, roughness: 0.5 }),
      puddle: std({ color: 0x0a0c0a, roughness: 0.08, metalness: 0.7, transparent: true, opacity: 0.75 }),
    };
    const M = this.mats;

    const floor = this.add(new THREE.PlaneGeometry(W, D), M.floor, W / 2, 0, D / 2, false);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.add(new THREE.PlaneGeometry(W, D), M.ceil, W / 2, H, D / 2, false).rotation.x = Math.PI / 2;

    const box = new THREE.BoxGeometry(cell, H, cell);
    const walls = [];
    let door = null;
    this.data.map.forEach((row, r) => [...row].forEach((ch, c) => {
      const p = this.center(c, r);
      if (ch === '#') { walls.push(p); this.collider(p.x, p.z, cell / 2, cell / 2); }
      else if (ch === 'P') this.start = p;
      else if (ch === 'E') this.enemyStart = p;
      else if (ch === 'K') this.keySpots.push(p);
      else if (ch === 'C') this.crates(p);
      else if (ch === 'B') this.barrels(p);
      else if (ch === 'L' || ch === 'F') this.lamp(p, ch === 'F');
      else if (ch === 'D') door = { p, c, r };
    }));

    const wallMesh = new THREE.InstancedMesh(box, M.wall, walls.length);
    const tmp = new THREE.Matrix4();
    walls.forEach((p, i) => wallMesh.setMatrixAt(i, tmp.makeTranslation(p.x, H / 2, p.z)));
    wallMesh.castShadow = wallMesh.receiveShadow = true;
    this.group.add(wallMesh);

    this.pipes();
    this.debris();
    this.buildDoor(door);
    this.dust();

    this.group.add(new THREE.HemisphereLight(0x8a97a8, 0x2a2018, 0.55));
  }

  crates(p) {
    const big = new THREE.BoxGeometry(1.6, 1.2, 1.6), small = new THREE.BoxGeometry(0.9, 0.8, 0.9);
    this.add(big, this.mats.wood, p.x, 0.6, p.z).rotation.y = 0.08;
    this.add(small, this.mats.wood, p.x - 0.2, 1.6, p.z + 0.15).rotation.y = 0.5;
    this.collider(p.x, p.z, 0.85, 0.85);
  }

  barrels(p) {
    const body = new THREE.CylinderGeometry(0.45, 0.45, 1.25, 16);
    const ring = new THREE.TorusGeometry(0.46, 0.03, 6, 20);
    for (const [dx, dz] of [[-0.45, -0.3], [0.45, -0.2], [0, 0.48]]) {
      this.add(body, this.mats.barrel, p.x + dx, 0.625, p.z + dz);
      for (const y of [0.3, 0.95]) this.add(ring, this.mats.dark, p.x + dx, y, p.z + dz).rotation.x = Math.PI / 2;
    }
    this.collider(p.x, p.z, 0.9, 0.9);
  }

  lamp(p, flicker) {
    const H = this.data.height;
    this.add(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 6), this.mats.dark, p.x, H - 0.17, p.z, false);
    this.add(new THREE.ConeGeometry(0.35, 0.22, 16, 1, true), this.mats.dark, p.x, H - 0.42, p.z, false);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
    this.add(new THREE.SphereGeometry(0.09, 10, 8), bulbMat, p.x, H - 0.52, p.z, false);
    const spot = new THREE.SpotLight(0xffc47a, 45, 14, 1.25, 0.6, 1.6);
    spot.position.set(p.x, H - 0.55, p.z);
    spot.target.position.set(p.x, 0, p.z);
    if (this.lamps.length < this.quality.shadows) {
      spot.castShadow = true;
      spot.shadow.mapSize.set(this.quality.shadowSize, this.quality.shadowSize);
      spot.shadow.bias = -0.002;
      spot.shadow.camera.near = 0.2;
    }
    this.group.add(spot, spot.target);
    this.lamps.push({ spot, bulbMat, flicker, base: 45, phase: Math.random() * 10 });
  }

  pipes() {
    const H = this.data.height, cell = this.cell;
    const pipe = new THREE.CylinderGeometry(0.09, 0.09, cell, 10);
    const thin = new THREE.CylinderGeometry(0.05, 0.05, cell, 8);
    const joint = new THREE.CylinderGeometry(0.13, 0.13, 0.14, 10);
    const riser = new THREE.CylinderGeometry(0.08, 0.08, H, 10);
    for (let r = 1; r < this.rows - 1; r++) for (let c = 1; c < this.cols - 1; c++) {
      if (this.data.map[r][c] === '#') continue;
      const p = this.center(c, r);
      if (this.data.map[r - 1][c] === '#') {
        const z = p.z - cell / 2 + 0.17;
        this.add(pipe, this.mats.pipe, p.x, H - 0.25, z, false).rotation.z = Math.PI / 2;
        this.add(thin, this.mats.pipe, p.x, H - 0.55, z - 0.07, false).rotation.z = Math.PI / 2;
        this.add(joint, this.mats.dark, p.x + cell / 2 - 0.1, H - 0.25, z, false).rotation.z = Math.PI / 2;
        if ((c * 7 + r) % 5 === 0) this.add(riser, this.mats.pipe, p.x + 0.9, H / 2, z, false);
      }
      if (this.data.map[r][c - 1] === '#' && (r + c) % 2 === 0) {
        this.add(pipe, this.mats.pipe, p.x - cell / 2 + 0.17, H - 0.8, p.z, false).rotation.x = Math.PI / 2;
      }
    }
  }

  debris() {
    const rock = new THREE.DodecahedronGeometry(0.09, 0);
    const puddle = new THREE.CircleGeometry(0.7, 20);
    for (let r = 1; r < this.rows - 1; r++) for (let c = 1; c < this.cols - 1; c++) {
      if (this.isBlocked(c, r)) continue;
      const p = this.center(c, r);
      for (let i = 0; i < 3; i++) {
        const m = this.add(rock, this.mats.wall, p.x + (Math.random() - 0.5) * 2.6, 0.04, p.z + (Math.random() - 0.5) * 2.6, false);
        m.scale.setScalar(0.4 + Math.random());
        m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      }
      if ((c * 3 + r * 5) % 11 === 0) {
        const m = this.add(puddle, this.mats.puddle, p.x, 0.012, p.z, false);
        m.rotation.x = -Math.PI / 2;
        m.scale.set(1, 0.6, 1);
      }
    }
  }

  buildDoor({ p, c, r }) {
    const H = this.data.height, cell = this.cell;
    this.doorCell = [c, r];
    this.doorPos = p.clone().setZ(p.z - cell / 2);
    const z = this.doorPos.z + 0.2;
    this.door = this.add(new THREE.BoxGeometry(2.2, 2.6, 0.18), this.mats.pipe, p.x, 1.3, z);
    const bar = new THREE.BoxGeometry(2.0, 0.12, 0.08);
    for (const y of [-0.8, 0, 0.8]) {
      const m = new THREE.Mesh(bar, this.mats.dark);
      m.position.set(0, y, -0.12);
      this.door.add(m);
    }
    const jamb = new THREE.BoxGeometry((cell - 2.2) / 2, H, 0.4);
    for (const s of [-1, 1]) this.add(jamb, this.mats.wall, p.x + s * (1.1 + (cell - 2.2) / 4), H / 2, z);
    this.add(new THREE.BoxGeometry(2.2, H - 2.6, 0.4), this.mats.wall, p.x, 2.6 + (H - 2.6) / 2, z);
    const sign = this.add(new THREE.PlaneGeometry(0.9, 0.5), new THREE.MeshBasicMaterial({ map: signTexture('خروج') }), p.x, 2.88, z - 0.22, false);
    sign.rotation.y = Math.PI;
    this.doorLight = new THREE.PointLight(0xff3322, 8, 7, 1.8);
    this.doorLight.position.set(p.x, 2.5, z - 0.7);
    this.group.add(this.doorLight);
    this.collider(p.x, p.z, cell / 2, cell / 2);
  }

  openDoor() {
    this.doorOpening = true;
    this.doorLight.color.setHex(0x44ff77);
  }

  dust() {
    const n = this.quality.dust;
    if (!n) return;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = Math.random() * this.cols * this.cell;
      pos[i * 3 + 1] = Math.random() * this.data.height;
      pos[i * 3 + 2] = Math.random() * this.rows * this.cell;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.particles = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x998877, size: 0.025, transparent: true, opacity: 0.5 }));
    this.group.add(this.particles);
  }

  update(dt) {
    this.time += dt;
    for (const l of this.lamps) {
      if (!l.flicker) continue;
      const t = this.time + l.phase;
      // تغییر آرام تا برای چشم آزاردهنده نباشد
      const dim = Math.sin(t * 1.7) > 0.8 && Math.sin(t * 17) > 0;
      const k = dim ? 0.2 : 0.9 + Math.sin(t * 9) * 0.1;
      l.spot.intensity = l.base * k;
      l.bulbMat.color.setHex(dim ? 0x4a3a28 : 0xffd9a0);
    }
    if (this.doorOpening) {
      this.doorOpen = Math.min(1, this.doorOpen + dt / 1.5);
      this.door.position.y = 1.3 + this.doorOpen * 2.5;
    }
    if (this.particles) this.particles.position.y = Math.sin(this.time * 0.3) * 0.15;
  }

  // برخورد دایره با جعبه‌ها و دیوارها؛ در گوشه‌ها روی سطح سُر می‌خورد.
  resolve(pos, radius) {
    for (const b of this.colliders) {
      const x = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const z = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      const dx = pos.x - x, dz = pos.z - z, d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        pos.x += (dx / d) * (radius - d);
        pos.z += (dz / d) * (radius - d);
      } else {
        const exits = [[b.minX - radius - pos.x, 0], [b.maxX + radius - pos.x, 0], [0, b.minZ - radius - pos.z], [0, b.maxZ + radius - pos.z]];
        exits.sort((m, n) => Math.abs(m[0] + m[1]) - Math.abs(n[0] + n[1]));
        pos.x += exits[0][0];
        pos.z += exits[0][1];
      }
    }
  }

  lineOfSight(a, b, width = 0) {
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    if (len < 0.01) return true;
    const nx = (-dz / len) * width, nz = (dx / len) * width;
    for (let d = 0; d <= len; d += 0.25) {
      const x = a.x + (dx * d) / len, z = a.z + (dz * d) / len;
      for (const s of width ? [-1, 1] : [0]) {
        if (this.isBlocked(Math.floor((x + nx * s) / this.cell), Math.floor((z + nz * s) / this.cell))) return false;
      }
    }
    return true;
  }

  // جست‌وجوی سطحی (BFS)؛ خانه‌ی بعدی مسیر را برمی‌گرداند.
  nextStep(from, to) {
    const start = this.cellOf(from), goal = this.cellOf(to);
    const id = (c, r) => r * this.cols + c;
    const startId = id(...start);
    const prev = new Map([[startId, -1]]);
    const queue = [start];
    let best = startId, bestD = Infinity;
    for (let i = 0; i < queue.length; i++) {
      const [c, r] = queue[i];
      const d = Math.abs(c - goal[0]) + Math.abs(r - goal[1]);
      if (d < bestD) { bestD = d; best = id(c, r); }
      if (d === 0) break;
      for (const [nc, nr] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
        if (this.isBlocked(nc, nr) || prev.has(id(nc, nr))) continue;
        prev.set(id(nc, nr), id(c, r));
        queue.push([nc, nr]);
      }
    }
    while (prev.get(best) !== startId && prev.get(best) !== -1) best = prev.get(best);
    return this.center(best % this.cols, Math.floor(best / this.cols));
  }

  randomOpenCell() {
    let c, r;
    do { c = Math.floor(Math.random() * this.cols); r = Math.floor(Math.random() * this.rows); } while (this.isBlocked(c, r));
    return this.center(c, r);
  }
}
