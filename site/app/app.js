import { THEMES, findTheme, dailySet, randomSet, stripFromSet } from './comic-deck.js';
import { parseICS, expandEvents, extractMeetingLinks } from './ics.js';
import { demoEvents } from './demo.js';
import {
  SCENES,
  sceneSvg,
  readEnginePrefs,
  writeEnginePrefs,
  engineLabel,
  onDeviceAvailability,
  generateStrip as generateLocalStrip,
} from './comic-engine.js';
import {
  SCHEMA_VERSION,
  initDatabase,
  getSetting,
  putSetting,
  getSettings,
  listUserEvents,
  getUserEvent,
  putUserEvent,
  deleteUserEvent as deleteUserEventRecord,
  listLocalCalendars,
  replaceLocalCalendars,
  listFeeds,
  getFeed,
  findFeedByUrl,
  putFeed,
  deleteFeed,
  getComic,
  putComic,
  resetAll,
  exportBackup,
  importBackup,
  requestPersistence,
} from './db.js';

const HOUR_START = 7;
const HOUR_END = 20;
const HOUR_PX = 72;

const FEED_COLORS = ['#2f5474', '#476237', '#8a6212', '#b23a22', '#6b4a8a', '#1f6f68'];
const SCHEDULE_KEY = 'morning-standup.schedule.v1';
const LOCAL_CALENDARS_KEY = 'morning-standup.local-calendars.v1';
const USER_EVENTS_KEY = 'morning-standup.user-events.v1';
const RECENT_ATTENDEES_KEY = 'morning-standup.recent-attendees.v1';
const MEETING_DEFAULTS_KEY = 'morning-standup.meeting-defaults.v1';
const CALENDAR_PREFS_KEY = 'morning-standup.calendar-prefs.v1';
const REMINDER_PREFS_KEY = 'morning-standup.reminder-prefs.v1';
const REMINDER_FIRED_KEY = 'morning-standup.reminder-fired.v1';
const CLEAR_PENDING_KEY = 'morning-standup.clear-pending.v1';
const REMINDER_LEADS = [5, 10, 15, 30];
const DEFAULT_REMINDER_LEAD = 10;
const MAX_LOCAL_ICS = 2 * 1024 * 1024;
const MAX_USER_EVENTS = 500;

const EVENT_PROVIDERS = {
  none: '',
  google: 'Google Meet',
  teams: 'Microsoft Teams',
  zoom: 'Zoom',
  webex: 'Webex',
  goto: 'GoTo Meeting',
  custom: 'Custom link',
};

const DEFAULT_PROVIDERS = ['google', 'teams', 'zoom', 'webex', 'goto'];
const PROVIDER_SHORT_LABELS = {
  google: 'Google Meet',
  teams: 'Teams',
  zoom: 'Zoom',
  webex: 'Webex',
  goto: 'GoTo',
  custom: 'Custom link',
};
const PROVIDER_OPEN_URLS = {
  google: 'https://meet.google.com/',
  teams: 'https://teams.microsoft.com/',
  zoom: 'https://zoom.us/',
  webex: 'https://www.webex.com/',
  goto: 'https://meet.goto.com/',
};

const VIDEO_PLATFORMS = new Set(
  ['Google Meet', 'Microsoft Teams', 'Zoom', 'Webex', 'GoTo Meeting', 'Whereby', 'Jitsi Meet', 'Discord'].map(
    (label) => label.toLowerCase()
  )
);

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const el = (id) => document.getElementById(id);

const els = {
  segs: Array.from(document.querySelectorAll('.seg')),
  prev: el('prev-date'),
  next: el('next-date'),
  today: el('today'),
  range: el('range-label'),
  comic: el('comic-section'),
  comicDate: el('comic-date'),
  stripTitle: el('strip-title'),
  comicGrid: el('comic-grid'),
  comicStatus: el('comic-status'),
  generate: el('generate-strip'),
  shuffle: el('shuffle-strip'),
  themeRow: el('theme-row'),
  agendaEyebrow: el('agenda-eyebrow'),
  agendaTitle: el('agenda-title'),
  agendaSummary: el('agenda-summary'),
  demoNotice: el('demo-notice'),
  demoOff: el('demo-off-btn'),
  loadError: el('load-error'),
  sourceStrip: el('source-strip'),
  dayPanel: el('day-panel'),
  dayAgenda: el('day-agenda'),
  weekPanel: el('week-panel'),
  weekGrid: el('week-grid'),
  monthPanel: el('month-panel'),
  monthGrid: el('month-grid'),
  monthWeekdays: el('month-weekdays'),
  connect: el('connect-btn'),
  remindersBtn: el('reminders-btn'),
  reminderIndicator: el('reminder-indicator'),
  upNext: el('up-next'),
  upNextTime: el('up-next-time'),
  upNextTitle: el('up-next-title'),
  upNextOpen: el('up-next-open'),
  newEventBtn: el('new-event-btn'),
  calendarBtn: el('calendar-btn'),
  calendarCount: el('calendar-count'),
  dialog: el('calendar-dialog'),
  providerTabs: Array.from(document.querySelectorAll('[role="tab"][data-provider]')),
  providerPanels: Array.from(document.querySelectorAll('.provider-panel')),
  feedForm: el('feed-form'),
  feedName: el('feed-name'),
  feedUrl: el('feed-url'),
  feedUrlField: el('feed-url-field'),
  feedFileField: el('feed-file-field'),
  feedSubmit: el('feed-submit'),
  icsFile: el('ics-file'),
  feedColorRow: el('feed-color-row'),
  feedKind: el('feed-kind'),
  feedError: el('feed-error'),
  feedFormStatus: el('feed-form-status'),
  feedActionStatus: el('feed-action-status'),
  feedList: el('feed-list'),
  feedSyncNote: el('feed-sync-note'),
  feedIssues: el('feed-issues'),
  backupExport: el('export-backup'),
  backupImport: el('import-backup'),
  backupFile: el('import-backup-file'),
  backupStatus: el('backup-status'),
  corsProxy: el('cors-proxy-url'),
  corsProxySave: el('cors-proxy-save'),
  corsProxyClear: el('cors-proxy-clear'),
  corsProxyStatus: el('cors-proxy-status'),
  clearAllData: el('clear-all-data'),
  clearDataStatus: el('clear-data-status'),
  demoToggle: el('demo-toggle'),
  refreshFeeds: el('refresh-feeds'),
  lastSynced: el('last-synced'),
  eventDialog: el('event-dialog'),
  eventDialogEyebrow: el('event-dialog-eyebrow'),
  eventDialogTitle: el('event-dialog-title'),
  eventDialogClose: el('event-dialog-close'),
  eventFacts: el('event-facts'),
  eventLocationWrap: el('event-location-wrap'),
  eventLocation: el('event-location'),
  eventLinksWrap: el('event-links-wrap'),
  eventLinksTitle: el('event-links-title'),
  eventLinks: el('event-links'),
  eventCopyStatus: el('event-copy-status'),
  eventNotesWrap: el('event-notes-wrap'),
  eventNotes: el('event-notes'),
  eventUserActions: el('event-user-actions'),
  eventEdit: el('event-edit'),
  eventDownload: el('event-download'),
  eventDelete: el('event-delete'),
  eventFormDialog: el('event-form-dialog'),
  eventForm: el('event-form'),
  eventFormEyebrow: el('event-form-eyebrow'),
  eventFormTitle: el('event-form-title'),
  eventFormClose: el('event-form-close'),
  eventFormTitleInput: el('event-form-title-input'),
  eventFormDate: el('event-form-date'),
  eventFormStart: el('event-form-start'),
  eventFormEnd: el('event-form-end'),
  eventFormAllDay: el('event-form-all-day'),
  eventFormTask: el('event-form-task'),
  eventFormCategory: el('event-form-category'),
  eventFormAttendees: el('event-form-attendees'),
  eventFormAttendeeInput: el('event-form-attendee-input'),
  eventFormAttendeeAdd: el('event-form-attendee-add'),
  eventFormRecentWrap: el('event-form-recent-wrap'),
  eventFormRecent: el('event-form-recent'),
  eventFormLocation: el('event-form-location'),
  eventFormNotes: el('event-form-notes'),
  eventFormProvider: el('event-form-provider'),
  eventFormMeetingUrl: el('event-form-meeting-url'),
  eventFormMeetingHint: el('event-form-meeting-hint'),
  eventFormProviderStatus: el('event-form-provider-status'),
  eventFormMeetingBadge: el('event-form-meeting-badge'),
  eventFormTestLink: el('event-form-test-link'),
  eventFormOpenProvider: el('event-form-open-provider'),
  eventFormSaveDefaultWrap: el('event-form-save-default-wrap'),
  eventFormSaveDefault: el('event-form-save-default'),
  meetingDefaultFields: {
    google: el('meeting-default-google'),
    teams: el('meeting-default-teams'),
    zoom: el('meeting-default-zoom'),
    webex: el('meeting-default-webex'),
    goto: el('meeting-default-goto'),
  },
  meetingDefaultsSave: el('meeting-defaults-save'),
  meetingDefaultsStatus: el('meeting-defaults-status'),
  eventFormError: el('event-form-error'),
  eventFormCancel: el('event-form-cancel'),
  eventFormSave: el('event-form-save'),
  reminderDialog: el('reminders-dialog'),
  reminderClose: el('reminders-close'),
  reminderStatus: el('reminder-status'),
  reminderEnable: el('enable-notifications'),
  reminderTest: el('test-notification'),
  reminderDisable: el('disable-reminders'),
  reminderLead: el('reminder-lead'),
  reminderActionStatus: el('reminder-action-status'),
  reminderSupportNote: el('reminder-support-note'),
  installBtn: el('install-btn'),
  installPopover: el('install-popover'),
  installTabs: Array.from(document.querySelectorAll('[data-install-path]')),
  installPanelDesktop: el('install-panel-desktop'),
  installPanelMobile: el('install-panel-mobile'),
  installDesktopSteps: el('install-steps-desktop'),
  installMobileSteps: el('install-steps-mobile'),
  installDesktopHint: el('install-desktop-hint'),
  installMobileHint: el('install-mobile-hint'),
  installDesktopBtn: el('install-desktop-btn'),
  installMobileBtn: el('install-mobile-btn'),
  installDetected: el('install-detected'),
  installBackup: el('install-backup'),
  installBanner: el('install-banner'),
  installBannerOpen: el('install-banner-open'),
  installBannerDismiss: el('install-banner-dismiss'),
  standaloneBadge: el('standalone-badge'),
  installPopoverClose: el('install-popover-close'),
  engineBtn: el('engine-btn'),
  engineLabel: el('engine-label'),
  enginePopover: el('engine-popover'),
  engineMode: el('engine-mode'),
  engineApi: el('engine-api'),
  engineBase: el('engine-base'),
  engineModel: el('engine-model'),
  engineKey: el('engine-key'),
  engineSave: el('engine-save'),
  engineClear: el('engine-clear'),
  engineClose: el('engine-close'),
  engineError: el('engine-error'),
  offlineBadge: el('offline-ready'),
  announcer: el('comic-announcer'),
  toast: el('toast'),
};

const state = {
  view: 'day',
  date: todayKey(),
  strip: null,
  themes: THEMES,
  activeTheme: null,
  comicNote: '',
  enginePrefs: readEnginePrefs(),
  deviceAvailable: false,
  events: [],
  sources: [],
  demo: true,
  feeds: [],
  localCalendars: readLocalCalendars(),
  userEvents: readUserEvents(),
  eventsLoaded: false,
  loadError: '',
  lastSynced: '',
  offline: false,
  eventDialogKey: null,
  reminderPrefs: readReminderPrefs(),
  feedIssues: [],
  storagePersisted: 'unknown',
  migrationNote: '',
};

/* ---------- date helpers ---------- */

function pad(value) {
  return String(value).padStart(2, '0');
}

function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function parseKey(key) {
  const [year, month, day] = String(key).split('-').map(Number);
  return new Date(year, month - 1, day);
}

function keyOf(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDays(key, amount) {
  const date = parseKey(key);
  date.setDate(date.getDate() + amount);
  return keyOf(date);
}

function addMonths(key, amount) {
  const date = parseKey(key);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + amount);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return keyOf(date);
}

function startOfWeek(key) {
  const date = parseKey(key);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return keyOf(date);
}

function startOfMonth(key) {
  const date = parseKey(key);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-01`;
}

function endOfMonth(key) {
  const date = parseKey(key);
  return keyOf(new Date(date.getFullYear(), date.getMonth() + 1, 0));
}

function isToday(key) {
  return key === todayKey();
}

function longDate(key) {
  const date = parseKey(key);
  return `${WEEKDAY_NAMES[(date.getDay() + 6) % 7]}, ${date.getDate()} ${
    MONTHS[date.getMonth()]
  } ${date.getFullYear()}`;
}

function dayRangeLabel(key) {
  const date = parseKey(key);
  return `${WEEKDAY_SHORT[(date.getDay() + 6) % 7]} ${date.getDate()} ${
    MONTHS[date.getMonth()].slice(0, 3)
  } ${date.getFullYear()}`;
}

function weekRangeLabel(key) {
  const monday = parseKey(startOfWeek(key));
  const friday = parseKey(addDays(startOfWeek(key), 4));
  const sameMonth = monday.getMonth() === friday.getMonth();
  if (sameMonth) {
    return `${monday.getDate()} – ${friday.getDate()} ${MONTHS[monday.getMonth()]} ${monday.getFullYear()}`;
  }
  return `${monday.getDate()} ${MONTHS[monday.getMonth()].slice(0, 3)} – ${friday.getDate()} ${
    MONTHS[friday.getMonth()].slice(0, 3)
  } ${friday.getFullYear()}`;
}

function monthLabel(key) {
  const date = parseKey(key);
  return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function rangeLabel() {
  if (state.view === 'day') return dayRangeLabel(state.date);
  if (state.view === 'week') return weekRangeLabel(state.date);
  return monthLabel(state.date);
}

function shortDate(key) {
  const date = parseKey(key);
  return `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)}`;
}

function fmtTime(clock) {
  if (!clock) return '';
  const [hours, minutes] = String(clock).split(':').map(Number);
  if (Number.isNaN(hours)) return '';
  const suffix = hours >= 12 ? 'pm' : 'am';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${pad(Number.isNaN(minutes) ? 0 : minutes)}${suffix}`;
}

function clockOf(value) {
  if (!value) return '00:00';
  return String(value).includes('T') ? String(value).split('T')[1] : '00:00';
}

function minutesOf(clock) {
  const [hours, minutes] = String(clock).split(':').map(Number);
  return (Number.isNaN(hours) ? 0 : hours) * 60 + (Number.isNaN(minutes) ? 0 : minutes);
}

function plusMinutes(clock, amount) {
  const total = Math.min(23 * 60 + 59, minutesOf(clock) + amount);
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

/* ---------- formatting helpers ---------- */

function escapeHtml(value) {
  return String(value === undefined || value === null ? '' : value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      }[character])
  );
}

const escapeAttr = escapeHtml;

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

/* ---------- local calendar storage ---------- */

function normalizeColor(value) {
  const color = String(value || '').toLowerCase();
  return FEED_COLORS.includes(color) ? color : FEED_COLORS[0];
}

function eventColor(event) {
  if (event && event.color) return normalizeColor(event.color);
  return event && event.kind === 'personal' ? FEED_COLORS[1] : FEED_COLORS[0];
}

function readLocalCalendars() {
  try {
    const raw = window.localStorage.getItem(LOCAL_CALENDARS_KEY);
    if (!raw) return [];
    const list = safeJsonParse(raw, []);
    if (!Array.isArray(list)) return [];
    return list
      .filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.text === 'string' &&
          /BEGIN:(VCALENDAR|VEVENT)/i.test(item.text)
      )
      .map((item) => ({
        id: item.id.slice(0, 80),
        name: String(item.name || 'Uploaded calendar').slice(0, 80),
        kind: item.kind === 'personal' ? 'personal' : 'work',
        color: normalizeColor(item.color),
        enabled: item.enabled !== false,
        text: item.text.slice(0, MAX_LOCAL_ICS),
        addedAt: typeof item.addedAt === 'string' ? item.addedAt : '',
      }));
  } catch {
    return [];
  }
}

// Uploaded .ics text lives only in IndexedDB now: that removes the ~5 MB
// localStorage quota that capped how many calendars v1.0.2 could hold.
function saveLocalCalendars(list) {
  state.localCalendars = list;
  void replaceLocalCalendars(state.localCalendars).catch(() => {
    // IndexedDB keeps the previous copy if this write is refused.
  });
  updateCalendarCount();
}

