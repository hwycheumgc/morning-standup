// IndexedDB storage for the fully client-side Morning Standup PWA.
//
// This module replaces the v1.0.2 Node/SQLite server: every record lives in
// the browser, survives sleep/lock/reboot through persistent storage, and is
// migrated from the old localStorage keys on first boot. No network calls and
// no dependencies.

export const DB_NAME = 'morning-standup-v2';
export const DB_VERSION = 1;
export const SCHEMA_VERSION = 2;

export const STORES = ['user_events', 'local_calendars', 'feeds', 'comics', 'settings'];

const LEGACY_KEYS = {
  userEvents: 'morning-standup.user-events.v1',
  localCalendars: 'morning-standup.local-calendars.v1',
  schedule: 'morning-standup.schedule.v1',
};

const FEED_COLORS = ['#2f5474', '#476237', '#8a6212', '#b23a22', '#6b4a8a', '#1f6f68'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_USER_EVENTS = 500;
const MAX_LOCAL_ICS = 2 * 1024 * 1024;

let dbPromise = null;
let persistencePromise = null;

/* ---------- connection ---------- */

function openDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('This browser does not support IndexedDB.'));
      return;
    }
    let request;
    try {
      request = window.indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(error);
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('user_events')) {
        const events = db.createObjectStore('user_events', { keyPath: 'id' });
        events.createIndex('date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains('local_calendars')) {
        db.createObjectStore('local_calendars', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('feeds')) {
        const feeds = db.createObjectStore('feeds', { keyPath: 'id' });
        feeds.createIndex('url', 'url', { unique: true });
      }
      if (!db.objectStoreNames.contains('comics')) {
        db.createObjectStore('comics', { keyPath: 'date' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      // A newer tab upgrading the schema must not keep this connection open.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () =>
      reject(request.error || new Error('Could not open the local database.'));
    request.onblocked = () =>
      reject(
        new Error(
          'Another Morning Standup tab is holding an old database open. Close the other tabs and reload.'
        )
      );
  });
  return dbPromise;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Local storage request failed.'));
  });
}

async function getAll(store) {
  const db = await openDatabase();
  return requestResult(db.transaction(store, 'readonly').objectStore(store).getAll());
}

async function getOne(store, key) {
  const db = await openDatabase();
  return requestResult(db.transaction(store, 'readonly').objectStore(store).get(key));
}

async function putOne(store, value) {
  const db = await openDatabase();
  const transaction = db.transaction(store, 'readwrite');
  transaction.objectStore(store).put(value);
  await new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error || new Error('Could not save to local storage.'));
    transaction.onabort = () =>
      reject(transaction.error || new Error('Saving to local storage was cancelled.'));
  });
  void requestPersistence();
  return value;
}

async function deleteOne(store, key) {
  const db = await openDatabase();
  const transaction = db.transaction(store, 'readwrite');
  transaction.objectStore(store).delete(key);
  await new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error || new Error('Could not delete from local storage.'));
    transaction.onabort = () =>
      reject(transaction.error || new Error('Deleting from local storage was cancelled.'));
  });
}

async function clearStore(store) {
  const db = await openDatabase();
  const transaction = db.transaction(store, 'readwrite');
  transaction.objectStore(store).clear();
  await new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error || new Error('Could not clear local storage.'));
  });
}

/* ---------- persistent storage ---------- */

/**
 * Ask the browser to keep this origin's data across sleep, lock and reboot.
 * Chrome/Edge/Android may grant silently after engagement; Safari on iOS
 * currently reports "denied" unless the app is installed to the Home Screen.
 */
export function requestPersistence() {
  if (persistencePromise) return persistencePromise;
  persistencePromise = (async () => {
    try {
      if (!navigator.storage || typeof navigator.storage.persist !== 'function') {
        return 'unsupported';
      }
      if (
        typeof navigator.storage.persisted === 'function' &&
        (await navigator.storage.persisted())
      ) {
        return 'granted';
      }
      return (await navigator.storage.persist()) ? 'granted' : 'denied';
    } catch {
      return 'unsupported';
    }
  })();
  return persistencePromise;
}

export async function storageEstimate() {
  try {
    if (!navigator.storage || typeof navigator.storage.estimate !== 'function') return null;
    return await navigator.storage.estimate();
  } catch {
    return null;
  }
}

/* ---------- settings ---------- */

export async function getSetting(key) {
  const row = await getOne('settings', key);
  return row ? row.value : undefined;
}

export async function putSetting(key, value) {
  await putOne('settings', { key, value });
  return value;
}

