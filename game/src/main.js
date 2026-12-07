// Sunset Strikers — boot, main loop and scene dispatch.
//
// The page is a plain canvas plus this module. It builds the input,
// the sound bank and the match, picks a staged scene when the URL
// asks for one (?shot=start|play|goal|end&seed=N), and otherwise
// runs a normal playable match. Staged scenes are frozen frames:
// the world does not tick, so the same seed always renders the
// same picture.

import { CANVAS, PITCH } from './config.js';
import { Input } from './input.js';
import { SoundBank } from './sound.js';
import { Match } from './world.js';
import { drawFrame } from './render.js';
import { applyShot } from './shots.js';
import { rngFromQuery } from './random.js';

const canvas = document.getElementById('game');
canvas.width = CANVAS.width;
canvas.height = CANVAS.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = rngFromQuery(params.get('seed'), 1);

const input = new Input(canvas);
input.attach();
const sound = new SoundBank();
const match = new Match(sound);

if (shotName) {
  applyShot(match, shotName, seed.state);
} else {
  match.phase = 'title';
}

// First gesture unlocks audio; the game never depends on it.
window.addEventListener('pointerdown', () => sound.ensure(), { once: true });
window.addEventListener('keydown', () => sound.ensure(), { once: true });

// Exposed for automated checks and debugging: the live match, the
// input state, and two small helpers the playtest uses to steer the
// clock and the ball without touching the rules.
window.__sunset = {
  match,
  input,
  sound,
  setClock(seconds) {
    match.clock = seconds;
    match.goldenGoal = false;
  },
  placeBallNearGoal(team) {
    const midY = PITCH.y + PITCH.height / 2;
    const x = team === 'ember' ? PITCH.x + PITCH.width - 320 : PITCH.x + 320;
    match.ball.place(x, midY);
    match.ball.resting = true;
    match.carrier = null;
  },
};

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (input.tappedCode(['KeyM'])) {
    const on = sound.toggle();
    match.toast(on ? 'Sound on' : 'Sound off');
  }
  if (!shotName) {
    match.update(dt, input);
    input.endFrame();
  }
  drawFrame(ctx, match);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
