// A small, dependency-free iCalendar (RFC 5545) reader.
// It reads VEVENTs, expands the common recurrence rules and returns plain
// "wall clock" times so the agenda can render without timezone surprises.

const DAY_MS = 86400000;
const WEEKDAY_INDEX = { MO: 0, TU: 1, WE: 2, TH: 3, FR: 4, SA: 5, SU: 6 };

const pad = (n) => String(n).padStart(2, '0');

function partsToDate(p) {
  return new Date(Date.UTC(p.y, p.mo - 1, p.d, p.h || 0, p.mi || 0, p.s || 0));
}

function dateToParts(date) {
  return {
    y: date.getUTCFullYear(),
    mo: date.getUTCMonth() + 1,
    d: date.getUTCDate(),
    h: date.getUTCHours(),
    mi: date.getUTCMinutes(),
    s: date.getUTCSeconds(),
  };
}

function dateKey(parts) {
  return `${parts.y}-${pad(parts.mo)}-${pad(parts.d)}`;
}

function timeKey(parts) {
  return `${pad(parts.h || 0)}:${pad(parts.mi || 0)}`;
}

export function unfold(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  for (const line of lines) {
    if (out.length && (line.startsWith(' ') || line.startsWith('\t'))) {
      out[out.length - 1] += line.slice(1);
    } else if (line.trim().length) {
      out.push(line);
    }
  }
  return out;
}

function parseProperty(line) {
  let quoted = false;
  let splitAt = -1;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') quoted = !quoted;
    else if (ch === ':' && !quoted) {
      splitAt = i;
      break;
    }
  }
  if (splitAt < 1) return null;

  const head = line.slice(0, splitAt);
  const raw = line.slice(splitAt + 1);
  const segments = head.split(';');
  const name = segments[0].trim().toUpperCase();
  if (!/^[A-Z0-9-]+$/.test(name)) return null;

  const params = {};
  for (const segment of segments.slice(1)) {
    const eq = segment.indexOf('=');
    if (eq === -1) continue;
    const key = segment.slice(0, eq).trim().toUpperCase();
    params[key] = segment
      .slice(eq + 1)
      .trim()
      .replace(/^"|"$/g, '');
  }

  return { name, params, value: unescapeText(raw) };
}

