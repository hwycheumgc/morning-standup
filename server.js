import http from 'node:http';
import { lookup } from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import { parseICS, expandEvents } from './lib/ics.js';
import {
  THEMES,
  dailySet,
  randomSet,
  stripFromSet,
  findTheme,
  panelInserts,
} from './lib/jokes.js';
import { demoEvents } from './lib/demo.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'humor-calendar.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS feeds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    url TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL DEFAULT 'work',
    color TEXT NOT NULL DEFAULT '#2f5474',
    enabled INTEGER NOT NULL DEFAULT 1,
    last_synced TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS comics (
    date TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    theme TEXT NOT NULL,
    set_id TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS user_events (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    start_at TEXT NOT NULL,
    end_at TEXT NOT NULL,
    all_day INTEGER NOT NULL DEFAULT 0,
    task INTEGER NOT NULL DEFAULT 0,
    category TEXT NOT NULL DEFAULT 'Work',
    color TEXT NOT NULL DEFAULT '#2f5474',
    attendees TEXT NOT NULL DEFAULT '[]',
    location TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    meeting_provider TEXT NOT NULL DEFAULT 'none',
    meeting_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

// Migrate feed rows created before colour, on/off and sync timestamps existed.
const feedColumns = new Set(
  db.prepare('PRAGMA table_info(feeds)').all().map((column) => column.name)
);
if (!feedColumns.has('color')) {
  db.exec("ALTER TABLE feeds ADD COLUMN color TEXT NOT NULL DEFAULT '#2f5474'");
}
if (!feedColumns.has('enabled')) {
  db.exec('ALTER TABLE feeds ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1');
}
if (!feedColumns.has('last_synced')) {
  db.exec("ALTER TABLE feeds ADD COLUMN last_synced TEXT NOT NULL DEFAULT ''");
}

const FEED_COLORS = ['#2f5474', '#476237', '#8a6212', '#b23a22', '#6b4a8a', '#1f6f68'];

function normalizeFeedColor(value) {
  const color = String(value || '').toLowerCase();
  return FEED_COLORS.includes(color) ? color : FEED_COLORS[0];
}

const statements = {
  listFeeds: db.prepare(
    'SELECT id, name, url, kind, color, enabled, last_synced, created_at FROM feeds ORDER BY id ASC'
  ),
  insertFeed: db.prepare(
    'INSERT INTO feeds (name, url, kind, color, enabled, last_synced, created_at) VALUES (?, ?, ?, ?, 1, ?, ?)'
  ),
  deleteFeed: db.prepare('DELETE FROM feeds WHERE id = ?'),
  getFeed: db.prepare(
    'SELECT id, name, url, kind, color, enabled, last_synced, created_at FROM feeds WHERE id = ?'
  ),
  findFeedByUrl: db.prepare('SELECT id FROM feeds WHERE url = ?'),
  setFeedEnabled: db.prepare('UPDATE feeds SET enabled = ? WHERE id = ?'),
  setFeedColor: db.prepare('UPDATE feeds SET color = ? WHERE id = ?'),
  setFeedName: db.prepare('UPDATE feeds SET name = ? WHERE id = ?'),
  setFeedKind: db.prepare('UPDATE feeds SET kind = ? WHERE id = ?'),
  setFeedSynced: db.prepare('UPDATE feeds SET last_synced = ? WHERE id = ?'),
  listUserEvents: db.prepare(
    'SELECT * FROM user_events ORDER BY date ASC, start_at ASC LIMIT 500'
  ),
  getUserEvent: db.prepare('SELECT * FROM user_events WHERE id = ?'),
  insertUserEvent: db.prepare(
    'INSERT INTO user_events (id, title, date, end_date, start_at, end_at, all_day, task, category, color, attendees, location, description, meeting_provider, meeting_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ),
  updateUserEvent: db.prepare(
    'UPDATE user_events SET title = ?, date = ?, end_date = ?, start_at = ?, end_at = ?, all_day = ?, task = ?, category = ?, color = ?, attendees = ?, location = ?, description = ?, meeting_provider = ?, meeting_url = ?, updated_at = ? WHERE id = ?'
  ),
  deleteUserEvent: db.prepare('DELETE FROM user_events WHERE id = ?'),
  deleteAllUserEvents: db.prepare('DELETE FROM user_events'),
  deleteAllFeeds: db.prepare('DELETE FROM feeds'),
  getSetting: db.prepare('SELECT value FROM settings WHERE key = ?'),
  putSetting: db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ),
  getComic: db.prepare('SELECT date, payload, created_at FROM comics WHERE date = ?'),
  putComic: db.prepare(
    'INSERT INTO comics (date, payload, theme, set_id, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(date) DO UPDATE SET payload = excluded.payload, theme = excluded.theme, set_id = excluded.set_id, created_at = excluded.created_at'
  ),
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SCENE_NAMES = new Set([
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
]);
const MAX_TEXT = {
  title: 100,
  panelTitle: 90,
  caption: 160,
  bubble: 42,
  screenTag: 16,
  sfx: 16,
  setId: 60,
};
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

const pad = (n) => String(n).padStart(2, '0');

function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function readSettings() {
  const row = statements.getSetting.get('demo');
  return { demo: row ? row.value !== '0' : true };
}

function writeSetting(key, value) {
  statements.putSetting.run(key, value);
}

function serializeFeed(feed) {
  let host = '';
  try {
    host = new URL(feed.url).hostname.replace(/^www\./, '');
  } catch {
    host = 'calendar feed';
  }
  return {
    id: feed.id,
    name: feed.name,
    kind: feed.kind,
    host,
    color: normalizeFeedColor(feed.color),
    enabled: feed.enabled !== 0,
    lastSynced: feed.last_synced || '',
    addedAt: feed.created_at,
  };
}

const USER_EVENT_PROVIDERS = new Set(['none', 'google', 'teams', 'zoom', 'webex', 'goto', 'custom']);
const USER_EVENT_LABELS = {
  none: '',
  google: 'Google Meet',
  teams: 'Microsoft Teams',
  zoom: 'Zoom',
  webex: 'Webex',
  goto: 'GoTo Meeting',
  custom: 'Custom link',
};

function cleanUserText(value, limit = 120) {
  return String(value == null ? '' : value)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

function cleanUserNotes(value) {
  return String(value == null ? '' : value).trim().slice(0, 8000);
}

function normalizeUserAttendees(value) {
  const list = Array.isArray(value) ? value : [];
  const seen = new Set();
  const attendees = [];
  for (const item of list) {
    const raw = typeof item === 'string' ? item : item && typeof item === 'object' ? item.email : '';
    const email = String(raw || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || seen.has(email)) continue;
    seen.add(email);
    attendees.push(email);
    if (attendees.length >= 50) break;
  }
  return attendees;
}

function validUserTime(value) {
  if (!/^\d{2}:\d{2}$/.test(String(value || ''))) return false;
  const [hours, minutes] = String(value).split(':').map(Number);
  return hours >= 0 && hours < 24 && minutes >= 0 && minutes < 60;
}

function timeFromUserValue(value) {
  const match = String(value || '').match(/T(\d{2}:\d{2})/);
  return match ? match[1] : '';
}

function addDaysKey(key, amount) {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function safeUserUrl(value) {
  try {
    const parsed = new URL(String(value || '').trim());
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function isTeamsMeetingUrl(value) {
  try {
    const host = new URL(String(value || '')).hostname.toLowerCase();
    return (
      host === 'teams.microsoft.com' ||
      host.endsWith('.teams.microsoft.com') ||
      host === 'teams.live.com' ||
      host.endsWith('.teams.live.com')
    );
  } catch {
    return false;
  }
}

function userCategoryColor(category, color) {
  const value = String(color || '').toLowerCase();
  if (FEED_COLORS.includes(value)) return value;
  const label = String(category || '').toLowerCase();
  if (label.includes('personal')) return FEED_COLORS[1];
  if (label.includes('focus')) return FEED_COLORS[2];
  if (label.includes('meeting')) return FEED_COLORS[4];
  return FEED_COLORS[0];
}

function serializeUserEvent(row) {
  let attendees = [];
  try {
    const parsed = safeJsonParse(row.attendees || '[]', []);
    attendees = normalizeUserAttendees(parsed);
  } catch {
    attendees = [];
  }
  const provider = USER_EVENT_PROVIDERS.has(row.meeting_provider)
    ? row.meeting_provider
    : 'none';
  const startTime = timeFromUserValue(row.start_at) || (row.all_day ? '00:00' : '09:00');
  const endTime = timeFromUserValue(row.end_at) || (row.all_day ? '23:59' : '10:00');
  return {
    id: row.id,
    title: row.title,
    date: row.date,
    endDate: row.end_date,
    start: row.start_at,
    end: row.end_at,
    startTime,
    endTime,
    allDay: row.all_day !== 0,
    task: row.task !== 0,
    category: row.category,
    color: normalizeFeedColor(row.color),
    attendees,
    location: row.location || '',
    description: row.description || '',
    meetingProvider: provider,
    meetingUrl: row.meeting_url || '',
    meetingLinks: row.meeting_url
      ? [{ url: row.meeting_url, platform: USER_EVENT_LABELS[provider] || 'Link' }]
      : [],
    source: 'user',
    feedId: 'user',
    calendar: row.category,
    kind: /personal/i.test(row.category) ? 'personal' : 'work',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeUserEventInput(raw, existing = null) {
  if (!raw || typeof raw !== 'object') throw new Error('Event data is required');
  const title = cleanUserText(raw.title, 120);
  if (!title) throw new Error('Add a title or subject for this event');
  const date = DATE_RE.test(String(raw.date || '')) ? raw.date : '';
  if (!date) throw new Error('Choose a valid event date');

  const allDay = Boolean(raw.allDay);
  let startTime = validUserTime(raw.startTime) ? raw.startTime : timeFromUserValue(raw.start);
  let endTime = validUserTime(raw.endTime) ? raw.endTime : timeFromUserValue(raw.end);
  if (!allDay) {
    startTime = startTime || '09:00';
    endTime = endTime || '10:00';
    const startMinutes = Number(startTime.slice(0, 2)) * 60 + Number(startTime.slice(3));
    const endMinutes = Number(endTime.slice(0, 2)) * 60 + Number(endTime.slice(3));
    if (endMinutes <= startMinutes) throw new Error('End time must be after the start time');
  } else {
    startTime = '00:00';
    endTime = '23:59';
  }

  const endDate = allDay
    ? DATE_RE.test(String(raw.endDate || '')) && raw.endDate > date
      ? raw.endDate
      : addDaysKey(date, 1)
    : date;
  const category = cleanUserText(raw.category || raw.calendar || 'Work', 40) || 'Work';
  const provider = USER_EVENT_PROVIDERS.has(String(raw.meetingProvider))
    ? String(raw.meetingProvider)
    : 'none';
  let meetingUrl = provider === 'none' ? '' : safeUserUrl(raw.meetingUrl);
  if (provider === 'google' && !meetingUrl) meetingUrl = 'https://meet.google.com/new';
  if (provider !== 'none' && !meetingUrl) {
    throw new Error('Add a valid https:// meeting URL or choose None');
  }
  if (provider === 'teams' && !isTeamsMeetingUrl(meetingUrl)) {
    throw new Error('Teams links must use teams.microsoft.com or teams.live.com');
  }

  const now = new Date().toISOString();
  const id = existing
    ? existing.id
    : /^[A-Za-z0-9_-]{6,100}$/.test(String(raw.id || ''))
      ? String(raw.id)
      : `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const start = allDay ? date : `${date}T${startTime}:00`;
  const end = allDay ? endDate : `${date}T${endTime}:00`;

  return {
    id,
    title,
    date,
    endDate,
    start,
    end,
    startTime,
    endTime,
    allDay,
    task: Boolean(raw.task),
    category,
    color: userCategoryColor(category, raw.color),
    attendees: normalizeUserAttendees(raw.attendees),
    location: cleanUserText(raw.location, 200),
    description: cleanUserNotes(raw.description),
    meetingProvider: provider,
    meetingUrl,
    createdAt:
      existing && existing.created_at
        ? existing.created_at
        : typeof raw.createdAt === 'string' && raw.createdAt
          ? raw.createdAt
          : now,
    updatedAt: now,
  };
}

function insertUserEventRow(event) {
  statements.insertUserEvent.run(
    event.id,
    event.title,
    event.date,
    event.endDate,
    event.start,
    event.end,
    event.allDay ? 1 : 0,
    event.task ? 1 : 0,
    event.category,
    event.color,
    JSON.stringify(event.attendees),
    event.location,
    event.description,
    event.meetingProvider,
    event.meetingUrl,
    event.createdAt,
    event.updatedAt
  );
}

function updateUserEventRow(event) {
  statements.updateUserEvent.run(
    event.title,
    event.date,
    event.endDate,
    event.start,
    event.end,
    event.allDay ? 1 : 0,
    event.task ? 1 : 0,
    event.category,
    event.color,
    JSON.stringify(event.attendees),
    event.location,
    event.description,
    event.meetingProvider,
    event.meetingUrl,
    event.updatedAt,
    event.id
  );
}

function listFeeds() {
  return statements.listFeeds.all().map((row) => ({
    id: row.id,
    name: row.name,
    url: row.url,
    kind: row.kind,
    color: normalizeFeedColor(row.color),
    enabled: row.enabled !== 0,
    last_synced: row.last_synced || '',
    created_at: row.created_at,
  }));
}

function loadStrip(date) {
  const row = statements.getComic.get(date);
  if (!row) return null;
  try {
    const strip = safeJsonParse(row.payload, null);
    const theme = findTheme(strip.theme) || THEMES[0];
    const panels = Array.isArray(strip.panels)
      ? strip.panels.map((panel, index) => ({
          ...panelInserts(strip.setId, index),
          ...panel,
        }))
      : strip.panels;
    return {
      ...strip,
      panels,
      theme: theme.id,
      themeLabel: theme.label,
      accent: theme.accent,
      saved: true,
    };
  } catch {
    return null;
  }
}

function saveStrip(strip) {
  statements.putComic.run(
    strip.date,
    JSON.stringify(strip),
    strip.theme,
    strip.setId,
    strip.generatedAt || new Date().toISOString()
  );
}

function cleanText(value, limit) {
  return String(value == null ? '' : value)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

// A browser-generated strip is only saved when it has the exact shape the UI
// expects: a title and four panels, two before and two after.
function sanitizeStripPayload(raw, date) {
  if (!raw || typeof raw !== 'object') return null;
  const title = cleanText(raw.title, MAX_TEXT.title);
  if (!title || !Array.isArray(raw.panels) || raw.panels.length !== 4) return null;

  const panels = [];
  let before = 0;
  let after = 0;
  for (const panel of raw.panels) {
    if (!panel || typeof panel !== 'object') return null;
    const side =
      panel.side === 'before' ? 'before' : panel.side === 'after' ? 'after' : null;
    if (!side) return null;
    const panelTitle = cleanText(panel.title, MAX_TEXT.panelTitle);
    const caption = cleanText(panel.caption, MAX_TEXT.caption);
    if (!panelTitle || !caption) return null;
    const scene = SCENE_NAMES.has(panel.scene) ? panel.scene : 'coding';
    const stamp = /^\d{2}:\d{2}$/.test(String(panel.stamp || ''))
      ? panel.stamp
      : '09:00';
    const bubble = cleanText(panel.bubble, MAX_TEXT.bubble);
    const screenTag = cleanText(panel.screenTag, MAX_TEXT.screenTag);
    const sfx = cleanText(panel.sfx, MAX_TEXT.sfx);
    if (side === 'before') before += 1;
    else after += 1;
    panels.push({ side, scene, stamp, title: panelTitle, caption, bubble, screenTag, sfx });
  }
  if (before !== 2 || after !== 2) return null;

  const theme = findTheme(raw.theme) || THEMES[0];
  return {
    date,
    setId: cleanText(raw.setId, MAX_TEXT.setId) || 'generated',
    theme: theme.id,
    themeLabel: theme.label,
    accent: theme.accent,
    title,
    panels: [
      ...panels.filter((panel) => panel.side === 'before'),
      ...panels.filter((panel) => panel.side === 'after'),
    ],
    saved: true,
    generatedAt: new Date().toISOString(),
  };
}

const feedCache = new Map();
const FEED_TTL = 10 * 60 * 1000;
const FEED_MAX_BYTES = 2 * 1024 * 1024;
const FEED_TIMEOUT_MS = 8000;
const FEED_MAX_REDIRECTS = 3;

async function resolvePublicHost(hostname) {
  const host = String(hostname || '').replace(/^\[|\]$/g, '');
  if (isPrivateFeedHost(host)) {
    throw new Error('That host is not reachable from this server');
  }
  let records;
  try {
    records = await Promise.race([
      lookup(host, { all: true, verbatim: true }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('That host is not reachable from this server')), 3000)
      ),
    ]);
  } catch {
    throw new Error('That host is not reachable from this server');
  }
  if (
    !Array.isArray(records) ||
    records.length === 0 ||
    records.some((record) => isPrivateFeedHost(record.address))
  ) {
    throw new Error('That host is not reachable from this server');
  }
}

async function assertSafeFeedTarget(value, base = null) {
  let parsed;
  try {
    parsed = base ? new URL(value, base) : new URL(value);
  } catch {
    throw new Error('That does not look like a valid calendar URL');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Calendar feeds must use https://');
  }
  await resolvePublicHost(parsed.hostname);
  return parsed;
}

async function fetchFeedResponse(target) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FEED_TIMEOUT_MS);
  try {
    let next = await assertSafeFeedTarget(target);
    for (let redirects = 0; redirects <= FEED_MAX_REDIRECTS; redirects += 1) {
      const response = await fetch(next, {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'user-agent': 'HumorCalendar/1.0 (iCalendar reader)',
          accept: 'text/calendar, text/plain;q=0.9, */*;q=0.8',
        },
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location) throw new Error('Feed redirected without a location');
        next = await assertSafeFeedTarget(location, next);
        continue;
      }
      if (!response.ok) throw new Error(`Feed answered with HTTP ${response.status}`);
      return response;
    }
  } finally {
    clearTimeout(timer);
  }
  throw new Error('Feed redirected too many times');
}

async function readFeedText(response) {
  const declared = Number(response.headers.get('content-length') || 0);
  if (Number.isFinite(declared) && declared > FEED_MAX_BYTES) {
    throw new Error('Feed is larger than 2 MB');
  }
  if (!response.body) return '';
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    const bytes = Buffer.from(chunk);
    total += bytes.length;
    if (total > FEED_MAX_BYTES) {
      try {
        await response.body.cancel();
      } catch {
        // The connection is closed below even if cancel fails.
      }
      throw new Error('Feed is larger than 2 MB');
    }
    chunks.push(bytes);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function fetchFeed(feed, force) {
  const cached = feedCache.get(feed.url);
  if (!force && cached && Date.now() - cached.at < FEED_TTL) return cached;

  let entry;
  try {
    const response = await fetchFeedResponse(feed.url.replace(/^webcal:/i, 'https:'));
    const text = await readFeedText(response);
    if (!/BEGIN:VCALENDAR/i.test(text) && !/BEGIN:VEVENT/i.test(text)) {
      throw new Error('That URL did not return an iCalendar feed');
    }
    entry = { at: Date.now(), events: parseICS(text), error: '' };
    if (feed.id) statements.setFeedSynced.run(new Date(entry.at).toISOString(), feed.id);
  } catch (error) {
    entry = {
      at: Date.now(),
      events: [],
      error:
        error && error.name === 'AbortError'
          ? 'Feed timed out after 8 seconds'
          : error && error.message
            ? error.message
            : 'Could not read this feed',
    };
  }

  feedCache.set(feed.url, entry);
  return entry;
}

function isPrivateFeedHost(hostname) {
  const host = String(hostname || '')
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (host === '::' || host === '::1' || host === '0.0.0.0') return true;
  if (host.startsWith('::ffff:') || host.includes('%')) return true;
  if (/^64:ff9b:/i.test(host) || /^2002:/i.test(host)) return true;
  if (/^(fc|fd)[0-9a-f]{2}:/i.test(host) || /^fe[89ab][0-9a-f]:/i.test(host)) return true;

  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!v4) return false;
  const [a, b] = v4.slice(1).map(Number);
  if (v4.slice(1).some((part) => Number(part) > 255)) return true;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

async function normalizeFeedUrl(raw) {
  let value = String(raw || '').trim();
  if (!value) throw new Error('Paste a calendar feed URL first');
  if (/^webcal:\/\//i.test(value)) value = value.replace(/^webcal:/i, 'https:');
  if (/^http:\/\//i.test(value)) {
    throw new Error('Calendar feeds must use https://; http:// is not allowed');
  }
  return (await assertSafeFeedTarget(value)).toString();
}

function guessFeedName(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    if (/google/i.test(host)) return 'Google Calendar';
    if (/outlook|office365|live\.com/i.test(host)) return 'Outlook calendar';
    return host;
  } catch {
    return 'Calendar feed';
  }
}

function applySecurityHeaders(res) {
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "connect-src 'self' https:",
      "media-src 'self'",
      "worker-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
    ].join('; ')
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), interest-cohort=()'
  );
}

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

function readJsonBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Request body is too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(
          JSON.parse(Buffer.concat(chunks).toString('utf8'), (key, value) =>
            key === '__proto__' || key === 'constructor' || key === 'prototype'
              ? undefined
              : value
          )
        );
      } catch {
        reject(new Error('Request body must be JSON'));
      }
    });
    req.on('error', reject);
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

function serveManifest(req, res) {
  let content;
  try {
    content = fs.readFileSync(path.join(PUBLIC_DIR, 'manifest.webmanifest'));
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Manifest not found');
    return;
  }

  // Serve the manifest explicitly so static-file fallbacks and host rules
  // cannot turn a valid PWA manifest request into a 403 or HTML response.
  res.writeHead(200, {
    'content-type': 'application/manifest+json',
    'cache-control': 'no-cache',
    'content-length': content.length,
    'x-content-type-options': 'nosniff',
  });
  if (req.method === 'HEAD') return res.end();
  res.end(content);
}

async function serveStatic(pathname, req, res) {
  let relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.replace(/^\/+/, ''));
  const target = path.normalize(path.join(PUBLIC_DIR, relative));
  const insidePublic = path.relative(PUBLIC_DIR, target);
  if (insidePublic.startsWith('..') || path.isAbsolute(insidePublic)) {
    res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let stat = null;
  try {
    stat = fs.statSync(target);
  } catch {
    stat = null;
  }
  if (!stat || !stat.isFile()) {
    if (path.extname(target)) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    relative = 'index.html';
  } else {
    relative = path.relative(PUBLIC_DIR, target);
  }

  const filePath = path.join(PUBLIC_DIR, relative);
  try {
    const content = fs.readFileSync(filePath);
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'content-type': type,
      'cache-control': [
        'index.html',
        'sw.js',
        'manifest.webmanifest',
        'app.js',
        'styles.css',
        'ics.js',
        'comic-engine.js',
        'comic-deck.js',
      ].includes(path.basename(filePath))
        ? 'no-cache'
        : 'public, max-age=600',
      'content-length': content.length,
      'x-content-type-options': 'nosniff',
    });
    if (req.method === 'HEAD') return res.end();
    res.end(content);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

function headerValue(value) {
  if (Array.isArray(value)) value = value[0];
  return String(value || '').split(',')[0].trim();
}

function normalizedOrigin(value) {
  try {
    const parsed = new URL(String(value || ''));
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.origin : '';
  } catch {
    return '';
  }
}

function isSameOriginRequest(req) {
  const rawOrigin = req.headers.origin;
  if (rawOrigin === undefined || rawOrigin === '') return true;
  if (Array.isArray(rawOrigin)) return false;

  const origin = normalizedOrigin(rawOrigin);
  if (!origin) return false;

  const host = headerValue(req.headers.host);
  const forwardedHost = headerValue(req.headers['x-forwarded-host']);
  if (!host && !forwardedHost) return false;

  // Some preview proxies rewrite Host without forwarding the public hostname.
  // Sec-Fetch-Site is set by the browser and is same-origin only when the
  // request came from this app's own page.
  if (headerValue(req.headers['sec-fetch-site']) === 'same-origin') return true;

  const socketProto = req.socket && req.socket.encrypted ? 'https' : 'http';
  const forwardedProto = headerValue(req.headers['x-forwarded-proto']).toLowerCase();
  const proto = forwardedProto === 'https' || forwardedProto === 'http' ? forwardedProto : socketProto;
  const expected = new Set();

  for (const candidateHost of [forwardedHost, host]) {
    if (!candidateHost) continue;
    expected.add(normalizedOrigin(`${proto}://${candidateHost}`));
    expected.add(normalizedOrigin(`${socketProto}://${candidateHost}`));
    // Some reverse proxies set X-Forwarded-Host but omit X-Forwarded-Proto.
    if (!forwardedProto && candidateHost === forwardedHost) {
      expected.add(normalizedOrigin(`https://${candidateHost}`));
    }
  }
  expected.delete('');
  return expected.has(origin);
}

async function handleApi(req, res, url) {
  const { pathname, searchParams } = url;
  if (
    req.method !== 'GET' &&
    req.method !== 'HEAD' &&
    !isSameOriginRequest(req)
  ) {
    return json(res, 403, { error: 'Cross-origin changes are not allowed' });
  }

  if (pathname === '/api/health') {
    return json(res, 200, { ok: true, time: new Date().toISOString() });
  }

  if (pathname === '/api/settings' && req.method === 'GET') {
    return json(res, 200, { settings: readSettings() });
  }

  if (pathname === '/api/settings' && req.method === 'POST') {
    const body = await readJsonBody(req);
    if (typeof body.demo !== 'boolean') {
      return json(res, 400, { error: 'demo must be true or false' });
    }
    writeSetting('demo', body.demo ? '1' : '0');
    return json(res, 200, { settings: readSettings() });
  }

  if (pathname === '/api/reset' && req.method === 'POST') {
    const body = await readJsonBody(req);
    if (body.confirm !== true) {
      return json(res, 400, { error: 'Confirm that you want to clear all local data' });
    }
    statements.deleteAllUserEvents.run();
    statements.deleteAllFeeds.run();
    feedCache.clear();
    writeSetting('demo', '1');
    return json(res, 200, { reset: true, settings: readSettings() });
  }

  if (pathname === '/api/user-events' && req.method === 'GET') {
    return json(res, 200, {
      events: statements.listUserEvents.all().map(serializeUserEvent),
    });
  }

  if (pathname === '/api/user-events' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const event = normalizeUserEventInput(body);
    if (statements.getUserEvent.get(event.id)) {
      return json(res, 409, { error: 'That event already exists' });
    }
    insertUserEventRow(event);
    return json(res, 201, {
      event: serializeUserEvent(statements.getUserEvent.get(event.id)),
    });
  }

  const userEventMatch = /^\/api\/user-events\/([A-Za-z0-9_-]{6,100})$/.exec(pathname);
  if (userEventMatch && (req.method === 'PATCH' || req.method === 'DELETE')) {
    const id = userEventMatch[1];
    const existing = statements.getUserEvent.get(id);
    if (!existing) return json(res, 404, { error: 'Event not found' });

    if (req.method === 'DELETE') {
      statements.deleteUserEvent.run(id);
      return json(res, 200, { deleted: true, id });
    }

    const body = await readJsonBody(req);
    const event = normalizeUserEventInput(body, existing);
    updateUserEventRow(event);
    return json(res, 200, {
      event: serializeUserEvent(statements.getUserEvent.get(id)),
    });
  }

  if (pathname === '/api/feeds' && req.method === 'GET') {
    return json(res, 200, { feeds: listFeeds().map(serializeFeed), settings: readSettings() });
  }

  if (pathname === '/api/feeds' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const urlValue = await normalizeFeedUrl(body.url);
    const kind = body.kind === 'personal' ? 'personal' : 'work';
    const name = String(body.name || '').trim().slice(0, 80) || guessFeedName(urlValue);
    const color = normalizeFeedColor(body.color);

    if (statements.findFeedByUrl.get(urlValue)) {
      return json(res, 409, { error: 'That calendar is already connected' });
    }

    statements.insertFeed.run(
      name,
      urlValue,
      kind,
      color,
      '',
      new Date().toISOString()
    );
    const currentFeeds = listFeeds();
    // The first real calendar takes over from the sample agenda; the toggle
    // stays available if someone wants the demo events back.
    if (currentFeeds.length === 1 && readSettings().demo) writeSetting('demo', '0');
    const created = statements.findFeedByUrl.get(urlValue);
    const row = statements.getFeed.get(created ? created.id : 0);
    return json(res, 201, {
      feed: row ? serializeFeed(row) : null,
      feeds: currentFeeds.map(serializeFeed),
      settings: readSettings(),
    });
  }

  const feedMatch = /^\/api\/feeds\/(\d+)$/.exec(pathname);
  if (feedMatch && req.method === 'PATCH') {
    const id = Number(feedMatch[1]);
    const row = statements.getFeed.get(id);
    if (!row) return json(res, 404, { error: 'Feed not found' });
    const body = await readJsonBody(req);
    if (typeof body.enabled === 'boolean') {
      statements.setFeedEnabled.run(body.enabled ? 1 : 0, id);
    }
    if (typeof body.color === 'string') {
      statements.setFeedColor.run(normalizeFeedColor(body.color), id);
    }
    if (typeof body.name === 'string' && body.name.trim()) {
      statements.setFeedName.run(body.name.trim().slice(0, 80), id);
    }
    if (body.kind === 'personal' || body.kind === 'work') {
      statements.setFeedKind.run(body.kind, id);
    }
    return json(res, 200, {
      feed: serializeFeed(statements.getFeed.get(id)),
      feeds: listFeeds().map(serializeFeed),
      settings: readSettings(),
    });
  }

  const refreshMatch = /^\/api\/feeds\/(\d+)\/refresh$/.exec(pathname);
  if (refreshMatch && req.method === 'POST') {
    const id = Number(refreshMatch[1]);
    const row = statements.getFeed.get(id);
    if (!row) return json(res, 404, { error: 'Feed not found' });
    const entry = await fetchFeed(row, true);
    if (!entry.error) statements.setFeedSynced.run(new Date(entry.at).toISOString(), id);
    return json(res, 200, {
      refreshed: !entry.error,
      error: entry.error || '',
      syncedAt: new Date(entry.at).toISOString(),
      feed: serializeFeed(statements.getFeed.get(id)),
      feeds: listFeeds().map(serializeFeed),
    });
  }

  if (pathname.startsWith('/api/feeds/') && req.method === 'DELETE') {
    const id = Number(pathname.split('/').pop());
    if (!Number.isInteger(id) || id <= 0) return json(res, 400, { error: 'Unknown feed' });
    const row = statements.getFeed.get(id);
    if (!row) return json(res, 404, { error: 'Feed not found' });
    feedCache.delete(row.url);
    statements.deleteFeed.run(id);
    return json(res, 200, { feeds: listFeeds().map(serializeFeed) });
  }

  if (pathname === '/api/events' && req.method === 'GET') {
    const requestedFrom = searchParams.get('from') || '';
    const requestedTo = searchParams.get('to') || '';
    const from = DATE_RE.test(requestedFrom) ? requestedFrom : todayKey();
    const to = DATE_RE.test(requestedTo) ? requestedTo : from;
    const tz = searchParams.get('tz') || '';
    const refresh = searchParams.get('refresh') === '1';
    const settings = readSettings();

    const events = [];
    const sources = [];

    if (settings.demo) {
      const demo = demoEvents(from, to).map((event) => ({
        ...event,
        color: event.color || (event.kind === 'personal' ? FEED_COLORS[1] : FEED_COLORS[0]),
        calendar: event.calendar || 'Demo Schedule',
      }));
      events.push(...demo);
      sources.push({
        id: 'demo',
        name: 'Demo Schedule',
        kind: 'demo',
        status: 'ok',
        count: demo.length,
        color: FEED_COLORS[2],
        detail: 'Pre-loaded sample agenda',
      });
    }

    const feeds = listFeeds().filter((feed) => feed.enabled);
    const loaded = await Promise.all(feeds.map((feed) => fetchFeed(feed, refresh)));

    feeds.forEach((feed, index) => {
      const entry = loaded[index];
      if (entry.error) {
        sources.push({
          id: feed.id,
          name: feed.name,
          kind: feed.kind,
          status: 'error',
          count: 0,
          color: feed.color,
          lastSynced: feed.last_synced || '',
          error: entry.error,
        });
        return;
      }
      const occurrences = expandEvents(entry.events, { from, to, tz });
      for (const occurrence of occurrences) {
        events.push({
          ...occurrence,
          calendar: feed.name,
          kind: feed.kind,
          color: feed.color,
          source: 'ics',
          feedId: feed.id,
        });
      }
      sources.push({
        id: feed.id,
        name: feed.name,
        kind: feed.kind,
        status: 'ok',
        count: occurrences.length,
        color: feed.color,
        lastSynced: new Date(entry.at).toISOString(),
      });
    });

    events.sort((a, b) => {
      if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
      return a.start.localeCompare(b.start);
    });

    return json(res, 200, {
      from,
      to,
      events,
      sources,
      demo: settings.demo,
      syncedAt: new Date().toISOString(),
    });
  }

  if (pathname === '/api/strip' && req.method === 'GET') {
    const requested = searchParams.get('date') || '';
    const date = DATE_RE.test(requested) ? requested : todayKey();
    const existing = loadStrip(date);
    if (existing) return json(res, 200, { strip: existing, themes: THEMES });

    const strip = stripFromSet(dailySet(date), { date, saved: true });
    saveStrip(strip);
    return json(res, 200, { strip, themes: THEMES });
  }

  if (pathname === '/api/strip/save' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const requested = typeof body.date === 'string' ? body.date : '';
    const date = DATE_RE.test(requested) ? requested : todayKey();
    const strip = sanitizeStripPayload(body.strip, date);
    if (!strip) return json(res, 400, { error: 'That comic could not be saved' });
    saveStrip(strip);
    return json(res, 200, { strip, themes: THEMES });
  }

  if (pathname === '/api/strip' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const requested = typeof body.date === 'string' ? body.date : '';
    const date = DATE_RE.test(requested) ? requested : todayKey();
    const theme = findTheme(body.theme) ? body.theme : null;
    const exclude = typeof body.exclude === 'string' ? body.exclude : null;
    const persist = body.persist !== false;

    const strip = stripFromSet(randomSet({ theme, exclude }), { date, saved: persist });
    if (persist) saveStrip(strip);
    return json(res, 200, { strip, themes: THEMES });
  }

  return json(res, 404, { error: 'Unknown API route' });
}

const server = http.createServer(async (req, res) => {
  applySecurityHeaders(res);
  let url;
  try {
    url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  } catch {
    return json(res, 400, { error: 'Bad request' });
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { allow: 'GET, POST, DELETE, HEAD' });
    return res.end();
  }

  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return json(res, 405, { error: 'Method not allowed' });
    }
    if (url.pathname === '/manifest.webmanifest' || url.pathname === '/manifest.json') {
      serveManifest(req, res);
      return;
    }
    await serveStatic(url.pathname, req, res);
  } catch (error) {
    const message = error && error.message ? error.message : 'Something went wrong';
    if (!res.headersSent) json(res, 400, { error: message });
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Morning Standup running at http://${HOST}:${PORT}`);
});
