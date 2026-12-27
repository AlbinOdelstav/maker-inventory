# maker-inventory

A plain-text inventory for makers: filament, Arduino/electronics parts, screws and magnets,
consumables and tools. You keep it in YAML files. AI agents such as Claude Code read and update
those files, and answer **"do I have everything for this idea, and what do I need to buy?"**

- **YAML files you (or an agent) edit.** Easy to diff, work offline, no database.
- **`check`** compares a project's needs with your stock. It shows what you have, what is short
  and what is missing, writes a shopping list, and suggests substitutes you already own.
- **A web app** (`node inv.mjs app`) where you can do everything yourself. Asking an agent is
  only a shortcut.
  - **Items:** a dashboard, sortable tables per section and filament color swatches. Add, edit
    and delete items in a side panel, and use +/- buttons for quick stock changes.
  - **Projects:** create and edit projects and list what each one needs. The app shows what you
    have and what to buy, and **mark a project as built**, which either subtracts the parts or marks
    them as in use. Each project opens on an **overview** (parts at home and on the way, purchases,
    prints, next to-dos, latest picture); the tabs Needs, Purchases, Prints, Drawings, Guides and
    Planning each have the full view. The address names the tab (`#/projects/<file>/buy/ordered`).
  - **Purchases:** what is left to buy goes through three stages, each with its own list and total:
    **Shopping list** (still to look into) → ✓ **Planned** (found, not ordered, can still change)
    → **Ordered** (dated; mark one row, a selection or all planned rows at once). Bought it in a
    shop? Press **Bought** on the planned row (or for a selection or all, click twice): it goes
    straight to stock, just like Received, without passing Ordered. Press **Received**
    on an ordered row when it arrives: it is added to stock (the shopping note, with its shop and
    links, goes into the item's **source**) and shows as at home under Needs. **Received all**
    (click twice) adds every ordered row that already points at a stock item, then opens the
    prefilled new-item form for each of the others in turn (close a form to stop). Ordered
    rows show as "on the way" in Needs, in the progress bars and on the dashboard. Give rows a
    **group** (e.g. "Batch 1": what you buy in one order) and each list is split by group, with a
    count and sum per group; rows without one come last.
  - **Planning:** each project has a status (idea, planning, building, done, paused), a to-do
    list and pictures. Links live with the thing they are about: a shop link in a need's shopping
    note, and where a part came from in the item's **source** (shop, product link, kit), so you can
    check it or buy more from the same place. Add pictures with a button, by dropping
    them on the page or by pasting with Ctrl+V.
  - **Ideas:** a simple list of things you might build but that are not projects yet. Click a title
    to read its description; add, edit and delete them on the page. Star the ones you like best (they
    come first), give them **tags** and a rough time (hands-on hours plus worst-case **print time**), and narrow
    the list by tag, total time or search. Tags add up: `dog` + `wtf` shows ideas with both.
    Drag the handle to put them in your own order (numbered, favorites separately), or sort by total, build or
    print time, or name; **Keep this order** makes a sorted view your own order.
    **Make it a project** turns an idea into a project with the same title and description.
  - **Settings:** language (English/Swedish), theme, a data check, a snapshot rebuild and
    installation of the agent skill.
- **A desktop window** (`node inv.mjs desktop`): the same app in a window of its own, started
  from the Start menu like any program. No new dependencies, because it uses Edge (or Chrome) in app mode.
- **`overview.html`**, a read-only snapshot of the same app that you can open without a server.
- **A Claude Code skill**, so agents in *any* project folder can check your stock.

## The app

```sh
node inv.mjs app              # opens http://localhost:4310
node inv.mjs app --port 5000 --no-open
```

The app writes straight to the YAML files, so you and your agents share one source of truth.
- **When an agent changes a file while the app is open**, the app reloads by itself.
- **When you save over a file that changed since you loaded it**, the app refuses and asks you to
  check and save again.
- **What you delete in the app can be undone.** Items, projects, ideas, needs and pictures go to
  `trash/` (git-ignored) for 30 days: click Undo on the notice, press `Ctrl+Z`, or restore them
  from the Deleted page. Agents that edit the YAML directly bypass the trash.
- **The server listens on `127.0.0.1` only.** It accepts JSON writes from its own page and
  nothing else.

Shortcuts: `/` search, `N` new item, `Ctrl+Enter` save, `Esc` close, `Ctrl+Z` undo the last delete.

### As a desktop app (Windows)

```sh
node inv.mjs install-desktop          # adds "Maker Inventory" to the Start menu
node inv.mjs install-desktop --remove
node inv.mjs desktop                  # opens the window directly
```

The shortcut starts the server without a console window and opens the app in Edge's app mode,
with its own window and taskbar icon and no tabs or address bar. Pin it from the Start menu
(right-click → Pin to taskbar) or right-click the open window in the taskbar. Both pin Maker Inventory,
not Edge: the shortcut and the window share the app's own taskbar identity (AppUserModelID
`MakerInventory.Desktop`), and the window carries the command, name and icon to use when pinned.
If an older pin opens plain Edge or shows a blank icon, unpin it, run `node inv.mjs install-desktop`
again, start Maker Inventory from the Start menu and pin it again. When you close the window, the
server stops too. If `node inv.mjs app` is already
running, the window uses that server and leaves it running. The window has its own browser profile, so it
remembers its size and position, in `%LOCALAPPDATA%maker-inventory` (with the icon and a
`desktop.log` for errors). You can also install it from **Settings → Desktop app**.

