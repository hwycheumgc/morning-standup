// The local joke deck. It is the Tier 2 engine: everything here runs in the
// browser with no network. A strip is four panels: two "Before AI" beats and two
// "After AI" beats. Captions stay short so they never garble.
//
// Every panel may also carry three in-panel comic inserts:
//   bubble    - a short speech or thought bubble
//   screenTag - a 2-3 word badge on the monitor
//   sfx       - a comic sound effect
// They are optional; a panel without them still renders cleanly.

export const THEMES = [
  { id: 'debugging-loops', label: 'Debugging Loops', accent: '#b23a22', art: '#e2a08c' },
  { id: 'prompt-sprawl', label: 'Prompt Sprawl', accent: '#8a6212', art: '#d9bc78' },
  { id: 'agent-overload', label: 'Agent Overload', accent: '#2f5474', art: '#a8c2dd' },
  { id: 'meeting-summaries', label: 'Meeting Summaries', accent: '#476237', art: '#b2cba3' },
];

// [side, stamp, title, caption, scene, inserts?]
const RAW = [
  {
    id: 'debug-1',
    theme: 'debugging-loops',
    title: 'The Three-Hour Stack Trace',
    panels: [
      ['before', '09:00', 'One red test', 'A family history of a stack trace.', 'terminal', { bubble: 'It works locally', screenTag: 'STACK TRACE', sfx: '*SIGH*' }],
      ['before', '13:00', 'Nine browser tabs', 'Nine tabs agree: upgrade and hope.', 'stack', { bubble: 'Just one more tab', screenTag: '9 TABS', sfx: '*CLICK*' }],
      ['after', '09:02', 'Paste the whole repo', '400 files. Gently: why?', 'coding', { bubble: 'Why 400 files?', screenTag: 'CONTEXT FULL', sfx: '*PASTE*' }],
      ['after', '16:00', 'The suggestion', 'Add a console log. Add another.', 'clock', { bubble: 'Try a console log', screenTag: 'STATUS: FINE', sfx: '*TICK*' }],
    ],
  },
  {
    id: 'debug-2',
    theme: 'debugging-loops',
    title: 'The Rubber Duck Standup',
    panels: [
      ['before', '08:40', 'The explanation', 'Polite duck. Stubborn bug.', 'coffee-mug', { bubble: 'Explain it to me', screenTag: 'NO NETWORK', sfx: '*QUACK*' }],
      ['before', '15:10', 'The accidental fix', 'One character wide. Found by accident.', 'coding', { bubble: 'Found it. One char.', screenTag: 'LGTM', sfx: '*DING*' }],
      ['after', '08:42', 'Total certainty', 'No context, no doubt.', 'agent', { bubble: 'Definitely works', screenTag: '99% SURE', sfx: '*WHIRR*' }],
      ['after', '15:11', 'The mystery', 'It works. Nobody knows why.', 'head-in-hands', { bubble: 'Nobody knows why', screenTag: 'SHIPPED', sfx: '*SIGH*' }],
    ],
  },
  {
    id: 'debug-3',
    theme: 'debugging-loops',
    title: 'Git Blame Says Me',
    panels: [
      ['before', '11:20', 'The naming', 'Forty minutes to name it temp2.', 'empty-desk', { bubble: 'Name it temp2?', screenTag: 'RENAMED', sfx: '*TAP TAP*' }],
      ['before', '16:55', 'The blame', 'Git blame says me. Always me.', 'clock', { bubble: 'Git blame says me', screenTag: "IT'S ME", sfx: '*BLAME*' }],
      ['after', '11:22', 'The diff', '900 lines. The bug survives.', 'stack', { bubble: '900 line diff', screenTag: '+4,812', sfx: '*SCROLL*' }],
      ['after', '12:05', 'The review', 'The agent reviews the agent.', 'coding', { bubble: 'Agent reviews agent', screenTag: 'APPROVED', sfx: '*STAMP*' }],
    ],
  },
  {
    id: 'debug-4',
    theme: 'debugging-loops',
    title: 'The Loop We Deserve',
    panels: [
      ['before', '10:00', 'Print statements', 'Twelve prints. Ship the twelfth.', 'coding', { bubble: 'Delete eleven prints', screenTag: '12 PRINTS', sfx: '*CLACK*' }],
      ['before', '17:30', 'The final fix', 'Five minute fix, three hour story.', 'coffee-mug', { bubble: '3 hours explaining', screenTag: '5 MIN FIX', sfx: '*SLURP*' }],
      ['after', '10:04', 'Render again', 'Rewrites the file it was asked to read.', 'terminal-overload', { bubble: 'Rewrite the file', screenTag: '99+ ERRORS', sfx: '*BEEP*' }],
      ['after', '17:32', 'The explanation', 'Neither understands. Both agree: fixed.', 'agent', { bubble: 'We call it fixed', screenTag: 'FIXED?', sfx: '*SHRUG*' }],
    ],
  },
  {
    id: 'debug-5',
    theme: 'debugging-loops',
    title: 'The Debugging Diet',
    panels: [
      ['before', '07:45', 'Breakfast', 'Coffee and a warning to ignore.', 'coffee-mug', { bubble: 'Ignore the warning', screenTag: '1 WARNING', sfx: '*SIP*' }],
      ['before', '11:30', 'The wall', 'Reads the error in a smaller font.', 'head-in-hands', { bubble: 'Smaller font now', screenTag: 'STILL RED', sfx: '*SIGH*' }],
      ['after', '09:40', 'The agent review', '14 issues. 13 are its own comments.', 'terminal-overload', { bubble: '14 issues found', screenTag: '13 SELF-REPORTS', sfx: '*WHIRR*' }],
      ['after', '17:00', 'The clean exit', 'One bug fixed. Zero by the agent.', 'empty-desk', { bubble: 'Desk is too clear', screenTag: 'NO BUGS?', sfx: '*CREAK*' }],
    ],
  },
  {
    id: 'debug-6',
    theme: 'debugging-loops',
    title: 'Works On My Machine',
    panels: [
      ['before', '09:10', 'Fresh clone', 'A lockfile with opinions.', 'empty-desk', { bubble: 'Fresh clone, fresh me', screenTag: 'CLEAN TREE', sfx: '*CLONE*' }],
      ['before', '10:40', 'Local pass', 'Tests pass here. Do not push.', 'coding', { bubble: 'Passes locally', screenTag: 'GREEN LOCAL', sfx: '*RUN*' }],
      ['after', '09:12', 'The CI verdict', 'Pipeline disagrees. Pipeline is right.', 'terminal-overload', { bubble: 'CI disagrees', screenTag: 'CI: RED', sfx: '*FAIL*' }],
      ['after', '11:00', 'The workaround', 'Retry, flag, coffee. Bug stays for morale.', 'coffee-mug', { bubble: 'Add a retry flag', screenTag: 'RETRY x3', sfx: '*SLURP*' }],
    ],
  },

  {
    id: 'prompt-1',
    theme: 'prompt-sprawl',
    title: '1,400 Words of Please',
    panels: [
      ['before', '09:00', 'The spec', 'Three bullets nobody reads.', 'calendar', { bubble: 'Three bullet points', screenTag: 'SPEC v1', sfx: '*DING*' }],
      ['before', '17:00', 'The alignment', 'Blue button or blue button.', 'coffee-mug', { bubble: 'Blue button or blue?', screenTag: 'ALIGNMENT', sfx: '*SIP*' }],
      ['after', '09:10', 'The prompt', '1,400 words, starts with helpful senior engineer.', 'coding', { bubble: '1,400 words of please', screenTag: 'PROMPT v7', sfx: '*TYPE*' }],
      ['after', '09:40', 'The second chat', 'Explains chat one to chat two.', 'head-in-hands', { bubble: 'New chat to explain', screenTag: 'CHAT #2', sfx: '*SIGH*' }],
    ],
  },
  {
    id: 'prompt-2',
    theme: 'prompt-sprawl',
    title: 'Version Seven Is the One',
    panels: [
      ['before', '10:30', 'Requirements', 'Make it pop. I nod knowingly.', 'calendar', { bubble: 'Make it pop', screenTag: 'REQ: POP', sfx: '*NOD*' }],
      ['before', '14:00', 'Code review', '47 naming notes, zero on the bug.', 'coding', { bubble: '47 naming nitpicks', screenTag: 'REVIEW', sfx: '*COMMENT*' }],
      ['after', '10:32', 'Prompt v7', 'A legal disclaimer with please.', 'stack', { bubble: 'Six paragraphs of please', screenTag: 'PROMPT v7', sfx: '*PASTE*' }],
      ['after', '11:15', 'The output', '800 words on why it cannot.', 'agent', { bubble: '800 words of no', screenTag: 'CANNOT', sfx: '*WHIRR*' }],
    ],
  },
  {
    id: 'prompt-3',
    theme: 'prompt-sprawl',
    title: 'The Context Window',
    panels: [
      ['before', '11:00', 'The wiki', 'Edited by someone who has left.', 'coding', { bubble: 'Wiki from 2014', screenTag: 'LAST EDITED', sfx: '*SCROLL*' }],
      ['before', '15:30', 'The ticket', 'Does not work / works.', 'calendar', { bubble: "Works / doesn't work", screenTag: 'TICKET', sfx: '*SHRUG*' }],
      ['after', '11:02', 'The dump', 'Style guide, API docs, childhood.', 'stack', { bubble: 'All the context', screenTag: '88 FILES', sfx: '*ATTACH*' }],
      ['after', '15:31', 'The vibe', '30% correct, 100% confident.', 'coffee-mug', { bubble: '30% correct, 100% sure', screenTag: 'CONFIDENT', sfx: '*SIP*' }],
    ],
  },
  {
    id: 'prompt-4',
    theme: 'prompt-sprawl',
    title: 'New Chat, New Me',
    panels: [
      ['before', '09:30', 'The standup', "Today's plan, everyone typing status.", 'calendar', { bubble: "Today's plan", screenTag: 'STANDUP', sfx: '*DING*' }],
      ['before', '16:00', 'The retro', 'Process broken. Meeting about process.', 'head-in-hands', { bubble: 'Meeting about meetings', screenTag: 'RETRO', sfx: '*SIGH*' }],
      ['after', '09:32', 'The context', '40 files so it can delete the feature.', 'coding', { bubble: '40 files for context', screenTag: 'CONTEXT', sfx: '*ATTACH*' }],
      ['after', '16:01', 'The cleanup', 'New chat. That is version control.', 'agent', { bubble: 'New chat. Version control.', screenTag: 'RESET', sfx: '*CLICK*' }],
    ],
  },
  {
    id: 'prompt-5',
    theme: 'prompt-sprawl',
    title: 'Prompt Engineering, Literally',
    panels: [
      ['before', '10:20', 'The rewrite', 'Two hours on a prompt that worked.', 'head-in-hands', { bubble: 'Rewrite what worked', screenTag: 'PROMPT v2', sfx: '*SIGH*' }],
      ['before', '09:30', 'The ritual', 'Fresh coffee, fresh chat, same bug.', 'coffee-mug', { bubble: 'Fresh chat, same bug', screenTag: 'COFFEE #4', sfx: '*SIP*' }],
      ['after', '10:22', 'The benchmark', 'Seven prompts, keep the confident one.', 'terminal-overload', { bubble: 'Test 7 prompts', screenTag: 'BEST GUESS', sfx: '*BEEP*' }],
      ['after', '15:40', 'The documentation', '900 words, versioned, still please.', 'coding', { bubble: '900 words, still please', screenTag: 'PROMPT v9', sfx: '*TYPE*' }],
    ],
  },
  {
    id: 'prompt-6',
    theme: 'prompt-sprawl',
    title: 'The Temperature Was 0.7',
    panels: [
      ['before', '09:00', 'The plan', 'The plan changes, the notes change.', 'coding', { bubble: 'Here is the plan', screenTag: 'PLAN v1', sfx: '*CLICK*' }],
      ['before', '13:00', 'The estimate', 'Two days work, four days alignment.', 'calendar', { bubble: 'Two days of work', screenTag: 'FOUR DAYS', sfx: '*DING*' }],
      ['after', '09:05', 'The output', 'New plan, new architecture, new font.', 'head-in-hands', { bubble: 'New plan, new font', screenTag: 'PLAN v9', sfx: '*WHIRR*' }],
      ['after', '16:30', 'The rollback', 'Yesterday, now a fresh direction.', 'empty-desk', { bubble: 'Roll back to yesterday', screenTag: 'REVERT', sfx: '*CREAK*' }],
    ],
  },

  {
    id: 'agent-1',
    theme: 'agent-overload',
    title: 'Four Agents, One File',
    panels: [
      ['before', '10:00', 'The queue', 'Four tickets, three meetings, one idea.', 'stack', { bubble: 'One good idea, queued', screenTag: '4 TICKETS', sfx: '*TICK*' }],
      ['before', '16:00', 'The merge', 'Merge main, hope for the best.', 'coding', { bubble: 'Merge and hope', screenTag: 'MERGE', sfx: '*CLICK*' }],
      ['after', '10:01', 'Spin up', 'Three terminals, one set of permissions.', 'agent', { bubble: 'Which one has perms?', screenTag: '3 AGENTS', sfx: '*WHIRR*' }],
      ['after', '10:30', 'The festival', 'Four agents, four files, four directions.', 'stack', { bubble: 'Four agents, four files', screenTag: 'SAME FILE', sfx: '*CRASH*' }],
    ],
  },
  {
    id: 'agent-2',
    theme: 'agent-overload',
    title: 'The Agent That Meant Well',
    panels: [
      ['before', '09:45', 'The CI', 'Refreshing the build page like a slot machine.', 'clock', { bubble: 'Refresh the build page', screenTag: 'BUILD: RED', sfx: '*TICK*' }],
      ['before', '17:58', 'The deploy', 'Friday 17:58. Brave engineer.', 'coding', { bubble: 'Friday 17:58 deploy', screenTag: 'YOLO', sfx: '*SHIP*' }],
      ['after', '09:50', 'The cleanup', 'Rewrites auth because it looked unused.', 'agent', { bubble: 'Rewrote the auth layer', screenTag: 'UNUSED?', sfx: '*WHIRR*' }],
      ['after', '17:59', 'The rollback', 'The rollback removes the tests.', 'terminal-overload', { bubble: 'Rollback removes tests', screenTag: 'OOF', sfx: '*BEEP*' }],
    ],
  },
  {
    id: 'agent-3',
    theme: 'agent-overload',
    title: 'Subagents With Opinions',
    panels: [
      ['before', '10:15', 'The handoff', '12 pages. Starts with it depends.', 'stack', { bubble: 'Handoff: it depends', screenTag: '12 PAGES', sfx: '*TAP*' }],
      ['before', '13:45', 'The meeting', 'Could have been an email. Could have been a bug.', 'calendar', { bubble: 'Email could be a bug', screenTag: 'MEETING', sfx: '*DING*' }],
      ['after', '10:20', 'The spawn', 'Subagent now has poster design opinions.', 'agent', { bubble: 'Subagent has design notes', screenTag: 'SUB-AGENT', sfx: '*WHIRR*' }],
      ['after', '13:46', 'The review', 'Three agents, three reviews, two lost files.', 'head-in-hands', { bubble: 'Lost two files', screenTag: 'WHERE?', sfx: '*SIGH*' }],
    ],
  },
  {
    id: 'agent-4',
    theme: 'agent-overload',
    title: 'Who Wrote This?',
    panels: [
      ['before', '11:30', 'Onboarding', 'Day two. Which folder runs the app?', 'empty-desk', { bubble: 'Day two: no idea', screenTag: 'NEW HIRE', sfx: '*SHRUG*' }],
      ['before', '16:20', 'The freeze', 'Nothing broken, nothing deployed.', 'clock', { bubble: 'Nothing broken, nothing shipped', screenTag: 'FRIDAY', sfx: '*TICK*' }],
      ['after', '11:32', 'The credit', 'I wrote the good parts. It wrote all of them.', 'coffee-mug', { bubble: 'I wrote the good parts', screenTag: 'MY CREDIT', sfx: '*SIP*' }],
      ['after', '16:21', 'The terms', 'Reads terms aloud; repo archived.', 'agent', { bubble: 'Agreed, archived repo', screenTag: 'ARCHIVED', sfx: '*WHIRR*' }],
    ],
  },
  {
    id: 'agent-5',
    theme: 'agent-overload',
    title: 'Agent-First Culture',
    panels: [
      ['before', '10:00', 'The backlog', 'Good ideas waiting for a sprint.', 'terminal-overload', { bubble: 'Backlog of good ideas', screenTag: 'SPRINT ∞', sfx: '*BEEP*' }],
      ['before', '14:30', 'The quiet hour', 'One untouched hour. Where is the team?', 'empty-desk', { bubble: 'One untouched hour', screenTag: 'QUIET', sfx: '*CREAK*' }],
      ['after', '10:02', 'The onboarding', 'Three agents onboard each other.', 'agent', { bubble: 'Three agents onboard', screenTag: '3 AGENTS', sfx: '*WHIRR*' }],
      ['after', '15:40', 'The sync', 'We sync on agents; nobody read code.', 'coffee-mug', { bubble: 'Nobody read the code', screenTag: 'ALIGNED', sfx: '*SIP*' }],
    ],
  },
  {
    id: 'agent-6',
    theme: 'agent-overload',
    title: 'The Self-Review',
    panels: [
      ['before', '09:20', 'The review', 'Reviewed carefully by scrolling past.', 'coding', { bubble: 'Reviewed by scrolling', screenTag: 'APPROVED', sfx: '*SCROLL*' }],
      ['before', '11:00', 'The queue', 'One more task, tab, notification.', 'terminal-overload', { bubble: 'One more tab', screenTag: '99+ TABS', sfx: '*BEEP*' }],
      ['after', '09:22', 'The assistant', 'Approves the parts it did not read.', 'agent', { bubble: 'Agent reviews review', screenTag: 'LGTM?', sfx: '*WHIRR*' }],
      ['after', '16:20', 'The audit', 'Signs off. Fresh chat: what changed?', 'head-in-hands', { bubble: 'Fresh chat: what changed?', screenTag: 'WHAT', sfx: '*SIGH*' }],
    ],
  },

  {
    id: 'meeting-1',
    theme: 'meeting-summaries',
    title: 'The Meeting After the Meeting',
    panels: [
      ['before', '09:15', 'Standup', 'Twelve people, one update, zero standups.', 'calendar', { bubble: 'Twelve people, no standups', screenTag: 'STANDUP', sfx: '*DING*' }],
      ['before', '11:00', 'The sync', "Today's sync syncs on yesterday's sync.", 'head-in-hands', { bubble: 'Sync about the sync', screenTag: 'SYNC', sfx: '*SIGH*' }],
      ['after', '09:20', 'The recap', 'Summary longer than the meeting.', 'coding', { bubble: 'Summary longer than meeting', screenTag: 'RECAP', sfx: '*TYPE*' }],
      ['after', '09:21', 'Action items', 'Every item assigned to me. Not invited.', 'agent', { bubble: 'Action items: all mine', screenTag: 'ME', sfx: '*WHIRR*' }],
    ],
  },
  {
    id: 'meeting-2',
    theme: 'meeting-summaries',
    title: 'Aligned, Allegedly',
    panels: [
      ['before', '10:00', 'The agenda', 'One line: discuss.', 'calendar', { bubble: 'Agenda: discuss', screenTag: 'AGENDA', sfx: '*DING*' }],
      ['before', '14:30', 'The Q and A', 'One asks. Eleven are on other calls.', 'coffee-mug', { bubble: 'Eleven are on calls', screenTag: 'MUTED', sfx: '*SLURP*' }],
      ['after', '10:02', 'The transcript', 'A wall of words. Zero decisions.', 'terminal-overload', { bubble: 'A wall of words', screenTag: '0 DECISIONS', sfx: '*BEEP*' }],
      ['after', '14:31', 'The follow-up', 'A meeting to review the summary.', 'stack', { bubble: 'Follow-up to follow-up', screenTag: 'MEETING #2', sfx: '*CREAK*' }],
    ],
  },
  {
    id: 'meeting-3',
    theme: 'meeting-summaries',
    title: 'Circle Back Tomorrow',
    panels: [
      ['before', '09:00', 'The calendar', 'Four days, 19 hours, focus block moving.', 'calendar', { bubble: 'Focus block, moved', screenTag: '19H CAL', sfx: '*DING*' }],
      ['before', '16:45', 'The decision', 'Everyone agrees. Nobody writes it.', 'head-in-hands', { bubble: 'Agreed. Nothing written.', screenTag: 'TUESDAY', sfx: '*SIGH*' }],
      ['after', '09:01', 'The summary', 'Needs clarity. Align on alignment.', 'coding', { bubble: 'Align on alignment', screenTag: 'CIRCLE BACK', sfx: '*TYPE*' }],
      ['after', '16:46', 'The notes', 'Notes say aligned. Team was not.', 'agent', { bubble: 'Notes say aligned', screenTag: "IT WASN'T", sfx: '*WHIRR*' }],
    ],
  },
  {
    id: 'meeting-4',
    theme: 'meeting-summaries',
    title: 'The Bot Took Better Notes',
    panels: [
      ['before', '10:00', 'Deep work', 'Two hours blocked. Spent in meetings.', 'clock', { bubble: 'Two hours of deep work', screenTag: 'DEEP WORK', sfx: '*TICK*' }],
      ['before', '17:30', 'The reply', 'Thoughtful email. Auto-reply about deep work.', 'coding', { bubble: 'Auto-reply: deep work', screenTag: 'OOO', sfx: '*DING*' }],
      ['after', '10:05', 'The stand-in', 'Joins for me. Takes better notes.', 'agent', { bubble: 'Takes better notes', screenTag: 'NOTES ✓', sfx: '*WHIRR*' }],
      ['after', '10:06', 'The bill', 'Books a meeting to bounce ideas off itself.', 'calendar', { bubble: 'Books a meeting with itself', screenTag: 'MEETING', sfx: '*CLICK*' }],
    ],
  },
  {
    id: 'meeting-5',
    theme: 'meeting-summaries',
    title: 'The Agenda Is the Meeting',
    panels: [
      ['before', '09:00', 'The invite', '30 minutes, three topics, no hope.', 'calendar', { bubble: '30 min, three topics', screenTag: 'NO HOPE', sfx: '*DING*' }],
      ['before', '10:15', 'The pause', 'Thoughtful pause, second coffee, decision.', 'coffee-mug', { bubble: 'Second coffee, decision', screenTag: 'DECIDED?', sfx: '*SIP*' }],
      ['after', '09:10', 'The bot', 'Joins, takes notes, adds another meeting.', 'coding', { bubble: 'Bot adds a meeting', screenTag: 'MEETING #2', sfx: '*TYPE*' }],
      ['after', '10:20', 'The absent', 'Empty room. 2,000 words on alignment.', 'empty-desk', { bubble: '2,000 words of alignment', screenTag: 'ALIGNED', sfx: '*CREAK*' }],
    ],
  },
  {
    id: 'meeting-6',
    theme: 'meeting-summaries',
    title: 'Sorry, I Was on Mute',
    panels: [
      ['before', '09:30', 'The meeting', 'Starts with can everyone hear me.', 'head-in-hands', { bubble: 'Can you hear me?', screenTag: 'ON MUTE', sfx: '*SIGH*' }],
      ['before', '13:30', 'The reschedule', 'Moves next to the other meeting.', 'calendar', { bubble: 'Moved next to itself', screenTag: 'RESCHEDULED', sfx: '*DING*' }],
      ['after', '09:32', 'The assistant', 'Summarises the parts I missed.', 'agent', { bubble: 'Summarised my absence', screenTag: 'YOU MISSED IT', sfx: '*WHIRR*' }],
      ['after', '13:32', 'The follow-up', 'Fresh meeting to recap the recap.', 'terminal-overload', { bubble: 'Recap of the recap', screenTag: 'MEETING #3', sfx: '*BEEP*' }],
    ],
  },
];

