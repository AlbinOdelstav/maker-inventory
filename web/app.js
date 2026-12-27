/* maker-inventory web app. Same code runs live (`node inv.mjs app`) and as a read-only snapshot (overview.html). */
(() => {
"use strict";

const BOOT = window.__BOOT__ || { mode: "snapshot", data: { items: [], projects: [] } };
const LIVE = BOOT.mode === "live";
// In the desktop window (Edge/Chrome in app mode, opened with ?desktop) a new tab would open in that
// browser, not the user's default one, so outside links are handed to the server to open.
const DESKTOP = LIVE && new URLSearchParams(location.search).has("desktop");
function openOutside(e) {
  const a = e.target.closest?.("a[href]");
  if (!DESKTOP || !a || (e.type === "auxclick" && e.button !== 1)) return;
  const href = new URL(a.getAttribute("href"), location.href);
  if (!/^https?:$/.test(href.protocol) || href.origin === location.origin) return;
  e.preventDefault(); e.stopPropagation();
  fetch("/api/open-url", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: href.href }) })
    .then((r) => { if (!r.ok) throw new Error(); }).catch(() => window.open(href.href, "_blank", "noopener"));
}
document.addEventListener("click", openOutside, true);
document.addEventListener("auxclick", openOutside, true);
const FILES = ["filament", "electronics", "hardware", "consumables", "tools"];

// ---------------------------------------------------------------- i18n
const I18N = {
  en: {
    "app.sub": "Parts, filament & projects", "nav.workspace": "Workspace", "nav.inventory": "Inventory",
    "nav.dashboard": "Overview", "nav.projects": "Projects", "nav.ideas": "Ideas",
    "id.new": "New idea", "id.title": "Title", "id.title.ph": "e.g. Puzzle toy for the dog", "id.desc": "Description", "id.desc.ph": "What it does and how it could work", "id.none": "No ideas yet. Write down things you might want to build; they don't need to be projects.", "id.noDesc": "No description yet.",
    "id.tags": "Tags", "id.tags.ph": "dog, fun", "id.tags.hint": "Separate with commas, or click one you already use.", "id.hours": "Build time (hours)", "id.hours.ph": "e.g. 8", "id.hours.hint": "Hands-on work.", "id.print": "Print time (hours)", "id.print.hint": "Worst case. 0 = nothing to print.", "id.tip": "Hands-on and print time together", "id.tBuild": "~{n} h of building", "id.tPrint": "up to {n} h of printing", "id.tNoPrint": "nothing to print", "id.tUnknown": "print time not estimated",
    "id.toProj": "Make it a project", "id.toProj.hint": "Creates a project with this title and description. The idea moves out of the list.", "id.projNote": "Estimated time: {n}", "id.fav": "Favorites", "id.fav.add": "Add to favorites", "id.fav.del": "Remove from favorites", "id.rest": "Other ideas", "id.search": "Search ideas", "id.noMatch": "No idea matches.", "id.clear": "Clear filters", "id.time": "Total time", "id.t.all": "Any size", "id.t.small": "Small (up to 10 h)", "id.t.medium": "Medium (10–50 h)", "id.t.large": "Large (over 50 h)", "id.sort": "Sort", "id.s.nr": "Number (my order)", "id.s.total": "Total time", "id.s.build": "Build time", "id.s.print": "Print time", "id.s.name": "Name", "id.asc": "Lowest first. Click to turn around.", "id.desc.dir": "Highest first. Click to turn around.", "tr.k.idea": "Idea",
    "file.filament": "Filament", "file.electronics": "Electronics", "file.hardware": "Hardware", "file.consumables": "Consumables", "file.tools": "Tools",
    "search": "Search everything…", "add": "Add item", "results": "Search results",
    "live": "Live · saves to YAML", "snapshot": "Read-only snapshot", "updated": "Updated {t}",
    "ro.banner": "This is a read-only snapshot. To add and edit items, run", "lang": "Language", "theme": "Theme",
    "theme.auto": "Auto", "theme.light": "Light", "theme.dark": "Dark",
    "kpi.items": "Items", "kpi.filament": "Filament on hand", "kpi.low": "Below minimum", "kpi.unverified": "Not verified", "kpi.tobuy": "To buy for projects",
    "attn.title": "Needs attention", "attn.none": "Nothing needs attention. 🎉", "attn.low": "below min {n}", "attn.unverified": "not verified", "attn.inuse": "in use: {p}",
    "fil.title": "Filament", "fil.none": "No filament yet.", "proj.title": "Projects", "proj.none": "No projects yet.",
    "proj.hint": "Projects are YAML files in {dir}. Ask an agent: “check if I have everything for …”, or copy {ex}.",
    "proj.ready": "{a}/{b} ready", "proj.short": "{n} short", "proj.missing": "{n} missing", "proj.example": "example",
    "proj.need": "Need", "proj.qty": "Qty", "proj.have": "Have", "proj.from": "From stock", "proj.notes": "Notes",
    "proj.needsTitle": "What it needs", "dr.title": "Drawings", "dr.none": "No drawings yet. Add an SVG (a schematic, a board layout, an assembly view) by its path; it is read from where it is, so a redrawn file shows up as it is.", "dr.title.ph": "Title (e.g. Schematic)", "dr.file.ph": "Path to an .svg file", "dr.add": "Add drawing", "dr.remove": "Remove", "dr.reload": "Reload the drawing", "dr.have": "in stock", "dr.short": "too few", "dr.missing": "to buy", "dr.zoomIn": "Zoom in", "dr.zoomOut": "Zoom out", "dr.map": "Link parts", "dr.map.done": "Done linking", "dr.map.hint": "Click labels in the drawing and choose which need they are", "dr.map.how": "Click a label in the drawing (dashed boxes) to link it to a need. Click a coloured frame to change or remove its link.", "dr.map.for": "\"{label}\" is", "dr.link": "Link", "dr.unmap": "Remove link", "dr.linked": "{n} of {m} links point at a need", "dr.loading": "Loading the drawing…", "dr.liveOnly": "Drawings are shown in the app (node inv.mjs app), not in the snapshot.", "dr.bad": "This file is not a valid SVG drawing.", "dr.tip.go": "Click to see this need", "dr.tip.unmap": "Click to change the link", "dr.tip.map": "Click to link it to a need", "dr.show": "Show in drawing", "pr.title": "Printed parts", "mv.col": "#", "mv.num": "Number: the row's place in the list. Drag the handle to change it.", "mv.hint": "Drag to move (or press ↑ / ↓)", "mv.handle": "Move row {n}", "mv.keep": "Keep this order", "mv.keep.hint": "Save the rows in the order they are sorted now", "mv.kept": "Order saved", "sh.name": "Name", "nl.col": "Needed?", "nl.colHint": "Is it needed? Yes, unsure (check before buying) or optional (nice to have)", "nl.yes": "Yes", "nl.unsure": "Unsure", "nl.optional": "Optional", "nl.click": "{v} · click to change (yes → unsure → optional)", "nl.yesLong": "Yes, it is needed", "nl.unsureLong": "Unsure: check before buying", "sh.total.sure": "Needed only (without unsure and optional)", "pe.needed": "Needed?", "sh.qty": "Qty", "sh.notecol": "Note", "sh.note.show": "Show the note", "sh.note.hide": "Hide the note", "pr.summary": "{a} of {b} printed · {g} g of {all} g left to print", "pr.part": "Part", "pr.size": "Size (mm)", "pr.each": "Each", "pr.printed": "Printed", "pr.left": "Left", "pr.f.left": "To print", "pr.f.done": "Printed", "pr.f.all": "All", "pr.none": "No print list yet. Read it from a CAD build report (its PRINT LIST), or add parts by hand.", "pr.allDone": "Everything is printed.", "pr.noneDone": "Nothing printed yet.", "pr.report.ph": "Path to a build report with a PRINT LIST", "pr.import": "Read print list", "pr.reimport": "Read again", "pr.imported": "Print list read: {n} parts", "pe.folder": "Project folder", "pe.folder.ph": "e.g. C:\\Users\\you\\Documents\\Cad\\lamp", "pe.folder.hint": "Where the project's own files are (CAD, BOM, notes). Agents read them when they sync the project, and the sync reminder knows sessions there belong to this project.", "proj.folder": "Folder", "nd.toggle": "Show details", "src.title": "Where the facts come from", "src.none": "No sources yet. Add product page, datasheet, dimensions or 3D file under Edit.", "src.product": "Product page", "src.datasheet": "Datasheet", "src.dims": "Dimensions", "src.cad": "3D model", "src.other": "Other", "src.read": "read {d}", "src.add": "Add source", "src.kind": "Kind", "src.name": "Title", "src.where": "Link or file", "src.where.ph": "https://… or a file in the project folder", "src.note": "What it gave / how sure", "src.date": "Read on", "src.remove": "Remove source", "src.count": "Sources: {n}", "nd.purpose": "What it is for", "nd.nopurpose": "Not described yet. Add it under Edit, or let an agent fill it in with /sync-project.", "nd.note": "Note", "nd.matches": "Counts as a match", "nd.item": "Specific item", "nd.from": "From stock", "nd.none": "Nothing in stock yet", "nd.expandAll": "Show all details", "nd.collapseAll": "Hide details", "pe.purpose": "What it is for", "pe.purpose.ph": "e.g. drives one coil motor per cell, switched by the Mega", "ps.label": "Status", "ps.none": "No status", "ps.idea": "Idea", "ps.planning": "Planning", "ps.building": "Building", "ps.done": "Done", "ps.paused": "Paused", "pl.todo": "To do", "pl.todo.ph": "Add a task and press Enter", "pl.todo.none": "No tasks yet.", "pl.showDone": "Show done ({n})", "pl.hideDone": "Hide done", "pl.group": "Heading (optional)", "pl.noGroup": "Other", "pl.add": "Add", "pl.remove": "Remove", "pl.images": "Pictures", "pl.images.add": "Add pictures", "pl.images.none": "Drop pictures here, paste one with Ctrl+V or click Add pictures. PNG, JPG, WebP or GIF up to 8 MB.", "pl.images.empty": "No pictures.", "pl.images.big": "{n} is larger than 8 MB", "pl.images.type": "{n} is not a PNG, JPG, WebP or GIF", "pl.images.added": "Pictures added: {n}", "pl.caption": "Caption", "pl.caption.ph": "Add a caption", "pl.delete": "Delete picture", "pl.confirm": "Click again to delete", "pl.prev": "Previous", "pl.next": "Next",
    "f.cad": "CAD component", "f.cad.hint": "Id of a file in the CAD library. The dimensions below are read from it.", "cad.title": "CAD dimensions", "cad.none": "No CAD dimensions yet.", "cad.nofile": "There is no {id}.yaml in {dir}.", "cad.suggest": "{id}.yaml lists this item.", "cad.use": "Link it", "cad.dim": "Dimension", "cad.value": "Value", "cad.src": "Source", "cad.ref": "Ref", "cad.confirm": "Measure on your own part if a check asks:", "cad.count": "{n} dimensions · {file}", "cad.readonly": "Read-only here. Edit the library file to change them.", "cad.error": "Could not read {file}: {e}", "cad.missing": "No CAD dimensions", "cad.sources": "Sources", "cad.nolink": "No link given in the library file", "cad.nosources": "The library file names no sources.", "cad.nosrc": "No source given", "cad.unknownRef": "Source \"{ref}\" is not listed", "cad.link": "Source", "cad.missingCount": "{n} values have no source you can check.", "cad.legend": "What the labels mean", "cad.read": "read {d}", "cad.frame": "Coordinate system", "cad.about": "About these values", "cad.other": "Other", "src.MEASURED": "Measured on the real part", "src.DRAWING": "Read off the maker's dimensioned drawing or CAD/board file", "src.DATASHEET": "From the maker's datasheet, or a standard value (e.g. 1.6 mm boards)", "src.STEP": "From a manufacturer 3D model", "src.DISTRIBUTOR": "From a shop or distributor page", "src.COMMUNITY": "Typical value from forums, other people's models or measurements; not checked for this part", "src.SCALED": "Measured off a picture", "src.ASSUMED": "Guess", "st.cad": "CAD library", "st.cad.hint": "Dimension files for bought parts, linked from items with cad_component. Set MAKER_CAD_LIBRARY to use another folder.", "st.cad.count": "{n} component files · {l} linked items", "st.cad.warn": "{n} warnings", "st.cad.nodir": "Folder not found", "st.cad.show": "Items without CAD dimensions",
    "cl.title": "Claude", "cl.start": "Start building with Claude", "cl.start.hint": "Opens a new chat in the Claude app with the project's title and description filled in. Claude starts with a 3D model.", "cl.new": "New session", "cl.new.hint": "Opens a new chat in the Claude app about this project", "cl.open": "Open the session in the Claude app · last active {d}", "cl.untitled": "Untitled session", "cl.folder": "Folder for the project (it is created if it doesn't exist)", "cl.create": "Create the folder and start", "cl.cancel": "Cancel", "cl.opened": "Opening Claude… Read the message there and press Enter to start.",
    "art.title": "Artifacts", "art.title.ph": "Title (e.g. 3D model)", "art.url.ph": "https://claude.ai/artifact/…", "art.add": "Add artifact", "art.edit": "Edit artifacts", "art.done": "Close", "art.remove": "Remove {t}", "art.bad": "The link must start with https://claude.ai/",
    "proj.shop": "Shopping list", "proj.pick": "Project", "pc.all": "All projects", "pc.active": "Active", "pc.resting": "Paused, done and examples", "pc.last": "Last opened", "pc.toBuy": "{n} to buy", "pc.prints": "{a}/{b} printed", "pc.todos": "{n} to do", "pc.search": "Find a project", "pc.noMatch": "No project matches.", "proj.notes.more": "Click to show all", "proj.notes.less": "Click to show less", "pt.label": "Project pages", "pt.overview": "Overview", "pt.needs": "Needs", "pt.buy": "Purchases", "pt.prints": "Prints", "pt.drawings": "Drawings", "pt.guides": "Guides", "pt.log": "Log", "lg.title": "Logbook", "lg.none": "No logbook yet. The cadkit /log skill keeps one in the project folder (logbok/), or add the first entry here.", "lg.noFolder": "Set the project folder under Edit to read its logbook (the logbok/ folder in it).", "lg.all": "All", "lg.search": "Search the log", "lg.newest": "Newest first", "lg.oldest": "Oldest first", "lg.why": "Why", "lg.instead": "Instead of", "lg.after": "written afterwards", "lg.open": "Open problems ({n})", "lg.openHint": "Problems with no later Fixed entry that mentions them", "lg.empty": "No entries match.", "lg.count": "{a} of {b} entries", "lg.add": "Log it", "lg.text.ph": "What happened, was decided or measured", "lg.why.ph": "Why (for a decision)", "lg.instead.ph": "Instead of (what was rejected)", "lg.more": "Why, instead of, another day", "lg.day": "Day", "lg.day.hint": "Leave as today to log it now. An earlier day is sorted in and marked written afterwards.", "lg.time": "Time", "lg.added": "Logged in {f}", "lg.kind": "Kind", "lg.k.decided": "Decided", "lg.k.measured": "Measured", "lg.k.problem": "Problem", "lg.k.fixed": "Fixed", "lg.k.done": "Done", "lg.k.bought": "Bought", "lg.k.printed": "Printed", "lg.k.note": "Note", "ov.log": "Latest in the log", "ov.logOpen": "{n} open problems", "gd.title": "Guides", "gd.none": "No guides yet. Add an HTML page that explains the project (how the circuit works, how to put it together) by its path; it is read from where it is.", "gd.title.ph": "Title (e.g. How the circuit works)", "gd.file.ph": "Path to an .html file", "gd.add": "Add guide", "gd.remove": "Remove", "gd.reload": "Reload the guide", "gd.newTab": "Open in its own tab", "gd.liveOnly": "Guides are shown in the app (node inv.mjs app), not in the snapshot.", "pt.plan": "Planning", "ov.open": "Open", "ov.home": "{n} at home", "ov.coming": "{n} on the way", "ov.comingOne": "Ordered, on its way", "ov.short": "{n} too few", "ov.missing": "{n} missing", "ov.atHome": "parts at home", "ov.waiting": "Waiting for", "ov.noBuy": "Nothing to buy yet.", "ov.printed": "parts printed", "ov.gLeft": "{g} g left to print", "ov.noPrints": "No print list yet.", "ov.next": "Next to do", "ov.moreTodos": "+{n} more", "ov.allDone": "All tasks done.", "ov.pics": "{n} pictures", "buy.explore": "Shopping list", "buy.planned": "Planned", "buy.ordered": "Ordered", "buy.about.explore": "Still to look into. Press ✓ when you have found what to buy.", "buy.about.planned": "Found but not bought yet, so it can still change. Press Bought if you bought it in a shop (it is added to stock), or mark it as ordered if it is on its way.", "buy.bought": "Bought", "buy.bought.hint": "Bought and at home: add it to stock, without going through Ordered", "buy.boughtSel": "Mark {n} as bought", "buy.boughtAll": "Mark all ({n}) as bought", "buy.boughtDone": "{n} bought and added to stock", "buy.boughtPartly": "{n}: {m} still missing, so it stays planned", "buy.about.ordered": "Ordered and on the way. Press Received when it arrives: it is added to stock.", "buy.none.explore": "Nothing left to look into.", "buy.none.planned": "Nothing planned. Press ✓ on a shopping-list row when you know what to buy.", "buy.none.ordered": "Nothing ordered and on the way.", "buy.toPlanned": "Planned", "buy.toPlanned.hint": "Found it: move it to Planned", "buy.toOrdered": "Ordered", "buy.toOrdered.hint": "Ordered: move it to Ordered (dated today)", "buy.toExplore": "Back to the shopping list", "buy.toExplore.hint": "Not decided after all: back to the shopping list", "buy.backPlanned": "Not ordered", "buy.backPlanned.hint": "Not ordered after all: back to Planned", "buy.receive": "Received", "buy.receive.hint": "It arrived: add it to stock", "buy.receiveAll": "Received all ({n})", "buy.receiveAll.hint": "Everything arrived: add every ordered row to stock", "buy.receiveAll.confirm": "Click again: add {n} to stock", "buy.receivedAll": "{n} received and added to stock", "buy.receivedAll.left": "{n} added to stock. {m} new items next: check and save each form", "buy.received": "{n} received and added to stock", "buy.partly": "{n}: {m} still missing, so it stays ordered", "buy.orderedToday": "Ordered today", "buy.orderedDays": "Ordered {n} d ago", "buy.orderedOn": "Ordered on", "buy.field": "Purchase stage", "buy.goto": "Show under Purchases", "buy.sel": "Select", "buy.selAll": "Select all", "buy.orderSel": "Mark {n} as ordered", "buy.orderAll": "Mark all ({n}) as ordered", "buy.moved": "Moved to {s}", "buy.moved.n": "{n} rows moved to {s}", "proj.copy": "Copy as Markdown", "proj.copied": "List copied", "proj.nothing": "Nothing to buy. You have everything.", "sh.note": "Shopping note", "sh.group": "Group", "sh.group.ph": "e.g. Batch 1", "sh.group.hint": "Rows with the same group are listed together under Purchases (e.g. what you buy in one order).", "sh.group.none": "No group", "sh.peek": "Has a shopping note", "sh.peek.go": "Click the chip to see it in the shopping list", "sh.note.add": "Note", "sh.note.edit": "Edit note", "sh.note.hint": "Save a shop link, price or other note for this row", "sh.note.ph": "e.g. https://shop.example/item – 49 kr, 2-pack", "sh.note.keys": "Ctrl+Enter saves · Esc cancels", "sh.note.click": "Click to edit the note", "sh.delete": "Remove from the project (can be undone)", "sh.qty.hint": "How many to buy. Change it if you buy more than is missing (a pack, a spare): Received adds this many.", "sh.qty.own": "Your own count: the project is missing {n} {u}. Clear the field to go back to that.", "sh.qty.bad": "\"{v}\" is not a count. Type a number above 0.", "sh.price": "Price", "sh.price.ph": "e.g. 49", "sh.price.hint": "What buying this row would cost. Enter saves.", "sh.price.bad": "\"{v}\" is not a price. Type a number, e.g. 49 or 49,90.", "sh.total": "Total", "sh.total.some": "({a} of {b} rows have a price)", "st.currency": "Currency", "st.currency.hint": "Shown after prices on the shopping list. Leave empty for none.", "nav.trash": "Deleted", "tr.intro": "What you delete in the app is kept here for 30 days. Restore it, or press Ctrl+Z right after deleting.", "tr.none": "Nothing deleted in the last 30 days.", "tr.restore": "Restore", "tr.purge": "Delete for good", "tr.empty": "Empty", "tr.emptyConfirm": "Click again: this can't be undone", "tr.restored": "Restored {n}", "tr.purged": "Deleted for good", "tr.undo": "Undo", "tr.nothing": "Nothing to undo", "tr.k.item": "Item", "tr.k.project": "Project", "tr.k.need": "Need", "tr.k.image": "Picture", "tr.in": "in {p}", "tr.needs": "{n} needs", "tr.today": "Today", "tr.yesterday": "Yesterday", "st.key.undo": "Undo the last delete",
    "proj.optional": "optional", "proj.altHead": "Similar in stock · {why}", "proj.altToggle": "{n} similar", "proj.altMissing": "no {key}", "why.other color": "other color", "why.other specs": "other sizes",
    "why.same category": "same category", "why.other finish/brand": "other finish/brand", "proj.inuse": "in use in {p}",
    "col.name": "Name", "col.category": "Category", "col.tags": "Tags", "col.specs": "Specs", "col.location": "Location", "col.qty": "Qty",
    "col.status": "Status", "col.section": "Section", "col.color": "Filament", "col.finish": "Finish", "col.brand": "Brand", "col.grams": "Left", "col.spools": "Spools",
    "all": "All", "attention": "Needs attention", "count": "{n} of {total} items", "no.rows": "No items match.",
    "empty.title": "Your inventory is empty", "empty.text": "Add what you have at home (filament, boards, sensors, screws) and agents can tell you what a project still needs.",
    "empty.cta": "Add your first item", "empty.file": "Nothing in {f} yet.",
    "b.unverified": "not verified", "b.low": "low", "b.inuse": "in use: {p}",
    "d.new": "New item", "d.edit": "Edit item", "d.view": "Item", "d.save": "Save", "d.cancel": "Cancel", "d.close": "Close", "d.delete": "Delete", "d.confirm": "Click again to delete",
    "f.basics": "Basics", "f.stock": "Stock", "f.details": "Details", "f.name": "Name", "f.name.auto": "Leave empty to use material + color.", "f.id": "ID", "f.id.hint": "Unique, kebab-case. Projects refer to it.",
    "f.section": "Section", "f.category": "Category", "f.material": "Material", "f.color": "Color", "f.finish": "Finish", "f.brand": "Brand",
    "f.qty": "Quantity", "f.grams": "Grams left", "f.unit": "Unit", "f.spools": "Spools", "f.min": "Warn below", "f.location": "Location",
    "f.inuse": "Built into project", "f.inuse.hint": "Still counts as owned, but is flagged in checks.", "f.verified": "Verified: I have checked this in the drawer",
    "f.tags": "Tags", "f.tags.hint": "Press Enter or comma to add. Used by agents to match parts (e.g. 5v, i2c).",
    "f.specs": "Specs", "f.spec.key": "key (e.g. voltage)", "f.spec.val": "value", "f.spec.add": "Add spec", "f.notes": "Notes", "f.source": "Source", "f.source.ph": "e.g. Electrokit 41013937, https://…", "f.source.hint": "Where it came from: shop, product link, kit. Filled in from the shopping note when you add it from a project.",
    "t.saved": "Saved", "t.added": "Added {n}", "t.deleted": "Deleted {n}", "t.conflict": "The file was changed elsewhere (an agent?). Reloaded — check and save again.",
    "t.reloaded": "Updated from disk", "t.error": "Could not save: {e}", "t.offline": "Lost connection to the app server",
    "a.dec": "Decrease", "a.inc": "Increase", "a.remove": "Remove", "nav.settings": "Settings", "proj.new": "New project", "proj.fromExample": "Start from example", "proj.empty": "List what a build needs and see at a glance what you already have and what to buy.", "proj.agentHint": "You can also ask an agent: “check if I have everything for …”.", "proj.edit": "Edit", "proj.build": "Mark as built", "proj.build.hint": "Take the parts this project uses out of stock", "proj.restock": "Add to stock", "proj.restock.hint": "Bought it? Add it to your inventory", "proj.noNeeds": "No needs yet. Click Edit to list what this project needs.", "pe.new": "New project", "pe.edit": "Edit project", "pe.name": "Project name", "pe.name.ph": "e.g. Vending machine v12", "pe.notes.ph": "Optional: version, link to the design …", "pe.needs": "What it needs", "pe.needs.hint": "One row per part. “Any matching” finds anything in stock that fits (e.g. any 5V microcontroller); “Specific item” points at one thing you own.", "pe.mode.match": "Any matching", "pe.mode.item": "Specific item", "pe.remove": "Remove need", "pe.what": "What", "pe.what.ph": "e.g. Microcontroller", "pe.item": "Item from your inventory", "pe.item.hint": "Missing from the list? Use “Any matching” and describe it instead.", "pe.pick": "Pick an item…", "pe.anySection": "Any section", "pe.tags": "Must have tags", "pe.tags.ph": "e.g. 5v, i2c", "pe.specs": "Must have specs", "pe.specs.ph": "e.g. thread=M3, length=10", "pe.optional": "Optional (nice to have)", "pe.more": "Note & where to buy", "pe.text": "Name contains", "pe.text.ph": "e.g. uno", "pe.add": "Add need", "pe.created": "Created {n}", "bd.title": "Built: {n}", "bd.intro": "Record that you built this project. Choose what happens to the parts it used.", "bd.deduct": "Use up the parts", "bd.deduct.hint": "Subtract the quantities from stock (filament, screws, components).", "bd.inuse": "Mark them as built in", "bd.inuse.hint": "Keep them in stock but flag them as in use in “{p}”.", "bd.parts": "Parts", "bd.none": "Nothing from your stock is allocated to this project.", "bd.confirm": "Confirm", "bd.done.deduct": "Stock updated ({n} items)", "bd.done.inuse": "Marked {n} items as in use", "st.appearance": "Appearance", "st.data": "Data", "st.dataDir": "Data folder", "st.dataDir.hint": "Your YAML files. Set MAKER_INVENTORY_DIR before starting the app to use another folder.", "st.copy": "Copy", "st.copied": "Copied", "stale": "The app server is older than this page, so colors and translations are wrong. Stop it (Ctrl+C) and run node inv.mjs app again.", "st.check": "Check data", "st.check.hint": "Finds duplicate ids, missing fields and bad quantities.", "st.check.run": "Run check", "st.check.ok": "All good · {n} items", "st.snapshot": "Read-only snapshot", "st.snapshot.hint": "A single HTML file you can open without the app. Updated on every save.", "st.snapshot.run": "Rebuild now", "st.snapshot.done": "Snapshot rebuilt", "st.ai": "AI agents (Claude Code)", "st.ai.intro": "Optional. Installs a skill so agents in any project folder can check this inventory and update it when you tell them.", "st.skill": "Inventory skill", "st.skill.ok": "Installed", "st.skill.missing": "Not installed", "st.skill.other": "Points to another folder", "st.skill.install": "Install", "st.skill.update": "Reinstall", "st.skill.done": "Skill installed", "st.skill.hint": "Two skills: inventory (check and update stock) and /sync-project (write a session's progress into a project).", "st.hook": "Sync reminder", "st.hook.ok": "On", "st.hook.missing": "Off", "st.hook.hint": "A Claude Code hook: after a session makes progress in a project's folder (parts bought, steps done, files changed) the agent offers to run /sync-project. At most every 30 minutes, and it asks before writing.", "st.hook.install": "Turn on", "st.hook.remove": "Turn off", "st.hook.done": "Sync reminder on; restart Claude Code sessions", "st.hook.removed": "Sync reminder off", "st.desktop": "Desktop app", "st.desktop.intro": "Open the app in its own window from the Start menu, like any program. No browser tabs, and the server stops when you close the window.", "st.desktop.shortcut": "Start menu shortcut", "st.desktop.ok": "Installed", "st.desktop.missing": "Not installed", "st.desktop.install": "Install", "st.desktop.update": "Reinstall", "st.desktop.remove": "Remove", "st.desktop.done": "Shortcut created. Find “Maker Inventory” in the Start menu.", "st.desktop.removed": "Shortcut removed", "st.desktop.other": "Windows only. Run node inv.mjs desktop to open the window.", "st.keys": "Keyboard shortcuts", "st.key.search": "Search", "st.key.new": "New item / project", "st.key.save": "Save", "st.key.close": "Close panel",
    "unsaved": "Discard unsaved changes?",
  },
  sv: {
    "app.sub": "Delar, filament & projekt", "nav.workspace": "Arbetsyta", "nav.inventory": "Lager",
    "nav.dashboard": "Översikt", "nav.projects": "Projekt", "nav.ideas": "Idéer",
    "id.new": "Ny idé", "id.title": "Titel", "id.title.ph": "t.ex. Pusselleksak till hund", "id.desc": "Beskrivning", "id.desc.ph": "Vad den gör och hur den skulle kunna fungera", "id.none": "Inga idéer än. Skriv ner sådant du kanske vill bygga; det behöver inte vara ett projekt.", "id.noDesc": "Ingen beskrivning än.",
    "id.tags": "Taggar", "id.tags.ph": "hund, kul", "id.tags.hint": "Skilj med kommatecken, eller klicka på en du redan använder.", "id.hours": "Byggtid (timmar)", "id.hours.ph": "t.ex. 8", "id.hours.hint": "Aktivt arbete.", "id.print": "Utskriftstid (timmar)", "id.print.hint": "Värsta fall. 0 = inget att skriva ut.", "id.tip": "Bygge och utskrift tillsammans", "id.tBuild": "~{n} h bygge", "id.tPrint": "högst {n} h utskrift", "id.tNoPrint": "inget att skriva ut", "id.tUnknown": "utskriftstid inte uppskattad",
    "id.toProj": "Gör till projekt", "id.toProj.hint": "Skapar ett projekt med samma titel och beskrivning. Idén flyttas från listan.", "id.projNote": "Uppskattad tid: {n}", "id.fav": "Favoriter", "id.fav.add": "Lägg till i favoriter", "id.fav.del": "Ta bort från favoriter", "id.rest": "Övriga idéer", "id.search": "Sök bland idéer", "id.noMatch": "Ingen idé matchar.", "id.clear": "Rensa filter", "id.time": "Total tid", "id.t.all": "Alla storlekar", "id.t.small": "Liten (högst 10 h)", "id.t.medium": "Mellan (10–50 h)", "id.t.large": "Stor (över 50 h)", "id.sort": "Sortering", "id.s.nr": "Nummer (min ordning)", "id.s.total": "Total tid", "id.s.build": "Byggtid", "id.s.print": "Utskriftstid", "id.s.name": "Namn", "id.asc": "Lägst först. Klicka för att vända.", "id.desc.dir": "Högst först. Klicka för att vända.", "tr.k.idea": "Idé",
    "file.filament": "Filament", "file.electronics": "Elektronik", "file.hardware": "Mekanik", "file.consumables": "Förbrukning", "file.tools": "Verktyg",
    "search": "Sök i allt…", "add": "Lägg till", "results": "Sökresultat",
    "live": "Live · sparar till YAML", "snapshot": "Skrivskyddad ögonblicksbild", "updated": "Uppdaterad {t}",
    "ro.banner": "Det här är en skrivskyddad ögonblicksbild. För att lägga till och ändra, kör", "lang": "Språk", "theme": "Tema",
    "theme.auto": "Auto", "theme.light": "Ljust", "theme.dark": "Mörkt",
    "kpi.items": "Poster", "kpi.filament": "Filament hemma", "kpi.low": "Under miniminivå", "kpi.unverified": "Ej verifierade", "kpi.tobuy": "Att köpa till projekt",
    "attn.title": "Behöver kollas", "attn.none": "Inget behöver kollas. 🎉", "attn.low": "under min {n}", "attn.unverified": "ej verifierad", "attn.inuse": "sitter i {p}",
    "fil.title": "Filament", "fil.none": "Inget filament än.", "proj.title": "Projekt", "proj.none": "Inga projekt än.",
    "proj.hint": "Projekt är YAML-filer i {dir}. Fråga en agent: ”kolla om jag har allt för …”, eller kopiera {ex}.",
    "proj.ready": "{a}/{b} klart", "proj.short": "{n} räcker inte", "proj.missing": "{n} saknas", "proj.example": "exempel",
    "proj.need": "Behov", "proj.qty": "Antal", "proj.have": "Hemma", "proj.from": "Från lagret", "proj.notes": "Noteringar",
    "proj.needsTitle": "Vad som behövs", "dr.title": "Ritningar", "dr.none": "Inga ritningar än. Lägg till en SVG (kretsschema, hålkortslayout, sprängskiss) med sin sökväg; den läses där den ligger, så en omritad fil syns som den är.", "dr.title.ph": "Titel (t.ex. Kretsschema)", "dr.file.ph": "Sökväg till en .svg-fil", "dr.add": "Lägg till ritning", "dr.remove": "Ta bort", "dr.reload": "Läs in ritningen igen", "dr.have": "i lager", "dr.short": "för få", "dr.missing": "att köpa", "dr.zoomIn": "Zooma in", "dr.zoomOut": "Zooma ut", "dr.map": "Koppla delar", "dr.map.done": "Klar med kopplingar", "dr.map.hint": "Klicka på etiketter i ritningen och välj vilket behov de är", "dr.map.how": "Klicka på en etikett i ritningen (streckade rutor) för att koppla den till ett behov. Klicka på en färgad ram för att ändra eller ta bort kopplingen.", "dr.map.for": "\"{label}\" är", "dr.link": "Koppla", "dr.unmap": "Ta bort koppling", "dr.linked": "{n} av {m} kopplingar pekar på ett behov", "dr.loading": "Läser in ritningen…", "dr.liveOnly": "Ritningar visas i appen (node inv.mjs app), inte i ögonblicksbilden.", "dr.bad": "Filen är ingen giltig SVG-ritning.", "dr.tip.go": "Klicka för att se behovet", "dr.tip.unmap": "Klicka för att ändra kopplingen", "dr.tip.map": "Klicka för att koppla till ett behov", "dr.show": "Visa i ritningen", "pr.title": "Utskrivna delar", "mv.col": "Nr", "mv.num": "Nummer: radens plats i listan. Dra i handtaget för att ändra den.", "mv.hint": "Dra för att flytta (eller tryck ↑ / ↓)", "mv.handle": "Flytta rad {n}", "mv.keep": "Behåll den här ordningen", "mv.keep.hint": "Spara raderna i den ordning de är sorterade nu", "mv.kept": "Ordningen sparad", "sh.name": "Namn", "sh.qty": "Styck", "sh.notecol": "Anteckning", "sh.note.show": "Visa anteckningen", "sh.note.hide": "Dölj anteckningen", "pr.summary": "{a} av {b} utskrivna · {g} g av {all} g kvar att skriva ut", "pr.part": "Del", "pr.size": "Storlek (mm)", "pr.each": "Per st", "pr.printed": "Utskrivna", "pr.left": "Kvar", "pr.f.left": "Att skriva ut", "pr.f.done": "Utskrivna", "pr.f.all": "Alla", "pr.none": "Ingen utskriftslista än. Läs in den från en CAD-byggrapport (dess PRINT LIST), eller lägg till delar för hand.", "pr.allDone": "Allt är utskrivet.", "pr.noneDone": "Inget är utskrivet än.", "pr.report.ph": "Sökväg till en byggrapport med PRINT LIST", "pr.import": "Läs in utskriftslista", "pr.reimport": "Läs in igen", "pr.imported": "Utskriftslistan inläst: {n} delar", "pe.folder": "Projektmapp", "pe.folder.ph": "t.ex. C:\\Users\\du\\Documents\\Cad\\lampa", "pe.folder.hint": "Där projektets egna filer ligger (CAD, BOM, anteckningar). Agenter läser dem när de synkar projektet, och synkpåminnelsen vet att sessioner där hör till projektet.", "proj.folder": "Mapp", "nd.toggle": "Visa detaljer", "src.title": "Varifrån uppgifterna kommer", "src.none": "Inga källor än. Lägg till produktsida, datablad, mått eller 3D-fil under Ändra.", "src.product": "Produktsida", "src.datasheet": "Datablad", "src.dims": "Mått", "src.cad": "3D-modell", "src.other": "Övrigt", "src.read": "läst {d}", "src.add": "Lägg till källa", "src.kind": "Typ", "src.name": "Rubrik", "src.where": "Länk eller fil", "src.where.ph": "https://… eller en fil i projektmappen", "src.note": "Vad den gav / hur säkert", "src.date": "Läst den", "src.remove": "Ta bort källan", "src.count": "Källor: {n}", "nd.purpose": "Används till", "nd.nopurpose": "Inte beskrivet än. Lägg till under Ändra, eller låt en agent fylla i det med /sync-project.", "nd.note": "Anteckning", "nd.matches": "Räknas som träff", "nd.item": "Specifik post", "nd.from": "Från lagret", "nd.none": "Inget i lagret än", "nd.expandAll": "Visa alla detaljer", "nd.collapseAll": "Dölj detaljer", "pe.purpose": "Används till", "pe.purpose.ph": "t.ex. driver en spiralmotor per cell, styrs av Megan", "ps.label": "Status", "ps.none": "Ingen status", "ps.idea": "Idé", "ps.planning": "Planering", "ps.building": "Bygger", "ps.done": "Klar", "ps.paused": "Pausad", "pl.todo": "Att göra", "pl.todo.ph": "Skriv en uppgift och tryck Enter", "pl.todo.none": "Inga uppgifter än.", "pl.showDone": "Visa klara ({n})", "pl.hideDone": "Dölj klara", "pl.group": "Rubrik (valfritt)", "pl.noGroup": "Övrigt", "pl.add": "Lägg till", "pl.remove": "Ta bort", "pl.images": "Bilder", "pl.images.add": "Lägg till bilder", "pl.images.none": "Släpp bilder här, klistra in en med Ctrl+V eller klicka Lägg till bilder. PNG, JPG, WebP eller GIF upp till 8 MB.", "pl.images.empty": "Inga bilder.", "pl.images.big": "{n} är större än 8 MB", "pl.images.type": "{n} är inte PNG, JPG, WebP eller GIF", "pl.images.added": "Bilder tillagda: {n}", "pl.caption": "Bildtext", "pl.caption.ph": "Skriv en bildtext", "pl.delete": "Ta bort bilden", "pl.confirm": "Klicka igen för att ta bort", "pl.prev": "Föregående", "pl.next": "Nästa",
    "f.cad": "CAD-komponent", "f.cad.hint": "Id för en fil i CAD-biblioteket. Måtten nedan läses därifrån.", "cad.title": "CAD-mått", "cad.none": "Inga CAD-mått än.", "cad.nofile": "Det finns ingen {id}.yaml i {dir}.", "cad.suggest": "{id}.yaml nämner den här artikeln.", "cad.use": "Koppla", "cad.dim": "Mått", "cad.value": "Värde", "cad.src": "Källa", "cad.ref": "Ref", "cad.confirm": "Mät på ditt eget exemplar om en kontroll frågar efter det:", "cad.count": "{n} mått · {file}", "cad.readonly": "Skrivskyddat här. Ändra i biblioteksfilen för att ändra dem.", "cad.error": "Kunde inte läsa {file}: {e}", "cad.missing": "Utan CAD-mått", "cad.sources": "Källor", "cad.nolink": "Ingen länk angiven i biblioteksfilen", "cad.nosources": "Biblioteksfilen anger inga källor.", "cad.nosrc": "Ingen källa angiven", "cad.unknownRef": "Källan \"{ref}\" finns inte i listan", "cad.link": "Källa", "cad.missingCount": "{n} värden saknar en källa som går att kontrollera.", "cad.legend": "Vad märkningarna betyder", "cad.read": "läst {d}", "cad.frame": "Koordinatsystem", "cad.about": "Om värdena", "cad.other": "Övrigt", "src.MEASURED": "Uppmätt på den riktiga delen", "src.DRAWING": "Läst ur tillverkarens måttsatta ritning eller CAD-/kortfil", "src.DATASHEET": "Från tillverkarens datablad, eller ett standardvärde (t.ex. 1,6 mm kretskort)", "src.STEP": "Från tillverkarens 3D-modell", "src.DISTRIBUTOR": "Från en butiks- eller återförsäljarsida", "src.COMMUNITY": "Typiskt värde från forum, andras modeller eller mätningar; inte kontrollerat för just den här delen", "src.SCALED": "Uppmätt på en bild", "src.ASSUMED": "Gissning", "st.cad": "CAD-bibliotek", "st.cad.hint": "Måttfiler för köpta delar, som artiklar kopplas till med cad_component. Sätt MAKER_CAD_LIBRARY för att använda en annan mapp.", "st.cad.count": "{n} komponentfiler · {l} kopplade artiklar", "st.cad.warn": "{n} varningar", "st.cad.nodir": "Mappen finns inte", "st.cad.show": "Artiklar utan CAD-mått",
    "cl.title": "Claude", "cl.start": "Börja bygga med Claude", "cl.start.hint": "Öppnar en ny chatt i Claude-appen med projektets titel och beskrivning ifyllda. Claude börjar med en 3D-modell.", "cl.new": "Ny session", "cl.new.hint": "Öppnar en ny chatt om projektet i Claude-appen", "cl.open": "Öppna sessionen i Claude-appen · senast aktiv {d}", "cl.untitled": "Session utan titel", "cl.folder": "Mapp för projektet (den skapas om den inte finns)", "cl.create": "Skapa mappen och starta", "cl.cancel": "Avbryt", "cl.opened": "Öppnar Claude… Läs meddelandet där och tryck Enter för att starta.",
    "art.title": "Artefakter", "art.title.ph": "Titel (t.ex. 3D-modell)", "art.url.ph": "https://claude.ai/artifact/…", "art.add": "Lägg till artefakt", "art.edit": "Ändra artefakter", "art.done": "Stäng", "art.remove": "Ta bort {t}", "art.bad": "Länken måste börja med https://claude.ai/",
    "proj.shop": "Inköpslista", "proj.pick": "Projekt", "pc.all": "Alla projekt", "pc.active": "Pågående", "pc.resting": "Pausade, klara och exempel", "pc.last": "Senast öppnad", "pc.toBuy": "{n} att köpa", "pc.prints": "{a}/{b} utskrivna", "pc.todos": "{n} att göra", "pc.search": "Hitta ett projekt", "pc.noMatch": "Inget projekt matchar.", "proj.notes.more": "Klicka för att visa allt", "proj.notes.less": "Klicka för att visa mindre", "pt.label": "Projektets sidor", "pt.overview": "Översikt", "pt.needs": "Behov", "pt.buy": "Inköp", "pt.prints": "Utskrifter", "pt.drawings": "Ritningar", "pt.guides": "Guider", "pt.log": "Logg", "lg.title": "Loggbok", "lg.none": "Ingen loggbok än. cadkits /log-skill för en i projektmappen (logbok/), eller lägg till första raden här.", "lg.noFolder": "Ange projektmappen under Redigera för att läsa loggboken (mappen logbok/ i den).", "lg.all": "Alla", "lg.search": "Sök i loggen", "lg.newest": "Nyast först", "lg.oldest": "Äldst först", "lg.why": "Varför", "lg.instead": "I stället för", "lg.after": "i efterhand", "lg.open": "Öppna problem ({n})", "lg.openHint": "Problem som ingen senare Löst-rad nämner", "lg.empty": "Inga rader matchar.", "lg.count": "{a} av {b} rader", "lg.add": "Logga", "lg.text.ph": "Vad hände, bestämdes eller mättes", "lg.why.ph": "Varför (för ett beslut)", "lg.instead.ph": "I stället för (det som valdes bort)", "lg.more": "Varför, i stället för, annan dag", "lg.day": "Dag", "lg.day.hint": "Låt det stå i dag för att logga nu. En tidigare dag sorteras in och märks i efterhand.", "lg.time": "Klockslag", "lg.added": "Loggat i {f}", "lg.kind": "Typ", "lg.k.decided": "Beslut", "lg.k.measured": "Mätt", "lg.k.problem": "Problem", "lg.k.fixed": "Löst", "lg.k.done": "Klart", "lg.k.bought": "Köpt", "lg.k.printed": "Utskrivet", "lg.k.note": "Notering", "ov.log": "Senast i loggen", "ov.logOpen": "{n} öppna problem", "gd.title": "Guider", "gd.none": "Inga guider än. Lägg till en HTML-sida som förklarar projektet (hur kretsen fungerar, hur det sätts ihop) med sökvägen; den läses där den ligger.", "gd.title.ph": "Titel (t.ex. Så fungerar kretsen)", "gd.file.ph": "Sökväg till en .html-fil", "gd.add": "Lägg till guide", "gd.remove": "Ta bort", "gd.reload": "Läs in guiden igen", "gd.newTab": "Öppna i en egen flik", "gd.liveOnly": "Guider visas i appen (node inv.mjs app), inte i ögonblicksbilden.", "pt.plan": "Planering", "ov.open": "Öppna", "ov.home": "{n} hemma", "ov.coming": "{n} på väg", "ov.comingOne": "Beställd, på väg", "ov.short": "{n} för få", "ov.missing": "{n} saknas", "ov.atHome": "delar hemma", "ov.waiting": "Väntar på", "ov.noBuy": "Inget att köpa än.", "ov.printed": "delar utskrivna", "ov.gLeft": "{g} g kvar att skriva ut", "ov.noPrints": "Ingen utskriftslista än.", "ov.next": "Nästa att göra", "ov.moreTodos": "+{n} till", "ov.allDone": "Alla uppgifter är klara.", "ov.pics": "{n} bilder", "buy.explore": "Inköpslista", "buy.planned": "Planerade köp", "buy.ordered": "Beställt", "buy.about.explore": "Kvar att kolla upp. Tryck ✓ när du hittat vad du ska köpa.", "buy.about.planned": "Hittat men inte köpt än, så det kan ändras. Tryck Köpt om du köpt det i butik (det läggs in i lagret), eller markera det som beställt om det är på väg.", "buy.bought": "Köpt", "buy.bought.hint": "Köpt och hemma: lägg in det i lagret, utan att gå via Beställt", "buy.boughtSel": "Markera {n} som köpta", "buy.boughtAll": "Markera alla ({n}) som köpta", "buy.boughtDone": "{n} köpt och inlagt i lagret", "buy.boughtPartly": "{n}: {m} saknas fortfarande, så den står kvar som planerad", "buy.about.ordered": "Beställt och på väg. Tryck Mottaget när det kommer, så läggs det in i lagret.", "buy.none.explore": "Inget kvar att kolla upp.", "buy.none.planned": "Inget planerat. Tryck ✓ på en rad i inköpslistan när du vet vad du ska köpa.", "buy.none.ordered": "Inget beställt som är på väg.", "buy.toPlanned": "Planera", "buy.toPlanned.hint": "Hittat: flytta till Planerade köp", "buy.toOrdered": "Beställd", "buy.toOrdered.hint": "Beställd: flytta till Beställt (med dagens datum)", "buy.toExplore": "Tillbaka till inköpslistan", "buy.toExplore.hint": "Inte bestämt ändå: tillbaka till inköpslistan", "buy.backPlanned": "Inte beställd", "buy.backPlanned.hint": "Inte beställd ändå: tillbaka till Planerade köp", "buy.receive": "Mottaget", "buy.receive.hint": "Det har kommit: lägg in det i lagret", "buy.receiveAll": "Mottagit alla ({n})", "buy.receiveAll.hint": "Allt har kommit: lägg in alla beställda rader i lagret", "buy.receiveAll.confirm": "Klicka igen: lägg in {n} i lagret", "buy.receivedAll": "{n} mottagna och inlagda i lagret", "buy.receivedAll.left": "{n} inlagda i lagret. {m} nya artiklar härnäst: kontrollera och spara varje formulär", "buy.received": "{n} mottaget och inlagt i lagret", "buy.partly": "{n}: {m} saknas fortfarande, så den står kvar som beställd", "buy.orderedToday": "Beställd i dag", "buy.orderedDays": "Beställd för {n} d sedan", "buy.orderedOn": "Beställd den", "buy.field": "Inköpssteg", "buy.goto": "Visa under Inköp", "buy.sel": "Markera", "buy.selAll": "Markera alla", "buy.orderSel": "Markera {n} som beställda", "buy.orderAll": "Markera alla ({n}) som beställda", "buy.moved": "Flyttad till {s}", "buy.moved.n": "{n} rader flyttade till {s}", "nl.col": "Behövs?", "nl.colHint": "Behövs den? Ja, osäker (kolla innan du köper) eller valfri (bra att ha)", "nl.yes": "Ja", "nl.unsure": "Osäker", "nl.optional": "Valfri", "nl.click": "{v} · klicka för att byta (ja → osäker → valfri)", "nl.yesLong": "Ja, den behövs", "nl.unsureLong": "Osäker: kolla innan du köper", "sh.total.sure": "Bara det som behövs (utan osäkra och valfria)", "pe.needed": "Behövs?", "proj.copy": "Kopiera som Markdown", "proj.copied": "Listan kopierad", "proj.nothing": "Inget att köpa. Du har allt.", "sh.note": "Inköpsanteckning", "sh.group": "Grupp", "sh.group.ph": "t.ex. Omgång 1", "sh.group.hint": "Rader med samma grupp listas tillsammans under Inköp (t.ex. det du köper i en beställning).", "sh.group.none": "Utan grupp", "sh.peek": "Har en inköpsanteckning", "sh.peek.go": "Klicka på etiketten för att se den i inköpslistan", "sh.note.add": "Anteckning", "sh.note.edit": "Ändra anteckning", "sh.note.hint": "Spara en butikslänk, ett pris eller en annan anteckning för raden", "sh.note.ph": "t.ex. https://butik.example/vara – 49 kr, 2-pack", "sh.note.keys": "Ctrl+Enter sparar · Esc avbryter", "sh.note.click": "Klicka för att ändra anteckningen", "sh.delete": "Ta bort från projektet (går att ångra)", "sh.qty.hint": "Hur många du köper. Ändra om du köper fler än det som saknas (ett paket, en reserv): Mottaget lägger in så många.", "sh.qty.own": "Eget antal: projektet saknar {n} {u}. Töm fältet för att gå tillbaka till det.", "sh.qty.bad": "”{v}” är inget antal. Skriv ett tal över 0.", "sh.price": "Pris", "sh.price.ph": "t.ex. 49", "sh.price.hint": "Vad det kostar att köpa raden. Enter sparar.", "sh.price.bad": "”{v}” är inget pris. Skriv ett tal, t.ex. 49 eller 49,90.", "sh.total": "Totalt", "sh.total.some": "({a} av {b} rader har pris)", "st.currency": "Valuta", "st.currency.hint": "Visas efter priserna i inköpslistan. Lämna tomt för ingen.", "nav.trash": "Borttaget", "tr.intro": "Det du tar bort i appen sparas här i 30 dagar. Återställ det, eller tryck Ctrl+Z direkt efter att du tagit bort något.", "tr.none": "Inget borttaget de senaste 30 dagarna.", "tr.restore": "Återställ", "tr.purge": "Ta bort för gott", "tr.empty": "Töm", "tr.emptyConfirm": "Klicka igen: det går inte att ångra", "tr.restored": "Återställde {n}", "tr.purged": "Borttaget för gott", "tr.undo": "Ångra", "tr.nothing": "Inget att ångra", "tr.k.item": "Post", "tr.k.project": "Projekt", "tr.k.need": "Behov", "tr.k.image": "Bild", "tr.in": "i {p}", "tr.needs": "{n} behov", "tr.today": "I dag", "tr.yesterday": "I går", "st.key.undo": "Ångra senaste borttagningen",
    "proj.optional": "valfri", "proj.altHead": "Liknande i lager · {why}", "proj.altToggle": "{n} liknande", "proj.altMissing": "saknar {key}", "why.other color": "annan färg", "why.other specs": "andra mått",
    "why.same category": "samma kategori", "why.other finish/brand": "annan finish/märke", "proj.inuse": "sitter i {p}",
    "col.name": "Namn", "col.category": "Kategori", "col.tags": "Taggar", "col.specs": "Specs", "col.location": "Plats", "col.qty": "Antal",
    "col.status": "Status", "col.section": "Sektion", "col.color": "Filament", "col.finish": "Finish", "col.brand": "Märke", "col.grams": "Kvar", "col.spools": "Rullar",
    "all": "Alla", "attention": "Behöver kollas", "count": "{n} av {total} poster", "no.rows": "Inga poster matchar.",
    "empty.title": "Ditt lager är tomt", "empty.text": "Lägg in det du har hemma (filament, kort, sensorer, skruv) så kan agenter säga vad ett projekt saknar.",
    "empty.cta": "Lägg till första posten", "empty.file": "Inget i {f} än.",
    "b.unverified": "ej verifierad", "b.low": "lågt", "b.inuse": "sitter i {p}",
    "d.new": "Ny post", "d.edit": "Ändra post", "d.view": "Post", "d.save": "Spara", "d.cancel": "Avbryt", "d.close": "Stäng", "d.delete": "Ta bort", "d.confirm": "Klicka igen för att ta bort",
    "f.basics": "Grundinfo", "f.stock": "Lager", "f.details": "Detaljer", "f.name": "Namn", "f.name.auto": "Lämna tomt för material + färg.", "f.id": "ID", "f.id.hint": "Unikt, kebab-case. Projekt pekar på det.",
    "f.section": "Sektion", "f.category": "Kategori", "f.material": "Material", "f.color": "Färg", "f.finish": "Finish", "f.brand": "Märke",
    "f.qty": "Antal", "f.grams": "Gram kvar", "f.unit": "Enhet", "f.spools": "Rullar", "f.min": "Varna under", "f.location": "Plats",
    "f.inuse": "Monterad i projekt", "f.inuse.hint": "Räknas som ägd, men flaggas i kontroller.", "f.verified": "Verifierad: jag har kollat i lådan",
    "f.tags": "Taggar", "f.tags.hint": "Enter eller komma för att lägga till. Agenter matchar delar på dem (t.ex. 5v, i2c).",
    "f.specs": "Specs", "f.spec.key": "nyckel (t.ex. spänning)", "f.spec.val": "värde", "f.spec.add": "Lägg till spec", "f.notes": "Anteckningar", "f.source": "Källa", "f.source.ph": "t.ex. Electrokit 41013937, https://…", "f.source.hint": "Var den kommer ifrån: butik, produktlänk, byggsats. Fylls i från inköpsanteckningen när du lägger in den från ett projekt.",
    "t.saved": "Sparat", "t.added": "Lade till {n}", "t.deleted": "Tog bort {n}", "t.conflict": "Filen ändrades någon annanstans (en agent?). Laddade om – kolla och spara igen.",
    "t.reloaded": "Uppdaterat från disk", "t.error": "Kunde inte spara: {e}", "t.offline": "Tappade kontakten med app-servern",
    "a.dec": "Minska", "a.inc": "Öka", "a.remove": "Ta bort", "nav.settings": "Inställningar", "proj.new": "Nytt projekt", "proj.fromExample": "Utgå från exempel", "proj.empty": "Lista vad ett bygge behöver och se direkt vad du redan har och vad du måste köpa.", "proj.agentHint": "Du kan också fråga en agent: ”kolla om jag har allt för …”.", "proj.edit": "Ändra", "proj.build": "Markera som byggt", "proj.build.hint": "Ta delarna projektet använder ur lagret", "proj.restock": "Lägg in i lagret", "proj.restock.hint": "Köpt? Lägg in det i lagret", "proj.noNeeds": "Inga behov än. Klicka Ändra för att lista vad projektet behöver.", "pe.new": "Nytt projekt", "pe.edit": "Ändra projekt", "pe.name": "Projektnamn", "pe.name.ph": "t.ex. Godisautomat v12", "pe.notes.ph": "Valfritt: version, länk till ritningen …", "pe.needs": "Vad det behöver", "pe.needs.hint": "En rad per del. ”Valfri som matchar” hittar allt i lagret som passar (t.ex. valfri 5V-mikrokontroller); ”Specifik post” pekar på en sak du har.", "pe.mode.match": "Valfri som matchar", "pe.mode.item": "Specifik post", "pe.remove": "Ta bort behov", "pe.what": "Vad", "pe.what.ph": "t.ex. Mikrokontroller", "pe.item": "Post i lagret", "pe.item.hint": "Saknas den i listan? Välj ”Valfri som matchar” och beskriv den i stället.", "pe.pick": "Välj en post…", "pe.anySection": "Valfri sektion", "pe.tags": "Måste ha taggar", "pe.tags.ph": "t.ex. 5v, i2c", "pe.specs": "Måste ha specs", "pe.specs.ph": "t.ex. gänga=M3, längd=10", "pe.optional": "Valfri (bra att ha)", "pe.more": "Anteckning & var man köper", "pe.text": "Namnet innehåller", "pe.text.ph": "t.ex. uno", "pe.add": "Lägg till behov", "pe.created": "Skapade {n}", "bd.title": "Byggt: {n}", "bd.intro": "Registrera att du har byggt projektet. Välj vad som händer med delarna det använde.", "bd.deduct": "Förbruka delarna", "bd.deduct.hint": "Dra av antalen från lagret (filament, skruv, komponenter).", "bd.inuse": "Markera som monterade i", "bd.inuse.hint": "Behåll dem i lagret men flagga dem som monterade i ”{p}”.", "bd.parts": "Delar", "bd.none": "Inget från lagret är kopplat till projektet.", "bd.confirm": "Bekräfta", "bd.done.deduct": "Lagret uppdaterat ({n} poster)", "bd.done.inuse": "Markerade {n} poster som monterade", "st.appearance": "Utseende", "st.data": "Data", "st.dataDir": "Datamapp", "st.dataDir.hint": "Dina YAML-filer. Sätt MAKER_INVENTORY_DIR innan du startar appen för att använda en annan mapp.", "st.copy": "Kopiera", "st.copied": "Kopierat", "stale": "Appservern är äldre än sidan, så färger och översättningar blir fel. Stoppa den (Ctrl+C) och kör node inv.mjs app igen.", "st.check": "Kontrollera data", "st.check.hint": "Hittar dubbla id:n, saknade fält och felaktiga antal.", "st.check.run": "Kör kontroll", "st.check.ok": "Allt ok · {n} poster", "st.snapshot": "Skrivskyddad ögonblicksbild", "st.snapshot.hint": "En enda HTML-fil du kan öppna utan appen. Uppdateras vid varje sparning.", "st.snapshot.run": "Bygg om nu", "st.snapshot.done": "Ögonblicksbilden ombyggd", "st.ai": "AI-agenter (Claude Code)", "st.ai.intro": "Valfritt. Installerar en skill så att agenter i vilken projektmapp som helst kan kolla lagret och uppdatera det när du ber dem.", "st.skill": "Inventory-skill", "st.skill.ok": "Installerad", "st.skill.missing": "Inte installerad", "st.skill.other": "Pekar på en annan mapp", "st.skill.install": "Installera", "st.skill.update": "Installera om", "st.skill.done": "Skill installerad", "st.skill.hint": "Två skills: inventory (kolla och uppdatera lagret) och /sync-project (skriv in en sessions framsteg i ett projekt).", "st.hook": "Synkpåminnelse", "st.hook.ok": "På", "st.hook.missing": "Av", "st.hook.hint": "En Claude Code-hook: när en session gjort framsteg i ett projekts mapp (köpta delar, klara steg, ändrade filer) erbjuder agenten att köra /sync-project. Högst var 30:e minut, och den frågar innan något skrivs.", "st.hook.install": "Slå på", "st.hook.remove": "Slå av", "st.hook.done": "Synkpåminnelsen är på; starta om Claude Code-sessioner", "st.hook.removed": "Synkpåminnelsen är av", "st.desktop": "Skrivbordsapp", "st.desktop.intro": "Öppna appen i ett eget fönster från Start-menyn, som vilket program som helst. Inga webbläsarflikar, och servern stängs när du stänger fönstret.", "st.desktop.shortcut": "Genväg i Start-menyn", "st.desktop.ok": "Installerad", "st.desktop.missing": "Inte installerad", "st.desktop.install": "Installera", "st.desktop.update": "Installera om", "st.desktop.remove": "Ta bort", "st.desktop.done": "Genvägen är skapad. Leta efter ”Maker Inventory” i Start-menyn.", "st.desktop.removed": "Genvägen är borttagen", "st.desktop.other": "Bara för Windows. Kör node inv.mjs desktop för att öppna fönstret.", "st.keys": "Kortkommandon", "st.key.search": "Sök", "st.key.new": "Ny post / nytt projekt", "st.key.save": "Spara", "st.key.close": "Stäng panelen",
    "unsaved": "Släng osparade ändringar?",
  },
};
const store = {
  get(k) { try { return localStorage.getItem("mi." + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem("mi." + k, v); } catch { /* private mode */ } },
};
let lang = store.get("lang") || ((navigator.language || "").toLowerCase().startsWith("sv") ? "sv" : "en");
const t = (k, vars = {}) => (I18N[lang][k] ?? I18N.en[k] ?? k).replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? "");
const fileLabel = (f) => I18N[lang]["file." + f] ? t("file." + f) : f;
// ---------------------------------------------------------------- vocabulary
// Data stores canonical keys (English); the UI shows them in the chosen language and accepts either.
const VOCAB = window.__VOCAB__ || { colors: {}, finishes: {}, categories: {}, units: {}, specKeys: {} };
if (!window.__VOCAB__) console.warn("maker-inventory: no vocabulary from the server. Restart `node inv.mjs app` after updating the tool.");
const ALL_CATS = Object.assign({}, ...Object.values(VOCAB.categories));
const vnorm = (s) => String(s ?? "").trim().toLowerCase();
function canon(table, value) {
  const v = vnorm(value); if (!v) return null;
  for (const [key, e] of Object.entries(table)) if (vnorm(key) === v || vnorm(e.en) === v || vnorm(e.sv) === v || (e.aliases || []).some((a) => vnorm(a) === v)) return key;
  return null;
}
const label = (table, value) => { const k = canon(table, value); return k ? table[k][lang] : (value ?? ""); };
const catTable = (file) => VOCAB.categories[file] || ALL_CATS;
const colorLabel = (c) => label(VOCAB.colors, c);
const finishLabel = (f) => label(VOCAB.finishes, f);
const catLabel = (c, file) => label(catTable(file), c);
const unitLabel = (u) => label(VOCAB.units, u);
const specLabel = (k) => label(VOCAB.specKeys, k);
// Every way to name a vocab value, so search finds "grön" and "green" alike.
const allNames = (table, value) => { const k = canon(table, value); return k ? [k, table[k].en, table[k].sv, ...(table[k].aliases || [])] : [value]; };
// Form shows labels in the current language; the server stores the canonical key.
function localizeForm(f, file) {
  // A filament name that is just "material + color" (in any language) is auto: show it empty with a localized placeholder.
  if (file === "filament" && f.name && allNames(VOCAB.colors, f.color).some((c) => vnorm(f.name) === vnorm(`${f.material} ${c}`))) f.name = "";
  if (f.color) f.color = colorLabel(f.color);
  if (f.finish) f.finish = finishLabel(f.finish);
  if (f.category) f.category = catLabel(f.category, file);
  if (f.unit) f.unit = unitLabel(f.unit);
  if (f.specs) f.specs = Object.fromEntries(Object.entries(f.specs).map(([k, v]) => [specLabel(k), v]));
  return f;
}
const fmtNum = (n) => Number(n).toLocaleString(lang === "sv" ? "sv-SE" : "en-US", { maximumFractionDigits: 2 });

