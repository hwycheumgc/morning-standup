/* Morning Standup static site — the home cover uses the app's real comic engine.
   The panels match the "The Three-Hour Stack Trace" strip from the bundled deck. */
(function () {
  "use strict";

  var engine = window.MorningStandupComic;
  var grid = document.querySelector(".cover-grid");
  if (!engine || !grid) return;

  var PANELS = [
    { scene: "terminal", bubble: "It works locally", tag: "STACK TRACE", sfx: "*SIGH*" },
    { scene: "stack", bubble: "Just one more tab", tag: "9 TABS", sfx: "*CLICK*" },
    { scene: "coding", bubble: "Why 400 files?", tag: "CONTEXT FULL", sfx: "*PASTE*" },
    { scene: "clock", bubble: "Try a console log", tag: "STATUS: FINE", sfx: "*TICK*" }
  ];

  Array.prototype.forEach.call(grid.querySelectorAll(".mini"), function (figure, index) {
    var panel = PANELS[index];
    var art = figure.querySelector(".mini-art");
    if (!panel || !art) return;

    art.classList.add("scene");
    art.innerHTML = engine.sceneSvg(panel.scene, index);

    var inserts = document.createElement("div");
    inserts.className = "panel-inserts";

    var bubble = document.createElement("p");
    bubble.className = "panel-bubble";
    bubble.textContent = panel.bubble;
    inserts.appendChild(bubble);

    var tag = document.createElement("p");
    tag.className = "panel-screentag";
    tag.textContent = panel.tag;
    inserts.appendChild(tag);

    var sfx = document.createElement("p");
    sfx.className = "panel-sfx";
    sfx.setAttribute("aria-hidden", "true");
    sfx.textContent = panel.sfx;
    inserts.appendChild(sfx);

    art.appendChild(inserts);
  });
})();
