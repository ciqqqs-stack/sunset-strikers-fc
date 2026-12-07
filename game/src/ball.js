// The ball: position, velocity and the boards.
//
// The ball knows nothing about goals or players. It rolls, slows
// down, bounces off the arena boards, and tells the match when it
// has crossed a goal line. The match owns everything else.

import { BALL, PITCH } from './config.js';

export class Ball {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.r = BALL.radius;
    this.lastTouch = null; // team key of the last player to kick it
    this.resting = true;
    this.trail = []; // recent positions, for the motion streak
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  place(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.resting = true;
    this.trail = [];
  }

  /** Launch the ball along an angle with a given speed. */
  kick(angle, speed, teamKey) {
    const capped = Math.min(speed, BALL.maxSpeed);
    this.vx = Math.cos(angle) * capped;
    this.vy = Math.sin(angle) * capped;
    this.lastTouch = teamKey;
    this.resting = false;
  }

  /** Nudge the ball without changing who last touched it. */
  nudge(angle, speed) {
    this.vx += Math.cos(angle) * speed;
    this.vy += Math.sin(angle) * speed;
    this.resting = false;
  }

  /** Sit glued to a carrier's feet, a step ahead of where they face. */
  glueTo(px, py, facingX, facingY) {
    const len = Math.hypot(facingX, facingY) || 1;
    this.x = px + (facingX / len) * BALL.dribbleGap;
    this.y = py + (facingY / len) * BALL.dribbleGap;
    this.vx = 0;
    this.vy = 0;
    this.resting = true;
  }

  /** Is the whole ball past a goal line, inside the mouth? */
  goalSide() {
    const top = PITCH.y + PITCH.height / 2 - PITCH.goalHalfHeight;
    const bottom = PITCH.y + PITCH.height / 2 + PITCH.goalHalfHeight;
    if (this.y < top + this.r || this.y > bottom - this.r) return null;
    if (this.x + this.r < PITCH.x) return 'left';
    if (this.x - this.r > PITCH.x + PITCH.width) return 'right';
    return null;
  }

  update(dt) {
    if (this.resting) return;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > BALL.trailLength) this.trail.shift();
    // Rolling friction: exponential decay, then a hard stop.
    const damp = Math.exp(-BALL.friction * dt);
    this.vx *= damp;
    this.vy *= damp;
    if (this.speed < BALL.stopSpeed) {
      this.vx = 0;
      this.vy = 0;
      this.resting = true;
      this.trail = [];
    }
    this._bounceBoards();
  }

  _bounceBoards() {
    const left = PITCH.x;
    const right = PITCH.x + PITCH.width;
    const top = PITCH.y;
    const bottom = PITCH.y + PITCH.height;
    const mouthTop = PITCH.y + PITCH.height / 2 - PITCH.goalHalfHeight;
    const mouthBottom = PITCH.y + PITCH.height / 2 + PITCH.goalHalfHeight;
    const inMouth = this.y > mouthTop && this.y < mouthBottom;
    let hit = false;
    if (this.y - this.r < top) {
      this.y = top + this.r;
      this.vy = Math.abs(this.vy) * 0.62;
      hit = true;
    } else if (this.y + this.r > bottom) {
      this.y = bottom - this.r;
      this.vy = -Math.abs(this.vy) * 0.62;
      hit = true;
    }
    if (!inMouth) {
      if (this.x - this.r < left) {
        this.x = left + this.r;
        this.vx = Math.abs(this.vx) * 0.62;
        hit = true;
      } else if (this.x + this.r > right) {
        this.x = right - this.r;
        this.vx = -Math.abs(this.vx) * 0.62;
        hit = true;
      }
    } else {
      // Inside the mouth the ball may enter the net pocket; the back
      // of the net stops it well past the line.
      const netLeft = left - PITCH.goalDepth;
      const netRight = right + PITCH.goalDepth;
      if (this.x - this.r < netLeft) {
        this.x = netLeft + this.r;
        this.vx = Math.abs(this.vx) * 0.3;
        hit = true;
      } else if (this.x + this.r > netRight) {
        this.x = netRight - this.r;
        this.vx = -Math.abs(this.vx) * 0.3;
        hit = true;
      }
    }
    if (hit && this.speed > 60) this._boardHit = true;
  }

  /** True once when the last update hit a board hard enough to hear. */
  consumeBoardHit() {
    const hit = this._boardHit === true;
    this._boardHit = false;
    return hit;
  }
}