// ---------------------------------------------------------------- theme
let theme = store.get("theme") || "auto";
const applyTheme = () => { if (theme === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.dataset.theme = theme; };
applyTheme();

// ---------------------------------------------------------------- state
let S = normalize(BOOT.data || { items: [], projects: [] });
let route = parseRoute();
let query = "";
const ui = { ideasOpen: new Set(), ideaEdit: null, ideaQ: "", ideaTags: new Set(), ideaTime: "all", attention: false, category: "", sort: { key: "name", dir: 1 }, project: null, altsOpen: new Set(), shopOpen: new Set(), lightbox: null, lbArmed: false, showDone: new Set(), todoFold: new Map(), needsOpen: new Set(),
  drawingTab: new Map(), guideTab: new Map(), guideArmed: null, guideNonce: 0, drawZoom: new Map(), drawMap: null, drawArmed: null, recvArmed: null, drawFlash: null, printFilter: new Map(), tableSort: { needs: null, prints: null, shop: null }, shopEdit: null, shopDraft: null, buySel: new Set(), notesOpen: new Set(), logKind: "", logQ: "", logOldest: false, projQ: "" };
let CLAUDE = null; // Claude desktop sessions per project, from /api/claude
let drawer = null; // { mode: "new"|"edit"|"view", originalId, file, form, dirty, armed }
let saving = false;

function normalize(d) { return { items: d.items || [], projects: d.projects || [], ideas: d.ideas || [], ideasVersion: d.ideasVersion, versions: d.versions || {}, cad: d.cad || { components: {} }, trash: d.trash || [], version: d.version, generatedAt: d.generatedAt, dataDir: d.dataDir, admin: d.admin }; }
function parseRoute() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
  const [page, arg] = h.split("/");
  if (FILES.includes(page)) return { page: "file", file: page };
  if (page === "projects") { const [, , tab, stage] = h.split("/"); return { page: "projects", project: arg || null, tab: tab || "overview", stage: stage || "explore" }; }
  if (page === "settings") return { page: "settings" };
  if (page === "ideas") return { page: "ideas" };
  if (page === "trash") return { page: "trash" };
  if (page === "attention") return { page: "attention", kind: ["low", "unverified", "nocad"].includes(arg) ? arg : "all" };
  return { page: "dashboard" };
}

// ---------------------------------------------------------------- helpers
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const unitOf = (it) => it.unit || (it._file === "filament" ? "g" : "pcs");
const isLow = (it) => it.min_qty !== undefined && it.min_qty !== null && Number(it.qty) < Number(it.min_qty);
const needsAttention = (it) => it.verified === false || isLow(it) || !!it.in_use;
const slug = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .replace(/×/g, "x").replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "").replace(/-{2,}/g, "-");
const hay = (it) => [it.id, it.name, it.material, it.brand, it.location, it.notes, it.in_use, fileLabel(it._file),
  ...allNames(catTable(it._file), it.category), ...allNames(VOCAB.colors, it.color), ...allNames(VOCAB.finishes, it.finish),
  ...(it.tags || []), ...Object.entries(it.specs || {}).flatMap(([k, v]) => [...allNames(VOCAB.specKeys, k), v])].join(" ").toLowerCase();
const matchQuery = (it) => query.trim().toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay(it).includes(w));