function cleanUserText(value, limit) {
  return String(value == null ? '' : value)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

function cleanUserNotes(value, limit) {
  return String(value == null ? '' : value).trim().slice(0, limit);
}

function normalizeAttendees(value) {
  const list = Array.isArray(value) ? value : [];
  const seen = new Set();
  const emails = [];
  for (const item of list) {
    const raw = typeof item === 'string' ? item : item && typeof item === 'object' ? item.email : '';
    const email = String(raw || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || seen.has(email)) continue;
    seen.add(email);
    emails.push(email);
    if (emails.length >= 50) break;
  }
  return emails;
}

function categoryColor(category) {
  const value = String(category || '').toLowerCase();
  if (value.includes('personal')) return FEED_COLORS[1];
  if (value.includes('focus')) return FEED_COLORS[2];
  if (value.includes('meeting')) return FEED_COLORS[4];
  return FEED_COLORS[0];
}

function providerLabel(provider) {
  return EVENT_PROVIDERS[provider] || 'Link';
}

function providerFromEvent(event) {
  if (event && Object.prototype.hasOwnProperty.call(EVENT_PROVIDERS, event.meetingProvider)) {
    return event.meetingProvider;
  }
  const label = event && Array.isArray(event.meetingLinks) ? event.meetingLinks[0]?.platform : '';
  if (label === 'Google Meet') return 'google';
  if (label === 'Microsoft Teams') return 'teams';
  if (label === 'Zoom') return 'zoom';
  if (label === 'Webex') return 'webex';
  if (label === 'GoTo Meeting') return 'goto';
  if (label === 'Custom link') return 'custom';
  return event && event.url ? 'custom' : 'none';
}

function normalizeUserEvent(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || '')) ? raw.date : '';
  if (!date) return null;
  const title = cleanUserText(raw.title, 120);
  if (!title) return null;

  const allDay = Boolean(raw.allDay);
  const startClock =
    /^\d{2}:\d{2}$/.test(String(raw.startTime || ''))
      ? raw.startTime
      : String(raw.start || '').includes('T')
        ? clockOf(raw.start)
        : '09:00';
  const endClock =
    /^\d{2}:\d{2}$/.test(String(raw.endTime || ''))
      ? raw.endTime
      : String(raw.end || '').includes('T')
        ? clockOf(raw.end)
        : '10:00';
  const endDate = allDay
    ? /^\d{4}-\d{2}-\d{2}$/.test(String(raw.endDate || '')) && raw.endDate > date
      ? raw.endDate
      : addDays(date, 1)
    : date;
  const category = cleanUserText(raw.category || raw.calendar || 'Work', 40) || 'Work';
  const provider = Object.prototype.hasOwnProperty.call(EVENT_PROVIDERS, raw.meetingProvider)
    ? raw.meetingProvider
    : 'none';
  const sourceLinks = Array.isArray(raw.meetingLinks) ? raw.meetingLinks : [];
  const meetingStatus = meetingUrlStatus(
    provider,
    raw.meetingUrl || sourceLinks[0]?.url || ''
  );
  const meetingUrl = meetingStatus.state === 'ready' ? meetingStatus.url : '';
  const attendees = normalizeAttendees(raw.attendees);
  const now = new Date().toISOString();
  const id = String(
    raw.id || `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  ).slice(0, 100);

  return {
    id,
    title,
    date,
    endDate,
    start: allDay ? date : `${date}T${startClock}:00`,
    end: allDay ? endDate : `${date}T${endClock}:00`,
    startTime: startClock,
    endTime: endClock,
    allDay,
    task: Boolean(raw.task),
    category,
    kind: /personal/i.test(category) ? 'personal' : 'work',
    color: normalizeColor(raw.color || categoryColor(category)),
    attendees,
    location: cleanUserText(raw.location, 200),
    description: cleanUserNotes(raw.description ?? raw.notes, 8000),
    meetingProvider: provider,
    meetingUrl,
    meetingLinks: meetingUrl
      ? [{ url: meetingUrl, platform: providerLabel(provider) }]
      : [],
    source: 'user',
    feedId: 'user',
    calendar: category,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : now,
  };
}

function readUserEvents() {
  try {
    const raw = window.localStorage.getItem(USER_EVENTS_KEY);
    if (!raw) return [];
    const list = safeJsonParse(raw, []);
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    return list
      .map(normalizeUserEvent)
      .filter((event) => {
        if (!event || seen.has(event.id)) return false;
        seen.add(event.id);
        return true;
      })
      .slice(0, MAX_USER_EVENTS);
  } catch {
    return [];
  }
}

function saveUserEvents(list) {
  state.userEvents = list
    .map(normalizeUserEvent)
    .filter(Boolean)
    .slice(0, MAX_USER_EVENTS);
  try {
    if (state.userEvents.length) {
      window.localStorage.setItem(USER_EVENTS_KEY, JSON.stringify(state.userEvents));
    } else {
      window.localStorage.removeItem(USER_EVENTS_KEY);
    }
  } catch {
    // The in-memory list still renders if storage is full.
  }
}

function upsertUserEvent(event) {
  const normalized = normalizeUserEvent(event);
  if (!normalized) return null;
  saveUserEvents([
    ...state.userEvents.filter((item) => item.id !== normalized.id),
    normalized,
  ]);
  return normalized;
}

function removeUserEvent(id) {
  saveUserEvents(state.userEvents.filter((event) => event.id !== id));
}

function readRecentAttendees() {
  try {
    const raw = window.localStorage.getItem(RECENT_ATTENDEES_KEY);
    return normalizeAttendees(raw ? safeJsonParse(raw, []) : []);
  } catch {
    return [];
  }
}

function rememberRecentAttendees(list) {
  const recent = normalizeAttendees([...list, ...readRecentAttendees()]).slice(0, 12);
  try {
    window.localStorage.setItem(RECENT_ATTENDEES_KEY, JSON.stringify(recent));
  } catch {
    // Recent attendees are a convenience, not a requirement.
  }
  return recent;
}

function readMeetingDefaults() {
  const defaults = {};
  try {
    const raw = safeJsonParse(window.localStorage.getItem(MEETING_DEFAULTS_KEY) || '{}', {});
    for (const provider of DEFAULT_PROVIDERS) {
      const status = meetingUrlStatus(provider, raw && raw[provider]);
      if (status.state === 'ready') defaults[provider] = status.url;
    }
  } catch {
    // Invalid defaults simply fall back to the provider's quick default.
  }
  return defaults;
}

function saveMeetingDefaults(defaults) {
  const clean = {};
  for (const provider of DEFAULT_PROVIDERS) {
    const status = meetingUrlStatus(provider, defaults[provider]);
    if (status.state === 'ready') clean[provider] = status.url;
  }
  try {
    window.localStorage.setItem(MEETING_DEFAULTS_KEY, JSON.stringify(clean));
  } catch {
    // Defaults are stored only when the browser has room.
  }
  return clean;
}

/* ---------- reminders ---------- */

function readReminderPrefs() {
  const fallback = { enabled: false, leadMinutes: DEFAULT_REMINDER_LEAD };
  try {
    const raw = safeJsonParse(window.localStorage.getItem(REMINDER_PREFS_KEY) || '{}', {});
    const lead = Number(raw && raw.leadMinutes);
    return {
      enabled: Boolean(raw && raw.enabled === true),
      leadMinutes: REMINDER_LEADS.includes(lead) ? lead : DEFAULT_REMINDER_LEAD,
    };
  } catch {
    return fallback;
  }
}

function saveReminderPrefs(patch = {}) {
  state.reminderPrefs = {
    ...state.reminderPrefs,
    ...patch,
    leadMinutes: REMINDER_LEADS.includes(Number(patch.leadMinutes))
      ? Number(patch.leadMinutes)
      : state.reminderPrefs.leadMinutes,
  };
  try {
    window.localStorage.setItem(REMINDER_PREFS_KEY, JSON.stringify(state.reminderPrefs));
  } catch {
    // Reminder settings still work for this session if storage is full.
  }
  return state.reminderPrefs;
}

function readFiredReminders() {
  const cutoff = Date.now() - 7 * 86400000;
  try {
    const raw = safeJsonParse(window.localStorage.getItem(REMINDER_FIRED_KEY) || '{}', {});
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const clean = {};
    for (const [key, stamp] of Object.entries(raw)) {
      const time = typeof stamp === 'number' ? stamp : Date.parse(String(stamp));
      if (Number.isFinite(time) && time >= cutoff) clean[key] = time;
    }
    return clean;
  } catch {
    return {};
  }
}

function saveFiredReminders(fired) {
  const entries = Object.entries(fired)
    .filter(([, stamp]) => Number.isFinite(stamp))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 500);
  try {
    window.localStorage.setItem(REMINDER_FIRED_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Deduplication is best-effort if storage is full.
  }
}

function reminderPermission() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

function reminderStatusInfo() {
  const prefs = state.reminderPrefs;
  const permission = reminderPermission();
  if (isiOS() && !runningStandalone()) {
    return {
      state: 'ios',
      label: 'iOS: Add to Home Screen first to enable OS alerts',
      detail: 'Install Morning Standup, then open Reminders from the installed app.',
    };
  }
  if (permission === 'unsupported') {
    return {
      state: 'unsupported',
      label: 'Notifications Unsupported in This Browser',
      detail: 'The Up Next banner still shows the next event on this device.',
    };
  }
  if (permission === 'denied') {
    return {
      state: 'blocked',
      label: 'Permission Blocked in Browser',
      detail: 'Allow notifications for this site in your browser settings, then reopen this panel.',
    };
  }
  if (prefs.enabled && permission === 'granted') {
    return {
      state: 'on',
      label: `Enabled · ${prefs.leadMinutes} min before`,
      detail: 'Native notifications are scheduled by this browser.',
    };
  }
  if (permission === 'granted') {
    return {
      state: 'ready',
      label: 'Ready · notifications are not enabled',
      detail: 'Choose Enable OS Notifications to start reminders.',
    };
  }
  return {
    state: 'off',
    label: 'Not Enabled · permission needed',
    detail: 'Choose Enable OS Notifications to ask this browser for permission.',
  };
}

function renderReminderSettings() {
  const status = reminderStatusInfo();
  const prefs = state.reminderPrefs;
  if (els.reminderStatus) {
    els.reminderStatus.textContent = status.label;
    els.reminderStatus.className = `reminder-status is-${status.state}`;
    els.reminderStatus.title = status.detail;
  }
  if (els.reminderLead) els.reminderLead.value = String(prefs.leadMinutes);
  if (els.reminderEnable) {
    els.reminderEnable.disabled = ['ios', 'unsupported', 'blocked'].includes(status.state) ||
      (status.state === 'on');
    els.reminderEnable.textContent =
      status.state === 'on' ? 'Notifications Enabled' : 'Enable OS Notifications';
  }
  if (els.reminderTest) {
    els.reminderTest.disabled = ['ios', 'unsupported', 'blocked'].includes(status.state);
  }
  if (els.reminderDisable) els.reminderDisable.hidden = !prefs.enabled;
  if (els.reminderIndicator) {
    els.reminderIndicator.hidden = status.state !== 'on';
    els.reminderIndicator.textContent = status.state === 'on' ? 'On' : '';
  }
  if (els.remindersBtn) {
    els.remindersBtn.setAttribute('aria-label', `Reminders, ${status.label}`);
    els.remindersBtn.title = status.label;
  }
  if (els.reminderSupportNote) {
    els.reminderSupportNote.textContent = status.detail;
  }
}

function announceReminder(message) {
  if (!els.reminderActionStatus) return;
  els.reminderActionStatus.textContent = message;
}

function eventStartInstant(event) {
  if (!event || event.allDay) return null;
  const date = String(event.date || '');
  const clock = String(event.startTime || clockOf(event.start) || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(clock)) return null;
  const start = new Date(`${date}T${clock}:00`);
  return Number.isNaN(start.getTime()) ? null : start;
}

function nextUpcomingEvent() {
  const now = Date.now();
  const upcoming = state.events
    .map((event) => ({ event, start: eventStartInstant(event) }))
    .filter(({ start }) => start && start.getTime() > now)
    .filter(({ start }) => start.getTime() - now <= 24 * 60 * 60 * 1000)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  return upcoming[0] || null;
}

function upNextRelative(start) {
  const minutes = Math.max(1, Math.round((start.getTime() - Date.now()) / 60000));
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `in ${hours}h ${rest}m` : `in ${hours}h`;
}

function renderUpNext() {
  if (!els.upNext) return;
  const next = nextUpcomingEvent();
  if (!next) {
    els.upNext.hidden = true;
    return;
  }
  const { event, start } = next;
  const time = `${upNextRelative(start)} · ${fmtTime(clockOf(event.start))}`;
  const calendar = event.calendar ? ` · ${event.calendar}` : '';
  if (els.upNextTime) els.upNextTime.textContent = `${time}${calendar}`;
  if (els.upNextTitle) els.upNextTitle.textContent = event.title || 'Upcoming event';
  if (els.upNextOpen) els.upNextOpen.dataset.eventKey = eventKey(event);
  els.upNext.hidden = false;
}

async function showNativeNotification(title, { body = '', tag = '', eventKey = '', date = '' } = {}) {
  if (reminderPermission() !== 'granted') return false;
  const payload = {
    body,
    tag,
    icon: new URL('./icons/icon-192.png', import.meta.url).href,
    badge: new URL('./icons/icon-192.png', import.meta.url).href,
    data: { eventKey, date },
  };

  if ('serviceWorker' in navigator) {
    try {
      const registration = await Promise.race([
        navigator.serviceWorker.getRegistration(),
        new Promise((resolve) => window.setTimeout(() => resolve(null), 1500)),
      ]);
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(title, payload);
        return true;
      }
    } catch {
      // Fall through to the page-level Notification API.
    }
  }

  try {
    const notification = new Notification(title, payload);
    notification.onclick = () => {
      window.focus();
      if (eventKey) void openReminderTarget(eventKey, date);
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

async function requestNotificationPermission() {
  if (isiOS() && !runningStandalone()) return 'ios';
  const current = reminderPermission();
  if (current !== 'default') return current;
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

async function enableOsNotifications() {
  const result = await requestNotificationPermission();
  if (result === 'ios') {
    renderReminderSettings();
    announceReminder('Add Morning Standup to your Home Screen, then try again from the installed app.');
    return;
  }
  if (result !== 'granted') {
    renderReminderSettings();
    announceReminder(
      result === 'denied'
        ? 'Permission is blocked. Allow notifications for this site in browser settings.'
        : result === 'default'
          ? 'Permission was not granted. Choose Enable OS Notifications and allow alerts.'
          : 'Notifications are not supported in this browser.'
    );
    return;
  }
  saveReminderPrefs({ enabled: true });
  renderReminderSettings();
  announceReminder('OS notifications enabled in this browser.');
  await checkReminders();
}

async function sendTestNotification() {
  const result = await requestNotificationPermission();
  if (result === 'ios') {
    renderReminderSettings();
    announceReminder('Add Morning Standup to your Home Screen first to enable OS alerts.');
    return;
  }
  if (result !== 'granted') {
    renderReminderSettings();
    announceReminder(
      result === 'denied'
        ? 'Permission is blocked in this browser. Update the site permission to test alerts.'
        : result === 'default'
          ? 'Permission was not granted. Choose Enable OS Notifications and allow alerts.'
          : 'Notifications are not supported in this browser.'
    );
    return;
  }
  saveReminderPrefs({ enabled: true });
  renderReminderSettings();
  const sent = await showNativeNotification('Morning Standup reminders are on', {
    body: `You will get a nudge ${state.reminderPrefs.leadMinutes} minutes before events.`,
    tag: 'morning-standup-test',
  });
  announceReminder(
    sent
      ? 'Test notification sent to this device.'
      : 'Could not send a notification. Check this site\'s notification permission.'
  );
}

function disableReminders() {
  saveReminderPrefs({ enabled: false });
  renderReminderSettings();
  announceReminder('Reminders are turned off in this browser. The Up Next banner still works.');
}

async function checkReminders() {
  const prefs = state.reminderPrefs;
  if (!prefs.enabled || reminderPermission() !== 'granted') return;
  const fired = readFiredReminders();
  const now = Date.now();
  let changed = false;

  for (const event of state.events) {
    const start = eventStartInstant(event);
    if (!start) continue;
    const diff = start.getTime() - now;
    if (diff < 0 || diff > prefs.leadMinutes * 60000) continue;
    const key = eventKey(event);
    if (fired[key]) continue;
    fired[key] = now;
    changed = true;
    const minutes = Math.max(1, Math.round(diff / 60000));
    await showNativeNotification(event.title || 'Event reminder', {
      body: `Starts in ${minutes} min · ${fmtTime(clockOf(event.start))}${
        event.calendar ? ` · ${event.calendar}` : ''
      }`,
      tag: `morning-standup-${key}`,
      eventKey: key,
      date: event.date,
    });
  }

  if (changed) saveFiredReminders(fired);
}

async function openReminderTarget(key, date = '') {
  if (!key) return;
  if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date !== state.date) {
    state.date = date;
    state.view = 'day';
    render();
    await loadEvents();
  }
  if (!state.eventsLoaded) await loadEvents();
  const event = findEventByKey(key);
  if (!event) {
    toast('That event is no longer available.');
    return;
  }
  openEventDialog(event, els.remindersBtn);
}

function readReminderDeepLink() {
  try {
    const params = new URLSearchParams(window.location.search);
    const key = params.get('reminder') || '';
    const date = params.get('date') || '';
    if (!key && !date) return null;
    params.delete('reminder');
    params.delete('date');
    const query = params.toString();
    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
    );
    return { key, date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '' };
  } catch {
    return null;
  }
}

function readCalendarPrefs() {
  try {
    const raw = safeJsonParse(window.localStorage.getItem(CALENDAR_PREFS_KEY) || '{}', {});
    return {
      kind: raw && raw.kind === 'personal' ? 'personal' : 'work',
      color: FEED_COLORS.includes(String(raw && raw.color).toLowerCase())
        ? String(raw.color).toLowerCase()
        : FEED_COLORS[0],
    };
  } catch {
    return { kind: 'work', color: FEED_COLORS[0] };
  }
}

function saveCalendarPrefs() {
  if (!els.feedKind || !els.feedColorRow) return;
  const prefs = {
    kind: els.feedKind.value === 'personal' ? 'personal' : 'work',
    color: selectedColor(),
  };
  try {
    window.localStorage.setItem(CALENDAR_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Preferences are optional; the form still works without storage.
  }
}

function applyCalendarPrefs() {
  const prefs = readCalendarPrefs();
  if (els.feedKind) els.feedKind.value = prefs.kind;
  if (els.feedColorRow) {
    const input = els.feedColorRow.querySelector(
      `input[name="feed-color"][value="${prefs.color}"]`
    );
    if (input) input.checked = true;
  }
}

function readScheduleCache() {
  try {
    const raw = window.localStorage.getItem(SCHEDULE_KEY);
    if (!raw) return null;
    const data = safeJsonParse(raw, null);
    if (!data || !Array.isArray(data.events)) return null;
    return data;
  } catch {
    return null;
  }
}

function writeScheduleCache(snapshot) {
  if (state.skipScheduleCache) return;
  try {
    window.localStorage.setItem(
      SCHEDULE_KEY,
      JSON.stringify({
        ...snapshot,
        events: snapshot.events.slice(0, 1500),
        sources: snapshot.sources.slice(0, 40),
        feeds: (snapshot.feeds || []).slice(0, 40),
      })
    );
  } catch {
    // A full quota must never stop the agenda from rendering.
  }
}

function rememberSchedule(snapshot) {
  const worker = 'serviceWorker' in navigator ? navigator.serviceWorker.controller : null;
  if (!worker) return;
  try {
    worker.postMessage({ type: 'cache-schedule', schedule: snapshot });
  } catch {
    // The service worker cache is a bonus, not a requirement.
  }
}

function syncedLabel(stamp, offline) {
  if (!stamp) return '';
  const date = new Date(stamp);
  if (Number.isNaN(date.getTime())) return '';
  const sameDay = date.toDateString() === new Date().toDateString();
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const day = sameDay ? '' : `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)} `;
  return `${offline ? 'Offline · ' : ''}Last synced ${day}${time}`;
}

function eventInRange(event, from, to) {
  if (!event) return false;
  const start = event.date || '';
  const end = event.endDate || event.date || '';
  if (event.allDay) return start <= to && end > from;
  return start <= to && end >= from;
}

/* ---------- local API (replaces the v1.0.2 Node server) ---------- */

const FEED_TTL_MS = 10 * 60 * 1000;
const FEED_MAX_BYTES = 2 * 1024 * 1024;
const FEED_TIMEOUT_MS = 8000;
const SCENE_SET = new Set(SCENES);
const MAX_STRIP_TEXT = {
  title: 100,
  panelTitle: 90,
  caption: 160,
  bubble: 42,
  screenTag: 16,
  sfx: 16,
  setId: 60,
};

class FeedFetchError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = 'FeedFetchError';
    this.kind = kind;
  }
}

function dedupeById(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const key = item.id == null ? `row-${out.length}` : String(item.id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function serializeFeed(feed) {
  let host = 'calendar feed';
  try {
    host = new URL(feed.url).hostname.replace(/^www\./, '');
  } catch {
    // Keep the neutral label for malformed legacy rows.
  }
  return {
    id: feed.id,
    name: feed.name,
    kind: feed.kind,
    host,
    color: normalizeColor(feed.color),
    enabled: feed.enabled !== false,
    lastSynced: feed.lastSynced || '',
    addedAt: feed.addedAt || '',
  };
}

function guessFeedName(parsed) {
  const host = parsed.hostname.replace(/^www\./, '');
  if (/google/i.test(host)) return 'Google Calendar';
  if (/outlook|office365|live\.com/i.test(host)) return 'Outlook calendar';
  return host;
}

async function publicSettings() {
  const settings = await getSettings();
  return {
    demo: settings.demo !== false,
    corsProxy: typeof settings.corsProxy === 'string' ? settings.corsProxy : '',
    migratedFromV1: settings.migratedFromV1 === true,
    schemaVersion: SCHEMA_VERSION,
  };
}

async function readCorsProxy() {
  const value = await getSetting('corsProxy');
  return typeof value === 'string' && /^https:\/\//i.test(value) ? value : '';
}

function applyCorsProxy(proxy, target) {
  if (!proxy) return target;
  if (proxy.includes('{url}')) return proxy.replace('{url}', encodeURIComponent(target));
  return `${proxy}${encodeURIComponent(target)}`;
}

// Feed fetching happens in the browser now. CORS failures are surfaced so the
// user can upload the .ics file or configure a proxy instead of seeing nothing.
async function fetchFeedIcs(rawUrl) {
  let target;
  try {
    target = new URL(String(rawUrl || '')).toString();
  } catch {
    throw new FeedFetchError('url', 'That calendar URL is not valid.');
  }
  if (!/^https:/i.test(target)) {
    throw new FeedFetchError('url', 'Calendar feeds must use https://.');
  }

  const proxy = await readCorsProxy();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FEED_TIMEOUT_MS);
  let response;
  try {
    response = await fetch(applyCorsProxy(proxy, target), {
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      signal: controller.signal,
      headers: { accept: 'text/calendar, text/plain;q=0.9, */*;q=0.8' },
    });
  } catch (error) {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    throw new FeedFetchError(
      offline ? 'offline' : 'cors',
      offline
        ? 'You are offline. The last saved copy of this calendar is shown.'
        : 'This browser could not read that calendar directly because the host blocked the request (CORS).'
    );
  } finally {
    window.clearTimeout(timer);
  }

  if (!response.ok) {
    throw new FeedFetchError('http', `The calendar answered with HTTP ${response.status}.`);
  }
  const declared = Number(response.headers.get('content-length') || 0);
  if (Number.isFinite(declared) && declared > FEED_MAX_BYTES) {
    throw new FeedFetchError(
      'size',
      'That calendar is larger than 2 MB. Upload a smaller .ics export instead.'
    );
  }
  let text = '';
  try {
    text = await response.text();
  } catch {
    throw new FeedFetchError('cors', 'The calendar response could not be read.');
  }
  if (text.length > FEED_MAX_BYTES) {
    throw new FeedFetchError(
      'size',
      'That calendar is larger than 2 MB. Upload a smaller .ics export instead.'
    );
  }
  if (!/BEGIN:(VCALENDAR|VEVENT)/i.test(text)) {
    throw new FeedFetchError('format', 'That URL did not return an iCalendar feed.');
  }
  return { text, at: new Date().toISOString() };
}

function sanitizeStripPayload(raw, date) {
  if (!raw || typeof raw !== 'object') return null;
  const title = cleanUserText(raw.title, MAX_STRIP_TEXT.title);
  if (!title || !Array.isArray(raw.panels) || raw.panels.length !== 4) return null;

  const panels = [];
  let before = 0;
  let after = 0;
  for (const panel of raw.panels) {
    if (!panel || typeof panel !== 'object') return null;
    const side =
      panel.side === 'before' ? 'before' : panel.side === 'after' ? 'after' : null;
    if (!side) return null;
    const panelTitle = cleanUserText(panel.title, MAX_STRIP_TEXT.panelTitle);
    const caption = cleanUserText(panel.caption, MAX_STRIP_TEXT.caption);
    if (!panelTitle || !caption) return null;
    const scene = SCENE_SET.has(panel.scene) ? panel.scene : 'coding';
    const stamp = /^\d{2}:\d{2}$/.test(String(panel.stamp || '')) ? panel.stamp : '09:00';
    if (side === 'before') before += 1;
    else after += 1;
    panels.push({
      side,
      scene,
      stamp,
      title: panelTitle,
      caption,
      bubble: cleanUserText(panel.bubble, MAX_STRIP_TEXT.bubble),
      screenTag: cleanUserText(panel.screenTag, MAX_STRIP_TEXT.screenTag),
      sfx: cleanUserText(panel.sfx, MAX_STRIP_TEXT.sfx),
    });
  }
  if (before !== 2 || after !== 2) return null;

  const theme = findTheme(raw.theme) || THEMES[0];
  return {
    date,
    setId: cleanUserText(raw.setId, MAX_STRIP_TEXT.setId) || 'generated',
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

async function saveComicRecord(strip) {
  await putComic({
    date: strip.date,
    payload: strip,
    theme: strip.theme,
    setId: strip.setId,
    createdAt: strip.generatedAt || new Date().toISOString(),
  });
  return strip;
}

async function buildLocalSchedule({ from, to, tz, force }) {
  const settings = await getSettings();
  const demoOn = settings.demo !== false;
  const events = [];
  const sources = [];
  const feedIssues = [];

  if (demoOn) {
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

  const localCalendars = (await listLocalCalendars()).filter(
    (calendar) => calendar.enabled !== false
  );
  for (const calendar of localCalendars) {
    let occurrences = [];
    try {
      occurrences = expandEvents(parseICS(calendar.text), { from, to, tz });
    } catch {
      occurrences = [];
    }
    const color = normalizeColor(calendar.color);
    for (const occurrence of occurrences) {
      events.push({
        ...occurrence,
        calendar: calendar.name,
        kind: calendar.kind,
        color,
        source: 'upload',
        feedId: calendar.id,
      });
    }
    sources.push({
      id: calendar.id,
      name: calendar.name,
      kind: calendar.kind,
      status: 'ok',
      count: occurrences.length,
      color,
      detail: 'Uploaded .ics · stored on this device',
    });
  }

  const feeds = (await listFeeds()).filter((feed) => feed.enabled !== false);
  for (const feed of feeds) {
    const cached = typeof feed.cachedIcs === 'string' ? feed.cachedIcs : '';
    const age = Date.now() - Date.parse(feed.lastSynced || '');
    const stale = !Number.isFinite(age) || age > FEED_TTL_MS || !cached;
    let text = cached;
    let error = '';

    if (force || stale) {
      try {
        const result = await fetchFeedIcs(feed.url);
        text = result.text;
        feed.cachedIcs = result.text;
        feed.lastSynced = result.at;
        await putFeed(feed);
      } catch (fetchError) {
        error =
          fetchError && fetchError.message
            ? fetchError.message
            : 'This calendar could not be read.';
        feedIssues.push({
          id: feed.id,
          name: feed.name,
          kind: fetchError instanceof FeedFetchError ? fetchError.kind : 'other',
          message: error,
        });
      }
    }

    let occurrences = [];
    if (text) {
      try {
        occurrences = expandEvents(parseICS(text), { from, to, tz });
      } catch {
        occurrences = [];
      }
    }
    const color = normalizeColor(feed.color);
    for (const occurrence of occurrences) {
      events.push({
        ...occurrence,
        calendar: feed.name,
        kind: feed.kind,
        color,
        source: 'ics',
        feedId: feed.id,
      });
    }
    sources.push({
      id: feed.id,
      name: feed.name,
      kind: feed.kind,
      status: error && !text ? 'error' : 'ok',
      count: occurrences.length,
      color,
      lastSynced: feed.lastSynced || '',
      detail:
        error && text
          ? `Cached copy · last synced ${
              feed.lastSynced ? new Date(feed.lastSynced).toLocaleString() : 'earlier'
            }`
          : `${occurrences.length} events in this range`,
      error: error && !text ? error : '',
    });
  }

  const userEvents = (await listUserEvents()).filter((event) => eventInRange(event, from, to));
  for (const event of userEvents) events.push(event);
  if (userEvents.length) {
    sources.push({
      id: 'user-events',
      name: 'My events',
      kind: 'work',
      status: 'ok',
      count: userEvents.length,
      color: FEED_COLORS[4],
      detail: 'Created on this device',
    });
  }

  events.sort((a, b) => {
    if (Boolean(a.allDay) !== Boolean(b.allDay)) return a.allDay ? -1 : 1;
    return String(a.start).localeCompare(String(b.start));
  });

  return { from, to, events, sources, demo: demoOn, syncedAt: new Date().toISOString(), feedIssues };
}

// A drop-in replacement for the v1 fetch helper. The call sites keep using
// "/api/..." paths, but everything below resolves against IndexedDB.
async function api(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  let body = {};
  if (options.body) {
    try {
      body = JSON.parse(options.body);
    } catch {
      throw new Error('Request body must be JSON');
    }
  }
  const url = new URL(path, window.location.origin);
  const pathname = url.pathname;
  const search = url.searchParams;

  if (pathname === '/api/health') return { ok: true, time: new Date().toISOString() };

  if (pathname === '/api/settings') {
    if (method === 'GET') return { settings: await publicSettings() };
    if (method === 'POST') {
      if (typeof body.demo !== 'boolean') throw new Error('demo must be true or false');
      await putSetting('demo', body.demo);
      return { settings: await publicSettings() };
    }
  }

  if (pathname === '/api/reset' && method === 'POST') {
    if (body.confirm !== true) {
      throw new Error('Confirm that you want to clear all local data');
    }
    await resetAll();
    state.feedIssues = [];
    return { reset: true, settings: await publicSettings() };
  }

  if (pathname === '/api/user-events') {
    if (method === 'GET') return { events: await listUserEvents() };
    if (method === 'POST') {
      const event = normalizeUserEvent(body);
      if (!event) throw new Error('That event could not be saved');
      if (await getUserEvent(event.id)) throw new Error('That event already exists');
      await putUserEvent(event);
      return { event };
    }
  }

  const userEventMatch = /^\/api\/user-events\/([^/]+)$/.exec(pathname);
  if (userEventMatch) {
    const id = decodeURIComponent(userEventMatch[1]);
    const existing = await getUserEvent(id);
    if (!existing) throw new Error('Event not found');
    if (method === 'DELETE') {
      await deleteUserEventRecord(id);
      return { deleted: true, id };
    }
    if (method === 'PATCH') {
      const event = normalizeUserEvent({ ...body, id, createdAt: existing.createdAt });
      if (!event) throw new Error('That event could not be saved');
      await putUserEvent(event);
      return { event };
    }
  }

  if (pathname === '/api/feeds') {
    if (method === 'GET') {
      return { feeds: (await listFeeds()).map(serializeFeed), settings: await publicSettings() };
    }
    if (method === 'POST') {
      const rawUrl = String(body.url || '').trim().replace(/^webcal:\/\//i, 'https:');
      if (!rawUrl) throw new Error('Paste a calendar feed URL first');
      if (/^http:\/\//i.test(rawUrl)) {
        throw new Error('Calendar feeds must use https://; http:// is not allowed');
      }
      let parsed;
      try {
        parsed = new URL(rawUrl);
      } catch {
        throw new Error('That does not look like a valid calendar URL');
      }
      if (parsed.protocol !== 'https:') throw new Error('Calendar feeds must use https://');
      const normalizedUrl = parsed.toString();
      if (await findFeedByUrl(normalizedUrl)) {
        throw new Error('That calendar is already connected');
      }
      const feed = {
        id: `feed-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: cleanUserText(body.name, 80) || guessFeedName(parsed),
        url: normalizedUrl,
        kind: body.kind === 'personal' ? 'personal' : 'work',
        color: normalizeColor(body.color),
        enabled: true,
        lastSynced: '',
        cachedIcs: '',
        addedAt: new Date().toISOString(),
      };
      await putFeed(feed);
      const feeds = (await listFeeds()).map(serializeFeed);
      if (feeds.length === 1) {
        const settings = await getSettings();
        if (settings.demo !== false) await putSetting('demo', false);
      }
      return { feed: serializeFeed(feed), feeds, settings: await publicSettings() };
    }
  }

  const feedMatch = /^\/api\/feeds\/([^/]+)$/.exec(pathname);
  if (feedMatch) {
    const id = decodeURIComponent(feedMatch[1]);
    const feed = await getFeed(id);
    if (!feed) throw new Error('Feed not found');
    if (method === 'PATCH') {
      if (typeof body.enabled === 'boolean') feed.enabled = body.enabled;
      if (typeof body.color === 'string') feed.color = normalizeColor(body.color);
      if (typeof body.name === 'string' && body.name.trim()) {
        feed.name = body.name.trim().slice(0, 80);
      }
      if (body.kind === 'work' || body.kind === 'personal') feed.kind = body.kind;
      await putFeed(feed);
      return {
        feed: serializeFeed(feed),
        feeds: (await listFeeds()).map(serializeFeed),
        settings: await publicSettings(),
      };
    }
    if (method === 'DELETE') {
      await deleteFeed(id);
      state.feedIssues = state.feedIssues.filter((issue) => issue.id !== id);
      return { feeds: (await listFeeds()).map(serializeFeed) };
    }
  }

  const refreshMatch = /^\/api\/feeds\/([^/]+)\/refresh$/.exec(pathname);
  if (refreshMatch && method === 'POST') {
    const id = decodeURIComponent(refreshMatch[1]);
    const feed = await getFeed(id);
    if (!feed) throw new Error('Feed not found');
    const syncedAt = new Date().toISOString();
    try {
      const result = await fetchFeedIcs(feed.url);
      feed.cachedIcs = result.text;
      feed.lastSynced = result.at;
      await putFeed(feed);
      state.feedIssues = state.feedIssues.filter((issue) => issue.id !== id);
      return {
        refreshed: true,
        error: '',
        syncedAt: result.at,
        feed: serializeFeed(feed),
        feeds: (await listFeeds()).map(serializeFeed),
      };
    } catch (error) {
      const message = error && error.message ? error.message : 'Could not read that calendar.';
      state.feedIssues = [
        ...state.feedIssues.filter((issue) => issue.id !== id),
        { id, name: feed.name, kind: error instanceof FeedFetchError ? error.kind : 'other', message },
      ];
      return {
        refreshed: false,
        error: message,
        syncedAt,
        feed: serializeFeed(feed),
        feeds: (await listFeeds()).map(serializeFeed),
      };
    }
  }

  if (pathname === '/api/events' && method === 'GET') {
    const requestedFrom = search.get('from') || '';
    const requestedTo = search.get('to') || '';
    const from = /^\d{4}-\d{2}-\d{2}$/.test(requestedFrom) ? requestedFrom : todayKey();
    const to = /^\d{4}-\d{2}-\d{2}$/.test(requestedTo) ? requestedTo : from;
    return buildLocalSchedule({
      from,
      to,
      tz: search.get('tz') || '',
      force: search.get('refresh') === '1',
    });
  }

  if (pathname === '/api/strip' && method === 'GET') {
    const requested = search.get('date') || '';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : todayKey();
    const stored = await getComic(date);
    if (stored && stored.payload && typeof stored.payload === 'object') {
      return { strip: { ...stored.payload, saved: true }, themes: THEMES };
    }
    const strip = stripFromSet(dailySet(date), { date, saved: true });
    await saveComicRecord(strip);
    return { strip, themes: THEMES };
  }

  if (pathname === '/api/strip/save' && method === 'POST') {
    const requested = typeof body.date === 'string' ? body.date : '';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : todayKey();
    const strip = sanitizeStripPayload(body.strip, date);
    if (!strip) throw new Error('That comic could not be saved');
    await saveComicRecord(strip);
    return { strip, themes: THEMES };
  }

  if (pathname === '/api/strip' && method === 'POST') {
    const requested = typeof body.date === 'string' ? body.date : '';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : todayKey();
    const theme = findTheme(body.theme) ? body.theme : null;
    const exclude = typeof body.exclude === 'string' ? body.exclude : null;
    const persist = body.persist !== false;
    const strip = stripFromSet(randomSet({ theme, exclude }), { date, saved: persist });
    if (persist) await saveComicRecord(strip);
    return { strip, themes: THEMES };
  }

  throw new Error(`Unknown local route: ${pathname}`);
}

