// The match: rules, phases, possession and the scoreboard.
//
// A match moves through title -> kickoff -> play -> goal -> kickoff
// ... and ends at fulltime, with golden goal if the score is level
// at 2:00. This file owns the clock, the score, who has the ball,
// who the human controls, tackles, saves and the confetti. The
// players file owns how bodies move; the renderer owns how it looks.

import { BALL, CONFETTI_COLORS, KEYS, MATCH, PITCH, PLAYER, STORAGE_KEY, TEAMS } from './config.js';
import { Ball } from './ball.js';
import { aiStep, buildSquads, goalOf, pickPassTarget } from './players.js';

const CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };

export class Match {
  constructor(sound) {
    this.sound = sound;
    this.time = 0; // seconds since this match object was built
    this.ball = new Ball();
    this.players = buildSquads();
    this.score = { ember: 0, azure: 0 };
    this.clock = MATCH.durationSeconds;
    this.overtime = 0;
    this.goldenGoal = false;
    this.phase = 'title';
    this.phaseT = 0;
    this.carrier = null;
    this.controlled = null;
    this.kickoffTeam = 'ember';
    this.confetti = [];
    this.banner = null; // { title, sub, until }
    this.toasts = []; // { text, until }
    this.shotInFlight = null; // { team, at }
    this.lastStealAt = -10;
    this.stats = { shots: 0, saves: 0, passes: 0 };
    this.best = this._loadBest();
    this._resetPositions('ember');
  }

  // ------------------------------------------------------------ setup

