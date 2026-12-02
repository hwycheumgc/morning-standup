// The hero comic engine. Every strip is four panels: two "Before AI" beats
// and two "After AI" beats. Captions are short on purpose so the HTML/CSS
// panels never garble.

// The featured daily strip reuses the same in-panel inserts as the browser
// deck, so a first visit looks as rich as a locally generated strip.
import { SETS as DECK_SETS } from '../public/comic-deck.js';

const INSERTS = new Map(
  DECK_SETS.map((set) => [
    set.id,
    set.panels.map((panel) => ({
      bubble: panel.bubble,
      screenTag: panel.screenTag,
      sfx: panel.sfx,
    })),
  ])
);

export function panelInserts(setId, index) {
  const panels = INSERTS.get(setId);
  return (panels && panels[index]) || { bubble: '', screenTag: '', sfx: '' };
}

export const THEMES = [
  { id: 'debugging-loops', label: 'Debugging Loops', accent: '#b23a22' },
  { id: 'prompt-sprawl', label: 'Prompt Sprawl', accent: '#8a6212' },
  { id: 'agent-overload', label: 'Agent Overload', accent: '#2f5474' },
  { id: 'meeting-summaries', label: 'Meeting Summaries', accent: '#476237' },
];

const SETS = [
  {
    id: 'debug-1',
    theme: 'debugging-loops',
    title: 'The Three-Hour Stack Trace',
    panels: [
      { side: 'before', stamp: '09:00', title: 'One red test', caption: 'I read the stack trace like it is a family history.', scene: 'terminal' },
      { side: 'before', stamp: '13:00', title: 'Nine browser tabs', caption: 'Every tab says the same thing: upgrade the dependency and hope.', scene: 'stack' },
      { side: 'after', stamp: '09:02', title: 'Paste the whole repo', caption: 'I hand the model 400 files and ask, very gently, why?', scene: 'terminal' },
      { side: 'after', stamp: '16:00', title: 'The suggestion', caption: 'It suggests a console.log. I add it. It suggests another console.log.', scene: 'clock' },
    ],
  },
  {
    id: 'debug-2',
    theme: 'debugging-loops',
    title: 'The Rubber Duck Standup',
    panels: [
      { side: 'before', stamp: '08:40', title: 'The explanation', caption: 'I explain the bug to a rubber duck. The duck is polite. The bug stays.', scene: 'bubbles' },
      { side: 'before', stamp: '15:10', title: 'The accidental fix', caption: 'The fix is one character wide and I found it while doing something else.', scene: 'terminal' },
      { side: 'after', stamp: '08:42', title: 'The confidence', caption: 'The model says "this should work now" with total certainty and no context.', scene: 'agent' },
      { side: 'after', stamp: '15:11', title: 'The mystery', caption: 'It works. Nobody knows why. I schedule a meeting to never discuss it.', scene: 'stack' },
    ],
  },
  {
    id: 'debug-3',
    theme: 'debugging-loops',
    title: 'Git Blame Says Me',
    panels: [
      { side: 'before', stamp: '11:20', title: 'The naming', caption: 'Forty minutes to name a variable temp2. Worth it.', scene: 'terminal' },
      { side: 'before', stamp: '16:55', title: 'The blame', caption: 'I check git blame. It is me. It is always me.', scene: 'clock' },
      { side: 'after', stamp: '11:22', title: 'The diff', caption: 'The diff is 900 lines long. The bug is still there, but the code is confident.', scene: 'stack' },
      { side: 'after', stamp: '12:05', title: 'The review', caption: 'I ask the agent to review the agent. They agree the code is beautiful.', scene: 'bubbles' },
    ],
  },
  {
    id: 'debug-4',
    theme: 'debugging-loops',
    title: 'The Loop We Deserve',
    panels: [
      { side: 'before', stamp: '10:00', title: 'Print statements', caption: 'Twelve print statements. I delete eleven and ship the twelfth.', scene: 'terminal' },
      { side: 'before', stamp: '17:30', title: 'The final fix', caption: 'I fix it in five minutes and spend three hours explaining why it took so long.', scene: 'clock' },
      { side: 'after', stamp: '10:04', title: 'Render again', caption: 'The agent rewrites the file I asked it to read. Progress, in a direction.', scene: 'stack' },
      { side: 'after', stamp: '17:32', title: 'The explanation', caption: 'We now understand the bug equally well. Neither of us understands the bug.', scene: 'agent' },
    ],
  },

  {
    id: 'prompt-1',
    theme: 'prompt-sprawl',
    title: '1,400 Words of Please',
    panels: [
      { side: 'before', stamp: '09:00', title: 'The spec', caption: 'Three bullet points in a doc. Someone will read them after the deadline.', scene: 'calendar' },
      { side: 'before', stamp: '17:00', title: 'The alignment', caption: 'One hour to choose between the blue button and the blue button.', scene: 'bubbles' },
      { side: 'after', stamp: '09:10', title: 'The prompt', caption: 'It is 1,400 words and opens with "you are a helpful senior engineer who never lies".', scene: 'terminal' },
      { side: 'after', stamp: '09:40', title: 'The second chat', caption: 'I open a fresh chat to explain the first chat to a more patient model.', scene: 'stack' },
    ],
  },
  {
    id: 'prompt-2',
    theme: 'prompt-sprawl',
    title: 'Version Seven Is the One',
    panels: [
      { side: 'before', stamp: '10:30', title: 'Requirements', caption: 'The user says make it pop. I nod, like I know what pop is.', scene: 'bubbles' },
      { side: 'before', stamp: '14:00', title: 'Code review', caption: 'Forty-seven comments about naming, zero about the bug on line 12.', scene: 'terminal' },
      { side: 'after', stamp: '10:32', title: 'Prompt v7', caption: 'Version seven is basically a legal disclaimer with a please at the end.', scene: 'stack' },
      { side: 'after', stamp: '11:15', title: 'The output', caption: 'The model writes 800 words on why it cannot write the 20 lines I asked for.', scene: 'agent' },
    ],
  },
  {
    id: 'prompt-3',
    theme: 'prompt-sprawl',
    title: 'The Context Window',
    panels: [
      { side: 'before', stamp: '11:00', title: 'The wiki', caption: 'I open the page last edited by the person who has left the company.', scene: 'terminal' },
      { side: 'before', stamp: '15:30', title: 'The ticket', caption: 'The ticket says "does not work". The acceptance criteria says "works".', scene: 'calendar' },
      { side: 'after', stamp: '11:02', title: 'The dump', caption: 'I attach the style guide, the API docs and my childhood memories, for context.', scene: 'stack' },
      { side: 'after', stamp: '15:31', title: 'The vibe', caption: 'The prompt is perfect. The output is 30% correct and 100% confident.', scene: 'bubbles' },
    ],
  },
  {
    id: 'prompt-4',
    theme: 'prompt-sprawl',
    title: 'New Chat, New Me',
    panels: [
      { side: 'before', stamp: '09:30', title: 'The standup', caption: 'I explain today\'s plan to the team, who are all updating their status.', scene: 'bubbles' },
      { side: 'before', stamp: '16:00', title: 'The retro', caption: 'We agree the process is broken. We schedule a meeting about the process.', scene: 'calendar' },
      { side: 'after', stamp: '09:32', title: 'The context', caption: 'Forty files attached so the AI can understand the feature it is about to delete.', scene: 'terminal' },
      { side: 'after', stamp: '16:01', title: 'The cleanup', caption: 'New chat. That is it. That is the version control.', scene: 'agent' },
    ],
  },

  {
    id: 'agent-1',
    theme: 'agent-overload',
    title: 'Four Agents, One File',
    panels: [
      { side: 'before', stamp: '10:00', title: 'The queue', caption: 'Four tickets, three meetings and one good idea. The idea never leaves the queue.', scene: 'stack' },
      { side: 'before', stamp: '16:00', title: 'The merge', caption: 'I merge main into my branch and hope the conflict dissolves itself.', scene: 'terminal' },
      { side: 'after', stamp: '10:01', title: 'Spin up', caption: 'Three agents in three terminals. I forget which one has permissions.', scene: 'agent' },
      { side: 'after', stamp: '10:30', title: 'The festival', caption: 'Four agents are editing four files. The same four files. In four directions.', scene: 'stack' },
    ],
  },
  {
    id: 'agent-2',
    theme: 'agent-overload',
    title: 'The Agent That Meant Well',
    panels: [
      { side: 'before', stamp: '09:45', title: 'The CI', caption: 'The build is red. I refresh the build page like it is a slot machine.', scene: 'clock' },
      { side: 'before', stamp: '17:58', title: 'The deploy', caption: 'I deploy on Friday at 17:58. I am a brave engineer.', scene: 'terminal' },
      { side: 'after', stamp: '09:50', title: 'The cleanup', caption: 'The agent rewrote the auth layer because it looked unused.', scene: 'agent' },
      { side: 'after', stamp: '17:59', title: 'The rollback', caption: 'The rollback is also agent-generated. It removes the tests.', scene: 'terminal' },
    ],
  },
  {
    id: 'agent-3',
    theme: 'agent-overload',
    title: 'Subagents With Opinions',
    panels: [
      { side: 'before', stamp: '10:15', title: 'The handoff', caption: 'The handoff doc is 12 pages and starts with "it depends".', scene: 'stack' },
      { side: 'before', stamp: '13:45', title: 'The meeting', caption: 'This meeting could have been an email. The email could have been a closed bug.', scene: 'calendar' },
      { side: 'after', stamp: '10:20', title: 'The spawn', caption: 'An agent spawns a subagent. It has opinions on the poster design now.', scene: 'bubbles' },
      { side: 'after', stamp: '13:46', title: 'The review', caption: 'Three agents review each other\'s work and lose two files in the process.', scene: 'agent' },
    ],
  },
  {
    id: 'agent-4',
    theme: 'agent-overload',
    title: 'Who Wrote This?',
    panels: [
      { side: 'before', stamp: '11:30', title: 'Onboarding', caption: 'Day two. I still do not know which folder actually runs the app.', scene: 'stack' },
      { side: 'before', stamp: '16:20', title: 'The freeze', caption: 'Nothing broken, nothing deployed. A great Friday.', scene: 'clock' },
      { side: 'after', stamp: '11:32', title: 'The credit', caption: 'I say I wrote the good parts. The agent says it wrote all of them.', scene: 'bubbles' },
      { side: 'after', stamp: '16:21', title: 'The terms', caption: 'I read the terms of service out loud. The agent agrees and archives the repo.', scene: 'terminal' },
    ],
  },

  {
    id: 'meeting-1',
    theme: 'meeting-summaries',
    title: 'The Meeting After the Meeting',
    panels: [
      { side: 'before', stamp: '09:15', title: 'Standup', caption: 'Twelve people, one status update, zero standups standing.', scene: 'calendar' },
      { side: 'before', stamp: '11:00', title: 'The sync', caption: 'We sync on the sync from yesterday, which synced on Monday.', scene: 'bubbles' },
      { side: 'after', stamp: '09:20', title: 'The recap', caption: 'The AI summarises the meeting. The summary is longer than the meeting.', scene: 'terminal' },
      { side: 'after', stamp: '09:21', title: 'Action items', caption: 'It assigns every action item to me. I am not on the invite.', scene: 'agent' },
    ],
  },
  {
    id: 'meeting-2',
    theme: 'meeting-summaries',
    title: 'Aligned, Allegedly',
    panels: [
      { side: 'before', stamp: '10:00', title: 'The agenda', caption: 'The agenda is one line: "discuss".', scene: 'calendar' },
      { side: 'before', stamp: '14:30', title: 'The Q and A', caption: 'One person has questions. Eleven have other calls.', scene: 'bubbles' },
      { side: 'after', stamp: '10:02', title: 'The transcript', caption: 'The bot joins, records, and emails me a wall of words with zero decisions.', scene: 'terminal' },
      { side: 'after', stamp: '14:31', title: 'The follow-up', caption: 'A follow-up meeting is booked to review the summary of the last one.', scene: 'stack' },
    ],
  },
  {
    id: 'meeting-3',
    theme: 'meeting-summaries',
    title: 'Circle Back Tomorrow',
    panels: [
      { side: 'before', stamp: '09:00', title: 'The calendar', caption: 'Four days, 19 hours of calendar and a focus block that keeps moving.', scene: 'calendar' },
      { side: 'before', stamp: '16:45', title: 'The decision', caption: 'Everyone agrees. Nobody writes it down. We agree again next Tuesday.', scene: 'bubbles' },
      { side: 'after', stamp: '09:01', title: 'The summary', caption: 'Key takeaways: needs clarity, align on alignment, revisit later, circle back.', scene: 'terminal' },
      { side: 'after', stamp: '16:46', title: 'The notes', caption: 'The AI notes say the team was aligned. The team was not aligned.', scene: 'agent' },
    ],
  },
  {
    id: 'meeting-4',
    theme: 'meeting-summaries',
    title: 'The Bot Took Better Notes',
    panels: [
      { side: 'before', stamp: '10:00', title: 'Deep work', caption: 'I block two hours for deep work. I spend them in meetings.', scene: 'clock' },
      { side: 'before', stamp: '17:30', title: 'The reply', caption: 'I write a thoughtful email and get an auto-reply about deep work.', scene: 'terminal' },
      { side: 'after', stamp: '10:05', title: 'The stand-in', caption: 'The assistant joins on my behalf. It takes better notes than me.', scene: 'agent' },
      { side: 'after', stamp: '10:06', title: 'The bill', caption: 'It also books a meeting to bounce the ideas off itself.', scene: 'calendar' },
    ],
  },
];