function unescapeText(value) {
  return value
    .replace(/\\n/gi, '\n')
    .replace(/\\N/g, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\//g, '/')
    .replace(/\\:/g, ':')
    .replace(/\\\\/g, '\\')
    .replace(/&amp;/gi, '&')
    .replace(/&#0?38;/g, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

export function parseDatePoint(prop) {
  if (!prop) return null;
  const raw = prop.value.trim();
  const explicitDate = String(prop.params.VALUE || '').toUpperCase() === 'DATE';

  if (explicitDate || /^\d{8}$/.test(raw)) {
    if (!/^\d{8}$/.test(raw)) return null;
    const y = Number(raw.slice(0, 4));
    const mo = Number(raw.slice(4, 6));
    const d = Number(raw.slice(6, 8));
    if (!y || !mo || !d) return null;
    return { y, mo, d, h: 0, mi: 0, s: 0, allDay: true, utc: false };
  }

  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i.exec(raw);
  if (!match) return null;
  return {
    y: Number(match[1]),
    mo: Number(match[2]),
    d: Number(match[3]),
    h: Number(match[4]),
    mi: Number(match[5]),
    s: Number(match[6] || 0),
    allDay: false,
    utc: Boolean(match[7]),
  };
}

function firstValue(props, name) {
  return props[name] && props[name][0];
}

function parseRule(value) {
  const rule = {};
  for (const chunk of String(value).split(';')) {
    const eq = chunk.indexOf('=');
    if (eq === -1) continue;
    rule[chunk.slice(0, eq).trim().toUpperCase()] = chunk.slice(eq + 1).trim();
  }
  return rule;
}

function parseRuleDate(value) {
  const raw = String(value || '').trim();
  const dayOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(raw);
  if (dayOnly) {
    return new Date(Date.UTC(Number(dayOnly[1]), Number(dayOnly[2]) - 1, Number(dayOnly[3]), 23, 59, 59));
  }
  const full = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?Z?$/i.exec(raw);
  if (!full) return null;
  return new Date(
    Date.UTC(
      Number(full[1]),
      Number(full[2]) - 1,
      Number(full[3]),
      Number(full[4]),
      Number(full[5]),
      Number(full[6] || 0)
    )
  );
}

function parseByDay(value) {
  const days = [];
  for (const token of String(value).split(',')) {
    const cleaned = token.trim().toUpperCase().replace(/^[+-]?\d+/, '');
    const index = WEEKDAY_INDEX[cleaned];
    if (index !== undefined && !days.includes(index)) days.push(index);
  }
  return days.sort((a, b) => a - b);
}

export function parseICS(text) {
  const lines = unfold(text);
  const events = [];
  let props = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      props = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      if (props) {
        const event = toEvent(props);
        if (event) events.push(event);
      }
      props = null;
      continue;
    }
    if (!props) continue;
    const property = parseProperty(line);
    if (!property) continue;
    (props[property.name] ||= []).push(property);
  }

  return events;
}

function toEvent(props) {
  const startProp = firstValue(props, 'DTSTART');
  const start = parseDatePoint(startProp);
  if (!start) return null;

  const endProp = firstValue(props, 'DTEND');
  const end = parseDatePoint(endProp);

  const exdates = [];
  for (const prop of props.EXDATE || []) {
    for (const chunk of prop.value.split(',')) {
      const point = parseDatePoint({ ...prop, value: chunk.trim() });
      if (point) exdates.push(point);
    }
  }

  const rruleProp = firstValue(props, 'RRULE');

  const description = firstValue(props, 'DESCRIPTION')?.value || '';
  const location = firstValue(props, 'LOCATION')?.value || '';
  const url = firstValue(props, 'URL')?.value || '';

  return {
    uid: firstValue(props, 'UID')?.value || '',
    title: (firstValue(props, 'SUMMARY')?.value || 'Busy').replace(/\s+/g, ' ').trim(),
    description,
    location,
    url,
    meetingLinks: extractMeetingLinks({ url, location, description }),
    start,
    end,
    allDay: start.allDay,
    exdates,
    rrule: rruleProp ? parseRule(rruleProp.value) : null,
  };
}

const MEETING_PLATFORMS = [
  [/(^|\.)zoom\.(us|gov|com)$/i, 'Zoom'],
  [/(^|\.)teams\.(microsoft|live)\.com$/i, 'Microsoft Teams'],
  [/^meet\.google\.com$/i, 'Google Meet'],
  [/(^|\.)webex\.com$/i, 'Webex'],
  [/(^|\.)whereby\.com$/i, 'Whereby'],
  [/^meet\.jit\.si$/i, 'Jitsi Meet'],
  [/^discord\.gg$/i, 'Discord'],
  [/(^|\.)gotomeeting\.com$|^gotomeet\.me$/i, 'GoTo Meeting'],
];

function platformFor(url) {
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return 'Link';
  }
  for (const [pattern, label] of MEETING_PLATFORMS) {
    if (pattern.test(host)) return label;
  }
  return 'Link';
}

