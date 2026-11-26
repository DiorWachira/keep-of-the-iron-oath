// The three oaths a player can swear. Each class is data: stats, dodge, deflect
// window, guard efficiency, a full four-phase moveset and one special move.
// Every move follows the four-phase contract in moves.js (a = end of
// anticipation, b = end of strike, both as fractions of dur).
// Pure module (no Three.js).

const UTIL = {
  kindle: { kind: 'util', label: 'Kindle', dur: 0.82, a: 0.4, b: 0.5, fireAt: 0.48 },
  heal: { kind: 'util', label: 'Drink', dur: 1.15, a: 0.45, b: 0.52, fireAt: 0.52 },
};

export const SPECIAL_COST = 50;

export const CLASSES = {
  knight: {
    id: 'knight',
    name: 'Knight of the Oath',
    epithet: 'Sword and shield',
    weapon: 'Longsword and kite shield',
    blurb: 'Balanced and patient. A crisp shield deflect that opens ripostes, and a three-hit chain that ends in a leaping crush.',
    rating: { life: 3, stamina: 3, might: 3, speed: 3 },
    stats: { hp: 100, stamina: 100, run: 5.0, sprint: 7.4, guardWalk: 2.0, parryWindow: 0.18, blockCost: 1.0, staminaRegen: 34 },
    dodge: { time: 0.62, speed: 10.5, iStart: 0.04, iEnd: 0.42, cost: 20 },
    special: { move: 'special', name: 'Oath Flame-Strike', desc: 'The blade ignites and you lunge three metres through the guard. Huge posture damage.' },
    quick: { move: 'thrust', charge: 0.25 },
    moves: {
      light1: { kind: 'attack', label: 'Forehand cleave', dur: 0.64, a: 0.30, b: 0.45, stamina: 14, damage: 26, posture: 12, lunge: 1.5, hitstop: 0.055, chain: 'light2', swing: 1 },
      light2: { kind: 'attack', label: 'Rising backhand', dur: 0.6, a: 0.26, b: 0.42, stamina: 14, damage: 28, posture: 14, lunge: 1.3, hitstop: 0.055, chain: 'light3', swing: -1 },
      light3: { kind: 'attack', label: 'Overhand crush', dur: 1.0, a: 0.36, b: 0.5, stamina: 20, damage: 44, posture: 28, lunge: 2.0, hitstop: 0.085, heavy: true, leap: 0.38, chain: 'light1', swing: 0, slam: true },
      thrust: { kind: 'attack', label: 'Charged thrust', dur: 0.78, a: 0.12, b: 0.32, stamina: 24, damage: 46, posture: 34, lunge: 2.4, lungePerCharge: 1.4, damagePerCharge: 0.6, hitstop: 0.085, heavy: true, swing: 0 },
      rising: { kind: 'attack', label: 'Rising counter', dur: 0.7, a: 0.18, b: 0.38, stamina: 16, damage: 32, posture: 22, lunge: 2.2, hitstop: 0.055, swing: -1, chain: 'light2' },
      riposte: { kind: 'attack', label: 'Riposte', dur: 0.92, a: 0.3, b: 0.44, stamina: 0, damage: 70, posture: 60, lunge: 1.7, hitstop: 0.085, heavy: true, crit: true, swing: 0 },
      parry: { kind: 'guard', label: 'Shield deflect', dur: 0.36, a: 0.1, b: 0.4, stamina: 0, lunge: 0.35 },
      special: { kind: 'attack', label: 'Oath Flame-Strike', dur: 0.86, a: 0.14, b: 0.36, stamina: 0, damage: 92, posture: 80, lunge: 3.0, hitstop: 0.085, heavy: true, swing: 0, flame: true },
      ...UTIL,
    },
  },

  vanguard: {
    id: 'vanguard',
    name: 'Ironbound Vanguard',
    epithet: 'Greathammer',
    weapon: 'Two-handed greathammer',
    blurb: 'Slow, armoured and unstoppable. Swings cannot be interrupted mid-blow, and every hit crushes posture. A tighter deflect, a heavier roll.',
    rating: { life: 5, stamina: 2, might: 5, speed: 1 },
    stats: { hp: 140, stamina: 90, run: 4.4, sprint: 6.4, guardWalk: 1.7, parryWindow: 0.14, blockCost: 0.7, staminaRegen: 28 },
    dodge: { time: 0.7, speed: 8.2, iStart: 0.06, iEnd: 0.36, cost: 24 },
    hyperArmor: 0.75,
    special: { move: 'special', name: 'Earthsplitter', desc: 'Leap and drive the hammer into the stone. A shockwave strikes every foe within five metres.' },
    quick: { move: 'thrust', charge: 0.2 },
    moves: {
      light1: { kind: 'attack', label: 'Sweeping blow', dur: 0.86, a: 0.34, b: 0.5, stamina: 20, damage: 38, posture: 26, lunge: 1.2, hitstop: 0.07, chain: 'light2', swing: 1, armor: true, heavy: true },
      light2: { kind: 'attack', label: 'Return swing', dur: 0.8, a: 0.3, b: 0.46, stamina: 20, damage: 40, posture: 28, lunge: 1.1, hitstop: 0.07, chain: 'light3', swing: -1, armor: true, heavy: true },
      light3: { kind: 'attack', label: 'Overhead crush', dur: 1.15, a: 0.4, b: 0.54, stamina: 26, damage: 64, posture: 50, lunge: 1.6, hitstop: 0.095, heavy: true, leap: 0.2, chain: 'light1', swing: 0, slam: true, armor: true },
      thrust: { kind: 'attack', label: 'Charged upheaval', dur: 1.0, a: 0.14, b: 0.34, stamina: 28, damage: 62, posture: 56, lunge: 1.5, lungePerCharge: 0.8, damagePerCharge: 0.6, hitstop: 0.095, heavy: true, swing: 0, slam: true, armor: true },
      rising: { kind: 'attack', label: 'Shoulder charge', dur: 0.75, a: 0.15, b: 0.4, stamina: 18, damage: 24, posture: 55, lunge: 3.2, hitstop: 0.07, heavy: true, swing: 0, chain: 'light2', armor: true, sweepRadius: 1.1 },
      riposte: { kind: 'attack', label: 'Crushing execution', dur: 1.05, a: 0.34, b: 0.48, stamina: 0, damage: 90, posture: 70, lunge: 1.3, hitstop: 0.095, heavy: true, crit: true, swing: 0, slam: true },
      parry: { kind: 'guard', label: 'Haft deflect', dur: 0.42, a: 0.1, b: 0.4, stamina: 0, lunge: 0.2 },
      special: { kind: 'attack', label: 'Earthsplitter', dur: 1.3, a: 0.42, b: 0.56, stamina: 0, damage: 55, posture: 70, lunge: 2.2, hitstop: 0.1, heavy: true, leap: 0.7, slam: true, armor: true, swing: 0, quake: { radius: 5, damage: 45, posture: 60 } },
      ...UTIL,
    },
  },

  duelist: {
    id: 'duelist',
    name: 'Ashen Duelist',
    epithet: 'Twin sabres',
    weapon: 'Twin curved sabres',
    blurb: 'Fast and fragile. A four-cut chain, the widest deflect window and the longest roll, but a weak block. Win by never being hit.',
    rating: { life: 1, stamina: 5, might: 2, speed: 5 },
    stats: { hp: 80, stamina: 120, run: 5.8, sprint: 8.2, guardWalk: 2.4, parryWindow: 0.22, blockCost: 1.6, staminaRegen: 44 },
    dodge: { time: 0.55, speed: 12, iStart: 0.02, iEnd: 0.46, cost: 16 },
    special: { move: 'special', name: 'Ember Step', desc: 'Vanish into embers and dash seven metres, cutting every foe you pass through. Untouchable while it lasts.' },
    quick: { move: 'thrust', charge: 0.3 },
    moves: {
      light1: { kind: 'attack', label: 'Twin cut', dur: 0.44, a: 0.3, b: 0.45, stamina: 9, damage: 16, posture: 7, lunge: 1.1, hitstop: 0.045, chain: 'light2', swing: 1 },
      light2: { kind: 'attack', label: 'Crossing slash', dur: 0.44, a: 0.28, b: 0.43, stamina: 9, damage: 16, posture: 8, lunge: 1.0, hitstop: 0.045, chain: 'light3', swing: -1 },
      light3: { kind: 'attack', label: 'Whirling cut', dur: 0.6, a: 0.26, b: 0.5, stamina: 11, damage: 22, posture: 12, lunge: 1.4, hitstop: 0.05, chain: 'light4', swing: 1, spin: true },
      light4: { kind: 'attack', label: 'Twin lunge', dur: 0.66, a: 0.3, b: 0.45, stamina: 12, damage: 30, posture: 18, lunge: 2.4, hitstop: 0.065, heavy: true, chain: 'light1', swing: 0 },
      thrust: { kind: 'attack', label: 'Piercing lunge', dur: 0.62, a: 0.12, b: 0.32, stamina: 16, damage: 36, posture: 20, lunge: 3.2, lungePerCharge: 1.8, damagePerCharge: 0.8, hitstop: 0.065, heavy: true, swing: 0 },
      rising: { kind: 'attack', label: 'Ember flip', dur: 0.66, a: 0.18, b: 0.38, stamina: 12, damage: 28, posture: 14, lunge: 2.0, hitstop: 0.05, swing: -1, chain: 'light2', leap: 0.45 },
      riposte: { kind: 'attack', label: 'Heart-piercer', dur: 0.8, a: 0.28, b: 0.42, stamina: 0, damage: 75, posture: 50, lunge: 1.8, hitstop: 0.085, heavy: true, crit: true, swing: 0 },
      parry: { kind: 'guard', label: 'Dagger catch', dur: 0.32, a: 0.08, b: 0.36, stamina: 0, lunge: 0.25 },
      special: { kind: 'attack', label: 'Ember Step', dur: 0.7, a: 0.14, b: 0.5, stamina: 0, damage: 34, posture: 24, lunge: 7.0, hitstop: 0.05, heavy: true, swing: 1, dash: true, sweepRadius: 1.5, ember: true },
      ...UTIL,
    },
  },
};

export const CLASS_IDS = Object.keys(CLASSES);

export function getClass(id) {
  return CLASSES[id] || CLASSES.knight;
}