/* ---------- loading ---------- */

function currentRange() {
  if (state.view === 'day') return { from: state.date, to: state.date };
  if (state.view === 'week') {
    const from = startOfWeek(state.date);
    return { from, to: addDays(from, 4) };
  }
  return {
    from: startOfWeek(startOfMonth(state.date)),
    to: startOfWeek(addDays(endOfMonth(state.date), 6)),
  };
}

function localEventsForRange(from, to) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const events = [];
  for (const calendar of state.localCalendars) {
    if (!calendar.enabled) continue;
    let parsed = [];
    try {
      parsed = parseICS(calendar.text);
    } catch {
      parsed = [];
    }
    for (const occurrence of expandEvents(parsed, { from, to, tz: timeZone })) {
      events.push({
        ...occurrence,
        calendar: calendar.name,
        kind: calendar.kind,
        color: calendar.color,
        source: 'upload',
        feedId: calendar.id,
      });
    }
  }
  return events;
}

function localSources(events = []) {
  return state.localCalendars
    .filter((calendar) => calendar.enabled)
    .map((calendar) => ({
      id: calendar.id,
      name: calendar.name,
      kind: calendar.kind,
      status: 'ok',
      count: events.filter((event) => event.feedId === calendar.id).length,
      color: calendar.color,
      detail: 'Uploaded .ics · stored on this device',
    }));
}

function userEventsForRange(from, to) {
  return state.userEvents.filter((event) => eventInRange(event, from, to));
}

function userEventsSource(events) {
  return {
    id: 'user-events',
    name: 'My events',
    kind: 'work',
    status: 'ok',
    count: events.length,
    color: FEED_COLORS[4],
    detail: 'Created in Morning Standup',
  };
}

function refreshUserEventViews() {
  const { from, to } = currentRange();
  const userEvents = userEventsForRange(from, to);
  state.events = [
    ...state.events.filter((event) => event.source !== 'user'),
    ...userEvents,
  ];
  state.sources = [
    ...state.sources.filter((source) => source.id !== 'user-events'),
    ...(userEvents.length ? [userEventsSource(userEvents)] : []),
  ];
  render();
  void checkReminders();
}

async function loadEvents(force = false) {
  const { from, to } = currentRange();
  const timeZone = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || '');
  const localEvents = localEventsForRange(from, to);
  const local = localSources(localEvents);
  const userEvents = userEventsForRange(from, to);
  const userSource = userEvents.length ? [userEventsSource(userEvents)] : [];

  try {
    const data = await api(
      `/api/events?from=${from}&to=${to}&tz=${timeZone}${force ? '&refresh=1' : ''}`
    );
    // The local API already merges demo, feeds, uploads and user events. The
    // in-memory lists are merged too for instant navigation; ids dedupe them.
    state.events = dedupeById([
      ...(Array.isArray(data.events) ? data.events : []),
      ...localEvents,
      ...userEvents,
    ]);
    state.sources = dedupeById([
      ...(Array.isArray(data.sources) ? data.sources : []),
      ...local,
      ...userSource,
    ]);
    state.feedIssues = Array.isArray(data.feedIssues) ? data.feedIssues : [];
    state.demo = Boolean(data.demo);
    if (els.demoToggle) {
      els.demoToggle.checked = state.demo;
      els.demoToggle.setAttribute('aria-checked', String(state.demo));
    }
    state.loadError = '';
    state.offline = false;
    state.lastSynced = data.syncedAt || new Date().toISOString();

    const snapshot = {
      at: state.lastSynced,
      from,
      to,
      events: state.events,
      sources: state.sources,
      demo: state.demo,
      // Never persist the private feed URLs; the schedule only needs the labels.
      feeds: state.feeds.map((feed) => ({
        id: feed.id,
        name: feed.name,
        kind: feed.kind,
        color: feed.color,
        enabled: feed.enabled,
        lastSynced: feed.lastSynced,
      })),
    };
    writeScheduleCache(snapshot);
    state.skipScheduleCache = false;
    rememberSchedule(snapshot);
  } catch (error) {
    const cached = readScheduleCache();
    const cachedEvents = cached
      ? cached.events.filter(
          (event) =>
            event.source !== 'upload' &&
            event.source !== 'user' &&
            eventInRange(event, from, to)
        )
      : [];
    const cachedSources = cached
      ? (cached.sources || []).filter(
          (source) =>
            !String(source.id).startsWith('local-') && source.id !== 'user-events'
        )
      : [];

    state.events = [...cachedEvents, ...localEvents, ...userEvents];
    state.sources = [...cachedSources, ...local, ...userSource];
    state.offline = true;
    state.lastSynced = cached && cached.at ? cached.at : '';
    state.loadError = cached ? '' : error.message;
    if (cached) {
      state.demo = Boolean(cached.demo);
      if (Array.isArray(cached.feeds)) state.feeds = cached.feeds;
    }
  }

  state.eventsLoaded = true;
  updateCalendarCount();
  render();
  renderFeeds();
  renderFeedIssues();
  renderReminderSettings();
  void checkReminders();
}