const ICONS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  filament: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6"/>',
  electronics: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  hardware: '<path d="M12 2l8.66 5v10L12 22l-8.66-5V7z"/><circle cx="12" cy="12" r="3"/>',
  consumables: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  tools: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  projects: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8z"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  idea: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.8 10.6c.6.5.8 1 .8 1.7h6c0-.7.2-1.2.8-1.7A6 6 0 0 0 12 3z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>', auto: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
  box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  check: '<path d="M20 6L9 17l-5-5"/>', trash: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>',
  cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.7 12.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2"/>',
  note: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  grip: '<circle cx="9" cy="6" r=".9"/><circle cx="15" cy="6" r=".9"/><circle cx="9" cy="12" r=".9"/><circle cx="15" cy="12" r=".9"/><circle cx="9" cy="18" r=".9"/><circle cx="15" cy="18" r=".9"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>', image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>', list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>', edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
};
const icon = (n, cls = "i") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ""}</svg>`;

function swatch(color, lg) {
  const k = String(color || "").toLowerCase().trim();
  const key = canon(VOCAB.colors, k);
  let st;
  if (key === "transparent") st = "background: repeating-conic-gradient(#ccc 0 25%, #fff 0 50%) 50%/8px 8px";
  else if (key) st = "background:" + VOCAB.colors[key].hex;
  else if (/^#[0-9a-f]{3,8}$/i.test(k)) st = "background:" + k;
  else if (!k) st = "background: var(--surface-2)";
  else { let h = 0; for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) % 360; st = `background: hsl(${h} 55% 55%)`; }
  return `<span class="sw${lg ? " lg" : ""}" style="${st}" title="${esc(colorLabel(color))}"></span>`;
}
function badges(it) {
  const b = [];
  if (isLow(it)) b.push(`<span class="badge b-bad">${esc(t("b.low"))}</span>`);
  if (it.verified === false) b.push(`<span class="badge b-warn">${esc(t("b.unverified"))}</span>`);
  if (it.in_use) b.push(`<span class="badge b-info">${esc(t("b.inuse", { p: it.in_use }))}</span>`);
  return `<div class="badges">${b.join("")}</div>`;
}
const filamentTitle = (it) => [it.material, colorLabel(it.color)].filter(Boolean).join(" ") || it.name;

// ---------------------------------------------------------------- layout
function renderShell() {
  const counts = Object.fromEntries(FILES.map((f) => [f, S.items.filter((i) => i._file === f)]));
  const nav = (href, ic, label, current, extra = "") =>
    `<a href="#/${href}" ${current ? 'aria-current="page"' : ""}>${icon(ic)}<span>${esc(label)}</span>${extra}</a>`;
  const title = route.page === "dashboard" ? (query ? t("results") : t("nav.dashboard"))
    : route.page === "projects" ? t("nav.projects") : route.page === "ideas" ? t("nav.ideas") : route.page === "settings" ? t("nav.settings") : route.page === "trash" ? t("nav.trash") : route.page === "attention" ? attnTitle(route.kind) : fileLabel(route.file);
  const stamp = S.generatedAt ? new Date(S.generatedAt).toLocaleString(lang === "sv" ? "sv-SE" : "en-GB", { dateStyle: "medium", timeStyle: "short" }) : "";

  $("#app").innerHTML = `
  <div class="app">
    <aside class="sidebar">
      <div class="brand"><div class="logo">${icon("box")}</div><div>maker-inventory<small>${esc(t("app.sub"))}</small></div></div>
      <nav class="nav">
        <div class="nav-label">${esc(t("nav.workspace"))}</div>
        ${nav("", "grid", t("nav.dashboard"), route.page === "dashboard")}
        ${nav("projects", "projects", t("nav.projects"), route.page === "projects", `<span class="count">${S.projects.filter((p) => !p.example).length}</span>`)}
        ${nav("ideas", "idea", t("nav.ideas"), route.page === "ideas", `<span class="count">${S.ideas.length}</span>`)}
        ${nav("settings", "gear", t("nav.settings"), route.page === "settings")}
        ${LIVE ? nav("trash", "trash", t("nav.trash"), route.page === "trash", S.trash.length ? `<span class="count">${S.trash.length}</span>` : "") : ""}
        <div class="nav-label">${esc(t("nav.inventory"))}</div>
        ${FILES.map((f) => nav(f, f, fileLabel(f), route.page === "file" && route.file === f,
          `<span class="count">${counts[f].length}</span>${counts[f].some(needsAttention) ? '<span class="dot" title="' + esc(t("attention")) + '"></span>' : ""}`)).join("")}
      </nav>
      <div class="foot">
        <div class="status ${LIVE ? "" : "ro"}"><span class="pulse"></span><span>${esc(LIVE ? t("live") : t("snapshot"))}${!LIVE && stamp ? " · " + esc(stamp) : ""}</span></div>
        <div class="foot-row">
          <div class="seg" role="group" aria-label="${esc(t("lang"))}">
            <button data-lang="sv" aria-pressed="${lang === "sv"}">SV</button><button data-lang="en" aria-pressed="${lang === "en"}">EN</button>
          </div>
          <div class="seg" role="group" aria-label="${esc(t("theme"))}">
            ${["auto", "light", "dark"].map((m) => `<button data-theme-set="${m}" aria-pressed="${theme === m}" title="${esc(t("theme." + m))}">${icon(m === "light" ? "sun" : m === "dark" ? "moon" : "auto")}</button>`).join("")}
          </div>
        </div>
      </div>
    </aside>
    <div class="main">
      <header class="topbar">
        <h1>${esc(title)}</h1>
        <label class="search">${icon("search")}<input id="q" type="search" placeholder="${esc(t("search"))}" value="${esc(query)}" autocomplete="off"><kbd>/</kbd></label>
        ${!LIVE || route.page === "settings" || route.page === "trash" ? "" : route.page === "projects" ? `<button class="btn primary" data-act="new-project">${icon("plus")}<span class="hide-sm">${esc(t("proj.new"))}</span></button>`
          : route.page === "ideas" ? `<button class="btn primary" data-act="new-idea">${icon("plus")}<span class="hide-sm">${esc(t("id.new"))}</span></button>`
          : `<button class="btn primary" data-act="new">${icon("plus")}<span class="hide-sm">${esc(t("add"))}</span></button>`}
      </header>
      ${LIVE ? "" : `<div class="banner">${icon("alert")}<span>${esc(t("ro.banner"))} <code>node inv.mjs app</code></span></div>`}
      <main class="content" id="content"></main>
    </div>
  </div>`;
  renderContent();
}

function renderContent() {
  const el = $("#content");
  if (!el) return;
  if (route.page === "projects") { el.innerHTML = projectsView(); mountDrawings(); }
  else if (route.page === "settings") el.innerHTML = settingsView();
  else if (route.page === "ideas") el.innerHTML = ideasView();
  else if (route.page === "trash") el.innerHTML = trashView();
  else if (route.page === "file") el.innerHTML = fileView(route.file);
  else if (route.page === "attention") el.innerHTML = attentionView(route.kind);
  else el.innerHTML = query.trim() ? searchView() : dashboardView();
}

// ---------------------------------------------------------------- dashboard
function dashboardView() {
  if (!S.items.length) {
    return `<div class="welcome">${icon("box", "i")}<h2>${esc(t("empty.title"))}</h2><p>${esc(t("empty.text"))}</p>
      ${LIVE ? `<button class="btn primary" data-act="new">${icon("plus")}${esc(t("empty.cta"))}</button>` : ""}</div>` + projectsPanel();
  }
  const fil = S.items.filter((i) => i._file === "filament");
  const grams = fil.reduce((s, i) => s + Number(i.qty || 0), 0);
  const low = S.items.filter(isLow), unv = S.items.filter((i) => i.verified === false);
  const toBuy = S.projects.filter((p) => !p.example).reduce((s, p) => s + p.rows.filter((r) => r.status !== "OK" && !r.optional && r.buy?.stage !== "ordered").length, 0);
  const kpi = (cls, label, value, act) => `<button class="kpi ${cls}" data-act="${act}"><div class="label">${esc(label)}</div><div class="value">${value}</div></button>`;

  const attnAll = attentionItems("all"), attn = attnAll.slice(0, 9);
  const attnRows = attn.map((it) => {
    const why = [isLow(it) && t("attn.low", { n: it.min_qty }), it.verified === false && t("attn.unverified"), it.in_use && t("attn.inuse", { p: it.in_use })].filter(Boolean).join(" · ");
    return `<div class="list-row" data-open="${esc(it.id)}">${it._file === "filament" ? swatch(it.color) : `<span class="muted">${icon(it._file)}</span>`}
      <div class="grow"><div class="title">${esc(it._file === "filament" ? filamentTitle(it) : it.name)}</div><div class="sub">${esc(fileLabel(it._file))} · ${esc(why)}</div></div>
      <div class="qty-ro">${fmtNum(it.qty ?? 0)} <small>${esc(unitLabel(unitOf(it)))}</small></div></div>`;
  }).join("");

  const maxG = Math.max(1000, ...fil.map((i) => Number(i.qty || 0)));
  const filRows = [...fil].sort((a, b) => b.qty - a.qty).slice(0, 8).map((it) =>
    `<div class="list-row" data-open="${esc(it.id)}">${swatch(it.color, true)}<div class="grow"><div class="title">${esc(filamentTitle(it))}${it.finish ? ` <span class="muted">· ${esc(finishLabel(it.finish))}</span>` : ""}</div>
      <div class="bar ${isLow(it) ? "low" : ""}"><i style="width:${Math.min(100, (Number(it.qty || 0) / maxG) * 100)}%"></i></div></div>
      <div class="qty-ro">${fmtNum(it.qty ?? 0)} <small>g</small></div></div>`).join("");

  return `<div class="kpis">
      ${kpi("", t("kpi.items"), S.items.length, "nav:")}
      ${kpi("", t("kpi.filament"), (grams / 1000).toLocaleString(lang === "sv" ? "sv-SE" : "en-US", { maximumFractionDigits: 1 }) + " kg", "nav:filament")}
      ${kpi(low.length ? "bad" : "", t("kpi.low"), low.length, "nav:attention/low")}
      ${kpi(unv.length ? "warn" : "", t("kpi.unverified"), unv.length, "nav:attention/unverified")}
      ${kpi(toBuy ? "bad" : "", t("kpi.tobuy"), toBuy, "nav:projects")}
    </div>
    <div class="panels">
      <section class="panel"><div class="panel-h"><h2>${esc(t("attn.title"))}</h2>${attnAll.length ? `<a class="btn sm ghost" href="#/attention">${fmtNum(attnAll.length)} →</a>` : ""}</div>
        <div class="panel-b">${attnRows || `<div class="empty-mini">${esc(t("attn.none"))}</div>`}</div></section>
      <section class="panel"><div class="panel-h"><h2>${esc(t("fil.title"))}</h2><a class="btn sm ghost" href="#/filament">${fmtNum(fil.length)} →</a></div>
        <div class="panel-b">${filRows || `<div class="empty-mini">${esc(t("fil.none"))}</div>`}</div></section>
    </div>${projectsPanel()}`;
}

function projStats(p) {
  const coming = (r) => r.status !== "OK" && r.buy?.stage === "ordered";
  const c = (s) => p.rows.filter((r) => r.status === s && !coming(r)).length;
  return { ok: c("OK"), coming: p.rows.filter(coming).length, short: c("SHORT"), missing: c("MISSING"), n: p.rows.length || 1 };
}
const progBar = (s) => `<div class="prog"><i class="p-ok" style="width:${s.ok / s.n * 100}%"></i><i class="p-coming" style="width:${(s.coming || 0) / s.n * 100}%"></i><i class="p-short" style="width:${s.short / s.n * 100}%"></i><i class="p-missing" style="width:${s.missing / s.n * 100}%"></i></div>`;

// One card per project: picture, status, how far it has come and what is left. Used on the dashboard and
// on the project list (#/projects), where you pick which project to open.
const STATUS_ORDER = ["building", "planning", "idea", "", "paused", "done"];
function projCard(p, last) {
  const s = projStats(p), g = buyGroups(p), toBuy = g.explore.length + g.planned.length;
  const parts = p.prints.reduce((a, x) => a + x.qty, 0), done = p.prints.reduce((a, x) => a + Math.min(x.done, x.qty), 0);
  const open = p.todos.filter((x) => !x.done).length, img = p.images[p.images.length - 1];
  const bits = [t("proj.ready", { a: s.ok, b: p.rows.length }), toBuy && t("pc.toBuy", { n: toBuy }), g.ordered.length && t("ov.coming", { n: g.ordered.length }),
    parts && t("pc.prints", { a: done, b: parts }), open && t("pc.todos", { n: open })].filter(Boolean);
  return `<a class="proj-card${last ? " last" : ""}" href="${esc(projHash(p))}">
    ${img ? `<div class="pc-img"><img src="${esc(imgSrc(img))}" alt="" loading="lazy"></div>` : ""}
    <div class="pc-b"><div class="name"><span>${esc(p.name)}</span><span class="pc-tags">${last ? `<span class="badge b-info">${esc(t("pc.last"))}</span>` : ""}${p.example ? `<span class="badge b-info">${esc(t("proj.example"))}</span>` : ""}${p.status ? statusBadge(p.status) : ""}</span></div>
      ${p.notes ? `<div class="pc-notes">${esc(p.notes)}</div>` : ""}${p.rows.length ? progBar(s) : ""}
      <div class="meta">${bits.map((b) => `<span>${esc(b)}</span>`).join("")}</div></div></a>`;
}
function sortedProjects(list) {
  const last = store.get("lastProject");
  const rank = (p) => (p.example ? 100 : 0) + STATUS_ORDER.indexOf(STATUS_ORDER.includes(p.status ?? "") ? p.status ?? "" : "") * 2 + (p.file === last ? 0 : 1);
  return [...list].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, lang));
}
function projectsPanel() {
  const last = store.get("lastProject");
  const cards = sortedProjects(S.projects).map((p) => projCard(p, p.file === last)).join("");
  return `<section class="panel full"><div class="panel-h"><h2>${esc(t("proj.title"))}</h2>${S.projects.length ? `<a class="btn sm ghost" href="#/projects">${esc(t("pc.all"))} →</a>` : ""}</div>
    ${cards ? `<div class="proj-grid">${cards}</div>` : `<div class="hint">${esc(t("proj.empty"))} ${LIVE ? `<button class="btn sm" data-act="new-project" style="margin-left:6px">${icon("plus")}${esc(t("proj.new"))}</button>` : ""}</div>`}</section>`;
}
// The project list: active projects first, paused and finished ones below, examples last.
function projectsIndex() {
  const last = store.get("lastProject"), q = ui.projQ.trim().toLowerCase();
  const list = sortedProjects(S.projects).filter((p) => !q || [p.name, p.notes, p.status && t("ps." + p.status)].some((x) => String(x || "").toLowerCase().includes(q)));
  const resting = (p) => p.example || p.status === "paused" || p.status === "done";
  const group = (title, ps) => ps.length ? `<section class="panel full"><div class="panel-h"><h2>${esc(title)} <span class="muted">${ps.length}</span></h2></div><div class="proj-grid">${ps.map((p) => projCard(p, p.file === last)).join("")}</div></section>` : "";
  const active = list.filter((p) => !resting(p)), rest = list.filter(resting);
  return `<div class="proj-index">${S.projects.length > 4 ? `<div class="pi-search"><input type="search" data-projq value="${esc(ui.projQ)}" placeholder="${esc(t("pc.search"))}" aria-label="${esc(t("pc.search"))}"></div>` : ""}
    ${group(t("pc.active"), active)}${group(t("pc.resting"), rest)}${list.length ? "" : `<div class="empty-mini">${esc(t("pc.noMatch"))}</div>`}</div>`;
}

// ---------------------------------------------------------------- tables
function sortItems(list, file) {
  const { key, dir } = ui.sort;
  const val = (it) => key === "qty" ? Number(it.qty || 0) : key === "name" ? String(file === "filament" ? filamentTitle(it) : it.name).toLowerCase()
    : key === "section" ? fileLabel(it._file) : key === "category" ? catLabel(it.category, it._file).toLowerCase()
    : key === "finish" ? finishLabel(it.finish).toLowerCase() : String(it[key] ?? "").toLowerCase();
  return [...list].sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * dir; });
}
function th(key, label, cls = "") {
  const on = ui.sort.key === key;
  return `<th class="sortable ${cls}" data-sort="${key}">${esc(label)}${on ? `<span class="arrow">${ui.sort.dir > 0 ? "↑" : "↓"}</span>` : ""}</th>`;
}
// Sortable headers for the project tables (needs, printed parts). Clicks go ascending, descending, then
// back to the file's own order. Rows are [row, index] pairs so actions keep pointing at the right row.
// The "#" column (key "num") is the row's place in the file, which the user can change by dragging.
function tableTh(table, key, label, cls = "", tag = "th") {
  const s = ui.tableSort[table], on = s?.key === key;
  const title = key === "num" ? t("mv.num") : label ? "" : t("ps.label");
  return `<${tag} class="sortable ${cls}" data-tsort="${table}:${key}"${title ? ` title="${esc(title)}"` : ""}${tag === "th" ? "" : ` role="columnheader"`} aria-sort="${on ? (s.dir > 0 ? "ascending" : "descending") : "none"}">${esc(label)}${on ? `<span class="arrow">${s.dir > 0 ? "↑" : "↓"}</span>` : ""}</${tag}>`;
}
// Rows can be dragged into a new order only while the table shows the file's own order.
const inFileOrder = (table) => { const s = ui.tableSort[table]; return !s || (s.key === "num" && s.dir > 0); };
// Row number plus (when it can move) a drag handle; the handle also moves the row with ↑ and ↓.
function moveCell(list, i, can) {
  return `<span class="rn">${can ? `<button type="button" class="grip" draggable="true" data-grip="${list}:${i}" title="${esc(t("mv.hint"))}" aria-label="${esc(t("mv.handle", { n: i + 1 }))}">${icon("grip")}</button>` : ""}<span class="rn-n">${i + 1}</span></span>`;
}
// When a table is sorted by a column, the user can keep that order: it is written to the file.
function keepOrderBtn(table, file) {
  return LIVE && !inFileOrder(table) ? `<button type="button" class="btn sm ghost" data-keeporder="${table}" data-file="${esc(file)}" title="${esc(t("mv.keep.hint"))}">${esc(t("mv.keep"))}</button>` : "";
}
function sortPairs(table, pairs, val) {
  const s = ui.tableSort[table];
  if (!s) return pairs;
  const v = pairs.map(([x, i]) => [x, i, s.key === "num" ? i : val(x, s.key)]);
  // Empty values always last, whatever the direction.
  const empty = (x) => x == null || x === "";
  return v.sort((a, b) => {
    const x = a[2], y = b[2];
    if (empty(x) || empty(y)) return empty(x) && empty(y) ? a[1] - b[1] : empty(x) ? 1 : -1;
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
    return c * s.dir || a[1] - b[1]; // ties keep the file's order
  }).map(([x, i]) => [x, i]);
}
const STATUS_RANK = { MISSING: 0, SHORT: 1, OK: 2 };
function needSortVal(r, k) {
  return k === "status" ? STATUS_RANK[r.status] ?? 0 : k === "needed" ? LEVEL_RANK[needLevel(r)] : k === "need" ? r.need : k === "qty" ? Number(r.qty) : k === "have" ? Number(r.got)
    : k === "from" ? r.from.map(fromLabel).join(", ") : k === "notes" ? [r.unverified && t("b.unverified"), r.note].filter(Boolean).join(" ") : "";
}
const needLevel = (r) => (r.optional ? "optional" : r.unsure ? "unsure" : "yes");
const LEVEL_RANK = { yes: 0, unsure: 1, optional: 2 };
function shopSortVal(r, k) {
  return k === "needed" ? LEVEL_RANK[needLevel(r)] : k === "name" ? r.need : k === "qty" ? buyQty(r) : k === "price" ? r.buy?.price ?? null : k === "note" ? (r.buy?.note ? 0 : 1) : "";
}
function printSortVal(x, k) {
  if (k === "part") return x.part;
  if (k === "size") { const n = String(x.size ?? "").match(/\d+(?:[.,]\d+)?/g); return n ? n.reduce((a, d) => a * Number(d.replace(",", ".")), 1) : null; }
  if (k === "each") return x.g ?? null;
  if (k === "printed") return x.qty ? x.done / x.qty : 0;
  if (k === "left") return x.g != null ? x.g * (x.qty - x.done) : null;
  return "";
}
function qtyCell(it) {
  const u = unitOf(it);
  if (!LIVE) return `<span class="qty-ro">${fmtNum(it.qty ?? 0)} <small>${esc(unitLabel(u))}</small></span>`;
  return `<div class="stepper" data-stop><button data-step="-1" data-id="${esc(it.id)}" aria-label="${esc(t("a.dec"))}">${icon("minus")}</button>
    <span class="v">${fmtNum(it.qty ?? 0)}<small>${esc(unitLabel(u))}</small></span>
    <button data-step="1" data-id="${esc(it.id)}" aria-label="${esc(t("a.inc"))}">${icon("plus")}</button></div>`;
}
const specsText = (it) => Object.entries(it.specs || {}).map(([k, v]) => `${specLabel(k)}: ${v}`).join(" · ");
const tagsHtml = (it) => (it.tags || []).slice(0, 5).map((x) => `<span class="tag">${esc(x)}</span>`).join("") + ((it.tags || []).length > 5 ? `<span class="tag">+${it.tags.length - 5}</span>` : "");

function itemTable(list, file, showSection) {
  if (!list.length) return `<div class="table-wrap"><div class="no-rows">${esc(t("no.rows"))}</div></div>`;
  const rows = sortItems(list, file).map((it) => {
    if (it._file === "filament" && !showSection) {
      return `<tr data-open="${esc(it.id)}"><td><div class="cell-flex">${swatch(it.color, true)}<div><div class="name">${esc(filamentTitle(it))}</div><div class="id">${esc(it.id)}</div></div></div></td>
        <td>${esc(finishLabel(it.finish))}</td><td class="hide-sm">${esc(it.brand || "")}</td>
        <td class="hide-sm" style="min-width:120px"><div class="bar ${isLow(it) ? "low" : ""}"><i style="width:${Math.min(100, Number(it.qty || 0) / (1000 * Math.max(1, Number(it.spools || 1))) * 100)}%"></i></div></td>
        <td class="num hide-sm">${esc(it.spools ?? "")}</td><td class="hide-sm">${esc(it.location || "")}</td><td>${badges(it)}</td><td class="num">${qtyCell(it)}</td></tr>`;
    }
    return `<tr data-open="${esc(it.id)}"><td><div class="cell-flex">${it._file === "filament" ? swatch(it.color) : ""}<div><div class="name">${esc(it._file === "filament" ? filamentTitle(it) : it.name)}</div><div class="id">${esc(it.id)}</div></div></div></td>
      ${showSection ? `<td>${esc(fileLabel(it._file))}</td>` : ""}
      <td>${esc(catLabel(it.category, it._file))}</td><td class="hide-sm">${tagsHtml(it)}</td><td class="specs hide-sm">${esc(specsText(it))}</td>
      <td class="hide-sm">${esc(it.location || "")}</td><td>${badges(it)}</td><td class="num">${qtyCell(it)}</td></tr>`;
  }).join("");
  const head = file === "filament" && !showSection
    ? `${th("name", t("col.color"))}${th("finish", t("col.finish"))}${th("brand", t("col.brand"), "hide-sm")}<th class="hide-sm">${esc(t("col.grams"))}</th>${th("spools", t("col.spools"), "num hide-sm")}${th("location", t("col.location"), "hide-sm")}<th>${esc(t("col.status"))}</th>${th("qty", t("col.qty"), "num")}`
    : `${th("name", t("col.name"))}${showSection ? th("section", t("col.section")) : ""}${th("category", t("col.category"))}<th class="hide-sm">${esc(t("col.tags"))}</th><th class="hide-sm">${esc(t("col.specs"))}</th>${th("location", t("col.location"), "hide-sm")}<th>${esc(t("col.status"))}</th>${th("qty", t("col.qty"), "num")}`;
  return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function fileView(file) {
  const all = S.items.filter((i) => i._file === file);
  if (!all.length) {
    return `<div class="welcome">${icon(file)}<h2>${esc(t("empty.file", { f: fileLabel(file) }))}</h2><p>${esc(t("empty.text"))}</p>
      ${LIVE ? `<button class="btn primary" data-act="new">${icon("plus")}${esc(t("add"))}</button>` : ""}</div>`;
  }
  const catOf = (i) => file === "filament" ? i.material : (canon(catTable(file), i.category) ?? i.category);
  const catName = (c) => file === "filament" ? c : catLabel(c, file);
  const cats = [...new Set(all.map(catOf).filter(Boolean))].sort((a, b) => catName(a).localeCompare(catName(b)));
  const catKey = file === "filament" ? "material" : "category";
  if (ui.category && !cats.includes(ui.category)) ui.category = "";
  const shown = all.filter((i) => matchQuery(i) && (!ui.attention || needsAttention(i)) && (!ui.category || catOf(i) === ui.category));
  return `<div class="toolbar">
      <button class="chip" data-cat="" aria-pressed="${!ui.category}">${esc(t("all"))}</button>
      ${cats.map((c) => `<button class="chip" data-cat="${esc(c)}" aria-pressed="${ui.category === c}">${esc(catName(c))}</button>`).join("")}
      <span class="spacer"></span>
      <label class="switch"><input type="checkbox" id="attn" ${ui.attention ? "checked" : ""}>${esc(t("attention"))}</label>
    </div>${itemTable(shown, file, false)}
    <div class="table-foot" style="border:0;background:transparent">${esc(t("count", { n: shown.length, total: all.length }))}</div>`;
}

// Items that need a look, across every section: below min, not verified, or built into something.
function attentionItems(kind) {
  if (kind === "low") return S.items.filter(isLow);
  if (kind === "nocad") return S.items.filter((i) => CAD_FILES.includes(i._file) && !(i.cad_component && S.cad.components[i.cad_component]));
  if (kind === "unverified") return S.items.filter((i) => i.verified === false);
  return [...S.items.filter(isLow), ...S.items.filter((i) => i.verified === false && !isLow(i)), ...S.items.filter((i) => i.in_use && !isLow(i) && i.verified !== false)];
}
const CAD_FILES = ["electronics", "hardware"];
const attnTitle = (kind) => kind === "low" ? t("kpi.low") : kind === "unverified" ? t("kpi.unverified") : kind === "nocad" ? t("cad.missing") : t("attn.title");
function attentionView(kind) {
  const list = attentionItems(kind);
  const tabs = ["all", "unverified", "low", "nocad"].map((k) => `<button class="chip" data-act="nav:attention${k === "all" ? "" : "/" + k}" aria-pressed="${k === kind}">${esc(attnTitle(k))} <span class="muted">${attentionItems(k).length}</span></button>`).join("");
  return `<div class="toolbar">${tabs}</div>` + (list.length ? itemTable(list, null, true) + `<div class="table-foot" style="border:0;background:transparent">${esc(t("count", { n: list.length, total: S.items.length }))}</div>`
    : `<div class="empty-mini">${esc(t("attn.none"))}</div>`);
}
function searchView() {
  const shown = S.items.filter(matchQuery);
  return itemTable(shown, null, true) + `<div class="table-foot" style="border:0;background:transparent">${esc(t("count", { n: shown.length, total: S.items.length }))}</div>`;
}

// ---------------------------------------------------------------- projects
// Near matches the user owns, shown in a row under the need that the user expands on demand.
const altKey = (p, i) => p.file + ":" + i;
function altToggle(p, r, i) {
  if (!r.alternatives.length) return "";
  const open = ui.altsOpen.has(altKey(p, i));
  return `<button type="button" class="alt-toggle" data-alts="${esc(altKey(p, i))}" aria-expanded="${open}">${esc(t("proj.altToggle", { n: r.alternatives.length }))}<span class="chev">▾</span></button>`;
}
function altRow(p, r, i, why) {
  if (!r.alternatives.length || !ui.altsOpen.has(altKey(p, i))) return "";
  const groups = [];
  for (const a of r.alternatives) (groups.find((g) => g.why === a.why) || (groups.push({ why: a.why, list: [] }), groups.at(-1))).list.push(a);
  const line = (a) => {
    const diff = (a.diff || []).map((d) => d.have == null ? t("proj.altMissing", { key: specLabel(d.key) }) : `${specLabel(d.key)} ${d.have}`).join(", ");
    return `<li><a href="#" data-open="${esc(a.id)}">${esc(a.name)}</a><span class="alt-qty">${esc(fmtNum(a.qty) + " " + unitLabel(a.unit))}</span><span class="alt-diff">${esc(diff)}</span></li>`;
  };
  return `<tr class="alt-row"><td colspan="2"></td><td colspan="6">${groups.map((g) => `<div class="alt-head">${esc(t("proj.altHead", { why: why(g.why) }))}</div><ul class="alt-list">${g.list.map(line).join("")}</ul>`).join("")}</td></tr>`;
}
const fromLabel = (f) => { const it = S.items.find((i) => i.id === f.id); return it ? (it._file === "filament" ? filamentTitle(it) : it.name) : (f.name || f.id); };
// A project has its own pages: an overview with the most important things, and one tab per kind of work
// (needs, purchases, prints, drawings, planning). The tab is part of the address: #/projects/<file>/<tab>[/<stage>].
const PROJ_TABS = ["overview", "needs", "buy", "prints", "drawings", "guides", "plan", "log"];
const BUY_STAGES = ["explore", "planned", "ordered"];
const stageOf = (r) => r.buy?.stage ?? "explore";
const projHash = (p, tab, stage) => `#/projects/${encodeURIComponent(p.file)}${tab && tab !== "overview" ? "/" + tab : ""}${stage && stage !== "explore" ? "/" + stage : ""}`;
const curTab = () => (PROJ_TABS.includes(route.tab) ? route.tab : "overview");
const curStage = () => (BUY_STAGES.includes(route.stage) ? route.stage : "explore");
// Days since a YYYY-MM-DD day, counted in calendar days.
const daysSince = (d) => { const [y, m, dd] = String(d || "").split("-").map(Number); if (!y) return null; const a = new Date(y, m - 1, dd), n = new Date(); return Math.max(0, Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - a) / 864e5)); };
const waitText = (r) => { const n = daysSince(r.buy?.ordered); return n == null ? t("buy.ordered") : n === 0 ? t("buy.orderedToday") : t("buy.orderedDays", { n }); };
const sumPrice = (rows) => Math.round(rows.reduce((a, r) => a + (r.buy?.price ?? 0), 0) * 100) / 100;
// The rows still to buy, grouped by where they are on their way in.
function buyGroups(p) {
  const all = p.rows.map((r, i) => [r, i]).filter(([r]) => r.status !== "OK");
  return Object.fromEntries(BUY_STAGES.map((s) => [s, all.filter(([r]) => stageOf(r) === s)]));
}

function projectsView() {
  if (!S.projects.length) return `<div class="welcome">${icon("projects")}<h2>${esc(t("proj.none"))}</h2><p>${esc(t("proj.empty"))}</p>
    ${LIVE ? `<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn primary" data-act="new-project">${icon("plus")}${esc(t("proj.new"))}</button>
      <button class="btn" data-act="example-project">${esc(t("proj.fromExample"))}</button></div>` : ""}<p class="hint" style="margin-top:14px">${esc(t("proj.agentHint"))}</p></div>`;
  const cur = S.projects.find((p) => p.file === route.project);
  if (!cur) { if (S.projects.length > 1) return projectsIndex(); if (route.project) return projectsIndex(); }
  return projectPage(cur || S.projects[0]);
}
// claude.ai artifacts about the project (3D model, guides, tools): one click away on every tab of the project.
function headMenu(kind, label, count, inner, btnCls = "") {
  const open = ui.headMenu === kind;
  return `<div class="head-dd" data-ddkind="${kind}"><button type="button" class="btn sm${btnCls}" data-headmenu="${kind}" aria-expanded="${open}">${esc(label)}${count ? `<span class="count">${count}</span>` : ""}<span class="chev">▾</span></button>${open ? `<div class="head-menu">${inner}</div>` : ""}</div>`;
}
// Remove the open menu without redrawing the page, so the click that closed it still reaches what was clicked.
function closeHeadMenu() {
  if (!ui.headMenu) return;
  ui.headMenu = null; ui.artEdit = null;
  document.querySelector(".head-menu")?.remove();
  document.querySelector('[data-headmenu][aria-expanded="true"]')?.setAttribute("aria-expanded", "false");
}
function artifactsMenu(p) {
  const arts = p.artifacts || [], edit = LIVE && !p.example, open = edit && (ui.artEdit === p.file || !arts.length);
  if (!arts.length && !edit) return "";
  const rows = arts.map((a, i) => `<li><a class="hm-row" href="${esc(a.url)}" target="_blank" rel="noopener"><span class="hm-t">${esc(a.title)}</span><span class="muted">↗</span></a>${open ? `<button type="button" class="icon-btn xs" data-artremove="${i}" title="${esc(t("art.remove", { t: a.title }))}" aria-label="${esc(t("art.remove", { t: a.title }))}">×</button>` : ""}</li>`).join("");
  return headMenu("art", t("art.title"), arts.length, `${rows ? `<ul>${rows}</ul>` : ""}
    ${open ? `<form class="hm-form" data-addartifact><input name="title" placeholder="${esc(t("art.title.ph"))}" aria-label="${esc(t("art.title.ph"))}" autocomplete="off"><input name="url" class="mono" placeholder="${esc(t("art.url.ph"))}" aria-label="${esc(t("art.url.ph"))}" autocomplete="off" spellcheck="false"><button class="btn sm">${icon("plus")}${esc(t("art.add"))}</button></form>` : ""}
    ${edit && arts.length ? `<button type="button" class="hm-row hm-act" data-artedit>${open ? "" : icon("edit")}<span class="hm-t">${esc(t(open ? "art.done" : "art.edit"))}</span></button>` : ""}`);
}
// Sessions in the Claude desktop app that were started in the project's folder, newest first, and a button for a
// new one. Loaded on their own (/api/claude), not with the state: they change all the time while Claude works.
function claudeMenu(p) {
  const c = CLAUDE?.projects?.[p.file];
  if (!LIVE || p.example || !CLAUDE?.available || !c) return "";
  const list = c.sessions, asking = ui.headMenu === "cl" && !p.folder;
  const day = (at) => new Date(at).toLocaleDateString(lang === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short" });
  // Nothing to choose from yet: one button that starts, with the folder question under it when it is needed.
  if (!list.length) return `<div class="head-dd" data-ddkind="cl"><button type="button" class="btn sm primary" data-clnew title="${esc(t("cl.start.hint"))}">${icon("plus")}${esc(t("cl.start"))}</button>${asking ? `<div class="head-menu"><form class="hm-form" data-clfolder><label>${esc(t("cl.folder"))}<input name="folder" class="mono" value="${esc(c.suggest || "")}" autocomplete="off" spellcheck="false"></label><div class="hm-btns"><button class="btn sm primary">${esc(t("cl.create"))}</button><button type="button" class="btn sm ghost" data-clcancel>${esc(t("cl.cancel"))}</button></div></form></div>` : ""}</div>`;
  return headMenu("cl", t("cl.title"), list.length, `<button type="button" class="hm-row hm-new" data-clnew title="${esc(t("cl.new.hint"))}">${icon("plus")}<span class="hm-t">${esc(t("cl.new"))}</span></button>
    <ul>${list.map((s) => `<li><button type="button" class="hm-row" data-clopen="${esc(s.id)}" title="${esc(s.title)}\n${esc(t("cl.open", { d: day(s.at) }))}"><span class="hm-t">${esc(s.title || t("cl.untitled"))}</span><span class="muted">${esc(day(s.at))}</span></button></li>`).join("")}</ul>`);
}
async function loadClaude() {
  if (!LIVE || (CLAUDE && document.hidden)) return;
  try {
    const c = await api("GET", "/api/claude");
    if (JSON.stringify(c) === JSON.stringify(CLAUDE)) return;
    CLAUDE = c;
    // Don't redraw under someone who is typing or has a form open; the next load shows it.
    if (route.page === "projects" && !drawer && !ui.headMenu && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? "")) renderContent();
  } catch { /* the row is an extra; the page works without it */ }
}
async function openClaude(p, body) {
  try {
    const r = await api("POST", `/api/projects/${encodeURIComponent(p.file)}/claude`, { ...body, lang, expect: p.version });
    S = normalize(r.state); ui.headMenu = null; renderContent();
    if (!body.session) toast(t("cl.opened"));
  } catch (e) {
    toast(e.status === 409 ? t("t.conflict") : t("t.error", { e: e.message }), true);
    if (e.status === 409) await loadState(true);
  }
}
function projectPage(cur) {
  store.set("lastProject", cur.file);
  const tab = curTab(), s = projStats(cur), g = buyGroups(cur), edit = LIVE && !cur.example;
  const toBuy = g.explore.length + g.planned.length + g.ordered.length;
  const pParts = cur.prints.reduce((a, x) => a + x.qty, 0), pDone = cur.prints.reduce((a, x) => a + Math.min(x.done, x.qty), 0);
  const openTodos = cur.todos.filter((x) => !x.done).length;
  // Project switcher: a compact menu, so the project itself gets the room.
  const picker = `<label class="proj-pick"><select data-projpick aria-label="${esc(t("proj.pick"))}">${S.projects.map((p) => {
    const ps = projStats(p);
    return `<option value="${esc(p.file)}" ${p === cur ? "selected" : ""}>${esc(p.name)} · ${esc(t("proj.ready", { a: ps.ok, b: p.rows.length }))}${p.example ? " · " + esc(t("proj.example")) : ""}</option>`;
  }).join("")}</select></label>`;
  const canBuild = cur.rows.some((r) => r.from.length);
  const head = `<section class="panel proj-head"><div class="panel-h"><div style="min-width:0;flex:1"><a class="proj-back" href="#/projects">← ${esc(t("pc.all"))}</a>${picker}${cur.notes ? `<div class="muted proj-notes${ui.notesOpen.has(cur.file) ? " open" : ""}" data-notestoggle="${esc(cur.file)}" title="${esc(t(ui.notesOpen.has(cur.file) ? "proj.notes.less" : "proj.notes.more"))}">${esc(cur.notes)}</div>` : ""}${cur.folder ? `<div class="proj-folder"><span>${esc(t("proj.folder"))}</span> <code>${esc(cur.folder)}</code> <button type="button" class="icon-btn xs" data-copy="${esc(cur.folder)}" title="${esc(t("st.copy"))}" aria-label="${esc(t("st.copy"))}">${icon("copy")}</button></div>` : ""}<div class="head-dds">${artifactsMenu(cur)}${claudeMenu(cur)}</div></div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end">${statusControl(cur)}
      ${LIVE ? `<button class="btn sm" data-act="edit-project">${icon("edit")}${esc(t("proj.edit"))}</button>
        <button class="btn sm" data-act="build-project" ${canBuild ? "" : "disabled"} title="${esc(t("proj.build.hint"))}">${icon("check")}${esc(t("proj.build"))}</button>` : ""}</div></div>
    <nav class="ptabs" aria-label="${esc(t("pt.label"))}">${PROJ_TABS.map((k) => {
      if (k === "prints" && !cur.prints.length && !edit) return "";
      if (k === "drawings" && !cur.drawings.length && !edit) return "";
      if (k === "guides" && !cur.guides.length && !edit) return "";
      if (k === "log" && !cur.log?.exists && !(edit && cur.folder)) return "";
      const count = k === "needs" ? `${s.ok}/${cur.rows.length}` : k === "buy" ? (toBuy || "") : k === "prints" ? (pParts ? `${pDone}/${pParts}` : "") : k === "drawings" ? (cur.drawings.length || "") : k === "guides" ? (cur.guides.length || "") : k === "plan" ? (openTodos || "") : k === "log" ? (cur.log?.entries.length || "") : "";
      return `<a href="${esc(projHash(cur, k))}" class="ptab" ${tab === k ? 'aria-current="page"' : ""}>${esc(t("pt." + k))}${count !== "" ? `<span class="count">${esc(count)}</span>` : ""}</a>`;
    }).join("")}</nav></section>`;
  const body = tab === "needs" ? needsPanel(cur) : tab === "buy" ? buyView(cur, g) : tab === "prints" ? printsPanel(cur) || `<div class="empty-mini">${esc(t("pr.none"))}</div>`
    : tab === "drawings" ? drawingsPanel(cur) || `<div class="empty-mini">${esc(t("dr.none"))}</div>` : tab === "guides" ? guidesPanel(cur) : tab === "plan" ? planPanels(cur) : tab === "log" ? logPanel(cur) : overviewView(cur, s, g);
  return `<div class="proj-page">${head}<div class="proj-body">${body}</div></div>`;
}

// ---- overview: the most important things of one project, each card leads on to its tab
function overviewView(p, s, g) {
  const card = (tab, title, inner, extra = "") => `<section class="panel ov-card"><div class="panel-h"><h2>${esc(title)}</h2><a class="btn sm ghost" href="${esc(projHash(p, tab))}">${esc(t("ov.open"))} →</a></div><div class="ov-b">${inner}</div>${extra}</section>`;
  const n = p.rows.length;
  // Needs: how much is at home, on its way and still missing.
  const legend = [["ok", s.ok, "ov.home"], ["coming", s.coming, "ov.coming"], ["short", s.short, "ov.short"], ["missing", s.missing, "ov.missing"]]
    .filter(([, v]) => v).map(([k, v, l]) => `<span class="ov-leg"><i class="lg-${k}"></i>${esc(t(l, { n: v }))}</span>`).join("");
  const needs = n ? `<div class="ov-big"><b>${s.ok}</b><span>/ ${n}</span><small>${esc(t("ov.atHome"))}</small></div>${progBar(s).replace('class="prog"', 'class="prog ov-prog"')}<div class="ov-legend">${legend}</div>`
    : `<div class="empty-mini">${esc(t("proj.noNeeds"))}</div>`;
  // Purchases: the three stages with count and sum; the ordered ones by name with how long they have been on the way.
  const stageRow = (st) => {
    const rows = g[st].map(([r]) => r), sum = sumPrice(rows);
    return `<a class="ov-stage ov-${st}" href="${esc(projHash(p, "buy", st))}"><span class="ov-dot"></span><span class="grow">${esc(t("buy." + st))}</span><b>${rows.length}</b><span class="ov-sum">${rows.some((r) => r.buy?.price !== undefined) ? esc(fmtMoney(sum)) : ""}</span></a>`;
  };
  const waiting = [...g.ordered].sort(([a], [b]) => String(a.buy?.ordered ?? "").localeCompare(String(b.buy?.ordered ?? ""))).slice(0, 4)
    .map(([r]) => `<li><span class="grow">${esc(r.need)}</span><span class="muted">${esc(waitText(r))}</span></li>`).join("");
  const buyAll = g.explore.length + g.planned.length + g.ordered.length;
  const buy = buyAll ? `<div class="ov-stages">${BUY_STAGES.map(stageRow).join("")}</div>${waiting ? `<div class="ov-sub">${esc(t("ov.waiting"))}</div><ul class="ov-list">${waiting}${g.ordered.length > 4 ? `<li class="muted">+${g.ordered.length - 4}</li>` : ""}</ul>` : ""}`
    : `<div class="empty-mini">${esc(t(n ? "proj.nothing" : "ov.noBuy"))}</div>`;
  // Prints
  const parts = p.prints.reduce((a, x) => a + x.qty, 0), done = p.prints.reduce((a, x) => a + Math.min(x.done, x.qty), 0);
  const gLeft = p.prints.reduce((a, x) => a + (x.g ?? 0) * (x.qty - x.done), 0);
  const prints = parts ? `<div class="ov-big"><b>${done}</b><span>/ ${parts}</span><small>${esc(t("ov.printed"))}</small></div><div class="prog ov-prog"><i class="p-ok" style="width:${(done / parts) * 100}%"></i></div>
    ${gLeft ? `<div class="muted ov-note">${esc(t("ov.gLeft", { g: fmtNum(Math.round(gLeft)) }))}</div>` : ""}` : `<div class="empty-mini">${esc(t("ov.noPrints"))}</div>`;
  // Next to do: the first open tasks, ticked off right here.
  const edit = LIVE && !p.example, open = p.todos.map((x, i) => [x, i]).filter(([x]) => !x.done);
  const todos = open.length ? `<ul class="todo ov-todo">${open.slice(0, 5).map(([x, i]) => `<li><label><input type="checkbox" data-todo="${i}" ${edit ? "" : "disabled"}><span>${esc(x.text)}</span></label></li>`).join("")}</ul>${open.length > 5 ? `<div class="muted ov-note">${esc(t("ov.moreTodos", { n: open.length - 5 }))}</div>` : ""}`
    : `<div class="empty-mini">${esc(t(p.todos.length ? "ov.allDone" : "pl.todo.none"))}</div>`;
  // Latest picture
  const img = p.images.length ? p.images.length - 1 : -1;
  const media = `${img >= 0 ? `<button type="button" class="ov-img" data-img="${img}" aria-label="${esc(p.images[img].caption || t("pl.images"))}"><img src="${esc(imgSrc(p.images[img]))}" alt="${esc(p.images[img].caption || "")}" loading="lazy">${p.images.length > 1 ? `<span>${esc(t("ov.pics", { n: p.images.length }))}</span>` : ""}</button>` : ""}
    ${img < 0 ? `<div class="empty-mini">${esc(t("pl.images.empty"))}</div>` : ""}`;
  return `<div class="ov-grid">
    ${card("needs", t("pt.needs"), needs)}
    ${card("buy", t("pt.buy"), buy)}
    ${card("plan", t("ov.next"), todos)}
    ${p.prints.length || edit ? card("prints", t("pt.prints"), prints) : ""}
    ${card("plan", t("pl.images"), media)}
    ${p.log?.entries.length ? card("log", t("ov.log"), `${p.log.open.length ? `<a class="badge b-bad lg-openlink" href="${esc(projHash(p, "log"))}">${esc(t("ov.logOpen", { n: p.log.open.length }))}</a>` : ""}<ul class="lg-mini">${p.log.entries.slice(-4).reverse().map((e) => `<li>${logKindBadge(e.kind)}<span class="grow">${esc(e.text)}</span><span class="muted">${esc(e.day.slice(5))}</span></li>`).join("")}</ul>`) : ""}
    ${p.guides.length ? card("guides", t("pt.guides"), `<ul class="ov-list">${p.guides.map((d, i) => `<li><a href="${esc(projHash(p, "guides"))}" data-guidego="${i}">${esc(d.title || d.file)}</a></li>`).join("")}</ul>`) : ""}
    ${p.drawings.length ? card("drawings", t("pt.drawings"), `<ul class="ov-list">${p.drawings.map((d, i) => `<li><a href="${esc(projHash(p, "drawings"))}" data-drawgo="${i}">${esc(d.title || d.file)}</a></li>`).join("")}</ul>`) : ""}
  </div>`;
}

