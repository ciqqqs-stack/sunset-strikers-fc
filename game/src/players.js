// Players: squads, movement and the AI that runs them.
//
// Ten players, five a side. One Ember outfielder is human-controlled;
// everyone else — teammates, opponents and both goalkeepers — is
// driven here. The match (world.js) decides who the carrier is and
// who is controlled; this file only moves bodies.

import { BALL, FORMATION, PITCH, PLAYER, TEAMS } from './config.js';

let nextNumber = 1;

/** Where a team's own goal sits, and which way it attacks. */
export function goalOf(teamKey) {
  const attacksRight = TEAMS[teamKey].attacksRight;
  return {
    ownX: attacksRight ? PITCH.x : PITCH.x + PITCH.width,
    targetX: attacksRight ? PITCH.x + PITCH.width : PITCH.x,
    dir: attacksRight ? 1 : -1,
  };
}

export class Player {
  constructor(teamKey, role, slotName, number) {
    this.team = teamKey;
    this.role = role; // 'keeper' | 'field'
    this.slot = slotName;
    this.number = number;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.facing = { x: goalOf(teamKey).dir, y: 0 };
    this.stamina = PLAYER.staminaMax;
    this.sprintLocked = false;
    this.tackleTimer = 0;
    this.passTimer = 0;
    this.holdT = 0; // how long this player has held the ball (keepers)
    this.home = { x: 0, y: 0 };
  }

  get isKeeper() {
    return this.role === 'keeper';
  }

  distTo(x, y) {
    return Math.hypot(this.x - x, this.y - y);
  }

  /** Absolute home spot from the formation table. */
  setHome() {
    const [fx, fy] = FORMATION[this.slot];
    const g = goalOf(this.team);
    this.home.x = g.ownX + g.dir * fx * PITCH.width;
    this.home.y = PITCH.y + fy * PITCH.height;
    this.x = this.home.x;
    this.y = this.home.y;
    this.vx = 0;
    this.vy = 0;
    this.facing = { x: g.dir, y: 0 };
  }

  /** Accelerate towards a target point, capped at topSpeed. */
  steer(tx, ty, dt, topSpeed) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      this.vx *= Math.exp(-8 * dt);
      this.vy *= Math.exp(-8 * dt);
    } else {
      const want = Math.min(topSpeed, d * 4);
      this.vx += (dx / d) * PLAYER.accel * dt;
      this.vy += (dy / d) * PLAYER.accel * dt;
      const sp = Math.hypot(this.vx, this.vy);
      if (sp > want) {
        this.vx = (this.vx / sp) * want;
        this.vy = (this.vy / sp) * want;
      }
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const sp = Math.hypot(this.vx, this.vy);
    if (sp > 12) {
      this.facing.x = this.vx / sp;
      this.facing.y = this.vy / sp;
    }
    this._clamp();
  }

  /** Stand still-ish, keeping the body square to the ball. */
  idleFace(bx, by, dt) {
    this.vx *= Math.exp(-6 * dt);
    this.vy *= Math.exp(-6 * dt);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const dx = bx - this.x;
    const dy = by - this.y;
    const d = Math.hypot(dx, dy);
    if (d > 1) {
      this.facing.x = dx / d;
      this.facing.y = dy / d;
    }
    this._clamp();
  }

  _clamp() {
    const r = PLAYER.radius;
    this.x = Math.min(PITCH.x + PITCH.width - r, Math.max(PITCH.x + r, this.x));
    this.y = Math.min(PITCH.y + PITCH.height - r, Math.max(PITCH.y + r, this.y));
  }

  tickTimers(dt) {
    this.tackleTimer = Math.max(0, this.tackleTimer - dt);
    this.passTimer = Math.max(0, this.passTimer - dt);
  }
}

/** Build both squads: keeper + four outfielders each, numbered 1-10. */
export function buildSquads() {
  nextNumber = 1;
  const squads = [];
  for (const teamKey of ['ember', 'azure']) {
    const slots = ['keeper', 'defenderNear', 'defenderFar', 'midfielder', 'forward'];
    for (const slot of slots) {
      const p = new Player(teamKey, slot === 'keeper' ? 'keeper' : 'field', slot, nextNumber++);
      p.setHome();
      squads.push(p);
    }
  }
  return squads;
}