function userEventPayload(event) {
  return {
    id: event.id,
    title: event.title,
    date: event.date,
    endDate: event.endDate,
    start: event.start,
    end: event.end,
    startTime: event.startTime,
    endTime: event.endTime,
    allDay: event.allDay,
    task: event.task,
    category: event.category,
    color: event.color,
    attendees: event.attendees,
    location: event.location,
    description: event.description,
    meetingProvider: event.meetingProvider,
    meetingUrl: event.meetingUrl,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}

async function syncUserEvents() {
  if (state.clearing) return;
  try {
    const data = await api('/api/user-events');
    const remote = (Array.isArray(data.events) ? data.events : [])
      .map(normalizeUserEvent)
      .filter(Boolean);
    const remoteById = new Map(remote.map((event) => [event.id, event]));
    const merged = new Map(state.userEvents.map((event) => [event.id, event]));

    for (const event of remote) {
      const local = merged.get(event.id);
      if (!local || String(event.updatedAt) >= String(local.updatedAt)) {
        merged.set(event.id, event);
      }
    }

    for (const event of state.userEvents) {
      const remoteEvent = remoteById.get(event.id);
      try {
        if (!remoteEvent) {
          const saved = await api('/api/user-events', {
            method: 'POST',
            body: JSON.stringify(userEventPayload(event)),
          });
          const normalized = normalizeUserEvent(saved.event);
          if (normalized) merged.set(normalized.id, normalized);
        } else if (String(event.updatedAt) > String(remoteEvent.updatedAt)) {
          const saved = await api(`/api/user-events/${encodeURIComponent(event.id)}`, {
            method: 'PATCH',
            body: JSON.stringify(userEventPayload(event)),
          });
          const normalized = normalizeUserEvent(saved.event);
          if (normalized) merged.set(normalized.id, normalized);
        }
      } catch {
        // Keep the local copy; a later sync can retry it.
      }
    }

    saveUserEvents([...merged.values()]);
  } catch {
    // Offline or no backend: localStorage remains the source of truth.
  }
}

async function persistUserEvent(event, isEdit) {
  const saved = upsertUserEvent(event);
  if (!saved) return null;
  refreshUserEventViews();
  try {
    const data = await api(isEdit ? `/api/user-events/${encodeURIComponent(saved.id)}` : '/api/user-events', {
      method: isEdit ? 'PATCH' : 'POST',
      body: JSON.stringify(userEventPayload(saved)),
    });
    const normalized = normalizeUserEvent(data.event);
    if (normalized) {
      upsertUserEvent(normalized);
      refreshUserEventViews();
    }
    return saved;
  } catch {
    toast('Saved on this device. Server sync will retry when available.');
    return saved;
  }
}

async function deleteUserEvent(event) {
  if (!event) return;
  removeUserEvent(event.id);
  refreshUserEventViews();
  try {
    await api(`/api/user-events/${encodeURIComponent(event.id)}`, { method: 'DELETE' });
  } catch {
    toast('Deleted on this device. Server sync will retry when available.');
  }
}

async function loadStrip() {
  state.comicNote = '';
  try {
    const data = await api(`/api/strip?date=${state.date}`);
    state.strip = data.strip;
    state.themes = THEMES;
    state.activeTheme = null;
  } catch {
    // No server, no problem: the bundled deck still draws the day.
    state.strip = stripFromSet(dailySet(state.date), {
      date: state.date,
      saved: false,
    });
    state.themes = THEMES;
    state.activeTheme = null;
    state.comicNote = 'Preview · generate to save it on this device';
  }
  rememberStrip(state.strip);
  renderComic();
}

function rememberStrip(strip) {
  if (!strip) return;
  const worker = 'serviceWorker' in navigator ? navigator.serviceWorker.controller : null;
  if (!worker) return;
  try {
    worker.postMessage({ type: 'cache-strip', date: strip.date, strip });
  } catch {
    // Caching the day's strip is a bonus, never a requirement.
  }
}

async function loadFeeds() {
  try {
    const data = await api('/api/feeds');
    state.feeds = Array.isArray(data.feeds) ? data.feeds : [];
    state.demo = Boolean(data.settings && data.settings.demo);
    if (els.demoToggle) els.demoToggle.checked = state.demo;
  } catch (error) {
    toast(error.message);
  }
  renderFeeds();
  renderFeedIssues();
  updateCalendarCount();
}

function updateCalendarCount() {
  const count =
    state.feeds.filter((feed) => feed.enabled !== false).length +
    state.localCalendars.filter((calendar) => calendar.enabled).length;
  if (els.calendarCount) els.calendarCount.textContent = String(count);
  if (els.calendarBtn) {
    els.calendarBtn.setAttribute(
      'aria-label',
      `Calendars, ${count} active ${count === 1 ? 'calendar' : 'calendars'}`
    );
  }
  if (els.feedSyncNote) {
    els.feedSyncNote.textContent = state.lastSynced
      ? `${syncedLabel(state.lastSynced, state.offline)} · ${count} active`
      : '';
  }
}

/* ---------- navigation ---------- */

async function navigate() {
  render();
  await Promise.all([state.view === 'day' ? loadStrip() : Promise.resolve(), loadEvents()]);
}

function step(amount) {
  if (state.view === 'day') state.date = addDays(state.date, amount);
  else if (state.view === 'week') state.date = addDays(state.date, amount * 7);
  else state.date = addMonths(state.date, amount);
  navigate();
}

/* ---------- rendering ---------- */

function render() {
  if (els.demoToggle) {
    els.demoToggle.checked = state.demo;
    els.demoToggle.setAttribute('aria-checked', String(state.demo));
  }
  renderChrome();
  renderComic();
  renderAgenda();
}

function renderChrome() {
  for (const button of els.segs) {
    const active = button.dataset.view === state.view;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
  }
  els.comic.hidden = state.view !== 'day';
  els.range.textContent = rangeLabel();
  const scope = state.view === 'day' ? 'day' : state.view === 'week' ? 'work week' : 'month';
  els.prev.setAttribute('aria-label', `Previous ${scope}`);
  els.next.setAttribute('aria-label', `Next ${scope}`);
  els.today.setAttribute('aria-label', 'Go to today');
}

function renderComic() {
  els.comicDate.textContent = longDate(state.date);

  const strip = state.strip;
  if (!strip) {
    els.stripTitle.textContent = 'Warming up the punchlines…';
    els.comicGrid.innerHTML = ['before', 'before', 'after', 'after']
      .map(
        (side, index) => `<figure class="comic-panel" data-side="${side}" data-tone="${index}" role="group" aria-label="${
          side === 'before' ? 'Before AI' : 'After AI'
        } panel">
          <div class="scene" aria-hidden="true">${sceneSvg('coding', index)}</div>
          <figcaption class="panel-body">
            <div class="panel-head" aria-hidden="true"><span class="panel-badge">${
              side === 'before' ? 'Before AI' : 'After AI'
            }</span><span class="panel-stamp">--:--</span></div>
            <h3 class="panel-title">Loading a joke…</h3>
            <p class="panel-caption">The engine is sharpening its punchline.</p>
          </figcaption>
        </figure>`
      )
      .join('');
    els.comicStatus.textContent = state.comicNote || 'Reaching for the comic engine…';
    return;
  }

  const theme = findTheme(strip.theme);
  els.comic.style.setProperty('--accent', theme ? theme.accent : 'var(--red)');
  els.comic.style.setProperty(
    '--art-tint',
    theme ? theme.art || theme.accent : 'var(--red)'
  );
  els.stripTitle.textContent = strip.title;
  els.comicGrid.innerHTML = strip.panels.map(panelMarkup).join('');
  els.comicGrid.setAttribute('aria-busy', 'false');
  els.comicStatus.textContent =
    state.comicNote ||
    (strip.saved
      ? `Featured for ${shortDate(strip.date)} · saved on this device`
      : 'Preview joke · generate to feature it on the calendar');

  els.themeRow.innerHTML = THEMES.map(
    (item) => `<button
        type="button"
        class="tag"
        data-theme="${escapeAttr(item.id)}"
        aria-pressed="${state.activeTheme === item.id}"
        style="--tag-accent:${item.accent}"
      >${escapeHtml(item.label)}</button>`
  ).join('');
}

function panelMarkup(panel, index) {
  const after = panel.side === 'after';
  const bubble = panel.bubble ? `<p class="panel-bubble">${escapeHtml(panel.bubble)}</p>` : '';
  const screenTag = panel.screenTag
    ? `<p class="panel-screentag">${escapeHtml(panel.screenTag)}</p>`
    : '';
  const sfx = panel.sfx ? `<p class="panel-sfx" aria-hidden="true">${escapeHtml(panel.sfx)}</p>` : '';
  const inserts =
    bubble || screenTag || sfx ? `<div class="panel-inserts">${bubble}${screenTag}${sfx}</div>` : '';
  return `<figure
    class="comic-panel"
    data-side="${after ? 'after' : 'before'}"
    data-tone="${index}"
    role="group"
    aria-label="Panel ${index + 1} of 4, ${after ? 'After AI' : 'Before AI'}"
  >
    <div class="scene" aria-hidden="true">${sceneSvg(panel.scene, index)}</div>
    ${inserts}
    <figcaption class="panel-body">
      <div class="panel-head" aria-hidden="true">
        <span class="panel-badge">${after ? 'After AI' : 'Before AI'}</span>
        <span class="panel-stamp">${escapeHtml(panel.stamp)}</span>
      </div>
      <h3 class="panel-title">${escapeHtml(panel.title)}</h3>
      <p class="panel-caption">${escapeHtml(panel.caption)}</p>
    </figcaption>
  </figure>`;
}

function sceneMarkup(scene) {
  switch (scene) {
    case 'clock':
      return '<div class="scene"><div class="art-clock"></div></div>';
    case 'bubbles':
      return '<div class="scene"><div class="art-bubbles"><span></span><span></span><span></span></div></div>';
    case 'stack':
      return '<div class="scene"><div class="art-stack"><span></span><span></span><span></span></div></div>';
    case 'agent':
      return '<div class="scene"><div class="art-agent"><span class="ring"></span><span class="ring"></span><span class="core"></span></div></div>';
    case 'calendar':
      return `<div class="scene"><div class="art-calendar">${Array.from(
        { length: 28 },
        (_, index) => `<span${index === 12 ? ' class="is-active"' : ''}></span>`
      ).join('')}</div></div>`;
    default:
      return `<div class="scene"><div class="art-terminal"><i style="width:72%"></i><i style="width:44%"></i><i style="width:60%"></i><b></b></div></div>`;
  }
}

function renderAgenda() {
  const view = state.view;
  els.dayPanel.hidden = view !== 'day';
  els.weekPanel.hidden = view !== 'week';
  els.monthPanel.hidden = view !== 'month';

  els.agendaEyebrow.textContent = view === 'day' ? 'Agenda' : view === 'week' ? 'Work week' : 'Month';

  if (view === 'day') {
    els.agendaTitle.textContent = longDate(state.date);
  } else if (view === 'week') {
    els.agendaTitle.textContent = weekRangeLabel(state.date);
  } else {
    els.agendaTitle.textContent = monthLabel(state.date);
  }

  els.demoNotice.hidden = !state.demo;
  if (els.demoToggle) els.demoToggle.checked = state.demo;
  els.loadError.hidden = !state.loadError;
  els.loadError.textContent = state.loadError;

  if (els.lastSynced) {
    const label = syncedLabel(state.lastSynced, state.offline);
    els.lastSynced.textContent = label;
    if (label) {
      els.lastSynced.dateTime = state.lastSynced;
      els.lastSynced.title = new Date(state.lastSynced).toLocaleString();
    } else {
      els.lastSynced.removeAttribute('datetime');
      els.lastSynced.removeAttribute('title');
    }
  }

  const dayEvents = eventsForDay(state.date);
  if (view === 'day') {
    els.agendaSummary.textContent = state.eventsLoaded
      ? `${dayEvents.length} ${dayEvents.length === 1 ? 'event' : 'events'}`
      : 'Loading agenda…';
  } else if (view === 'week') {
    els.agendaSummary.textContent = state.eventsLoaded
      ? `${state.events.length} ${state.events.length === 1 ? 'event' : 'events'} this week`
      : 'Loading agenda…';
  } else {
    els.agendaSummary.textContent = state.eventsLoaded
      ? `${state.events.length} ${state.events.length === 1 ? 'event' : 'events'} this month`
      : 'Loading agenda…';
  }

  renderSources();
  renderUpNext();

  if (view === 'day') renderDay();
  else if (view === 'week') renderWeek();
  else renderMonth();
}

function renderSources() {
  els.sourceStrip.innerHTML = state.sources
    .map((source) => {
      if (source.status === 'error') {
        return `<span class="source-pill is-error" title="${escapeAttr(
          source.error || 'This feed could not be read'
        )}">${escapeHtml(source.name)} · unreadable</span>`;
      }
      const classes = ['source-pill'];
      if (source.kind === 'demo') classes.push('is-demo');
      if (state.offline) classes.push('is-offline');
      const suffix = source.count ? ` · ${source.count}` : '';
      return `<span class="${classes.join(' ')}" style="--source-color:${escapeAttr(
        source.color || FEED_COLORS[0]
      )}" title="${escapeAttr(
        source.detail || `${source.count} events in this range`
      )}">${escapeHtml(source.name)}${suffix}</span>`;
    })
    .join('');
}

function eventsForDay(key) {
  return state.events.filter((event) => {
    if (event.allDay) {
      const last =
        event.endDate && event.endDate > event.date ? addDays(event.endDate, -1) : event.date;
      return key >= event.date && key <= last;
    }
    const last = event.endDate || event.date;
    return key >= event.date && key <= last;
  });
}

function emptyStateMarkup() {
  return `<div class="empty-state">
    <h3>Nothing on the calendar yet</h3>
    <p>Connect a private Google or Outlook feed, or switch on the demo schedule to see how the day fits together.</p>
    <div class="empty-actions">
      <button type="button" class="btn btn-primary" data-action="connect">Connect Calendars</button>
      <button type="button" class="link-btn" data-action="demo-on">Use the Demo Schedule</button>
    </div>
  </div>`;
}

function renderDay() {
  if (!state.eventsLoaded) {
    els.dayAgenda.innerHTML = '<p class="week-note">Loading today\'s agenda…</p>';
    return;
  }

  const events = eventsForDay(state.date);
  if (!events.length) {
    els.dayAgenda.innerHTML = `${emptyStateMarkup()}${timelineMarkup([])}`;
    return;
  }

  const allDay = events.filter((event) => event.allDay);
  const timed = events.filter((event) => !event.allDay);
  const { items } = buildBlocks(timed);

  const parts = [];
  if (allDay.length) {
    parts.push(`<div class="allday-row">${allDay.map(alldayChip).join('')}</div>`);
  }
  parts.push(timelineMarkup(items));
  if (timed.length && !items.length) {
    parts.push(
      '<p class="week-note">The timed events fall outside the 07:00–20:00 window shown here.</p>'
    );
  }
  els.dayAgenda.innerHTML = parts.join('');
}

function calendarBadge(event) {
  const name = event.calendar || (event.kind === 'personal' ? 'Personal' : 'Work');
  return `<span class="event-cal"><span class="event-dot" style="--event-color:${escapeAttr(
    eventColor(event)
  )}" aria-hidden="true"></span>${escapeHtml(name)}</span>`;
}

function durationLabel(startClock, endClock) {
  const minutes = minutesOf(endClock) - minutesOf(startClock);
  if (!Number.isFinite(minutes) || minutes <= 0) return '';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours && rest) return `${hours}h ${rest}m`;
  if (hours) return `${hours}h`;
  return `${rest}m`;
}

function safeHttpUrl(value) {
  try {
    const parsed = new URL(String(value));
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function isTeamsHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return (
    host === 'teams.microsoft.com' ||
    host.endsWith('.teams.microsoft.com') ||
    host === 'teams.live.com' ||
    host.endsWith('.teams.live.com')
  );
}

function meetingUrlStatus(provider, value) {
  const raw = String(value || '').trim();
  if (provider === 'none') {
    return {
      state: 'none',
      label: 'No meeting link',
      url: '',
      detail: 'Choose a provider to attach a join link.',
    };
  }
  if (!raw) {
    return {
      state: 'needs',
      label: 'Needs Link',
      url: '',
      detail: 'Paste a room link or open the provider to create one.',
    };
  }
  if (!/^https:\/\//i.test(raw)) {
    return {
      state: 'invalid',
      label: 'Invalid URL — must start with https://',
      url: '',
      detail: 'Paste a complete link beginning with https://.',
    };
  }
  const url = safeHttpUrl(raw);
  if (!url || !url.toLowerCase().startsWith('https://')) {
    return {
      state: 'invalid',
      label: 'Invalid URL — must start with https://',
      url: '',
      detail: 'Check the link and try again.',
    };
  }
  if (provider === 'teams') {
    let host = '';
    try {
      host = new URL(url).hostname;
    } catch {
      host = '';
    }
    if (!isTeamsHost(host)) {
      return {
        state: 'invalid',
        label: 'Invalid URL — must start with https://',
        url: '',
        detail: 'Teams links must use teams.microsoft.com or teams.live.com.',
      };
    }
  }
  return { state: 'ready', label: 'Configured & Ready', url, detail: '' };
}

function meetingLinksFor(event) {
  if (!event) return [];
  if (Array.isArray(event.meetingLinks) && event.meetingLinks.length) {
    const valid = event.meetingLinks
      .map((link) => ({ url: safeHttpUrl(link && link.url), platform: (link && link.platform) || 'Link' }))
      .filter((link) => link.url);
    if (valid.length) return valid;
  }
  return extractMeetingLinks(event);
}

function isVideoPlatform(platform) {
  return VIDEO_PLATFORMS.has(String(platform || '').toLowerCase());
}

function meetingOnlyLinks(event) {
  return meetingLinksFor(event).filter((link) => isVideoPlatform(link.platform));
}

function eventKey(event) {
  return [
    event.source || 'event',
    event.feedId || '',
    event.id || '',
    event.date || '',
    event.start || '',
    event.title || '',
  ].join('|');
}

function videoIndicator(event) {
  if (!meetingOnlyLinks(event).length) return '';
  return `<span class="event-video" title="Video meeting available"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="13" height="12" rx="2" /><path d="m15 10 5-3v10l-5-3" /></svg><span>Video</span></span>`;
}

function eventAriaLabel(event, timeText) {
  const parts = [`Open details for ${event.title}`, timeText];
  if (event.calendar) parts.push(event.calendar);
  if (event.task) parts.push('task');
  if (meetingOnlyLinks(event).length) parts.push('video meeting');
  return parts.filter(Boolean).join(', ');
}

function slotStartFromPointer(container, clientY) {
  const rect = container.getBoundingClientRect();
  const offset = Math.max(0, Math.min(rect.height - 1, clientY - rect.top));
  const rawMinutes = HOUR_START * 60 + (offset / HOUR_PX) * 60;
  const rounded = Math.round(rawMinutes / 15) * 15;
  const minutes = Math.max(HOUR_START * 60, Math.min(HOUR_END * 60 - 15, rounded));
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

function alldayChip(event) {
  const classes = ['allday-chip'];
  if (event.kind === 'personal') classes.push('personal');
  if (event.source === 'demo') classes.push('is-demo');
  const meetingUrl = meetingOnlyLinks(event)[0]?.url || '';
  const join = meetingUrl
    ? `<a class="event-join" href="${escapeAttr(meetingUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeAttr(`Join ${event.title} meeting (opens in a new tab)`)}">Join</a>`
    : '';
  return `<div class="${classes.join(' ')}" style="--event-color:${escapeAttr(
    eventColor(event)
  )}">
    <button type="button" class="allday-open" data-open-event="${escapeAttr(
      eventKey(event)
    )}" aria-label="${escapeAttr(eventAriaLabel(event, 'All day'))}"></button>
    <span class="allday-label">All day</span>${calendarBadge(event)}${
      event.task ? '<span class="event-task">Task</span>' : ''
    }${videoIndicator(event)}<span class="allday-title">${escapeHtml(event.title)}</span>${join}
  </div>`;
}

function timelineMarkup(items) {
  const labels = [];
  for (let hour = HOUR_START; hour < HOUR_END; hour += 1) {
    labels.push(`<div class="hour-label"><span>${pad(hour)}:00</span></div>`);
  }
  const height = (HOUR_END - HOUR_START) * HOUR_PX;
  const blocks = items.map((item) => blockMarkup(item)).join('');
  return `<div class="timeline">
    <div class="timeline-hours">${labels.join('')}</div>
    <div class="timeline-track" data-slot-date="${state.date}" style="height:${height}px">${
      blocks || '<p class="week-note">No timed blocks inside this window.</p>'
    }</div>
  </div>`;
}

function buildBlocks(events) {
  const windowStart = HOUR_START * 60;
  const windowEnd = HOUR_END * 60;

  const items = events
    .map((event) => {
      const startClock = clockOf(event.start);
      const endClock = event.end ? clockOf(event.end) : plusMinutes(startClock, 30);
      const start = minutesOf(startClock);
      let finish = minutesOf(endClock);
      if (finish <= start) finish = start + 30;
      return {
        ev: event,
        startClock,
        endClock,
        clampedStart: Math.max(start, windowStart),
        clampedEnd: Math.min(finish, windowEnd),
      };
    })
    .filter((item) => item.clampedEnd > item.clampedStart)
    .sort((a, b) => a.clampedStart - b.clampedStart || a.clampedEnd - b.clampedEnd);

  const clusters = [];
  let cluster = [];
  let clusterEnd = -1;
  for (const item of items) {
    if (cluster.length && item.clampedStart >= clusterEnd) {
      clusters.push(cluster);
      cluster = [];
      clusterEnd = -1;
    }
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.clampedEnd);
  }
  if (cluster.length) clusters.push(cluster);

  for (const group of clusters) {
    const columns = [];
    for (const item of group) {
      let placed = false;
      for (let index = 0; index < columns.length; index += 1) {
        const column = columns[index];
        if (column[column.length - 1].clampedEnd <= item.clampedStart) {
          column.push(item);
          item.column = index;
          placed = true;
          break;
        }
      }
      if (!placed) {
        columns.push([item]);
        item.column = columns.length - 1;
      }
    }
    for (const item of group) item.columns = columns.length;
  }

  return { items };
}

function blockMarkup(item, options = {}) {
  const event = item.ev;
  const width = 100 / item.columns;
  const left = item.column * width;
  const top = ((item.clampedStart - HOUR_START * 60) / 60) * HOUR_PX;
  const height = Math.max(((item.clampedEnd - item.clampedStart) / 60) * HOUR_PX - 2, 36);
  const compact = options.compact || height < 58;

  const classes = ['event', event.kind === 'personal' ? 'personal' : 'work'];
  if (event.source === 'demo') classes.push('is-demo');
  if (compact) classes.push('is-compact');

  const timeText = `${fmtTime(item.startClock)} – ${fmtTime(item.endClock)}`;
  const duration = durationLabel(item.startClock, item.endClock);
  const meetingUrl = meetingOnlyLinks(event)[0]?.url || '';
  const join = meetingUrl
    ? `<a class="event-join" href="${escapeAttr(meetingUrl)}" target="_blank" rel="noopener noreferrer" title="Open the meeting link" aria-label="${escapeAttr(`Join ${event.title} meeting (opens in a new tab)`)}">Join</a>`
    : '';
  const meta = `<p class="event-meta">${calendarBadge(event)}${
    event.task ? '<span class="event-task">Task</span>' : ''
  }${event.location ? `<span class="event-place">${escapeHtml(event.location)}</span>` : ''}</p>`;
  const tooltip = [timeText, duration, event.title, event.calendar, event.location]
    .filter(Boolean)
    .join(' · ');

  return `<article class="${classes.join(' ')}"
    style="--event-color:${escapeAttr(eventColor(event))};top:${top.toFixed(
      1
    )}px;min-height:${height.toFixed(1)}px;left:calc(${left.toFixed(3)}% + 2px);width:calc(${width.toFixed(
      3
    )}% - 5px)"
    title="${escapeAttr(tooltip)}">
    <button type="button" class="event-open" data-open-event="${escapeAttr(
      eventKey(event)
    )}" aria-label="${escapeAttr(eventAriaLabel(event, timeText))}"></button>
    <div class="event-row"><span>${timeText}${
      duration ? ` · ${duration}` : ''
    }</span>${videoIndicator(event)}${join}</div>
    <h3 class="event-title">${escapeHtml(event.title)}</h3>
    ${meta}
  </article>`;
}

function renderWeek() {
  const monday = startOfWeek(state.date);
  const days = Array.from({ length: 5 }, (_, index) => addDays(monday, index));
  const height = (HOUR_END - HOUR_START) * HOUR_PX;

  const labels = [];
  for (let hour = HOUR_START; hour < HOUR_END; hour += 1) {
    labels.push(`<div class="hour-label"><span>${pad(hour)}:00</span></div>`);
  }

  const columns = days
    .map((day) => {
      const date = parseKey(day);
      const events = eventsForDay(day);
      const allDay = events.filter((event) => event.allDay);
      const { items } = buildBlocks(events.filter((event) => !event.allDay));

      const allday = allDay.length
        ? allDay
            .slice(0, 3)
            .map((event) => {
              const hasVideo = meetingOnlyLinks(event).length > 0;
              return `<button type="button" class="week-allday-chip" data-open-event="${escapeAttr(
                eventKey(event)
              )}" style="--event-color:${escapeAttr(eventColor(event))}" title="${escapeAttr(
                [event.title, event.calendar, hasVideo ? 'Video meeting' : ''].filter(Boolean).join(' · ')
              )}" aria-label="${escapeAttr(eventAriaLabel(event, 'All day'))}">${escapeHtml(event.title)}${
                hasVideo ? '<span class="week-video" aria-hidden="true"> ▶</span>' : ''
              }</button>`;
            })
            .join('')
        : '<span class="is-quiet">&nbsp;</span>';

      return `<div class="week-col">
        <div class="week-col-head ${isToday(day) ? 'is-today' : ''}">
          <span>${WEEKDAY_SHORT[(date.getDay() + 6) % 7]}</span>
          <strong>${date.getDate()}</strong>
          ${events.length ? `<span class="week-count">${events.length}</span>` : ''}
        </div>
        <div class="week-allday">${allday}</div>
        <div class="week-col-body" data-week-day="${day}" style="height:${height}px">
          ${items.map((item) => blockMarkup(item, { compact: true })).join('')}
        </div>
      </div>`;
    })
    .join('');

  els.weekGrid.innerHTML = `<div class="week-hours">${labels.join('')}</div>${columns}`;

  // Give every day the same all-day strip height so the time grid stays aligned.
  const alldayAreas = Array.from(els.weekGrid.querySelectorAll('.week-allday'));
  const alldayHeight = Math.max(22, ...alldayAreas.map((area) => area.scrollHeight));
  for (const area of alldayAreas) area.style.height = `${alldayHeight}px`;
  const hours = els.weekGrid.querySelector('.week-hours');
  if (hours) hours.style.paddingTop = `${48 + alldayHeight}px`;
}

function renderMonth() {
  const monthKey = state.date.slice(0, 7);
  const gridStart = startOfWeek(startOfMonth(state.date));
  const gridEnd = startOfWeek(addDays(endOfMonth(state.date), 6));

  const cells = [];
  let cursor = gridStart;
  let guard = 0;
  while (cursor <= gridEnd && guard < 42) {
    cells.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  while (cells.length % 7 !== 0) {
    cells.push(cursor);
    cursor = addDays(cursor, 1);
  }

  els.monthWeekdays.innerHTML = WEEKDAY_SHORT.map((day) => `<span>${day}</span>`).join('');

  els.monthGrid.innerHTML = cells
    .map((day) => {
      const date = parseKey(day);
      const events = eventsForDay(day);
      const chips = events
        .slice(0, 3)
        .map((event) => {
          const classes = ['month-chip'];
          if (event.kind === 'personal') classes.push('personal');
          if (event.source === 'demo') classes.push('is-demo');
          const time = event.allDay
            ? 'All day'
            : `${fmtTime(clockOf(event.start))} – ${fmtTime(clockOf(event.end))}`;
          const hasVideo = meetingOnlyLinks(event).length > 0;
          return `<button type="button" class="${classes.join(
            ' '
          )}" data-open-event="${escapeAttr(eventKey(event))}" aria-label="${escapeAttr(
            eventAriaLabel(event, time)
          )}" style="--event-color:${escapeAttr(eventColor(event))}" title="${escapeAttr(
            [time, event.title, event.calendar, event.location, hasVideo ? 'Video meeting' : '']
              .filter(Boolean)
              .join(' · ')
          )}"><b>${escapeHtml(time)}</b> ${escapeHtml(event.title)}${
            hasVideo ? '<span class="month-video" aria-hidden="true">▶</span>' : ''
          }</button>`;
        })
        .join('');
      const more =
        events.length > 3 ? `<span class="month-more">+${events.length - 3} more</span>` : '';

      const classes = ['month-cell'];
      if (day.slice(0, 7) !== monthKey) classes.push('is-outside');
      if (isToday(day)) classes.push('is-today');

      const preview = events
        .slice(0, 4)
        .map((event) => event.title)
        .join(' · ');
      return `<div class="${classes.join(' ')}" title="${escapeAttr(
        preview || longDate(day)
      )}">
        <button type="button" class="month-open" data-open-day="${day}" aria-label="Open ${escapeAttr(
          longDate(day)
        )}, ${events.length} events"></button>
        <span class="month-daynum">${date.getDate()}</span>
        <span class="month-events">${chips}${more}</span>
      </div>`;
    })
    .join('');
}

function feedStatusFor(feed, enabled) {
  const source = state.sources.find((item) => String(item.id) === String(feed.id));
  if (!enabled) {
    return { state: 'off', label: 'Hidden', detail: 'This calendar is hidden from the views.' };
  }
  if (source && source.status === 'error') {
    return {
      state: 'error',
      label: 'Unreadable — check link',
      detail: source.error || 'The feed could not be read.',
    };
  }
  if (source) {
    const count = Number(source.count) || 0;
    return {
      state: 'ok',
      label: `Connected · ${count} ${count === 1 ? 'event' : 'events'}`,
      detail: source.detail || `${count} events in this range`,
    };
  }
  return {
    state: 'pending',
    label: state.offline ? 'Connected · offline copy' : 'Connected · syncing…',
    detail: state.offline ? 'Showing the last saved schedule.' : 'Events are loading.',
  };
}

function feedRowMarkup(feed, local) {
  const id = escapeAttr(feed.id);
  const name = escapeHtml(feed.name);
  const color = escapeAttr(normalizeColor(feed.color));
  const enabled = feed.enabled !== false;
  const toggleAttr = local ? `data-toggle-local="${id}"` : `data-toggle-feed="${id}"`;
  const refreshAttr = local ? `data-refresh-local="${id}"` : `data-refresh-feed="${id}"`;
  const removeAttr = local ? `data-remove-local="${id}"` : `data-remove-feed="${id}"`;
  const kind = local ? 'Local' : feed.kind === 'personal' ? 'Personal' : 'Work';
  const where = local ? 'Uploaded .ics · this device' : feed.host || 'calendar feed';
  const sync = local
    ? 'Parsed in this browser'
    : feed.lastSynced
      ? syncedLabel(feed.lastSynced, false).replace('Last synced ', 'Synced ')
      : 'Not synced yet';
  const status = feedStatusFor(feed, enabled);

  return `<li class="feed-row${enabled ? '' : ' is-off'}">
    <span class="feed-color" style="--feed-color:${color}" aria-hidden="true"></span>
    <div class="feed-copy">
      <strong>${name}</strong>
      <span class="feed-status is-${status.state}" title="${escapeAttr(
        status.detail
      )}">${escapeHtml(status.label)}</span>
      <span class="muted"><span class="kind-badge">${kind}</span>${escapeHtml(where)} · ${escapeHtml(
        sync
      )}</span>
    </div>
    <div class="feed-actions">
      <label class="switch switch-small" title="Show ${name}">
        <input type="checkbox" ${toggleAttr} ${enabled ? 'checked' : ''} />
        <span class="switch-track" aria-hidden="true"></span>
        <span class="sr-only">Show ${name}</span>
      </label>
      <button
        class="btn btn-ghost btn-small feed-refresh-btn"
        type="button"
        ${refreshAttr}
        aria-label="Refresh Now: ${name}"
        title="Refresh Now: ${name}"
      >Refresh Now</button>
      <button
        class="btn btn-ghost btn-small btn-danger feed-remove-btn"
        type="button"
        ${removeAttr}
      >Remove</button>
    </div>
  </li>`;
}

function renderFeeds() {
  const rows = [
    ...state.feeds.map((feed) => feedRowMarkup(feed, false)),
    ...state.localCalendars.map((calendar) => feedRowMarkup(calendar, true)),
  ];

  els.feedList.innerHTML = rows.length
    ? rows.join('')
    : '<li class="empty-feed">No calendars yet. Add a feed above or upload an .ics file; the Demo Schedule is showing instead.</li>';

  updateCalendarCount();
}

/* ---------- comic actions ---------- */

function setComicBusy(busy, message) {
  els.generate.disabled = busy;
  els.shuffle.disabled = busy;
  els.comicGrid.setAttribute('aria-busy', String(busy));
  if (message !== undefined) els.comicStatus.textContent = message;
}

function stripPayload(strip) {
  return {
    theme: strip.theme,
    setId: strip.setId,
    title: strip.title,
    panels: strip.panels.map(({ side, scene, stamp, title, caption, bubble, screenTag, sfx }) => ({
      side,
      scene,
      stamp,
      title,
      caption,
      bubble,
      screenTag,
      sfx,
    })),
  };
}

async function makeStrip(persist) {
  setComicBusy(
    true,
    persist ? 'Generating today\'s strip…' : 'Shuffling the joke deck…'
  );
  state.comicNote = '';
  try {
    const result = await generateLocalStrip({
      date: state.date,
      theme: state.activeTheme,
      exclude: state.strip ? state.strip.setId : null,
      prefs: state.enginePrefs,
    });

    let strip = { ...result.strip, saved: false };
    if (persist) {
      try {
        const data = await api('/api/strip/save', {
          method: 'POST',
          body: JSON.stringify({ date: state.date, strip: stripPayload(strip) }),
        });
        strip = data.strip;
      } catch {
        state.comicNote = 'Only on this device until you reconnect.';
      }
    }

    state.strip = strip;
    rememberStrip(strip);
    const by =
      result.engine === 'device'
        ? 'on-device AI'
        : result.engine === 'api'
          ? 'your comic API'
          : 'the offline deck';
    state.comicNote = `${
      persist && strip.saved ? 'Featured' : persist ? 'Kept on this device' : 'Preview'
    } · written by ${by}${
      result.fellBack ? ' · offline deck stood in' : ''
    }`;
    announceStrip(
      strip,
      persist
        ? strip.saved
          ? 'New featured strip'
          : 'New strip kept on this device'
        : 'New preview strip'
    );
  } catch (error) {
    toast(error.message || 'The comic engine could not finish.');
  } finally {
    setComicBusy(false);
    renderComic();
  }
}

async function generateStrip() {
  await makeStrip(true);
}

async function shuffleStrip() {
  await makeStrip(false);
}

/* ---------- toast ---------- */

let toastTimer = null;

function toast(message) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    els.toast.hidden = true;
  }, 3400);
}

