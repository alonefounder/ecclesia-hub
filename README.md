# Ecclesia Hub

**Community communications with a real database, running entirely in your browser.**

For every small community (a parish, a village council, a residents' welfare body, a scout troop) the boring work is the same: keep a member registry, publish announcements, and answer questions like *"who are our elders?"* or *"how many youth members joined before June?"* — without a spreadsheet rotting in someone's downloads folder.

Ecclesia Hub does that in one page:

- **Announcements feed** — compose, pin, and delete broadcasts across channels (general, youth, prayer, service). Pinned posts sort first, everything else newest-first.
- **Member registry** — add, edit, search, sort, delete. Export as CSV for the treasurer.
- **Query console** — a tiny SQL layer over the live store: `SELECT`, `COUNT(*)`, `WHERE` (=, !=, comparisons, `CONTAINS`, `AND`), `ORDER BY`, `LIMIT`. Run a query and you see the database, not a claim about it.
- **Audit log** — every write is recorded, newest first. Nothing is edited silently.
- **Demo video** — https://vimeo.com/1258692095 (1:37 walkthrough: feed, publishing + pinning, member registry, live SQL console, audit log, self-checks, CSV export).
- **Data care** — the store is IndexedDB (localStorage fallback): local-first, no accounts, no servers, no API keys. Export/import the full snapshot as JSON; reset to the demo seed in one click.

## Why a database theme, literally

The brief reads **Communication + Databases**, so the communication layer and the database layer are both first-class: the feed is a table with a channel column, and the query console is a working parser (tokenizer → parser → evaluator) over that table — not a mock UI wired to `array.filter()` prettied up as "SQL". Twenty-six self-checks run on boot and show `26/26` in the header; the **Run self-check** button prints the full list with pass/fail.

## Run it

Open the live site and it works: seeded demo data loads on first visit.

```
Live app:  https://alonefounder.github.io/ecclesia-hub/
Repo:      https://github.com/alonefounder/ecclesia-hub
```

Or serve locally:

```
python3 -m http.server 8000   # then open http://localhost:8000
```

No build step, no dependencies, no keys. Three files: `index.html`, `styles.css`, `app.js` (~900 lines total).

## Self-check suite (26)

Structural (7): three tables present · registry seeded · roles validated against the allowed set · unique member ids · post channels valid · audit timestamps parse.

Query engine (13): `SELECT *` row parity · projection · `WHERE =` · `WHERE !=` complement · `AND` composition · `CONTAINS` · `ORDER BY DESC` monotonicity · `LIMIT` cap · `COUNT(*)` parity · empty-result path · unknown-table rejection · syntax-error rejection · numeric comparison path.

Application (6): pinned-first ordering · newest-first feed model · search subset property · append-only audit model · snapshot export shape · no-network structural check.

## Reproduce the checks

Open the live site, click **Run self-check** (top right). The alert lists all 26 checks; the console prints the same table.

## Stack

Vanilla HTML/CSS/JS. IndexedDB with a localStorage fallback. The query engine is ~120 lines: tokenizer, recursive-descent parser, evaluator over plain arrays — small enough to audit in one read.

## License

MIT.
