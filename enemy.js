import * as THREE from 'three';

// رفتارها بر اساس نام ثبت می‌شوند؛ باس یا دشمن جدید = یک رفتار جدید + داده در config.js
const BEHAVIORS = {
  hunter(enemy, dt, player, level, rage) {
    const d = enemy.data;
    const dist = Math.hypot(player.position.x - enemy.position.x, player.position.z - enemy.position.z);
    const sees = level.lineOfSight(enemy.position, player.position);
    if ((sees && dist < d.detectRange) || dist < d.hearRange) enemy.memory = d.loseTime;
    else enemy.memory = Math.max(0, enemy.memory - dt);

    const chasing = enemy.memory > 0;
    if (chasing && !enemy.chasing) enemy.justSpotted = true;
    enemy.chasing = chasing;

    let goal = player.position;
    if (!chasing) {
      if (!enemy.wander || enemy.position.distanceTo(enemy.wander) < 0.6) enemy.wander = level.randomOpenCell();
      goal = enemy.wander;
    }
    const speed = chasing ? d.chaseSpeed * (rage ? d.rageMultiplier : 1) : d.patrolSpeed;
    if (!(chasing && dist < d.attackRange * 0.7)) {
      const target = level.lineOfSight(enemy.position, goal, d.radius) ? goal : level.nextStep(enemy.position, goal);
      enemy.moveToward(target, speed * dt, level);
    }
    if (chasing && sees && dist < d.attackRange && enemy.attackTimer <= 0) {
      enemy.attackTimer = d.attackCooldown;
      player.damage(d.damage);
      enemy.justAttacked = true;
    }
  },
};

export class Enemy {
  constructor(data, start) {
    this.data = data;
    this.position = start.clone();
    this.memory = 0;
    this.stunned = 0;
    this.attackTimer = 0;
    this.time = 0;
    this.chasing = false;
    this.wander = null;
    this.mesh = this.buildModel();
    this.mesh.position.copy(this.position);
  }

  buildModel() {
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: this.data.skin, roughness: 0.7 });
    const bone = new THREE.MeshStandardMaterial({ color: 0x8d8272, roughness: 0.6 });
    const glow = new THREE.MeshBasicMaterial({ color: this.data.eyes, fog: false });
    const part = (parent, geo, mat, x, y, z) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    const torso = part(g, new THREE.CapsuleGeometry(0.28, 0.6, 6, 12), skin, 0, 1.3, 0);
    torso.rotation.x = 0.35; // قوز
    for (let i = 0; i < 3; i++) part(torso, new THREE.TorusGeometry(0.27 - i * 0.02, 0.022, 5, 14, Math.PI), bone, 0, 0.2 - i * 0.17, 0.03).rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) part(torso, new THREE.ConeGeometry(0.05, 0.22, 6), bone, 0, 0.35 - i * 0.2, -0.3).rotation.x = -Math.PI / 2;
    const head = part(g, new THREE.SphereGeometry(0.23, 16, 12), skin, 0, 1.93, 0.27);
    head.scale.set(0.9, 1.15, 1);
    for (const s of [-1, 1]) {
      part(head, new THREE.SphereGeometry(0.038, 8, 6), glow, s * 0.085, 0.03, 0.205);
      part(head, new THREE.ConeGeometry(0.05, 0.28, 6), bone, s * 0.14, 0.23, 0).rotation.z = -s * 0.5;
    }
    part(head, new THREE.BoxGeometry(0.2, 0.07, 0.05), new THREE.MeshBasicMaterial({ color: 0x100000 }), 0, -0.11, 0.2);
    for (let i = -2; i <= 2; i++) part(head, new THREE.ConeGeometry(0.012, 0.06, 4), bone, i * 0.035, -0.095, 0.23).rotation.x = Math.PI;

    const limb = (x, y, length, radius, claws) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      g.add(pivot);
      part(pivot, new THREE.CylinderGeometry(radius, radius * 0.6, length, 8), skin, 0, -length / 2, 0);
      if (claws) for (let i = -1; i <= 1; i++) part(pivot, new THREE.ConeGeometry(0.022, 0.22, 5), bone, i * 0.05, -length - 0.08, 0.02).rotation.x = Math.PI;
      return pivot;
    };
    this.arms = [limb(-0.37, 1.65, 0.95, 0.08, true), limb(0.37, 1.65, 0.95, 0.08, true)];
    this.legs = [limb(-0.16, 0.95, 0.95, 0.11), limb(0.16, 0.95, 0.95, 0.11)];
    const aura = new THREE.PointLight(this.data.eyes, 2.5, 3.5, 2);
    aura.position.set(0, 1.9, 0.6);
    g.add(aura);
    return g;
  }

  stun(seconds) { this.stunned = seconds; }

  moveToward(target, step, level) {
    const dx = target.x - this.position.x, dz = target.z - this.position.z, len = Math.hypot(dx, dz);
    if (len < 0.01) return;
    const k = Math.min(step, len) / len;
    this.position.x += dx * k;
    this.position.z += dz * k;
    level.resolve(this.position, this.data.radius);
    this.face(dx, dz);
    this.walk = (this.walk || 0) + step * 3.2;
  }

  face(dx, dz) {
    const want = Math.atan2(dx, dz);
    const diff = Math.atan2(Math.sin(want - this.mesh.rotation.y), Math.cos(want - this.mesh.rotation.y));
    this.mesh.rotation.y += diff * 0.2;
  }

  update(dt, player, level, rage) {
    this.time += dt;
    this.justAttacked = this.justSpotted = false;
    this.attackTimer = Math.max(0, this.attackTimer - dt);
    if (this.stunned > 0) this.stunned = Math.max(0, this.stunned - dt);
    else BEHAVIORS[this.data.behavior](this, dt, player, level, rage);
    this.animate();
  }

  animate() {
    const swing = Math.sin(this.walk || 0) * 0.6;
    const attack = this.attackTimer > this.data.attackCooldown - 0.35;
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;
    this.arms.forEach((a, i) => {
      a.rotation.x = attack ? -2 : this.chasing ? -1.25 + Math.sin(this.time * 8 + i * 2) * 0.2 : (i ? swing : -swing) * 0.6;
    });
    this.mesh.position.set(this.position.x, Math.abs(swing) * 0.05, this.position.z);
    this.mesh.rotation.z = this.stunned > 0 ? Math.sin(this.time * 30) * 0.08 : 0;
  }
}