export function findTheme(id) {
  return THEMES.find((theme) => theme.id === id) || null;
}

export function setById(id) {
  return SETS.find((set) => set.id === id) || null;
}

export function setCount() {
  return SETS.length;
}

// Stable pick for a calendar date, so an unseen day still gets a strip that
// does not change between reloads.
export function dailySet(date) {
  let hash = 2166136261;
  for (let i = 0; i < date.length; i += 1) {
    hash ^= date.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return SETS[(hash >>> 0) % SETS.length];
}

export function randomSet({ theme = null, exclude = null } = {}) {
  let pool = theme ? SETS.filter((set) => set.theme === theme) : SETS;
  if (!pool.length) pool = SETS;
  let candidates = pool.filter((set) => set.id !== exclude);
  if (!candidates.length) candidates = SETS.filter((set) => set.id !== exclude);
  if (!candidates.length) candidates = SETS;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function stripFromSet(set, { date, saved, generatedAt }) {
  const theme = findTheme(set.theme) || THEMES[0];
  return {
    date,
    setId: set.id,
    theme: theme.id,
    themeLabel: theme.label,
    accent: theme.accent,
    title: set.title,
    panels: set.panels.map((panel, index) => ({
      ...panel,
      ...panelInserts(set.id, index),
    })),
    saved: Boolean(saved),
    generatedAt: generatedAt || new Date().toISOString(),
  };
}
