// The comic engine. Tier 1 is Chrome's on-device LanguageModel (Gemini Nano),
// Tier 2 is the bundled deck and SVG art, Tier 3 is an optional user-supplied
// OpenAI-compatible key. Nothing here sends the key anywhere but that API host.

import {
  THEMES,
  SETS,
  findTheme,
  composeDeckStrip,
  stripFromSet,
} from './comic-deck.js';

export { THEMES, SETS, findTheme };

export const SCENES = [
  'coding',
  'empty-desk',
  'head-in-hands',
  'coffee-mug',
  'terminal-overload',
  'clock',
  'bubbles',
  'stack',
  'agent',
  'calendar',
];

// Each of the four panels gets its own colour-blocked backdrop: cool blue,
// mint green, warm amber, soft lavender. Every tone is light enough for dark
// ink line art, and every text insert below uses ink-on-paper or paper-on-ink
// so contrast does not depend on the panel colour.
export const PANEL_TONES = [
  { id: 'cool-blue', bg: '#c9dfef', shade: '#a7c8df', accent: '#1d4f6d' },
  { id: 'mint', bg: '#cfe7d3', shade: '#acd2b4', accent: '#2c5b38' },
  { id: 'amber', bg: '#f8ddbf', shade: '#efc69a', accent: '#7a4a10' },
  { id: 'lavender', bg: '#ddd7f3', shade: '#c4bcea', accent: '#4a3e7c' },
];

const INK = '#1b1712';
const PAPER = '#fbf7ec';
const SKIN = '#e8b98f';
const HAIR = '#2b211a';
const ERROR = '#b23c25';

const PREFS_KEY = 'morning-standup.engine.v1';
const DEFAULT_PREFS = {
  mode: 'auto',
  base: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  key: '',
};

function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode can refuse storage; the deck still works.
  }
}

function safeJsonParse(raw, fallback, limit = 2 * 1024 * 1024) {
  if (typeof raw !== 'string' || !raw || raw.length > limit) return fallback;
  try {
    return JSON.parse(raw, (key, value) =>
      key === '__proto__' || key === 'constructor' || key === 'prototype'
        ? undefined
        : value
    );
  } catch {
    return fallback;
  }
}

function clip(value, limit) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, limit);
}