/* ---------- dialog ---------- */

function showFeedError(message, field = null) {
  els.feedError.textContent = message;
  els.feedError.hidden = !message;
  for (const input of [els.feedName, els.feedUrl, els.icsFile]) {
    if (input) input.setAttribute('aria-invalid', 'false');
  }
  if (field) field.setAttribute('aria-invalid', 'true');
}

const dialogState = { provider: 'google', invoker: null };
const eventDialogState = { invoker: null, event: null };
const eventFormState = { invoker: null, editingId: null, attendees: [] };
const reminderState = { invoker: null };
let copyTimer = null;
let reminderTimer = null;

function selectedColor() {
  const checked = els.feedColorRow
    ? els.feedColorRow.querySelector('input[name="feed-color"]:checked')
    : null;
  return normalizeColor(checked ? checked.value : FEED_COLORS[0]);
}

function normalizeFeedInput(value) {
  let next = String(value || '').trim();
  if (/^webcal:\/\//i.test(next)) next = next.replace(/^webcal:/i, 'https:');
  if (/^http:\/\//i.test(next)) next = next.replace(/^http:/i, 'https:');
  return next;
}

function feedSubmitLabel() {
  return dialogState.provider === 'upload' ? 'Import .ics file' : 'Save Feed';
}

function setFeedFormStatus(message, state = 'needs') {
  if (!els.feedFormStatus) return;
  els.feedFormStatus.textContent = message;
  els.feedFormStatus.className = `feed-form-status is-${state}`;
}

function updateFeedFormStatus() {
  if (!els.feedFormStatus) return;
  if (dialogState.provider === 'upload') {
    const file = els.icsFile && els.icsFile.files ? els.icsFile.files[0] : null;
    setFeedFormStatus(
      file ? `Ready to import ${file.name}` : 'Needs .ics file',
      file ? 'ready' : 'needs'
    );
    if (els.icsFile) els.icsFile.setAttribute('aria-invalid', String(!file));
    if (els.feedUrl) els.feedUrl.setAttribute('aria-invalid', 'false');
    return;
  }
  const value = normalizeFeedInput(els.feedUrl ? els.feedUrl.value : '');
  if (els.icsFile) els.icsFile.setAttribute('aria-invalid', 'false');
  if (!value) {
    setFeedFormStatus('Needs .ics URL', 'needs');
    if (els.feedUrl) els.feedUrl.setAttribute('aria-invalid', 'false');
    return;
  }
  if (!/^https:\/\//i.test(value)) {
    setFeedFormStatus('Invalid URL — must start with https://', 'invalid');
    if (els.feedUrl) els.feedUrl.setAttribute('aria-invalid', 'true');
    return;
  }
  setFeedFormStatus('Ready to save feed', 'ready');
  if (els.feedUrl) els.feedUrl.setAttribute('aria-invalid', 'false');
}

function announceFeed(message) {
  if (!els.feedActionStatus) return;
  els.feedActionStatus.textContent = message;
}

function selectProvider(name, { focus = false } = {}) {
  const provider = ['google', 'outlook', 'icloud', 'upload'].includes(name) ? name : 'google';
  dialogState.provider = provider;

  for (const tab of els.providerTabs) {
    const active = tab.dataset.provider === provider;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && focus) tab.focus();
  }
  for (const panel of els.providerPanels) {
    panel.hidden = panel.id !== `provider-${provider}`;
  }

  const upload = provider === 'upload';
  if (els.feedUrlField) els.feedUrlField.hidden = upload;
  if (els.feedFileField) els.feedFileField.hidden = !upload;
  if (els.feedName) els.feedName.placeholder = upload ? 'Personal (optional)' : 'Work';
  if (els.feedSubmit) els.feedSubmit.textContent = feedSubmitLabel();
  showFeedError('');
  updateFeedFormStatus();
}

function trapFocusIn(dialog, event) {
  if (event.key !== 'Tab') return;
  const focusables = Array.from(
    dialog.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((element) => !element.hidden && element.offsetParent !== null);
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function trapDialogFocus(event) {
  trapFocusIn(els.dialog, event);
}

function trapEventDialogFocus(event) {
  trapFocusIn(els.eventDialog, event);
}

function trapEventFormFocus(event) {
  trapFocusIn(els.eventFormDialog, event);
}

function trapReminderFocus(event) {
  trapFocusIn(els.reminderDialog, event);
}

function openReminders(invoker) {
  reminderState.invoker = invoker instanceof HTMLElement ? invoker : document.activeElement;
  renderReminderSettings();
  announceReminder('');
  if (!els.reminderDialog.open) els.reminderDialog.showModal();
  els.remindersBtn.setAttribute('aria-expanded', 'true');
  const initial = els.reminderEnable.disabled ? els.reminderClose : els.reminderEnable;
  if (initial) initial.focus();
}

function closeReminders() {
  if (els.reminderDialog.open) els.reminderDialog.close();
}

async function openDialog(invoker) {
  dialogState.invoker = invoker instanceof HTMLElement ? invoker : document.activeElement;
  showFeedError('');
  applyCalendarPrefs();
  selectProvider(dialogState.provider);
  await loadFeeds();
  if (!els.dialog.open) els.dialog.showModal();
  els.calendarBtn.setAttribute('aria-expanded', 'true');
  els.connect.setAttribute('aria-expanded', 'true');
  const activeTab = els.providerTabs.find(
    (tab) => tab.dataset.provider === dialogState.provider
  );
  if (activeTab) activeTab.focus();
}

function eventDateText(event) {
  const start = event.date || todayKey();
  const end =
    event.endDate && event.endDate !== start && event.endDate !== addDays(start, 1)
      ? addDays(event.endDate, -1)
      : '';
  return end && end !== start ? `${longDate(start)} – ${longDate(end)}` : longDate(start);
}

function eventTimeText(event) {
  if (event.allDay) return 'All day';
  const endDate =
    event.endDate && event.endDate !== event.date ? ` (${shortDate(event.endDate)})` : '';
  return `${fmtTime(clockOf(event.start))} – ${fmtTime(clockOf(event.end))}${endDate}`;
}

function eventDurationText(event) {
  if (event.allDay) {
    const start = parseKey(event.date).getTime();
    const end = parseKey(event.endDate || addDays(event.date, 1)).getTime();
    const days = Math.max(1, Math.round((end - start) / 86400000));
    return days === 1 ? '1 day' : `${days} days`;
  }
  const start = minutesOf(clockOf(event.start));
  let end = minutesOf(clockOf(event.end));
  if (end < start) end += 24 * 60;
  const minutes = Math.max(0, end - start);
  if (!minutes) return '—';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours && rest) return `${hours}h ${rest}m`;
  if (hours) return `${hours}h`;
  return `${rest}m`;
}

function findEventByKey(key) {
  return state.events.find((event) => eventKey(event) === key) || null;
}

function renderEventDialog(event) {
  const links = meetingLinksFor(event);

  els.eventDialogEyebrow.textContent = eventDateText(event);
  els.eventDialogTitle.textContent = event.title || 'Untitled event';
  els.eventFacts.innerHTML = `
    <div class="event-fact"><span>Date</span><strong>${escapeHtml(eventDateText(event))}</strong></div>
    <div class="event-fact"><span>Time</span><strong>${escapeHtml(eventTimeText(event))}</strong></div>
    <div class="event-fact"><span>Duration</span><strong>${escapeHtml(
      eventDurationText(event)
    )}</strong></div>
    <div class="event-fact"><span>Calendar</span><div class="event-fact-cal">${calendarBadge(
      event
    )}</div></div>
    ${
      event.task
        ? '<div class="event-fact"><span>Type</span><strong>Task</strong></div>'
        : ''
    }`;

  els.eventLocation.textContent = event.location || '';
  els.eventLocationWrap.hidden = !event.location;

  els.eventLinksTitle.textContent = links.some((link) => isVideoPlatform(link.platform))
    ? 'Meeting links'
    : 'Links';
  els.eventLinks.innerHTML = links
    .map(
      (link) => `<li class="event-link-row">
        <a class="event-link-btn" href="${escapeAttr(
          link.url
        )}" target="_blank" rel="noopener noreferrer">
          <span class="event-link-label">${escapeHtml(link.platform || 'Link')}</span>
          <span class="event-link-url">${escapeHtml(link.url)}</span>
        </a>
        <button type="button" class="btn btn-ghost event-copy" data-copy-url="${escapeAttr(
          link.url
        )}">Copy link</button>
      </li>`
    )
    .join('');
  els.eventLinksWrap.hidden = links.length === 0;
  els.eventCopyStatus.textContent = '';

  els.eventNotes.textContent = event.description || '';
  els.eventNotesWrap.hidden = !event.description;
}

function openEventDialog(event, invoker) {
  if (!event) return;
  eventDialogState.invoker = invoker instanceof HTMLElement ? invoker : document.activeElement;
  eventDialogState.event = event;
  renderEventDialog(event);
  els.eventUserActions.hidden = event.source !== 'user';
  if (!els.eventDialog.open) els.eventDialog.showModal();
  els.eventDialogClose.focus();
}

function openEventByKey(key, invoker) {
  const event = findEventByKey(key);
  if (!event) {
    toast('That event is no longer available.');
    return;
  }
  openEventDialog(event, invoker);
}

function defaultStartClock() {
  const now = new Date();
  let minutes = now.getHours() * 60 + now.getMinutes();
  minutes = Math.ceil(minutes / 15) * 15;
  if (
    state.date !== todayKey() ||
    minutes < HOUR_START * 60 ||
    minutes > (HOUR_END - 1) * 60
  ) {
    return '09:00';
  }
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

function syncSwitchAria() {
  for (const input of document.querySelectorAll('input[role="switch"]')) {
    input.setAttribute('aria-checked', String(input.checked));
  }
}

function showEventFormError(message, field = null) {
  els.eventFormError.textContent = message;
  els.eventFormError.hidden = !message;
  for (const input of [
    els.eventFormTitleInput,
    els.eventFormDate,
    els.eventFormStart,
    els.eventFormEnd,
    els.eventFormMeetingUrl,
  ]) {
    if (input) input.setAttribute('aria-invalid', 'false');
  }
  if (field) field.setAttribute('aria-invalid', 'true');
}

function meetingHint(provider) {
  if (provider === 'google') return 'Leave the URL blank to use a new Google Meet link.';
  if (provider === 'teams') return 'Paste a teams.microsoft.com or teams.live.com link, or open Teams to create one.';
  if (provider === 'custom') return 'Paste a full https:// meeting URL.';
  if (provider === 'none') return 'Leave the provider as None for an in-person event.';
  return 'The saved room link for this provider is attached automatically.';
}

function defaultMeetingFor(provider) {
  const defaults = readMeetingDefaults();
  return defaults[provider] || (provider === 'google' ? 'https://meet.google.com/new' : '');
}

function updateDefaultStatus(provider) {
  const field = els.meetingDefaultFields[provider];
  if (!field) return;
  const status = meetingUrlStatus(provider, field.value);
  const label = els.eventFormDialog.querySelector(
    `[data-default-status="${provider}"]`
  );
  const detail = els.eventFormDialog.querySelector(
    `[data-default-detail="${provider}"]`
  );
  const test = els.eventFormDialog.querySelector(
    `[data-test-default="${provider}"]`
  );
  if (label) {
    label.textContent = status.label;
    label.className = `meeting-status is-${status.state}`;
  }
  if (detail) {
    detail.textContent =
      status.state === 'needs'
        ? ''
        : status.detail ||
          (status.state === 'ready'
            ? `Stored in this browser · ${new URL(status.url).hostname}`
            : '');
  }
  field.setAttribute('aria-invalid', String(status.state === 'invalid'));
  if (test) {
    test.disabled = status.state !== 'ready';
    test.dataset.url = status.url;
    test.dataset.provider = provider;
  }
}

function renderMeetingDefaultStatuses() {
  for (const provider of DEFAULT_PROVIDERS) updateDefaultStatus(provider);
}

function updateMeetingControls() {
  const provider = els.eventFormProvider.value;
  const status = meetingUrlStatus(provider, els.eventFormMeetingUrl.value);
  const supportsDefault = DEFAULT_PROVIDERS.includes(provider);

  els.eventFormProviderStatus.textContent = status.label;
  els.eventFormProviderStatus.className = `meeting-status is-${status.state}`;
  els.eventFormProviderStatus.dataset.state = status.state;
  els.eventFormMeetingBadge.hidden = status.state !== 'ready';
  if (status.state === 'ready') {
    els.eventFormMeetingBadge.textContent =
      provider === 'teams'
        ? 'Teams link attached'
        : provider === 'custom'
          ? 'Custom link attached'
          : `${PROVIDER_SHORT_LABELS[provider]} link attached`;
  }

  els.eventFormSaveDefaultWrap.hidden = !supportsDefault;
  els.eventFormSaveDefault.disabled = !supportsDefault;
  els.eventFormTestLink.disabled = status.state !== 'ready';
  els.eventFormTestLink.dataset.url = status.url;
  els.eventFormTestLink.dataset.provider = provider;
  els.eventFormMeetingUrl.setAttribute(
    'aria-invalid',
    String(status.state === 'invalid')
  );

  const openUrl = PROVIDER_OPEN_URLS[provider] || '';
  els.eventFormOpenProvider.hidden = !openUrl;
  if (openUrl) {
    els.eventFormOpenProvider.href = openUrl;
    els.eventFormOpenProvider.textContent = `Open ${PROVIDER_SHORT_LABELS[provider]} ↗`;
  }
  els.eventFormMeetingHint.textContent = status.detail || meetingHint(provider);
}

function applyMeetingProviderDefault(provider) {
  if (provider === 'none') {
    els.eventFormMeetingUrl.value = '';
  } else if (provider !== 'custom') {
    els.eventFormMeetingUrl.value = defaultMeetingFor(provider);
  }
  updateMeetingControls();
}

function testEventMeetingLink() {
  const provider = els.eventFormProvider.value;
  const status = meetingUrlStatus(provider, els.eventFormMeetingUrl.value);
  if (status.state !== 'ready') {
    els.eventFormMeetingHint.textContent = status.detail || status.label;
    els.eventFormMeetingUrl.focus();
    return;
  }
  window.open(status.url, '_blank', 'noopener,noreferrer');
  els.eventFormMeetingHint.textContent = 'Test link opened in a new tab.';
}

function testDefaultMeetingLink(provider, button) {
  const status = meetingUrlStatus(provider, button.dataset.url || '');
  if (status.state !== 'ready') {
    updateDefaultStatus(provider);
    return;
  }
  window.open(status.url, '_blank', 'noopener,noreferrer');
  els.meetingDefaultsStatus.textContent = `${PROVIDER_SHORT_LABELS[provider]} test link opened in a new tab.`;
}

function renderAttendeeChips() {
  const attendees = eventFormState.attendees;
  els.eventFormAttendees.innerHTML = attendees
    .map(
      (email) => `<button type="button" class="attendee-chip" data-remove-attendee="${escapeAttr(
        email
      )}" aria-label="Remove ${escapeAttr(email)}">${escapeHtml(email)} <span aria-hidden="true">×</span></button>`
    )
    .join('');

  const recent = readRecentAttendees()
    .filter((email) => !attendees.includes(email))
    .slice(0, 8);
  els.eventFormRecentWrap.hidden = recent.length === 0;
  els.eventFormRecent.innerHTML = recent
    .map(
      (email) => `<button type="button" class="recent-attendee" data-recent-attendee="${escapeAttr(
        email
      )}">${escapeHtml(email)}</button>`
    )
    .join('');
}

function addAttendee(raw) {
  const candidates = String(raw || '')
    .split(/[,;]/)
    .map((email) => email.trim())
    .filter(Boolean);
  if (!candidates.length) return true;
  const valid = normalizeAttendees([...eventFormState.attendees, ...candidates]);
  if (valid.length === eventFormState.attendees.length) {
    showEventFormError('Use a valid email address, for example name@example.com.');
    els.eventFormAttendeeInput.focus();
    return false;
  }
  eventFormState.attendees = valid;
  rememberRecentAttendees(valid);
  els.eventFormAttendeeInput.value = '';
  showEventFormError('');
  renderAttendeeChips();
  return true;
}

function syncEventFormAllDay() {
  const allDay = els.eventFormAllDay.checked;
  els.eventFormStart.disabled = allDay;
  els.eventFormEnd.disabled = allDay;
  els.eventFormAllDay.setAttribute('aria-checked', String(allDay));
}

function loadMeetingDefaultsIntoForm() {
  const defaults = readMeetingDefaults();
  for (const [provider, field] of Object.entries(els.meetingDefaultFields)) {
    if (field) field.value = defaults[provider] || '';
  }
  els.meetingDefaultsStatus.textContent = '';
  renderMeetingDefaultStatuses();
}

function openEventForm({ event = null, date = state.date, start = '', invoker = null } = {}) {
  const editing = Boolean(event && event.id);
  eventFormState.invoker = invoker instanceof HTMLElement ? invoker : document.activeElement;
  eventFormState.editingId = editing ? event.id : null;
  eventFormState.attendees = editing ? normalizeAttendees(event.attendees) : [];

  els.eventForm.reset();
  els.eventFormTitleInput.value = editing ? event.title : '';
  els.eventFormDate.value = editing ? event.date : date || state.date;
  const startClock = editing ? event.startTime || clockOf(event.start) : start || defaultStartClock();
  const endClock = editing
    ? event.endTime || clockOf(event.end)
    : plusMinutes(startClock, 60);
  els.eventFormStart.value = startClock;
  els.eventFormEnd.value = endClock;
  els.eventFormAllDay.checked = editing ? Boolean(event.allDay) : false;
  els.eventFormTask.checked = editing ? Boolean(event.task) : false;
  els.eventFormCategory.value = editing ? event.category || 'Work' : 'Work';
  els.eventFormLocation.value = editing ? event.location || '' : '';
  els.eventFormNotes.value = editing ? event.description || '' : '';
  els.eventFormProvider.value = editing ? providerFromEvent(event) : 'none';
  els.eventFormMeetingUrl.value = editing
    ? event.meetingUrl || (event.meetingLinks && event.meetingLinks[0]?.url) || ''
    : '';

  els.eventFormEyebrow.textContent = editing ? 'My calendar' : 'Quick create';
  els.eventFormTitle.textContent = editing ? 'Edit event' : 'New event';
  els.eventFormSave.textContent = editing ? 'Save changes' : 'Create event';
  showEventFormError('');
  renderAttendeeChips();
  loadMeetingDefaultsIntoForm();
  syncEventFormAllDay();
  updateMeetingControls();

  if (!els.eventFormDialog.open) els.eventFormDialog.showModal();
  if (els.newEventBtn) els.newEventBtn.setAttribute('aria-expanded', 'true');
  if (els.eventEdit) els.eventEdit.setAttribute('aria-expanded', 'true');
  syncSwitchAria();
  els.eventFormTitleInput.focus();
}

function closeEventForm() {
  if (els.eventFormDialog.open) els.eventFormDialog.close();
  if (els.newEventBtn) els.newEventBtn.setAttribute('aria-expanded', 'false');
  if (els.eventEdit) els.eventEdit.setAttribute('aria-expanded', 'false');
}

function wipeAppLocalData() {
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith('morning-standup.')) window.localStorage.removeItem(key);
    }
  } catch {
    // Private mode may refuse storage; the server reset still completes.
  }
}