When the app saves, it rewrites the YAML file in a consistent layout. The comment block at the
top of each file is kept. Comments between items are not.

## Setup

Requires Node.js 18+.

```sh
git clone https://github.com/AlbinOdelstav/maker-inventory.git
cd maker-inventory
npm install
node inv.mjs init            # creates inventory/ and projects/ (git-ignored, your data)
node inv.mjs install-skill   # optional: Claude Code skills "inventory" and "sync-project"
node inv.mjs install-hook    # optional: reminder to sync a project after a work session
```

Your data stays out of git: `inventory/`, `projects/`, `overview.html` and `CLAUDE.local.md`
are in `.gitignore`. To keep your data somewhere else (a private repo or a synced folder), set
`MAKER_INVENTORY_DIR` to that folder before running `init` and `install-skill`.

## Commands

```sh
node inv.mjs app                  # web app: browse, add, edit, delete
node inv.mjs desktop              # the app in its own window (server stops when it closes)
node inv.mjs install-desktop      # Start menu shortcut for that window (Windows; --remove to undo)
node inv.mjs check <project>      # have / short / missing + shopping list (markdown)
node inv.mjs check <project> --json
node inv.mjs find petg red        # search; all words must match
node inv.mjs list filament        # by file or category
node inv.mjs low                  # below min_qty + unverified items
node inv.mjs adjust uno +2         # stock change: bought +n, used up -n (same safe write as the app)
node inv.mjs validate             # after every change (also rebuilds overview.html)
node inv.mjs html                 # rebuild overview.html only
node inv.mjs cad                  # CAD dimension links: linked, broken, missing
node inv.mjs project [<project>]  # list projects, or one project's status, numbered to-dos, needs
node inv.mjs project-update <project> '<json>' [--dry-run]   # tick/add/edit to-dos, status, needs
node inv.mjs ideas [--json]       # ideas that are not projects yet
node inv.mjs idea-add "<title>" ["<description>"] [--tags a,b] [--hours n] [--print-hours n] [--favorite]   # add one (change or delete it in the app)
node inv.mjs idea-to-project <idea>   # turn an idea (id or exact title) into a project
node inv.mjs install-hook [--remove]   # Claude Code sync reminder (see "Workflow with an agent")
node inv.mjs prints-import <project> [<build_report.txt>]   # print list from a CAD build report
```