  _loadBest() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  _saveBest() {
    const result = this.score.ember > this.score.azure ? 'win' : this.score.ember === this.score.azure ? 'draw' : 'loss';
    const better =
      !this.best ||
      (result === 'win' && this.best.result !== 'win') ||
      (result === 'win' && this.best.result === 'win' && this.score.ember - this.score.azure > this.best.for - this.best.against);
    if (!better) return;
    this.best = { for: this.score.ember, against: this.score.azure, result };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.best));
    } catch {
      // Private mode or blocked storage: the game plays on regardless.
    }
  }

  _resetPositions(kickoffTeam) {
    this.kickoffTeam = kickoffTeam;
    for (const p of this.players) p.setHome();
    const kicker = this.players.find((p) => p.team === kickoffTeam && p.slot === 'forward');
    kicker.x = CENTRE.x;
    kicker.y = CENTRE.y;
    // Midfielders stand on the centre spot by formation; step them
    // back towards their own goal so nobody crowds the kick-off.
    for (const p of this.players) {
      if (p.slot !== 'midfielder') continue;
      p.x -= goalOf(p.team).dir * 120;
    }
    this.ball.place(CENTRE.x, CENTRE.y);
    this.carrier = kicker;
    this.controlled = this.players.find((p) => p.team === 'ember' && p.slot === 'forward');
    this.shotInFlight = null;
  }

  startMatch() {
    this.score = { ember: 0, azure: 0 };
    this.clock = MATCH.durationSeconds;
    this.overtime = 0;
    this.goldenGoal = false;
    this.stats = { shots: 0, saves: 0, passes: 0 };
    this.confetti = [];
    this.toasts = [];
    this.banner = null;
    this._resetPositions('ember');
    this.phase = 'kickoff';
    this.phaseT = 0;
    this.sound.whistle(1);
  }

  restart() {
    this.startMatch();
  }

  // ------------------------------------------------------------ frame

  update(dt, input) {
    this.time += dt;
    this.phaseT += dt;
    this._updateConfetti(dt);
    this.toasts = this.toasts.filter((t) => t.until > this.time);

    if (this.phase === 'title') {
      this.ball.place(CENTRE.x, CENTRE.y);
      if (input.anyTap) this.startMatch();
      return;
    }

    if (this.phase === 'kickoff') {
      this._holdBallToCarrier();
      if (this.phaseT >= MATCH.kickoffPauseSeconds) {
        this.phase = 'play';
        this.phaseT = 0;
      }
      return;
    }

    if (this.phase === 'goal') {
      this.ball.update(dt);
      if (this.phaseT >= MATCH.goalPauseSeconds) this._afterGoal();
      return;
    }

    if (this.phase === 'fulltime') {
      if (input.tappedCode(KEYS.start) || input.clicked) this.restart();
      return;
    }

    // phase === 'play'
    this._tickClock(dt);
    if (this.phase !== 'play') return; // the clock may have ended the match
    this._humanControl(dt, input);
    for (const p of this.players) {
      if (p === this.controlled) continue;
      aiStep(p, dt, this);
    }
    this._holdBallToCarrier();
    this.ball.update(dt);
    if (this.ball.consumeBoardHit()) this.sound.board();
    this._checkSave();
    this._checkGoal();
    this._checkTrap();
    this._checkTackles();
    this._switchControl();
  }

  _tickClock(dt) {
    if (this.goldenGoal) {
      this.overtime += dt;
      return;
    }
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = 0;
    if (this.score.ember === this.score.azure) {
      this.goldenGoal = true;
      this.overtime = 0;
      this.toast('Level at full time — golden goal, next goal wins!');
      this.sound.whistle(1);
    } else {
      this._fullTime();
    }
  }

  _fullTime() {
    this.phase = 'fulltime';
    this.phaseT = 0;
    this.sound.whistle(2);
    this._saveBest();
  }

  _afterGoal() {
    if (this.goldenGoal) {
      this._fullTime();
      return;
    }
    if (this.clock <= 0) {
      this._fullTime();
      return;
    }
    this._resetPositions(this.concededTeam);
    this.phase = 'kickoff';
    this.phaseT = 0;
  }

  // ------------------------------------------------------------ control

  _humanControl(dt, input) {
    const me = this.controlled;
    if (!me) return;
    me.tickTimers(dt);
    const vec = input.moveVector(KEYS);
    const sprinting = input.down(KEYS.sprint) && (vec.x !== 0 || vec.y !== 0) && !me.sprintLocked;
    if (sprinting) {
      me.stamina = Math.max(0, me.stamina - PLAYER.sprintDrain * dt);
      if (me.stamina <= PLAYER.exhaustedAt) me.sprintLocked = true;
    } else {
      me.stamina = Math.min(PLAYER.staminaMax, me.stamina + PLAYER.staminaRegen * dt);
      if (me.stamina >= PLAYER.sprintReadyAt) me.sprintLocked = false;
    }
    const top = sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    me.steer(me.x + vec.x * 60, me.y + vec.y * 60, dt, top);

    if (this.carrier === me) {
      if (input.tappedCode(KEYS.shoot)) {
        this.tryShoot(me);
      } else if (input.tappedCode(KEYS.pass)) {
        const mates = this.players.filter((p) => p.team === 'ember');
        const foes = this.players.filter((p) => p.team === 'azure');
        const target = pickPassTarget(me, mates, foes);
        if (target) this.tryPass(me, target);
      } else {
        // A click passes towards the clicked spot: the teammate whose
        // direction from the carrier best matches the click wins.
        const click = input.clickPoint();
        if (click) {
          const mates = this.players.filter((p) => p.team === 'ember' && p !== me && !p.isKeeper);
          let bestMate = null;
          let bestDot = -2;
          const dx = click.x - me.x;
          const dy = click.y - me.y;
          const len = Math.hypot(dx, dy) || 1;
          for (const mate of mates) {
            const mx = mate.x - me.x;
            const my = mate.y - me.y;
            const mLen = Math.hypot(mx, my) || 1;
            const dot = (dx * mx + dy * my) / (len * mLen);
            if (dot > bestDot) {
              bestDot = dot;
              bestMate = mate;
            }
          }
          if (bestMate && bestDot > -0.2) this.tryPass(me, bestMate);
        }
      }
    }
  }

  /** The human always drives the Ember outfielder nearest the ball. */
  _switchControl() {
    const candidates = this.players.filter((p) => p.team === 'ember' && !p.isKeeper);
    if (this.carrier && this.carrier.team === 'ember' && !this.carrier.isKeeper) {
      this.controlled = this.carrier;
      return;
    }
    const nearest = candidates.reduce((a, b) => (a.distTo(this.ball.x, this.ball.y) <= b.distTo(this.ball.x, this.ball.y) ? a : b));
    if (!this.controlled || nearest.distTo(this.ball.x, this.ball.y) + 50 < this.controlled.distTo(this.ball.x, this.ball.y)) {
      this.controlled = nearest;
    }
  }

  _holdBallToCarrier() {
    if (!this.carrier) return;
    this.ball.glueTo(this.carrier.x, this.carrier.y, this.carrier.facing.x, this.carrier.facing.y);
  }

  // ------------------------------------------------------------ passing & shooting

  tryPass(from, target) {
    const leadX = target.x + target.vx * PLAYER.passLead;
    const leadY = target.y + target.vy * PLAYER.passLead;
    const dx = leadX - this.ball.x;
    const dy = leadY - this.ball.y;
    const dist = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const speed = Math.min(BALL.passSpeed, 380 + dist * 0.55);
    this.ball.kick(angle, speed, from.team);
    this.carrier = null;
    this.passTarget = target;
    this.stats.passes++;
    from.passTimer = 0.45;
    this.sound.kick(0.45);
  }

  tryShoot(shooter) {
    const g = goalOf(shooter.team);
    const keeper = this.players.find((p) => p.team !== shooter.team && p.isKeeper);
    const midY = PITCH.y + PITCH.height / 2;
    // Aim at the corner furthest from the keeper, with a little error.
    const keeperHigh = keeper.y < midY;
    const aimY = midY + (keeperHigh ? 1 : -1) * (PITCH.goalHalfHeight - 26) + (Math.random() * 2 - 1) * 16;
    const angle = Math.atan2(aimY - this.ball.y, g.targetX - this.ball.x);
    this.ball.kick(angle, BALL.shootSpeed * (0.94 + Math.random() * 0.1), shooter.team);
    this.carrier = null;
    this.shotInFlight = { team: shooter.team, at: this.time };
    this.stats.shots++;
    shooter.passTimer = 0.6;
    this.sound.kick(1);
  }

  // ------------------------------------------------------------ loose balls, tackles, saves, goals

  _checkTrap() {
    if (this.carrier || this.ball.resting === false && this.ball.speed > 700) return;
    const near = this.players
      .filter((p) => p.distTo(this.ball.x, this.ball.y) < BALL.trapRadius)
      .sort((a, b) => a.distTo(this.ball.x, this.ball.y) - b.distTo(this.ball.x, this.ball.y));
    if (near.length === 0) return;
    const trapper = this.passTarget && near.includes(this.passTarget) ? this.passTarget : near[0];
    this.carrier = trapper;
    this.passTarget = null;
    this.ball.resting = true;
  }

  _checkTackles() {
    if (!this.carrier || this.time - this.lastStealAt < 0.9) return;
    const foes = this.players.filter((p) => p.team !== this.carrier.team && !p.isKeeper);
    for (const foe of foes) {
      if (foe.tackleTimer > 0) continue;
      if (foe.distTo(this.carrier.x, this.carrier.y) < PLAYER.tackleRange) {
        foe.tackleTimer = PLAYER.tackleCooldown;
        this.lastStealAt = this.time;
        // The tackler wins the ball and knocks it a step ahead.
        const angle = Math.atan2(foe.vy, foe.vx) || Math.atan2(this.carrier.facing.y, this.carrier.facing.x);
        this.ball.kick(angle, 170, foe.team);
        this.carrier = null;
        this.passTarget = foe;
        this.sound.kick(0.3);
        return;
      }
    }
  }

  _checkSave() {
    if (!this.shotInFlight || this.ball.resting) return;
    const defending = this.shotInFlight.team === 'ember' ? 'azure' : 'ember';
    const keeper = this.players.find((p) => p.team === defending && p.isKeeper);
    const g = goalOf(defending);
    // The ball threatens the defending team's OWN goal: it travels
    // against their attacking direction, towards their own line.
    const headingToGoal = this.ball.vx * g.dir < -200;
    const nearLine = Math.abs(this.ball.x - g.ownX) < 130;
    if (headingToGoal && nearLine && keeper.distTo(this.ball.x, this.ball.y) < 34) {
      const out = Math.atan2(this.ball.y - (PITCH.y + PITCH.height / 2), this.ball.x - g.ownX) + (Math.random() - 0.5);
      this.ball.kick(out, 380 + Math.random() * 120, defending);
      this.shotInFlight = null;
      this.stats.saves++;
      this.sound.save();
      this.toast(keeper.team === 'ember' ? 'Saved by Ember!' : 'Saved by Azure!');
    }
  }

  _checkGoal() {
    const side = this.ball.goalSide();
    if (!side) return;
    const scoringTeam = side === 'right' ? 'ember' : 'azure';
    this._onGoal(scoringTeam);
  }

  _onGoal(teamKey) {
    this.score[teamKey]++;
    this.concededTeam = teamKey === 'ember' ? 'azure' : 'ember';
    this.carrier = null;
    this.shotInFlight = null;
    this.phase = 'goal';
    this.phaseT = 0;
    const name = TEAMS[teamKey].name;
    this.banner = { title: `GOAL! ${name} scores`, sub: this.goldenGoal ? 'Golden goal — that wins it!' : `${this.score.ember} — ${this.score.azure}`, until: this.time + MATCH.goalPauseSeconds };
    this._spawnConfetti(teamKey);
    this.sound.goal();
    if (this.goldenGoal) this.toast('Golden goal!');
  }

  _spawnConfetti(teamKey) {
    const g = goalOf(teamKey);
    const originX = g.targetX;
    const originY = PITCH.y + PITCH.height / 2;
    for (let i = 0; i < 170; i++) {
      this.confetti.push({
        x: originX + (Math.random() - 0.5) * 90,
        y: originY + (Math.random() - 0.5) * 140,
        vx: (Math.random() - 0.5) * 340 + (teamKey === 'ember' ? -120 : 120),
        vy: -80 - Math.random() * 320,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 9,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        size: 4 + Math.random() * 6,
        life: 1.6 + Math.random() * 1.4,
      });
    }
  }

  _updateConfetti(dt) {
    for (const c of this.confetti) {
      c.vy += 520 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      c.life -= dt;
    }
    this.confetti = this.confetti.filter((c) => c.life > 0 && c.y < PITCH.y + PITCH.height + 40);
  }

  toast(text, seconds = 2.6) {
    this.toasts.push({ text, until: this.time + seconds });
  }

  // ------------------------------------------------------------ display helpers

  get clockText() {
    if (this.goldenGoal) {
      const s = Math.floor(this.overtime);
      return `+${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
    const s = Math.max(0, Math.ceil(this.clock));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  get resultText() {
    if (this.score.ember > this.score.azure) return 'Ember FC win!';
    if (this.score.ember < this.score.azure) return 'Azure FC win!';
    return 'A draw';
  }

  /** Small snapshot for tests and debugging. */
  snapshot() {
    return {
      phase: this.phase,
      score: { ...this.score },
      clock: this.clockText,
      goldenGoal: this.goldenGoal,
      carrier: this.carrier ? `${this.carrier.team}#${this.carrier.number}` : null,
      controlled: this.controlled ? this.controlled.number : null,
      ball: { x: Math.round(this.ball.x), y: Math.round(this.ball.y), speed: Math.round(this.ball.speed) },
      stats: { ...this.stats },
      confetti: this.confetti.length,
    };
  }
}