export function readEnginePrefs() {
  const raw = readStorage(PREFS_KEY);
  if (!raw) return { ...DEFAULT_PREFS };
  try {
    const data = safeJsonParse(raw, null);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ...DEFAULT_PREFS };
    }
    return {
      mode: ['auto', 'deck', 'api'].includes(data.mode) ? data.mode : 'auto',
      base: typeof data.base === 'string' ? data.base.slice(0, 500) : DEFAULT_PREFS.base,
      model: typeof data.model === 'string' ? data.model.slice(0, 120) : DEFAULT_PREFS.model,
      key: typeof data.key === 'string' ? data.key.slice(0, 4000) : '',
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function writeEnginePrefs(partial) {
  const next = { ...readEnginePrefs(), ...partial };
  const prefs = {
    mode: ['auto', 'deck', 'api'].includes(next.mode) ? next.mode : 'auto',
    base: clip(next.base, 500) || DEFAULT_PREFS.base,
    model: clip(next.model, 120) || DEFAULT_PREFS.model,
    key: typeof next.key === 'string' ? next.key.slice(0, 4000) : '',
  };
  writeStorage(PREFS_KEY, JSON.stringify(prefs));
  return prefs;
}

export function engineLabel(prefs, { deviceAvailable = false } = {}) {
  if (prefs.mode === 'deck') return 'Offline Deck';
  if (prefs.mode === 'api') {
    return prefs.key && prefs.base ? 'Your API key' : 'Offline Deck';
  }
  if (deviceAvailable) return 'On-Device AI';
  if (prefs.key && prefs.base) return 'Your API key';
  return 'Offline Deck';
}

/* ---------- scene art ---------- */

function desk(tone) {
  return `
    <rect x="12" y="102" width="216" height="10" rx="2" fill="${tone.shade}" class="ink-fill"/>
    <rect x="24" y="112" width="8" height="16" fill="${tone.shade}" class="ink-fill"/>
    <rect x="208" y="112" width="8" height="16" fill="${tone.shade}" class="ink-fill"/>`;
}

function monitor(tone, { x = 140, y = 24, w = 82, h = 56 } = {}) {
  const innerX = x + 7;
  const innerY = y + 7;
  const innerW = w - 14;
  const innerH = h - 16;
  return `
    <rect x="${x + 5}" y="${y + 5}" width="${w}" height="${h}" rx="5" fill="${tone.accent}" class="ink-fill"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${INK}" class="ink-fill"/>
    <rect x="${innerX}" y="${innerY}" width="${innerW}" height="${innerH}" rx="2" fill="${PAPER}"/>
    <path class="ink-thin" d="M${innerX + 6} ${innerY + 9}h${innerW - 30}M${innerX + 6} ${innerY + 17}h${innerW - 16}M${innerX + 6} ${innerY + 25}h${innerW - 38}M${innerX + 6} ${innerY + 33}h${innerW - 24}"/>
    <path d="M${innerX + innerW - 20} ${innerY + 9}l11 11M${innerX + innerW - 9} ${innerY + 9}l-11 11" fill="none" stroke="${ERROR}" stroke-width="2.8" stroke-linecap="round"/>
    <rect x="${x + w / 2 - 8}" y="${y + h}" width="16" height="7" fill="${tone.shade}" class="ink-fill"/>
    <rect x="${x - 13}" y="${y + h + 4}" width="${w + 26}" height="9" rx="2" fill="${PAPER}" class="ink-fill"/>`;
}

function mug(tone, x, y, scale = 1) {
  const w = 22 * scale;
  const h = 20 * scale;
  return `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${tone.accent}" class="ink-fill"/>
    <path class="ink" d="M${x + w} ${y + 5}h${5 * scale}a${5 * scale} ${5 * scale} 0 0 1 0 ${10 * scale}h-${5 * scale}"/>
    <path class="ink-thin" d="M${x + 5 * scale} ${y - 4}q${3 * scale} -${4 * scale} 0 -${7 * scale}M${x + 11 * scale} ${y - 4}q${3 * scale} -${4 * scale} 0 -${7 * scale}"/>`;
}

function deskFront(tone) {
  return `<rect x="12" y="102" width="216" height="10" rx="2" fill="${tone.shade}" class="ink-fill"/>`;
}

function handAt(x, y, scale = 1, { grip = false } = {}) {
  const r = 4.2 * scale;
  const fingers = grip
    ? `<path class="ink-thin" d="M${x - r * 0.55} ${y + 2} v${3 * scale}M${x} ${y + 2} v${3 * scale}M${x + r * 0.55} ${y + 2} v${3 * scale}"/>`
    : `<path class="ink-thin" d="M${x - 2} ${y - 1} l-2 -3M${x} ${y - 2} v-3M${x + 2} ${y - 1} l2 -3"/>`;
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${SKIN}" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>${fingers}`;
}

function arm(x1, y1, x2, y2, tone, { hand = true, handScale = 1, grip = false } = {}) {
  const mx = (x1 + x2) / 2 + (y2 - y1) * 0.18;
  const my = (y1 + y2) / 2 - (x2 - x1) * 0.18;
  const path = `M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}`;
  return `<path d="${path}" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${path}" fill="none" stroke="${tone.accent}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <path class="ink-thin soft" d="M${mx - 2} ${my + 2} l-3 4"/>
    ${hand ? handAt(x2, y2, handScale, { grip }) : ''}`;
}

function torso(cx, top, tone, { w = 32, h = 24, hoodie = true } = {}) {
  const half = w / 2;
  const bottom = top + h;
  const details = hoodie
    ? `<path class="ink-thin" d="M${cx - 7} ${top + 2} q7 7 14 0"/>
       <path class="ink-thin" d="M${cx - 3} ${top + 6} v6M${cx + 3} ${top + 6} v5"/>
       <path class="ink-thin soft" d="M${cx - half + 4} ${top + 12} l-2 7M${cx + half - 4} ${top + 11} l2 7"/>`
    : `<path class="ink-thin" d="M${cx - 6} ${top + 2} l6 7 6 -7"/>`;
  return `<path d="M${cx - half} ${top + 6} Q${cx - half} ${top + 1} ${cx - 8} ${top + 1} L${cx + 8} ${top + 1} Q${cx + half} ${top + 1} ${cx + half} ${top + 6} L${cx + half - 2} ${bottom} Q${cx} ${bottom + 4} ${cx - half + 2} ${bottom} Z" fill="${tone.accent}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    ${details}
    <path class="ink-thin soft" d="M${cx - 5} ${bottom - 3} h10"/>`;
}

function headphones(cx, cy, r, tone) {
  return `<g class="character-headphones" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M${cx - r - 1} ${cy + r - 1} Q${cx} ${cy + r + 10} ${cx + r + 1} ${cy + r - 1}"/>
    <rect x="${cx - r - 5}" y="${cy + r - 5}" width="6" height="10" rx="3" fill="${tone.accent}" stroke="${INK}" stroke-width="2.2"/>
    <rect x="${cx + r - 1}" y="${cy + r - 5}" width="6" height="10" rx="3" fill="${tone.accent}" stroke="${INK}" stroke-width="2.2"/>
  </g>`;
}

function face(cx, cy, r, expression = 'determined', { glasses = false, look = 0, hair = true } = {}) {
  const expr = ['panic', 'deadpan', 'exhausted', 'grimace', 'smug', 'determined'].includes(expression)
    ? expression
    : 'determined';
  const eyeY = cy - 1.5;
  const leftEye = cx - 4.5;
  const rightEye = cx + 4.5;
  const eyeR = expr === 'panic' ? 4.4 : expr === 'exhausted' ? 3.2 : 3.7;
  const pupilR = expr === 'panic' ? 1.25 : expr === 'exhausted' ? 1.35 : 1.65;
  const shift = expr === 'smug' ? look + 1 : look;
  const eyelid =
    expr === 'deadpan' || expr === 'exhausted'
      ? `<path class="ink-thin" d="M${leftEye - 3.3} ${eyeY - 1.3} h6.6M${rightEye - 3.3} ${eyeY - 1.3} h6.6"/>`
      : '';
  const eyeBags =
    expr === 'exhausted'
      ? `<path class="ink-thin soft" d="M${leftEye - 3} ${eyeY + 4} q3 2 6 0M${rightEye - 3} ${eyeY + 4} q3 2 6 0"/>`
      : '';
  const browY = cy - 7;
  const browShapes = {
    panic: [`M${leftEye - 3} ${browY + 1} q3 -2 6 -1`, `M${rightEye - 3} ${browY} q3 0 6 2`],
    deadpan: [`M${leftEye - 3} ${browY + 1} h6`, `M${rightEye - 3} ${browY + 1} h6`],
    exhausted: [`M${leftEye - 3} ${browY + 1} q3 1 6 0`, `M${rightEye - 3} ${browY + 1} q3 1 6 0`],
    grimace: [`M${leftEye - 3} ${browY} l6 2`, `M${rightEye - 3} ${browY + 2} l6 -2`],
    smug: [`M${leftEye - 3} ${browY + 1} h6`, `M${rightEye - 3} ${browY} q3 -2 6 -1`],
    determined: [`M${leftEye - 3} ${browY} q3 1 6 0`, `M${rightEye - 3} ${browY} q3 1 6 0`],
  };
  const mouthY = cy + r * 0.56;
  const mouths = {
    panic: `<ellipse class="face-mouth" cx="${cx}" cy="${mouthY + 1.5}" rx="3.1" ry="4.3" fill="${INK}" stroke="${INK}" stroke-width="1.5"/>`,
    deadpan: `<path class="face-mouth ink" d="M${cx - 4.5} ${mouthY} h9"/>`,
    exhausted: `<path class="face-mouth ink" d="M${cx - 4.5} ${mouthY + 1} q4.5 -3.5 9 0"/>`,
    grimace: `<path class="face-mouth ink" d="M${cx - 5} ${mouthY + 1} q2.5 -2 5 0 t5 0"/>`,
    smug: `<path class="face-mouth ink" d="M${cx - 4} ${mouthY} q4.5 3.5 8 -1.5"/>`,
    determined: `<path class="face-mouth ink" d="M${cx - 4} ${mouthY} q4 2.2 8 0"/>`,
  };
  const glassesMarkup = glasses
    ? `<g class="face-glasses" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="${leftEye - 4.6}" y="${eyeY - 4.4}" width="7.6" height="7.6" rx="2.2"/>
        <rect x="${rightEye - 3}" y="${eyeY - 4.4}" width="7.6" height="7.6" rx="2.2"/>
        <path d="M${leftEye + 3} ${eyeY - 1} h3M${leftEye - 6} ${eyeY - 1} h-1.6M${rightEye + 4.6} ${eyeY - 1} h1.6"/>
      </g>`
    : '';
  const hairMarkup = hair
    ? `<path d="M${cx - r + 0.5} ${cy - 1} C${cx - r - 1} ${cy - r - 1} ${cx - r * 0.3} ${cy - r - 3} ${cx + 1} ${cy - r - 2} C${cx + r * 0.8} ${cy - r - 3} ${cx + r + 1} ${cy - r * 0.4} ${cx + r - 0.5} ${cy - 2} C${cx + r * 0.4} ${cy - r - 0.5} ${cx - r * 0.3} ${cy - r + 1} ${cx - r + 0.5} ${cy - 1} Z" fill="${HAIR}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
       <path class="ink" d="M${cx - 7} ${cy - r - 1} q1 -4 4 -5M${cx - 1} ${cy - r - 2} q2 -3 5 -2M${cx + 5} ${cy - r - 1} q3 -1 4 1"/>`
    : '';
  return `<g class="character-face" data-face="complete" data-expression="${expr}">
    <path d="M${cx - 4} ${cy + r - 1} h8 v7 h-8 Z" fill="${SKIN}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
    <ellipse cx="${cx - r - 1}" cy="${cy + 2}" rx="2.6" ry="3.6" fill="${SKIN}" stroke="${INK}" stroke-width="2.2"/>
    <ellipse cx="${cx + r + 1}" cy="${cy + 2}" rx="2.6" ry="3.6" fill="${SKIN}" stroke="${INK}" stroke-width="2.2"/>
    <ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r + 1}" fill="${SKIN}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    ${hairMarkup}
    <path class="face-brow ink" d="${browShapes[expr][0]}"/>
    <path class="face-brow ink" d="${browShapes[expr][1]}"/>
    <g class="face-eye">
      <ellipse cx="${leftEye}" cy="${eyeY}" rx="${eyeR}" ry="${eyeR + 0.4}" fill="${PAPER}" stroke="${INK}" stroke-width="1.7"/>
      <circle class="face-pupil" cx="${leftEye + shift}" cy="${eyeY - 0.3}" r="${pupilR}" fill="${INK}"/>
      <circle cx="${leftEye + shift - 0.6}" cy="${eyeY - 1}" r="0.6" fill="${PAPER}"/>
    </g>
    <g class="face-eye">
      <ellipse cx="${rightEye}" cy="${eyeY}" rx="${eyeR}" ry="${eyeR + 0.4}" fill="${PAPER}" stroke="${INK}" stroke-width="1.7"/>
      <circle class="face-pupil" cx="${rightEye + shift}" cy="${eyeY - 0.3}" r="${pupilR}" fill="${INK}"/>
      <circle cx="${rightEye + shift - 0.6}" cy="${eyeY - 1}" r="0.6" fill="${PAPER}"/>
    </g>
    ${eyelid}
    ${eyeBags}
    ${glassesMarkup}
    <path class="face-nose ink-thin" d="M${cx - 0.5} ${cy + 1} q-2 3 1 3.4"/>
    ${mouths[expr]}
    <path class="ink-thin soft" d="M${cx - r - 3} ${cy + 5} q2 3 1 6M${cx + r + 3} ${cy + 5} q-2 3 -1 6"/>
  </g>`;
}

const ART = {
  coding: (tone) => `
    ${desk(tone)}
    ${monitor(tone)}
    ${mug(tone, 116, 84, 0.8)}
    ${torso(56, 94, tone, { w: 34, h: 16 })}
    ${headphones(56, 76, 12, tone)}
    ${face(56, 76, 12, 'determined', { glasses: true, look: 1.1 })}
    ${arm(66, 98, 108, 90, tone, { hand: true, handScale: 0.9 })}
    ${arm(43, 100, 46, 118, tone, { hand: false })}
    ${deskFront(tone)}
    <path class="ink-thin soft" d="M34 90l-6 7M86 94l6 5"/>
    <path d="M186 16l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="${PAPER}" stroke="${INK}" stroke-width="1.5"/>`,

  'empty-desk': (tone) => `
    ${desk(tone)}
    ${monitor(tone, { x: 146, y: 26, w: 74, h: 50 })}
    <path d="M170 34l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/>
    <path d="M140 24l4 4M206 22l-4 4M150 16l2 5" class="ink-thin"/>
    <ellipse cx="86" cy="98" rx="34" ry="5" fill="${tone.shade}" class="ink-fill"/>
    <path d="M70 98v-8h32v8" fill="${tone.shade}" class="ink-fill"/>
    <rect x="68" y="62" width="36" height="10" rx="3" fill="${tone.accent}" class="ink-fill"/>
    <path d="M96 70c14 2 20 10 18 22" class="ink"/>
    <path d="M84 78v10M88 78v10" class="ink"/>
    <ellipse cx="86" cy="90" rx="12" ry="4" fill="${tone.accent}" class="ink-fill"/>
    <circle cx="70" cy="94" r="3" fill="${INK}"/>
    <circle cx="102" cy="94" r="3" fill="${INK}"/>
    <path class="ink-thin soft" d="M52 50c10-6 20-6 30 0M48 62c12-7 26-7 38 0"/>
    <path class="ink-thin" d="M38 104l-8 4M46 108l-5 6"/>
    ${torso(42, 92, tone, { w: 32, h: 16 })}
    ${face(42, 76, 12, 'deadpan', { look: -1 })}
    ${arm(54, 98, 80, 91, tone, { hand: true, handScale: 0.9 })}
    ${deskFront(tone)}
    <path class="ink-thin soft" d="M26 88l-7 4M29 96l-6 3"/>`,

  'head-in-hands': (tone) => `
    ${desk(tone)}
    <rect x="118" y="60" width="82" height="42" rx="4" fill="${PAPER}" class="ink-fill"/>
    <path class="ink-thin" d="M128 70h54M128 78h62M128 86h40"/>
    <path d="M150 44l10-16 10 16z" fill="${ERROR}" class="ink-fill"/>
    <path class="ink" d="M160 34v7M160 45v1"/>
    <path d="M178 48l8-12 8 12z" fill="${tone.accent}" class="ink-fill"/>
    ${torso(60, 94, tone, { w: 34, h: 16 })}
    ${face(60, 76, 12, 'exhausted')}
    ${arm(44, 100, 46, 79, tone, { hand: true, handScale: 0.9 })}
    ${arm(76, 100, 74, 79, tone, { hand: true, handScale: 0.9 })}
    ${deskFront(tone)}
    ${mug(tone, 206, 66, 0.62)}
    ${mug(tone, 196, 78, 0.62)}
    ${mug(tone, 208, 90, 0.62)}
    <path class="ink-thin" d="M206 68l-3-5M212 68l3-5M40 90l-5 3M80 90l5 3"/>`,

  'coffee-mug': (tone) => `
    ${desk(tone)}
    <ellipse cx="118" cy="98" rx="52" ry="7" fill="${tone.shade}" class="ink-fill"/>
    <path d="M74 54h92v32a22 22 0 0 1-22 22H96a22 22 0 0 1-22-22z" fill="${PAPER}" class="ink-fill"/>
    <path d="M166 62h9a15 15 0 0 1 0 30h-9" fill="none" class="ink"/>
    <path d="M74 66c-10 0-10 14 0 14M166 66c10 0 10 14 0 14" class="ink-thin"/>
    <path d="M74 78h92" stroke="${tone.accent}" stroke-width="7" fill="none"/>
    <path class="ink-thin" d="M94 44c5-8-5-11 0-19M116 44c5-8-5-11 0-19M138 44c5-8-5-11 0-19"/>
    <path class="ink-thin" d="M54 20l8 50" opacity="0.6"/>
    <rect x="26" y="64" width="30" height="26" rx="2" fill="${tone.bg}" class="ink-fill" transform="rotate(-8 41 77)"/>
    <path class="ink-thin" d="M32 72h18M32 79h14" transform="rotate(-8 41 77)"/>
    <path d="M204 26l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="${PAPER}" stroke="${INK}" stroke-width="1.5"/>
    <path class="ink-thin" d="M204 84c8 0 12 4 12 10" />
    ${torso(40, 94, tone, { w: 32, h: 16 })}
    ${face(40, 78, 12, 'determined', { look: 1.2 })}
    ${arm(52, 99, 78, 80, tone, { hand: true, handScale: 0.9, grip: true })}
    ${arm(26, 99, 60, 92, tone, { hand: true, handScale: 0.85, grip: true })}
    ${mug(tone, 64, 86, 0.45)}
    ${deskFront(tone)}
    <path class="ink-thin soft" d="M76 48c6 0 10 3 11 7M70 38c5 1 9 4 10 8"/>`,

  'terminal-overload': (tone) => `
    ${desk(tone)}
    <rect x="18" y="16" width="150" height="86" rx="5" fill="${tone.accent}" class="ink-fill"/>
    <rect x="22" y="12" width="150" height="86" rx="5" fill="${INK}" class="ink-fill"/>
    <rect x="28" y="18" width="138" height="74" rx="2" fill="${PAPER}"/>
    <path class="ink-thin" d="M38 30h34M38 39h78M38 48h50M38 57h92M38 66h44M38 75h70"/>
    <path d="M96 45l7 7M103 45l-7 7" stroke="${ERROR}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path d="M138 63l6 6M144 63l-6 6" stroke="${ERROR}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <circle cx="36" cy="24" r="2.2" fill="${ERROR}"/>
    <circle cx="44" cy="24" r="2.2" fill="${INK}"/>
    <path d="M182 26l9-15 9 15z" fill="${ERROR}" class="ink-fill"/>
    <path class="ink" d="M191 16v6M191 27v1"/>
    <path d="M196 52l7-12 7 12z" fill="${tone.bg}" class="ink-fill"/>
    <path class="ink-thin" d="M203 43v5"/>
    <path d="M186 74l8-13 8 13z" fill="${tone.bg}" class="ink-fill"/>
    <path class="ink-thin" d="M194 65v5"/>
    ${torso(100, 94, tone, { w: 32, h: 14 })}
    ${face(100, 80, 11, 'panic', { glasses: true, look: 0.4 })}
    ${arm(88, 99, 84, 96, tone, { hand: true, handScale: 0.85 })}
    ${arm(112, 99, 126, 96, tone, { hand: true, handScale: 0.85 })}
    ${deskFront(tone)}
    <path class="ink-thin" d="M34 96h26M62 96h10M112 70l4-7M118 70l2-7"/>`,

  clock: (tone) => `
    ${desk(tone)}
    <circle cx="118" cy="56" r="38" fill="${PAPER}" class="ink-fill"/>
    <circle cx="118" cy="56" r="31" fill="none" stroke="${tone.accent}" stroke-width="3"/>
    <path class="ink" d="M118 56V33M118 56l17 13"/>
    <circle cx="118" cy="56" r="4.5" fill="${ERROR}" class="ink-fill"/>
    <path class="ink-thin" d="M118 12v7M118 93v7M74 56h-7M162 56h7M87 25l5 5M149 25l-5 5M87 87l5-5M149 87l-5-5"/>
    <path class="ink-thin soft" d="M36 34a44 44 0 0 1 18-19M182 34a44 44 0 0 0-18-19"/>
    <path d="M190 34l7-4-2 8z" fill="${tone.accent}" class="ink-fill"/>
    ${torso(48, 93, tone, { w: 30, h: 14 })}
    ${face(48, 76, 12, 'panic', { glasses: true, look: 1 })}
    ${arm(60, 98, 82, 88, tone, { hand: true, handScale: 0.9 })}
    ${arm(36, 98, 33, 86, tone, { hand: true, handScale: 0.85 })}
    ${deskFront(tone)}
    <path class="ink-thin soft" d="M30 88l-6 4M86 70l6-6M92 78l7-3"/>`,

  bubbles: (tone) => `
    ${desk(tone)}
    <rect x="16" y="16" width="96" height="34" rx="14" fill="${PAPER}" class="ink-fill"/>
    <path d="M40 50l9 13 9-13" fill="${PAPER}" class="ink-fill"/>
    <path class="ink-thin" d="M30 29h64M30 39h48"/>
    <rect x="118" y="12" width="104" height="32" rx="13" fill="${tone.accent}" class="ink-fill"/>
    <path d="M182 44l-7 11-8-11" fill="${tone.accent}" class="ink-fill"/>
    <path d="M130 25h78M130 34h54" stroke="${PAPER}" stroke-width="2" stroke-linecap="round" fill="none"/>
    <rect x="120" y="56" width="88" height="28" rx="12" fill="${PAPER}" class="ink-fill"/>
    <path d="M140 84l-7 9-7-9" fill="${PAPER}" class="ink-fill"/>
    <path class="ink-thin" d="M132 66h62M132 75h42"/>
    ${torso(56, 98, tone, { w: 32, h: 10 })}
    ${face(56, 84, 12, 'panic', { look: 0 })}
    ${arm(44, 101, 32, 84, tone, { hand: true, handScale: 0.85 })}
    ${arm(68, 101, 82, 88, tone, { hand: true, handScale: 0.85 })}
    ${deskFront(tone)}
    <path class="ink-thin soft" d="M38 70l-6-5M74 68l6-5M48 96l-2 5M64 96l2 5"/>`,

  stack: (tone) => `
    ${desk(tone)}
    <rect x="86" y="52" width="104" height="48" rx="4" fill="${tone.shade}" class="ink-fill" transform="rotate(4 138 76)"/>
    <rect x="80" y="44" width="104" height="48" rx="4" fill="${PAPER}" class="ink-fill" transform="rotate(-3 132 68)"/>
    <rect x="86" y="36" width="104" height="46" rx="4" fill="${tone.bg}" class="ink-fill"/>
    <rect x="86" y="36" width="104" height="12" rx="4" fill="${tone.accent}" class="ink-fill"/>
    <path class="ink-thin" d="M96 56h82M96 64h62M96 72h74"/>
    <path class="ink-thin soft" d="M24 40l10 4M20 56l12 2M26 72l10-2M204 28l5-5M212 38l5-4"/>
    ${torso(46, 96, tone, { w: 32, h: 14 })}
    ${face(46, 78, 12, 'grimace', { glasses: true, look: 0 })}
    ${arm(58, 100, 84, 82, tone, { hand: true, handScale: 0.9, grip: true })}
    ${arm(34, 98, 30, 84, tone, { hand: true, handScale: 0.85 })}
    ${deskFront(tone)}
    <path class="ink-thin" d="M80 94l-8 5M88 96l-7 5"/>`,

  agent: (tone) => `
    ${desk(tone)}
    <circle cx="150" cy="80" r="36" fill="none" stroke="${tone.accent}" stroke-width="2" stroke-dasharray="5 6"/>
    <circle cx="150" cy="80" r="25" fill="none" stroke="${INK}" stroke-width="1.6" stroke-dasharray="4 6" opacity="0.7"/>
    <rect x="132" y="64" width="36" height="32" rx="9" fill="${PAPER}" class="ink-fill"/>
    <path class="ink" d="M136 72q5-3 10 0M154 72q5-3 10 0"/>
    <circle cx="141" cy="77" r="4" fill="${tone.accent}" class="ink-fill"/>
    <circle cx="159" cy="77" r="4" fill="${tone.accent}" class="ink-fill"/>
    <circle cx="141" cy="77" r="1.3" fill="${INK}"/>
    <circle cx="159" cy="77" r="1.3" fill="${INK}"/>
    <path class="ink" d="M145 87q5 3 10 0"/>
    <path class="ink-thin" d="M150 64v-8M150 56h-8M150 56h8"/>
    <circle cx="150" cy="51" r="3" fill="${ERROR}" class="ink-fill"/>
    <path d="M150 96v13M132 109h36" class="ink"/>
    <path class="ink" d="M134 100l-13 8"/>
    <rect x="84" y="62" width="40" height="30" rx="3" fill="${PAPER}" class="ink-fill" transform="rotate(-7 104 77)"/>
    <path d="M92 72h22M92 79h16" class="ink-thin" transform="rotate(-7 104 77)"/>
    <path d="M84 60c-5-6-2-12 3-14 3-6 11-5 12 1 5 1 6 8 2 11-4 4-11 5-17 2z" fill="${ERROR}" class="ink-fill"/>
    <path d="M93 46c-2-5 1-8 4-9-3 4 1 6 0 9z" fill="${tone.bg}" stroke="${INK}" stroke-width="1.4"/>
    ${torso(42, 92, tone, { w: 32, h: 16 })}
    ${headphones(42, 76, 12, tone)}
    ${face(42, 76, 12, 'deadpan', { glasses: true, look: 1 })}
    ${arm(54, 98, 88, 86, tone, { hand: true, handScale: 0.9 })}
    ${deskFront(tone)}
    <path class="ink-thin soft" d="M26 90l-6 5M30 99l-4 5M114 54l5-4"/>`,

  calendar: (tone) => `
    ${desk(tone)}
    <rect x="28" y="12" width="132" height="88" rx="6" fill="${PAPER}" class="ink-fill"/>
    <path d="M28 30h132" class="ink"/>
    <path class="ink-thin" d="M52 12v10M136 12v10"/>
    <path class="ink-thin" d="M40 42h108M40 58h108M40 74h108M64 38v54M96 38v54M128 38v54"/>
    <rect x="98" y="60" width="26" height="22" rx="2" fill="${ERROR}" class="ink-fill"/>
    <path d="M104 72l5 5 8-10" stroke="${PAPER}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M176 46l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="${tone.bg}" stroke="${INK}" stroke-width="1.8"/>
    ${torso(190, 80, tone, { w: 30, h: 22 })}
    ${face(190, 64, 12, 'smug', { glasses: true, look: 1 })}
    ${arm(178, 91, 158, 82, tone, { hand: true, handScale: 0.9 })}
    ${deskFront(tone)}
    <path class="ink-thin soft" d="M170 58l-6-4M170 50l-7-2M204 98l4 4"/>`,
};

const ALIASES = { terminal: 'coding' };

function safeToneIndex(index) {
  const value = Number(index);
  return Number.isInteger(value) && value >= 0 ? value % PANEL_TONES.length : 0;
}

export function panelTone(index) {
  return PANEL_TONES[safeToneIndex(index)];
}

export function sceneSvg(name, index = 0) {
  const tone = panelTone(index);
  const toneIndex = safeToneIndex(index);
  const key = ALIASES[name] || name;
  const draw = ART[key] || ART.coding;
  const patternId = `halftone-${key}-${toneIndex}`;
  return `<svg viewBox="0 0 240 140" role="presentation" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice" stroke-linecap="round" stroke-linejoin="round">
    <rect width="240" height="140" fill="${tone.bg}"/>
    <rect y="100" width="240" height="40" fill="${tone.shade}" opacity="0.55"/>
    <defs>
      <pattern id="${patternId}" width="9" height="9" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1.1" fill="${INK}" opacity="0.15"/>
      </pattern>
    </defs>
    <rect width="240" height="140" fill="url(#${patternId})"/>
    ${draw(tone)}
    <rect x="4" y="4" width="232" height="132" rx="6" fill="none" stroke="${INK}" stroke-width="2.5"/>
  </svg>`;
}

/* ---------- generators ---------- */

function withTimeout(promise, ms, message) {
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function parseJson(text) {
  if (typeof text !== 'string') return null;
  const cleaned = text.replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  return safeJsonParse(cleaned.slice(start, end + 1), null);
}

function buildGeneratedStrip(data, { date, theme }) {
  if (!data || typeof data !== 'object') return null;
  const title = clip(data.title, 90);
  if (!title || !Array.isArray(data.panels) || data.panels.length !== 4) return null;
  const panels = [];
  for (const raw of data.panels) {
    if (!raw || typeof raw !== 'object') return null;
    const side = raw.side === 'after' ? 'after' : raw.side === 'before' ? 'before' : null;
    if (!side) return null;
    const panelTitle = clip(raw.title, 80);
    const caption = clip(raw.caption, 150);
    if (!panelTitle || !caption) return null;
    const scene = SCENES.includes(raw.scene) ? raw.scene : side === 'after' ? 'coding' : 'empty-desk';
    const stamp = /^\d{2}:\d{2}$/.test(String(raw.stamp || '')) ? raw.stamp : side === 'before' ? '09:00' : '13:00';
    panels.push({
      side,
      scene,
      stamp,
      title: panelTitle,
      caption,
      bubble: clip(raw.bubble, 42),
      screenTag: clip(raw.screenTag, 16),
      sfx: clip(raw.sfx, 16),
    });
  }
  const before = panels.filter((panel) => panel.side === 'before');
  const after = panels.filter((panel) => panel.side === 'after');
  if (before.length !== 2 || after.length !== 2) return null;
  const themeId = findTheme(data.theme)
    ? findTheme(data.theme).id
    : findTheme(theme)
      ? findTheme(theme).id
      : THEMES[Math.floor(Math.random() * THEMES.length)].id;
  return stripFromSet(
    { id: 'generated', theme: themeId, title, panels: [...before, ...after] },
    { date, saved: false }
  );
}

const SYSTEM = 'You write a gentle, observational four-panel developer comic strip. Return only a JSON object.';

function promptForStrip(date, theme) {
  const themeText = theme && findTheme(theme) ? `Theme: ${findTheme(theme).label}.` : 'Any theme.';
  return `You write the four-panel developer comic "Morning Standup" for ${date}.
${themeText}
Return ONLY JSON with this exact shape:
{"title":"strip title, max 60 characters","panels":[{"side":"before","scene":"coding","stamp":"09:00","title":"panel title, max 48 characters","caption":"panel caption, max 110 characters","bubble":"LGTM 🤖","screenTag":"99+ ERRORS","sfx":"*SIGH*"},{"side":"before","scene":"empty-desk","stamp":"13:00","title":"...","caption":"...","bubble":"...","screenTag":"...","sfx":"..."},{"side":"after","scene":"head-in-hands","stamp":"09:02","title":"...","caption":"...","bubble":"...","screenTag":"...","sfx":"..."},{"side":"after","scene":"coffee-mug","stamp":"16:00","title":"...","caption":"...","bubble":"...","screenTag":"...","sfx":"..."}]}
Rules:
- Exactly four panels: two "before", then two "after".
- Every scene is one of: ${SCENES.join(', ')}.
- Gentle, observational humour about AI-assisted software work: debugging, prompts, agents, meetings and coffee. Never mean, never about real people.
- panel.title is a punchy beat like "Developer coding - 2 hours"; panel.caption is one short, scannable line under 110 characters. Do not repeat the title in the caption.
- bubble is an optional short speech or thought bubble, max 40 characters. screenTag is an optional 2-3 word monitor badge, max 16 characters. sfx is an optional comic sound effect like *SIGH*, max 16 characters.
- "Before" panels show ordinary work; "after" panels show the AI-era version of the same beat.
- Write brand new jokes; do not copy any example.`;
}

function parseStudioResponse(text) {
  return buildGeneratedStrip(parseJson(text), { date: '', theme: '' });
}

export async function onDeviceAvailability() {
  const model = globalThis.LanguageModel;
  if (!model || typeof model.availability !== 'function') return 'unavailable';
  try {
    const availability = await model.availability();
    if (availability === 'available') return 'available';
    if (availability === 'downloadable') return 'downloadable';
    if (availability === 'downloading') return 'downloading';
    return 'unavailable';
  } catch {
    return 'unavailable';
  }
}

async function deviceGenerate(prompt) {
  const model = globalThis.LanguageModel;
  if (!model) return null;
  const availability = await onDeviceAvailability();
  if (availability !== 'available') return null;

  let session = null;
  try {
    try {
      session = await withTimeout(
        model.create({
          initialPrompts: [{ role: 'system', content: SYSTEM }],
        }),
        15000,
        'The on-device model took too long to start'
      );
    } catch {
      session = await withTimeout(
        model.create(),
        15000,
        'The on-device model took too long to start'
      );
    }
    if (!session || typeof session.prompt !== 'function') return null;
    const text = await withTimeout(
      session.prompt(`${SYSTEM}\n\n${prompt}`),
      25000,
      'The on-device model took too long'
    );
    return parseJson(text);
  } catch {
    return null;
  } finally {
    if (session && typeof session.destroy === 'function') session.destroy();
  }
}

async function apiGenerate(prompt, prefs) {
  const base = String(prefs.base || '').replace(/\/+$/, '');
  if (!/^https:\/\//i.test(base) || !prefs.key) return null;
  const url = /\/chat\/completions$/.test(base) ? base : `${base}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${prefs.key}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: prefs.model || 'gpt-4o-mini',
        temperature: 0.85,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!response.ok) throw new Error(`The API answered with HTTP ${response.status}`);
    const responseText = await response.text();
    const data = safeJsonParse(responseText, null);
    if (!data || typeof data !== 'object') return null;
    const content =
      data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : null;
    const text = Array.isArray(content)
      ? content.map((part) => (typeof part === 'string' ? part : part && part.text ? part.text : '')).join('')
      : content;
    return parseJson(text);
  } finally {
    clearTimeout(timer);
  }
}

export async function generateStrip({ date, theme = null, exclude = null, prefs }) {
  const availability = await onDeviceAvailability();
  const deviceAvailable = availability === 'available';
  const prompt = promptForStrip(date, theme);

  let order;
  if (prefs.mode === 'deck') order = ['deck'];
  else if (prefs.mode === 'api') order = ['api'];
  else order = [deviceAvailable ? 'device' : 'deck'];
  if (prefs.mode === 'auto') {
    order = [];
    if (deviceAvailable) order.push('device');
    if (prefs.key && prefs.base) order.push('api');
    order.push('deck');
  }

  let attempted = false;
  for (const engine of order) {
    if (engine === 'device') {
      attempted = true;
      const data = await deviceGenerate(prompt);
      const strip = data ? buildGeneratedStrip(data, { date, theme }) : null;
      if (strip) return { strip, engine: 'device', fellBack: false };
    } else if (engine === 'api') {
      attempted = true;
      try {
        const data = await apiGenerate(prompt, prefs);
        const strip = data ? buildGeneratedStrip(data, { date, theme }) : null;
        if (strip) return { strip, engine: 'api', fellBack: false };
      } catch {
        // Fall through to the offline deck.
      }
    } else {
      return {
        strip: composeDeckStrip({ date, theme, exclude }),
        engine: 'deck',
        fellBack: attempted,
      };
    }
  }

  return {
    strip: composeDeckStrip({ date, theme, exclude }),
    engine: 'deck',
    fellBack: attempted,
  };
}
