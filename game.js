import * as THREE from 'three';
import { CHARACTERS, ENEMIES, LEVELS, QUALITY, DEFAULT_SETTINGS } from './config.js';
import { Level } from './level.js';
import { Player } from './player.js';
import { Enemy } from './enemy.js';
import { Controls } from './controls.js';
import { UI } from './ui.js';
import { Audio } from './audio.js';

const STORE = 'zirzamin-hami-settings';

function loadSettings() {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; }
  catch { return { ...DEFAULT_SETTINGS }; }
}

export class Game {
  constructor(canvas) {
    this.settings = loadSettings();
    if (!QUALITY[this.settings.quality]) this.settings.quality = DEFAULT_SETTINGS.quality;
    this.state = 'menu'; // menu | playing | paused | won | lost
    this.levelIndex = 0;
    this.audio = new Audio();
    this.ui = new UI(this.settings, {
      action: (a) => this.action(a),
      setting: (k, v) => this.setSetting(k, v),
    });
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.08, 60);
    this.controls = new Controls(canvas, {
      interact: () => this.interact(),
      ability: () => this.useAbility(),
      escape: () => this.escape(),
      lostLock: () => this.pause(),
    });
    this.applySettings();

    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.state = 'menu';
      this.ui.error('حافظه‌ی گرافیکی قطع شد. صفحه را تازه کنید و کیفیت را «کم» بگذارید.');
    });

    this.buildWorld();
    this.resize();
    this.ui.show('menu');
    this.last = performance.now();
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  setSetting(key, value) {
    this.settings[key] = value;
    try { localStorage.setItem(STORE, JSON.stringify(this.settings)); } catch { /* حالت خصوصی */ }
    this.applySettings();
  }

  applySettings() {
    const q = QUALITY[this.settings.quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    this.renderer.toneMappingExposure = this.settings.brightness;
    this.controls.sensitivity = this.settings.sensitivity;
    this.audio.setVolume(this.settings.volume);
    this.resize();
    // تغییر کیفیت سایه و غبار از شروع بعدی اعمال می‌شود.
  }

  disposeWorld() {
    if (!this.scene) return;
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); }
      o.shadow?.dispose?.();
      if (o.isInstancedMesh) o.dispose();
    });
  }

  buildWorld() {
    this.disposeWorld();
    const data = LEVELS[this.levelIndex];
    const character = CHARACTERS.find((c) => c.id === this.settings.character) || CHARACTERS[0];
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07090a);
    this.scene.fog = new THREE.FogExp2(0x07090a, 0.065);
    this.level = new Level(data, QUALITY[this.settings.quality]);
    this.scene.add(this.level.group);
    this.player = new Player(character, this.level.start);
    this.enemies = [new Enemy(ENEMIES[data.enemy], this.level.enemyStart)];
    this.enemies.forEach((e) => this.scene.add(e.mesh));

    const flashlight = new THREE.SpotLight(0xdfe8ff, 14, 16, 0.55, 0.7, 1.4);
    flashlight.position.set(0.2, -0.15, 0);
    flashlight.target.position.set(0, -0.1, -1);
    this.camera.clear();
    this.camera.add(flashlight, flashlight.target);
    this.scene.add(this.camera);

    this.buildKey();
    this.elapsed = 0;
    this.player.applyTo(this.camera);
  }

  buildKey() {
    const spots = this.level.keySpots;
    const spot = spots[Math.floor(Math.random() * spots.length)];
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc23a, metalness: 0.8, roughness: 0.3, emissive: 0x7a4d00, emissiveIntensity: this.player.data.keyGlow });
    const key = new THREE.Group();
    const add = (geo, x, y) => { const m = new THREE.Mesh(geo, gold); m.position.set(x, y, 0); key.add(m); return m; };
    add(new THREE.TorusGeometry(0.13, 0.035, 8, 20), 0, 0.17);
    add(new THREE.BoxGeometry(0.05, 0.34, 0.05), 0, -0.13);
    add(new THREE.BoxGeometry(0.12, 0.05, 0.05), 0.07, -0.27);
    add(new THREE.BoxGeometry(0.09, 0.05, 0.05), 0.055, -0.18);
    key.add(new THREE.PointLight(0xffb830, 2 * this.player.data.keyGlow, 3 + this.player.data.keyGlow, 1.8));
    key.position.set(spot.x, 1, spot.z);
    this.key = key;
    this.scene.add(key);
  }

  action(name) {
    if (name === 'characters') this.ui.show('characters');
    else if (name === 'settings') { this.returnTo = this.ui.current; this.ui.show('settings'); }
    else if (name === 'back') this.ui.show(this.returnTo || 'menu');
    else if (name === 'start' || name === 'restart') this.start();
    else if (name === 'resume') this.resume();
    else if (name === 'pause') this.pause();
    else if (name === 'menu') this.toMenu();
  }

  start() {
    this.audio.unlock();
    this.audio.resume();
    if (this.controls.touch) this.goLandscape();
    this.buildWorld();
    this.resize();
    this.ui.setupHud(this.player, this.controls.touch);
    this.resume();
    this.ui.toast(this.controls.touch ? 'چپ: حرکت — راست: نگاه' : 'WASD حرکت — E تعامل — Q توانایی');
  }

  async goLandscape() {
    // روی بعضی مرورگرها (مثل Safari آیفون) پشتیبانی نمی‌شود؛ آن‌وقت راهنمای چرخاندن دیده می‌شود.
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement) await (el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.());
      await screen.orientation?.lock?.('landscape');
    } catch { /* مهم نیست */ }
  }

  resume() {
    if (this.state === 'playing') return;
    this.state = 'playing';
    this.controls.reset();
    this.controls.enabled = true;
    this.ui.show('game');
    this.audio.resume();
    document.activeElement?.blur?.();
    this.controls.lockPointer();
    this.resize();
  }

  stop(state, screen) {
    this.state = state;
    this.controls.enabled = false;
    this.controls.reset();
    this.controls.unlockPointer();
    this.ui.show(screen);
  }

  pause() {
    if (this.state !== 'playing') return;
    this.stop('paused', 'pause');
    this.audio.suspend();
    this.pausedAt = performance.now();
  }

  escape() {
    if (this.ui.current === 'settings') this.action('back');
    else if (this.state === 'playing') this.pause();
    // جلوگیری از ادامه‌ی فوری وقتی همان ESC قفل ماوس را آزاد کرده است
    else if (this.state === 'paused' && performance.now() - this.pausedAt > 300) this.resume();
  }

  toMenu() {
    this.stop('menu', 'menu');
    this.audio.suspend();
    document.body.classList.remove('need-rotate');
    try { screen.orientation?.unlock?.(); } catch { /* */ }
  }

  target() {
    if (this.state !== 'playing' || this.level.doorOpening) return null;
    const p = this.player.position;
    if (!this.player.hasKey && Math.hypot(this.key.position.x - p.x, this.key.position.z - p.z) < this.player.data.keyRadius
      && this.level.lineOfSight(p, this.key.position)) return 'key';
    if (Math.hypot(this.level.doorPos.x - p.x, this.level.doorPos.z - p.z) < 2) return 'door';
    return null;
  }

  interact() {
    const t = this.target();
    if (t === 'key') {
      this.player.hasKey = true;
      this.key.visible = false;
      this.audio.play('pickup');
      this.ui.toast('کلید را برداشتی! حالا به در خروجی برو.');
    } else if (t === 'door') {
      if (!this.player.hasKey) { this.ui.toast('در قفل است. اول کلید را پیدا کن.'); return; }
      this.level.openDoor();
      this.audio.play('door');
    }
  }

  useAbility() {
    if (this.state !== 'playing') return;
    const msg = this.player.useAbility(this);
    if (msg) { this.ui.toast(msg); this.audio.play('ability'); }
  }

  compass() {
    if (!this.player.effects.sense) return null;
    const to = this.player.hasKey ? this.level.doorPos : this.key.position;
    const dx = to.x - this.player.position.x, dz = to.z - this.player.position.z;
    const f = this.player.forward();
    return { angle: Math.atan2(f.x * dz - f.z * dx, f.x * dx + f.z * dz), distance: Math.hypot(dx, dz) };
  }

  update(dt) {
    this.elapsed += dt;
    const [lx, ly] = this.controls.takeLook();
    this.player.look(lx, ly);
    this.player.update(dt, this.controls.move(), this.level);
    this.level.update(dt);
    this.key.rotation.y += dt * 1.6;
    this.key.position.y = 1 + Math.sin(this.elapsed * 2) * 0.08;

    let danger = 0;
    const active = this.elapsed > this.level.data.graceTime && !this.level.doorOpening;
    for (const e of this.enemies) {
      if (active) {
        e.update(dt, this.player, this.level, this.player.hasKey);
        if (e.justSpotted) this.audio.play('growl');
        if (e.justAttacked) {
          this.audio.play('hurt');
          this.ui.flashHurt();
          navigator.vibrate?.(120);
        }
      }
      danger = Math.max(danger, 1 - e.position.distanceTo(this.player.position) / 14);
    }
    this.audio.update(dt, Math.max(0, danger));
    this.player.applyTo(this.camera);

    const t = this.target();
    const key = this.controls.touch ? 'دکمه‌ی تعامل' : 'E';
    const prompt = t === 'key' ? `${key}: برداشتن کلید` : t === 'door' ? `${key}: ${this.player.hasKey ? 'باز کردن در' : 'در قفل است'}` : '';
    const objective = this.level.doorOpening ? 'در باز می‌شود…' : this.player.hasKey ? 'هدف: به در خروجی برس' : 'هدف: کلید را پیدا کن';
    this.ui.updateHud({ player: this.player, objective, prompt, compass: this.compass() });

    if (this.player.health <= 0) this.stop('lost', 'lose');
    else if (this.level.doorOpen >= 1) {
      this.ui.winText(this.elapsed, this.player.data.name);
      this.stop('won', 'win');
    }
  }

  frame(now) {
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
    this.last = now;
    const portrait = this.controls.touch && window.innerHeight > window.innerWidth
      && (this.state === 'playing' || this.state === 'paused');
    document.body.classList.toggle('need-rotate', portrait);
    if (this.state === 'playing' && !portrait) this.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    if (!this.renderer || !this.camera) return;
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }
}
