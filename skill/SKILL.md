---
name: inventory
description: Check the user's home maker inventory (filament by material/color/grams, Arduino and electronics parts, screws/magnets/springs, consumables, tools) against what a project or idea needs, and update it when they buy or use things. Use when they ask "do I have everything for this?", "what do I need to buy?", "do I have X at home?", "can I build this with what I have?", say they bought / used up / broke something, or when a bill of materials is finished and should be checked against stock.
---

# Inventory: do I have it, or do I need to buy it?

Tool: `{{TOOL_DIR}}/inv.mjs` (run with `node`). Data: `{{DATA_DIR}}/inventory/*.yaml`,
projects in `{{DATA_DIR}}/projects/`. Read `{{TOOL_DIR}}/README.md` for the schema.
Answer in the user's language.

## "Do I have everything for this idea?"

1. Turn the idea into **needs**: functions first (what must sense, move, power, hold), then the
   concrete part per function, quantities, voltages, filament material + color + grams (from the
   slicer or a rough volume estimate, +10 %). If a bill of materials exists, use its rows.
2. Write them to `{{DATA_DIR}}/projects/<kebab-name>.yaml`
   (format: `{{TOOL_DIR}}/examples/projects/plant-watering.yaml`).
   Prefer `match:` on category/tags/specs over exact `id:` so substitutes are found.
   Give every need a `purpose`: one or two sentences on exactly what the part does in this build
   (which function, where it sits, why this variant). It shows when the user expands the row.
   Give it `sources` for what you looked up: product page, datasheet, where dimensions come from and
   any 3D model (`{ kind: product|datasheet|dims|cad|other, title, url, file, note, read }`). Only
   links you opened or saw; say in `note` when a value is estimated or measured by the user.
3. Run `node {{TOOL_DIR}}/inv.mjs check <kebab-name>`, then `node {{TOOL_DIR}}/inv.mjs html`.
4. Answer briefly:
   - what they already have (and which rows rest on `verified: false` or `in_use` items),
   - what is short or missing, as a checkbox shopping list with quantities,
   - **substitutes they already own** (the script lists near matches; also think functionally:
     an L298N instead of a relay for a pump, a TT motor instead of an N20),
   - anything that is a design question rather than a purchase.

## Updating stock

Only when the user says something was bought, used, broken, moved or counted. Edit the YAML
(new item: specific variant, tags, specs; filament: grams, one row per material + color + finish + brand),
set `verified: true` on items they confirm, then run `node {{TOOL_DIR}}/inv.mjs validate`
(it also rebuilds `overview.html`). After a print or build, subtract the filament grams and parts
used, or set `in_use: <project>`.

Projects you write show up in the app's Projects page, where the user can also create and edit
them, add bought parts to stock and mark a project as built.

A project file can also hold planning: `status` (idea | planning | building | done | paused),
`todos` (`{ text, group, done }`, group = optional heading) and `images` (added in the app). Links go with the thing they are about:
a shop link in the need's `buy.note`, and where a part came from in the item's `source`, not in the project. The exception is claude.ai artifacts: whenever you publish one, link it at once from every project it is about with `project-update <project>` and `{"artifacts": {"add": [{"title": "...", "url": "https://claude.ai/artifact/..."}]}}`. When the user asks to plan a project, write the to-dos there, and tick them off when they
say a step is done. Keep the existing entries when you edit a project file.

Loose ideas that are not projects yet are on the app's Ideas page (`{{DATA_DIR}}/projects/ideas/ideas.yaml`).
When the user wants to save an idea for later, run `node {{TOOL_DIR}}/inv.mjs idea-add "<title>" "<description>" --tags a,b --hours n --print-hours n`;
`ideas` lists them with their tags, so reuse those. `hours` is your rough guess of the hands-on time, and `print-hours`
the 3D print time in the worst case (redone prints included, 0 = nothing to print). Mark a favorite (`--favorite`) only when the user says so. When they want to start on an idea, run
`idea-to-project <id>`: it creates the project and takes the idea off the list. Don't create a project file until they want to start on it.

The user can also edit stock in the web app (`node {{TOOL_DIR}}/inv.mjs app`, http://localhost:4310),
so re-read a YAML file right before you edit it. If they want to look at or edit the inventory
themselves, point them to the app.

## CAD dimensions

Items can link to a CAD dimension file with `cad_component: <id>` (`node {{TOOL_DIR}}/inv.mjs cad`
prints the library folder and what is linked). Never copy dimensions into the inventory YAML:
read them from the library file, which records each value's source and uncertainty. When a
library file lists an item in `inventory_ids`, set that item's `cad_component` to match.

## Never

- Claim they own something that is not in the files.
- Change stock because a shopping list was written.
- Merge variants into one row (dual-shaft vs single-shaft motor, PLA basic vs matte).