`project-update` takes a small change list; to-dos are referred to by number (from
`project`), exact text, or a part of the text that matches only one:

```json
{ "todos": { "done": [3, "print the base"], "undo": [], "add": ["Order springs"], "remove": [],
             "edit": [{ "ref": 4, "text": "Solder the LEDs" }] },
  "needs": { "purpose": [{ "ref": 2, "text": "Lights the shade; 12 V strip, cut to 30 cm" }],
             "buy": [{ "ref": 2, "note": "Local shop\nhttps://…\ncheaper as a 10-pack", "group": "Batch 1", "price": 8, "stage": "planned" }],
             "note": [{ "ref": 3, "text": "Reuse the screws from v1" }],
             "needed": [{ "ref": 4, "value": "unsure" }] },
  "status": "building", "notes_append": "2026-11-27: chose white LEDs" }
```

Needs are referred to by their number in `project`'s Needs list, or a unique part of the name.
`buy` replaces the need's shopping note ("" clears it) and sets `price`, what buying the row costs
(a number, "" clears it; left out, it is kept). `group` is the label the purchases list groups the row under ("" clears it). `qty` is how many are bought when that is not just
what is missing (a 2-pack, a spare); Received adds that many ("" clears it). `stage` moves the row: `explore` (shopping list),
`planned` or `ordered` (dated today, or give `ordered: "YYYY-MM-DD"`); left out, it is kept. The
older `ready: true` / `false` still means planned / explore. `note` replaces the need's own note. `needed`
says whether the part is needed: `yes`, `unsure` (not decided yet, check before buying) or `optional`.

`<project>` is a file in `projects/` (with or without `.yaml`), an example name such as
`plant-watering`, or a path.

## Layout

```
inventory/           your stock, one file per kind (created by init, git-ignored)
  filament.yaml      one row per material + color + finish + brand, qty in grams
  electronics.yaml   mcu, drivers, motors, servos, sensors, modules, power
  hardware.yaml      screws, nuts, inserts, magnets, springs, bearings
  consumables.yaml   wire, dupont, heat-shrink, glue, solder ...
  tools.yaml         printer, soldering iron, multimeter ...
projects/            what each project needs (git-ignored)
  ideas/ideas.yaml   ideas that are not projects yet: list of { id, title, favorite, hours, print_hours, tags, description }
trash/               what the app deleted, kept 30 days for undo (git-ignored)
templates/inventory/ empty files with schema comments (copied by init)
examples/projects/   example project file
skill/               Claude Code skill templates: inventory, sync-project (installed by install-skill)
hooks/               sync-reminder.mjs, the Claude Code Stop hook (installed by install-hook)
inv.mjs              the CLI
lib.mjs              shared logic: loading, matching, checks, validation, safe writes
server.mjs           the local web app server (JSON API on 127.0.0.1)
claude.mjs           Claude desktop sessions per project and the links that open them
desktop.mjs          desktop window launcher and Start menu shortcut
html.mjs, web/       the app page (vanilla JS/CSS, no build step), live or as a snapshot
test/smoke.mjs       npm test
```

## Item schema

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | kebab-case, unique, never changes (projects refer to it) |
| `name` | yes | as specific as possible; the variant matters |
| `qty` | yes | count, or grams for filament |
| `unit` | – | `pcs` (default), `g` (default for filament), `m`, `ml`, `pack` |
| `category` | recommended | see the comment at the top of each template |
| `material`, `color`, `finish`, `brand` | filament | color as a name or `#hex` |
| `tags` | recommended | keywords: voltage, protocol, form factor (`5v`, `i2c`, `micro-servo`) |
| `specs` | – | free key/value, e.g. `{ thread: M3, length: 12 }` |
| `cad_component` | – | id of a file in the CAD component library (see below), e.g. `arduino-uno-r3` |
| `min_qty` | – | warning threshold for `low` and the overview |
| `location` | – | where it is |
| `in_use` | – | built into a project (counts as owned, but flagged) |
| `verified` | – | `false` = not checked in the drawer yet |
| `source`, `notes` | – | free text; `source` is where it came from (shop, product link, kit) |

