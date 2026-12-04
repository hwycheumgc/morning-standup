// A pre-loaded demo agenda so every visitor sees a working schedule
// immediately. Events are generated per date from a small weekly template.

const MEET = 'https://meet.google.com/';
const TEAMS = 'https://teams.microsoft.com/l/meetup-join/19%3Ameeting_demo%40thread.v2/0';

const WEEKDAYS = [
  {
    key: 'focus',
    title: 'Focus block: read the agent logs',
    start: '08:45',
    end: '09:00',
    kind: 'personal',
    location: 'Desk',
  },
  {
    key: 'standup',
    title: 'Standup — the human round',
    start: '09:15',
    end: '09:30',
    kind: 'work',
    location: 'Google Meet',
    url: `${MEET}lxj-wqpd-eth`,
  },
  {
    key: 'agent-sync',
    title: 'Agent sync (3 agents, 1 opinion)',
    start: '10:00',
    end: '10:20',
    kind: 'work',
    location: 'Google Meet',
    url: `${MEET}fta-rvpq-gas`,
  },
  {
    key: 'prompt-review',
    title: 'Prompt review: v9_final_FINAL',
    start: '11:00',
    end: '11:45',
    kind: 'work',
    location: 'Microsoft Teams',
    url: TEAMS,
  },
  {
    key: 'lunch',
    title: 'Lunch, away from the keyboard',
    start: '12:30',
    end: '13:15',
    kind: 'personal',
    location: 'Kitchen',
  },
  {
    key: 'debug-loop',
    title: 'Debug loop (recurring, forever)',
    start: '14:00',
    end: '15:00',
    kind: 'work',
    location: 'Google Meet',
    url: `${MEET}bmv-hkza-pun`,
  },
  {
    key: 'one-on-one',
    title: '1:1 with the intern (also an agent)',
    start: '15:30',
    end: '15:50',
    kind: 'work',
    location: 'Google Meet',
    url: `${MEET}qwe-tiop-asd`,
  },
  {
    key: 'retro',
    title: 'Retro: what did the agents ship?',
    start: '16:00',
    end: '16:30',
    kind: 'work',
    days: [4],
    location: 'Microsoft Teams',
    url: TEAMS,
  },
];

const ALL_DAY = [
  {
    key: 'deadline-prompt',
    title: 'Deadline: clean up prompt sprawl',
    kind: 'work',
    days: [2],
  },
  {
    key: 'freeze',
    title: 'Code freeze from 16:00 (trust me)',
    kind: 'work',
    days: [4],
  },
  {
    key: 'side-project',
    title: 'Side project: rebuild the calendar with AI',
    kind: 'personal',
    days: [6],
  },
];

const DAY = 86400000;

function pad(n) {
  return String(n).padStart(2, '0');
}

function keyOf(date) {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function parseKey(key) {
  const [y, mo, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d, 12, 0, 0));
}

// JS weekday with Monday as 0.
function mondayIndex(date) {
  return (date.getUTCDay() + 6) % 7;
}

export function demoEvents(from, to) {
  const events = [];
  let cursor = parseKey(from);
  const end = parseKey(to);
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(end.getTime())) return events;

  let guard = 0;
  while (cursor.getTime() <= end.getTime() && guard < 400) {
    guard += 1;
    const dateKey = keyOf(cursor);
    const weekday = mondayIndex(cursor);
    const isWorkday = weekday < 5;

    if (isWorkday) {
      for (const item of WEEKDAYS) {
        if (item.days && !item.days.includes(weekday)) continue;
        events.push({
          id: `demo-${item.key}-${dateKey}`,
          title: item.title,
          start: `${dateKey}T${item.start}`,
          end: `${dateKey}T${item.end}`,
          date: dateKey,
          allDay: false,
          location: item.location || '',
          url: item.url || '',
          calendar: 'Demo Schedule',
          kind: item.kind,
          source: 'demo',
        });
      }
    }

    for (const item of ALL_DAY) {
      if (item.days && !item.days.includes(weekday)) continue;
      events.push({
        id: `demo-${item.key}-${dateKey}`,
        title: item.title,
        start: dateKey,
        end: dateKey,
        date: dateKey,
        allDay: true,
        location: '',
        url: '',
        calendar: 'Demo Schedule',
        kind: item.kind,
        source: 'demo',
      });
    }

    cursor = new Date(cursor.getTime() + DAY);
  }

  return events;
}

export function demoSources(count) {
  return [
    {
      id: 'demo',
      name: 'Demo Schedule',
      kind: 'demo',
      status: 'ok',
      count,
      detail: 'Pre-loaded sample agenda',
    },
  ];
}