export async function getSettings() {
  const rows = await getAll('settings');
  const settings = {};
  for (const row of rows) settings[row.key] = row.value;
  return settings;
}

/* ---------- user events ---------- */

export async function listUserEvents() {
  const rows = await getAll('user_events');
  return rows
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.start || '').localeCompare(String(b.start || '')))
    .slice(0, MAX_USER_EVENTS);
}

export async function getUserEvent(id) {
  return getOne('user_events', id);
}

export async function putUserEvent(event) {
  return putOne('user_events', event);
}

export async function deleteUserEvent(id) {
  return deleteOne('user_events', id);
}

export async function clearUserEvents() {
  return clearStore('user_events');
}

export async function replaceUserEvents(list) {
  await clearStore('user_events');
  for (const event of list.slice(0, MAX_USER_EVENTS)) await putOne('user_events', event);
}

/* ---------- uploaded .ics calendars ---------- */

export async function listLocalCalendars() {
  return getAll('local_calendars');
}

export async function putLocalCalendar(calendar) {
  return putOne('local_calendars', calendar);
}

export async function deleteLocalCalendar(id) {
  return deleteOne('local_calendars', id);
}

export async function replaceLocalCalendars(list) {
  await clearStore('local_calendars');
  for (const calendar of list) await putOne('local_calendars', calendar);
}

/* ---------- connected feeds ---------- */

export async function listFeeds() {
  const rows = await getAll('feeds');
  return rows.sort((a, b) => String(a.addedAt || '').localeCompare(String(b.addedAt || '')));
}

export async function getFeed(id) {
  return getOne('feeds', id);
}

export async function findFeedByUrl(url) {
  const target = String(url || '').trim();
  if (!target) return null;
  const rows = await getAll('feeds');
  return rows.find((feed) => feed.url === target) || null;
}

export async function putFeed(feed) {
  return putOne('feeds', feed);
}

export async function deleteFeed(id) {
  return deleteOne('feeds', id);
}

export async function clearFeeds() {
  return clearStore('feeds');
}

/* ---------- comics ---------- */

export async function getComic(date) {
  return getOne('comics', date);
}

export async function putComic(comic) {
  return putOne('comics', comic);
}

export async function getAllComics() {
  return getAll('comics');
}

/* ---------- backup ---------- */

export async function exportBackup() {
  const [settings, userEvents, localCalendars, feeds, comics] = await Promise.all([
    getSettings(),
    listUserEvents(),
    listLocalCalendars(),
    listFeeds(),
    getAllComics(),
  ]);
  return {
    app: 'morning-standup',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    settings,
    userEvents,
    localCalendars,
    feeds,
    comics,
  };
}

