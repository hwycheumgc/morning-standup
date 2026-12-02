# Morning Standup

Morning Standup is a local-first work calendar and daily comic-strip PWA. It turns a day's agenda into a four-panel comic, pairs it with a practical day/week/month schedule, and keeps calendar feeds, events, comic data, and preferences on the machine running the server.

The project is designed as a small, self-hostable reference app: no accounts, no analytics, and no third-party calendar service required.

## Key features

- **Browser-first privacy** — calendar uploads are parsed in the browser, local preferences stay in `localStorage`, and server data is stored in a local SQLite database. There is no hosted account or tracking layer.
- **`.ics` feed support** — connect public or private HTTPS/WebCal feeds, import `.ics` files, create local events, and export event data. Feed fetching is server-side so browser CORS does not block calendar URLs.
- **Comic engine** — deterministic four-panel daily strips with multiple themes, colour-blocked backdrops, halftone textures, pencil-outlined characters, speech bubbles, monitor tags, and SFX overlays.
- **Accessibility** — designed against WCAG 2.2 AA expectations with keyboard-operable controls, visible focus, semantic dialogs, live status regions, reduced-motion support, and AA contrast for text and non-text controls.
- **Security hardening** — strict same-origin checks on mutating APIs, CSP and security headers, SSRF-aware feed fetching, input length limits, safe JSON parsing, and no committed credentials.
- **Installable PWA** — manifest and service worker provide an installable app shell, cached assets, and an offline fallback for the latest agenda and comic.

## Project layout

```text
.
├── server.js              Node HTTP server, API routes, SQLite access
├── lib/
│   ├── demo.js            Generic sample agenda events
│   ├── ics.js             Server-side iCalendar parsing/expansion
│   └── jokes.js           Comic sets, themes, and panel inserts
├── public/
│   ├── app.js             Agenda, calendar, settings, and comic UI
│   ├── comic-deck.js      Comic content and theme definitions
│   ├── comic-engine.js    SVG scene renderer and character art
│   ├── ics.js             Browser-side iCalendar import/export
│   ├── index.html         App shell and dialogs
│   ├── manifest.webmanifest
│   ├── styles.css
│   └── sw.js              Service worker
├── scripts/
│   └── make-icons.mjs     Dependency-free PNG icon generator
├── data/                  Local SQLite data (ignored by Git)
├── LICENSE
└── README.md
```

## Local setup

Requires Node.js 22.5 or newer for the built-in `node:sqlite` module.

```bash
npm install
node server.js
```

Open <http://localhost:3000>. Set `PORT` or `HOST` to change the listener. The server creates `data/humor-calendar.db` on first run.

The demo schedule is enabled by default. Add a real feed or turn the demo schedule off in the Calendars panel.

## Privacy and template notes

- `data/` is ignored by Git. The SQLite database, WAL/SHM sidecars, logs, `.env` files, `.ics` files, and screenshots or test artifacts are not part of the published source.
- Calendar feed URLs are stored in the local SQLite database and are never committed. Uploaded `.ics` files are parsed in the browser and stay on the device.
- The server fetches only HTTPS feed URLs, rejects private/local network targets, caps response size and redirects, and does not expose feed URLs through public source or logs.
- The optional AI comic generator uses a user-supplied key stored on the device; no key or token is committed to this repository.
- When using this repository as a starter, start from a clean checkout with no `data/` directory. Never commit a populated database or a personal calendar export.
- Before publishing a template copy, remove any real feed, event, custom label, or generated local data and confirm the database is empty.

## Release history

| Version | Summary |
| --- | --- |
| `v1.0.0` | Initial Morning Standup PWA release: comic strip, agenda, feeds, local storage, and demo schedule. |
| `v1.0.1` | Security and accessibility hardening, polished comic characters, proxy-aware feed-origin fix, and template cleanup. |
| `v1.0.2` | Public-release documentation, clean template-ready database state, and `README`/license review. |

## License

MIT License. See [LICENSE](LICENSE).
