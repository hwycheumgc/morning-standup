# Morning Standup

Morning Standup is a local-first daily comic strip and work agenda PWA. It turns the day's calendar into a four-panel comic, with a morning and afternoon strip, and keeps the agenda, comic, feeds, and settings on the machine running the server.

## Run locally

Requires Node.js 22.5 or newer for the built-in `node:sqlite` module.

```bash
npm start
```

Open `http://localhost:3000`. Set `PORT` or `HOST` to change the listener.

## Features

- Four-panel daily comic with multiple themes and SVG characters
- Agenda view with demo events or iCalendar feeds
- Local event creation and `.ics` import/export
- Installable PWA with offline shell support
- Local SQLite storage and no external runtime dependencies

## Privacy

The SQLite database and all calendar data live under `data/`, which is ignored by Git. Calendar feeds, event records, environment files, and local logs are never part of the repository.

## License

MIT License. See [LICENSE](LICENSE).
