// Sunset Strikers — shared tuning numbers and look.
// One place holds every magic number so the match, the AI and the
// renderer all agree about the pitch, the teams and the rules.

export const CANVAS = { width: 1280, height: 720 };

// The pitch lives inside a walled arena; the boards run all the way
// round except for the two goal mouths.
export const PITCH = {
  x: 80,
  y: 80,
  width: 1120,
  height: 560,
  wall: 14, // board thickness, drawn outside the playing area
  goalHalfHeight: 85, // half the width of a goal mouth
  goalDepth: 30, // how far the net pocket reaches past the line
};

// How long a match lasts, and how the extra period works.
export const MATCH = {
  durationSeconds: 120,
  goalPauseSeconds: 3.0, // freeze on a goal while the confetti falls
  kickoffPauseSeconds: 1.2, // short breath before play resumes
  goldenGoalLabel: 'GOLDEN GOAL',
};

// Team identities. Ember attacks the right-hand goal first; Azure the left.
export const TEAMS = {
  ember: {
    name: 'Ember FC',
    short: 'EMB',
    main: '#e8532f',
    dark: '#a83216',
    light: '#ffb347',
    trim: '#fff3e0',
    attacksRight: true,
  },
  azure: {
    name: 'Azure FC',
    short: 'AZU',
    main: '#2f7fe0',
    dark: '#1c4f96',
    light: '#7ec3ff',
    trim: '#eaf4ff',
    attacksRight: false,
  },
};

export const BALL = {
  radius: 8,
  friction: 1.15, // exponential damping per second while rolling free
  stopSpeed: 6, // below this the ball is treated as still
  maxSpeed: 940,
  passSpeed: 560,
  shootSpeed: 820,
  dribbleGap: 20, // ball sits this far ahead of its carrier's feet
  trapRadius: 20, // a loose ball this close is trapped
  trailLength: 10, // past positions kept for the motion streak
  trailMinSpeed: 480, // only a fast ball draws a streak
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 238,
  sprintSpeed: 335,
  accel: 1500, // how fast a player reaches top speed
  aiSpeed: 222, // outfield AI runs a touch slower than a human
  keeperSpeed: 285,
  tackleRange: 24,
  tackleCooldown: 1.1,
  passLead: 0.45, // seconds of the receiver's motion a pass leads by
  shootRange: 430, // inside this an AI carrier will try a shot
  keeperHoldSeconds: 1.0, // a keeper with the ball distributes after this long
  staminaMax: 100,
  sprintDrain: 36, // stamina per second while sprinting
  staminaRegen: 22, // stamina per second while not sprinting
  exhaustedAt: 12, // below this, sprinting is locked out until 30
  sprintReadyAt: 30,
};

// Starting spots as fractions of the pitch, from each side's own goal.
// [x, y] with x measured from the team's own goal line outwards.
export const FORMATION = {
  keeper: [0.045, 0.5],
  defenderNear: [0.26, 0.24],
  defenderFar: [0.26, 0.76],
  midfielder: [0.48, 0.5],
  forward: [0.68, 0.5],
};

export const KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  pass: ['Space'],
  shoot: ['KeyX'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  start: ['Enter', 'Space'],
};

export const STORAGE_KEY = 'sunset-strikers-best-v1';

export const CONFETTI_COLORS = ['#ff5a3c', '#ffb347', '#2f7fe0', '#7ec3ff', '#ffd94d', '#ffffff', '#ff7ad9'];