/** The open teammate a pass should go to: forward, open, reachable. */
export function pickPassTarget(carrier, teammates, opponents) {
  const g = goalOf(carrier.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === carrier || mate.isKeeper) continue;
    const forward = (mate.x - carrier.x) * g.dir;
    let nearestFoe = Infinity;
    for (const foe of opponents) nearestFoe = Math.min(nearestFoe, mate.distTo(foe.x, foe.y));
    const dist = carrier.distTo(mate.x, mate.y);
    if (dist < 40 || dist > 620) continue;
    const score = forward * 1.4 + nearestFoe * 1.1 - Math.abs(dist - 260) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/**
 * One AI step for a single player.
 *
 * `world` is the match: ball, carrier, controlled player, both
 * squads and the actions shoot/pass live on it. The player only
 * ever steers; shots and passes go back through the world so the
 * rules stay in one place.
 */
export function aiStep(player, dt, world) {
  const { ball, carrier } = world;
  const g = goalOf(player.team);
  const mates = world.players.filter((p) => p.team === player.team);
  const foes = world.players.filter((p) => p.team !== player.team);
  player.tickTimers(dt);

  if (player.isKeeper) {
    if (carrier === player) {
      // A keeper who has caught the ball plays it out after a beat
      // instead of standing on it until someone tackles him.
      player.holdT += dt;
      player.idleFace(ball.x, ball.y, dt);
      if (player.holdT >= PLAYER.keeperHoldSeconds) {
        player.holdT = 0;
        const outlet = pickPassTarget(player, mates, foes);
        if (outlet) {
          world.tryPass(player, outlet);
        } else {
          // No team-mate is open: punt it upfield.
          world.ball.kick(g.dir > 0 ? 0 : Math.PI, 640, player.team);
          world.carrier = null;
          world.sound.kick(0.7);
        }
      }
      return;
    }
    player.holdT = 0;
    keeperStep(player, dt, world, g);
    return;
  }

  if (carrier === player) {
    // With the ball: drive at goal, shoot in range, pass if crowded.
    const goalY = PITCH.y + PITCH.height / 2;
    const distGoal = Math.hypot(g.targetX - player.x, goalY - player.y);
    const presser = foes.filter((f) => !f.isKeeper).reduce(
      (near, f) => Math.min(near, player.distTo(f.x, f.y)),
      Infinity,
    );
    if (distGoal < PLAYER.shootRange && player.passTimer <= 0) {
      world.tryShoot(player);
      return;
    }
    if (presser < 46 && player.passTimer <= 0) {
      const target = pickPassTarget(player, mates, foes);
      if (target) {
        world.tryPass(player, target);
        return;
      }
    }
    const aimY = goalY + Math.sin(world.time * 0.7 + player.number) * 60;
    player.steer(g.targetX, aimY, dt, PLAYER.aiSpeed);
    return;
  }

  if (carrier && carrier.team === player.team) {
    // Off the ball, my team has it: spread into space up the pitch.
    const spread = (player.number % 2 === 0 ? 1 : -1) * 110;
    const tx = player.home.x + g.dir * 150 + (ball.x - player.home.x) * 0.25;
    const ty = Math.min(PITCH.y + PITCH.height - 50, Math.max(PITCH.y + 50, player.home.y + spread * 0.4));
    player.steer(tx, ty, dt, PLAYER.aiSpeed * 0.85);
    return;
  }

  if (carrier) {
    // Chasing: the closest outfielder hunts the carrier, the rest
    // drop goal-side between the ball and our own goal.
    const chasers = mates.filter((m) => !m.isKeeper).sort((a, b) => a.distTo(carrier.x, carrier.y) - b.distTo(carrier.x, carrier.y));
    if (chasers[0] === player) {
      const lead = 0.18;
      player.steer(carrier.x + carrier.vx * lead, carrier.y + carrier.vy * lead, dt, PLAYER.aiSpeed * 1.05);
    } else {
      const t = 0.35 + 0.2 * mates.indexOf(player);
      const tx = carrier.x + (g.ownX - carrier.x) * t;
      const ty = PITCH.y + (player.home.y - PITCH.y) * 0.7 + (ball.y - (PITCH.y + PITCH.height / 2)) * 0.3;
      player.steer(tx, ty, dt, PLAYER.aiSpeed * 0.9);
    }
    return;
  }

  // Loose ball: the nearest outfielder goes and gets it.
  const chasers = mates.filter((m) => !m.isKeeper).sort((a, b) => a.distTo(ball.x, ball.y) - b.distTo(ball.x, ball.y));
  if (chasers[0] === player) {
    player.steer(ball.x, ball.y, dt, PLAYER.aiSpeed * 1.08);
  } else {
    player.steer(player.home.x, player.home.y, dt, PLAYER.aiSpeed * 0.7);
  }
}

/** Goalkeeper positioning: hold the line, track the ball, rush a shot. */
function keeperStep(keeper, dt, world, g) {
  const { ball } = world;
  const lineX = g.ownX + g.dir * 34;
  const midY = PITCH.y + PITCH.height / 2;
  const ballComing = ball.vx * g.dir < -240 && Math.abs(ball.x - g.ownX) < 420;
  if (ballComing) {
    // A shot is on its way: cut across to meet it, fast.
    const t = Math.min(1, Math.max(0, (ball.x - g.ownX) / (g.dir * 420)));
    const interceptY = ball.y + ball.vy * 0.12 * t;
    keeper.steer(lineX + g.dir * 26, interceptY, dt, PLAYER.keeperSpeed * 1.35);
    return;
  }
  const drift = Math.min(1, Math.abs(ball.x - g.ownX) / PITCH.width);
  const targetY = midY + (ball.y - midY) * (0.35 + 0.45 * drift);
  keeper.steer(lineX, targetY, dt, PLAYER.keeperSpeed);
}
