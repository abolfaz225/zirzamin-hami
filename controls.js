// ورودی کیبورد، ماوس و لمس. خروجی: بردار حرکت، تغییر نگاه و رویدادهای تعامل/توانایی/توقف.
export class Controls {
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.enabled = false;
    this.sensitivity = 1;
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };
    this.lookX = 0;
    this.lookY = 0;
    this.touch = window.matchMedia('(pointer: coarse)').matches;
    this.bindKeyboard();
    this.bindMouse();
    this.bindTouch();
  }

  bindKeyboard() {
    // e.code مستقل از زبان کیبورد است (با کیبورد فارسی هم کار می‌کند).
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') { if (!e.repeat) this.handlers.escape(); return; }
      if (!this.enabled) return;
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      this.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'KeyE') this.handlers.interact();
      if (e.code === 'KeyQ') this.handlers.ability();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.reset());
  }

  bindMouse() {
    this.canvas.addEventListener('click', () => { if (this.enabled && !this.touch) this.lockPointer(); });
    document.addEventListener('mousemove', (e) => {
      if (!this.enabled || document.pointerLockElement !== this.canvas) return;
      this.lookX += e.movementX * 0.0022 * this.sensitivity;
      this.lookY += e.movementY * 0.0022 * this.sensitivity;
    });
    document.addEventListener('pointerlockchange', () => {
      // قفل ناهمگام است؛ اگر بعد از پایان بازی برسد، آزادش کن تا دکمه‌ها کار کنند.
      if (document.pointerLockElement && !this.enabled) document.exitPointerLock();
      else if (!document.pointerLockElement && this.enabled && !this.touch) this.handlers.lostLock();
    });
  }

  lockPointer() {
    if (this.touch || !this.canvas.requestPointerLock) return;
    try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* مرورگر اجازه نداد؛ با کلیک دوباره */ }
  }

  unlockPointer() { if (document.pointerLockElement) document.exitPointerLock(); }

  bindTouch() {
    const $ = (id) => document.getElementById(id);
    const zoneMove = $('zone-move'), zoneLook = $('zone-look'), stick = $('stick'), knob = stick.firstElementChild;
    let moveId = null, lookId = null, origin = null, last = null;

    const drag = (el, onDown, onMove, onUp) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!this.enabled || !onDown(e)) return;
        try { el.setPointerCapture(e.pointerId); } catch { /* اشاره‌گر از بین رفته */ }
      });
      el.addEventListener('pointermove', onMove);
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, onUp);
    };

    this.releaseMove = () => {
      moveId = null;
      this.stick.x = this.stick.y = 0;
      knob.style.transform = '';
      stick.style.left = stick.style.top = stick.style.bottom = '';
    };
    this.releaseLook = () => { lookId = null; };

    drag(zoneMove, (e) => {
      if (moveId !== null) return false;
      moveId = e.pointerId;
      origin = { x: e.clientX, y: e.clientY };
      // جوی‌استیک زیر انگشت ظاهر می‌شود
      stick.style.left = `${e.clientX - 60}px`;
      stick.style.top = `${e.clientY - 60}px`;
      stick.style.bottom = 'auto';
      return true;
    }, (e) => {
      if (e.pointerId !== moveId) return;
      let dx = e.clientX - origin.x, dy = e.clientY - origin.y;
      const len = Math.hypot(dx, dy), max = 55;
      if (len > max) { dx *= max / len; dy *= max / len; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.stick.x = dx / max;
      this.stick.y = -dy / max;
    }, (e) => { if (e.pointerId === moveId) this.releaseMove(); });

    drag(zoneLook, (e) => {
      if (lookId !== null) return false;
      lookId = e.pointerId;
      last = { x: e.clientX, y: e.clientY };
      return true;
    }, (e) => {
      if (e.pointerId !== lookId) return;
      this.lookX += (e.clientX - last.x) * 0.006 * this.sensitivity;
      this.lookY += (e.clientY - last.y) * 0.006 * this.sensitivity;
      last = { x: e.clientX, y: e.clientY };
    }, (e) => { if (e.pointerId === lookId) this.releaseLook(); });

    const press = (id, fn) => $(id).addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.enabled) fn();
    });
    press('btn-interact', () => this.handlers.interact());
    press('btn-ability', () => this.handlers.ability());
  }

  reset() {
    this.keys.clear();
    this.releaseMove?.();
    this.releaseLook?.();
    this.lookX = this.lookY = 0;
  }

  move() {
    const k = (...codes) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    return {
      x: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.stick.x,
      y: k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + this.stick.y,
    };
  }

  takeLook() {
    const out = [this.lookX, this.lookY];
    this.lookX = this.lookY = 0;
    return out;
  }
}