## CAD dimensions

If you design enclosures around bought parts, you can keep a library of their dimensions: one YAML
file per part type, where every dimension has a value, a source and an uncertainty. The inventory
does not copy those numbers. An item only links to its file with `cad_component: <id>`, and the
app shows the dimensions read-only on the item.

- The library folder is looked up in this order:
  1. the `MAKER_CAD_LIBRARY` environment variable,
  2. a `cad_library: <path>` line in `~/.cadkit/config.yaml`,
  3. the newest installed cadkit plugin,
     `~/.claude/plugins/cache/cadkit/cadkit/<version>/skills/cad-validation/cadkit/library/components/`,
  4. the old pre-plugin location `~/.claude/skills/cad-validation/cadkit/library/components/`.
- A file is `<id>.yaml`:

  ```yaml
  name: Arduino Uno R3
  inventory_ids: [arduino-uno]       # items that should link here
  frame: "Origin = board corner by the USB jack, X along the long edge"   # what x/y/z mean
  unit: mm                           # default
  sources:
    eagle: { title: "Official board file", url: "https://example.com/board.brd", read: 2026-11-23 }
  groups: { pcb: { en: Circuit board, sv: Kretskort } }
  dims:
    pcb_l: { v: 68.58, src: DRAWING, unc: 0.2, ref: eagle, note: "board outline",
             label: { en: Length, sv: Längd }, group: pcb }
    usb_h: { v: 11.0, src: COMMUNITY, unc: 0.6, url: "https://example.com/forum-post" }
  confirm: ["hole spacing"]          # what to measure on your own part if a check asks
  ```

  `src` is one of MEASURED, DRAWING, DATASHEET, STEP, DISTRIBUTOR, COMMUNITY, SCALED or ASSUMED.
  It says what kind of source a value has; `ref` (a key in `sources`) or `url` says which one.
  The app links to it, and marks values that are not MEASURED and have no source to check.
  A source can also be a plain string; a link inside it is found. Only http(s) links are shown.
  `label` and `group` (a string, or `{ en, sv }`) are what the app shows. Without them it reads
  script-style names itself: `pcb_l` is "Circuit board → Length", `h1_x` is "Hole 1 → X position",
  `usb_x0` is "USB jack → Starts at X". Other keys in the file are kept for CAD tools and ignored.
- `node inv.mjs cad` lists linked items, broken links, and electronics/hardware items with no
  CAD dimensions yet. `validate` warns about broken links and about library files that list an
  item which doesn't link back. In the app, see **Settings → CAD library** and the
  **No CAD dimensions** tab under Needs attention.

## Project file

```yaml
name: Automatic plant watering
needs:
  - name: Microcontroller
    purpose: Reads the soil sensor and switches the pump relay   # shown when the row is expanded
    match: { category: mcu, tags: [5v] }   # any matching item
    qty: 1
    sources:                               # where the facts come from
      - { kind: datasheet, title: Board datasheet, url: "https://example.com/board.pdf", read: 2026-12-23 }
  - id: sg90-servo                          # exactly this item
    qty: 2
    optional: true                          # nice to have; or unsure: true = not decided if it is needed
  - name: Enclosure
    match: { material: PETG, color: green }
    qty: 180
    unit: g
    buy: { note: "Local shop, https://example.com/petg", group: Batch 1, qty: 2, price: 20, stage: ordered, ordered: 2026-12-04 }   # shopping note (shop, links, anything), a group the purchases list groups rows by, how many are bought if not just what is missing, what it costs, stage: planned | ordered (+ the day ordered); no stage = still on the shopping list
```