async function clearAllLocalData() {
  if (!window.confirm('Clear all connected calendars, events, and browser data? This cannot be undone.')) {
    return;
  }
  const button = els.clearAllData;
  if (button) button.disabled = true;
  if (els.clearDataStatus) els.clearDataStatus.textContent = 'Clearing all local data…';
  state.clearing = true;
  try {
    window.sessionStorage.setItem(CLEAR_PENDING_KEY, '1');
  } catch {
    // The page reload below still clears app-owned keys.
  }
  wipeAppLocalData();

  try {
    await api('/api/reset', {
      method: 'POST',
      body: JSON.stringify({ confirm: true }),
    });
  } catch {
    // Browser-owned data is still cleared if the local server is offline.
  }
  wipeAppLocalData();

  try {
    if (window.caches) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
    if (window.indexedDB && indexedDB.databases) {
      const databases = await indexedDB.databases();
      await Promise.all(
        databases
          .filter((database) => database.name)
          .map(
            (database) =>
              new Promise((resolve) => {
                const request = indexedDB.deleteDatabase(database.name);
                request.onsuccess = request.onerror = request.onblocked = resolve;
              })
          )
      );
    }
  } catch {
    // A storage restriction must not trap the user in old data.
  }

  window.location.replace(new URL('./?cleared=1', import.meta.url).href);
}

