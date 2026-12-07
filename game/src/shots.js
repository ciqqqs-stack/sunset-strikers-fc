// Staged scenes for the screenshots.
//
// ?shot=start|play|goal|end (with ?seed=N) puts the match into a
// fixed, repeatable pose instead of a live game, so the four
// screenshots always show the same moments. Positions come from a
// seeded RNG, so the same seed renders the same frame.

import { MATCH, PITCH } from './config.js';
import { SeededRandom } from './random.js';
import { goalOf } from './players.js';

const MID_X = PITCH.x + PITCH.width / 2;
const MID_Y = PITCH.y + PITCH.height / 2;

/** Scatter the outfielders around the pitch with a seeded RNG. */
function scatter(match, rng, focusX, focusY, spreadX, spreadY) {
  for (const p of match.players) {
    if (p.isKeeper) {
      const g = goalOf(p.team);
      p.x = g.ownX + g.dir * 34;
      p.y = MID_Y + rng.nudge(70);
      continue;
    }
    p.x = focusX + rng.nudge(spreadX);
    p.y = focusY + rng.nudge(spreadY);
    p.x = Math.min(PITCH.x + PITCH.width - 30, Math.max(PITCH.x + 30, p.x));
    p.y = Math.min(PITCH.y + PITCH.height - 30, Math.max(PITCH.y + 30, p.y));
    p.facing = { x: goalOf(p.team).dir, y: 0 };
  }
}

/** The opening screen: title over a kick-off formation, 0—0, 2:00. */
function stageStart(match) {
  match.phase = 'title';
  match.phaseT = 0;
  match.score = { ember: 0, azure: 0 };
  match.clock = MATCH.durationSeconds;
  match.goldenGoal = false;
  match._resetPositions('ember');
}

/** Mid-match: Ember lead 1—0, ball at a forward's feet, play live. */
function stagePlay(match, rng) {
  match.phase = 'play';
  match.phaseT = 0;
  match.score = { ember: 1, azure: 0 };
  match.clock = 87;
  match.goldenGoal = false;
  scatter(match, rng, MID_X - 60, MID_Y + 40, 420, 210);
  const carrier = match.players.find((p) => p.team === 'ember' && p.slot === 'forward');
  carrier.x = MID_X - 40;
  carrier.y = MID_Y + 30;
  match.carrier = carrier;
  match.controlled = carrier;
  match.ball.glueTo(carrier.x, carrier.y, 1, 0);
}

/** A goal just happened: confetti falling, banner up, Ember 2—0. */
function stageGoal(match, rng) {
  match.phase = 'goal';
  match.phaseT = 0.9;
  match.score = { ember: 2, azure: 0 };
  match.clock = 64;
  match.goldenGoal = false;
  scatter(match, rng, MID_X + 180, MID_Y - 60, 380, 200);
  match.ball.place(PITCH.x + PITCH.width - 12, MID_Y + 18);
  match.ball.vx = -60;
  match.ball.vy = 40;
  match.ball.resting = false;
  match.carrier = null;
  match.banner = { title: 'GOAL! Ember FC scores', sub: '2 — 0', until: match.time + 99 };
  match._spawnConfetti('ember');
  // Let the burst develop a little so the frame is mid-celebration.
  for (let i = 0; i < 28; i++) match._updateConfetti(1 / 60);
}

/** Full time: Ember win 3—2, result panel over the pitch. */
function stageEnd(match, rng) {
  match.phase = 'fulltime';
  match.phaseT = 0;
  match.score = { ember: 3, azure: 2 };
  match.clock = 0;
  match.goldenGoal = false;
  match.stats = { shots: 14, saves: 3, passes: 31 };
  scatter(match, rng, MID_X, MID_Y, 460, 220);
  match.ball.place(MID_X + 120, MID_Y - 80);
  match.carrier = null;
}

/**
 * Put the match into a staged scene. Unknown names fall back to the
 * title screen so a bad query never shows a broken game.
 */
const sceneRng = new SeededRandom(1);

export function applyShot(match, name, seed) {
  const rng = sceneRng.reseed(seed);
  match.confetti = [];
  match.toasts = [];
  match.banner = null;
  match.shotInFlight = null;
  switch (name) {
    case 'play':
      stagePlay(match, rng);
      break;
    case 'goal':
      stageGoal(match, rng);
      break;
    case 'end':
      stageEnd(match, rng);
      break;
    case 'start':
    default:
      stageStart(match);
      break;
  }
}