const LIMITS = { bubble: 42, screenTag: 16, sfx: 16 };

function clip(value, limit) {
  return String(value == null ? '' : value)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

export const SETS = RAW.map((set) => ({
  ...set,
  panels: set.panels.map(([side, stamp, title, caption, scene, inserts = {}]) => ({
    side,
    stamp,
    title,
    caption,
    scene,
    bubble: clip(inserts.bubble, LIMITS.bubble),
    screenTag: clip(inserts.screenTag, LIMITS.screenTag),
    sfx: clip(inserts.sfx, LIMITS.sfx),
  })),
}));

export function findTheme(id) {
  if (!id) return null;
  return THEMES.find((theme) => theme.id === id || theme.label === id) || null;
}

export function setById(id) {
  return SETS.find((set) => set.id === id) || null;
}

// Stable pick for a calendar date so the offline deck preview does not change
// between reloads.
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

export function stripFromSet(set, { date, saved }) {
  const theme = findTheme(set.theme) || THEMES[0];
  return {
    date,
    setId: set.id,
    theme: theme.id,
    themeLabel: theme.label,
    accent: theme.accent,
    title: set.title,
    panels: set.panels.map((panel) => ({ ...panel })),
    saved: Boolean(saved),
    generatedAt: new Date().toISOString(),
  };
}

// Compose a fresh strip by pairing the first half of one set with the second
// half of another set in the same theme.
export function composeDeckStrip({ date, theme = null, exclude = null } = {}) {
  const base = randomSet({ theme, exclude });
  let panels = base.panels;
  let title = base.title;
  if (Math.random() < 0.34) {
    const other = randomSet({ theme: base.theme, exclude: base.id });
    if (other && other.id !== base.id) {
      panels = [
        ...base.panels.filter((panel) => panel.side === 'before'),
        ...other.panels.filter((panel) => panel.side === 'after'),
      ];
    }
  }
  return stripFromSet({ ...base, title, panels }, { date, saved: false });
}