function eventFormValues() {
  const title = cleanUserText(els.eventFormTitleInput.value, 120);
  if (!title) {
    showEventFormError('Add a title or subject for this event.', els.eventFormTitleInput);
    els.eventFormTitleInput.focus();
    return null;
  }

  const date = els.eventFormDate.value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    showEventFormError('Choose a valid date.', els.eventFormDate);
    els.eventFormDate.focus();
    return null;
  }

  const allDay = els.eventFormAllDay.checked;
  const startTime = els.eventFormStart.value;
  const endTime = els.eventFormEnd.value;
  if (!allDay) {
    if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
      showEventFormError('Add a start and end time, or switch on All day.', els.eventFormStart);
      els.eventFormStart.focus();
      return null;
    }
    if (minutesOf(endTime) <= minutesOf(startTime)) {
      showEventFormError('End time must be after the start time.', els.eventFormEnd);
      els.eventFormEnd.focus();
      return null;
    }
  }

  const provider = Object.prototype.hasOwnProperty.call(EVENT_PROVIDERS, els.eventFormProvider.value)
    ? els.eventFormProvider.value
    : 'none';
  const rawMeetingUrl = els.eventFormMeetingUrl.value.trim();
  let meetingUrl = '';
  if (provider !== 'none') {
    let status = meetingUrlStatus(provider, rawMeetingUrl);
    if (provider === 'google' && status.state === 'needs') {
      status = meetingUrlStatus(provider, 'https://meet.google.com/new');
    }
    if (status.state !== 'ready') {
      updateMeetingControls();
      showEventFormError(status.detail || status.label, els.eventFormMeetingUrl);
      els.eventFormMeetingUrl.focus();
      return null;
    }
    meetingUrl = status.url;
  }

  const category = cleanUserText(els.eventFormCategory.value, 40) || 'Work';
  const existing = eventFormState.editingId
    ? state.userEvents.find((event) => event.id === eventFormState.editingId)
    : null;
  const now = new Date().toISOString();
  const start = allDay ? date : `${date}T${startTime}:00`;
  const endDate = allDay ? addDays(date, 1) : date;
  const end = allDay ? endDate : `${date}T${endTime}:00`;

  return {
    event: normalizeUserEvent({
      id: existing ? existing.id : `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      date,
      endDate,
      start,
      end,
      startTime: allDay ? '00:00' : startTime,
      endTime: allDay ? '23:59' : endTime,
      allDay,
      task: els.eventFormTask.checked,
      category,
      color: categoryColor(category),
      attendees: eventFormState.attendees,
      location: cleanUserText(els.eventFormLocation.value, 200),
      description: cleanUserNotes(els.eventFormNotes.value, 8000),
      meetingProvider: provider,
      meetingUrl,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    }),
    isEdit: Boolean(existing),
  };
}

function saveEventForm() {
  const values = eventFormValues();
  if (!values || !values.event) return;
  const isEdit = values.isEdit;
  const provider = values.event.meetingProvider;
  const savedDefault =
    els.eventFormSaveDefault.checked &&
    DEFAULT_PROVIDERS.includes(provider) &&
    Boolean(values.event.meetingUrl);
  if (savedDefault) {
    const defaults = readMeetingDefaults();
    defaults[provider] = values.event.meetingUrl;
    saveMeetingDefaults(defaults);
  }
  closeEventForm();
  persistUserEvent(values.event, isEdit);
  toast(
    isEdit
      ? `Event updated.${savedDefault ? ' Default link saved in this browser.' : ''}`
      : `Event created.${savedDefault ? ' Default link saved in this browser.' : ''}`
  );
}

async function deleteCurrentEvent() {
  const event = eventDialogState.event;
  if (!event || event.source !== 'user') return;
  if (!window.confirm(`Delete “${event.title}”? This cannot be undone.`)) return;
  const trigger = eventDialogState.invoker;
  els.eventDialog.close();
  await deleteUserEvent(event);
  toast('Event deleted.');
  if (trigger && document.contains(trigger)) trigger.focus();
}

function editCurrentEvent() {
  const event = eventDialogState.event;
  if (!event || event.source !== 'user') return;
  const trigger = eventDialogState.invoker;
  els.eventDialog.close();
  openEventForm({ event, invoker: trigger });
}

function icsEscape(value) {
  return String(value == null ? '' : value)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function icsDatePart(key) {
  return String(key || todayKey()).replace(/-/g, '');
}

function icsClock(clock) {
  return String(clock || '09:00').replace(':', '');
}

function icsFold(line) {
  const parts = [];
  let remaining = String(line);
  while (remaining.length > 75) {
    parts.push(remaining.slice(0, 75));
    remaining = ` ${remaining.slice(75)}`;
  }
  parts.push(remaining);
  return parts.join('\r\n');
}

function eventToIcs(event) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Morning Standup//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${event.id}@morning-standup`,
    `DTSTAMP:${stamp}`,
  ];

  if (event.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${icsDatePart(event.date)}`);
    lines.push(`DTEND;VALUE=DATE:${icsDatePart(event.endDate || addDays(event.date, 1))}`);
  } else {
    const startTime = event.startTime || clockOf(event.start);
    const endTime = event.endTime || clockOf(event.end);
    lines.push(`DTSTART:${icsDatePart(event.date)}T${icsClock(startTime)}00`);
    lines.push(`DTEND:${icsDatePart(event.date)}T${icsClock(endTime)}00`);
  }

  lines.push(`SUMMARY:${icsEscape(event.title)}`);
  const joinDescription = event.meetingUrl
    ? `${
        event.meetingProvider && event.meetingProvider !== 'none'
          ? `${providerLabel(event.meetingProvider)} join link: `
          : 'Join link: '
      }${event.meetingUrl}`
    : '';
  const description = [event.description, joinDescription].filter(Boolean).join('\n\n');
  if (description) lines.push(`DESCRIPTION:${icsEscape(description)}`);
  if (event.location) lines.push(`LOCATION:${icsEscape(event.location)}`);
  if (event.meetingUrl) lines.push(`URL:${event.meetingUrl}`);
  if (event.category) lines.push(`CATEGORIES:${icsEscape(event.category)}`);
  if (event.task) lines.push('STATUS:NEEDS-ACTION');
  for (const attendee of normalizeAttendees(event.attendees)) {
    lines.push(`ATTENDEE;CN=${icsEscape(attendee)}:mailto:${attendee}`);
  }
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return `${lines.map(icsFold).join('\r\n')}\r\n`;
}

function downloadIcs(event) {
  if (!event) return;
  const blob = new Blob([eventToIcs(event)], { type: 'text/calendar;charset=utf-8' });
  const link = document.createElement('a');
  const slug =
    String(event.title || 'morning-standup-event')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'morning-standup-event';
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = `${slug}.ics`;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Downloading .ics file.');
}

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall through to the selection-based copy path.
    }
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.append(area);
  area.select();
  const copied = document.execCommand('copy');
  area.remove();
  if (!copied) throw new Error('Copy failed');
}

async function importIcsFile(file) {
  if (!file) throw new Error('Choose an .ics file first.');
  if (file.size > MAX_LOCAL_ICS) {
    throw new Error('That calendar file is larger than 2 MB. Export a smaller date range.');
  }
  const text = await file.text();
  if (!/BEGIN:VCALENDAR/i.test(text) && !/BEGIN:VEVENT/i.test(text)) {
    throw new Error('That file does not look like an iCalendar (.ics) file.');
  }
  const parsed = parseICS(text);
  if (!parsed.length) throw new Error('That .ics file has no events to import.');

  const label =
    els.feedName.value.trim() ||
    file.name.replace(/\.ics$/i, '').replace(/[-_]+/g, ' ').trim().slice(0, 80) ||
    'Uploaded calendar';
  const firstRealCalendar = state.feeds.length === 0 && state.localCalendars.length === 0;
  const calendar = {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: label,
    kind: els.feedKind.value === 'personal' ? 'personal' : 'work',
    color: selectedColor(),
    enabled: true,
    text,
    addedAt: new Date().toISOString(),
  };
  saveLocalCalendars([...state.localCalendars, calendar]);

  if (firstRealCalendar && state.demo) {
    try {
      const data = await api('/api/settings', {
        method: 'POST',
        body: JSON.stringify({ demo: false }),
      });
      state.demo = Boolean(data.settings.demo);
      if (els.demoToggle) els.demoToggle.checked = state.demo;
    } catch {
      // Keep the demo on if the setting could not be saved.
    }
  }

  renderFeeds();
  await loadEvents(true);
  return calendar;
}

function syncDemoToggle() {
  if (els.demoToggle) {
    els.demoToggle.checked = state.demo;
    els.demoToggle.setAttribute('aria-checked', String(state.demo));
  }
  renderAgenda();
}

/* ---------- events ---------- */

function bind() {
  for (const button of els.segs) {
    button.addEventListener('click', async () => {
      if (state.view === button.dataset.view) return;
      state.view = button.dataset.view;
      state.activeTheme = null;
      render();
      await Promise.all([
        state.view === 'day' ? loadStrip() : Promise.resolve(),
        loadEvents(),
      ]);
    });
  }

  els.prev.addEventListener('click', () => step(-1));
  els.next.addEventListener('click', () => step(1));
  els.today.addEventListener('click', () => {
    state.date = todayKey();
    navigate();
  });

  els.newEventBtn.addEventListener('click', () => openEventForm({ invoker: els.newEventBtn }));
  els.calendarBtn.addEventListener('click', () => openDialog(els.calendarBtn));
  els.connect.addEventListener('click', () => openDialog(els.connect));
  els.remindersBtn.addEventListener('click', () => openReminders(els.remindersBtn));
  els.reminderDialog.addEventListener('keydown', trapReminderFocus);
  els.reminderDialog.addEventListener('close', () => {
    els.remindersBtn.setAttribute('aria-expanded', 'false');
    const target = reminderState.invoker;
    reminderState.invoker = null;
    if (target && typeof target.focus === 'function' && document.contains(target)) {
      target.focus();
    }
  });
  els.reminderClose.addEventListener('click', closeReminders);
  els.reminderEnable.addEventListener('click', () => void enableOsNotifications());
  els.reminderTest.addEventListener('click', () => void sendTestNotification());
  els.reminderDisable.addEventListener('click', disableReminders);
  els.reminderLead.addEventListener('change', () => {
    const lead = Number(els.reminderLead.value);
    if (!REMINDER_LEADS.includes(lead)) return;
    saveReminderPrefs({ leadMinutes: lead });
    renderReminderSettings();
    announceReminder(`Reminder lead time set to ${lead} minutes before start.`);
    void checkReminders();
  });
  els.upNextOpen.addEventListener('click', () => {
    openEventByKey(els.upNextOpen.dataset.eventKey || '', els.upNextOpen);
  });
  els.dialog.addEventListener('keydown', trapDialogFocus);
  els.dialog.addEventListener('close', () => {
    els.calendarBtn.setAttribute('aria-expanded', 'false');
    els.connect.setAttribute('aria-expanded', 'false');
    const target = dialogState.invoker;
    dialogState.invoker = null;
    if (target && typeof target.focus === 'function' && document.contains(target)) {
      target.focus();
    }
  });

  els.eventDialog.addEventListener('keydown', trapEventDialogFocus);
  els.eventDialogClose.addEventListener('click', () => els.eventDialog.close());
  els.eventDialog.addEventListener('close', () => {
    const target = eventDialogState.invoker;
    eventDialogState.invoker = null;
    if (target && typeof target.focus === 'function' && document.contains(target)) {
      target.focus();
    }
  });
  els.eventLinks.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-copy-url]');
    if (!button) return;
    const original = button.textContent;
    try {
      await copyText(button.dataset.copyUrl || '');
      button.textContent = 'Copied';
      els.eventCopyStatus.textContent = 'Link copied to clipboard.';
      window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(() => {
        button.textContent = original;
        els.eventCopyStatus.textContent = '';
      }, 2400);
    } catch {
      els.eventCopyStatus.textContent = 'Could not copy the link. Select it and copy manually.';
    }
  });
  els.eventFormDialog.addEventListener('keydown', trapEventFormFocus);
  els.eventFormDialog.addEventListener('close', () => {
    els.newEventBtn.setAttribute('aria-expanded', 'false');
    els.eventEdit.setAttribute('aria-expanded', 'false');
    const target = eventFormState.invoker;
    eventFormState.invoker = null;
    if (target && typeof target.focus === 'function' && document.contains(target)) {
      target.focus();
    }
  });
  els.eventFormClose.addEventListener('click', closeEventForm);
  els.eventFormCancel.addEventListener('click', closeEventForm);
  els.eventForm.addEventListener('submit', (event) => {
    event.preventDefault();
    saveEventForm();
  });
  els.eventFormAllDay.addEventListener('change', syncEventFormAllDay);
  els.eventFormProvider.addEventListener('change', () =>
    applyMeetingProviderDefault(els.eventFormProvider.value)
  );
  els.eventFormMeetingUrl.addEventListener('input', updateMeetingControls);
  els.eventFormTestLink.addEventListener('click', testEventMeetingLink);
  for (const [provider, field] of Object.entries(els.meetingDefaultFields)) {
    if (field) {
      field.addEventListener('input', () => updateDefaultStatus(provider));
    }
  }
  els.eventFormDialog.addEventListener('click', (event) => {
    const test = event.target.closest('[data-test-default]');
    if (!test) return;
    testDefaultMeetingLink(test.dataset.provider, test);
  });
  els.eventFormAttendeeAdd.addEventListener('click', () =>
    addAttendee(els.eventFormAttendeeInput.value)
  );
  els.eventFormAttendeeInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addAttendee(els.eventFormAttendeeInput.value);
    } else if (
      event.key === 'Backspace' &&
      !els.eventFormAttendeeInput.value &&
      eventFormState.attendees.length
    ) {
      eventFormState.attendees.pop();
      renderAttendeeChips();
    }
  });
  els.eventFormAttendees.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-remove-attendee]');
    if (!chip) return;
    eventFormState.attendees = eventFormState.attendees.filter(
      (email) => email !== chip.dataset.removeAttendee
    );
    renderAttendeeChips();
  });
  els.eventFormRecent.addEventListener('click', (event) => {
    const recent = event.target.closest('[data-recent-attendee]');
    if (!recent) return;
    addAttendee(recent.dataset.recentAttendee);
  });
  els.meetingDefaultsSave.addEventListener('click', () => {
    const defaults = {};
    let firstInvalid = null;
    for (const provider of DEFAULT_PROVIDERS) {
      const field = els.meetingDefaultFields[provider];
      const status = meetingUrlStatus(provider, field ? field.value : '');
      updateDefaultStatus(provider);
      if (status.state === 'invalid') {
        firstInvalid = firstInvalid || field;
        continue;
      }
      if (status.state === 'ready') defaults[provider] = status.url;
    }
    if (firstInvalid) {
      showEventFormError('Fix the invalid meeting link before saving defaults.');
      els.meetingDefaultsStatus.textContent = 'Not saved — check the invalid link.';
      firstInvalid.focus();
      return;
    }
    saveMeetingDefaults(defaults);
    renderMeetingDefaultStatuses();
    showEventFormError('');
    els.meetingDefaultsStatus.textContent = 'Saved & verified in this browser.';
    const provider = els.eventFormProvider.value;
    if (DEFAULT_PROVIDERS.includes(provider) && !els.eventFormMeetingUrl.value.trim()) {
      applyMeetingProviderDefault(provider);
    } else {
      updateMeetingControls();
    }
  });
  els.eventEdit.addEventListener('click', editCurrentEvent);
  els.eventDownload.addEventListener('click', () => downloadIcs(eventDialogState.event));
  els.eventDelete.addEventListener('click', deleteCurrentEvent);
  els.providerTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectProvider(tab.dataset.provider));
    tab.addEventListener('keydown', (event) => {
      let next = null;
      if (event.key === 'ArrowRight') next = (index + 1) % els.providerTabs.length;
      if (event.key === 'ArrowLeft') {
        next = (index - 1 + els.providerTabs.length) % els.providerTabs.length;
      }
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = els.providerTabs.length - 1;
      if (next === null) return;
      event.preventDefault();
      selectProvider(els.providerTabs[next].dataset.provider, { focus: true });
    });
  });
  els.demoOff.addEventListener('click', async () => {
    await setDemo(false);
  });

  document.addEventListener('change', (event) => {
    if (event.target && event.target.matches('input[role="switch"]')) {
      syncSwitchAria();
    }
  });
  syncSwitchAria();

  if (els.clearAllData) {
    els.clearAllData.addEventListener('click', () => void clearAllLocalData());
  }

  els.generate.addEventListener('click', generateStrip);
  els.shuffle.addEventListener('click', shuffleStrip);

  els.themeRow.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-theme]');
    if (!button) return;
    const theme = button.dataset.theme;
    if (state.activeTheme === theme) {
      state.activeTheme = null;
      await loadStrip();
      return;
    }

    state.activeTheme = theme;
    setComicBusy(true, 'Composing a themed joke…');
    try {
      const result = await generateLocalStrip({
        date: state.date,
        theme,
        exclude: state.strip ? state.strip.setId : null,
        prefs: state.enginePrefs,
      });
      state.strip = result.strip;
      rememberStrip(state.strip);
      const label = findTheme(theme) ? findTheme(theme).label : 'themed';
      announceStrip(result.strip, `New ${label} strip`);
    } catch (error) {
      toast(error.message);
    } finally {
      setComicBusy(false);
      renderComic();
    }
  });

  els.dayAgenda.addEventListener('click', async (event) => {
    const openEvent = event.target.closest('[data-open-event]');
    if (openEvent) {
      openEventByKey(openEvent.dataset.openEvent, openEvent);
      return;
    }
    const slot = event.target.closest('[data-slot-date]');
    if (slot && !event.target.closest('.event')) {
      openEventForm({
        date: slot.dataset.slotDate,
        start: slotStartFromPointer(slot, event.clientY),
        invoker: els.newEventBtn,
      });
      return;
    }
    const action = event.target.closest('[data-action]');
    if (!action) return;
    if (action.dataset.action === 'connect') openDialog(action);
    if (action.dataset.action === 'demo-on') await setDemo(true);
  });

  els.weekGrid.addEventListener('click', (event) => {
    const openEvent = event.target.closest('[data-open-event]');
    if (openEvent) {
      openEventByKey(openEvent.dataset.openEvent, openEvent);
      return;
    }
    const slot = event.target.closest('[data-week-day]');
    if (slot && !event.target.closest('.event')) {
      openEventForm({
        date: slot.dataset.weekDay,
        start: slotStartFromPointer(slot, event.clientY),
        invoker: els.newEventBtn,
      });
    }
  });

  els.monthGrid.addEventListener('click', async (event) => {
    const openEvent = event.target.closest('[data-open-event]');
    if (openEvent) {
      openEventByKey(openEvent.dataset.openEvent, openEvent);
      return;
    }
    const dayButton = event.target.closest('[data-open-day]');
    if (!dayButton) return;
    state.date = dayButton.dataset.openDay;
    state.view = 'day';
    state.activeTheme = null;
    render();
    await Promise.all([loadStrip(), loadEvents()]);
  });

    els.feedUrl.addEventListener('input', updateFeedFormStatus);
  els.icsFile.addEventListener('change', updateFeedFormStatus);
  els.feedKind.addEventListener('change', saveCalendarPrefs);
  els.feedColorRow.addEventListener('change', saveCalendarPrefs);

  els.feedForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    showFeedError('');
    updateFeedFormStatus();

    if (dialogState.provider === 'upload') {
      const file = els.icsFile && els.icsFile.files ? els.icsFile.files[0] : null;
      if (!file) {
        showFeedError('Choose an .ics file first.', els.icsFile);
        els.icsFile.focus();
        return;
      }
      const submit = els.feedSubmit;
      submit.disabled = true;
      submit.textContent = 'Importing…';
      try {
        const wasDemo = state.demo;
        const calendar = await importIcsFile(file);
        saveCalendarPrefs();
        els.feedForm.reset();
        applyCalendarPrefs();
        selectProvider('upload');
        const message =
          wasDemo && !state.demo
            ? `${calendar.name} imported. Demo Schedule turned off.`
            : `${calendar.name} imported. It stays on this device.`;
        setFeedFormStatus('Feed imported and stored locally.', 'ready');
        announceFeed(message);
        toast(message);
      } catch (error) {
        setFeedFormStatus('Import failed — check the file.', 'invalid');
        showFeedError(error.message);
      } finally {
        submit.disabled = false;
        submit.textContent = feedSubmitLabel();
      }
      return;
    }

    const url = normalizeFeedInput(els.feedUrl.value);
    if (!url) {
      setFeedFormStatus('Needs .ics URL', 'needs');
      showFeedError('Paste the calendar feed URL first.', els.feedUrl);
      els.feedUrl.focus();
      return;
    }
    if (!/^https:\/\//i.test(url)) {
      setFeedFormStatus('Invalid URL — must start with https://', 'invalid');
      showFeedError('Calendar links need an https:// or webcal:// address.', els.feedUrl);
      els.feedUrl.focus();
      return;
    }

    const submit = els.feedSubmit;
    const wasDemo = state.demo;
    submit.disabled = true;
    submit.textContent = 'Connecting…';

    try {
      const data = await api('/api/feeds', {
        method: 'POST',
        body: JSON.stringify({
          url,
          name: els.feedName.value.trim(),
          kind: els.feedKind.value,
          color: selectedColor(),
        }),
      });
      state.feeds = Array.isArray(data.feeds) ? data.feeds : state.feeds;
      if (data.settings) state.demo = Boolean(data.settings.demo);
      if (els.demoToggle) els.demoToggle.checked = state.demo;
      saveCalendarPrefs();
      els.feedForm.reset();
      applyCalendarPrefs();
      selectProvider(dialogState.provider);
      renderFeeds();
      const message =
        wasDemo && !state.demo
          ? 'Feed saved. Demo Schedule turned off.'
          : 'Feed saved. Events load in a moment.';
      setFeedFormStatus('Feed saved. Events load in a moment.', 'ready');
      announceFeed(message);
      toast(message);
      await loadEvents(true);
      await loadFeeds();
      setFeedFormStatus('Feed saved. Connection status is shown below.', 'ready');
    } catch (error) {
      const detail = error && typeof error.message === 'string' ? error.message.trim() : '';
      const message =
        detail && !/failed to fetch|networkerror|load failed/i.test(detail)
          ? detail
          : 'Could not reach the server. Check your connection and try again.';
      setFeedFormStatus(message, 'invalid');
      showFeedError(message);
    } finally {
      submit.disabled = false;
      submit.textContent = feedSubmitLabel();
    }
  });

  els.feedList.addEventListener('click', async (event) => {
    const removeServer = event.target.closest('[data-remove-feed]');
    if (removeServer) {
      removeServer.disabled = true;
      try {
        const data = await api(`/api/feeds/${removeServer.dataset.removeFeed}`, {
          method: 'DELETE',
        });
        state.feeds = data.feeds || [];
        renderFeeds();
        announceFeed('Calendar removed.');
        toast('Calendar removed.');
        await loadEvents(true);
      } catch (error) {
        removeServer.disabled = false;
        announceFeed('Could not remove calendar.');
        toast(error.message);
      }
      return;
    }

    const removeLocal = event.target.closest('[data-remove-local]');
    if (removeLocal) {
      saveLocalCalendars(
        state.localCalendars.filter((calendar) => calendar.id !== removeLocal.dataset.removeLocal)
      );
      renderFeeds();
      await loadEvents();
      announceFeed('Uploaded calendar removed.');
      toast('Uploaded calendar removed.');
      return;
    }

    const refreshServer = event.target.closest('[data-refresh-feed]');
    if (refreshServer) {
      refreshServer.disabled = true;
      try {
        const data = await api(`/api/feeds/${refreshServer.dataset.refreshFeed}/refresh`, {
          method: 'POST',
        });
        state.feeds = data.feeds || state.feeds;
        renderFeeds();
        const message = data.refreshed
          ? 'Calendar refreshed. Connected status updated.'
          : data.error || 'Could not read that calendar. Check the link.';
        announceFeed(message);
        toast(message);
        await loadEvents();
      } catch (error) {
        refreshServer.disabled = false;
        announceFeed('Could not refresh calendar.');
        toast(error.message);
      }
      return;
    }

    const refreshLocal = event.target.closest('[data-refresh-local]');
    if (refreshLocal) {
      renderFeeds();
      await loadEvents();
      announceFeed('Uploaded calendar re-read from this device.');
      toast('Uploaded calendar re-read from this device.');
    }
  });

  els.feedList.addEventListener('change', async (event) => {
    const toggleServer = event.target.closest('[data-toggle-feed]');
    if (toggleServer) {
      const enabled = toggleServer.checked;
      try {
        const data = await api(`/api/feeds/${toggleServer.dataset.toggleFeed}`, {
          method: 'PATCH',
          body: JSON.stringify({ enabled }),
        });
        state.feeds = data.feeds || state.feeds;
        renderFeeds();
        const message = enabled ? 'Calendar shown.' : 'Calendar hidden.';
        announceFeed(message);
        toast(message);
        await loadEvents();
      } catch (error) {
        toggleServer.checked = !enabled;
        announceFeed('Could not update calendar visibility.');
        toast(error.message);
      }
      return;
    }

    const toggleLocal = event.target.closest('[data-toggle-local]');
    if (toggleLocal) {
      const id = toggleLocal.dataset.toggleLocal;
      const enabled = toggleLocal.checked;
      saveLocalCalendars(
        state.localCalendars.map((calendar) =>
          calendar.id === id ? { ...calendar, enabled } : calendar
        )
      );
      renderFeeds();
      await loadEvents();
      const message = enabled ? 'Uploaded calendar shown.' : 'Uploaded calendar hidden.';
      announceFeed(message);
      toast(message);
    }
  });

  els.demoToggle.addEventListener('change', async () => {
    await setDemo(els.demoToggle.checked);
  });

  els.refreshFeeds.addEventListener('click', async () => {
    els.refreshFeeds.disabled = true;
    els.refreshFeeds.textContent = 'Refreshing…';
    await loadEvents(true);
    await loadFeeds();
    els.refreshFeeds.disabled = false;
    els.refreshFeeds.textContent = 'Refresh Now';
    const message = state.offline
      ? 'Offline — showing the last schedule saved on this device.'
      : state.feedIssues.length
        ? 'Some calendars could not be read. See the note in Calendars.'
        : 'Calendars refreshed.';
    announceFeed(message);
    toast(message);
  });

  document.addEventListener('keydown', (event) => {
    if (
      els.dialog.open ||
      els.eventDialog.open ||
      els.eventFormDialog.open ||
      els.reminderDialog.open ||
      (els.enginePopover && !els.enginePopover.hidden) ||
      (els.installPopover && !els.installPopover.hidden)
    ) {
      return;
    }
    const tag = document.activeElement ? document.activeElement.tagName : '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (event.key === 'ArrowLeft') step(-1);
    if (event.key === 'ArrowRight') step(1);
  });
}

async function setDemo(value) {
  try {
    const data = await api('/api/settings', {
      method: 'POST',
      body: JSON.stringify({ demo: value }),
    });
    state.demo = Boolean(data.settings.demo);
    syncDemoToggle();
    await loadEvents();
    toast(state.demo ? 'Demo Schedule is on.' : 'Demo Schedule is off.');
  } catch (error) {
    toast(error.message);
  }
}

/* ---------- install ---------- */

const INSTALL_DISMISS_KEY = 'morning-standup.install-dismissed.v1';

const installState = {
  deferred: null,
  standalone: false,
  os: 'other',
  browser: 'other',
  mobile: false,
  tab: 'desktop',
  invoker: null,
  bannerDismissed: false,
};

const INSTALL_OS_LABELS = {
  windows: 'Windows',
  macos: 'macOS',
  android: 'Android',
  ios: 'iOS',
  ipados: 'iPadOS',
  linux: 'Linux',
  chromeos: 'ChromeOS',
  other: 'this device',
};

const INSTALL_BROWSER_LABELS = {
  chrome: 'Chrome',
  edge: 'Edge',
  safari: 'Safari',
  samsung: 'Samsung Internet',
  firefox: 'Firefox',
  opera: 'Opera',
  other: 'your browser',
};

function isiOS() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isSafariBrowser() {
  return (
    /Safari\//.test(navigator.userAgent) &&
    !/Chrome|Chromium|CriOS|Edg|EdgiOS|OPR|OPiOS|Firefox|FxiOS|Android/.test(
      navigator.userAgent
    )
  );
}

function runningStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function detectInstallEnvironment() {
  const ua = navigator.userAgent;
  const ipad =
    /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const ios = /iPhone|iPod/.test(ua) || ipad;
  const android = /Android/i.test(ua);

  let os = 'other';
  if (ipad) os = 'ipados';
  else if (ios) os = 'ios';
  else if (android) os = 'android';
  else if (/Windows/i.test(ua)) os = 'windows';
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'macos';
  else if (/CrOS/i.test(ua)) os = 'chromeos';
  else if (/Linux/i.test(ua)) os = 'linux';

  let browser = 'other';
  if (/Edg\/|EdgA\/|EdgiOS/i.test(ua)) browser = 'edge';
  else if (/SamsungBrowser/i.test(ua)) browser = 'samsung';
  else if (/OPR\/|OPiOS/i.test(ua)) browser = 'opera';
  else if (/CriOS|Chrome\//i.test(ua)) browser = 'chrome';
  else if (/FxiOS|Firefox\//i.test(ua)) browser = 'firefox';
  else if (/Safari\//i.test(ua)) browser = 'safari';

  return { os, browser, mobile: os === 'ios' || os === 'ipados' || os === 'android' };
}

function installPlatformLabel() {
  const os = INSTALL_OS_LABELS[installState.os] || INSTALL_OS_LABELS.other;
  const browser = INSTALL_BROWSER_LABELS[installState.browser] || INSTALL_BROWSER_LABELS.other;
  return `${browser} on ${os}`;
}

function installBannerDismissed() {
  try {
    return window.localStorage.getItem(INSTALL_DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberInstallDismissed() {
  try {
    window.localStorage.setItem(INSTALL_DISMISS_KEY, '1');
  } catch {
    // Dismissing is best-effort; the banner simply returns next time.
  }
}

function desktopInstallSteps() {
  const { os, browser } = installState;
  if (os === 'macos' && browser === 'safari') {
    return [
      'Open the Share menu in Safari’s toolbar — or the File menu.',
      'Choose “Add to Dock”, then confirm with Add.',
      'Morning Standup opens from the Dock in its own window.',
    ];
  }
  if (browser === 'firefox') {
    return [
      'Firefox on desktop does not install web apps.',
      'Open this page in Chrome or Edge to use the direct install button.',
      'On macOS, Safari 17+ can also use File → Add to Dock.',
    ];
  }
  if (installState.deferred && !installState.mobile) {
    return [
      'Choose Install Desktop App below.',
      'Confirm Install in the browser’s prompt.',
      'The app gets a desktop icon and opens in its own window.',
    ];
  }
  if (browser === 'edge') {
    return [
      'Open the … menu in Edge.',
      'Choose Apps → Install this site as an app.',
      'Name it Morning Standup, then choose Install.',
    ];
  }
  return [
    'Use the install icon in the address bar, or open the ⋮ menu.',
    'Choose “Install Morning Standup” or “Install app”.',
    'Confirm — it opens in a standalone window.',
  ];
}

function mobileInstallSteps() {
  const { os, browser } = installState;
  if (os === 'ios' || os === 'ipados') {
    if (browser !== 'safari') {
      return [
        'On iPhone and iPad, only Safari can add a web app.',
        'Open this page in Safari.',
        'Then tap Share → “Add to Home Screen”.',
      ];
    }
    return [
      'Tap the Share icon in Safari’s toolbar.',
      'Scroll down and choose “Add to Home Screen”.',
      'Tap Add — Morning Standup appears on your Home Screen.',
    ];
  }
  if (installState.deferred && installState.os === 'android') {
    return [
      'Choose Install on Android below.',
      'Confirm Install in the browser’s prompt.',
      'It opens standalone from your Home Screen.',
    ];
  }
  if (browser === 'samsung') {
    return [
      'Tap ☰ in Samsung Internet.',
      'Choose “Add page to” → Home screen.',
      'Confirm Add.',
    ];
  }
  if (browser === 'firefox') {
    return [
      'Open the ⋮ menu in Firefox.',
      'Choose “Add to Home screen”.',
      'Confirm Add.',
    ];
  }
  return [
    'Open the ⋮ menu in Chrome or Edge.',
    'Choose “Install app” or “Add to Home screen”.',
    'Confirm — it opens without browser chrome.',
  ];
}

function installHintTexts() {
  const iosLike = installState.os === 'ios' || installState.os === 'ipados';
  const desktopHint = installState.deferred && !installState.mobile
    ? 'This browser can install directly — the button below uses its native prompt.'
    : installState.os === 'macos' && installState.browser === 'safari'
      ? 'Safari 17 and later supports Add to Dock; older versions can keep using the tab.'
      : 'If no direct button appears, use the browser’s own install or Add to Dock option.';
  const mobileHint = iosLike
    ? 'iOS and iPadOS use Share → Add to Home Screen; there is no browser install prompt.'
    : installState.deferred && installState.os === 'android'
      ? 'This Android browser can install directly — the button below uses its native prompt.'
      : 'If no direct button appears, look for “Add to Home screen” in the browser menu.';
  return { desktopHint, mobileHint };
}

function renderInstallTab() {
  for (const tab of els.installTabs) {
    const active = tab.dataset.installPath === installState.tab;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  }
  if (els.installPanelDesktop) els.installPanelDesktop.hidden = installState.tab !== 'desktop';
  if (els.installPanelMobile) els.installPanelMobile.hidden = installState.tab !== 'mobile';
}

function renderInstallUI() {
  installState.standalone = runningStandalone();
  installState.bannerDismissed = installBannerDismissed();

  if (els.installBtn) els.installBtn.hidden = installState.standalone;
  if (els.installBanner) {
    els.installBanner.hidden = installState.standalone || installState.bannerDismissed;
  }
  if (els.standaloneBadge) els.standaloneBadge.hidden = !installState.standalone;

  renderInstallTab();

  if (els.installDetected) {
    els.installDetected.textContent = `Detected: ${installPlatformLabel()}${
      installState.deferred ? ' · direct install available' : ''
    }`;
  }
  if (els.installDesktopSteps) {
    els.installDesktopSteps.innerHTML = desktopInstallSteps()
      .map((step) => `<li>${escapeHtml(step)}</li>`)
      .join('');
  }
  if (els.installMobileSteps) {
    els.installMobileSteps.innerHTML = mobileInstallSteps()
      .map((step) => `<li>${escapeHtml(step)}</li>`)
      .join('');
  }
  const hints = installHintTexts();
  if (els.installDesktopHint) els.installDesktopHint.textContent = hints.desktopHint;
  if (els.installMobileHint) els.installMobileHint.textContent = hints.mobileHint;

  const desktopReady = Boolean(installState.deferred) && !installState.mobile;
  const mobileReady = Boolean(installState.deferred) && installState.os === 'android';
  if (els.installDesktopBtn) els.installDesktopBtn.hidden = !desktopReady;
  if (els.installMobileBtn) els.installMobileBtn.hidden = !mobileReady;

  if (installState.standalone) hideInstallPopover();
}

function selectInstallTab(name, { focus = false } = {}) {
  installState.tab = name === 'mobile' ? 'mobile' : 'desktop';
  renderInstallTab();
  if (!focus) return;
  const tab = els.installTabs.find(
    (item) => item.dataset.installPath === installState.tab
  );
  if (tab) tab.focus();
}

function hideInstallPopover({ restoreFocus = false } = {}) {
  if (!els.installPopover) return;
  els.installPopover.hidden = true;
  els.installBtn.setAttribute('aria-expanded', 'false');
  const target = installState.invoker;
  installState.invoker = null;
  if (restoreFocus && target && document.contains(target)) target.focus();
}

function showInstallPopover() {
  if (!els.installPopover || runningStandalone()) return;
  installState.invoker = document.activeElement;
  // Always open on the path that matches this device first, while both tabs
  // stay one click (or one arrow key) away.
  installState.tab = installState.mobile ? 'mobile' : 'desktop';
  renderInstallUI();
  els.installPopover.hidden = false;
  els.installBtn.setAttribute('aria-expanded', 'true');
  const activeTab = els.installTabs.find(
    (tab) => tab.dataset.installPath === installState.tab
  );
  (activeTab || els.installPopoverClose).focus();
}

async function promptNativeInstall() {
  const prompt = installState.deferred;
  if (!prompt) {
    renderInstallUI();
    return;
  }
  installState.deferred = null;
  try {
    prompt.prompt();
    const choice = await prompt.userChoice.catch(() => null);
    if (choice && choice.outcome === 'accepted') {
      hideInstallPopover();
      return;
    }
    toast('Install was dismissed. You can try again from the install menu.');
  } finally {
    renderInstallUI();
  }
}

function setupInstall() {
  if (!els.installBtn) return;

  const env = detectInstallEnvironment();
  installState.os = env.os;
  installState.browser = env.browser;
  installState.mobile = env.mobile;
  installState.tab = env.mobile ? 'mobile' : 'desktop';
  renderInstallUI();

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installState.deferred = event;
    renderInstallUI();
  });

  window.addEventListener('appinstalled', () => {
    installState.deferred = null;
    renderInstallUI();
    hideInstallPopover();
    toast('Installed. Morning Standup is on your device.');
  });

  const standaloneQuery = window.matchMedia('(display-mode: standalone)');
  if (standaloneQuery.addEventListener) {
    standaloneQuery.addEventListener('change', renderInstallUI);
  }

  const open = () => {
    if (runningStandalone()) {
      renderInstallUI();
      toast('Morning Standup is already installed on this device.');
      return;
    }
    showInstallPopover();
  };

  els.installBtn.addEventListener('click', open);
  if (els.installBannerOpen) els.installBannerOpen.addEventListener('click', open);
  if (els.installBannerDismiss) {
    els.installBannerDismiss.addEventListener('click', () => {
      rememberInstallDismissed();
      installState.bannerDismissed = true;
      if (els.installBanner) els.installBanner.hidden = true;
      els.installBtn.focus();
    });
  }

  for (const tab of els.installTabs) {
    tab.addEventListener('click', () => selectInstallTab(tab.dataset.installPath));
    tab.addEventListener('keydown', (event) => {
      const order = ['desktop', 'mobile'];
      const index = order.indexOf(installState.tab);
      let next = null;
      if (event.key === 'ArrowRight') next = order[(index + 1) % order.length];
      else if (event.key === 'ArrowLeft') next = order[(index - 1 + order.length) % order.length];
      else if (event.key === 'Home') next = 'desktop';
      else if (event.key === 'End') next = 'mobile';
      if (!next) return;
      event.preventDefault();
      selectInstallTab(next, { focus: true });
    });
  }

  if (els.installDesktopBtn) {
    els.installDesktopBtn.addEventListener('click', () => void promptNativeInstall());
  }
  if (els.installMobileBtn) {
    els.installMobileBtn.addEventListener('click', () => void promptNativeInstall());
  }
  if (els.installBackup) {
    els.installBackup.addEventListener('click', () => {
      hideInstallPopover();
      void exportBackupFile();
    });
  }

  els.installPopoverClose.addEventListener('click', () =>
    hideInstallPopover({ restoreFocus: true })
  );
  els.installPopover.addEventListener('keydown', (event) =>
    trapFocusIn(els.installPopover, event)
  );

  document.addEventListener('click', (event) => {
    if (!els.installPopover || els.installPopover.hidden) return;
    if (
      els.installBtn.contains(event.target) ||
      els.installPopover.contains(event.target) ||
      (els.installBanner && els.installBanner.contains(event.target))
    ) {
      return;
    }
    hideInstallPopover();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && els.installPopover && !els.installPopover.hidden) {
      hideInstallPopover({ restoreFocus: true });
    }
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', refreshOfflineBadge);
  navigator.serviceWorker.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.type === 'open-event' && data.eventKey) {
      void openReminderTarget(String(data.eventKey), String(data.date || ''));
    }
  });
  const register = () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Offline support is a bonus; never block the calendar on it.
    });
  };
  // init() awaits IndexedDB, so on a fast load the window "load" event can
  // already have fired by the time we get here. Register immediately then.
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

function setupReminderLoop() {
  if (reminderTimer) window.clearInterval(reminderTimer);
  reminderTimer = window.setInterval(() => {
    renderUpNext();
    void checkReminders();
  }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    renderReminderSettings();
    renderUpNext();
    void checkReminders();
  });
}

/* ---------- tabs & announcements ---------- */

function setupTabs() {
  els.segs.forEach((tab, index) => {
    tab.addEventListener('keydown', (event) => {
      let next = null;
      if (event.key === 'ArrowRight') next = (index + 1) % els.segs.length;
      if (event.key === 'ArrowLeft') next = (index - 1 + els.segs.length) % els.segs.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = els.segs.length - 1;
      if (next === null) return;
      event.preventDefault();
      els.segs[next].focus();
      els.segs[next].click();
    });
  });
}

function announceStrip(strip, prefix) {
  if (!els.announcer || !strip) return;
  const panels = strip.panels
    .map((panel, index) => {
      const side = panel.side === 'after' ? 'After AI' : 'Before AI';
      return `Panel ${index + 1}, ${side}: ${panel.title}. ${panel.caption}`;
    })
    .join(' ');
  els.announcer.textContent = `${prefix}: ${strip.title}. ${panels}`;
}

function refreshOfflineBadge() {
  const installed = runningStandalone();
  if (els.offlineBadge) {
    const controlled =
      'serviceWorker' in navigator && Boolean(navigator.serviceWorker.controller);
    els.offlineBadge.hidden = !(installed && controlled);
  }
  if (els.standaloneBadge) els.standaloneBadge.hidden = !installed;
}

/* ---------- comic engine controls ---------- */

function renderEngine() {
  if (!els.engineLabel) return;
  els.engineLabel.textContent = engineLabel(state.enginePrefs, {
    deviceAvailable: state.deviceAvailable,
  });
  els.engineBtn.title = `Comic engine: ${els.engineLabel.textContent}`;
}

async function detectDeviceAI() {
  const availability = await onDeviceAvailability();
  state.deviceAvailable = availability === 'available';
  renderEngine();
}

function engineError(message) {
  if (!els.engineError) return;
  els.engineError.textContent = message;
  els.engineError.hidden = !message;
}

function closeEngine({ restoreFocus = false } = {}) {
  if (!els.enginePopover || els.enginePopover.hidden) return;
  els.enginePopover.hidden = true;
  els.engineBtn.setAttribute('aria-expanded', 'false');
  if (restoreFocus) els.engineBtn.focus();
}

function openEngine() {
  const prefs = state.enginePrefs;
  els.engineMode.value = prefs.mode;
  els.engineBase.value = prefs.base;
  els.engineModel.value = prefs.model;
  els.engineKey.value = prefs.key;
  els.engineApi.hidden = prefs.mode !== 'api';
  engineError('');
  els.enginePopover.hidden = false;
  els.engineBtn.setAttribute('aria-expanded', 'true');
  els.engineMode.focus();
  detectDeviceAI();
}

function saveEngine() {
  const mode = ['auto', 'deck', 'api'].includes(els.engineMode.value)
    ? els.engineMode.value
    : 'auto';
  const base = els.engineBase.value.trim();
  const model = els.engineModel.value.trim();
  const key = els.engineKey.value.trim();

  if (mode === 'api') {
    if (!key) {
      engineError('Paste an API key, or pick the offline deck.');
      els.engineKey.focus();
      return;
    }
    let parsed;
    try {
      parsed = new URL(base);
    } catch {
      engineError('Paste a valid API base URL, for example https://api.openai.com/v1.');
      els.engineBase.focus();
      return;
    }
    if (parsed.protocol !== 'https:') {
      engineError('The API base URL must use https://.');
      els.engineBase.focus();
      return;
    }
    state.enginePrefs = writeEnginePrefs({
      mode,
      base: parsed.toString().replace(/\/+$/, ''),
      model,
      key,
    });
  } else {
    state.enginePrefs = writeEnginePrefs({ mode, base, model, key });
  }

  renderEngine();
  closeEngine({ restoreFocus: true });
  toast('Comic engine saved on this device.');
}

function clearEngineKey() {
  state.enginePrefs = writeEnginePrefs({ key: '' });
  els.engineKey.value = '';
  renderEngine();
  toast('The API key was removed from this browser.');
}

function setupEngine() {
  if (!els.engineBtn) return;

  els.engineBtn.addEventListener('click', () => {
    if (els.enginePopover.hidden) openEngine();
    else closeEngine({ restoreFocus: true });
  });

  els.engineClose.addEventListener('click', () => closeEngine({ restoreFocus: true }));
  els.engineSave.addEventListener('click', saveEngine);
  els.engineClear.addEventListener('click', clearEngineKey);
  els.enginePopover.addEventListener('keydown', (event) =>
    trapFocusIn(els.enginePopover, event)
  );

  els.engineMode.addEventListener('change', () => {
    els.engineApi.hidden = els.engineMode.value !== 'api';
  });

  document.addEventListener('click', (event) => {
    if (!els.enginePopover || els.enginePopover.hidden) return;
    if (els.engineBtn.contains(event.target) || els.enginePopover.contains(event.target)) {
      return;
    }
    closeEngine();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && els.enginePopover && !els.enginePopover.hidden) {
      closeEngine({ restoreFocus: true });
    }
  });

  renderEngine();
}

/* ---------- backup, restore & persistent storage ---------- */

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function hydrateLocalState() {
  state.localCalendars = (await listLocalCalendars()).map((calendar) => ({
    ...calendar,
    kind: calendar.kind === 'personal' ? 'personal' : 'work',
    color: normalizeColor(calendar.color),
    enabled: calendar.enabled !== false,
  }));
  state.userEvents = (await listUserEvents()).map(normalizeUserEvent).filter(Boolean);
}

async function exportBackupFile() {
  if (!els.backupExport) return;
  els.backupExport.disabled = true;
  if (els.backupStatus) els.backupStatus.textContent = 'Collecting your data…';
  try {
    const data = await exportBackup();
    downloadBlob(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      `morning-standup-backup-${todayKey()}.json`
    );
    if (els.backupStatus) {
      els.backupStatus.textContent =
        'Backup downloaded. It includes private calendar feed URLs, so keep it somewhere safe.';
    }
    toast('Full backup downloaded.');
  } catch (error) {
    if (els.backupStatus) {
      els.backupStatus.textContent = error.message || 'The backup could not be created.';
    }
  } finally {
    els.backupExport.disabled = false;
  }
}

async function importBackupFromFile(file) {
  if (!file) return;
  if (els.backupStatus) els.backupStatus.textContent = `Reading ${file.name}…`;
  try {
    if (/\.ics$/i.test(file.name) || /text\/calendar/i.test(file.type)) {
      const calendar = await importIcsFile(file);
      saveCalendarPrefs();
      renderFeeds();
      await loadEvents(true);
      if (els.backupStatus) {
        els.backupStatus.textContent = `${calendar.name} imported from ${file.name}.`;
      }
      toast(`${calendar.name} imported.`);
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      throw new Error('That backup file is larger than 25 MB.');
    }
    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      throw new Error('That file is not valid JSON. Calendar files can be added with Upload .ics.');
    }
    const summary = await importBackup(parsed);
    await hydrateLocalState();
    await Promise.all([loadFeeds(), loadEvents(true), loadStrip()]);
    renderFeeds();
    const parts = [];
    if (summary.userEvents.added || summary.userEvents.updated) {
      parts.push(`${summary.userEvents.added + summary.userEvents.updated} events`);
    }
    if (summary.localCalendars.added) {
      parts.push(`${summary.localCalendars.added} uploaded calendars`);
    }
    if (summary.feeds.added || summary.feeds.updated) {
      parts.push(`${summary.feeds.added + summary.feeds.updated} feeds`);
    }
    if (summary.comics.added || summary.comics.updated) {
      parts.push(`${summary.comics.added + summary.comics.updated} comics`);
    }
    const message = parts.length
      ? `Imported ${parts.join(', ')}.`
      : 'Nothing new to import — everything was already on this device.';
    if (els.backupStatus) els.backupStatus.textContent = message;
    toast(message);
  } catch (error) {
    const message = error && error.message ? error.message : 'That backup could not be imported.';
    if (els.backupStatus) els.backupStatus.textContent = message;
    toast(message);
  }
}

function setupBackup() {
  if (!els.backupExport || !els.backupImport || !els.backupFile) return;
  els.backupExport.addEventListener('click', () => void exportBackupFile());
  els.backupImport.addEventListener('click', () => els.backupFile.click());
  els.backupFile.addEventListener('change', () => {
    const file = els.backupFile.files && els.backupFile.files[0];
    els.backupFile.value = '';
    if (file) void importBackupFromFile(file);
  });
  // Ask for persistent storage as early as the UI allows; a refused request is
  // still usable, the browser just may evict the data under disk pressure.
  void requestPersistence();
}

/* ---------- CORS proxy & feed issues ---------- */

function feedIssueText(issue) {
  if (issue.kind === 'cors') {
    return `${issue.name}: this browser cannot read the feed directly because the host blocks cross-origin requests (CORS). Upload its .ics export, or set a CORS proxy below.`;
  }
  if (issue.kind === 'offline') return `${issue.name}: offline. Showing the last saved copy.`;
  return `${issue.name}: ${issue.message || 'This calendar could not be read.'}`;
}

function renderFeedIssues() {
  if (!els.feedIssues) return;
  const issues = Array.isArray(state.feedIssues) ? state.feedIssues : [];
  if (!issues.length) {
    els.feedIssues.hidden = true;
    els.feedIssues.innerHTML = '';
    return;
  }
  els.feedIssues.hidden = false;
  els.feedIssues.innerHTML = `${issues
    .map((issue) => `<p class="feed-issue">${escapeHtml(feedIssueText(issue))}</p>`)
    .join('')}
    <div class="feed-issue-actions">
      <button type="button" class="btn btn-ghost btn-small" data-issue-action="upload">Upload .ics instead</button>
      <button type="button" class="btn btn-ghost btn-small" data-issue-action="proxy">Use a CORS proxy</button>
    </div>`;
}

function setupCorsProxy() {
  if (els.corsProxyStatus) {
    void (async () => {
      const proxy = await readCorsProxy();
      if (els.corsProxy && proxy) els.corsProxy.value = proxy;
      els.corsProxyStatus.textContent = proxy
        ? 'A CORS proxy is configured for blocked feeds.'
        : 'No proxy configured.';
    })();
  }
  if (els.corsProxySave) {
    els.corsProxySave.addEventListener('click', async () => {
      const value = els.corsProxy ? els.corsProxy.value.trim() : '';
      if (value && !/^https:\/\//i.test(value)) {
        if (els.corsProxyStatus) {
          els.corsProxyStatus.textContent = 'The proxy URL must start with https://';
        }
        if (els.corsProxy) els.corsProxy.focus();
        return;
      }
      await putSetting('corsProxy', value);
      if (els.corsProxyStatus) {
        els.corsProxyStatus.textContent = value ? 'Proxy saved. Reloading feeds…' : 'Proxy cleared.';
      }
      await loadEvents(true);
      if (els.corsProxyStatus && value) {
        els.corsProxyStatus.textContent = 'Proxy saved. Feeds reloaded.';
      }
    });
  }
  if (els.corsProxyClear) {
    els.corsProxyClear.addEventListener('click', async () => {
      await putSetting('corsProxy', '');
      if (els.corsProxy) els.corsProxy.value = '';
      if (els.corsProxyStatus) els.corsProxyStatus.textContent = 'Proxy cleared.';
      await loadEvents(true);
    });
  }
  if (els.feedIssues) {
    els.feedIssues.addEventListener('click', (event) => {
      const button = event.target.closest('[data-issue-action]');
      if (!button) return;
      if (button.dataset.issueAction === 'upload') {
        selectProvider('upload');
        if (els.icsFile) els.icsFile.focus();
        return;
      }
      const details = document.getElementById('feed-advanced');
      if (details) details.open = true;
      if (els.corsProxy) els.corsProxy.focus();
    });
  }
}

/* ---------- boot ---------- */

async function init() {
  if (new URLSearchParams(window.location.search).get('cleared') === '1') {
    state.skipScheduleCache = true;
  }
  try {
    if (window.sessionStorage.getItem(CLEAR_PENDING_KEY) === '1') {
      window.sessionStorage.removeItem(CLEAR_PENDING_KEY);
      wipeAppLocalData();
    }
  } catch {
    // The clear action above already removed the keys it could reach.
  }
  try {
    const boot = await initDatabase();
    state.storagePersisted = boot.persisted;
    await hydrateLocalState();
    state.demo = boot.demo !== false;
    if (boot.migration && boot.migration.migrated) {
      const moved = boot.migration.userEvents + boot.migration.localCalendars;
      if (moved > 0) {
        state.migrationNote = `Moved ${moved} item${
          moved === 1 ? '' : 's'
        } from the v1.0.2 app into this device's database.`;
      }
    }
  } catch (error) {
    state.loadError =
      error && error.message ? error.message : 'This browser could not open local storage.';
  }

  const reminderTarget = readReminderDeepLink();
  if (reminderTarget && reminderTarget.date) {
    state.date = reminderTarget.date;
    state.view = 'day';
  }
  els.monthWeekdays.innerHTML = WEEKDAY_SHORT.map((day) => `<span>${day}</span>`).join('');
  bind();
  applyCalendarPrefs();
  updateFeedFormStatus();
  renderReminderSettings();
  setupTabs();
  setupInstall();
  setupEngine();
  setupBackup();
  setupCorsProxy();
  setupReminderLoop();
  registerServiceWorker();
  refreshOfflineBadge();
  render();
  detectDeviceAI();
  await syncUserEvents();
  await Promise.all([loadStrip(), loadEvents(), loadFeeds()]);
  if (state.migrationNote) {
    toast(state.migrationNote);
    state.migrationNote = '';
  }
  if (reminderTarget && reminderTarget.key) {
    const event = findEventByKey(reminderTarget.key);
    if (event) openEventDialog(event, els.remindersBtn);
    else toast('That event is no longer available.');
  }
}

init();
