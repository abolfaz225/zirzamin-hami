import * as THREE from 'three';

// هر نوع توانایی یک تابع است؛ برای توانایی جدید یک مورد اضافه کنید.
const ABILITIES = {
  stun: (player, a, world) => {
    if (world.enemies.every((e) => e.position.distanceTo(player.position) > a.range)) return 'دشمن در برد فریاد نیست';
    world.enemies.forEach((e) => { if (e.position.distanceTo(player.position) <= a.range) e.stun(a.duration); });
  },
  sprint: (player, a) => { player.effects.sprint = a.duration; },
  shield: (player, a) => { player.effects.shield = a.duration; },
  sense: (player, a) => { player.effects.sense = a.duration; },
};

export class Player {
  constructor(data, start) {
    this.data = data;
    this.position = start.clone();
    this.health = data.health;
    this.yaw = Math.PI; // رو به سمت +Z
    this.pitch = 0;
    this.radius = 0.35;
    this.eye = 1.6;
    this.cooldown = 0;
    this.effects = { sprint: 0, shield: 0, sense: 0 };
    this.bob = 0;
    this.hasKey = false;
  }

  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch - dy));
  }

  update(dt, move, level) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    for (const k in this.effects) this.effects[k] = Math.max(0, this.effects[k] - dt);
    let { x, y } = move; // x راست، y جلو
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    const speed = this.data.speed * (this.effects.sprint ? this.data.ability.multiplier : 1);
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    this.position.x += (cos * x - sin * y) * speed * dt;
    this.position.z += (-sin * x - cos * y) * speed * dt;
    level.resolve(this.position, this.radius);
    this.bob += Math.min(len, 1) * dt * speed * 2.4;
  }

  useAbility(world) {
    if (this.cooldown > 0) return null;
    const a = this.data.ability;
    const fail = ABILITIES[a.type](this, a, world);
    if (fail) return fail;
    this.cooldown = a.cooldown;
    return `${a.name} فعال شد`;
  }

  damage(amount) {
    if (this.effects.shield) amount *= this.data.ability.damageScale;
    this.health = Math.max(0, this.health - amount);
  }

  applyTo(camera) {
    camera.position.set(this.position.x, this.eye + Math.sin(this.bob) * 0.04, this.position.z);
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  forward() { return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
}