// ---- needs tab
function needsPanel(cur) {
  const why = (w) => t("why." + w);
  const canEdit = LIVE && !cur.example, needMove = canEdit && inFileOrder("needs") && cur.rows.length > 1;
  const rows = sortPairs("needs", cur.rows.map((r, i) => [r, i]), needSortVal).map(([r, ri]) => {
    const coming = r.status !== "OK" && stageOf(r) === "ordered", planned = r.status !== "OK" && stageOf(r) === "planned";
    const notes = [coming && `<a class="badge b-coming" href="${esc(projHash(cur, "buy", "ordered"))}" title="${esc(t("buy.goto"))}">${esc(waitText(r))}</a>`,
      planned && `<a class="badge b-planned" href="${esc(projHash(cur, "buy", "planned"))}" title="${esc(t("buy.goto"))}">${esc(t("buy.planned"))}</a>`,
      buyChip(r, ri), r.unverified && `<span class="badge b-warn">${esc(t("b.unverified"))}</span>`,
      ...r.from.filter((f) => f.in_use).map((f) => `<span class="badge b-info">${esc(t("proj.inuse", { p: f.in_use }))}</span>`), r.note && `<span class="muted">${esc(r.note)}</span>`,
      r.sources?.length && `<button type="button" class="badge b-src" data-needtoggle="${esc(needKey(cur, ri))}" title="${esc(t("src.title"))}">${esc(t("src.count", { n: r.sources.length }) + (r.sources.some((x) => x.kind === "cad") ? " · 3D" : ""))}</button>`].filter(Boolean).join(" ");
    const key = needKey(cur, ri), open = ui.needsOpen.has(key);
    const st = coming ? "COMING" : r.status;
    return `<tr class="need-row" data-needrow="${esc(key)}" data-moverow="needs:${ri}" aria-expanded="${open}"><td class="rn-col">${moveCell("needs", ri, needMove)}</td><td><button type="button" class="need-chev" data-needtoggle="${esc(key)}" aria-expanded="${open}" aria-label="${esc(t("nd.toggle"))}">▸</button><span class="st st-${st}" title="${esc(coming ? t("ov.comingOne") : "")}">${st === "OK" ? "✓" : st === "COMING" ? "➜" : st === "SHORT" ? "◐" : "✕"}</span></td>
      <td><div class="name">${esc(r.need)} ${altToggle(cur, r, ri)}</div></td><td class="nl-col">${neededCell(r, ri, canEdit)}</td><td class="num">${fmtNum(r.qty)} ${esc(unitLabel(r.unit))}</td><td class="num">${fmtNum(r.got)}</td>
      <td class="hide-sm">${r.from.map((f) => `<a href="#" data-open="${esc(f.id)}">${esc(fromLabel(f))}</a>`).join(", ") || "–"}</td><td class="hide-sm">${notes}</td></tr>${open ? needDetail({ ...r, ni: ri, inDrawing: cur.drawings.some((d) => (d.parts || []).some((x) => needIndexOf(cur, x.need) === ri)) }) : ""}${altRow(cur, r, ri, why)}`;
  }).join("");
  const allOpen = cur.rows.length && cur.rows.every((_, i) => ui.needsOpen.has(needKey(cur, i)));
  return `<section class="panel" id="needs-panel"><div class="panel-h"><h2>${esc(t("proj.needsTitle"))}</h2><div style="display:flex;gap:10px;align-items:center">
      ${keepOrderBtn("needs", cur.file)}${cur.rows.length ? `<button type="button" class="btn sm ghost" data-needall="${esc(cur.file)}">${esc(t(allOpen ? "nd.collapseAll" : "nd.expandAll"))}</button>` : ""}
      ${progBar(projStats(cur)).replace('class="prog"', 'class="prog" style="width:110px"')}</div></div>
      ${cur.rows.length ? `<div style="overflow-x:auto"><table class="proj-table"><thead><tr>${tableTh("needs", "num", t("mv.col"), "rn-col")}${tableTh("needs", "status", "", "st-col")}${tableTh("needs", "need", t("proj.need"))}${tableTh("needs", "needed", t("nl.col"), "nl-col")}${tableTh("needs", "qty", t("proj.qty"), "num")}${tableTh("needs", "have", t("proj.have"), "num")}${tableTh("needs", "from", t("proj.from"), "hide-sm")}${tableTh("needs", "notes", t("proj.notes"), "hide-sm")}</tr></thead><tbody>${rows}</tbody></table></div>`
        : `<div class="empty-mini">${esc(t("proj.noNeeds"))}</div>`}</section>`;
}