Planning fields are optional:

```yaml
status: building          # idea | planning | building | done | paused
folder: C:/Users/you/Cad/plant-watering   # the project's own files (CAD, BOM, log)
todos:
  - { text: Print the enclosure, done: true }
  - { text: Solder the pump driver, group: Electronics }   # group (optional): shown under that heading, done tasks stay in place
artifacts:                # claude.ai artifacts about the project, shown at the top of its page
  - { title: 3D model, url: "https://claude.ai/artifact/abc123" }
images:
  - { file: media/plant-watering/20261121193000.jpg, caption: First test fit }
drawings:                 # SVGs read from where they are, labels linked to needs
  - title: Schematic
    file: C:/Users/you/Cad/plant-watering/electronics/schema.svg
    parts:
      - { label: Arduino Nano, need: 1 }        # need number, or a unique part of its name
      - { label: IRLZ44N, need: pump driver }
guides:                   # HTML pages that explain the project, shown in the app's Guides tab
  - { title: How the circuit works, file: C:/Users/you/Cad/plant-watering/electronics/guide.html }
print_report: C:/Users/you/Cad/plant-watering/v3/build_report.txt
prints:                   # printed parts: how many are needed and printed
  - { part: Enclosure, qty: 1, done: 1, size: 120 x 80 x 40, g: 95 }
  - { part: Clip, qty: 4, done: 0, g: 3 }
```

Pictures are stored in `projects/media/<project>/` (git-ignored with the rest of `projects/`).
The app adds and removes them; deleting a project moves it and its pictures to the trash. Saving a project
without these fields keeps the ones already in the file.

**Drawings.** A schematic, a board layout or an assembly view, as an SVG file the project points
at; it is read from that file every time, so a redrawn drawing shows up as it is. Each linked
component gets a frame in the colour of its need (in stock, too few, to buy); hover for the
need and what it is for, click to jump to it. A need's row has "Show in drawing". **Link parts**
in the app makes every label clickable to link it, or a drawing generator can tag elements with
`data-part="<label>"`. The SVG is shown inline after removing scripts, event handlers and outside
links.

**Guides.** An HTML page that explains the project (how the circuit works, how to put it together),
often interactive, as a file the project points at. It is read from that file every time. The server
serves it with a `sandbox allow-scripts` content security policy: its own scripts and inline styles run,
but it gets an opaque origin, so it cannot read the app or call the API, and it cannot load anything
from the network. Keep a guide self-contained (inline CSS, JS and images as data: URLs). Add or remove
guides in the Guides tab, or with `project-update` (`{"guides": {"add": [{"title": "...", "file": "..."}], "remove": [1]}}`).

**Artifacts.** claude.ai pages about the project (a 3D Builds model, a guide, a tool), in a menu under the
project's name on every tab. One artifact can be in several projects. Add or remove them at the bottom
of the menu, or with `project-update` (`{"artifacts": {"add": [{"title": "...", "url": "..."}], "remove": [1]}}`).
The Claude Code hook (`install-hook`) asks the agent to link an artifact it published that no project lists.

**Claude sessions.** With the Claude desktop app installed, the menu **Claude** at the top of a project lists its Code sessions: the
ones started in the project's `folder` or below it, newest first (archived ones are left out). Click one to open
it. **New session** opens a new chat in that folder with the project's title, description and file filled in. A
project without sessions gets **Start building with Claude** instead, which also asks for a first 3D model (a
3D Builds artifact). Nothing is sent until you press Enter in Claude. A project without a folder gets to pick one
first; it is created and saved in the project. The app's files are only read; `MAKER_CLAUDE_DIR` points
elsewhere if they are not in the usual place.

