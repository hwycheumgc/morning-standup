/* Morning Standup static site — shared behaviour. No dependencies, no network. */
(function () {
  "use strict";

  var THEME_KEY = "morning-standup-site-theme";
  var root = document.documentElement;

  function readTheme() {
    try {
      return localStorage.getItem(THEME_KEY);
    } catch (error) {
      return null;
    }
  }

  function writeTheme(theme) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (error) {
      /* Storage can be unavailable; the current page still works. */
    }
  }

  function systemTheme() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  function storedTheme() {
    var value = readTheme();
    return value === "dark" || value === "light" ? value : null;
  }

  function paint(theme) {
    root.setAttribute("data-theme", theme);
    var toggle = document.querySelector("[data-theme-toggle]");
    if (!toggle) return;
    var dark = theme === "dark";
    toggle.setAttribute("aria-pressed", String(dark));
    toggle.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    var label = toggle.querySelector("[data-theme-label]");
    if (label) label.textContent = dark ? "Light" : "Dark";
  }

  // Paint before first render so the page never flashes the wrong theme.
  paint(storedTheme() || systemTheme());

  function setupThemeToggle() {
    var toggle = document.querySelector("[data-theme-toggle]");
    if (toggle) {
      toggle.addEventListener("click", function () {
        var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
        paint(next);
        writeTheme(next);
      });
    }

    if (window.matchMedia) {
      var query = window.matchMedia("(prefers-color-scheme: dark)");
      var onChange = function (event) {
        if (!storedTheme()) paint(event.matches ? "dark" : "light");
      };
      if (query.addEventListener) query.addEventListener("change", onChange);
      else if (query.addListener) query.addListener(onChange);
    }
  }

  function setupTabs() {
    var groups = document.querySelectorAll("[data-tabs]");
    Array.prototype.forEach.call(groups, function (group) {
      var tabs = Array.prototype.slice.call(group.querySelectorAll('[role="tab"]'));
      if (!tabs.length) return;

      var panels = tabs.map(function (tab) {
        return document.getElementById(tab.getAttribute("aria-controls"));
      });

      function select(index, moveFocus) {
        tabs.forEach(function (tab, position) {
          var active = position === index;
          tab.setAttribute("aria-selected", String(active));
          tab.tabIndex = active ? 0 : -1;
          if (panels[position]) panels[position].hidden = !active;
        });
        if (moveFocus) tabs[index].focus();
      }

      tabs.forEach(function (tab, index) {
        tab.addEventListener("click", function () {
          select(index, false);
        });
        tab.addEventListener("keydown", function (event) {
          var next = null;
          if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % tabs.length;
          else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + tabs.length) % tabs.length;
          else if (event.key === "Home") next = 0;
          else if (event.key === "End") next = tabs.length - 1;
          if (next === null) return;
          event.preventDefault();
          select(next, true);
        });
      });

      var initial = tabs.findIndex(function (tab) {
        return tab.getAttribute("aria-selected") === "true";
      });
      select(initial === -1 ? 0 : initial, false);
    });
  }

  function announce(message) {
    var region = document.querySelector("[data-copy-status]");
    if (region) region.textContent = message;
  }

  function legacyCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.setAttribute("aria-hidden", "true");
    area.setAttribute("tabindex", "-1");
    area.className = "clipboard-helper";
    document.body.appendChild(area);
    area.select();
    var copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    }
    document.body.removeChild(area);
    return copied;
  }

  function setupCopyButtons() {
    var buttons = document.querySelectorAll("[data-copy]");
    Array.prototype.forEach.call(buttons, function (button) {
      button.addEventListener("click", function () {
        var target = document.getElementById(button.getAttribute("data-copy"));
        if (!target) return;
        var text = target.textContent.replace(/\s+$/, "");
        var original = button.textContent;

        function done(ok) {
          button.textContent = ok ? "Copied" : "Press Ctrl+C";
          announce(
            ok
              ? "Commands copied. Paste them into your terminal."
              : "Copy failed. Select the commands and copy them manually."
          );
          window.setTimeout(function () {
            button.textContent = original;
          }, 2200);
        }

        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(
            function () {
              done(true);
            },
            function () {
              done(legacyCopy(text));
            }
          );
        } else {
          done(legacyCopy(text));
        }
      });
    });
  }

  function init() {
    paint(root.getAttribute("data-theme") || storedTheme() || systemTheme());
    setupThemeToggle();
    setupTabs();
    setupCopyButtons();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