function decodeLinkText(value) {
  return String(value == null ? '' : value)
    .replace(/&amp;/gi, '&')
    .replace(/&#0?38;/g, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\\\//g, '/')
    .replace(/\\:/g, ':');
}

function normalizeLink(raw) {
  let value = decodeLinkText(raw)
    .trim()
    .replace(/^[<("'“‘]+/, '')
    .replace(/[>)"'”’.,;!?]+$/, '');
  if (/^www\./i.test(value)) value = `https://${value}`;
  if (/^webcal:\/\//i.test(value)) value = value.replace(/^webcal:/i, 'https:');
  if (!/^https?:\/\//i.test(value)) return '';
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

// Collect every usable URL from the URL, LOCATION and DESCRIPTION fields,
// including escaped or HTML-encoded links embedded in prose.
export function extractMeetingLinks(event) {
  if (!event) return [];
  const text = [event.url, event.location, event.description]
    .filter(Boolean)
    .map(decodeLinkText)
    .join('\n');
  const matches = text.match(/(?:https?:\/\/|webcal:\/\/|www\.)[^\s<>"']+/gi) || [];
  const links = [];
  const seen = new Set();
  for (const raw of matches) {
    const url = normalizeLink(raw);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    links.push({ url, platform: platformFor(url) });
  }
  // Prefer the complete URL when a truncated copy of the same link appears
  // in another field (for example a description missing a query parameter).
  links.sort((a, b) => b.url.length - a.url.length);
  const unique = [];
  for (const link of links) {
    const covered = unique.some(
      (existing) =>
        existing.url === link.url ||
        existing.url.startsWith(`${link.url}&`) ||
        existing.url.startsWith(`${link.url}?`)
    );
    if (!covered) unique.push(link);
  }
  // Real meeting hosts come first so the primary Join link is the useful one.
  unique.sort((a, b) => (a.platform === 'Link' ? 1 : 0) - (b.platform === 'Link' ? 1 : 0));
  return unique;
}

function zonedParts(instant, timeZone) {
  if (!timeZone) return dateToParts(instant);
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const values = {};
    for (const part of formatter.formatToParts(instant)) {
      if (part.type !== 'literal') values[part.type] = part.value;
    }
    return {
      y: Number(values.year),
      mo: Number(values.month),
      d: Number(values.day),
      h: Number(values.hour),
      mi: Number(values.minute),
      s: Number(values.second),
    };
  } catch {
    return dateToParts(instant);
  }
}

// Expand one recurrence rule into the occurrence start parts, ascending.
function ruleStarts(startParts, rule, maxDate) {
  const freq = String(rule.FREQ || '').toUpperCase();
  const interval = Math.max(1, Number.parseInt(rule.INTERVAL || '1', 10) || 1);
  const count = rule.COUNT ? Math.max(1, Number.parseInt(rule.COUNT, 10) || 1) : null;
  const until = rule.UNTIL ? parseRuleDate(rule.UNTIL) : null;
  const byday = rule.BYDAY ? parseByDay(rule.BYDAY) : null;
  const byMonthDay = rule.BYMONTHDAY
    ? String(rule.BYMONTHDAY)
        .split(',')
        .map((value) => Number.parseInt(value, 10))
        .filter((value) => Number.isInteger(value) && value >= 1 && value <= 31)
    : null;

  const starts = [];
  const startDate = partsToDate(startParts);
  const startTime = startDate.getTime();
  const maxTime = maxDate.getTime() + 2 * DAY_MS;

  const accept = (date) => {
    if (date.getTime() < startTime) return false;
    if (until && date.getTime() > until.getTime()) return true;
    if (count && starts.length >= count) return true;
    if (date.getTime() > maxTime) return true;
    starts.push(dateToParts(date));
    return false;
  };

  if (!freq) return starts;

  if (freq === 'DAILY') {
    for (let i = 0; i < 3000; i += 1) {
      const date = new Date(startTime + i * interval * DAY_MS);
      if (date.getTime() > maxTime) break;
      const weekday = (date.getUTCDay() + 6) % 7;
      if (byday && !byday.includes(weekday)) continue;
      if (accept(date)) break;
    }
    return starts;
  }

  if (freq === 'WEEKLY') {
    const days = byday && byday.length ? byday : [(startDate.getUTCDay() + 6) % 7];
    const weekStart = new Date(startTime - ((startDate.getUTCDay() + 6) % 7) * DAY_MS);
    for (let week = 0; week < 800; week += 1) {
      const base = weekStart.getTime() + week * interval * 7 * DAY_MS;
      if (base > maxTime) break;
      for (const weekday of days) {
        const date = new Date(base + weekday * DAY_MS);
        if (date.getTime() < startTime) continue;
        if (accept(date)) return starts;
      }
    }
    return starts;
  }

  if (freq === 'MONTHLY') {
    for (let month = 0; month < 900; month += 1) {
      const anchor = new Date(
        Date.UTC(
          startParts.y,
          startParts.mo - 1 + month * interval,
          1,
          startParts.h,
          startParts.mi,
          startParts.s
        )
      );
      if (anchor.getTime() > maxTime + 32 * DAY_MS) break;
      const daysInMonth = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0)).getUTCDate();

      let dayNumbers;
      if (byMonthDay) {
        dayNumbers = [...byMonthDay].sort((a, b) => a - b).filter((day) => day <= daysInMonth);
      } else if (byday && byday.length) {
        dayNumbers = [];
        for (let day = 1; day <= daysInMonth; day += 1) {
          const weekday = (new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), day)).getUTCDay() + 6) % 7;
          if (byday.includes(weekday)) dayNumbers.push(day);
        }
      } else {
        dayNumbers = [startParts.d].filter((day) => day <= daysInMonth);
      }

      for (const day of dayNumbers) {
        const date = new Date(
          Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), day, startParts.h, startParts.mi, startParts.s)
        );
        if (accept(date)) return starts;
      }
    }
    return starts;
  }

  if (freq === 'YEARLY') {
    for (let year = 0; year < 200; year += 1) {
      const date = new Date(
        Date.UTC(startParts.y + year * interval, startParts.mo - 1, startParts.d, startParts.h, startParts.mi, startParts.s)
      );
      if (date.getTime() > maxTime) break;
      if (accept(date)) break;
    }
    return starts;
  }

  return starts;
}

function durationMs(event) {
  if (!event.end) return event.allDay ? DAY_MS : 30 * 60 * 1000;
  const start = partsToDate(event.start);
  const end = partsToDate(event.end);
  const diff = end.getTime() - start.getTime();
  if (event.allDay) return Math.max(DAY_MS, diff || DAY_MS);
  return diff > 0 ? diff : 30 * 60 * 1000;
}

// Expand every event into occurrences that overlap the requested date window.
export function expandEvents(events, { from, to, tz = '' }) {
  const out = [];
  const windowStart = partsToDate({ y: Number(from.slice(0, 4)), mo: Number(from.slice(5, 7)), d: Number(from.slice(8, 10)) });
  const windowEnd = partsToDate({ y: Number(to.slice(0, 4)), mo: Number(to.slice(5, 7)), d: Number(to.slice(8, 10)) });
  if (Number.isNaN(windowStart.getTime()) || Number.isNaN(windowEnd.getTime())) return out;

  for (const event of events) {
    let baseStart = event.start;

    // UTC timestamps from a feed are shifted into the viewer's zone; floating
    // and TZID wall-clock times are kept exactly as authored.
    if (!baseStart.allDay && baseStart.utc) {
      baseStart = zonedParts(partsToDate(baseStart), tz);
    }

    const startPartsList = event.rrule
      ? ruleStarts(baseStart, event.rrule, windowEnd)
      : [baseStart];

    const span = durationMs(event);
    const allDay = event.allDay;
    const excluded = new Set((event.exdates || []).map((point) => dateKey(point)));
    const links =
      Array.isArray(event.meetingLinks) && event.meetingLinks.length
        ? event.meetingLinks
        : extractMeetingLinks(event);
    const meeting = links.length ? links[0].url : '';

    for (const startParts of startPartsList) {
      const startKey = dateKey(startParts);
      if (excluded.has(startKey)) continue;

      const endDate = new Date(partsToDate(startParts).getTime() + span);
      const endParts = dateToParts(endDate);
      const endKey = dateKey(endParts);

      if (startKey > to) continue;
      // All-day ends are exclusive dates, so an event ending on the window
      // start is already finished.
      if (allDay ? endKey <= from : endKey < from) continue;

      out.push({
        id: `${event.uid || 'event'}-${startKey}-${String(startParts.h).padStart(2, '0')}${String(
          startParts.mi
        ).padStart(2, '0')}`,
        title: event.title || 'Busy',
        start: allDay ? startKey : `${startKey}T${timeKey(startParts)}`,
        end: allDay ? endKey : `${endKey}T${timeKey(endParts)}`,
        date: startKey,
        endDate: endKey,
        allDay,
        location: event.location,
        url: meeting,
        meetingLinks: links,
        description: event.description,
      });
    }
  }

  return out;
}
