/* Morning Standup — demo sandbox.
   Everything here runs in the visitor's browser. No fetch, no server, no workers. */
(function () {
  "use strict";

  var STORAGE_KEY = "morning-standup-demo-v1";
  var today = new Date();

  var THEMES = [
    { id: "debugging-loops", label: "Debugging Loops" },
    { id: "prompt-sprawl", label: "Prompt Sprawl" },
    { id: "agent-overload", label: "Agent Overload" },
    { id: "meeting-summaries", label: "Meeting Summaries" }
  ];

  var STRIPS = [
    {
      id: "debug-1",
      theme: "debugging-loops",
      title: "The Three-Hour Stack Trace",
      panels: [
        ["before", "09:00", "One red test", "A family history of a stack trace.", "terminal", "It works locally", "STACK TRACE", "*SIGH*"],
        ["before", "13:00", "Nine browser tabs", "Nine tabs agree: upgrade and hope.", "stack", "Just one more tab", "9 TABS", "*CLICK*"],
        ["after", "09:02", "Paste the whole repo", "400 files. Gently: why?", "coding", "Why 400 files?", "CONTEXT FULL", "*PASTE*"],
        ["after", "16:00", "The suggestion", "Add a console log. Add another.", "clock", "Try a console log", "STATUS: FINE", "*TICK*"]
      ]
    },
    {
      id: "prompt-1",
      theme: "prompt-sprawl",
      title: "1,400 Words of Please",
      panels: [
        ["before", "09:00", "The spec", "Three bullets nobody reads.", "calendar", "Three bullet points", "SPEC v1", "*DING*"],
        ["before", "17:00", "The alignment", "Blue button or blue button.", "coffee-mug", "Blue button or blue?", "ALIGNMENT", "*SIP*"],
        ["after", "09:10", "The prompt", "1,400 words, starts with helpful senior engineer.", "coding", "1,400 words of please", "PROMPT v7", "*TYPE*"],
        ["after", "09:40", "The second chat", "Explains chat one to chat two.", "head-in-hands", "New chat to explain", "CHAT #2", "*SIGH*"]
      ]
    },
    {
      id: "agent-1",
      theme: "agent-overload",
      title: "Four Agents, One File",
      panels: [
        ["before", "10:00", "The queue", "Four tickets, three meetings, one idea.", "stack", "One good idea, queued", "4 TICKETS", "*TICK*"],
        ["before", "16:00", "The merge", "Merge main, hope for the best.", "coding", "Merge and hope", "MERGE", "*CLICK*"],
        ["after", "10:01", "Spin up", "Three terminals, one set of permissions.", "agent", "Which one has perms?", "3 AGENTS", "*WHIRR*"],
        ["after", "10:30", "The festival", "Four agents, four files, four directions.", "stack", "Four agents, four files", "SAME FILE", "*CRASH*"]
      ]
    },
    {
      id: "meeting-1",
      theme: "meeting-summaries",
      title: "The Meeting After the Meeting",
      panels: [
        ["before", "09:15", "Standup", "Twelve people, one update, zero standups.", "calendar", "Twelve people, no standups", "STANDUP", "*DING*"],
        ["before", "11:00", "The sync", "Today's sync syncs on yesterday's sync.", "head-in-hands", "Sync about the sync", "SYNC", "*SIGH*"],
        ["after", "09:20", "The recap", "Summary longer than the meeting.", "coding", "Summary longer than meeting", "RECAP", "*TYPE*"],
        ["after", "09:21", "Action items", "Every item assigned to me. Not invited.", "agent", "Action items: all mine", "ME", "*WHIRR*"]
      ]
    }
  ].map(function (strip) {
    return {
      id: strip.id,
      theme: strip.theme,
      title: strip.title,
      panels: strip.panels.map(function (panel) {
        return {
          side: panel[0],
          time: panel[1],
          title: panel[2],
          caption: panel[3],
          scene: panel[4],
          bubble: panel[5],
          tag: panel[6],
          sfx: panel[7]
        };
      })
    };
  });

  var WEEKDAYS = [
    { key: "focus", title: "Focus block: read the agent logs", start: "08:45", end: "09:00", kind: "personal", location: "Desk" },
    { key: "standup", title: "Standup — the human round", start: "09:15", end: "09:30", kind: "work", location: "Google Meet" },
    { key: "agent-sync", title: "Agent sync (3 agents, 1 opinion)", start: "10:00", end: "10:20", kind: "work", location: "Google Meet" },
    { key: "prompt-review", title: "Prompt review: v9_final_FINAL", start: "11:00", end: "11:45", kind: "work", location: "Microsoft Teams" },
    { key: "lunch", title: "Lunch, away from the keyboard", start: "12:30", end: "13:15", kind: "personal", location: "Kitchen" },
    { key: "debug-loop", title: "Debug loop (recurring, forever)", start: "14:00", end: "15:00", kind: "work", location: "Google Meet" },
    { key: "one-on-one", title: "1:1 with the intern (also an agent)", start: "15:30", end: "15:50", kind: "work", location: "Google Meet" },
    { key: "retro", title: "Retro: what did the agents ship?", start: "16:00", end: "16:30", kind: "work", days: [4], location: "Microsoft Teams" }
  ];

  var ALL_DAY = [
    { key: "deadline-prompt", title: "Deadline: clean up prompt sprawl", kind: "work", days: [2] },
    { key: "freeze", title: "Code freeze from 16:00 (trust me)", kind: "work", days: [4] },
    { key: "side-project", title: "Side project: rebuild the calendar with AI", kind: "personal", days: [6] }
  ];

  var state = loadState();
  var dom = {};
  var stripAnnounced = false;

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function dateKey(date) {
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }

  function mondayIndex(date) {
    return (date.getDay() + 6) % 7;
  }

  function selectedDate() {
    var date = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0, 0);
    date.setDate(date.getDate() + state.offset);
    return date;
  }

  function fullDateLabel(date) {
    return new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(date);
  }

  function shortDateLabel(date) {
    return new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      day: "numeric",
      month: "short"
    }).format(date);
  }

  function loadState() {
    var fallback = { offset: 0, stripId: STRIPS[0].id, completed: {} };
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return fallback;
      var offset = Number(parsed.offset);
      var stripId = STRIPS.some(function (strip) {
        return strip.id === parsed.stripId;
      })
        ? parsed.stripId
        : fallback.stripId;
      var completed = {};
      if (parsed.completed && typeof parsed.completed === "object") {
        Object.keys(parsed.completed).forEach(function (key) {
          if (parsed.completed[key] === true) completed[key] = true;
        });
      }
      return {
        offset: Number.isFinite(offset) && Math.abs(offset) <= 60 ? Math.round(offset) : 0,
        stripId: stripId,
        completed: completed
      };
    } catch (error) {
      return fallback;
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      /* Private mode or a full quota: the demo keeps working in memory. */
    }
  }

  function announce(message) {
    if (dom.status) dom.status.textContent = message;
  }

  function eventsFor(date) {
    var key = dateKey(date);
    var weekday = mondayIndex(date);
    var events = [];

    if (weekday < 5) {
      WEEKDAYS.forEach(function (item) {
        if (item.days && item.days.indexOf(weekday) === -1) return;
        events.push({
          id: "demo-" + item.key + "-" + key,
          title: item.title,
          start: item.start,
          end: item.end,
          allDay: false,
          kind: item.kind,
          location: item.location
        });
      });
    }

    ALL_DAY.forEach(function (item) {
      if (item.days && item.days.indexOf(weekday) === -1) return;
      events.push({
        id: "demo-" + item.key + "-" + key,
        title: item.title,
        start: "",
        end: "",
        allDay: true,
        kind: item.kind,
        location: ""
      });
    });

    return events.sort(function (a, b) {
      if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
      return a.start.localeCompare(b.start);
    });
  }

  function sceneSvg(scene) {
    var ink = "#241d16";
    var paper = "#fbf7ec";
    var body = "";

    switch (scene) {
      case "terminal":
        body =
          '<rect x="20" y="15" width="120" height="58" rx="5" fill="' + paper + '" stroke="' + ink + '" stroke-width="3"/>' +
          '<path d="M20 28h120" stroke="' + ink + '" stroke-width="3"/>' +
          '<circle cx="29" cy="21.5" r="2" fill="' + ink + '"/><circle cx="37" cy="21.5" r="2" fill="' + ink + '"/>' +
          '<path d="M32 40h26M32 48h52M32 56h36" stroke="' + ink + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<rect x="100" y="53" width="12" height="3.4" rx="1" fill="' + ink + '"/>' +
          '<path d="M60 73v8M100 73v8M50 82h60" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>';
        break;
      case "stack":
        body =
          '<rect x="30" y="14" width="82" height="48" rx="4" fill="' + paper + '" stroke="' + ink + '" stroke-width="3"/>' +
          '<path d="M40 26h30M40 34h48M40 42h36" stroke="' + ink + '" stroke-width="2.4" stroke-linecap="round"/>' +
          '<rect x="46" y="28" width="82" height="48" rx="4" fill="' + paper + '" stroke="' + ink + '" stroke-width="3"/>' +
          '<path d="M56 40h30M56 48h48" stroke="' + ink + '" stroke-width="2.4" stroke-linecap="round"/>' +
          '<rect x="62" y="42" width="76" height="34" rx="4" fill="' + paper + '" stroke="' + ink + '" stroke-width="3"/>' +
          '<path d="M72 52h32M72 60h40" stroke="' + ink + '" stroke-width="2.4" stroke-linecap="round"/>';
        break;
      case "coding":
        body =
          '<rect x="16" y="20" width="78" height="50" rx="4" fill="' + paper + '" stroke="' + ink + '" stroke-width="3"/>' +
          '<path d="M27 33h20M27 41h34M27 49h26M27 57h18" stroke="' + ink + '" stroke-width="2.4" stroke-linecap="round"/>' +
          '<circle cx="118" cy="39" r="14" fill="' + paper + '" stroke="' + ink + '" stroke-width="3"/>' +
          '<path d="M110 36c1-6 14-7 16 0" stroke="' + ink + '" stroke-width="3" stroke-linecap="round" fill="none"/>' +
          '<path d="M106 70c1-12 7-18 12-18s11 6 12 18" fill="' + paper + '" stroke="' + ink + '" stroke-width="3"/>' +
          '<path d="M96 70h48" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>';
        break;
      case "clock":
        body =
          '<circle cx="80" cy="45" r="28" fill="' + paper + '" stroke="' + ink + '" stroke-width="3.4"/>' +
          '<path d="M80 45V28M80 45l12 8" stroke="' + ink + '" stroke-width="3.4" stroke-linecap="round"/>' +
          '<path d="M80 10v5M80 75v5M45 45h5M110 45h5" stroke="' + ink + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M20 78h120" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>';
        break;
      case "calendar":
        body =
          '<rect x="35" y="16" width="90" height="62" rx="5" fill="' + paper + '" stroke="' + ink + '" stroke-width="3"/>' +
          '<path d="M35 32h90" stroke="' + ink + '" stroke-width="3"/>' +
          '<path d="M54 10v12M106 10v12" stroke="' + ink + '" stroke-width="3.4" stroke-linecap="round"/>' +
          '<rect x="45" y="40" width="16" height="11" rx="2" fill="' + ink + '"/>' +
          '<rect x="72" y="40" width="16" height="11" rx="2" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
          '<rect x="99" y="40" width="16" height="11" rx="2" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
          '<rect x="45" y="58" width="16" height="11" rx="2" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
          '<rect x="72" y="58" width="16" height="11" rx="2" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
          '<rect x="99" y="58" width="16" height="11" rx="2" fill="' + ink + '"/>';
        break;
      case "coffee-mug":
        body =
          '<path d="M50 32h45v30a12 12 0 0 1-12 12H62a12 12 0 0 1-12-12z" fill="' + paper + '" stroke="' + ink + '" stroke-width="3"/>' +
          '<path d="M95 40h8a8 8 0 0 1 0 16h-8" fill="none" stroke="' + ink + '" stroke-width="3"/>' +
          '<path d="M60 24c-3-4 3-6 0-10M74 24c-3-4 3-6 0-10M88 24c-3-4 3-6 0-10" stroke="' + ink + '" stroke-width="2.6" stroke-linecap="round" fill="none"/>' +
          '<path d="M36 80h88" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>';
        break;
      case "head-in-hands":
        body =
          '<circle cx="80" cy="34" r="19" fill="' + paper + '" stroke="' + ink + '" stroke-width="3"/>' +
          '<path d="M62 30c2-10 34-12 36 0" stroke="' + ink + '" stroke-width="3" stroke-linecap="round" fill="none"/>' +
          '<path d="M60 58c-6 0-11 5-11 11M100 58c6 0 11 5 11 11" stroke="' + ink + '" stroke-width="3" stroke-linecap="round" fill="none"/>' +
          '<path d="M40 80h80" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>';
        break;
      case "agent":
        body =
          '<rect x="46" y="26" width="68" height="44" rx="9" fill="' + paper + '" stroke="' + ink + '" stroke-width="3"/>' +
          '<path d="M80 26v-7" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>' +
          '<circle cx="80" cy="16" r="3" fill="' + ink + '"/>' +
          '<circle cx="68" cy="43" r="4.5" fill="' + ink + '"/><circle cx="92" cy="43" r="4.5" fill="' + ink + '"/>' +
          '<path d="M68 58h24" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>' +
          '<path d="M58 70v8M102 70v8" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>';
        break;
      default:
        body = '<circle cx="80" cy="45" r="22" fill="' + paper + '" stroke="' + ink + '" stroke-width="3"/>';
    }

    return '<svg viewBox="0 0 160 90" aria-hidden="true" focusable="false">' + body + "</svg>";
  }

  function panelNode(panel) {
    var figure = document.createElement("figure");
    figure.className = "comic-panel";
    figure.setAttribute("data-side", panel.side);

    var art = document.createElement("div");
    art.className = "panel-art";
    art.innerHTML = sceneSvg(panel.scene);

    var bubble = document.createElement("span");
    bubble.className = "panel-bubble";
    bubble.textContent = panel.bubble;
    art.appendChild(bubble);

    var tag = document.createElement("span");
    tag.className = "screen-tag";
    tag.textContent = panel.tag;
    art.appendChild(tag);

    var sfx = document.createElement("span");
    sfx.className = "panel-sfx";
    sfx.textContent = panel.sfx;
    art.appendChild(sfx);

    var body = document.createElement("figcaption");
    body.className = "panel-body";

    var head = document.createElement("div");
    head.className = "panel-head";
    var badge = document.createElement("span");
    badge.className = "panel-badge";
    badge.textContent = panel.side === "after" ? "After AI" : "Before AI";
    var stamp = document.createElement("span");
    stamp.className = "panel-stamp";
    stamp.textContent = panel.time;
    head.appendChild(badge);
    head.appendChild(stamp);

    var title = document.createElement("h3");
    title.className = "panel-title";
    title.textContent = panel.title;

    var caption = document.createElement("p");
    caption.className = "panel-caption";
    caption.textContent = panel.caption;

    body.appendChild(head);
    body.appendChild(title);
    body.appendChild(caption);
    figure.appendChild(art);
    figure.appendChild(body);
    return figure;
  }

  function currentStrip() {
    return (
      STRIPS.find(function (strip) {
        return strip.id === state.stripId;
      }) || STRIPS[0]
    );
  }

  function renderStrip(announceChange) {
    var strip = currentStrip();
    var date = selectedDate();
    dom.strip.setAttribute("data-theme", strip.theme);
    dom.stripTitle.textContent = strip.title;
    dom.stripDate.textContent = shortDateLabel(date);
    dom.stripDate.setAttribute("datetime", dateKey(date));
    dom.grid.replaceChildren.apply(
      dom.grid,
      strip.panels.map(panelNode)
    );

    Array.prototype.forEach.call(dom.themeRow.querySelectorAll(".theme-pill"), function (pill) {
      var pressed = pill.getAttribute("data-theme-id") === strip.theme;
      pill.setAttribute("aria-pressed", String(pressed));
    });

    if (announceChange) {
      var theme = THEMES.find(function (item) {
        return item.id === strip.theme;
      });
      dom.stripStatus.textContent = "Strip: " + strip.title + " — " + (theme ? theme.label : "Comic deck") + ".";
    } else if (!stripAnnounced) {
      stripAnnounced = true;
    }
  }

  function eventNode(event) {
    var done = state.completed[event.id] === true;
    var li = document.createElement("li");
    li.className = "event";
    li.setAttribute("data-done", String(done));

    var time = document.createElement("div");
    time.className = "event-time";
    if (event.allDay) {
      var allDay = document.createElement("span");
      allDay.className = "all-day";
      allDay.textContent = "All day";
      time.appendChild(allDay);
    } else {
      var start = document.createElement("span");
      start.textContent = event.start;
      var end = document.createElement("span");
      end.className = "end";
      end.textContent = "– " + event.end;
      time.appendChild(start);
      time.appendChild(end);
    }

    var body = document.createElement("div");
    body.className = "event-body";
    var title = document.createElement("h3");
    title.textContent = event.title;
    var meta = document.createElement("p");
    meta.className = "event-meta";

    var calendar = document.createElement("span");
    calendar.className = "event-cal";
    calendar.textContent = "Demo Schedule";
    meta.appendChild(calendar);

    var kind = document.createElement("span");
    kind.className = "event-kind";
    kind.textContent = event.kind === "personal" ? "Personal" : "Work";
    meta.appendChild(kind);

    if (event.location) {
      var place = document.createElement("span");
      place.textContent = event.location;
      meta.appendChild(place);
    }

    body.appendChild(title);
    body.appendChild(meta);

    var toggle = document.createElement("label");
    toggle.className = "done-toggle";
    var checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = done;
    checkbox.setAttribute("data-event-id", event.id);
    var box = document.createElement("span");
    box.className = "box";
    box.setAttribute("aria-hidden", "true");
    var label = document.createElement("span");
    label.className = "sr-only";
    label.textContent = "Mark “" + event.title + "” as done";
    toggle.appendChild(checkbox);
    toggle.appendChild(box);
    toggle.appendChild(label);

    checkbox.addEventListener("change", function () {
      if (checkbox.checked) state.completed[event.id] = true;
      else delete state.completed[event.id];
      li.setAttribute("data-done", String(checkbox.checked));
      persist();
      updateSummary();
      announce(
        checkbox.checked
          ? "Marked “" + event.title + "” as done."
          : "Marked “" + event.title + "” as not done."
      );
    });

    li.appendChild(time);
    li.appendChild(body);
    li.appendChild(toggle);
    return li;
  }

  function updateSummary() {
    var events = eventsFor(selectedDate());
    var done = events.filter(function (event) {
      return state.completed[event.id] === true;
    }).length;
    dom.agendaSummary.textContent =
      events.length + (events.length === 1 ? " event" : " events") + " · " + done + " done";
  }

  function updateUpNext(events) {
    if (!events.length) {
      dom.upNext.hidden = true;
      return;
    }

    var candidates = events.filter(function (event) {
      return !event.allDay;
    });

    if (state.offset === 0) {
      var now = new Date();
      var minutes = now.getHours() * 60 + now.getMinutes();
      candidates = candidates.filter(function (event) {
        var parts = event.start.split(":");
        return Number(parts[0]) * 60 + Number(parts[1]) >= minutes;
      });
    }

    if (!candidates.length) {
      dom.upNext.hidden = true;
      return;
    }

    var next = candidates[0];
    dom.upNext.hidden = false;
    dom.upNextTime.textContent = next.start;
    dom.upNextTitle.textContent = next.title;
  }

  function renderAgenda() {
    var date = selectedDate();
    var events = eventsFor(date);
    var dayName = new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(date);

    dom.agendaTitle.textContent = state.offset === 0 ? "Today's schedule" : dayName + "'s schedule";
    dom.dateLabel.textContent = fullDateLabel(date);
    dom.dateLabel.setAttribute("datetime", dateKey(date));

    if (events.length) {
      dom.empty.hidden = true;
      dom.list.replaceChildren.apply(
        dom.list,
        events.map(eventNode)
      );
    } else {
      dom.list.replaceChildren();
      dom.empty.hidden = false;
    }

    updateSummary();
    updateUpNext(events);
    renderStrip(false);
  }

  function renderAll() {
    renderAgenda();
  }

  function selectTheme(themeId) {
    var strip = STRIPS.find(function (item) {
      return item.theme === themeId;
    });
    if (!strip) return;
    state.stripId = strip.id;
    persist();
    renderStrip(true);
  }

  function nextJoke() {
    var index = STRIPS.findIndex(function (strip) {
      return strip.id === state.stripId;
    });
    state.stripId = STRIPS[(index + 1) % STRIPS.length].id;
    persist();
    renderStrip(true);
  }

  function shiftDate(delta) {
    state.offset = Math.max(-60, Math.min(60, state.offset + delta));
    persist();
    renderAgenda();
    announce(state.offset === 0 ? "Showing today." : "Showing " + fullDateLabel(selectedDate()) + ".");
  }

  function resetDemo() {
    state = { offset: 0, stripId: STRIPS[0].id, completed: {} };
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      /* Nothing to clear if storage is unavailable. */
    }
    renderAgenda();
    announce("Demo data reset. Sample agenda restored and completed items cleared.");
  }

  function init() {
    dom = {
      grid: document.getElementById("comic-grid"),
      strip: document.getElementById("strip"),
      stripTitle: document.getElementById("strip-title"),
      stripDate: document.getElementById("strip-date"),
      stripStatus: document.getElementById("strip-status"),
      themeRow: document.getElementById("theme-row"),
      dateLabel: document.getElementById("demo-date"),
      agendaTitle: document.getElementById("agenda-title"),
      agendaSummary: document.getElementById("agenda-summary"),
      list: document.getElementById("event-list"),
      empty: document.getElementById("event-empty"),
      upNext: document.getElementById("up-next"),
      upNextTime: document.getElementById("up-next-time"),
      upNextTitle: document.getElementById("up-next-title"),
      status: document.getElementById("demo-status")
    };

    if (!dom.grid || !dom.list) return;

    dom.themeRow.addEventListener("click", function (event) {
      var pill = event.target.closest(".theme-pill");
      if (!pill) return;
      selectTheme(pill.getAttribute("data-theme-id"));
    });

    document.getElementById("new-joke").addEventListener("click", nextJoke);
    document.getElementById("reset-demo").addEventListener("click", resetDemo);
    document.getElementById("prev-day").addEventListener("click", function () {
      shiftDate(-1);
    });
    document.getElementById("next-day").addEventListener("click", function () {
      shiftDate(1);
    });
    document.getElementById("today-btn").addEventListener("click", function () {
      state.offset = 0;
      persist();
      renderAgenda();
      announce("Showing today.");
    });

    renderAll();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
