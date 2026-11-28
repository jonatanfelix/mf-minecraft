// Rootrise — first-person movement: voxel collision, one-block step-up, gravity,
// and climbing the living stalks by pressing into them and walking up.

import { TUNING, WORLD } from './config.js';

export class Player {
  constructor(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.climbing = false;
    this.bob = 0;
    this.stepTimer = 0;
    this.justLanded = 0;
  }

  get eyeY() {
    return this.y + TUNING.eyeHeight + Math.sin(this.bob) * 0.035;
  }

  get camera() {
    return { x: this.x, y: this.eyeY, z: this.z, yaw: this.yaw, pitch: this.pitch };
  }

  collides(world, x = this.x, y = this.y, z = this.z) {
    const h = TUNING.playerHalf;
    const x0 = Math.floor(x - h + 0.002);
    const x1 = Math.floor(x + h - 0.002);
    const y0 = Math.floor(y + 0.002);
    const y1 = Math.floor(y + TUNING.playerHeight - 0.002);
    const z0 = Math.floor(z - h + 0.002);
    const z1 = Math.floor(z + h - 0.002);
    for (let yy = y0; yy <= y1; yy++) {
      for (let zz = z0; zz <= z1; zz++) {
        for (let xx = x0; xx <= x1; xx++) {
          if (world.isSolid(xx, yy, zz)) return true;
        }
      }
    }
    return false;
  }

  touchingStalk(world) {
    const h = TUNING.playerHalf + 0.16;
    const x0 = Math.floor(this.x - h);
    const x1 = Math.floor(this.x + h);
    const z0 = Math.floor(this.z - h);
    const z1 = Math.floor(this.z + h);
    const y0 = Math.floor(this.y + 0.1);
    const y1 = Math.floor(this.y + TUNING.playerHeight - 0.2);
    for (let yy = y0; yy <= y1; yy++) {
      for (let zz = z0; zz <= z1; zz++) {
        for (let xx = x0; xx <= x1; xx++) {
          if (world.isClimbable(xx, yy, zz)) return true;
        }
      }
    }
    return false;
  }

  moveAxis(world, axis, amount) {
    const before = this[axis];
    this[axis] += amount;
    if (!this.collides(world)) return true;
    if (this.onGround) {
      const y0 = this.y;
      this.y += 1.02;
      if (!this.collides(world)) return true;
      this.y = y0;
    }
    this[axis] = before;
    return false;
  }

  update(dt, world, move) {
    this.step = false;
    const forward = move.forward || 0;
    const strafe = move.strafe || 0;
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    let wishX = -sy * forward + cy * strafe;
    let wishZ = -cy * forward - sy * strafe;
    const len = Math.hypot(wishX, wishZ);
    if (len > 0) {
      wishX /= len;
      wishZ /= len;
    }

    const speed = move.sprint ? TUNING.sprintSpeed : TUNING.walkSpeed;
    const accel = this.onGround ? 14 : 5;
    const blend = Math.min(1, accel * dt);
    this.vx += (wishX * speed - this.vx) * blend;
    this.vz += (wishZ * speed - this.vz) * blend;

    const stalk = this.touchingStalk(world);
    const wantsUp = move.jump || forward > 0.1;
    this.climbing = stalk && wantsUp;
    if (stalk && wantsUp) {
      this.vy = TUNING.climbSpeed;
      this.onGround = false;
    } else if (stalk && !this.onGround) {
      this.vy = Math.max(this.vy - TUNING.gravity * 0.35 * dt, -2.4);
    } else {
      this.vy -= TUNING.gravity * dt;
      if (this.vy < -38) this.vy = -38;
    }

    if (move.jump && this.onGround && !stalk) {
      this.vy = TUNING.jumpSpeed;
      this.onGround = false;
    }

    const wasAir = !this.onGround;

    // horizontal, axis by axis, so a wall slides instead of stopping you dead
    if (Math.abs(this.vx) > 1e-4) {
      const before = this.x;
      if (!this.moveAxis(world, 'x', this.vx * dt)) this.vx = 0;
      if (this.x === before && !this.onGround) this.vx = 0;
    }
    if (Math.abs(this.vz) > 1e-4) {
      const before = this.z;
      if (!this.moveAxis(world, 'z', this.vz * dt)) this.vz = 0;
      if (this.z === before && !this.onGround) this.vz = 0;
    }

    // vertical
    this.onGround = false;
    const beforeY = this.y;
    this.y += this.vy * dt;
    if (this.collides(world)) {
      this.y = beforeY;
      if (this.vy < 0) this.onGround = true;
      this.vy = 0;
    }
    if (!this.onGround && this.collides(world, this.x, this.y - 0.06, this.z)) {
      this.onGround = true;
      if (this.vy < 0) this.vy = 0;
    }

    if (this.onGround) {
      if (wasAir && this.vy === 0) this.justLanded = 1;
      const moving = Math.hypot(this.vx, this.vz) > 0.6;
      this.bob += dt * (moving ? (move.sprint ? 11 : 8) : 2);
      this.stepTimer -= dt;
      if (moving && this.stepTimer <= 0) {
        this.stepTimer = move.sprint ? 0.3 : 0.42;
        this.step = true;
      }
    } else {
      this.bob += dt * 1.2;
    }

    this.y = Math.min(this.y, WORLD.height + 6);
    return this;
  }
}

export function findSpawn(world) {
  const cx = Math.floor(world.w / 2);
  const cz = Math.floor(world.d / 2);
  for (let r = 0; r < 10; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = cx + dx;
        const z = cz + dz;
        const top = world.topY(x, z);
        if (top < 4) continue;
        if (world.get(x, top, z) === 0) continue;
        if (world.isSolid(x, top + 1, z) || world.isSolid(x, top + 2, z)) continue;
        return { x: x + 0.5, y: top + 1, z: z + 0.5 };
      }
    }
  }
  return { x: cx + 0.5, y: 30, z: cz + 0.5 };
}