function cleanText(value, limit) {
  return String(value == null ? '' : value)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

function normalizeColor(value) {
  const color = String(value || '').toLowerCase();
  return FEED_COLORS.includes(color) ? color : FEED_COLORS[0];
}

function cleanAttendees(value) {
  const list = Array.isArray(value) ? value : [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const raw = typeof item === 'string' ? item : item && typeof item === 'object' ? item.email : '';
    const email = String(raw || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
    if (out.length >= 50) break;
  }
  return out;
}

// A tolerant normalizer for imported/migrated events. The app re-normalizes
// everything it reads, so this only has to keep valid records usable.
function normalizeImportedEvent(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const date = DATE_RE.test(String(raw.date || '')) ? raw.date : '';
  const title = cleanText(raw.title || raw.summary, 120);
  if (!date || !title) return null;
  const allDay = Boolean(raw.allDay || raw.all_day);
  const category = cleanText(raw.category || raw.calendar || 'Work', 40) || 'Work';
  const startClock = /^\d{2}:\d{2}$/.test(String(raw.startTime || ''))
    ? raw.startTime
    : String(raw.start || '').includes('T')
      ? String(raw.start).slice(11, 16)
      : allDay
        ? '00:00'
        : '09:00';
  const endClock = /^\d{2}:\d{2}$/.test(String(raw.endTime || ''))
    ? raw.endTime
    : String(raw.end || '').includes('T')
      ? String(raw.end).slice(11, 16)
      : allDay
        ? '23:59'
        : '10:00';
  const now = new Date().toISOString();
  return {
    id: cleanText(raw.id, 100) || `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title,
    date,
    endDate:
      DATE_RE.test(String(raw.endDate || raw.end_date || '')) && String(raw.endDate || raw.end_date) > date
        ? String(raw.endDate || raw.end_date)
        : allDay
          ? nextDay(date)
          : date,
    start: allDay ? date : `${date}T${startClock}:00`,
    end: allDay ? DATE_RE.test(String(raw.endDate || '')) ? String(raw.endDate) : nextDay(date) : `${date}T${endClock}:00`,
    startTime: allDay ? '00:00' : startClock,
    endTime: allDay ? '23:59' : endClock,
    allDay,
    task: Boolean(raw.task),
    category,
    kind: /personal/i.test(category) ? 'personal' : 'work',
    color: normalizeColor(raw.color),
    attendees: cleanAttendees(raw.attendees),
    location: cleanText(raw.location, 200),
    description: String(raw.description || raw.notes || '').trim().slice(0, 8000),
    meetingProvider: cleanText(raw.meetingProvider, 20) || 'none',
    meetingUrl: /^https:\/\//i.test(String(raw.meetingUrl || '')) ? String(raw.meetingUrl) : '',
    meetingLinks: Array.isArray(raw.meetingLinks) ? raw.meetingLinks : [],
    source: 'user',
    feedId: 'user',
    calendar: category,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : now,
  };
}

function nextDay(key) {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function normalizeBackupPayload(raw) {
  if (Array.isArray(raw)) return { version: 1, settings: {}, userEvents: raw };
  if (!raw || typeof raw !== 'object') {
    throw new Error('That file is not a Morning Standup backup.');
  }
  const looksLikeV2 = raw.app === 'morning-standup';
  const userEvents =
    raw.userEvents || raw.user_events || raw.events || raw['user-events'] || [];
  const localCalendars = raw.localCalendars || raw.local_calendars || raw.calendars || [];
  const feeds = raw.feeds || [];
  const comics = raw.comics || [];
  const hasAny =
    Array.isArray(userEvents) ||
    Array.isArray(localCalendars) ||
    Array.isArray(feeds) ||
    Array.isArray(comics);
  if (!looksLikeV2 && !hasAny) {
    throw new Error('That file is not a Morning Standup backup.');
  }
  return {
    version: Number(raw.schemaVersion) || (looksLikeV2 ? SCHEMA_VERSION : 1),
    settings: raw.settings && typeof raw.settings === 'object' ? raw.settings : {},
    userEvents: Array.isArray(userEvents) ? userEvents : [],
    localCalendars: Array.isArray(localCalendars) ? localCalendars : [],
    feeds: Array.isArray(feeds) ? feeds : [],
    comics: Array.isArray(comics) ? comics : [],
  };
}

function sameText(a, b) {
  return String(a || '').trim() === String(b || '').trim();
}

/**
 * Merge a v2 backup or a legacy v1.0.2 export into IndexedDB.
 * Nothing is deleted; newer user events win and feeds dedupe by URL.
 */
export async function importBackup(raw) {
  const payload = normalizeBackupPayload(raw);
  const summary = {
    detectedVersion: payload.version,
    settings: 0,
    userEvents: { added: 0, updated: 0, skipped: 0 },
    localCalendars: { added: 0, skipped: 0 },
    feeds: { added: 0, updated: 0, skipped: 0 },
    comics: { added: 0, updated: 0, skipped: 0 },
  };

  const protectedKeys = new Set(['schemaVersion', 'migratedFromV1', 'migratedAt']);
  for (const [key, value] of Object.entries(payload.settings)) {
    if (protectedKeys.has(key)) continue;
    if (value !== null && typeof value === 'object') continue;
    await putSetting(key, value);
    summary.settings += 1;
  }

  const existingEvents = await getAll('user_events');
  const eventsById = new Map(existingEvents.map((event) => [event.id, event]));
  for (const rawEvent of payload.userEvents) {
    const event = normalizeImportedEvent(rawEvent);
    if (!event) {
      summary.userEvents.skipped += 1;
      continue;
    }
    const current = eventsById.get(event.id);
    if (!current) {
      eventsById.set(event.id, event);
      await putOne('user_events', event);
      summary.userEvents.added += 1;
      continue;
    }
    if (String(event.updatedAt) > String(current.updatedAt || '')) {
      eventsById.set(event.id, event);
      await putOne('user_events', event);
      summary.userEvents.updated += 1;
    } else {
      summary.userEvents.skipped += 1;
    }
  }

  const existingCalendars = await getAll('local_calendars');
  const calendarKeys = new Set(
    existingCalendars.map((calendar) => `${calendar.id}\u0000${calendar.name}\u0000${calendar.text}`)
  );
  for (const rawCalendar of payload.localCalendars) {
    if (!rawCalendar || typeof rawCalendar !== 'object') {
      summary.localCalendars.skipped += 1;
      continue;
    }
    const text = String(rawCalendar.text || '');
    if (!/BEGIN:(VCALENDAR|VEVENT)/i.test(text) || text.length > MAX_LOCAL_ICS) {
      summary.localCalendars.skipped += 1;
      continue;
    }
    const calendar = {
      id: cleanText(rawCalendar.id, 80) || `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanText(rawCalendar.name, 80) || 'Uploaded calendar',
      kind: rawCalendar.kind === 'personal' ? 'personal' : 'work',
      color: normalizeColor(rawCalendar.color),
      enabled: rawCalendar.enabled !== false,
      text,
      addedAt:
        typeof rawCalendar.addedAt === 'string' && rawCalendar.addedAt
          ? rawCalendar.addedAt
          : new Date().toISOString(),
    };
    const key = `${calendar.id}\u0000${calendar.name}\u0000${calendar.text}`;
    if (calendarKeys.has(key)) {
      summary.localCalendars.skipped += 1;
      continue;
    }
    calendarKeys.add(key);
    await putOne('local_calendars', calendar);
    summary.localCalendars.added += 1;
  }

  const existingFeeds = await getAll('feeds');
  const feedsByUrl = new Map(existingFeeds.map((feed) => [feed.url, feed]));
  for (const rawFeed of payload.feeds) {
    if (!rawFeed || typeof rawFeed !== 'object') {
      summary.feeds.skipped += 1;
      continue;
    }
    let url;
    try {
      url = new URL(String(rawFeed.url || '')).toString();
    } catch {
      summary.feeds.skipped += 1;
      continue;
    }
    if (!/^https:/i.test(url)) {
      summary.feeds.skipped += 1;
      continue;
    }
    const current = feedsByUrl.get(url) || (await findFeedByUrl(url));
    let feedId = current && current.id ? current.id : cleanText(rawFeed.id, 60);
    // A legacy id may already belong to a different URL; never overwrite it.
    const idOwner = existingFeeds.find((feed) => feed.id === feedId);
    if (!current && idOwner && idOwner.url !== url) feedId = '';
    const feed = {
      id: feedId || `feed-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanText(rawFeed.name, 80) || 'Calendar feed',
      url,
      kind: rawFeed.kind === 'personal' ? 'personal' : 'work',
      color: normalizeColor(rawFeed.color),
      enabled: rawFeed.enabled !== false,
      lastSynced: typeof rawFeed.lastSynced === 'string' ? rawFeed.lastSynced : '',
      cachedIcs:
        typeof rawFeed.cachedIcs === 'string' && /BEGIN:(VCALENDAR|VEVENT)/i.test(rawFeed.cachedIcs)
          ? rawFeed.cachedIcs.slice(0, MAX_LOCAL_ICS)
          : current
            ? current.cachedIcs || ''
            : '',
      addedAt:
        typeof rawFeed.addedAt === 'string' && rawFeed.addedAt
          ? rawFeed.addedAt
          : new Date().toISOString(),
    };
    await putOne('feeds', feed);
    feedsByUrl.set(url, feed);
    if (current) summary.feeds.updated += 1;
    else summary.feeds.added += 1;
  }

  for (const rawComic of payload.comics) {
    if (!rawComic || typeof rawComic !== 'object') {
      summary.comics.skipped += 1;
      continue;
    }
    const date = DATE_RE.test(String(rawComic.date || '')) ? rawComic.date : '';
    const payloadStrip = rawComic.payload && typeof rawComic.payload === 'object' ? rawComic.payload : null;
    if (!date || !payloadStrip || !Array.isArray(payloadStrip.panels)) {
      summary.comics.skipped += 1;
      continue;
    }
    const current = await getComic(date);
    const comic = {
      date,
      payload: payloadStrip,
      theme: cleanText(rawComic.theme || payloadStrip.theme, 60),
      setId: cleanText(rawComic.setId || payloadStrip.setId, 60),
      createdAt:
        typeof rawComic.createdAt === 'string' && rawComic.createdAt
          ? rawComic.createdAt
          : new Date().toISOString(),
    };
    if (current && String(current.createdAt) > String(comic.createdAt)) {
      summary.comics.skipped += 1;
      continue;
    }
    await putOne('comics', comic);
    if (current) summary.comics.updated += 1;
    else summary.comics.added += 1;
  }

  await putSetting('schemaVersion', SCHEMA_VERSION);
  return summary;
}

/* ---------- v1.0.2 migration ---------- */

function readLegacy(key) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function migrationReport() {
  return {
    migratedFromV1: (await getSetting('migratedFromV1')) === true,
    migratedAt: (await getSetting('migratedAt')) || '',
    schemaVersion: (await getSetting('schemaVersion')) || 0,
  };
}

/**
 * Copy the v1.0.2 localStorage data into IndexedDB once. The legacy keys are
 * left in place (non-destructive); a flag prevents repeat work.
 */
export async function migrateFromV1() {
  if ((await getSetting('migratedFromV1')) === true) {
    return { migrated: false, already: true, userEvents: 0, localCalendars: 0, scheduleEvents: 0 };
  }

  const report = { migrated: false, already: false, userEvents: 0, localCalendars: 0, scheduleEvents: 0 };

  const legacyEvents = readLegacy(LEGACY_KEYS.userEvents);
  if (Array.isArray(legacyEvents)) {
    const existing = await getAll('user_events');
    const byId = new Map(existing.map((event) => [event.id, event]));
    for (const rawEvent of legacyEvents) {
      const event = normalizeImportedEvent(rawEvent);
      if (!event) continue;
      const current = byId.get(event.id);
      if (current && String(current.updatedAt) >= String(event.updatedAt)) continue;
      await putOne('user_events', event);
      byId.set(event.id, event);
      report.userEvents += 1;
    }
  }

  const legacyCalendars = readLegacy(LEGACY_KEYS.localCalendars);
  if (Array.isArray(legacyCalendars)) {
    const existing = await getAll('local_calendars');
    const keys = new Set(existing.map((calendar) => `${calendar.name}\u0000${calendar.text}`));
    for (const rawCalendar of legacyCalendars) {
      if (!rawCalendar || typeof rawCalendar !== 'object') continue;
      const text = String(rawCalendar.text || '');
      if (!/BEGIN:(VCALENDAR|VEVENT)/i.test(text) || text.length > MAX_LOCAL_ICS) continue;
      const key = `${rawCalendar.name}\u0000${text}`;
      if (keys.has(key)) continue;
      keys.add(key);
      await putOne('local_calendars', {
        id: cleanText(rawCalendar.id, 80) || `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: cleanText(rawCalendar.name, 80) || 'Uploaded calendar',
        kind: rawCalendar.kind === 'personal' ? 'personal' : 'work',
        color: normalizeColor(rawCalendar.color),
        enabled: rawCalendar.enabled !== false,
        text,
        addedAt:
          typeof rawCalendar.addedAt === 'string' && rawCalendar.addedAt
            ? rawCalendar.addedAt
            : new Date().toISOString(),
      });
      report.localCalendars += 1;
    }
  }

  // The v1 schedule cache already lost its feed URLs (they were stripped for
  // privacy), so it cannot be rebuilt into feed records. Keep the snapshot
  // verbatim instead of dropping it.
  const legacySchedule = readLegacy(LEGACY_KEYS.schedule);
  if (legacySchedule && Array.isArray(legacySchedule.events)) {
    report.scheduleEvents = legacySchedule.events.length;
    await putSetting('legacySchedule', {
      at: typeof legacySchedule.at === 'string' ? legacySchedule.at : '',
      from: typeof legacySchedule.from === 'string' ? legacySchedule.from : '',
      to: typeof legacySchedule.to === 'string' ? legacySchedule.to : '',
      events: legacySchedule.events.slice(0, 1500),
      sources: Array.isArray(legacySchedule.sources) ? legacySchedule.sources.slice(0, 40) : [],
      demo: Boolean(legacySchedule.demo),
      feeds: Array.isArray(legacySchedule.feeds) ? legacySchedule.feeds.slice(0, 40) : [],
    });
  }

  await putSetting('migratedFromV1', true);
  await putSetting('migratedAt', new Date().toISOString());
  report.migrated = true;
  return report;
}

/* ---------- lifecycle ---------- */

export async function initDatabase() {
  await openDatabase();
  const persisted = await requestPersistence();
  const migration = await migrateFromV1();
  const settings = await getSettings();
  const demo = typeof settings.demo === 'boolean' ? settings.demo : true;
  if (typeof settings.demo !== 'boolean') await putSetting('demo', demo);
  await putSetting('schemaVersion', SCHEMA_VERSION);
  return { persisted, migration, demo };
}

/** Wipe every app store (used by "Clear All Local App Data"). */
export async function resetAll() {
  for (const store of STORES) await clearStore(store);
  await putSetting('schemaVersion', SCHEMA_VERSION);
  await putSetting('migratedFromV1', true);
  await putSetting('demo', true);
  return { reset: true };
}

// A tiny helper the UI uses to mirror its in-memory list without changing the
// single-record helpers.
export async function replaceAllLocalCalendars(list) {
  return replaceLocalCalendars(list);
}