**Log.** The project's logbook, the one the cadkit `/log` skill keeps in the project folder:
`<folder>/logbok/YYYY-MM.md`, one file per month, a `## YYYY-MM-DD weekday` heading per day and one
line per entry (`- HH:MM **decided** (v15) text *Varför:* … *I stället för:* …`). If the folder has no
`logbok/`, the nearest one above it is used (up to three levels, never above your home folder). The Log
tab shows it newest first, grouped by day, with a filter per kind (decided, measured, problem, fixed,
done, bought, printed, note), a search, and the problems no later "fixed" entry mentions. Add an entry
in the tab: it is written in the same format (an earlier day is sorted in and marked *(i efterhand)*),
so `/log` and the app share one logbook. Nothing of it is stored in `projects/`; the app reloads when
a month file changes.

**Printed parts.** `prints-import` (or the app's "Read print list") reads the `PRINT LIST` of a CAD
build report (`PART QTY SIZE EACH TOTAL` rows). Reading it again updates quantities and grams and
keeps the counts already printed. Count prints with + and − in the app, or with
`project-update` (`{"prints": {"printed": [{"ref": "Cell_A", "n": 2}]}}`).

`purpose` says what a part does in this build. In the app, click a need's row to see it together
with what counts as a match, the stock that covers it and where to buy it.

`sources` says where the facts about a part come from, so a dimension or a 3D shape can be traced
and checked: a list of `{ kind, title, url, file, note, read }`.

- `kind`: `product` (shop page), `datasheet`, `dims` (dimensions), `cad` (3D model) or `other`.
- `url` is a web page (http or https), `file` a file in the project folder. A 3D model usually has
  both: where it was downloaded and where the copy is.
- `note` says what was taken from it and how sure it is (measured, estimated, changed).
- `read` is the day it was read, `YYYY-MM-DD`.

They are listed when the need's row is opened, and edited under **Edit** or with `project-update`:
`{"needs": {"sources": [{"ref": 2, "add": [{"kind": "datasheet", "title": "IRLZ44N", "url": "https://…"}]}]}}`.
`add` replaces a source with the same kind and link, `remove` takes numbers or a part of the title
or link, and `set` replaces the whole list.

`match` keys: `category`, `material`, `color`, `finish`, `brand` and `file` must be equal.
With `tags`, the item must have all of them. `text` is a substring of the name or id. With
`specs`, each spec must be equal. `check` never counts the same item for two needs.

You rarely need to write this by hand. The app's project editor writes the same format, with
Swedish or English input stored as canonical values.

## Workflow with an agent

1. **New idea.** The agent writes `projects/<name>.yaml` from the design, BOM or slicer grams,
   runs `check`, and replies with what you have, what is missing, and a shopping list.
2. **Bought or got something.** Tell the agent ("bought 10× M3×12 and a spool of white PETG").
   It edits the YAML and runs `validate`.
3. **Finished a build or print.** Subtract what was used (filament grams, screws), or set `in_use`.
4. **Unverified items.** Check items with `verified: false` in the drawer, then set them to
   `true` or remove them.
5. **After a work session.** Run `/sync-project` in that session. The agent reads the session
   and proposes the changes to the project: to-dos done and new, parts bought or used, links,
   status, needs. Each change says what in the session it rests on. Nothing is written before you
   say yes.

**Sync reminder.** `node inv.mjs install-hook` (or Settings → AI agents → Sync reminder) adds a
Claude Code Stop hook to `~/.claude/settings.json`, next to your other hooks (a backup is kept
as `settings.json.bak-maker-inventory`). When a session in a project's folder makes progress
(you mention buying or finishing something, or files change), the agent offers to run
`/sync-project`. A folder belongs to a project when one of its folder names is the project's file
or name (`…/Cad/vending-machine/v15` → `vending-machine.yaml`), or the project's notes mention
it. It speaks at most every 30 minutes per session, not after a sync, and never in other folders.
`install-hook --remove` takes it out. If a setup script rewrites your `settings.json`, run
`install-hook` again.

## License

MIT