// Rows split by buy.group, groups in natural order ("Omgång 2" before "Omgång 10"), rows without a group last.
function buyGroupsByLabel(pairs) {
  const m = new Map();
  for (const pr of pairs) { const g = pr[0].buy?.group || null; if (!m.has(g)) m.set(g, []); m.get(g).push(pr); }
  return [...m.entries()].sort(([a], [b]) => (a === null) - (b === null) || String(a).localeCompare(String(b), undefined, { numeric: true }));
}
// ---- purchases tab: what is left to buy, one stage at a time. Explore (the shopping list) → planned
// (picked, can still change) → ordered (waiting for it) → received (added to stock: the row is in stock and leaves).
// Bought in a shop: planned → bought, which is the same as received but skips ordered.
function buyView(p, g) {
  const st = curStage(), pairs = g[st], edit = LIVE && !p.example;
  const all = g.explore.length + g.planned.length + g.ordered.length;
  if (!all) return `<section class="panel"><div class="empty-mini">${esc(t(p.rows.length ? "proj.nothing" : "proj.noNeeds"))}</div></section>`;
  const seg = `<div class="stage-seg" role="tablist" aria-label="${esc(t("pt.buy"))}">${BUY_STAGES.map((k, j) => {
    const rows = g[k].map(([r]) => r), priced = rows.some((r) => r.buy?.price !== undefined);
    return `${j ? `<span class="stage-arrow" aria-hidden="true">→</span>` : ""}<a role="tab" class="stage-btn stage-${k}" href="${esc(projHash(p, "buy", k))}" aria-selected="${k === st}"><span class="stage-name"><span class="ov-dot"></span>${esc(t("buy." + k))}</span><span class="stage-meta"><b>${rows.length}</b>${priced ? ` · ${esc(fmtMoney(sumPrice(rows)))}` : ""}</span></a>`;
  }).join("")}</div>`;
  const sel = st === "planned" && edit ? pairs.filter(([, i]) => ui.buySel.has(altKey(p, i))) : [];
  const grouped = pairs.some(([r]) => r.buy?.group);
  const canMove = edit && !grouped && inFileOrder("shop") && pairs.length > 1;
  const head = `<div class="shop-row shop-head" role="row"><div class="shop-line">${st === "planned" && edit ? `<span class="sel-col"><input type="checkbox" data-buyselall ${sel.length && sel.length === pairs.length ? "checked" : ""} aria-label="${esc(t("buy.selAll"))}"></span>` : ""}${tableTh("shop", "num", t("mv.col"), "rn-col", "span")}${tableTh("shop", "name", t("sh.name"), "grow", "span")}${tableTh("shop", "needed", t("nl.col"), "nl-col", "span")}${tableTh("shop", "note", t("sh.notecol"), "shop-notecol", "span")}${tableTh("shop", "qty", t("sh.qty"), "shop-qty", "span")}${tableTh("shop", "price", t("sh.price"), "shop-price-h", "span")}</div></div>`;
  const rowsHtml = (ps) => sortPairs("shop", ps, shopSortVal).map(([r, i]) => shopRow(p, r, i, canMove)).join("");
  const body = grouped ? buyGroupsByLabel(pairs).map(([label, ps]) => {
    const rows = ps.map(([r]) => r), priced = rows.some((r) => r.buy?.price !== undefined);
    return `<div class="shop-group"><span class="grow">${esc(label ?? t("sh.group.none"))}</span><span class="muted">${rows.length}${priced ? ` · ${esc(fmtMoney(sumPrice(rows)))}` : ""}</span></div>` + rowsHtml(ps);
  }).join("") : rowsHtml(pairs);
  const list = pairs.length ? head + body + shopTotal(pairs.map(([r]) => r))
    : `<div class="empty-mini">${esc(t("buy.none." + st))}</div>`;
  const armed = ui.recvArmed === recvKey(p, st), bn = sel.length || pairs.length;
  const bulk = st === "planned" && edit && pairs.length ? `<button class="btn sm${armed ? " primary armed" : ""}" data-act="receive-all" title="${esc(t("buy.bought.hint"))}">${icon("box")}${esc(t(armed ? "buy.receiveAll.confirm" : sel.length ? "buy.boughtSel" : "buy.boughtAll", { n: bn }))}</button><button class="btn sm primary" data-act="order-sel">${icon("cart")}${esc(sel.length ? t("buy.orderSel", { n: sel.length }) : t("buy.orderAll", { n: pairs.length }))}</button>`
    : st === "ordered" && edit && pairs.length ? `<button class="btn sm primary${armed ? " armed" : ""}" data-act="receive-all" title="${esc(t("buy.receiveAll.hint"))}">${icon("box")}${esc(t(armed ? "buy.receiveAll.confirm" : "buy.receiveAll", { n: pairs.length }))}</button>` : "";
  return `${seg}<section class="panel" id="buy-panel"><div class="panel-h"><div><h2>${esc(t("buy." + st))}</h2><div class="muted" style="font-size:12.5px;margin-top:2px">${esc(t("buy.about." + st))}</div></div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end">${bulk}${pairs.length ? keepOrderBtn("shop", p.file) + `<button class="btn sm" data-act="copy-shop">${icon("copy")}${esc(t("proj.copy"))}</button>` : ""}</div></div>
    <div class="shop">${list}</div></section>`;
}
// ---------------------------------------------------------------- log: the project's logbook
// Read from <folder>/logbok/YYYY-MM.md, the files the cadkit /log skill writes (server: readLog). Entries come
// oldest first; they are shown newest first by default, grouped by day, filtered by kind and a search.
const LOG_KINDS = ["decided", "measured", "problem", "fixed", "done", "bought", "printed", "note"];
const LOG_TONE = { decided: "b-coming", measured: "b-info", problem: "b-bad", fixed: "b-ok", done: "b-ok", bought: "b-planned", printed: "b-planned", note: "" };
const logKindBadge = (k) => `<span class="badge lg-kind ${LOG_TONE[k] ?? ""}">${esc(LOG_KINDS.includes(k) ? t("lg.k." + k) : k)}</span>`;
const logDayLabel = (d) => { const [y, m, dd] = d.split("-").map(Number); if (!y) return d || "–"; return new Date(y, m - 1, dd).toLocaleDateString(lang === "sv" ? "sv-SE" : "en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); };
function logEntryHtml(e, open) {
  return `<li class="lg-e${open ? " lg-isopen" : ""}"><span class="lg-time">${esc(e.time)}</span>${logKindBadge(e.kind)}<div class="lg-body"><div>${esc(e.text)}${e.tag ? ` <span class="lg-tag">${esc(e.tag)}</span>` : ""}${e.after ? ` <span class="muted lg-after">${esc(t("lg.after"))}</span>` : ""}</div>
    ${e.why ? `<div class="lg-sub"><b>${esc(t("lg.why"))}:</b> ${esc(e.why)}</div>` : ""}${e.instead ? `<div class="lg-sub"><b>${esc(t("lg.instead"))}:</b> ${esc(e.instead)}</div>` : ""}</div></li>`;
}
function logListHtml(p) {
  const L = p.log, q = ui.logQ.trim().toLowerCase(), open = new Set(L.open);
  let list = L.entries.map((e, i) => [e, i]).filter(([e]) => (!ui.logKind || e.kind === ui.logKind) && (!q || [e.text, e.why, e.instead, e.tag, e.day].join(" ").toLowerCase().includes(q)));
  const shown = list.length;
  if (!ui.logOldest) list = list.reverse();
  const days = [];
  for (const [e, i] of list) { const last = days[days.length - 1]; if (last && last.day === e.day) last.rows.push([e, i]); else days.push({ day: e.day, rows: [[e, i]] }); }
  const body = days.map((d) => `<div class="lg-day"><h3>${esc(logDayLabel(d.day))}</h3><ul>${d.rows.map(([e, i]) => logEntryHtml(e, open.has(i))).join("")}</ul></div>`).join("");
  return `<div class="muted lg-count">${esc(t("lg.count", { a: shown, b: L.entries.length }))}</div>${body || `<div class="empty-mini">${esc(t("lg.empty"))}</div>`}`;
}
function logPanel(p) {
  const L = p.log ?? { entries: [], open: [] }, edit = LIVE && !p.example;
  const nowDay = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();
  const form = edit && p.folder ? `<form class="lg-add" data-addlog>
      <div class="lg-addrow"><select name="kind" aria-label="${esc(t("lg.kind"))}">${LOG_KINDS.map((k) => `<option value="${k}" ${k === "decided" ? "selected" : ""}>${esc(t("lg.k." + k))}</option>`).join("")}</select>
        <input name="text" placeholder="${esc(t("lg.text.ph"))}" autocomplete="off" required><button class="btn sm primary">${icon("plus")}${esc(t("lg.add"))}</button></div>
      <details><summary>${esc(t("lg.more"))}</summary><div class="lg-more">
        <input name="why" placeholder="${esc(t("lg.why.ph"))}" autocomplete="off"><input name="instead" placeholder="${esc(t("lg.instead.ph"))}" autocomplete="off">
        <label>${esc(t("lg.day"))} <input type="date" name="day" value="${nowDay}" max="${nowDay}"></label><label>${esc(t("lg.time"))} <input type="time" name="time"></label>
        <small class="muted">${esc(t("lg.day.hint"))}</small></div></details></form>` : "";
  const head = `<div class="panel-h"><div style="min-width:0"><h2>${esc(t("lg.title"))}</h2>${L.dir ? `<div class="proj-folder"><code>${esc(L.dir)}</code> <button type="button" class="icon-btn xs" data-copy="${esc(L.dir)}" title="${esc(t("st.copy"))}" aria-label="${esc(t("st.copy"))}">${icon("copy")}</button></div>` : ""}</div></div>`;
  if (!p.folder) return `<section class="panel">${head}<div class="empty-mini">${esc(t("lg.noFolder"))}</div></section>`;
  if (!L.entries.length) return `<section class="panel">${head}${form}<div class="empty-mini">${esc(t("lg.none"))}</div></section>`;
  const counts = Object.fromEntries(LOG_KINDS.map((k) => [k, L.entries.filter((e) => e.kind === k).length]));
  const chips = `<div class="lg-filter"><button type="button" class="chip" data-logkind="" aria-pressed="${!ui.logKind}">${esc(t("lg.all"))} <span class="muted">${L.entries.length}</span></button>${LOG_KINDS.filter((k) => counts[k]).map((k) => `<button type="button" class="chip" data-logkind="${k}" aria-pressed="${ui.logKind === k}">${esc(t("lg.k." + k))} <span class="muted">${counts[k]}</span></button>`).join("")}
    <span class="grow"></span><input type="search" class="lg-q" data-logq value="${esc(ui.logQ)}" placeholder="${esc(t("lg.search"))}" aria-label="${esc(t("lg.search"))}">
    <button type="button" class="btn sm ghost" data-logorder>${esc(t(ui.logOldest ? "lg.oldest" : "lg.newest"))} ⇅</button></div>`;
  const openBox = L.open.length ? `<details class="lg-openbox"><summary title="${esc(t("lg.openHint"))}">${esc(t("lg.open", { n: L.open.length }))}</summary><ul>${L.open.map((i) => L.entries[i]).map((e) => `<li><span class="muted">${esc(e.day)}</span> ${esc(e.text)}</li>`).join("")}</ul></details>` : "";
  return `<section class="panel" id="log-panel">${head}${form}${openBox}${chips}<div id="log-list" class="lg-list">${logListHtml(p)}</div></section>`;
}
async function addLog(p, f) {
  const today = f.day.max, day = f.day.value && f.day.value !== today ? f.day.value : undefined;
  const body = { kind: f.kind.value, text: f.text.value, why: f.why.value, instead: f.instead.value, day, time: f.time.value || undefined };
  try {
    const r = await api("POST", `/api/projects/${encodeURIComponent(p.file)}/log`, body);
    S = normalize(r.state); renderContent(); toast(t("lg.added", { f: r.path.split(/[\\/]/).pop() }));
    $("[data-addlog] [name=text]")?.focus();
  } catch (e) { toast(t("t.error", { e: e.message }), true); }
}

// ---------------------------------------------------------------- guides: pages that explain the project
// A guide is an HTML file the project points at (e.g. electronics/guide.html), often interactive. The server
// serves it with a CSP sandbox policy (an opaque origin): its scripts run, but it has no access to the app,
// the API or the network. (No sandbox attribute on the frame: some Chromium hosts leave such frames blank.)
const curGuide = (p) => Math.min(ui.guideTab.get(p.file) ?? 0, Math.max(0, p.guides.length - 1));
function guidesPanel(p) {
  const edit = LIVE && !p.example;
  const i = curGuide(p), d = p.guides[i], armed = ui.guideArmed === p.file + "#" + i;
  const addForm = edit ? `<form class="plan-add draw-add" data-addguide><input name="title" placeholder="${esc(t("gd.title.ph"))}" autocomplete="off" style="max-width:30%">
      <input name="file" class="mono" placeholder="${esc(t("gd.file.ph"))}" autocomplete="off" spellcheck="false"><button class="btn sm">${icon("plus")}${esc(t("gd.add"))}</button></form>` : "";
  if (!d) return `<section class="panel full"><div class="panel-h"><h2>${esc(t("gd.title"))}</h2></div><div class="empty-mini">${esc(t("gd.none"))}</div>${addForm}</section>`;
  const src = `/guides/${encodeURIComponent(p.file)}/${i}`;
  const tabs = p.guides.length > 1 ? `<div class="draw-tabs">${p.guides.map((x, j) => `<button type="button" class="chip" data-guidetab="${j}" aria-pressed="${j === i}">${esc(x.title)}</button>`).join("")}</div>` : "";
  return `<section class="panel full guides"><div class="panel-h"><h2>${esc(d.title || t("gd.title"))}</h2>
      <div class="draw-tools">
        ${LIVE ? `<a class="btn sm ghost" href="${esc(src)}" target="_blank" rel="noopener">${esc(t("gd.newTab"))} ↗</a>
        <button type="button" class="icon-btn" data-guidereload title="${esc(t("gd.reload"))}" aria-label="${esc(t("gd.reload"))}">↻</button>` : ""}
        ${edit ? `<button type="button" class="btn sm danger ${armed ? "armed" : ""}" data-guideremove="${i}">${esc(t(armed ? "pl.confirm" : "gd.remove"))}</button>` : ""}
      </div></div>
    ${tabs}
    ${LIVE ? `<iframe class="guide-frame" src="${esc(src)}${ui.guideNonce ? "?r=" + ui.guideNonce : ""}" referrerpolicy="no-referrer" title="${esc(d.title)}"></iframe>` : `<div class="empty-mini">${esc(t("gd.liveOnly"))}</div>`}
    <div class="draw-foot"><code>${esc(d.file)}</code></div>
    ${addForm}</section>`;
}

// ---------------------------------------------------------------- drawings: clickable schematics and layouts
// A drawing is an SVG file the project points at (e.g. electronics/schema.svg in the CAD folder). Labels
// in it are linked to needs (drawing.parts: [{ label, need }]); the page frames each linked component in
// the colour of its stock status, and a click jumps to the need. SVGs are sanitized before they are shown.
const drawingCache = new Map(); // "file#i" -> { svg?: string, error?: string, loading?: true }
const drawKey = (p, i) => p.file + "#" + i;
function needIndexOf(p, ref) {
  if (typeof ref === "number" || /^\d+$/.test(String(ref))) { const i = Number(ref) - 1; return p.rows[i] ? i : -1; }
  const r = String(ref ?? "").toLowerCase();
  const exact = p.rows.findIndex((x) => x.need.toLowerCase() === r);
  if (exact >= 0) return exact;
  const hits = p.rows.map((x, i) => [x, i]).filter(([x]) => x.need.toLowerCase().includes(r));
  return hits.length === 1 ? hits[0][1] : -1;
}
const curDrawing = (p) => Math.min(ui.drawingTab.get(p.file) ?? 0, Math.max(0, p.drawings.length - 1));

function drawingsPanel(p) {
  const edit = LIVE && !p.example;
  if (!p.drawings.length && !edit) return "";
  const i = curDrawing(p), d = p.drawings[i], key = drawKey(p, i);
  const mapping = ui.drawMap === key, zoom = ui.drawZoom.get(key) ?? 1;
  const linked = (d?.parts || []).filter((x) => needIndexOf(p, x.need) >= 0).length;
  const tabs = p.drawings.length > 1 ? `<div class="draw-tabs">${p.drawings.map((x, j) => `<button type="button" class="chip" data-drawtab="${j}" aria-pressed="${j === i}">${esc(x.title)}</button>`).join("")}</div>` : "";
  const addForm = edit ? `<form class="plan-add draw-add" data-adddrawing><input name="title" placeholder="${esc(t("dr.title.ph"))}" autocomplete="off" style="max-width:30%">
      <input name="file" class="mono" placeholder="${esc(t("dr.file.ph"))}" autocomplete="off" spellcheck="false"><button class="btn sm">${icon("plus")}${esc(t("dr.add"))}</button></form>` : "";
  if (!d) return `<section class="panel full"><div class="panel-h"><h2>${esc(t("dr.title"))}</h2></div><div class="empty-mini">${esc(t("dr.none"))}</div>${addForm}</section>`;
  return `<section class="panel full drawings" id="drawings-panel"><div class="panel-h"><h2>${esc(t("dr.title"))}</h2>
      <div class="draw-tools">
        <span class="draw-legend"><i class="lg-OK"></i>${esc(t("dr.have"))}<i class="lg-SHORT"></i>${esc(t("dr.short"))}<i class="lg-MISSING"></i>${esc(t("dr.missing"))}</span>
        <div class="seg"><button type="button" data-drawzoom="-1" aria-label="${esc(t("dr.zoomOut"))}">−</button><button type="button" data-drawzoom="0">${Math.round(zoom * 100)} %</button><button type="button" data-drawzoom="1" aria-label="${esc(t("dr.zoomIn"))}">+</button></div>
        <button type="button" class="icon-btn" data-drawreload title="${esc(t("dr.reload"))}" aria-label="${esc(t("dr.reload"))}">↻</button>
        ${edit ? `<button type="button" class="btn sm ${mapping ? "primary" : ""}" data-drawmap="${esc(key)}" title="${esc(t("dr.map.hint"))}">${esc(t(mapping ? "dr.map.done" : "dr.map"))}</button>
          <button type="button" class="btn sm danger ${ui.drawArmed === key ? "armed" : ""}" data-drawremove="${i}">${esc(t(ui.drawArmed === key ? "pl.confirm" : "dr.remove"))}</button>` : ""}
      </div></div>
    ${tabs}
    ${mapping ? `<div class="draw-hint">${esc(t("dr.map.how"))}</div>` : ""}
    <div class="draw-stage ${mapping ? "mapping" : ""}" data-drawstage="${esc(key)}"><div class="draw-canvas" style="width:${zoom * 100}%"></div><div class="draw-tip" hidden></div></div>
    <div class="draw-foot"><code>${esc(d.file)}</code><span class="muted">${esc(t("dr.linked", { n: linked, m: (d.parts || []).length }))}</span></div>
    ${addForm}</section>`;
}

// Keep only drawing markup: no scripts, event handlers, outside links or embedded documents.
function sanitizeSvg(text) {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const svg = doc.documentElement;
  if (svg.nodeName !== "svg" || doc.querySelector("parsererror")) throw new Error(t("dr.bad"));
  const bad = new Set(["script", "foreignobject", "iframe", "object", "embed", "audio", "video", "animate", "set", "animatemotion", "animatetransform"]);
  for (const el of [...svg.querySelectorAll("*")]) {
    if (bad.has(el.nodeName.toLowerCase())) { el.remove(); continue; }
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase(), v = a.value.trim().toLowerCase();
      if (n.startsWith("on")) el.removeAttribute(a.name);
      else if ((n === "href" || n === "xlink:href") && !v.startsWith("#") && !v.startsWith("data:image/")) el.removeAttribute(a.name);
      else if (n === "style" && /url\s*\(\s*['"]?(?!#)/.test(v)) el.removeAttribute(a.name);
    }
  }
  return document.importNode(svg, true);
}

function mountDrawings() {
  for (const stage of document.querySelectorAll("[data-drawstage]")) {
    const key = stage.dataset.drawstage, [file, idx] = [key.slice(0, key.lastIndexOf("#")), key.slice(key.lastIndexOf("#") + 1)];
    const c = drawingCache.get(key);
    const canvas = stage.querySelector(".draw-canvas");
    if (!c) {
      canvas.innerHTML = `<div class="empty-mini">${esc(t("dr.loading"))}</div>`;
      if (!LIVE) { canvas.innerHTML = `<div class="empty-mini">${esc(t("dr.liveOnly"))}</div>`; continue; }
      drawingCache.set(key, { loading: true });
      fetch(`/api/projects/${encodeURIComponent(file)}/drawings/${idx}`).then(async (r) => {
        const text = await r.text();
        if (!r.ok) throw new Error((() => { try { return JSON.parse(text).error; } catch { return r.statusText; } })());
        drawingCache.set(key, { svg: text });
      }).catch((e) => drawingCache.set(key, { error: e.message })).finally(() => { if (route.page === "projects") renderContent(); });
      continue;
    }
    if (c.loading) { canvas.innerHTML = `<div class="empty-mini">${esc(t("dr.loading"))}</div>`; continue; }
    if (c.error) { canvas.innerHTML = `<div class="form-err">${esc(c.error)}</div>`; continue; }
    let svg;
    try { svg = sanitizeSvg(c.svg); } catch (e) { canvas.innerHTML = `<div class="form-err">${esc(e.message)}</div>`; continue; }
    svg.removeAttribute("width"); svg.removeAttribute("height");
    canvas.replaceChildren(svg);
    decorateDrawing(stage, svg, file, Number(idx));
  }
}

// Frame every linked component, coloured by the need's status; in mapping mode, make every label clickable.
function decorateDrawing(stage, svg, file, idx) {
  const p = S.projects.find((x) => x.file === file); if (!p) return;
  const d = p.drawings[idx]; if (!d) return;
  const NS = "http://www.w3.org/2000/svg";
  const layer = document.createElementNS(NS, "g"); layer.setAttribute("class", "draw-overlay"); svg.appendChild(layer);
  const shapes = [...svg.querySelectorAll("rect, circle, ellipse, polygon, path")].map((el) => ({ el, b: el.getBBox() }))
    .filter(({ b }) => b.width > 4 && b.height > 4 && b.width * b.height < (svg.viewBox.baseVal?.width || 1e9) * (svg.viewBox.baseVal?.height || 1e9) * 0.25);
  const texts = [...svg.querySelectorAll("text")];
  // The component a label names: the smallest closed shape around the label, else the label itself.
  // A shape far bigger than its label is a grouping frame (e.g. "× 12 channels"), not the component.
  const frameOf = (el) => {
    const b = el.getBBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    if (el.nodeName !== "text") return b;
    const limit = Math.max(b.width * b.height, 200) * 40;
    const around = shapes.filter(({ b: s }) => cx >= s.x && cx <= s.x + s.width && cy >= s.y && cy <= s.y + s.height && s.width * s.height <= limit)
      .sort((a, z) => a.b.width * a.b.height - z.b.width * z.b.height)[0];
    if (!around) return b;
    const s = around.b, x = Math.min(s.x, b.x), y = Math.min(s.y, b.y);
    return { x, y, width: Math.max(s.x + s.width, b.x + b.width) - x, height: Math.max(s.y + s.height, b.y + b.height) - y };
  };
  const box = (b, cls, data) => {
    const r = document.createElementNS(NS, "rect"), pad = 4;
    r.setAttribute("x", b.x - pad); r.setAttribute("y", b.y - pad); r.setAttribute("width", b.width + 2 * pad); r.setAttribute("height", b.height + 2 * pad);
    r.setAttribute("rx", 6); r.setAttribute("class", cls);
    for (const [k, v] of Object.entries(data)) r.dataset[k] = v;
    layer.appendChild(r); return r;
  };
  const elementsFor = (label) => {
    const l = String(label).toLowerCase();
    const tagged = [...svg.querySelectorAll("[data-part]")].filter((e) => e.dataset.part.toLowerCase() === l);
    return tagged.length ? tagged : texts.filter((e) => e.textContent.toLowerCase().includes(l));
  };
  const flash = ui.drawFlash; ui.drawFlash = null;
  for (const part of d.parts || []) {
    const ni = needIndexOf(p, part.need); if (ni < 0) continue;
    const r = p.rows[ni];
    for (const el of elementsFor(part.label)) {
      const o = box(frameOf(el), `draw-part st-${r.status}${flash === ni ? " flash" : ""}`, { need: ni, label: part.label });
      if (flash === ni) setTimeout(() => o.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
    }
  }
  if (ui.drawMap === drawKey(p, idx)) {
    const mapped = new Set((d.parts || []).map((x) => x.label.toLowerCase()));
    for (const el of texts) {
      const txt = el.textContent.trim(); if (!txt || mapped.has(txt.toLowerCase())) continue;
      box(el.getBBox(), "draw-label", { label: txt });
    }
  }
  // hover tooltip
  const tip = stage.querySelector(".draw-tip");
  layer.addEventListener("mousemove", (e) => {
    const o = e.target.closest?.(".draw-part, .draw-label"); if (!o) { tip.hidden = true; return; }
    const sb = stage.getBoundingClientRect();
    if (o.dataset.need !== undefined) {
      const r = p.rows[Number(o.dataset.need)];
      tip.innerHTML = `<b>${esc(r.need)}</b><span class="st st-${r.status}">${fmtNum(r.got)} / ${fmtNum(r.qty)} ${esc(unitLabel(r.unit))}</span>${r.purpose ? `<p>${esc(r.purpose)}</p>` : ""}<small>${esc(t(ui.drawMap ? "dr.tip.unmap" : "dr.tip.go"))}</small>`;
    } else tip.innerHTML = `<b>${esc(o.dataset.label)}</b><small>${esc(t("dr.tip.map"))}</small>`;
    tip.hidden = false;
    tip.style.left = Math.min(e.clientX - sb.left + 14, sb.width - 280) + "px"; tip.style.top = (e.clientY - sb.top + stage.scrollTop + 14) + "px";
  });
  layer.addEventListener("mouseleave", () => (tip.hidden = true));
}

// Link a label to a need (mapping mode): a small menu of the project's needs.
function openPartMenu(p, idx, label, anchor) {
  document.querySelector(".part-menu")?.remove();
  const d = p.drawings[idx], cur = (d.parts || []).find((x) => x.label.toLowerCase() === label.toLowerCase());
  const menu = document.createElement("div");
  menu.className = "part-menu";
  menu.innerHTML = `<div class="pm-h">${esc(t("dr.map.for", { label }))}</div>
    <select size="8">${p.rows.map((r, i) => `<option value="${i + 1}" ${cur && needIndexOf(p, cur.need) === i ? "selected" : ""}>${i + 1}. ${esc(r.need)}</option>`).join("")}</select>
    <div class="pm-f">${cur ? `<button type="button" class="btn sm danger" data-pm="unmap">${esc(t("dr.unmap"))}</button>` : ""}<span class="spacer"></span>
      <button type="button" class="btn sm" data-pm="cancel">${esc(t("d.cancel"))}</button><button type="button" class="btn sm primary" data-pm="ok">${esc(t("dr.link"))}</button></div>`;
  document.body.appendChild(menu);
  const a = anchor.getBoundingClientRect();
  menu.style.left = Math.min(a.left, innerWidth - 340) + "px"; menu.style.top = Math.min(a.bottom + 6, innerHeight - 280) + "px";
  menu.querySelector("select").focus();
  menu.addEventListener("click", (e) => {
    const act = e.target.closest("[data-pm]")?.dataset.pm; if (!act) return;
    const others = (d.parts || []).filter((x) => x.label.toLowerCase() !== label.toLowerCase());
    if (act === "ok") { const v = Number(menu.querySelector("select").value); if (v) savePlan(p, { drawings: p.drawings.map((x, j) => (j === idx ? { ...x, parts: [...others, { label, need: v }] } : x)) }); }
    if (act === "unmap") savePlan(p, { drawings: p.drawings.map((x, j) => (j === idx ? { ...x, parts: others } : x)) });
    menu.remove();
  });
}

// From a need row: show it in the drawing.
function showNeedInDrawing(p, ni) {
  const i = p.drawings.findIndex((d) => (d.parts || []).some((x) => needIndexOf(p, x.need) === ni));
  if (i < 0) return;
  ui.drawingTab.set(p.file, i); ui.drawFlash = ni; go(projHash(p, "drawings"));
}
// Go to another tab of the project, then point at a row there (after the page is drawn).
function flashAfter(sel) {
  setTimeout(() => {
    const row = document.querySelector(sel);
    if (row) { row.scrollIntoView({ block: "center", behavior: "smooth" }); row.classList.add("flash"); setTimeout(() => row.classList.remove("flash"), 2200); }
  }, 60);
}
// From the drawing: open the need's row and point at it.
function goToNeed(p, ni) {
  ui.needsOpen.add(needKey(p, ni)); go(projHash(p, "needs"));
  flashAfter(`tr[data-needrow="${CSS.escape(needKey(p, ni))}"]`);
}

// A need that is still to buy and has a shopping note gets a small cart chip in the needs table: a
// short preview of the note (links shown as their shop's domain). Hovering or focusing it shows the
// whole note with live links; clicking it jumps to the row in the shopping list.
function buyChip(r, ri) {
  const note = r.buy?.note?.trim();
  if (!note || r.status === "OK") return "";
  const first = note.split(/\r?\n/).find((l) => l.trim()) || "";
  const short = first.replace(/https?:\/\/(?:www\.)?([^/\s]+)\S*/gi, "$1").trim();
  const prev = short.length > 26 ? short.slice(0, 25).trimEnd() + "…" : short;
  return `<button type="button" class="buy-chip" data-buypeek="${ri}" aria-label="${esc(t("sh.peek") + ": " + note)}">${icon("cart")}<span>${esc(prev)}</span></button>`;
}
let buyPop = null, buyPopTimer = 0;
function showBuyPop(chip) {
  const p = S.projects.find((x) => x.file === route.project) || S.projects[0], r = p?.rows[Number(chip.dataset.buypeek)];
  if (!r?.buy?.note) return;
  clearTimeout(buyPopTimer);
  if (!buyPop) {
    buyPop = document.createElement("div"); buyPop.className = "buy-pop"; buyPop.setAttribute("role", "tooltip");
    buyPop.addEventListener("mouseenter", () => clearTimeout(buyPopTimer));
    buyPop.addEventListener("mouseleave", hideBuyPop);
    document.body.appendChild(buyPop);
  }
  buyPop.innerHTML = `<div class="buy-pop-h">${icon("cart")}${esc(t("sh.note"))}</div><div class="buy-pop-b">${linkify(r.buy.note)}</div><div class="buy-pop-f">${esc(t("sh.peek.go"))}</div>`;
  buyPop.hidden = false;
  const b = chip.getBoundingClientRect(), w = Math.min(360, innerWidth - 16);
  buyPop.style.width = w + "px";
  buyPop.style.left = Math.max(8, Math.min(b.right - w, innerWidth - w - 8)) + "px";
  const h = buyPop.offsetHeight, below = b.bottom + 6 + h < innerHeight;
  buyPop.style.top = (below ? b.bottom + 6 : Math.max(8, b.top - 6 - h)) + "px";
}
function hideBuyPop(now) {
  clearTimeout(buyPopTimer);
  const go = () => { if (buyPop) buyPop.hidden = true; };
  if (now === true) go(); else buyPopTimer = setTimeout(go, 180);
}
function goToShopRow(i) {
  hideBuyPop(true);
  const p = curProj(); if (!p || !p.rows[i]) return;
  ui.shopOpen.add(altKey(p, Number(i))); go(projHash(p, "buy", stageOf(p.rows[i])));
  flashAfter(`[data-shoprow="${i}"]`);
}
document.addEventListener("mouseover", (e) => { const c = e.target.closest?.("[data-buypeek]"); if (c) showBuyPop(c); });
document.addEventListener("mouseout", (e) => { const c = e.target.closest?.("[data-buypeek]"); if (c && !c.contains(e.relatedTarget)) hideBuyPop(); });
document.addEventListener("focusin", (e) => { const c = e.target.closest?.("[data-buypeek]"); if (c) showBuyPop(c); else if (!buyPop?.contains(e.target)) hideBuyPop(true); });
addEventListener("scroll", () => hideBuyPop(true), true);

// ---------------------------------------------------------------- printed parts
function printsPanel(p) {
  const edit = LIVE && !p.example;
  if (!p.prints.length && !edit) return "";
  const parts = p.prints.reduce((a, x) => a + x.qty, 0), done = p.prints.reduce((a, x) => a + Math.min(x.done, x.qty), 0);
  const gLeft = p.prints.reduce((a, x) => a + (x.g ?? 0) * (x.qty - x.done), 0), gAll = p.prints.reduce((a, x) => a + (x.g ?? 0) * x.qty, 0);
  const filter = ui.printFilter.get(p.file) ?? "left";
  const shown = sortPairs("prints", p.prints.map((x, i) => [x, i]).filter(([x]) => filter === "all" || (filter === "left" ? x.done < x.qty : x.done >= x.qty)), printSortVal);
  const canMove = edit && inFileOrder("prints") && p.prints.length > 1;
  const rows = shown.map(([x, i]) => `<tr class="${x.done >= x.qty ? "pr-done" : ""}" data-moverow="prints:${i}">
      <td class="rn-col">${moveCell("prints", i, canMove)}</td>
      <td><span class="pr-name">${x.done >= x.qty ? "✓ " : ""}${esc(x.part)}</span>${x.note ? `<div class="muted" style="font-size:12px">${esc(x.note)}</div>` : ""}</td>
      <td class="hide-sm muted">${esc(x.size ?? "")}</td>
      <td class="num hide-sm">${x.g != null ? fmtNum(x.g) + " g" : "–"}</td>
      <td class="num"><div class="pr-step">${edit ? `<button type="button" class="icon-btn xs" data-printstep="${i}" data-d="-1" aria-label="${esc(t("a.dec"))}" ${x.done ? "" : "disabled"}>${icon("minus")}</button>` : ""}
        <b>${x.done}</b><span class="muted"> / ${x.qty}</span>
        ${edit ? `<button type="button" class="icon-btn xs" data-printstep="${i}" data-d="1" aria-label="${esc(t("a.inc"))}" ${x.done < x.qty ? "" : "disabled"}>${icon("plus")}</button>` : ""}</div></td>
      <td class="num hide-sm">${x.g != null ? fmtNum(x.g * (x.qty - x.done)) + " g" : "–"}</td>
      <td class="pr-x">${edit ? `<button type="button" class="icon-btn xs" data-printrm="${i}" aria-label="${esc(t("pl.remove"))}" title="${esc(t("pl.remove"))}">${icon("x")}</button>` : ""}</td></tr>`).join("");
  const chips = ["left", "done", "all"].map((k) => `<button type="button" class="chip" data-printfilter="${k}" aria-pressed="${filter === k}">${esc(t("pr.f." + k))}</button>`).join("");
  return `<section class="panel full prints"><div class="panel-h"><div><h2>${esc(t("pr.title"))}</h2>
      ${p.prints.length ? `<div class="muted" style="font-size:12.5px;margin-top:2px">${esc(t("pr.summary", { a: done, b: parts, g: fmtNum(Math.round(gLeft)), all: fmtNum(Math.round(gAll)) }))}</div>` : ""}</div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end">
        ${p.prints.length ? `<div class="prog" style="width:140px"><i class="p-ok" style="width:${parts ? (done / parts) * 100 : 0}%"></i></div>` : ""}
        ${p.prints.length ? keepOrderBtn("prints", p.file) : ""}${edit && p.print_report ? `<button type="button" class="btn sm" data-printimport title="${esc(p.print_report)}">${esc(t("pr.reimport"))}</button>` : ""}</div></div>
    ${p.prints.length ? `<div class="toolbar" style="padding:10px 16px 0">${chips}</div>
      <div style="overflow-x:auto"><table class="pr-table"><thead><tr>${tableTh("prints", "num", t("mv.col"), "rn-col")}${tableTh("prints", "part", t("pr.part"))}${tableTh("prints", "size", t("pr.size"), "hide-sm")}${tableTh("prints", "each", t("pr.each"), "num hide-sm")}${tableTh("prints", "printed", t("pr.printed"), "num")}${tableTh("prints", "left", t("pr.left"), "num hide-sm")}<th></th></tr></thead>
      <tbody>${rows || `<tr><td colspan="7" class="muted">${esc(t(filter === "left" ? "pr.allDone" : "pr.noneDone"))}</td></tr>`}</tbody></table></div>` : `<div class="empty-mini">${esc(t("pr.none"))}</div>`}
    ${edit ? `<form class="plan-add" data-printimportform><input name="report" class="mono" value="${esc(p.print_report ?? "")}" placeholder="${esc(t("pr.report.ph"))}" spellcheck="false"><button class="btn sm">${esc(t("pr.import"))}</button></form>
      <form class="plan-add" data-addprint><input name="part" placeholder="${esc(t("pr.part"))}" autocomplete="off"><input name="qty" type="number" min="1" value="1" style="max-width:80px" aria-label="${esc(t("f.qty"))}"><input name="g" type="number" min="0" step="any" placeholder="g" style="max-width:90px" aria-label="${esc(t("pr.each"))}"><button class="btn sm">${icon("plus")}${esc(t("pl.add"))}</button></form>` : ""}
  </section>`;
}

// A need's details, shown when its row is expanded: what it is for, what counts as a match, what in
// stock covers it and where to buy it.
const needKey = (p, i) => p.file + "#" + i;
const SOURCE_KINDS = ["product", "datasheet", "dims", "cad", "other"];
const isHttp = (u) => /^https?:\/\/\S+$/i.test(u || "");
const srcKind = (k) => t("src." + (SOURCE_KINDS.includes(k) ? k : "other"));
// The sources of a need, one line each in a fixed order: what kind it is, the link or file, what it gave.
function sourceList(list) {
  const at = (x) => { const i = SOURCE_KINDS.indexOf(x.kind); return i < 0 ? 9 : i; };
  return `<ul class="src-list">${[...list].sort((a, b) => at(a) - at(b)).map((x) => {
    const name = x.title || x.url || x.file || "";
    const main = isHttp(x.url) ? (x.title ? `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer" title="${esc(x.url)}">${esc(x.title)}</a>` : linkify(x.url)) : esc(name);
    return `<li><span class="src-kind src-${esc(SOURCE_KINDS.includes(x.kind) ? x.kind : "other")}">${esc(srcKind(x.kind))}</span><div>${main}${x.file && name !== x.file ? ` <code>${esc(x.file)}</code>` : ""}${x.read ? ` <span class="muted">· ${esc(t("src.read", { d: x.read }))}</span>` : ""}${x.note ? `<div class="muted">${linkify(x.note)}</div>` : ""}</div></li>`;
  }).join("")}</ul>`;
}
function needDetail(r) {
  const m = r.match || {}, file = guessFile(m);
  const crit = r.id
    ? [`${t("nd.item")}: ${fromLabel({ id: r.id })}`]
    : [m.file && `${t("f.section")}: ${fileLabel(m.file)}`, m.category && `${t("f.category")}: ${catLabel(m.category, file)}`,
      m.material && `${t("f.material")}: ${m.material}`, m.color && `${t("f.color")}: ${colorLabel(m.color)}`, m.finish && `${t("f.finish")}: ${finishLabel(m.finish)}`,
      m.brand && `${t("f.brand")}: ${m.brand}`, m.tags?.length && `${t("pe.tags")}: ${m.tags.join(", ")}`,
      ...Object.entries(m.specs || {}).map(([k, v]) => `${specLabel(k)}: ${v}`), m.text && `${t("pe.text")}: “${m.text}”`].filter(Boolean);
  const from = r.from.map((f) => `<a href="#" data-open="${esc(f.id)}">${esc(fromLabel(f))}</a> <span class="muted">× ${fmtNum(f.take)}</span>`).join("<br>");
  const buy = r.buy?.note ? `<div class="nd-note">${linkify(r.buy.note)}</div>` : "";
  const item = (label, html) => `<div class="nd-item"><div class="nd-label">${esc(label)}</div><div>${html}</div></div>`;
  return `<tr class="need-detail"><td colspan="2"></td><td colspan="6"><div class="nd-grid">
    <div class="nd-purpose">${item(t("nd.purpose"), r.purpose ? esc(r.purpose) : `<span class="muted">${esc(t("nd.nopurpose"))}</span>`)}</div>
    <div class="nd-purpose">${item(t("src.title"), r.sources?.length ? sourceList(r.sources) : `<span class="muted">${esc(t("src.none"))}</span>`)}</div>
    ${r.note ? item(t("nd.note"), esc(r.note)) : ""}
    ${item(t("nd.matches"), crit.length ? crit.map((c) => `<span class="nd-chip">${esc(c)}</span>`).join(" ") : "–")}
    ${item(t("nd.from"), from || `<span class="muted">${esc(t("nd.none"))}</span>`)}
    ${buy ? item(t("sh.note"), buy) : ""}
    ${r.inDrawing ? `<div class="nd-item"><button type="button" class="btn sm" data-showindrawing="${r.ni}">${esc(t("dr.show"))}</button></div>` : ""}
  </div></td></tr>`;
}

// ---------------------------------------------------------------- project planning
const PROJECT_STATUSES = ["idea", "planning", "building", "done", "paused"];
const statusBadge = (s) => `<span class="badge ps ps-${esc(s)}">${esc(t("ps." + s))}</span>`;
const imgSrc = (img) => (LIVE ? "/projects/" : "projects/") + img.file;
function statusControl(p) {
  if (!LIVE || p.example) return p.status ? statusBadge(p.status) : "";
  return `<select class="status-select ps-${esc(p.status || "none")}" data-status aria-label="${esc(t("ps.label"))}">
    <option value="">${esc(t("ps.none"))}</option>${PROJECT_STATUSES.map((s) => `<option value="${s}" ${p.status === s ? "selected" : ""}>${esc(t("ps." + s))}</option>`).join("")}</select>`;
}
const todoGroupOpen = (p, g) => ui.todoFold.get(p.file + "\n" + g) ?? p.todos.some((x) => (x.group || "") === g && !x.done);
function planPanels(p) {
  const edit = LIVE && !p.example;
  const done = p.todos.filter((x) => x.done).length;
  // Open tasks first; finished ones fold away under "Show done (n)" so a long list stays short.
  const todoLi = (x, i) => `<li class="${x.done ? "done" : ""}" data-moverow="todos:${i}">${moveCell("todos", i, edit && p.todos.length > 1)}<label><input type="checkbox" data-todo="${i}" ${x.done ? "checked" : ""} ${edit ? "" : "disabled"}><span>${esc(x.text)}</span></label>
    ${edit ? `<button class="icon-btn xs" data-rmtodo="${i}" aria-label="${esc(t("pl.remove"))}" title="${esc(t("pl.remove"))}">${icon("x")}</button>` : ""}</li>`;
  const indexed = p.todos.map((x, i) => [x, i]);
  const showDone = ui.showDone.has(p.file);
  // With headings, finished tasks stay in their place and a heading folds; it starts folded once all of it is done.
  const groups = [...new Set(p.todos.map((x) => x.group || ""))], grouped = groups.some(Boolean);
  const todos = grouped ? groups.map((g) => {
    const rows = indexed.filter(([x]) => (x.group || "") === g), d = rows.filter(([x]) => x.done).length, open = todoGroupOpen(p, g);
    return `<li class="todo-group"><button type="button" data-todofold="${esc(g)}" aria-expanded="${open}"><span class="chev">▸</span><b>${esc(g || t("pl.noGroup"))}</b><span class="muted">${d}/${rows.length}</span></button></li>${open ? rows.map(([x, i]) => todoLi(x, i)).join("") : ""}`;
  }).join("") : indexed.filter(([x]) => !x.done).map(([x, i]) => todoLi(x, i)).join("")
    + (done ? `<li class="todo-more"><button type="button" class="btn ghost sm" data-donetoggle="${esc(p.file)}" aria-expanded="${showDone}">${esc(showDone ? t("pl.hideDone") : t("pl.showDone", { n: done }))}<span class="chev">▾</span></button></li>` : "")
    + (showDone ? indexed.filter(([x]) => x.done).map(([x, i]) => todoLi(x, i)).join("") : "");
  const pics = p.images.map((img, i) => `<figure data-moverow="images:${i}" data-moveaxis="x">${edit && p.images.length > 1 ? `<button type="button" class="grip fig-grip" draggable="true" data-grip="images:${i}" title="${esc(t("mv.hint"))}" aria-label="${esc(t("mv.handle", { n: i + 1 }))}">${icon("grip")}</button>` : ""}<button type="button" data-img="${i}" aria-label="${esc(img.caption || t("pl.images"))}"><img src="${esc(imgSrc(img))}" alt="${esc(img.caption || "")}" loading="lazy"></button>${img.caption ? `<figcaption>${esc(img.caption)}</figcaption>` : ""}</figure>`).join("");
  return `<div class="plan-grid">
    <section class="panel"><div class="panel-h"><h2>${esc(t("pl.todo"))}</h2>${p.todos.length ? `<span class="muted">${done}/${p.todos.length}</span>` : ""}</div>
      ${p.todos.length ? `<div class="prog todo-prog"><i style="width:${(done / p.todos.length) * 100}%"></i></div>` : ""}
      ${todos ? `<ul class="todo${grouped ? " grouped" : ""}">${todos}</ul>` : `<div class="empty-mini">${esc(t("pl.todo.none"))}</div>`}
      ${edit ? `<form class="plan-add" data-addtodo><input name="text" placeholder="${esc(t("pl.todo.ph"))}" autocomplete="off"><input name="group" class="todo-group-in" list="todo-groups" placeholder="${esc(t("pl.group"))}" aria-label="${esc(t("pl.group"))}" autocomplete="off"><datalist id="todo-groups">${groups.filter(Boolean).map((g) => `<option value="${esc(g)}"></option>`).join("")}</datalist><button class="btn sm">${icon("plus")}${esc(t("pl.add"))}</button></form>` : ""}</section>
  </div>
  <section class="panel full gallery-panel" ${edit ? "data-drop" : ""}><div class="panel-h"><h2>${esc(t("pl.images"))}</h2>
    ${edit ? `<label class="btn sm">${icon("plus")}${esc(t("pl.images.add"))}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden data-upload></label>` : p.images.length ? `<span class="muted">${p.images.length}</span>` : ""}</div>
    ${pics ? `<div class="gallery">${pics}</div>` : `<div class="empty-mini">${esc(edit ? t("pl.images.none") : t("pl.images.empty"))}</div>`}</section>`;
}
function lightboxHtml(p, i) {
  const img = p.images[i]; if (!img) return "";
  const edit = LIVE && !p.example, n = p.images.length;
  return `<div class="lightbox" data-lb role="dialog" aria-modal="true" aria-label="${esc(t("pl.images"))}">
    <div class="lb-top"><span>${i + 1} / ${n}</span><span class="spacer"></span>
      ${edit ? `<button class="btn sm danger ${ui.lbArmed ? "armed" : ""}" data-lbdel>${esc(ui.lbArmed ? t("pl.confirm") : t("pl.delete"))}</button>` : ""}
      <button class="icon-btn" data-lbclose aria-label="${esc(t("d.close"))}">${icon("x")}</button></div>
    <div class="lb-stage">${n > 1 ? `<button class="lb-nav" data-lbgo="-1" aria-label="${esc(t("pl.prev"))}">‹</button>` : ""}
      <img src="${esc(imgSrc(img))}" alt="${esc(img.caption || "")}">
      ${n > 1 ? `<button class="lb-nav" data-lbgo="1" aria-label="${esc(t("pl.next"))}">›</button>` : ""}</div>
    <div class="lb-cap">${edit ? `<input data-caption value="${esc(img.caption || "")}" placeholder="${esc(t("pl.caption.ph"))}" aria-label="${esc(t("pl.caption"))}">` : esc(img.caption || "")}</div></div>`;
}
function renderLightbox() {
  document.querySelector(".lightbox")?.remove();
  const p = curProj();
  if (ui.lightbox == null || !p || !p.images[ui.lightbox]) { ui.lightbox = null; return; }
  document.body.insertAdjacentHTML("beforeend", lightboxHtml(p, ui.lightbox));
}
const curProj = () => route.page === "projects" ? (S.projects.find((x) => x.file === route.project) || S.projects[0]) : null;

// Save planning fields; the server keeps needs as they are and refuses if the file changed meanwhile.
async function savePlan(p, patch) {
  try {
    const r = await api("PUT", "/api/projects/" + encodeURIComponent(p.file), { project: { name: p.name, notes: p.notes, needs: p.needs, ...patch }, expect: p.version });
    S = normalize(r.state); renderContent(); renderLightbox(); return true;
  } catch (e) {
    toast(e.status === 409 ? t("t.conflict") : t("t.error", { e: e.message }), true);
    if (e.status === 409) await loadState(true);
    return false;
  }
}
async function importPrintList(p, report) {
  try {
    const r = await api("POST", "/api/projects/" + encodeURIComponent(p.file) + "/prints/import", { report, expect: p.version });
    S = normalize(r.state); renderContent(); toast(t("pr.imported", { n: r.parts }));
  } catch (e) { toast(e.status === 409 ? t("t.conflict") : t("t.error", { e: e.message }), true); if (e.status === 409) await loadState(true); }
}
async function uploadImages(files) {
  const okType = ["image/png", "image/jpeg", "image/webp", "image/gif"];
  let added = 0;
  for (const f of files) {
    if (!okType.includes(f.type)) { toast(t("pl.images.type", { n: f.name || "?" }), true); continue; }
    if (f.size > 8 * 1024 * 1024) { toast(t("pl.images.big", { n: f.name || "?" }), true); continue; }
    const p = curProj(); if (!p) return;
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
    try { const r = await api("POST", "/api/projects/" + encodeURIComponent(p.file) + "/images", { data, expect: p.version }); S = normalize(r.state); added++; }
    catch (e) { toast(e.status === 409 ? t("t.conflict") : t("t.error", { e: e.message }), true); if (e.status === 409) await loadState(true); break; }
  }
  if (added) { renderContent(); toast(t("pl.images.added", { n: added })); }
}
async function deleteImage(p, i) {
  try {
    const img = p.images[i];
    const r = await api("DELETE", "/api/projects/" + encodeURIComponent(p.file) + "/images", { image: img.file, expect: p.version });
    S = normalize(r.state); ui.lbArmed = false; deletedToast(img.caption || t("tr.k.image"), r.undo);
    const np = curProj(); ui.lightbox = np && np.images.length ? Math.min(i, np.images.length - 1) : null;
    renderContent(); renderLightbox();
  } catch (e) { toast(e.status === 409 ? t("t.conflict") : t("t.error", { e: e.message }), true); if (e.status === 409) await loadState(true); }
}

// Escape text and turn http(s) URLs into links; keeps line breaks. Long shop URLs are shown short
// (no scheme or www, cut after ~50 characters); the link and its tooltip keep the full address.
function linkify(text) {
  return String(text ?? "").split(/(https?:\/\/[^\s<>"']+)/g).map((part, i) => {
    if (i % 2 === 0) return esc(part);
    const url = part.replace(/[).,;:!?]+$/, ""), rest = part.slice(url.length);
    const bare = url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
    const shown = bare.length > 50 ? bare.slice(0, 48) + "…" : bare;
    return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="${esc(url)}">${esc(shown)}</a>${esc(rest)}`;
  }).join("");
}
// Is a need needed? yes (default), unsure (not decided: check before buying) or optional (nice to have).
// Shown in the needs table and the shopping list; where the project can be edited, a click steps it on.
function neededCell(r, i, edit) {
  const lv = needLevel(r), label = t("nl." + lv), long = lv === "yes" ? t("nl.yesLong") : lv === "unsure" ? t("nl.unsureLong") : t("pe.optional");
  const cls = lv === "unsure" ? "badge b-warn" : lv === "optional" ? "badge b-info" : "nl-yes";
  return edit ? `<button type="button" class="nl-btn ${cls}" data-needlvl="${i}" title="${esc(t("nl.click", { v: long }))}" aria-label="${esc(t("nl.col") + " " + r.need + ": " + long)}">${esc(label)}</button>`
    : `<span class="${cls}" title="${esc(long)}">${esc(label)}</span>`;
}
async function cycleNeeded(p, i) {
  const next = { yes: "unsure", unsure: "optional", optional: "yes" }[needLevel(p.rows[i])];
  const needs = p.needs.map((n, j) => {
    if (j !== i) return n;
    const { optional, unsure, ...rest } = n;
    return next === "yes" ? rest : { ...rest, [next]: true };
  });
  await savePlan(p, { needs });
}
// One shopping-list row: what to buy and how many, then its shopping note (shop, price, links, anything),
// which is the one place for buying info and is edited in place. The row's icon buttons (note, add to
// stock, delete) show on hover; clicking the note (outside its links) edits it too. Deleting removes the
// need from the project and can be undone.
// The price field at the end of the line is what buying the row would cost (buy.price); it is saved when
// it loses focus or on Enter, and the list's total adds them up.
// A row with a note can be expanded (click the row or the note mark) to show the note; it stays hidden
// otherwise so the list is compact.
function shopRow(p, r, i, canMove) {
  const k = altKey(p, i), editing = ui.shopEdit === k, edit = LIVE && !p.example, note = r.buy?.note || "";
  const open = !!note && ui.shopOpen.has(k), st = stageOf(r);
  const mark = note ? `<button type="button" class="note-mark" data-shoptoggle="${i}" aria-expanded="${open}" title="${esc(t(open ? "sh.note.hide" : "sh.note.show"))}" aria-label="${esc(t(open ? "sh.note.hide" : "sh.note.show"))}: ${esc(r.need)}">${icon("note")}<span class="chev">▾</span></button>` : "";
  const price = r.buy?.price, draft = ui.priceDraft?.k === k ? ui.priceDraft.v : null;
  // How many to buy: what is missing, or buy.qty when it differs (a 2-pack, a spare). Received adds this many.
  const bq = buyQty(r), own = r.buy?.qty !== undefined, qdraft = ui.qtyDraft?.k === k ? ui.qtyDraft.v : null;
  const qtyTip = own ? t("sh.qty.own", { n: fmtNum(r.qty - r.got), u: unitLabel(r.unit) }) : t("sh.qty.hint");
  const qtyCell = edit ? `<label class="shop-qty${own ? " own" : ""}" title="${esc(qtyTip)}"><input data-shopqty="${i}" inputmode="decimal" autocomplete="off" value="${esc(qdraft ?? fmtNum(bq))}" aria-label="${esc(t("sh.qty"))}: ${esc(r.need)}"> ${esc(unitLabel(r.unit))}</label>`
    : `<span class="shop-qty${own ? " own" : ""}" title="${esc(qtyTip)}"><b>${fmtNum(bq)}</b> ${esc(unitLabel(r.unit))}</span>`;
  const priceCell = edit ? `<label class="shop-price" title="${esc(t("sh.price.hint"))}"><input data-shopprice="${i}" inputmode="decimal" autocomplete="off" value="${esc(draft ?? (price !== undefined ? fmtPrice(price) : ""))}" placeholder="${esc(t("sh.price"))}" aria-label="${esc(t("sh.price"))}: ${esc(r.need)}"><span>${esc(currency())}</span></label>`
    : `<span class="shop-price ro">${price !== undefined ? esc(fmtMoney(price)) : ""}</span>`;
  return `<div class="shop-row${note ? " has-note" : ""}" data-shoprow="${i}" data-moverow="needs:${i}" aria-expanded="${note ? open : ""}"><div class="shop-line">${st === "planned" && edit ? `<span class="sel-col"><input type="checkbox" data-buysel="${i}" ${ui.buySel.has(k) ? "checked" : ""} aria-label="${esc(t("buy.sel"))}: ${esc(r.need)}"></span>` : ""}<span class="rn-col">${moveCell("needs", i, canMove)}</span><span class="grow">${esc(r.need)}${st === "ordered" ? ` <span class="badge b-coming">${esc(waitText(r))}</span>` : ""}</span>${st === "ordered" && edit && !editing ? `<button class="btn sm recv-btn" data-act="receive:${i}" title="${esc(t("buy.receive.hint"))}">${icon("box")}${esc(t("buy.receive"))}</button>` : st === "planned" && edit && !editing ? `<button class="btn sm recv-btn" data-act="receive:${i}" title="${esc(t("buy.bought.hint"))}">${icon("box")}${esc(t("buy.bought"))}</button>` : ""}
    ${edit && !editing ? `<span class="shop-acts">${stageActs(r, i)}<button class="btn sm ghost icon-btn" data-shopnote="${i}" title="${esc(note ? t("sh.note.edit") : t("sh.note.hint"))}" aria-label="${esc(note ? t("sh.note.edit") : t("sh.note.add"))}">${icon("edit")}</button>${st !== "explore" ? "" : `<button class="btn sm ghost icon-btn" data-act="restock:${i}" title="${esc(t("proj.restock.hint"))}" aria-label="${esc(t("proj.restock"))}">${icon("plus")}</button>`}<button class="btn sm ghost icon-btn danger-hover" data-act="del-need:${i}" title="${esc(t("sh.delete"))}" aria-label="${esc(t("a.remove"))}">${icon("trash")}</button></span>` : ""}<span class="nl-col">${neededCell(r, i, edit)}</span><span class="shop-notecol">${mark}</span>${qtyCell}${priceCell}</div>
    ${editing ? `<form class="shop-note-edit" data-shopform="${i}"><textarea data-shopdraft aria-label="${esc(t("sh.note"))}" placeholder="${esc(t("sh.note.ph"))}">${esc(ui.shopDraft ?? note)}</textarea>
      <div class="shop-note-act"><small class="muted">${esc(t("sh.note.keys"))}</small><span class="spacer"></span><button type="button" class="btn sm" data-shopcancel>${esc(t("d.cancel"))}</button><button class="btn sm primary">${esc(t("d.save"))}</button></div></form>`
    : open ? `<div class="shop-note${edit ? " editable" : ""}" ${edit ? `data-shopnote="${i}" title="${esc(t("sh.note.click"))}"` : ""}>${linkify(note)}</div>` : ""}</div>`;
}
async function saveShopNote(p, i, text) {
  const needs = p.needs.map((n, j) => {
    if (j !== i) return n;
    const { buy, ...rest } = n;
    const { note: _n, ...keep } = buy || {}, b = { ...keep, ...(text.trim() ? { note: text.trim() } : {}) };
    return Object.keys(b).length ? { ...rest, buy: b } : rest;
  });
  if (await savePlan(p, { needs })) { ui.shopEdit = null; ui.shopDraft = null; if (text.trim()) ui.shopOpen.add(altKey(p, i)); renderContent(); toast(t("t.saved")); }
}
// ---- stage buttons on a shopping row: forward (plan, order) and one step back.
function stageActs(r, i) {
  const st = stageOf(r), b = (act, ic, key, extra = "") => `<button class="btn sm ghost icon-btn${extra}" data-act="${act}:${i}" title="${esc(t(key + ".hint"))}" aria-label="${esc(t(key))}: ${esc(r.need)}">${icon(ic)}</button>`;
  if (st === "explore") return b("stage-planned", "check", "buy.toPlanned");
  if (st === "planned") return b("stage-ordered", "cart", "buy.toOrdered") + b("stage-explore", "undo", "buy.toExplore");
  return b("stage-planned", "undo", "buy.backPlanned");
}
// Move rows to a stage. Ordered gets today's date; moving away from ordered drops it. arrived: the rows were
// bought or received and are in stock now, so they leave the list.
async function setStage(p, idx, stage, arrived) {
  const set = new Set(idx), day = new Date(), today = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
  const needs = p.needs.map((n, j) => {
    if (!set.has(j)) return n;
    const { buy, ...rest } = n, { stage: _s, ordered: _o, ready: _r, ...b } = buy || {};
    if (arrived || (buy?.stage === "ordered" && stage === "explore")) delete b.qty; // the bought count is used up
    if (stage !== "explore") b.stage = stage;
    if (stage === "ordered") b.ordered = buy?.stage === "ordered" && buy.ordered ? buy.ordered : today;
    return Object.keys(b).length ? { ...rest, buy: b } : rest;
  });
  for (const i of idx) ui.buySel.delete(altKey(p, i));
  if (await savePlan(p, { needs }) && !arrived) toast(t(idx.length > 1 ? "buy.moved.n" : "buy.moved", { n: idx.length, s: t("buy." + stage) }));
}
// ---- prices on the shopping list
const currency = () => store.get("currency") ?? (lang === "sv" ? "kr" : "");
const fmtPrice = (n) => Number(n).toLocaleString(lang === "sv" ? "sv-SE" : "en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2, useGrouping: false });
const fmtMoney = (n) => `${Number(n).toLocaleString(lang === "sv" ? "sv-SE" : "en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}${currency() ? " " + currency() : ""}`;
// "49", "49,90", "1 299 kr" -> number; "" -> null (clears); anything else -> undefined (not a price).
function readPrice(s) {
  const v = String(s).replace(/[\s ]/g, "").replace(/(kr|sek|usd|eur|\$|€|:-)$/i, "").replace(",", ".");
  if (!v) return null;
  return /^\d+(\.\d+)?$/.test(v) ? Math.round(Number(v) * 100) / 100 : undefined;
}
function buyQty(r) { return r.buy?.qty ?? Math.max(0, r.qty - r.got); }
// Save how many to buy. The same as what is missing clears buy.qty, so the row follows the need again.
async function saveShopQty(p, i, el) {
  const r = p.rows[i], raw = el.value.trim().replace(",", "."), v = raw === "" ? null : Number(raw);
  if (v !== null && !(Number.isFinite(v) && v > 0)) { toast(t("sh.qty.bad", { v: el.value.trim() }), true); el.select?.(); return; }
  ui.qtyDraft = null;
  const missing = Math.max(0, r.qty - r.got), next = v === null || v === missing ? undefined : v;
  if (next === p.needs[i]?.buy?.qty) { renderContent(); return; }
  const needs = p.needs.map((n, j) => {
    if (j !== i) return n;
    const { buy, ...rest } = n, { qty: _q, ...b } = buy || {};
    if (next !== undefined) b.qty = next;
    return Object.keys(b).length ? { ...rest, buy: b } : rest;
  });
  await savePlan(p, { needs });
}
async function saveShopPrice(p, i, el) {
  const v = readPrice(el.value), was = p.needs[i]?.buy?.price;
  if (v === undefined) { toast(t("sh.price.bad", { v: el.value.trim() }), true); el.select?.(); return; }
  ui.priceDraft = null;
  if ((v ?? undefined) === was) { el.value = v == null ? "" : fmtPrice(v); return; }
  const needs = p.needs.map((n, j) => {
    if (j !== i) return n;
    const { buy, ...rest } = n, { price, ...b } = buy || {};
    if (v != null) b.price = v;
    return Object.keys(b).length ? { ...rest, buy: b } : rest;
  });
  // The list is drawn again after saving: keep the cursor in the price field the user tabbed to.
  if (await savePlan(p, { needs }) && priceFocus != null) {
    const el = document.querySelector(`[data-shopprice="${priceFocus}"]`); el?.focus(); el?.select();
  }
}
let priceFocus = null;
document.addEventListener("focusin", (e) => { priceFocus = e.target.dataset?.shopprice ?? null; });
// (Not focusout: redrawing the list removes the focused field and would clear it. A click elsewhere does.)
document.addEventListener("pointerdown", (e) => { if (!e.target.closest?.("[data-shopprice]")) priceFocus = null; });
function shopTotal(rows) {
  const priced = rows.filter((r) => r.buy?.price !== undefined);
  if (!priced.length) return "";
  const sum = Math.round(priced.reduce((a, r) => a + r.buy.price, 0) * 100) / 100;
  const sure = priced.filter((r) => needLevel(r) === "yes"), sureSum = Math.round(sure.reduce((a, r) => a + r.buy.price, 0) * 100) / 100;
  return `<div class="shop-total"><span class="grow">${esc(t("sh.total"))}${priced.length < rows.length ? ` <span class="muted">${esc(t("sh.total.some", { a: priced.length, b: rows.length }))}</span>` : ""}</span><b>${esc(fmtMoney(sum))}</b></div>`
    + (sure.length < priced.length ? `<div class="shop-total sure"><span class="grow muted">${esc(t("sh.total.sure"))}</span><b>${esc(fmtMoney(sureSum))}</b></div>` : "");
}
// ---- the user's own order: drag a row by its handle (or press ↑/↓ on it), or keep a sorted view
async function saveOrder(p, list, body) {
  if (!p) return false;
  try {
    const r = await api("POST", "/api/projects/" + encodeURIComponent(p.file) + "/move", { list, ...body, expect: p.version });
    S = normalize(r.state); renderContent(); renderLightbox(); return true;
  } catch (e) { toast(e.status === 409 ? t("t.conflict") : t("t.error", { e: e.message }), true); if (e.status === 409) await loadState(true); return false; }
}
async function moveTo(p, list, from, to, onto) {
  // A task dropped next to one under another heading moves to that heading.
  const group = list === "todos" && p && (p.todos[onto]?.group || "") !== (p.todos[from]?.group || "") ? p.todos[onto]?.group || "" : undefined;
  if ((from === to && group === undefined) || !(await saveOrder(p, list, { from, to, group }))) return;
  // Open details and alternatives are keyed by row number: let them follow the moved row.
  if (list === "needs") for (const set of [ui.needsOpen, ui.altsOpen, ui.shopOpen]) {
    const sep = set === ui.needsOpen ? "#" : ":", keys = [...set].filter((k) => k.startsWith(p.file + sep));
    const order = p.rows.map((_, i) => i); order.splice(to, 0, ...order.splice(from, 1));
    const was = new Set(keys.map((k) => Number(k.slice(p.file.length + 1))));
    keys.forEach((k) => set.delete(k));
    order.forEach((old, now) => { if (was.has(old)) set.add(p.file + sep + now); });
    renderContent();
  }
}
function keepSortedOrder(table, p) {
  if (!p) return;
  const pairs = (rows) => rows.map((x, i) => [x, i]);
  let list = table, order;
  if (table === "needs") order = sortPairs("needs", pairs(p.rows), needSortVal).map(([, i]) => i);
  else if (table === "prints") order = sortPairs("prints", pairs(p.prints), printSortVal).map(([, i]) => i);
  else { // the shopping list is the needs still to buy: sort those among themselves, the rest stay put
    list = "needs";
    const buy = pairs(p.rows).filter(([r]) => r.status !== "OK"), sorted = sortPairs("shop", buy, shopSortVal);
    order = p.rows.map((_, i) => i);
    buy.forEach(([, slot], k) => { order[slot] = sorted[k][1]; });
  }
  ui.needsOpen.clear(); ui.altsOpen.clear(); ui.shopOpen.clear();
  saveOrder(p, list, { order }).then((ok) => { if (ok) { ui.tableSort[table] = null; renderContent(); toast(t("mv.kept")); } });
}
let moving = null; // { list, from, row, target: { i, after } }
const clearDropMarks = () => document.querySelectorAll(".drop-before, .drop-after").forEach((el) => el.classList.remove("drop-before", "drop-after"));
document.addEventListener("dragstart", (e) => {
  const g = e.target.closest?.("[data-grip]"); if (!g) return;
  const [list, from] = g.dataset.grip.split(":"), row = g.closest("[data-moverow]");
  moving = { list, from: Number(from), row, target: null };
  e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "");
  if (row) { e.dataTransfer.setDragImage(row, 20, 16); requestAnimationFrame(() => row.classList.add("moving")); }
});
document.addEventListener("dragover", (e) => {
  if (!moving) return;
  const row = e.target.closest?.("[data-moverow]");
  if (!row || row.dataset.moverow.split(":")[0] !== moving.list) return;
  e.preventDefault(); e.dataTransfer.dropEffect = "move";
  const b = row.getBoundingClientRect(), after = row.dataset.moveaxis === "x" ? e.clientX > b.left + b.width / 2 : e.clientY > b.top + b.height / 2;
  if (!row.classList.contains(after ? "drop-after" : "drop-before")) { clearDropMarks(); row.classList.add(after ? "drop-after" : "drop-before"); }
  moving.target = { i: Number(row.dataset.moverow.split(":")[1]), after };
});
document.addEventListener("drop", (e) => {
  if (!moving?.target) return;
  e.preventDefault();
  if (moving.list.startsWith("idea")) { moveIdea(moving.from, moving.target.i, moving.target.after); return; }
  const { list, from, target } = moving, pos = target.i + (target.after ? 1 : 0);
  moveTo(curProj(), list, from, pos > from ? pos - 1 : pos, target.i);
});
document.addEventListener("dragend", () => { clearDropMarks(); moving?.row?.classList.remove("moving"); moving = null; });
document.addEventListener("keydown", (e) => {
  const g = e.target.closest?.("[data-grip]");
  if (!g || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
  const row = g.closest("[data-moverow]"), [list, from] = g.dataset.grip.split(":");
  const sibs = [...row.parentElement.querySelectorAll(":scope > [data-moverow]")], k = sibs.indexOf(row);
  const n = sibs[k + (e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1)];
  if (!n) return;
  e.preventDefault();
  const to = Number(n.dataset.moverow.split(":")[1]);
  if (list.startsWith("idea")) { moveIdea(Number(from), to, e.key === "ArrowDown" || e.key === "ArrowRight", true); return; }
  moveTo(curProj(), list, Number(from), to, to).then(() => document.querySelector(`[data-grip="${list}:${to}"]`)?.focus());
});

async function deleteNeedRow(p, i) {
  const name = p.needs?.[i]?.name || p.rows[i]?.need;
  try {
    const r = await api("DELETE", "/api/projects/" + encodeURIComponent(p.file) + "/needs/" + i, { expect: p.version });
    S = normalize(r.state); ui.shopEdit = null; renderShell(); deletedToast(name, r.undo);
  } catch (e) { toast(e.status === 409 ? t("t.conflict") : t("t.error", { e: e.message }), true); if (e.status === 409) await loadState(true); }
}

// ---------------------------------------------------------------- ideas (not projects yet)
// A list of titles with build time and a star; click one to read its description. Favorites come first. Tags,
// build time and search narrow the list; tags add up (hund + wtf). ui.ideaEdit = { id (null = new), title,
// description, tags, hours, print_hours, expect } is the open form, kept outside the page so a reload while you type loses nothing.
const IDEA_TIMES = ["small", "medium", "large"], IDEA_SORTS = ["nr", "total", "build", "print", "name"];
// The time shown, sorted and filtered on is building + printing (print_hours is a worst case).
const ideaHours = (x) => { const n = (Number(x.hours) || 0) + (Number(x.print_hours) || 0); return n > 0 ? n : null; };
const ideaParts = (x) => [Number(x.hours) > 0 && t("id.tBuild", { n: fmtNum(x.hours) }),
  x.print_hours == null ? null : Number(x.print_hours) > 0 ? t("id.tPrint", { n: fmtNum(x.print_hours) }) : t("id.tNoPrint")].filter(Boolean);
const ideaTime = (x) => { const h = ideaHours(x); return h == null ? null : h <= 10 ? "small" : h <= 50 ? "medium" : "large"; };
const ideaSort = () => (IDEA_SORTS.includes(store.get("ideaSort")) ? store.get("ideaSort") : "nr");
const ideaDesc = () => store.get("ideaDesc") === "1";
// "nr" is the order in the file, which the user sets by dragging. Ideas without the time sorted on come last.
function sortIdeas(list) {
  const s = ideaSort(), dir = ideaDesc() ? -1 : 1;
  if (s === "nr") return dir < 0 ? [...list].reverse() : [...list];
  if (s === "name") return [...list].sort((a, b) => dir * a.title.localeCompare(b.title, lang));
  const val = s === "total" ? ideaHours : (x) => { const v = x[s === "build" ? "hours" : "print_hours"]; return v == null || isNaN(Number(v)) ? null : Number(v); };
  return [...list].sort((a, b) => { const p = val(a), q = val(b); return p == null || q == null ? (p == null) - (q == null) : dir * (p - q); });
}
const splitTags = (v) => String(v || "").split(",").map((x) => x.trim().toLowerCase().replace(/^#+/, "")).filter(Boolean);
function ideaMatches(x) {
  const text = [x.title, x.description, ...(x.tags || [])].join(" ").toLowerCase();
  return ui.ideaQ.toLowerCase().split(/\s+/).filter(Boolean).every((w) => text.includes(w))
    && (ui.ideaTime === "all" || ideaTime(x) === ui.ideaTime) && [...ui.ideaTags].every((g) => (x.tags || []).includes(g));
}
function tagCounts(list) {
  const n = new Map();
  for (const x of list) for (const g of x.tags || []) n.set(g, (n.get(g) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], lang));
}
function ideaForm() {
  const d = ui.ideaEdit, on = splitTags(d.tags), known = tagCounts(S.ideas);
  return `<form class="idea-form" data-ideaform>
    <label class="field"><span>${esc(t("id.title"))}</span><input name="title" value="${esc(d.title)}" placeholder="${esc(t("id.title.ph"))}" autocomplete="off" required></label>
    <label class="field"><span>${esc(t("id.desc"))}</span><textarea name="description" rows="4" placeholder="${esc(t("id.desc.ph"))}">${esc(d.description)}</textarea></label>
    <div class="idea-two"><label class="field"><span>${esc(t("id.tags"))}</span><input name="tags" value="${esc(d.tags)}" placeholder="${esc(t("id.tags.ph"))}" autocomplete="off"><small>${esc(t("id.tags.hint"))}</small></label>
    <label class="field"><span>${esc(t("id.hours"))}</span><input name="hours" inputmode="decimal" value="${esc(d.hours)}" placeholder="${esc(t("id.hours.ph"))}" autocomplete="off"><small>${esc(t("id.hours.hint"))}</small></label>
    <label class="field"><span>${esc(t("id.print"))}</span><input name="print_hours" inputmode="decimal" value="${esc(d.print_hours)}" placeholder="${esc(t("id.hours.ph"))}" autocomplete="off"><small>${esc(t("id.print.hint"))}</small></label></div>
    ${known.length ? `<div class="idea-tags">${known.map(([g]) => `<button type="button" class="chip" data-ideaformtag="${esc(g)}" aria-pressed="${on.includes(g)}">${esc(g)}</button>`).join("")}</div>` : ""}
    <div class="idea-acts"><button class="btn sm primary">${esc(t("d.save"))}</button><button type="button" class="btn sm" data-act="idea-cancel">${esc(t("d.cancel"))}</button></div></form>`;
}
// Sorted on build or print time, a row shows that time instead of the total.
function ideaRow(x, nr) {
  if (LIVE && ui.ideaEdit?.id === x.id) return `<div class="idea">${ideaForm()}</div>`;
  const h = ideaHours(x), k = ideaTime(x), by = { build: "hours", print: "print_hours" }[ideaSort()], shown = by ? x[by] : h, favT = t(x.favorite ? "id.fav.del" : "id.fav.add");
  const pos = `${x.favorite ? "ideafav" : "idearest"}:${S.ideas.indexOf(x)}`, drag = LIVE && ideaSort() === "nr";
  return `<details class="idea" data-idea="${esc(x.id)}" ${drag ? `data-moverow="${pos}"` : ""} ${ui.ideasOpen.has(x.id) ? "open" : ""}><summary>${drag ? `<button type="button" class="grip" draggable="true" data-grip="${pos}" title="${esc(t("mv.hint"))}" aria-label="${esc(t("mv.handle", { n: nr }))}">${icon("grip")}</button>` : ""}<span class="idea-n">${nr}</span><span class="chev" aria-hidden="true">›</span><span class="grow">${esc(x.title)}</span>
      ${shown != null ? `<span class="idea-time it-${k}" title="${esc(t("id.tip"))}: ${esc(ideaParts(x).join(" + "))}">${icon("clock")}~${esc(fmtNum(shown))} h</span>` : ""}
      ${LIVE ? `<button type="button" class="icon-btn idea-star" data-ideafav="${esc(x.id)}" aria-pressed="${!!x.favorite}" title="${esc(favT)}" aria-label="${esc(favT)}">${icon("star")}</button>` : x.favorite ? `<span class="idea-star on">${icon("star")}</span>` : ""}</summary>
    <div class="idea-b"><div class="idea-text${x.description ? "" : " muted"}">${esc(x.description || t("id.noDesc"))}</div>
    ${h != null ? `<div class="idea-parts">${icon("clock")}${esc([...ideaParts(x), x.print_hours == null && t("id.tUnknown")].filter(Boolean).join(" + "))}</div>` : ""}
    ${x.tags?.length ? `<div class="idea-tags">${x.tags.map((g) => `<button type="button" class="chip" data-ideatag="${esc(g)}" aria-pressed="${ui.ideaTags.has(g)}">${esc(g)}</button>`).join("")}</div>` : ""}
    ${LIVE ? `<div class="idea-acts"><button class="btn sm primary" data-act="idea-proj:${esc(x.id)}" title="${esc(t("id.toProj.hint"))}">${icon("projects")}${esc(t("id.toProj"))}</button><button class="btn sm" data-act="idea-edit:${esc(x.id)}">${icon("edit")}${esc(t("proj.edit"))}</button><button class="btn sm ghost danger" data-act="idea-del:${esc(x.id)}">${icon("trash")}${esc(t("d.delete"))}</button></div>` : ""}</div></details>`;
}
// Tag chips and the list. Redrawn while you search, so the search box keeps its focus.
function ideaResults() {
  const d = LIVE ? ui.ideaEdit : null, hit = S.ideas.filter(ideaMatches), counts = tagCounts(hit);
  for (const g of ui.ideaTags) if (!counts.some(([x]) => x === g)) counts.push([g, 0]); // a chosen tag can always be switched off
  const list = sortIdeas(S.ideas.filter((x) => hit.includes(x) || x.id === d?.id));
  // The number is the place in the whole list (favorites and the rest each count from 1), also when filtered or sorted.
  const nr = new Map(), count = [0, 0];
  for (const x of S.ideas) nr.set(x.id, ++count[x.favorite ? 1 : 0]);
  const fav = list.filter((x) => x.favorite), rest = list.filter((x) => !x.favorite);
  const panel = (title, xs) => xs.length ? `<section class="panel">${title ? `<div class="panel-h"><h2>${esc(title)} <span class="muted">${xs.length}</span></h2></div>` : ""}${xs.map((x) => ideaRow(x, nr.get(x.id))).join("")}</section>` : "";
  const filtered = ui.ideaQ.trim() || ui.ideaTags.size || ui.ideaTime !== "all";
  const chips = counts.length || filtered ? `<div class="idea-tags idea-filter">${counts.map(([g, n]) => `<button type="button" class="chip" data-ideatag="${esc(g)}" aria-pressed="${ui.ideaTags.has(g)}">${esc(g)} <span class="muted">${n}</span></button>`).join("")}${filtered ? `<button type="button" class="btn sm ghost" data-act="idea-clear">${icon("x")}${esc(t("id.clear"))}</button>` : ""}</div>` : "";
  const none = `<section class="panel"><div class="empty-mini">${esc(t(S.ideas.length ? "id.noMatch" : "id.none"))}</div></section>`;
  return `${chips}${d && !d.id ? `<section class="panel"><div class="idea">${ideaForm()}</div></section>` : ""}${panel(t("id.fav"), fav)}${panel(fav.length ? t("id.rest") : "", rest)}${list.length || (d && !d.id) ? "" : none}`;
}
function ideasView() {
  const select = (key, name, opts, cur) => `<select data-ideaset="${key}" aria-label="${esc(name)}">${opts.map(([v, l]) => `<option value="${v}" ${v === cur ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  const bar = S.ideas.length ? `<div class="idea-bar"><input type="search" data-ideaq value="${esc(ui.ideaQ)}" placeholder="${esc(t("id.search"))}" aria-label="${esc(t("id.search"))}">
    ${select("time", t("id.time"), ["all", ...IDEA_TIMES].map((k) => [k, t("id.t." + k)]), ui.ideaTime)}${select("sort", t("id.sort"), IDEA_SORTS.map((k) => [k, t("id.s." + k)]), ideaSort())}
    <button type="button" class="btn sm idea-dir" data-act="idea-dir" title="${esc(t(ideaDesc() ? "id.desc.dir" : "id.asc"))}" aria-label="${esc(t(ideaDesc() ? "id.desc.dir" : "id.asc"))}">${ideaDesc() ? "↓" : "↑"}</button>
    ${LIVE && ideaSort() !== "nr" ? `<button type="button" class="btn sm ghost" data-act="idea-keep" title="${esc(t("mv.keep.hint"))}">${esc(t("mv.keep"))}</button>` : ""}</div>` : "";
  return `<div class="ideas">${bar}<div id="idea-results">${ideaResults()}</div></div>`;
}
const drawIdeas = () => { const el = $("#idea-results"); if (el) el.innerHTML = ideaResults(); };
const clearIdeaFilter = () => { ui.ideaQ = ""; ui.ideaTags.clear(); ui.ideaTime = "all"; };
// Our own change moves the file version on; a form that is open at the same time follows along.
function takeIdeas(state) {
  const old = S.ideasVersion; S = normalize(state);
  if (ui.ideaEdit?.expect === old) ui.ideaEdit.expect = S.ideasVersion;
}
async function orderIdeas(order, focus) {
  if (saving) return false;
  saving = true;
  try {
    const r = await api("POST", "/api/ideas/order", { order, expect: S.ideasVersion });
    takeIdeas(r.state); drawIdeas();
    if (focus) document.querySelector(`[data-idea="${CSS.escape(focus)}"] [data-grip]`)?.focus({ preventScroll: true });
    return true;
  } catch (e) { toast(e.status === 409 ? t("t.conflict") : t("t.error", { e: e.message }), true); if (e.status === 409) await loadState(true); return false; }
  finally { saving = false; }
}
// Put one idea next to another. from and to are places in S.ideas; after is as seen on screen.
function moveIdea(from, to, after, focus) {
  if (from === to) return;
  const ids = S.ideas.map((x) => x.id), target = ids[to], [id] = ids.splice(from, 1);
  ids.splice(ids.indexOf(target) + (after !== ideaDesc() ? 1 : 0), 0, id);
  return orderIdeas(ids, focus ? id : null);
}
async function favIdea(id) {
  const x = S.ideas.find((i) => i.id === id); if (!x || saving) return;
  saving = true;
  try {
    const r = await api("PUT", "/api/ideas/" + encodeURIComponent(id), { favorite: !x.favorite, expect: S.ideasVersion });
    takeIdeas(r.state); drawIdeas(); document.querySelector(`[data-ideafav="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  } catch (e) { toast(e.status === 409 ? t("t.conflict") : t("t.error", { e: e.message }), true); if (e.status === 409) await loadState(true); }
  finally { saving = false; }
}
function editIdea(x) {
  ui.ideaEdit = { id: x?.id ?? null, title: x?.title ?? "", description: x?.description ?? "", tags: x ? (x.tags || []).join(", ") : [...ui.ideaTags].join(", "), hours: x?.hours != null ? String(x.hours) : "", print_hours: x?.print_hours != null ? String(x.print_hours) : "", expect: S.ideasVersion };
  renderContent(); $("[data-ideaform] input")?.focus();
}
async function saveIdea() {
  const d = ui.ideaEdit; if (!d || saving || !d.title.trim()) return;
  saving = true;
  try {
    const r = await api(d.id ? "PUT" : "POST", "/api/ideas" + (d.id ? "/" + encodeURIComponent(d.id) : ""), { title: d.title, description: d.description, tags: d.tags, hours: d.hours, print_hours: d.print_hours, expect: d.expect });
    S = normalize(r.state); ui.ideaEdit = null; ui.ideasOpen.add(r.idea.id); if (!d.id && !ideaMatches(r.idea)) clearIdeaFilter(); renderShell(); if (!d.id) document.querySelector(`[data-idea="${CSS.escape(r.idea.id)}"]`)?.scrollIntoView({ block: "center" }); toast(d.id ? t("t.saved") : t("t.added", { n: r.idea.title }));
  } catch (e) {
    toast(e.status === 409 ? t("t.conflict") : t("t.error", { e: e.message }), true);
    if (e.status === 409) {
      await loadState(true); d.expect = S.ideasVersion;
      if (!S.ideas.some((x) => x.id === d.id)) d.id = null; // deleted meanwhile: what you wrote can be saved as a new idea
      renderContent();
    }
  } finally { saving = false; }
}
async function ideaToProject(id) {
  const x = S.ideas.find((i) => i.id === id); if (!x || saving) return;
  saving = true;
  try {
    const h = ideaHours(x), r = await api("POST", "/api/ideas/" + encodeURIComponent(id) + "/project", { note: h ? t("id.projNote", { n: ideaParts(x).join(" + ") }) : "", expect: S.ideasVersion });
    takeIdeas(r.state); go("#/projects/" + encodeURIComponent(r.file)); toast(t("pe.created", { n: x.title }));
  } catch (e) { toast(e.status === 409 ? t("t.conflict") : t("t.error", { e: e.message }), true); if (e.status === 409) await loadState(true); }
  finally { saving = false; }
}
async function deleteIdea(id) {
  const x = S.ideas.find((i) => i.id === id); if (!x) return;
  try { const r = await api("DELETE", "/api/ideas/" + encodeURIComponent(id), { expect: S.ideasVersion }); takeIdeas(r.state); renderShell(); deletedToast(x.title, r.undo); }
  catch (e) { toast(e.status === 409 ? t("t.conflict") : t("t.error", { e: e.message }), true); if (e.status === 409) await loadState(true); }
}
document.addEventListener("toggle", (e) => { const id = e.target.dataset?.idea; if (id) e.target.open ? ui.ideasOpen.add(id) : ui.ideasOpen.delete(id); }, true);

// ---------------------------------------------------------------- trash (undo deletes)
// "Deleted X · Undo" after every delete; the Deleted page lists the last 30 days, grouped by day.
function deletedToast(name, undoId) {
  toast(t("t.deleted", { n: name }), false, undoId ? { label: t("tr.undo"), run: () => restoreTrash(undoId) } : null, undoId);
}
async function restoreTrash(id) {
  const e = S.trash.find((x) => x.id === id);
  try {
    document.querySelectorAll(".toast[data-key]").forEach((el) => { if (el.dataset.key === id) el.remove(); });
    const r = await api("POST", "/api/trash/" + encodeURIComponent(id) + "/restore", {});
    S = normalize(r.state); renderShell(); toast(t("tr.restored", { n: e?.label ?? "" }));
  } catch (err) { toast(t("t.error", { e: err.message }), true); await loadState(true); }
}
async function purgeTrash(id) {
  try { const r = await api("DELETE", "/api/trash" + (id ? "/" + encodeURIComponent(id) : ""), {}); S = normalize(r.state); ui.trashArmed = false; renderShell(); toast(t("tr.purged")); }
  catch (err) { toast(t("t.error", { e: err.message }), true); await loadState(true); }
}
const TRASH_ICON = { idea: "idea", item: "box", project: "projects", need: "list", image: "image" };
function trashView() {
  const loc = lang === "sv" ? "sv-SE" : "en-GB";
  const dayKey = (d) => d.toLocaleDateString(loc, { year: "numeric", month: "2-digit", day: "2-digit" });
  const today = dayKey(new Date()), yest = dayKey(new Date(Date.now() - 864e5));
  const groups = new Map();
  for (const e of S.trash) { const d = new Date(e.at), k = dayKey(d); if (!groups.has(k)) groups.set(k, { d, list: [] }); groups.get(k).list.push(e); }
  const where = (e) => e.kind === "item" ? fileLabel(e.file) : e.kind === "project" ? t("tr.needs", { n: e.needs }) : e.project ? t("tr.in", { p: e.project }) : "";
  const row = (e) => `<div class="trash-row">
    <span class="trash-ic">${icon(TRASH_ICON[e.kind] || "box")}</span>
    <div class="grow"><div class="trash-name">${esc(e.label)}</div><div class="muted trash-meta">${esc(t("tr.k." + e.kind))}${where(e) ? " · " + esc(where(e)) : ""} · ${esc(new Date(e.at).toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" }))}</div></div>
    <button class="btn sm" data-act="trash-restore:${esc(e.id)}">${icon("undo")}${esc(t("tr.restore"))}</button>
    <button class="btn sm ghost icon-btn danger-hover" data-act="trash-purge:${esc(e.id)}" title="${esc(t("tr.purge"))}" aria-label="${esc(t("tr.purge"))}">${icon("trash")}</button></div>`;
  const body = S.trash.length ? [...groups.values()].map((g) => {
    const k = dayKey(g.d), title = k === today ? t("tr.today") : k === yest ? t("tr.yesterday") : g.d.toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long" });
    return `<div class="trash-day">${esc(title)}</div>${g.list.map(row).join("")}`;
  }).join("") : `<div class="empty-mini">${esc(t("tr.none"))}</div>`;
  return `<div class="settings"><section class="panel"><div class="panel-h"><h2>${esc(t("nav.trash"))}</h2>
    ${S.trash.length ? `<button class="btn sm danger ${ui.trashArmed ? "armed" : ""}" data-act="trash-empty">${esc(ui.trashArmed ? t("tr.emptyConfirm") : t("tr.empty"))}</button>` : ""}</div>
    <div class="trash-intro muted">${esc(t("tr.intro"))}</div><div class="trash">${body}</div></section></div>`;
}

function shoppingMarkdown(p, stage = curStage()) {
  const rows = p.rows.filter((r) => r.status !== "OK" && stageOf(r) === stage), priced = rows.filter((r) => r.buy?.price !== undefined);
  const sum = Math.round(priced.reduce((a, r) => a + r.buy.price, 0) * 100) / 100;
  const line = (r) => `- [ ] ${r.need}: ${buyQty(r)} ${unitLabel(r.unit)}${needLevel(r) !== "yes" ? ` (${t("nl." + needLevel(r)).toLowerCase()})` : ""}${r.buy?.price !== undefined ? ` – ${fmtMoney(r.buy.price)}` : ""}${stage === "ordered" ? ` (${waitText(r).toLowerCase()})` : ""}`
      + (r.buy?.note ? "\n" + r.buy.note.split(/\r?\n/).map((l) => `  ${l}`).join("\n") : "");
  const pairs = rows.map((r) => [r]);
  const body = rows.some((r) => r.buy?.group)
    ? buyGroupsByLabel(pairs).map(([g, ps]) => `### ${g ?? t("sh.group.none")}\n\n` + ps.map(([r]) => line(r)).join("\n")).join("\n\n")
    : rows.map(line).join("\n");
  return `## ${t("buy." + stage)}: ${p.name}\n\n` + body
    + (priced.length ? `\n\n**${t("sh.total")}: ${fmtMoney(sum)}**${priced.length < rows.length ? ` ${t("sh.total.some", { a: priced.length, b: rows.length })}` : ""}` : "");
}

// ---------------------------------------------------------------- drawer
const MATERIALS = ["PLA", "PLA+", "PETG", "TPU", "ABS", "ASA", "PLA-CF", "PETG-CF", "PC", "Nylon"];
// Datalist options: every vocab label in the current language, plus the user's own values that aren't in the vocab.
const vocabOptions = (table, own) => [...Object.values(table).map((e) => e[lang]), ...own.filter((v) => v && !canon(table, v))];

function openDrawer(mode, item, prefill) {
  const base = item ? JSON.parse(JSON.stringify(item)) : { _file: route.page === "file" ? route.file : "electronics", qty: 1, ...JSON.parse(JSON.stringify(prefill || {})) };
  drawer = { kind: "item", mode, originalId: item?.id || null, file: base._file, form: localizeForm(base, base._file), dirty: !!prefill, armed: false, idTouched: !!item || !!prefill?.id, error: "" };
  if (prefill && !prefill.id) autoId();
  renderDrawer();
  requestAnimationFrame(() => { $("#scrim").classList.add("open"); $("#drawer").classList.add("open"); setTimeout(() => $("#drawer [name=name]")?.focus(), 60); });
}
function closeDrawer(force) {
  if (!drawer) return;
  if (drawer.kind === "project") syncProject();
  if (drawer.dirty && !force && !confirm(t("unsaved"))) return;
  drawer = null;
  $("#scrim").classList.remove("open"); $("#drawer").classList.remove("open");
}

function renderDrawer() {
  if (drawer?.kind === "project") return renderProjectDrawer();
  if (drawer?.kind === "build") return renderBuildDrawer();
  return renderItemDrawer();
}
function renderItemDrawer() {
  const d = drawer, f = d.form, ro = !LIVE, fil = d.file === "filament";
  const dis = ro ? "disabled" : "";
  const datalist = (id, opts) => `<datalist id="${id}">${[...new Set(opts)].filter(Boolean).map((o) => `<option value="${esc(o)}">`).join("")}</datalist>`;
  const sameFile = S.items.filter((i) => i._file === d.file);
  const field = (name, label, attrs = "", hint = "", req = false) =>
    `<label class="field"><span>${esc(label)}${req ? " <em>*</em>" : ""}</span><input name="${name}" value="${esc(f[name] ?? "")}" ${attrs} ${dis}>${hint ? `<small>${esc(hint)}</small>` : ""}</label>`;
  const title = ro ? t("d.view") : d.mode === "new" ? t("d.new") : t("d.edit");
  const specs = Object.entries(f.specs || {});
  if (!ro) specs.push(["", ""]);

  $("#drawer").innerHTML = `
    <div class="drawer-h">${fil ? swatch(f.color, true) : icon(d.file)}<h2>${esc(d.mode === "new" ? title : (fil ? filamentTitle(f) : f.name) || title)}</h2>
      <button class="icon-btn" data-act="close" aria-label="${esc(t("d.close"))}">${icon("x")}</button></div>
    <form class="drawer-b" id="itemForm" autocomplete="off" novalidate>
      ${d.error ? `<div class="form-err">${esc(d.error)}</div>` : ""}
      <div class="section-t">${esc(t("f.basics"))}</div>
      <label class="field"><span>${esc(t("f.section"))}</span><select name="_file" ${dis}>${FILES.map((x) => `<option value="${x}" ${x === d.file ? "selected" : ""}>${esc(fileLabel(x))}</option>`).join("")}</select></label>
      ${fil ? `<div class="row2">${field("material", t("f.material"), 'list="dl-mat"', "", true)}
          <label class="field"><span>${esc(t("f.color"))} <em>*</em></span><div class="color-in">${swatch(f.color)}<input name="color" list="dl-color" value="${esc(f.color ?? "")}" ${dis}></div></label></div>
        <div class="row2">${field("finish", t("f.finish"), 'list="dl-finish"')}${field("brand", t("f.brand"), 'list="dl-brand"')}</div>
        ${datalist("dl-mat", [...MATERIALS, ...sameFile.map((i) => i.material)])}${datalist("dl-color", vocabOptions(VOCAB.colors, sameFile.map((i) => i.color)))}
        ${datalist("dl-finish", vocabOptions(VOCAB.finishes, sameFile.map((i) => i.finish)))}${datalist("dl-brand", sameFile.map((i) => i.brand))}` : ""}
      ${fil ? field("name", t("f.name"), `placeholder="${esc(filamentTitle({ ...f, name: "" }) || "")}"`, t("f.name.auto")) : field("name", t("f.name"), "", "", true)}
      <div class="row2">${field("id", t("f.id"), 'class="mono" spellcheck="false"', t("f.id.hint"), true)}
        ${fil ? "" : field("category", t("f.category"), 'list="dl-cat"')}</div>
      ${fil ? "" : datalist("dl-cat", vocabOptions(catTable(d.file), sameFile.map((i) => i.category)))}
      <div class="section-t">${esc(t("f.stock"))}</div>
      <div class="row3">${field("qty", fil ? t("f.grams") : t("f.qty"), 'type="number" min="0" step="any" inputmode="decimal"', "", true)}
        ${fil ? field("spools", t("f.spools"), 'type="number" min="0" step="1"') : field("unit", t("f.unit"), `list="dl-unit" placeholder="${esc(unitLabel("pcs"))}"`)}
        ${field("min_qty", t("f.min"), 'type="number" min="0" step="any"')}</div>
      ${datalist("dl-unit", vocabOptions(VOCAB.units, []))}
      <div class="row2">${field("location", t("f.location"), 'list="dl-loc"')}${field("in_use", t("f.inuse"), "", t("f.inuse.hint"))}</div>
      ${datalist("dl-loc", S.items.map((i) => i.location))}
      <label class="check"><input type="checkbox" name="verified" ${f.verified === false ? "" : "checked"} ${dis}><span>${esc(t("f.verified"))}</span></label>
      <div class="section-t">${esc(t("f.details"))}</div>
      <div class="field"><span>${esc(t("f.tags"))}</span><div class="tags-input" id="tagsBox">${(f.tags || []).map((x, i) =>
        `<span class="t">${esc(x)}${ro ? "" : `<button type="button" data-rmtag="${i}" aria-label="${esc(t("a.remove"))}">×</button>`}</span>`).join("")}${ro ? "" : '<input id="tagIn" spellcheck="false">'}</div>
        ${ro ? "" : `<small>${esc(t("f.tags.hint"))}</small>`}</div>
      <div class="field"><span>${esc(t("f.specs"))}</span><div class="kv">${specs.map(([k, v], i) =>
        `<div class="r"><input data-spec-k="${i}" placeholder="${esc(t("f.spec.key"))}" list="dl-spec" value="${esc(k)}" ${dis}><input data-spec-v="${i}" placeholder="${esc(t("f.spec.val"))}" value="${esc(v)}" ${dis}>
        ${ro || (!k && !v) ? "<span></span>" : `<button type="button" class="icon-btn" data-rmspec="${i}" aria-label="${esc(t("a.remove"))}">${icon("x")}</button>`}</div>`).join("")}</div></div>
      ${datalist("dl-spec", vocabOptions(VOCAB.specKeys, []))}
      ${fil ? "" : `${field("cad_component", t("f.cad"), 'list="dl-cad" class="mono" spellcheck="false"', t("f.cad.hint"))}${datalist("dl-cad", Object.keys(S.cad.components))}${cadPanel(f, d)}`}
      <label class="field"><span>${esc(t("f.notes"))}</span><textarea name="notes" ${dis}>${esc(f.notes ?? "")}</textarea></label>
      <label class="field"><span>${esc(t("f.source"))}</span><textarea name="source" rows="2" placeholder="${esc(t("f.source.ph"))}" ${dis}>${esc(f.source ?? "")}</textarea>${/https?:\/\//i.test(f.source ?? "") ? `<div class="src-links">${linkify(f.source)}</div>` : ""}<small>${esc(t("f.source.hint"))}</small></label>
    </form>
    <div class="drawer-f">
      ${!ro && d.mode === "edit" ? `<button class="btn danger ${d.armed ? "armed" : ""}" data-act="delete">${esc(d.armed ? t("d.confirm") : t("d.delete"))}</button>` : ""}
      <span class="spacer"></span>
      <button class="btn" data-act="close">${esc(ro ? t("d.close") : t("d.cancel"))}</button>
      ${ro ? "" : `<button class="btn primary" data-act="save" ${saving ? "disabled" : ""}>${esc(t("d.save"))}</button>`}
    </div>`;
}

// Dimensions of the linked CAD component, read-only: they live in the library, not in the inventory.
const SRC_CLASS = { MEASURED: "b-ok", DRAWING: "b-info", DATASHEET: "b-info", STEP: "b-info", DISTRIBUTOR: "b-warn", COMMUNITY: "b-warn", SCALED: "b-bad", ASSUMED: "b-bad" };
function cadPanel(f, d) {
  const id = String(f.cad_component || "").trim();
  const c = id ? S.cad.components[id] : null;
  const box = (inner) => `<div class="field"><span>${esc(t("cad.title"))}</span><div class="cad-box">${inner}</div></div>`;
  if (!c) {
    const sug = !id && Object.values(S.cad.components).find((x) => (x.inventory_ids || []).includes(d.originalId || f.id));
    return box(`<div class="muted">${esc(t("cad.none"))}${id ? " " + esc(t("cad.nofile", { id, dir: S.cad.dir || "" })) : ""}</div>
      ${sug ? `<div class="cad-sug">${esc(t("cad.suggest", { id: sug.id }))}${LIVE ? ` <button type="button" class="btn sm" data-cadlink="${esc(sug.id)}">${esc(t("cad.use"))}</button>` : ""}</div>` : ""}`);
  }
  if (c.error) return box(`<div class="form-err">${esc(t("cad.error", { file: c.file, e: c.error }))}</div>`);
  const fmt = (v) => (typeof v === "number" ? fmtNum(v) : esc(v ?? "–"));
  const unit = c.unit ? " " + c.unit : "";
  const groups = [];
  for (const x of c.dims) {
    const h = cadHuman(x, c);
    (groups.find((g) => g.key === h.group) || (groups.push({ key: h.group, title: h.groupTitle, rows: [] }), groups.at(-1))).rows.push({ x, label: h.label });
  }
  groups.sort((a, b) => (a.key === "_other") - (b.key === "_other"));
  // Number the sources in the order the table uses them, so each row can point at [1], [2] …
  const srcList = Object.values(c.sources || {});
  const srcNo = (key) => srcList.findIndex((s) => s.key === key) + 1;
  const link = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)} ↗</a>`;
  const where = (x) => {
    const s = x.ref ? c.sources?.[x.ref] : null;
    if (x.url) return link(x.url, t("cad.link"));
    if (s) return `<span class="cad-ref" title="${esc(s.title)}">[${srcNo(x.ref)}]</span>`;
    if (x.ref) return `<span class="cad-nosrc">${esc(t("cad.unknownRef", { ref: x.ref }))}</span>`;
    return x.src === "MEASURED" ? "" : `<span class="cad-nosrc">${esc(t("cad.nosrc"))}</span>`;
  };
  const badge = (src) => `<span class="badge ${SRC_CLASS[src] || "b-info"}">${esc(src)}</span>`;
  const rows = groups.map((g) => `<tr class="cad-grp"><th colspan="4">${esc(g.title)}</th></tr>` + g.rows.map(({ x, label }) => `<tr>
    <td><div class="cad-label">${esc(label)}</div><div class="cad-code mono">${esc(x.name)}</div>${x.note ? `<div class="cad-note">${esc(x.note)}</div>` : ""}</td>
    <td class="num"><b>${fmt(x.v)}</b>${typeof x.v === "number" ? `<small>${esc(unit)}</small>` : ""}</td>
    <td class="num">${x.unc != null ? "±" + fmt(x.unc) : "–"}</td>
    <td class="cad-src">${x.src ? badge(x.src) : ""}<div class="cad-where">${where(x)}</div></td></tr>`).join("")).join("");
  const used = [...new Set(c.dims.map((x) => x.src).filter(Boolean))];
  const missing = c.dims.filter((x) => x.src !== "MEASURED" && !x.url && !(x.ref && c.sources?.[x.ref])).length;
  const sourcesHtml = `<div class="cad-sources"><div class="cad-sub">${esc(t("cad.sources"))}</div>
    ${srcList.length ? `<ol>${srcList.map((s) => `<li>${esc(s.title)}${s.read ? ` <span class="muted">(${esc(t("cad.read", { d: s.read }))})</span>` : ""}
      <div>${s.url ? link(s.url, s.url) : `<span class="cad-nosrc">${esc(t("cad.nolink"))}</span>`}</div></li>`).join("")}</ol>` : `<div class="muted">${esc(t("cad.nosources"))}</div>`}
    ${missing ? `<div class="cad-nosrc">${esc(t("cad.missingCount", { n: missing }))}</div>` : ""}</div>
    <div class="cad-legend"><div class="cad-sub">${esc(t("cad.legend"))}</div>${used.map((s) => `<div>${badge(s)} ${esc(t("src." + s) === "src." + s ? s : t("src." + s))}</div>`).join("")}</div>`;
  const more = [c.frame && `<details><summary>${esc(t("cad.frame"))}</summary><p>${esc(cadText(c.frame))}</p></details>`,
    c.notes && `<details><summary>${esc(t("cad.about"))}</summary><p>${esc(cadText(c.notes))}</p></details>`].filter(Boolean).join("");
  return box(`<div class="cad-head"><b>${esc(cadText(c.name))}</b><span class="muted">${esc(t("cad.count", { n: c.dims.length, file: c.file }))}</span></div>
    ${more ? `<div class="cad-more">${more}</div>` : ""}
    <div class="cad-scroll"><table class="cad-dims"><thead><tr><th>${esc(t("cad.dim"))}</th><th class="num">${esc(t("cad.value"))}</th><th class="num">±</th><th>${esc(t("cad.src"))}</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${sourcesHtml}
    ${c.confirm?.length ? `<div class="cad-confirm">${esc(t("cad.confirm"))}<ul>${c.confirm.map((q) => `<li>${esc(q)}</li>`).join("")}</ul></div>` : ""}
    <small class="muted">${esc(t("cad.readonly"))}</small>`);
}
// Library texts can be a string or { en, sv }.
const cadText = (v) => (v && typeof v === "object" ? v[lang] ?? v.en ?? Object.values(v)[0] ?? "" : v ?? "");
// Readable names for script-style dimension names (pcb_l, h1_x, usb_x0 …) when the library gives no
// label/group: the last part says what is measured, the rest which feature it belongs to.
const CAD_WHAT = {
  l: ["Length", "Längd"], len: ["Length", "Längd"], w: ["Width", "Bredd"], t: ["Thickness", "Tjocklek"], h: ["Height", "Höjd"],
  d: ["Diameter", "Diameter"], od: ["Outer diameter", "Ytterdiameter"], r: ["Radius", "Radie"],
  x: ["X position", "Läge X"], y: ["Y position", "Läge Y"], z: ["Z position", "Läge Z"],
  x0: ["Starts at X", "Börjar vid X"], x1: ["Ends at X", "Slutar vid X"], y0: ["Starts at Y", "Börjar vid Y"], y1: ["Ends at Y", "Slutar vid Y"],
  z0: ["Starts at Z", "Börjar vid Z"], z1: ["Ends at Z", "Slutar vid Z"],
};
const CAD_PART = {
  pcb: ["Circuit board", "Kretskort"], hole: ["Mounting holes", "Monteringshål"], usb: ["USB jack", "USB-uttag"], dc: ["DC power jack", "DC-uttag"],
  hdr: ["Pin headers", "Stiftlister"], usb_plug: ["USB cable plug", "USB-kabelns kontakt"], dc_plug: ["DC cable plug", "DC-kabelns kontakt"],
  under: ["Clearance under the board", "Utrymme under kortet"], standoff_free: ["Free space around standoffs", "Fritt utrymme runt distanser"],
  body: ["Body", "Kropp"], shaft: ["Shaft", "Axel"], gearbox: ["Gearbox", "Växellåda"], horn: ["Servo horn", "Servoarm"], tab: ["Mounting tab", "Fästöra"],
  motor: ["Motor", "Motor"], wheel: ["Wheel", "Hjul"], cable: ["Cable", "Kabel"],
};
const pickLang = (pair) => pair[lang === "sv" ? 1 : 0];
function cadHuman(x, c) {
  const parts = x.name.split("_");
  const what = parts.length > 1 && CAD_WHAT[parts.at(-1)] ? parts.pop() : null;
  const key = parts.join("_");
  const partName = (k) => { const m = /^h(\d+)$/.exec(k); return m ? (lang === "sv" ? `Hål ${m[1]}` : `Hole ${m[1]}`) : CAD_PART[k] ? pickLang(CAD_PART[k]) : k.replace(/_/g, " "); };
  const group = x.group ?? (what ? key : "_other");
  const groupTitle = x.group ? (cadText(c.groups?.[x.group]) || partName(x.group)) : what ? partName(key) : t("cad.other");
  const label = x.label ? cadText(x.label) : what ? pickLang(CAD_WHAT[what]) : partName(key);
  return { group, groupTitle, label };
}
function readSpecs() {
  const specs = {};
  document.querySelectorAll("[data-spec-k]").forEach((k) => {
    const v = document.querySelector(`[data-spec-v="${k.dataset.specK}"]`);
    if (k.value.trim()) specs[k.value.trim()] = v.value.trim();
  });
  return specs;
}
function syncForm() {
  const form = $("#itemForm"); if (!form || !drawer) return;
  const f = drawer.form;
  for (const el of form.elements) {
    if (!el.name || el.name === "_file") continue;
    if (el.name === "verified") f.verified = el.checked ? undefined : false;
    else f[el.name] = el.value;
  }
  f.specs = readSpecs();
}
function autoId() {
  const f = drawer.form;
  if (drawer.idTouched) return;
  // ids use the canonical (English) words so they don't depend on the UI language
  const base = drawer.file === "filament"
    ? [f.material, canon(VOCAB.colors, f.color) ?? f.color, canon(VOCAB.finishes, f.finish) ?? f.finish, f.brand].filter(Boolean).join(" ")
    : f.name;
  f.id = slug(base);
  const el = $("#itemForm [name=id]"); if (el) el.value = f.id;
}

async function api(method, path, body) {
  const res = await fetch(path, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || res.statusText); e.status = res.status; throw e; }
  return data;
}
function expectFor(...files) { const e = {}; for (const f of files) if (f && S.versions[f]) e[f] = S.versions[f]; return e; }

async function saveDrawer() {
  if (drawer?.kind === "project") return saveProjectDrawer();
  if (drawer?.kind === "build") return confirmBuild();
  if (!drawer || saving) return;
  syncForm();
  const d = drawer, f = { ...d.form };
  if (d.file === "filament" && !f.name) f.name = filamentTitle(f);
  if (!f.id) f.id = slug(d.file === "filament" ? [f.material, f.color, f.finish].join(" ") : f.name);
  delete f._file;
  const prevFile = d.originalId ? S.items.find((i) => i.id === d.originalId)?._file : null;
  saving = true; renderDrawerKeepScroll();
  try {
    const r = d.mode === "new"
      ? await api("POST", "/api/items", { file: d.file, item: f, expect: expectFor(d.file) })
      : await api("PUT", "/api/items/" + encodeURIComponent(d.originalId), { file: d.file, item: f, expect: expectFor(d.file, prevFile) });
    S = normalize(r.state);
    toast(d.mode === "new" ? t("t.added", { n: r.item.name }) : t("t.saved"));
    saving = false; closeDrawer(true); renderShell();
    if (d.after) await afterRestock(d.after, r.item?.id);
  } catch (e) {
    saving = false;
    if (e.status === 409) { toast(t("t.conflict"), true); await loadState(true); drawer && (drawer.error = t("t.conflict")); }
    else if (drawer) drawer.error = t("t.error", { e: e.message });
    renderDrawerKeepScroll();
  }
}
async function deleteCurrent() {
  if (drawer?.kind === "project") return deleteProjectDrawer();
  const d = drawer;
  if (!d.armed) { d.armed = true; syncForm(); renderDrawerKeepScroll(); return; }
  const prev = S.items.find((i) => i.id === d.originalId);
  try {
    const r = await api("DELETE", "/api/items/" + encodeURIComponent(d.originalId), { expect: expectFor(prev?._file) });
    S = normalize(r.state); deletedToast(prev?.name || d.originalId, r.undo); closeDrawer(true); renderShell();
  } catch (e) {
    if (e.status === 409) { toast(t("t.conflict"), true); await loadState(true); }
    else toast(t("t.error", { e: e.message }), true);
  }
}
async function step(id, dir) {
  const it = S.items.find((i) => i.id === id); if (!it) return;
  const inc = unitOf(it) === "g" ? 50 : 1;
  const item = { ...it, qty: Math.max(0, Number(it.qty || 0) + dir * inc) };
  delete item._file;
  it.qty = item.qty; renderContent(); // optimistic
  try { const r = await api("PUT", "/api/items/" + encodeURIComponent(id), { file: it._file, item, expect: expectFor(it._file) }); S = normalize(r.state); renderShell(); }
  catch (e) { if (e.status === 409) toast(t("t.conflict"), true); else toast(t("t.error", { e: e.message }), true); await loadState(true); }
}
function renderDrawerKeepScroll() { const b = $("#drawer .drawer-b"); const top = b ? b.scrollTop : 0; renderDrawer(); const nb = $("#drawer .drawer-b"); if (nb) nb.scrollTop = top; }

// ---------------------------------------------------------------- project editor
// A need is edited as flat form fields; the server cleans it and stores canonical values.
function guessFile(m) {
  if (m.file) return m.file;
  if (m.material || m.color || m.finish) return "filament";
  for (const f of FILES) if (m.category && VOCAB.categories[f] && canon(VOCAB.categories[f], m.category)) return f;
  return "";
}
// A source in the form has one "where" box: a web address becomes url, anything else file. A source with both keeps both.
const sourceToForm = (x = {}) => (typeof x === "string" ? { kind: "other", title: isHttp(x) ? "" : x, where: isHttp(x) ? x : "", note: "", read: "" }
  : { kind: SOURCE_KINDS.includes(x.kind) ? x.kind : x.kind ? "other" : "product", title: x.title || "", where: x.url || x.file || "", alsoFile: x.url && x.file ? x.file : "", note: x.note || "", read: x.read ? String(x.read).slice(0, 10) : "" });
function formToSource(f) {
  const w = (f.where || "").trim(), web = /^[a-z][a-z0-9+.-]*:\/\//i.test(w), file = [!web && w, f.alsoFile].filter(Boolean)[0];
  return { kind: f.kind, title: f.title, ...(web ? { url: w } : {}), ...(file ? { file } : {}), note: f.note, read: f.read };
}
function needToForm(n = {}) {
  const m = n.match || {}, file = guessFile(m);
  return { name: n.name || "", mode: n.id ? "item" : "match", id: n.id || "", qty: n.qty ?? 1, unit: n.unit ? unitLabel(n.unit) : "",
    needed: n.optional ? "optional" : n.unsure ? "unsure" : "yes", note: n.note || "", purpose: n.purpose || "", sources: (n.sources || []).map(sourceToForm), buynote: n.buy?.note || "", buygroup: n.buy?.group || "", buyprice: n.buy?.price !== undefined ? fmtPrice(n.buy.price) : "", buystage: n.buy?.stage || "explore", buyordered: n.buy?.ordered || "",
    file: m.file || "", category: m.category ? catLabel(m.category, file) : "", material: m.material || "",
    color: m.color ? colorLabel(m.color) : "", finish: m.finish ? finishLabel(m.finish) : "", brand: m.brand || "",
    tags: (m.tags || []).join(", "), specs: Object.entries(m.specs || {}).map(([k, v]) => `${specLabel(k)}=${v}`).join(", "), text: m.text || "" };
}
function formToNeed(f) {
  const n = { name: f.name, purpose: f.purpose, qty: f.qty, unit: f.unit, optional: f.needed === "optional", unsure: f.needed === "unsure", note: f.note, sources: (f.sources || []).filter((x) => [x.title, x.where, x.note].some((v) => (v || "").trim())).map(formToSource), buy: { note: f.buynote, group: f.buygroup ?? "", price: readPrice(f.buyprice ?? "") ?? f.buyprice ?? "", ...(f.buystage && f.buystage !== "explore" ? { stage: f.buystage } : {}), ...(f.buystage === "ordered" && f.buyordered ? { ordered: f.buyordered } : {}) } };
  if (f.mode === "item") n.id = f.id;
  else n.match = { file: f.file, category: f.file === "filament" ? "" : f.category, material: f.material, color: f.color, finish: f.finish, brand: f.brand, text: f.text,
    tags: f.tags.split(",").map((s) => s.trim()).filter(Boolean),
    specs: Object.fromEntries(f.specs.split(",").map((s) => s.split("=")).filter((p) => p.length >= 2 && p[0].trim()).map(([k, ...v]) => [k.trim(), v.join("=").trim()])) };
  return n;
}
function relabelNeed(n) {
  const file = n.file || guessFile({ material: n.material, color: n.color, category: n.category });
  return { unit: n.unit ? unitLabel(n.unit) : "", category: n.category ? catLabel(n.category, file) : "", color: n.color ? colorLabel(n.color) : "",
    finish: n.finish ? finishLabel(n.finish) : "",
    specs: n.specs.split(",").map((p) => p.split("=")).filter((p) => p[0].trim()).map(([k, ...v]) => `${specLabel(k.trim())}=${v.join("=").trim()}`).join(", ") };
}
function openProject(mode, p) {
  drawer = { kind: "project", mode, file: p?.file || null, version: p?.version, dirty: false, armed: false, error: "",
    form: { name: p?.name || "", notes: p?.notes || "", folder: p?.folder || "", needs: (p?.needs?.length ? p.needs : [{}]).map((n, i) => ({ ...needToForm(n), from: p?.needs?.length ? i : null })) } };
  renderDrawer(); showDrawer("[name=pname]");
}
function showDrawer(focusSel) {
  requestAnimationFrame(() => { $("#scrim").classList.add("open"); $("#drawer").classList.add("open"); setTimeout(() => $(`#drawer ${focusSel}`)?.focus(), 60); });
}
function syncProject() {
  const form = $("#projForm"); if (!form || drawer?.kind !== "project") return;
  drawer.form.name = form.querySelector("[name=pname]").value;
  drawer.form.notes = form.querySelector("[name=pnotes]").value;
  drawer.form.folder = form.querySelector("[name=pfolder]")?.value ?? drawer.form.folder;
  form.querySelectorAll(".need-card").forEach((card) => {
    const f = drawer.form.needs[Number(card.dataset.ni)];
    card.querySelectorAll("[data-nf]").forEach((el) => { f[el.dataset.nf] = el.type === "checkbox" ? el.checked : el.value; });
    card.querySelectorAll(".src-row").forEach((row) => row.querySelectorAll("[data-sf]").forEach((el) => { f.sources[Number(row.dataset.si)][el.dataset.sf] = el.value; }));
  });
}
function itemOptionLabel(it) { return `${it._file === "filament" ? filamentTitle(it) : it.name} (${fmtNum(it.qty ?? 0)} ${unitLabel(unitOf(it))})`; }

function renderProjectDrawer() {
  const d = drawer, f = d.form;
  const dl = (id, opts) => `<datalist id="${id}">${[...new Set(opts)].filter(Boolean).map((o) => `<option value="${esc(o)}">`).join("")}</datalist>`;
  const inp = (nf, val, label, attrs = "") => `<label class="field"><span>${esc(label)}</span><input data-nf="${nf}" value="${esc(val ?? "")}" ${attrs}></label>`;
  const itemSelect = (sel) => `<select data-nf="id"><option value="">${esc(t("pe.pick"))}</option>${FILES.map((file) => {
    const its = S.items.filter((i) => i._file === file); if (!its.length) return "";
    return `<optgroup label="${esc(fileLabel(file))}">${its.map((it) => `<option value="${esc(it.id)}" ${it.id === sel ? "selected" : ""}>${esc(itemOptionLabel(it))}</option>`).join("")}</optgroup>`;
  }).join("")}</select>`;
  const cards = f.needs.map((n, i) => {
    const fil = n.file === "filament";
    const matchFields = `
      <div class="row2"><label class="field"><span>${esc(t("f.section"))}</span><select data-nf="file" data-rerender><option value="">${esc(t("pe.anySection"))}</option>
        ${FILES.map((x) => `<option value="${x}" ${x === n.file ? "selected" : ""}>${esc(fileLabel(x))}</option>`).join("")}</select></label>
        ${fil ? inp("material", n.material, t("f.material"), 'list="dl-mat"') : inp("category", n.category, t("f.category"), `list="dl-cat-${n.file || "all"}"`)}</div>
      ${fil ? `<div class="row3">${inp("color", n.color, t("f.color"), 'list="dl-color"')}${inp("finish", n.finish, t("f.finish"), 'list="dl-finish"')}${inp("brand", n.brand, t("f.brand"))}</div>` : ""}
      <div class="row2">${inp("tags", n.tags, t("pe.tags"), `placeholder="${esc(t("pe.tags.ph"))}"`)}${inp("specs", n.specs, t("pe.specs"), `placeholder="${esc(t("pe.specs.ph"))}"`)}</div>`;
    return `<div class="need-card" data-ni="${i}">
      <div class="need-top"><span class="need-no">${i + 1}</span>
        <div class="seg" role="group"><button type="button" data-nmode="match" aria-pressed="${n.mode === "match"}">${esc(t("pe.mode.match"))}</button><button type="button" data-nmode="item" aria-pressed="${n.mode === "item"}">${esc(t("pe.mode.item"))}</button></div>
        <span class="spacer"></span><button type="button" class="icon-btn" data-rmneed="${i}" aria-label="${esc(t("pe.remove"))}" title="${esc(t("pe.remove"))}">${icon("x")}</button></div>
      <div class="row-need">${inp("name", n.name, t("pe.what"), `placeholder="${esc(t("pe.what.ph"))}"`)}${inp("qty", n.qty, t("f.qty"), 'type="number" min="0" step="any"')}${inp("unit", n.unit, t("f.unit"), `list="dl-unit" placeholder="${esc(unitLabel(fil ? "g" : "pcs"))}"`)}</div>
      <label class="field"><span>${esc(t("pe.purpose"))}</span><textarea data-nf="purpose" rows="2" placeholder="${esc(t("pe.purpose.ph"))}">${esc(n.purpose ?? "")}</textarea></label>
      ${n.mode === "item" ? `<label class="field"><span>${esc(t("pe.item"))}</span>${itemSelect(n.id)}<small>${esc(t("pe.item.hint"))}</small></label>` : matchFields}
      <label class="field"><span>${esc(t("pe.needed"))}</span><select data-nf="needed">${["yes", "unsure", "optional"].map((v) => `<option value="${v}" ${n.needed === v ? "selected" : ""}>${esc(v === "yes" ? t("nl.yesLong") : v === "unsure" ? t("nl.unsureLong") : t("pe.optional"))}</option>`).join("")}</select></label>
      <details class="src-edit" ${n.sources?.length ? "open" : ""}><summary>${esc(t("src.title"))}${n.sources?.length ? ` · ${n.sources.length}` : ""}</summary>
        ${(n.sources || []).map((x, si) => `<div class="src-row" data-si="${si}">
          <div class="src-top"><label class="field"><span>${esc(t("src.kind"))}</span><select data-sf="kind">${SOURCE_KINDS.map((k) => `<option value="${k}" ${k === x.kind ? "selected" : ""}>${esc(srcKind(k))}</option>`).join("")}</select></label>
            <label class="field"><span>${esc(t("src.name"))}</span><input data-sf="title" value="${esc(x.title)}"></label>
            <button type="button" class="icon-btn" data-rmsource="${si}" aria-label="${esc(t("src.remove"))}" title="${esc(t("src.remove"))}">${icon("x")}</button></div>
          <label class="field"><span>${esc(t("src.where"))}</span><input data-sf="where" value="${esc(x.where)}" placeholder="${esc(t("src.where.ph"))}" spellcheck="false"></label>
          <div class="src-top"><label class="field"><span>${esc(t("src.note"))}</span><textarea data-sf="note" rows="1">${esc(x.note)}</textarea></label>
            <label class="field"><span>${esc(t("src.date"))}</span><input type="date" data-sf="read" value="${esc(x.read)}"></label></div></div>`).join("")}
        <button type="button" class="btn sm" data-addsource>${icon("plus")}${esc(t("src.add"))}</button></details>
      <details ${n.note || n.buynote || n.buygroup || n.buyprice || n.text ? "open" : ""}><summary>${esc(t("pe.more"))}</summary>
        <label class="field"><span>${esc(t("f.notes"))}</span><textarea data-nf="note" rows="2">${esc(n.note ?? "")}</textarea></label>
        ${n.mode === "match" ? inp("text", n.text, t("pe.text"), `placeholder="${esc(t("pe.text.ph"))}"`) : ""}
        <label class="field"><span>${esc(t("sh.note"))}</span><textarea data-nf="buynote" placeholder="${esc(t("sh.note.ph"))}">${esc(n.buynote ?? "")}</textarea></label>
        ${inp("buygroup", n.buygroup, t("sh.group"), `placeholder="${esc(t("sh.group.ph"))}" title="${esc(t("sh.group.hint"))}"`)}
        ${inp("buyprice", n.buyprice, `${t("sh.price")}${currency() ? ` (${currency()})` : ""}`, `inputmode="decimal" autocomplete="off" placeholder="${esc(t("sh.price.ph"))}"`)}
        <label class="field"><span>${esc(t("buy.field"))}</span><select data-nf="buystage" data-rerender>${BUY_STAGES.map((v) => `<option value="${v}" ${n.buystage === v ? "selected" : ""}>${esc(t("buy." + v))}</option>`).join("")}</select></label>
        ${n.buystage === "ordered" ? inp("buyordered", n.buyordered, t("buy.orderedOn"), 'type="date"') : ""}
      </details></div>`;
  }).join("");
  $("#drawer").innerHTML = `
    <div class="drawer-h">${icon("projects")}<h2>${esc(d.mode === "new" ? t("pe.new") : f.name || t("pe.edit"))}</h2>
      <button class="icon-btn" data-act="close" aria-label="${esc(t("d.close"))}">${icon("x")}</button></div>
    <form class="drawer-b" id="projForm" autocomplete="off" novalidate>
      ${d.error ? `<div class="form-err">${esc(d.error)}</div>` : ""}
      <label class="field"><span>${esc(t("pe.name"))} <em>*</em></span><input name="pname" value="${esc(f.name)}" placeholder="${esc(t("pe.name.ph"))}"></label>
      <label class="field"><span>${esc(t("f.notes"))}</span><textarea name="pnotes" placeholder="${esc(t("pe.notes.ph"))}">${esc(f.notes)}</textarea></label>
      <label class="field"><span>${esc(t("pe.folder"))}</span><input name="pfolder" class="mono" spellcheck="false" value="${esc(f.folder ?? "")}" placeholder="${esc(t("pe.folder.ph"))}"><small>${esc(t("pe.folder.hint"))}</small></label>
      <div class="section-t">${esc(t("pe.needs"))} · ${f.needs.length}</div>
      <small class="muted" style="margin-top:-6px">${esc(t("pe.needs.hint"))}</small>
      ${cards}
      <button type="button" class="btn" data-act="add-need" style="align-self:flex-start">${icon("plus")}${esc(t("pe.add"))}</button>
      ${dl("dl-mat", [...MATERIALS, ...S.items.map((i) => i.material)])}${dl("dl-color", vocabOptions(VOCAB.colors, S.items.map((i) => i.color)))}
      ${dl("dl-finish", vocabOptions(VOCAB.finishes, []))}${dl("dl-unit", vocabOptions(VOCAB.units, []))}
      ${dl("dl-cat-all", vocabOptions(ALL_CATS, S.items.map((i) => i.category)))}
      ${FILES.map((file) => dl(`dl-cat-${file}`, vocabOptions(catTable(file), S.items.filter((i) => i._file === file).map((i) => i.category)))).join("")}
    </form>
    <div class="drawer-f">
      ${d.mode === "edit" ? `<button class="btn danger ${d.armed ? "armed" : ""}" data-act="delete">${esc(d.armed ? t("d.confirm") : t("d.delete"))}</button>` : ""}
      <span class="spacer"></span>
      <button class="btn" data-act="close">${esc(t("d.cancel"))}</button>
      <button class="btn primary" data-act="save" ${saving ? "disabled" : ""}>${esc(t("d.save"))}</button>
    </div>`;
}

async function saveProjectDrawer() {
  if (!drawer || saving) return;
  syncProject();
  const d = drawer;
  // needFrom: where each need was before (null = new), so the server can keep drawing links on the right need.
  const project = { name: d.form.name, notes: d.form.notes, folder: d.form.folder, needs: d.form.needs.map(formToNeed), needFrom: d.form.needs.map((f) => (Number.isInteger(f.from) ? f.from : null)) };
  saving = true; renderDrawerKeepScroll();
  try {
    const r = d.mode === "new" ? await api("POST", "/api/projects", { project })
      : await api("PUT", "/api/projects/" + encodeURIComponent(d.file), { project, expect: d.version });
    S = normalize(r.state); saving = false; closeDrawer(true);
    toast(d.mode === "new" ? t("pe.created", { n: project.name }) : t("t.saved"));
    go("#/projects/" + encodeURIComponent(r.file));
  } catch (e) {
    saving = false;
    if (e.status === 409) { toast(t("t.conflict"), true); await loadState(true); }
    if (drawer) drawer.error = e.status === 409 ? t("t.conflict") : t("t.error", { e: e.message });
    renderDrawerKeepScroll();
  }
}
async function deleteProjectDrawer() {
  const d = drawer;
  if (!d.armed) { d.armed = true; syncProject(); renderDrawerKeepScroll(); return; }
  try {
    const r = await api("DELETE", "/api/projects/" + encodeURIComponent(d.file), { expect: d.version });
    S = normalize(r.state); deletedToast(d.form.name, r.undo); closeDrawer(true); go("#/projects");
  } catch (e) { toast(e.status === 409 ? t("t.conflict") : t("t.error", { e: e.message }), true); await loadState(true); }
}

// ---------------------------------------------------------------- build (use parts from stock)
function openBuild(p) {
  const picks = [];
  p.rows.forEach((r, ri) => r.from.forEach((f) => picks.push({ ri, id: f.id, name: f.name, take: f.take, unit: r.unit, need: r.need, on: !r.optional })));
  drawer = { kind: "build", file: p.file, name: p.name, how: "deduct", picks, dirty: false };
  renderDrawer(); showDrawer("[name=how]");
}
function renderBuildDrawer() {
  const d = drawer;
  const list = d.picks.length ? d.picks.map((pk, i) => `<label class="check build-row"><input type="checkbox" data-pick="${i}" ${pk.on ? "checked" : ""}>
      <span class="grow"><b>${esc(pk.name)}</b><br><span class="muted">${esc(pk.need)}</span></span>
      <span class="qty-ro">${d.how === "deduct" ? "−" : ""}${fmtNum(pk.take)} <small>${esc(unitLabel(pk.unit))}</small></span></label>`).join("")
    : `<div class="empty-mini">${esc(t("bd.none"))}</div>`;
  $("#drawer").innerHTML = `
    <div class="drawer-h">${icon("tools")}<h2>${esc(t("bd.title", { n: d.name }))}</h2><button class="icon-btn" data-act="close" aria-label="${esc(t("d.close"))}">${icon("x")}</button></div>
    <form class="drawer-b" id="buildForm" novalidate>
      <p class="muted" style="margin:0">${esc(t("bd.intro"))}</p>
      <label class="check"><input type="radio" name="how" value="deduct" ${d.how === "deduct" ? "checked" : ""}><span><b>${esc(t("bd.deduct"))}</b><br><span class="muted">${esc(t("bd.deduct.hint"))}</span></span></label>
      <label class="check"><input type="radio" name="how" value="inuse" ${d.how === "inuse" ? "checked" : ""}><span><b>${esc(t("bd.inuse"))}</b><br><span class="muted">${esc(t("bd.inuse.hint", { p: d.name }))}</span></span></label>
      <div class="section-t">${esc(t("bd.parts"))}</div>${list}
    </form>
    <div class="drawer-f"><span class="spacer"></span><button class="btn" data-act="close">${esc(t("d.cancel"))}</button>
      <button class="btn primary" data-act="save" ${saving || !d.picks.some((p) => p.on) ? "disabled" : ""}>${esc(t("bd.confirm"))}</button></div>`;
}
async function confirmBuild() {
  const d = drawer, on = d.picks.filter((p) => p.on);
  if (!on.length || saving) return;
  const changes = [];
  if (d.how === "deduct") {
    const sum = new Map(); for (const p of on) sum.set(p.id, (sum.get(p.id) || 0) + p.take);
    for (const [id, take] of sum) changes.push({ id, delta: -take });
  } else for (const id of new Set(on.map((p) => p.id))) changes.push({ id, set: { in_use: d.name } });
  saving = true;
  try { const r = await api("POST", "/api/stock/adjust", { changes }); S = normalize(r.state); saving = false; closeDrawer(true); renderShell(); toast(t(d.how === "deduct" ? "bd.done.deduct" : "bd.done.inuse", { n: changes.length })); }
  catch (e) { saving = false; toast(t("t.error", { e: e.message }), true); await loadState(true); }
}

// The stock item a need's purchase goes into: its match, or (nothing at home, so no match) the item it names by id
// or by the same name.
function stockItemFor(p, ri) {
  const r = p.rows[ri], need = p.needs?.[ri] || {};
  return (r.from[0] && S.items.find((i) => i.id === r.from[0].id)) || S.items.find((i) => i.id === (need.id || slug(need.name)));
}
// Shopping-list row -> stock: raise an item you already have, or create a new one prefilled from the need.
// Received (or bought) this way, the row's purchase stage is cleared once the need is covered.
function restock(p, ri, queue = []) {
  const r = p.rows[ri], need = p.needs?.[ri] || {}, missing = buyQty(r);
  // No match, but the item the form would create is already there (same name): raise that one instead of a clash.
  const have = stockItemFor(p, ri);
  const after = { project: p.file, need: ri, name: r.need, queue };
  // Where it came from: the row's shopping note (shop, links) goes into the item's source, after what is already there.
  const note = String(r.buy?.note ?? "").trim(), withSource = (src) => { const s = String(src ?? "").trim(); return !note || s.includes(note) ? s : [s, note].filter(Boolean).join("\n"); };
  if (have) { openDrawer("edit", have); drawer.form.qty = Number(have.qty || 0) + missing; drawer.form.source = withSource(drawer.form.source); drawer.dirty = true; drawer.after = after; renderDrawer(); return; }
  const m = need.match || {}, file = guessFile(m) || "electronics";
  const pre = { _file: file, name: need.name || "", qty: missing, unit: need.unit && need.unit !== (file === "filament" ? "g" : "pcs") ? need.unit : undefined,
    category: m.category, material: m.material, color: m.color, finish: m.finish, brand: m.brand, tags: m.tags, specs: m.specs, source: withSource("") || undefined };
  if (need.id) pre.id = need.id;
  openDrawer("new", null, pre); drawer.after = after;
}
async function afterRestock(a, itemId) {
  let p = S.projects.find((x) => x.file === a.project), r = p?.rows[a.need];
  if (!r || r.need !== a.name) return;
  // The saved item does not fit the need's description (e.g. match text "perfboard", item "Hålkort ..."): point the
  // need at that item, or the row stays unmatched and the next Received tries to create the same item again.
  if (itemId && !p.needs[a.need]?.id && !r.from.some((f) => f.id === itemId)) {
    const { match: _m, ...rest } = p.needs[a.need];
    if (!await savePlan(p, { needs: p.needs.map((n, j) => (j === a.need ? { ...rest, id: itemId } : n)) })) return;
    p = S.projects.find((x) => x.file === a.project); r = p?.rows[a.need];
    if (!r) return;
  }
  if (!r.buy?.stage) return;
  const shop = r.buy.stage === "planned"; // bought directly, never ordered
  if (r.status === "OK") { await setStage(p, [a.need], "explore", true); toast(t(shop ? "buy.boughtDone" : "buy.received", { n: r.need })); }
  else toast(t(shop ? "buy.boughtPartly" : "buy.partly", { n: r.need, m: fmtNum(r.qty - r.got) }));
  nextReceive(a.project, a.queue);
}
// "Received all": open the next row that needs a new stock item. Closing the form without saving ends the run.
function nextReceive(file, queue) {
  const p = S.projects.find((x) => x.file === file);
  for (let q = queue ?? []; p && q.length; q = q.slice(1)) {
    const r = p.rows[q[0].i];
    if (r && r.need === q[0].name && r.status !== "OK") { restock(p, q[0].i, q.slice(1)); return; }
  }
}
// The rows a bulk Received / Bought acts on: every ordered row, or the selected planned rows (all when none is).
function recvPairs(p, st) {
  const g = buyGroups(p)[st], sel = st === "planned" ? g.filter(([, i]) => ui.buySel.has(altKey(p, i))) : [];
  return sel.length ? sel : g;
}
// What the confirming second click is for; a changed selection or stage needs a new first click.
const recvKey = (p, st) => `${p.file}|${st}|${recvPairs(p, st).map(([, i]) => i).join(",")}`;
// "Received all" on the ordered stage, "Mark as bought" on the planned one: every such row that points at a stock item gets what is missing added
// to that item, and leaves the purchase list. Rows with no stock item yet then open the new-item form one at a
// time (prefilled like the row's own Received button), since the file, category and variant cannot be guessed safely.
async function receiveAll(p, st) {
  ui.recvArmed = null;
  const pairs = recvPairs(p, st), ok = pairs.filter(([r, i]) => r.from[0] ? stockItemFor(p, i) : p.needs[i]?.id && stockItemFor(p, i));
  const queue = pairs.filter((x) => !ok.includes(x)).map(([r, i]) => ({ i, name: r.need }));
  if (!ok.length) { renderContent(); nextReceive(p.file, queue); return; }
  const sum = new Map();
  for (const [r, i] of ok) { const id = stockItemFor(p, i).id; sum.set(id, (sum.get(id) || 0) + buyQty(r)); }
  try { const res = await api("POST", "/api/stock/adjust", { changes: [...sum].map(([id, delta]) => ({ id, delta })) }); S = normalize(res.state); }
  catch (e) { toast(t("t.error", { e: e.message }), true); await loadState(true); return; }
  const fresh = S.projects.find((x) => x.file === p.file);
  if (fresh) await setStage(fresh, ok.map(([, i]) => i), "explore", true);
  renderShell();
  toast(queue.length ? t("buy.receivedAll.left", { n: ok.length, m: queue.length }) : t(st === "planned" ? "buy.boughtDone" : "buy.receivedAll", { n: ok.length }));
  nextReceive(p.file, queue);
}

// ---------------------------------------------------------------- settings
function settingsView() {
  const a = S.admin;
  const row = (label, value, action = "") => `<div class="set-row"><div class="set-l">${esc(label)}</div><div class="set-v">${value}</div><div class="set-a">${action}</div></div>`;
  const code = (s) => `<code class="path">${esc(s)}</code>`;
  const skill = a ? { installed: ["b-ok", t("st.skill.ok")], missing: ["b-warn", t("st.skill.missing")], other: ["b-warn", t("st.skill.other")] }[a.skill] : null;
  const val = ui.validate;
  return `<div class="settings">
    <section class="panel"><div class="panel-h"><h2>${esc(t("st.appearance"))}</h2></div>
      ${row(t("lang"), `<div class="seg"><button data-lang="sv" aria-pressed="${lang === "sv"}">Svenska</button><button data-lang="en" aria-pressed="${lang === "en"}">English</button></div>`)}
      ${row(t("theme"), `<div class="seg">${["auto", "light", "dark"].map((m) => `<button data-theme-set="${m}" aria-pressed="${theme === m}">${icon(m === "light" ? "sun" : m === "dark" ? "moon" : "auto")}${esc(t("theme." + m))}</button>`).join("")}</div>`)}
      ${row(t("st.currency"), `<input class="set-input" data-currency value="${esc(currency())}" placeholder="kr, €, $ …" maxlength="8" autocomplete="off" aria-label="${esc(t("st.currency"))}"><small class="muted">${esc(t("st.currency.hint"))}</small>`)}
    </section>
    ${a ? `<section class="panel"><div class="panel-h"><h2>${esc(t("st.data"))}</h2></div>
      ${row(t("st.dataDir"), code(a.dataDir) + `<small class="muted">${esc(t("st.dataDir.hint"))}</small>`, `<button class="btn sm" data-copy="${esc(a.dataDir)}">${icon("copy")}${esc(t("st.copy"))}</button>`)}
      ${row(t("st.check"), val ? (val.errors.length ? `<div class="form-err">${val.errors.map(esc).join("<br>")}</div>` : `<span class="badge b-ok">${esc(t("st.check.ok", { n: val.count }))}</span>`) : `<span class="muted">${esc(t("st.check.hint"))}</span>`,
        `<button class="btn sm" data-act="admin:validate">${esc(t("st.check.run"))}</button>`)}
      ${row(t("st.cad"), (S.cad.dir ? code(S.cad.dir) : "") + `<small class="muted">${S.cad.exists === false ? `<span class="badge b-warn">${esc(t("st.cad.nodir"))}</span> ` : ""}${esc(t("st.cad.count", { n: Object.keys(S.cad.components).length, l: S.items.filter((i) => i.cad_component && S.cad.components[i.cad_component]).length }))}${a.cadWarnings?.length ? ` · <span class="badge b-warn" title="${esc(a.cadWarnings.join("\n"))}">${esc(t("st.cad.warn", { n: a.cadWarnings.length }))}</span>` : ""}</small><small class="muted">${esc(t("st.cad.hint"))}</small>`,
        `<button class="btn sm" data-act="nav:attention/nocad">${esc(t("st.cad.show"))}</button>`)}
      ${row(t("st.snapshot"), code(a.snapshot) + `<small class="muted">${esc(t("st.snapshot.hint"))}</small>`, `<button class="btn sm" data-act="admin:snapshot">${esc(t("st.snapshot.run"))}</button>`)}
    </section>
    <section class="panel"><div class="panel-h"><h2>${esc(t("st.ai"))}</h2></div>
      <div class="hint" style="padding-top:12px">${esc(t("st.ai.intro"))}</div>
      ${row(t("st.skill"), `<span class="badge ${skill[0]}">${esc(skill[1])}</span> ${code(a.skillPath)}<small class="muted">${esc(t("st.skill.hint"))}</small>`, `<button class="btn sm ${a.skill === "installed" ? "" : "primary"}" data-act="admin:skill">${esc(a.skill === "installed" ? t("st.skill.update") : t("st.skill.install"))}</button>`)}
      ${row(t("st.hook"), `<span class="badge ${a.hook === "installed" ? "b-ok" : "b-warn"}">${esc(t(a.hook === "installed" ? "st.hook.ok" : "st.hook.missing"))}</span> ${code(a.hookPath)}<small class="muted">${esc(t("st.hook.hint"))}</small>`,
        a.hook === "installed" ? `<button class="btn sm" data-act="admin:hook-remove">${esc(t("st.hook.remove"))}</button>` : `<button class="btn sm" data-act="admin:hook">${esc(t("st.hook.install"))}</button>`)}
    </section>
    ${a.desktop ? `<section class="panel"><div class="panel-h"><h2>${esc(t("st.desktop"))}</h2></div>
      <div class="hint" style="padding-top:12px">${esc(t("st.desktop.intro"))}</div>
      ${a.desktop.supported
        ? row(t("st.desktop.shortcut"), `<span class="badge ${a.desktop.installed ? "b-ok" : "b-warn"}">${esc(t(a.desktop.installed ? "st.desktop.ok" : "st.desktop.missing"))}</span> ${code(a.desktop.path)}`,
          (a.desktop.installed ? `<button class="btn sm" data-act="admin:desktop-remove">${esc(t("st.desktop.remove"))}</button> ` : "") +
          `<button class="btn sm ${a.desktop.installed ? "" : "primary"}" data-act="admin:desktop">${esc(t(a.desktop.installed ? "st.desktop.update" : "st.desktop.install"))}</button>`)
        : row(t("st.desktop.shortcut"), `<span class="muted">${esc(t("st.desktop.other"))}</span>`)}
    </section>` : ""}` : `<section class="panel"><div class="hint">${esc(t("ro.banner"))} <code>node inv.mjs app</code></div></section>`}
    <section class="panel"><div class="panel-h"><h2>${esc(t("st.keys"))}</h2></div>
      ${row(t("st.key.search"), "<kbd>/</kbd>")}${row(t("st.key.new"), "<kbd>N</kbd>")}${row(t("st.key.save"), "<kbd>Ctrl</kbd> + <kbd>Enter</kbd>")}${row(t("st.key.close"), "<kbd>Esc</kbd>")}${LIVE ? row(t("st.key.undo"), "<kbd>Ctrl</kbd> + <kbd>Z</kbd>") : ""}
    </section>
    ${a ? `<div class="muted" style="font-size:12px;padding:4px 2px">maker-inventory · Node ${esc(a.node)} · ${esc(a.toolDir)}</div>` : ""}
  </div>`;
}
async function adminAction(what) {
  try {
    if (what === "validate") { ui.validate = await api("POST", "/api/admin/validate", {}); renderContent(); }
    else if (what === "snapshot") { await api("POST", "/api/admin/snapshot", {}); toast(t("st.snapshot.done")); }
    else if (what === "desktop" || what === "desktop-remove") { const r = await api("POST", "/api/admin/desktop", { remove: what === "desktop-remove" }); S = normalize(r.state); renderShell(); toast(t(what === "desktop" ? "st.desktop.done" : "st.desktop.removed")); }
    else if (what === "hook" || what === "hook-remove") { const r = await api("POST", "/api/admin/hook", { remove: what === "hook-remove" }); S = normalize(r.state); renderShell(); toast(t(what === "hook" ? "st.hook.done" : "st.hook.removed")); }
    else if (what === "skill") { const r = await api("POST", "/api/admin/install-skill", {}); S = normalize(r.state); renderShell(); toast(t("st.skill.done")); }
  } catch (e) { toast(t("t.error", { e: e.message }), true); }
}

// ---------------------------------------------------------------- live sync
async function loadState(quiet) {
  if (!LIVE) return;
  try { S = normalize(await api("GET", "/api/state")); renderShell(); if (!quiet) toast(t("t.reloaded")); }
  catch { toast(t("t.offline"), true); }
}
let offline = false;
async function poll() {
  if (!LIVE || document.hidden || saving) return;
  try {
    const { version } = await api("GET", "/api/version");
    offline = false;
    if (version !== S.version) {
      const focusId = document.activeElement?.id;
      await loadState(!!drawer);
      if (focusId === "q") { const q = $("#q"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    }
  } catch { if (!offline) { offline = true; toast(t("t.offline"), true); } }
}

// ---------------------------------------------------------------- toasts
// A toast can carry one action button (e.g. Undo); those stay longer.
function toast(msg, err, action, key) {
  const el = document.createElement("div");
  el.className = "toast" + (err ? " err" : "") + (action ? " has-act" : ""); if (key) el.dataset.key = key;
  const span = document.createElement("span"); span.textContent = msg; el.appendChild(span);
  if (action) {
    const b = document.createElement("button"); b.className = "toast-act"; b.innerHTML = icon("undo") + esc(action.label);
    b.addEventListener("click", () => { el.remove(); action.run(); }); el.appendChild(b);
  }
  $("#toasts").appendChild(el);
  setTimeout(() => el.remove(), err ? 6000 : action ? 8000 : 2600);
}

// ---------------------------------------------------------------- events
document.addEventListener("click", (e) => {
  const tEl = e.target;
  const stepBtn = tEl.closest("[data-step]");
  if (stepBtn) { e.stopPropagation(); step(stepBtn.dataset.id, Number(stepBtn.dataset.step)); return; }
  if (tEl.closest("[data-stop]")) return;
  const peek = tEl.closest("[data-buypeek]");
  if (peek) { e.preventDefault(); goToShopRow(peek.dataset.buypeek); return; }
  const langBtn = tEl.closest("[data-lang]");
  if (langBtn) {
    const prevLang = lang;
    if (drawer?.kind === "project") syncProject();
    lang = langBtn.dataset.lang; store.set("lang", lang); document.documentElement.lang = lang; renderShell();
    if (drawer?.kind === "item") { syncForm(); localizeForm(drawer.form, drawer.file); }
    if (drawer?.kind === "project" && prevLang !== lang) drawer.form.needs = drawer.form.needs.map((n) => ({ ...n, ...relabelNeed(n) }));
    if (drawer) renderDrawerKeepScroll();
    return;
  }
  if (tEl.closest(".idea [data-grip]")) { e.preventDefault(); return; }
  const favBtn = tEl.closest("[data-ideafav]");
  if (favBtn) { e.preventDefault(); favIdea(favBtn.dataset.ideafav); return; }
  const tagBtn = tEl.closest("[data-ideatag]");
  if (tagBtn) { const g = tagBtn.dataset.ideatag; ui.ideaTags.has(g) ? ui.ideaTags.delete(g) : ui.ideaTags.add(g); drawIdeas(); return; }
  const formTag = tEl.closest("[data-ideaformtag]");
  if (formTag && ui.ideaEdit) {
    const g = formTag.dataset.ideaformtag, tags = splitTags(ui.ideaEdit.tags), on = !tags.includes(g);
    ui.ideaEdit.tags = (on ? [...tags, g] : tags.filter((x) => x !== g)).join(", ");
    formTag.closest("form").elements.tags.value = ui.ideaEdit.tags; formTag.setAttribute("aria-pressed", on); return;
  }
  const copyBtn = tEl.closest("[data-copy]");
  if (copyBtn) { navigator.clipboard?.writeText(copyBtn.dataset.copy).then(() => toast(t("st.copied"))); return; }
  const nmode = tEl.closest("[data-nmode]");
  if (nmode) { syncProject(); const n = drawer.form.needs[Number(nmode.closest(".need-card").dataset.ni)]; n.mode = nmode.dataset.nmode; drawer.dirty = true; renderDrawerKeepScroll(); return; }
  const addSrc = tEl.closest("[data-addsource]"), rmSrc = tEl.closest("[data-rmsource]");
  if (addSrc || rmSrc) {
    syncProject();
    const ni = Number((addSrc || rmSrc).closest(".need-card").dataset.ni), list = drawer.form.needs[ni].sources;
    if (rmSrc) list.splice(Number(rmSrc.dataset.rmsource), 1); else list.push(sourceToForm());
    drawer.dirty = true; renderDrawerKeepScroll();
    const card = document.querySelector(`.need-card[data-ni="${ni}"]`), d = card?.querySelector(".src-edit");
    if (d) { d.open = true; if (addSrc) [...d.querySelectorAll("[data-sf=title]")].pop()?.focus(); }
    return;
  }
  const rmNeed = tEl.closest("[data-rmneed]");
  if (rmNeed) { syncProject(); drawer.form.needs.splice(Number(rmNeed.dataset.rmneed), 1); drawer.dirty = true; renderDrawerKeepScroll(); return; }
  const themeBtn = tEl.closest("[data-theme-set]");
  if (themeBtn) { theme = themeBtn.dataset.themeSet; store.set("theme", theme); applyTheme(); renderShell(); return; }
  const sortTh = tEl.closest("[data-sort]");
  if (sortTh) { const k = sortTh.dataset.sort; ui.sort = { key: k, dir: ui.sort.key === k ? -ui.sort.dir : 1 }; renderContent(); return; }
  const cat = tEl.closest("[data-cat]");
  if (cat) { ui.category = cat.dataset.cat; renderContent(); return; }
  const rmTag = tEl.closest("[data-rmtag]");
  if (rmTag) { syncForm(); drawer.form.tags.splice(Number(rmTag.dataset.rmtag), 1); drawer.dirty = true; renderDrawerKeepScroll(); return; }
  const rmSpec = tEl.closest("[data-rmspec]");
  if (rmSpec) { syncForm(); const k = $(`[data-spec-k="${rmSpec.dataset.rmspec}"]`).value.trim(); delete drawer.form.specs[k]; drawer.dirty = true; renderDrawerKeepScroll(); return; }
  if (tEl.closest("#tagsBox")) { $("#tagIn")?.focus(); }
  const cadBtn = tEl.closest("[data-cadlink]");
  if (cadBtn && drawer?.kind === "item") { syncForm(); drawer.form.cad_component = cadBtn.dataset.cadlink; drawer.dirty = true; renderDrawerKeepScroll(); return; }
  // drawings
  const pd = curProj();
  if (!tEl.closest(".head-dd")) closeHeadMenu();
  const hm = tEl.closest("[data-headmenu]");
  if (hm) {
    const kind = hm.dataset.headmenu, was = ui.headMenu;
    closeHeadMenu();
    if (was !== kind) { ui.headMenu = kind; renderContent(); $(`[data-headmenu="${kind}"]`)?.focus(); }
    return;
  }
  if (pd && !tEl.closest(".part-menu")) document.querySelector(".part-menu")?.remove();
  const dtab = tEl.closest("[data-drawtab]");
  if (dtab && pd) { ui.drawingTab.set(pd.file, Number(dtab.dataset.drawtab)); ui.drawMap = null; renderContent(); return; }
  const dzoom = tEl.closest("[data-drawzoom]");
  if (dzoom && pd) { const k = drawKey(pd, curDrawing(pd)), z = ui.drawZoom.get(k) ?? 1, d = Number(dzoom.dataset.drawzoom);
    ui.drawZoom.set(k, d === 0 ? 1 : Math.min(4, Math.max(0.5, Math.round((z + d * 0.25) * 100) / 100))); renderContent(); return; }
  if (tEl.closest("[data-drawreload]") && pd) { drawingCache.delete(drawKey(pd, curDrawing(pd))); renderContent(); return; }
  const dmap = tEl.closest("[data-drawmap]");
  if (dmap) { ui.drawMap = ui.drawMap === dmap.dataset.drawmap ? null : dmap.dataset.drawmap; renderContent(); return; }
  const drm = tEl.closest("[data-drawremove]");
  if (drm && pd) { const k = drawKey(pd, Number(drm.dataset.drawremove));
    if (ui.drawArmed !== k) { ui.drawArmed = k; renderContent(); return; }
    ui.drawArmed = null; drawingCache.clear(); ui.drawingTab.set(pd.file, 0);
    savePlan(pd, { drawings: pd.drawings.filter((_, j) => j !== Number(drm.dataset.drawremove)) }); return; }
  const dpart = tEl.closest(".draw-part, .draw-label");
  if (dpart && pd) {
    const idx = curDrawing(pd);
    if (ui.drawMap === drawKey(pd, idx)) openPartMenu(pd, idx, dpart.dataset.label, dpart);
    else if (dpart.dataset.need !== undefined) goToNeed(pd, Number(dpart.dataset.need));
    return;
  }
  const nt = !tEl.closest("a") && tEl.closest("[data-notestoggle]");
  if (nt) { const k = nt.dataset.notestoggle; ui.notesOpen.has(k) ? ui.notesOpen.delete(k) : ui.notesOpen.add(k); renderContent(); return; }
  const lk = tEl.closest("[data-logkind]");
  if (lk) { ui.logKind = lk.dataset.logkind; renderContent(); return; }
  if (tEl.closest("[data-logorder]")) { ui.logOldest = !ui.logOldest; renderContent(); return; }
  if (pd && tEl.closest("[data-clopen]")) { openClaude(pd, { session: tEl.closest("[data-clopen]").dataset.clopen }); return; }
  if (pd && tEl.closest("[data-clcancel]")) { closeHeadMenu(); return; }
  if (pd && tEl.closest("[data-clnew]")) {
    if (pd.folder) openClaude(pd, {}); else { ui.headMenu = "cl"; renderContent(); $("[data-clfolder] input")?.focus(); }
    return;
  }
  if (tEl.closest("[data-artedit]") && pd) { ui.artEdit = ui.artEdit === pd.file ? null : pd.file; renderContent(); return; }
  const arm = tEl.closest("[data-artremove]");
  if (arm && pd) { savePlan(pd, { artifacts: (pd.artifacts || []).filter((_, j) => j !== Number(arm.dataset.artremove)) }); return; }
  const gtab = tEl.closest("[data-guidetab]");
  if (gtab && pd) { ui.guideTab.set(pd.file, Number(gtab.dataset.guidetab)); ui.guideArmed = null; renderContent(); return; }
  if (tEl.closest("[data-guidereload]") && pd) { ui.guideNonce = Date.now(); renderContent(); return; }
  const grm = tEl.closest("[data-guideremove]");
  if (grm && pd) { const k = pd.file + "#" + grm.dataset.guideremove;
    if (ui.guideArmed !== k) { ui.guideArmed = k; renderContent(); return; }
    ui.guideArmed = null; ui.guideTab.set(pd.file, 0);
    savePlan(pd, { guides: pd.guides.filter((_, j) => j !== Number(grm.dataset.guideremove)) }); return; }
  const ggo = tEl.closest("[data-guidego]");
  if (ggo && pd) ui.guideTab.set(pd.file, Number(ggo.dataset.guidego));
  const dgo = tEl.closest("[data-drawgo]");
  if (dgo && pd) ui.drawingTab.set(pd.file, Number(dgo.dataset.drawgo));
  const sid = tEl.closest("[data-showindrawing]");
  if (sid && pd) { showNeedInDrawing(pd, Number(sid.dataset.showindrawing)); return; }
  // printed parts
  const pstep = tEl.closest("[data-printstep]");
  if (pstep && pd) { const i = Number(pstep.dataset.printstep), dd = Number(pstep.dataset.d);
    savePlan(pd, { prints: pd.prints.map((x, j) => (j === i ? { ...x, done: Math.max(0, Math.min(x.qty, x.done + dd)) } : x)) }); return; }
  const prm = tEl.closest("[data-printrm]");
  if (prm && pd) { savePlan(pd, { prints: pd.prints.filter((_, j) => j !== Number(prm.dataset.printrm)) }); return; }
  const pf = tEl.closest("[data-printfilter]");
  if (pf && pd) { ui.printFilter.set(pd.file, pf.dataset.printfilter); renderContent(); return; }
  if (tEl.closest("[data-printimport]") && pd) { importPrintList(pd, pd.print_report); return; }
  const allBtn = tEl.closest("[data-needall]");
  const tsort = tEl.closest("[data-tsort]");
  if (tsort) { const [tb, k] = tsort.dataset.tsort.split(":"), s = ui.tableSort[tb];
    ui.tableSort[tb] = s?.key !== k ? { key: k, dir: 1 } : s.dir > 0 ? { key: k, dir: -1 } : null; renderContent(); return; }
  const keep = tEl.closest("[data-keeporder]");
  if (keep) { keepSortedOrder(keep.dataset.keeporder, S.projects.find((x) => x.file === keep.dataset.file)); return; }
  if (allBtn) { const p = S.projects.find((x) => x.file === allBtn.dataset.needall); if (p) { const keys = p.rows.map((_, i) => needKey(p, i)); const all = keys.every((k) => ui.needsOpen.has(k)); keys.forEach((k) => (all ? ui.needsOpen.delete(k) : ui.needsOpen.add(k))); renderContent(); } return; }
  const needRow = tEl.closest("[data-needtoggle]") || (!tEl.closest("a, button, input, select, label") && tEl.closest("tr[data-needrow]"));
  if (needRow) { const k = needRow.dataset.needtoggle || needRow.dataset.needrow; ui.needsOpen.has(k) ? ui.needsOpen.delete(k) : ui.needsOpen.add(k); renderContent(); return; }
  const doneBtn = tEl.closest("[data-donetoggle]");
  if (doneBtn) { const k = doneBtn.dataset.donetoggle; ui.showDone.has(k) ? ui.showDone.delete(k) : ui.showDone.add(k); renderContent(); return; }
  const altBtn = tEl.closest("[data-alts]");
  if (altBtn) { const k = altBtn.dataset.alts; ui.altsOpen.has(k) ? ui.altsOpen.delete(k) : ui.altsOpen.add(k); renderContent(); return; }
  // project planning
  const pp = curProj();
  const fold = tEl.closest("[data-todofold]");
  if (fold && pp) { const g = fold.dataset.todofold; ui.todoFold.set(pp.file + "\n" + g, !todoGroupOpen(pp, g)); renderContent(); return; }
  const rmTodo = tEl.closest("[data-rmtodo]");
  if (rmTodo && pp) { savePlan(pp, { todos: pp.todos.filter((_, i) => i !== Number(rmTodo.dataset.rmtodo)) }); return; }
  const lvlBtn = tEl.closest("[data-needlvl]");
  if (lvlBtn && pp) { cycleNeeded(pp, Number(lvlBtn.dataset.needlvl)); return; }
  // Expand or fold a shopping row's note: the note mark, or a click anywhere on the row's line.
  const shopToggle = tEl.closest("[data-shoptoggle]") || (!tEl.closest("a, button, input, label, textarea") && tEl.closest(".shop-row.has-note > .shop-line"));
  if (shopToggle && pp) {
    const k = altKey(pp, Number(shopToggle.dataset.shoptoggle ?? shopToggle.closest("[data-shoprow]").dataset.shoprow));
    ui.shopOpen.has(k) ? ui.shopOpen.delete(k) : ui.shopOpen.add(k); renderContent(); return;
  }
  const noteBtn = !tEl.closest("a") && tEl.closest("[data-shopnote]");
  if (noteBtn && pp) { ui.shopEdit = altKey(pp, Number(noteBtn.dataset.shopnote)); ui.shopDraft = null; renderContent(); const ta = $("[data-shopdraft]"); ta?.focus(); ta?.setSelectionRange(ta.value.length, ta.value.length); return; }
  if (tEl.closest("[data-shopcancel]")) { ui.shopEdit = null; ui.shopDraft = null; renderContent(); return; }
  const imgBtn = tEl.closest("[data-img]");
  if (imgBtn) { ui.lightbox = Number(imgBtn.dataset.img); ui.lbArmed = false; renderLightbox(); document.querySelector(".lightbox [data-lbclose]")?.focus(); return; }
  if (tEl.closest(".lightbox")) {
    const go1 = tEl.closest("[data-lbgo]");
    if (go1 && pp) { ui.lightbox = (ui.lightbox + Number(go1.dataset.lbgo) + pp.images.length) % pp.images.length; ui.lbArmed = false; renderLightbox(); return; }
    if (tEl.closest("[data-lbdel]") && pp) { if (!ui.lbArmed) { ui.lbArmed = true; renderLightbox(); } else deleteImage(pp, ui.lightbox); return; }
    if (tEl.closest("[data-lbclose]") || tEl.matches(".lightbox, .lb-stage")) { ui.lightbox = null; ui.lbArmed = false; renderLightbox(); }
    return;
  }
  const open = tEl.closest("[data-open]");
  if (open && !tEl.closest(".drawer")) { e.preventDefault(); const it = S.items.find((i) => i.id === open.dataset.open); if (it) openDrawer(LIVE ? "edit" : "view", it); return; }
  if (tEl.id === "scrim") { closeDrawer(); return; }
  const act = tEl.closest("[data-act]")?.dataset.act;
  if (!act) return;
  const curProject = () => S.projects.find((x) => x.file === route.project) || S.projects[0];
  if (act === "new") openDrawer("new");
  else if (act === "new-project") openProject("new");
  else if (act === "edit-project") openProject("edit", curProject());
  else if (act === "build-project") openBuild(curProject());
  else if (act === "example-project") api("POST", "/api/projects", { example: true }).then((r) => { S = normalize(r.state); go("#/projects/" + encodeURIComponent(r.file)); }, (e) => toast(t("t.error", { e: e.message }), true));
  else if (act.startsWith("restock:")) restock(curProject(), Number(act.slice(8)));
  else if (act.startsWith("receive:")) restock(curProject(), Number(act.slice(8)));
  else if (act === "receive-all") { const p = curProject(), st = curStage(), k = recvKey(p, st); if (ui.recvArmed === k) receiveAll(p, st); else { ui.recvArmed = k; renderContent(); } }
  else if (act.startsWith("stage-")) { const [st, i] = act.slice(6).split(":"); setStage(curProject(), [Number(i)], st); }
  else if (act === "order-sel") { const p = curProject(), g = buyGroups(p).planned.map(([, i]) => i), sel = g.filter((i) => ui.buySel.has(altKey(p, i))); setStage(p, sel.length ? sel : g, "ordered"); }
  else if (act.startsWith("del-need:")) deleteNeedRow(curProject(), Number(act.slice(9)));
  else if (act === "new-idea") editIdea();
  else if (act === "idea-dir") { store.set("ideaDesc", ideaDesc() ? "0" : "1"); renderContent(); $(".idea-dir")?.focus(); }
  else if (act === "idea-keep") orderIdeas(sortIdeas(S.ideas).map((x) => x.id)).then((ok) => { if (ok) { store.set("ideaSort", "nr"); store.set("ideaDesc", "0"); renderContent(); toast(t("mv.kept")); } });
  else if (act === "idea-clear") { clearIdeaFilter(); renderContent(); }
  else if (act === "idea-cancel") { ui.ideaEdit = null; renderContent(); }
  else if (act.startsWith("idea-edit:")) editIdea(S.ideas.find((x) => x.id === act.slice(10)));
  else if (act.startsWith("idea-proj:")) ideaToProject(act.slice(10));
  else if (act.startsWith("idea-del:")) deleteIdea(act.slice(9));
  else if (act.startsWith("trash-restore:")) restoreTrash(act.slice(14));
  else if (act.startsWith("trash-purge:")) purgeTrash(act.slice(12));
  else if (act === "trash-empty") { if (ui.trashArmed) purgeTrash(); else { ui.trashArmed = true; renderContent(); } }
  else if (act === "add-need") { syncProject(); drawer.form.needs.push(needToForm({})); drawer.dirty = true; renderDrawerKeepScroll(); const cards = document.querySelectorAll(".need-card"); cards[cards.length - 1]?.scrollIntoView({ block: "nearest" }); cards[cards.length - 1]?.querySelector("[data-nf=name]")?.focus(); }
  else if (act.startsWith("admin:")) adminAction(act.slice(6));
  else if (act === "close") closeDrawer();
  else if (act === "save") saveDrawer();
  else if (act === "delete") deleteCurrent();
  else if (act === "copy-shop") {
    const p = S.projects.find((x) => x.file === route.project) || S.projects[0];
    navigator.clipboard?.writeText(shoppingMarkdown(p)).then(() => toast(t("proj.copied")), () => toast(shoppingMarkdown(p)));
  } else if (act.startsWith("nav:")) { query = ""; go("#/" + act.slice(4)); }
});
// Navigate; hashchange doesn't fire for the current hash, so render directly then.
function go(hash) {
  if (location.hash === hash || (hash === "#/" && !location.hash)) { route = parseRoute(); renderShell(); }
  else { location.hash = hash; route = parseRoute(); ui.category = ""; ui.attention = false; renderShell(); }
}

document.addEventListener("input", (e) => {
  if (e.target.id === "q") { query = e.target.value; if (route.page === "dashboard" || route.page === "file") { renderContent(); $("#app h1").textContent = route.page === "dashboard" ? (query ? t("results") : t("nav.dashboard")) : fileLabel(route.file); } return; }
  if (e.target.dataset.projq !== undefined) { ui.projQ = e.target.value; const el = $(".proj-index"); if (el) { const pos = e.target.selectionStart; renderContent(); const inp = $("[data-projq]"); if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); } } return; }
  if (e.target.dataset.logq !== undefined) { ui.logQ = e.target.value; const pp = curProj(), el = $("#log-list"); if (pp && el) el.innerHTML = logListHtml(pp); return; }
  if (ui.ideaEdit && e.target.closest("[data-ideaform]")) {
    ui.ideaEdit[e.target.name] = e.target.value;
    if (e.target.name === "tags") { const on = splitTags(e.target.value); for (const b of document.querySelectorAll("[data-ideaformtag]")) b.setAttribute("aria-pressed", on.includes(b.dataset.ideaformtag)); }
    return;
  }
  if (e.target.dataset.ideaq !== undefined) { ui.ideaQ = e.target.value; drawIdeas(); return; }
  if (e.target.dataset.shopdraft !== undefined) { ui.shopDraft = e.target.value; return; }
  if (e.target.dataset.shopprice !== undefined) { const pp = curProj(); if (pp) ui.priceDraft = { k: altKey(pp, Number(e.target.dataset.shopprice)), v: e.target.value }; return; }
  if (e.target.dataset.shopqty !== undefined) { const pp = curProj(); if (pp) ui.qtyDraft = { k: altKey(pp, Number(e.target.dataset.shopqty)), v: e.target.value }; return; }
  if (drawer?.kind === "project" && e.target.closest("#projForm")) { drawer.dirty = true; drawer.armed = false; return; }
  if (!drawer || !e.target.closest("#itemForm")) return;
  drawer.dirty = true; drawer.armed = false;
  const n = e.target.name;
  if (n === "id") drawer.idTouched = true;
  if (["name", "material", "color", "finish", "brand"].includes(n)) { drawer.form[n] = e.target.value; autoId(); }
  if (n === "color") {
    e.target.parentElement.querySelector(".sw").outerHTML = swatch(e.target.value);
    $("#drawer .drawer-h .sw")?.replaceWith(Object.assign(document.createElement("template"), { innerHTML: swatch(e.target.value, true) }).content);
  }
  if (drawer.file === "filament" && ["material", "color"].includes(n)) {
    const nameEl = $("#itemForm [name=name]"); if (nameEl) nameEl.placeholder = filamentTitle({ ...drawer.form, name: "" });
  }
  if (e.target.dataset.specK !== undefined || e.target.dataset.specV !== undefined) {
    const rows = document.querySelectorAll(".kv .r"); const last = rows[rows.length - 1];
    if (last && [...last.querySelectorAll("input")].some((i) => i.value)) { syncForm(); renderDrawerKeepScroll(); const sel = `[data-spec-${e.target.dataset.specK !== undefined ? "k" : "v"}="${e.target.dataset.specK ?? e.target.dataset.specV}"]`; const el = $(sel); el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); }
  }
});
document.addEventListener("change", (e) => {
  if (e.target.dataset.ideaset) { const k = e.target.dataset.ideaset; if (k === "sort") store.set("ideaSort", e.target.value); else ui.ideaTime = e.target.value; renderContent(); $(`[data-ideaset=${k}]`)?.focus(); return; }
  if (e.target.id === "attn") { ui.attention = e.target.checked; renderContent(); return; }
  const pp = curProj();
  if (pp && e.target.dataset.todo !== undefined) { const i = Number(e.target.dataset.todo); savePlan(pp, { todos: pp.todos.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)) }); return; }
  if (e.target.dataset.projpick !== undefined) { const p = S.projects.find((x) => x.file === e.target.value); if (p) go(projHash(p, curTab() === "buy" ? "buy" : curTab(), curTab() === "buy" ? curStage() : "")); return; }
  if (pp && e.target.dataset.buysel !== undefined) { const k = altKey(pp, Number(e.target.dataset.buysel)); e.target.checked ? ui.buySel.add(k) : ui.buySel.delete(k); renderContent(); return; }
  if (pp && e.target.dataset.buyselall !== undefined) { for (const [, i] of buyGroups(pp).planned) e.target.checked ? ui.buySel.add(altKey(pp, i)) : ui.buySel.delete(altKey(pp, i)); renderContent(); return; }
  if (pp && e.target.dataset.status !== undefined) { savePlan(pp, { status: e.target.value }); return; }
  if (pp && e.target.dataset.upload !== undefined) { const files = [...e.target.files]; e.target.value = ""; uploadImages(files); return; }
  if (pp && e.target.dataset.shopprice !== undefined) { saveShopPrice(pp, Number(e.target.dataset.shopprice), e.target); return; }
  if (pp && e.target.dataset.shopqty !== undefined) { saveShopQty(pp, Number(e.target.dataset.shopqty), e.target); return; }
  if (e.target.dataset.currency !== undefined) { store.set("currency", e.target.value.trim()); return; }
  if (pp && e.target.dataset.caption !== undefined) { const i = ui.lightbox; savePlan(pp, { images: pp.images.map((x, j) => (j === i ? { ...x, caption: e.target.value } : x)) }); return; }
  if (drawer?.kind === "build") {
    if (e.target.name === "how") drawer.how = e.target.value;
    if (e.target.dataset.pick !== undefined) drawer.picks[Number(e.target.dataset.pick)].on = e.target.checked;
    renderDrawerKeepScroll(); return;
  }
  if (drawer?.kind === "project" && e.target.closest("#projForm")) {
    drawer.dirty = true; drawer.armed = false;
    if (e.target.dataset.rerender !== undefined) { syncProject(); renderDrawerKeepScroll(); }
    if (e.target.dataset.nf === "id" && e.target.value) {
      const card = e.target.closest(".need-card"), nameEl = card.querySelector("[data-nf=name]");
      const it = S.items.find((i) => i.id === e.target.value);
      if (nameEl && !nameEl.value && it) nameEl.value = it._file === "filament" ? filamentTitle(it) : it.name;
    }
    return;
  }
  if (drawer && e.target.name === "_file") { syncForm(); drawer.file = e.target.value; drawer.form._file = drawer.file; drawer.dirty = true; autoId(); renderDrawerKeepScroll(); return; }
  if (drawer && e.target.closest("#itemForm")) drawer.dirty = true;
  if (drawer?.kind === "item" && e.target.name === "cad_component") { syncForm(); renderDrawerKeepScroll(); }
});
// Add a to-do or a link from the small forms under each list.
document.addEventListener("submit", (e) => {
  const f = e.target, pp = curProj();
  if (f.matches("[data-ideaform]")) { e.preventDefault(); saveIdea(); return; }
  if (pp && f.matches("[data-shopform]")) { e.preventDefault(); saveShopNote(pp, Number(f.dataset.shopform), f.querySelector("textarea").value); return; }
  if (pp && f.matches("[data-adddrawing]")) {
    e.preventDefault();
    const file = f.file.value.trim(), title = f.title.value.trim(); if (!file) return;
    drawingCache.clear(); ui.drawingTab.set(pp.file, pp.drawings.length);
    savePlan(pp, { drawings: [...pp.drawings, { title, file }] }); return;
  }
  if (pp && f.matches("[data-clfolder]")) { e.preventDefault(); openClaude(pp, { folder: f.folder.value }); return; }
  if (pp && f.matches("[data-addartifact]")) {
    e.preventDefault();
    const url = f.url.value.trim(), title = f.title.value.trim(); if (!url) return;
    if (!/^https:\/\/claude\.ai\/\S+$/i.test(url)) { toast(t("art.bad"), true); return; }
    savePlan(pp, { artifacts: [...(pp.artifacts || []).filter((a) => a.url !== url), { title, url }] }); return;
  }
  if (pp && f.matches("[data-addguide]")) {
    e.preventDefault();
    const file = f.file.value.trim(), title = f.title.value.trim(); if (!file) return;
    ui.guideTab.set(pp.file, pp.guides.length);
    savePlan(pp, { guides: [...pp.guides, { title, file }] }); return;
  }
  if (pp && f.matches("[data-addlog]")) { e.preventDefault(); if (f.text.value.trim()) addLog(pp, f); return; }
  if (pp && f.matches("[data-printimportform]")) { e.preventDefault(); const r = f.report.value.trim(); if (r) importPrintList(pp, r); return; }
  if (pp && f.matches("[data-addprint]")) {
    e.preventDefault();
    const part = f.part.value.trim(); if (!part) return;
    savePlan(pp, { prints: [...pp.prints, { part, qty: Number(f.qty.value) || 1, done: 0, ...(f.g.value !== "" ? { g: Number(f.g.value) } : {}) }] }).then((ok) => { if (ok) $("[data-addprint] input")?.focus(); });
    return;
  }
  if (!pp || !f.matches("[data-addtodo]")) return;
  e.preventDefault();
  const text = f.text.value.trim(); if (!text) return;
  const group = f.group.value.trim();
  savePlan(pp, { todos: [...pp.todos, group ? { text, group } : { text }] }).then((ok) => { if (ok) $("[data-addtodo] input")?.focus(); });
});
// Pictures: drop files on the pictures panel, or paste one anywhere on a project page.
document.addEventListener("dragover", (e) => { const z = e.target.closest?.("[data-drop]"); if (z && [...(e.dataTransfer?.types || [])].includes("Files")) { e.preventDefault(); z.classList.add("drag"); } });
document.addEventListener("dragleave", (e) => { const z = e.target.closest?.("[data-drop]"); if (z && !z.contains(e.relatedTarget)) z.classList.remove("drag"); });
document.addEventListener("drop", (e) => { const z = e.target.closest?.("[data-drop]"); if (!z || ![...(e.dataTransfer?.types || [])].includes("Files")) return; e.preventDefault(); z.classList.remove("drag"); uploadImages([...(e.dataTransfer?.files || [])]); });
document.addEventListener("paste", (e) => {
  const pp = curProj();
  if (!LIVE || !pp || pp.example || drawer || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/"));
  if (files.length) { e.preventDefault(); uploadImages(files); }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && ui.headMenu && !ui.lightbox) { const k = ui.headMenu; closeHeadMenu(); $(`[data-ddkind="${k}"] > button`)?.focus(); return; }
  if (e.key === "Escape" && document.querySelector(".part-menu")) { document.querySelector(".part-menu").remove(); return; }
  if (ui.lightbox != null && document.querySelector(".lightbox")) {
    if (e.key === "Escape") { ui.lightbox = null; ui.lbArmed = false; renderLightbox(); return; }
    if (e.target.dataset?.caption !== undefined) { if (e.key === "Enter") e.target.blur(); return; }
    const n = curProj()?.images.length || 0;
    if (n > 1 && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { ui.lightbox = (ui.lightbox + (e.key === "ArrowRight" ? 1 : -1) + n) % n; ui.lbArmed = false; renderLightbox(); }
    return;
  }
  if (e.target.closest?.("[data-ideaform]")) {
    if (e.key === "Escape") { ui.ideaEdit = null; renderContent(); return; }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveIdea(); return; }
  }
  if (e.target.dataset?.shopqty !== undefined) {
    if (e.key === "Enter") { e.preventDefault(); e.target.blur(); }
    else if (e.key === "Escape") { ui.qtyDraft = null; renderContent(); }
    return;
  }
  if (e.target.dataset?.shopprice !== undefined) {
    if (e.key === "Enter") { e.preventDefault(); e.target.blur(); }
    else if (e.key === "Escape") { ui.priceDraft = null; renderContent(); }
    else if (e.key === "Tab") { // Tab goes from price to price, past the row buttons in between
      const all = [...document.querySelectorAll("[data-shopprice]")], next = all[all.indexOf(e.target) + (e.shiftKey ? -1 : 1)];
      if (next) { e.preventDefault(); next.focus(); next.select(); }
    }
    return;
  }
  if (e.target.dataset?.shopdraft !== undefined) {
    if (e.key === "Escape") { ui.shopEdit = null; ui.shopDraft = null; renderContent(); }
    else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.target.form.requestSubmit(); }
    return;
  }
  if (e.target.id === "tagIn" && (e.key === "Enter" || e.key === ",")) {
    e.preventDefault(); const v = e.target.value.trim().replace(/,$/, "");
    if (v) { syncForm(); drawer.form.tags = [...(drawer.form.tags || []), ...v.split(/\s*,\s*/).filter(Boolean)]; drawer.dirty = true; renderDrawerKeepScroll(); $("#tagIn")?.focus(); }
    return;
  }
  if (e.target.id === "tagIn" && e.key === "Backspace" && !e.target.value && drawer?.form.tags?.length) { syncForm(); drawer.form.tags.pop(); renderDrawerKeepScroll(); $("#tagIn")?.focus(); return; }
  if (drawer && e.key === "Escape") { closeDrawer(); return; }
  if (drawer && e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveDrawer(); return; }
  if (drawer && e.key === "Enter" && e.target.tagName === "INPUT" && e.target.closest("#itemForm, #projForm, #buildForm")) { e.preventDefault(); return; }
  const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable;
  if (!typing && LIVE && !drawer && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") { e.preventDefault(); S.trash[0] ? restoreTrash(S.trash[0].id) : toast(t("tr.nothing")); return; }
  if (!typing && e.key === "/") { e.preventDefault(); $("#q")?.focus(); }
  if (!typing && LIVE && e.key.toLowerCase() === "n" && !drawer && !e.ctrlKey && !e.metaKey && route.page !== "settings" && route.page !== "trash") { e.preventDefault(); route.page === "projects" ? openProject("new") : route.page === "ideas" ? editIdea() : openDrawer("new"); }
  if (e.target.id === "q" && e.key === "Escape") { query = ""; e.target.value = ""; renderContent(); }
});
window.addEventListener("hashchange", () => { ui.lightbox = null; closeHeadMenu(); ui.drawMap = null; ui.drawArmed = null; ui.recvArmed = null; document.querySelector(".part-menu")?.remove(); renderLightbox(); route = parseRoute(); ui.category = ""; if (route.page !== "file") ui.attention = false; renderShell(); });
window.addEventListener("beforeunload", (e) => { if (drawer?.dirty) { e.preventDefault(); e.returnValue = ""; } });

// ---------------------------------------------------------------- boot
document.documentElement.lang = lang;
document.body.insertAdjacentHTML("beforeend", '<div id="scrim" class="scrim"></div><aside id="drawer" class="drawer"></aside><div id="toasts" class="toasts" aria-live="polite"></div>');
renderShell();
// A server started before an update can serve new page code without the vocabulary. Say so instead of showing wrong colors.
if (!window.__VOCAB__) document.body.insertAdjacentHTML("afterbegin", `<div class="stale-banner" role="alert">${icon("alert")}<span>${esc(t("stale"))}</span></div>`);
if (LIVE) { loadState(true); setInterval(poll, 3000); document.addEventListener("visibilitychange", poll);
  loadClaude(); setInterval(loadClaude, 30000); window.addEventListener("focus", loadClaude); document.addEventListener("visibilitychange", loadClaude); }
})();
