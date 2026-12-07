// All canvas drawing for Sunset Strikers.
//
// One function per layer so a frame reads top to bottom: the arena,
// the players and ball, then the HUD, the banners and the overlays.
// Nothing here changes match state; it only reads it.

import { BALL, CANVAS, MATCH, PITCH, PLAYER, TEAMS } from './config.js';
import { goalOf } from './players.js';

const MID_Y = PITCH.y + PITCH.height / 2;
const MID_X = PITCH.x + PITCH.width / 2;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, weight = 700, align = 'center') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** The whole frame. */
export function drawFrame(ctx, match) {
  ctx.clearRect(0, 0, CANVAS.width, CANVAS.height);
  drawBackdrop(ctx);
  drawPitch(ctx);
  drawGoals(ctx);
  drawPlayers(ctx, match);
  drawBall(ctx, match);
  drawConfetti(ctx, match);
  drawHud(ctx, match);
  if (match.banner && match.time < match.banner.until) drawBanner(ctx, match.banner);
  drawToasts(ctx, match);
  if (match.phase === 'title') drawTitle(ctx, match);
  if (match.phase === 'kickoff') drawKickoffNote(ctx, match);
  if (match.phase === 'fulltime') drawFullTime(ctx, match);
}

function drawBackdrop(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, CANVAS.height);
  g.addColorStop(0, '#1c2b1f');
  g.addColorStop(1, '#101a12');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  // A low sun glow, the "sunset" in the name.
  const sun = ctx.createRadialGradient(1080, 90, 10, 1080, 90, 260);
  sun.addColorStop(0, 'rgba(255, 170, 80, 0.28)');
  sun.addColorStop(1, 'rgba(255, 170, 80, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3f9e4d' : '#378a44';
    ctx.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes, PITCH.height);
  }
  // The boards.
  ctx.fillStyle = '#274b2e';
  ctx.fillRect(PITCH.x - PITCH.wall, PITCH.y - PITCH.wall, PITCH.width + PITCH.wall * 2, PITCH.wall);
  ctx.fillRect(PITCH.x - PITCH.wall, PITCH.y + PITCH.height, PITCH.width + PITCH.wall * 2, PITCH.wall);
  ctx.fillRect(PITCH.x - PITCH.wall, PITCH.y, PITCH.wall, PITCH.height);
  ctx.fillRect(PITCH.x + PITCH.width, PITCH.y, PITCH.wall, PITCH.height);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(PITCH.x + 1, PITCH.y + 1, PITCH.width - 2, PITCH.height - 2);
  // Halfway line, centre circle and spot.
  ctx.beginPath();
  ctx.moveTo(MID_X, PITCH.y);
  ctx.lineTo(MID_X, PITCH.y + PITCH.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(MID_X, MID_Y, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(MID_X, MID_Y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty arcs in front of each goal.
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    ctx.beginPath();
    ctx.arc(gx, MID_Y, 110, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  for (const side of ['left', 'right']) {
    const gx = side === 'left' ? PITCH.x : PITCH.x + PITCH.width;
    const depth = side === 'left' ? -PITCH.goalDepth : PITCH.goalDepth;
    // Net pocket.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(Math.min(gx, gx + depth), MID_Y - PITCH.goalHalfHeight, PITCH.goalDepth, PITCH.goalHalfHeight * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.min(gx, gx + depth), MID_Y - PITCH.goalHalfHeight, PITCH.goalDepth, PITCH.goalHalfHeight * 2);
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, MID_Y - PITCH.goalHalfHeight);
    ctx.lineTo(gx, MID_Y + PITCH.goalHalfHeight);
    ctx.stroke();
    ctx.fillStyle = '#ffdf3d';
    ctx.beginPath();
    ctx.arc(gx, MID_Y - PITCH.goalHalfHeight, 6, 0, Math.PI * 2);
    ctx.arc(gx, MID_Y + PITCH.goalHalfHeight, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayers(ctx, match) {
  for (const p of match.players) {
    const team = TEAMS[p.team];
    // Soft shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER.radius * 0.85, PLAYER.radius * 0.95, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled player gets a bright ring and a marker.
    if (p === match.controlled && match.phase === 'play') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 14);
      ctx.lineTo(p.x - 6, p.y - PLAYER.radius - 24);
      ctx.lineTo(p.x + 6, p.y - PLAYER.radius - 24);
      ctx.closePath();
      ctx.fill();
    }
    // Body.
    ctx.fillStyle = team.main;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick, so a dribble reads as a direction.
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.facing.x * (PLAYER.radius + 3), p.y + p.facing.y * (PLAYER.radius + 3));
    ctx.stroke();
    // Shirt number.
    text(ctx, String(p.number), p.x, p.y + 0.5, 12, '#ffffff', 800);
    // Keeper gloves: a pale band.
    if (p.isKeeper) {
      ctx.strokeStyle = '#ffe27a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius - 3, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  }
}

function drawBall(ctx, match) {
  const b = match.ball;
  // Motion streak on a fast ball.
  if (b.speed > BALL.trailMinSpeed && b.trail.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b.trail[0].x, b.trail[0].y);
    for (const p of b.trail) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + b.r * 0.9, b.r, b.r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(b.x - 2, b.y - 1, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawConfetti(ctx, match) {
  for (const c of match.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = Math.min(1, c.life);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, match) {
  // Scoreboard pill, top centre.
  const cx = CANVAS.width / 2;
  ctx.fillStyle = 'rgba(10, 18, 12, 0.72)';
  roundRect(ctx, cx - 190, 14, 380, 52, 12);
  ctx.fill();
  text(ctx, 'EMBER', cx - 128, 32, 15, TEAMS.ember.light, 800);
  text(ctx, `${match.score.ember}`, cx - 62, 40, 30, '#ffffff', 800);
  text(ctx, '—', cx, 40, 22, 'rgba(255,255,255,0.6)', 700);
  text(ctx, `${match.score.azure}`, cx + 62, 40, 30, '#ffffff', 800);
  text(ctx, 'AZURE', cx + 128, 32, 15, TEAMS.azure.light, 800);
  const clockLabel = match.goldenGoal ? `${MATCH.goldenGoalLabel} ${match.clockText}` : match.clockText;
  text(ctx, clockLabel, cx, 58, 13, match.goldenGoal ? '#ffd94d' : 'rgba(255,255,255,0.85)', 700);
  // Stamina bar, bottom left.
  const me = match.controlled;
  const stamina = me ? me.stamina : 100;
  ctx.fillStyle = 'rgba(10, 18, 12, 0.72)';
  roundRect(ctx, 24, CANVAS.height - 46, 240, 30, 9);
  ctx.fill();
  text(ctx, 'SPRINT', 44, CANVAS.height - 30, 11, 'rgba(255,255,255,0.8)', 700, 'left');
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, 96, CANVAS.height - 39, 150, 14, 7);
  ctx.fill();
  ctx.fillStyle = stamina < 25 ? '#ff5a3c' : '#7ee787';
  if (stamina > 1) {
    roundRect(ctx, 96, CANVAS.height - 39, Math.max(8, 150 * (stamina / 100)), 14, 7);
    ctx.fill();
  }
  // Controls hint, bottom right.
  text(ctx, 'WASD move · Space pass · X shoot · Shift sprint', CANVAS.width - 24, CANVAS.height - 30, 13, 'rgba(255,255,255,0.75)', 600, 'right');
}

function drawBanner(ctx, banner) {
  const cx = CANVAS.width / 2;
  const cy = 300;
  ctx.fillStyle = 'rgba(10, 18, 12, 0.66)';
  roundRect(ctx, cx - 330, cy - 62, 660, 124, 16);
  ctx.fill();
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 2;
  roundRect(ctx, cx - 330, cy - 62, 660, 124, 16);
  ctx.stroke();
  text(ctx, banner.title, cx, cy - 18, 40, '#ffd94d', 900);
  text(ctx, banner.sub, cx, cy + 30, 22, '#ffffff', 700);
}

function drawToasts(ctx, match) {
  let y = 92;
  ctx.font = '700 15px system-ui, -apple-system, "Segoe UI", sans-serif';
  for (const t of match.toasts) {
    const remain = Math.min(1, t.until - match.time);
    ctx.globalAlpha = Math.min(1, remain * 2);
    const w = ctx.measureText(t.text).width + 36;
    ctx.fillStyle = 'rgba(10, 18, 12, 0.72)';
    roundRect(ctx, CANVAS.width / 2 - w / 2, y, w, 34, 10);
    ctx.fill();
    text(ctx, t.text, CANVAS.width / 2, y + 18, 15, '#ffffff', 700);
    ctx.globalAlpha = 1;
    y += 42;
  }
}

function drawTitle(ctx, match) {
  ctx.fillStyle = 'rgba(8, 14, 10, 0.62)';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  text(ctx, 'SUNSET STRIKERS', CANVAS.width / 2, 250, 64, '#ffb347', 900);
  text(ctx, 'Ember FC  vs  Azure FC  ·  5-a-side  ·  2:00 a match', CANVAS.width / 2, 312, 22, '#ffffff', 600);
  text(ctx, 'WASD or arrows to move · Space or click to pass · X to shoot · Shift to sprint', CANVAS.width / 2, 352, 17, 'rgba(255,255,255,0.85)', 600);
  const pulse = 0.65 + 0.35 * Math.sin(match.time * 3.2);
  ctx.globalAlpha = pulse;
  text(ctx, 'Press Enter or click to kick off', CANVAS.width / 2, 420, 22, '#ffd94d', 800);
  ctx.globalAlpha = 1;
  if (match.best) {
    const b = match.best;
    text(ctx, `Best result so far: Ember ${b.for} — ${b.against} Azure (${b.result})`, CANVAS.width / 2, 470, 15, 'rgba(255,255,255,0.7)', 600);
  }
}

function drawKickoffNote(ctx, match) {
  text(ctx, 'Kick-off…', CANVAS.width / 2, 210, 26, '#ffffff', 800);
}

function drawFullTime(ctx, match) {
  ctx.fillStyle = 'rgba(8, 14, 10, 0.68)';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  const cx = CANVAS.width / 2;
  text(ctx, 'FULL TIME', cx, 210, 46, '#ffffff', 900);
  text(ctx, `Ember FC  ${match.score.ember}  —  ${match.score.azure}  Azure FC`, cx, 285, 40, '#ffd94d', 900);
  text(ctx, match.resultText, cx, 340, 26, '#ffffff', 700);
  if (match.goldenGoal) text(ctx, 'Decided by a golden goal', cx, 378, 17, 'rgba(255,255,255,0.85)', 600);
  text(ctx, `Shots ${match.stats.shots} · Saves ${match.stats.saves} · Passes ${match.stats.passes}`, cx, 416, 16, 'rgba(255,255,255,0.8)', 600);
  const pulse = 0.65 + 0.35 * Math.sin(match.time * 3.2);
  ctx.globalAlpha = pulse;
  text(ctx, 'Press Enter to play again', cx, 480, 20, '#ffd94d', 800);
  ctx.globalAlpha = 1;
}
