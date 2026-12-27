#!/usr/bin/env node
// maker-inventory CLI. Run from anywhere:  node <path-to-repo>/inv.mjs <command>
//
//   init                            create your (git-ignored) inventory/ and projects/ from the templates
//   app [--port N] [--no-open]      start the web app (add / edit / delete items) on http://localhost:4310
//   desktop [--port N]              open the app in its own window; the server stops when you close it
//   install-desktop [--remove]      add (or remove) a Start menu shortcut for the desktop window (Windows)
//   check <project> [--json]        compare a project's needs with the inventory -> have / short / missing + shopping list
//   find <text...>                  search name, id, tags, specs, material, color
//   list [category|file]            list items (e.g. list servo, list filament)
//   low                             items below min_qty, and unverified items
//   adjust <id> <+n|-n> [--json]    change an item's stock (bought +n, used up -n); same safe write as the app
//   validate                        schema check (+ regenerates overview.html)
//   html                            regenerate overview.html, a read-only snapshot of the app
//   install-skill                   install the Claude Code skill to ~/.claude/skills/inventory
//   cad                             CAD component links: linked, unlinked electronics/hardware, broken
//   project [<project>] [--json]    list projects, or one project's status, to-dos and needs at a glance
//   project-update <project> <json|-> [--dry-run]   tick/add/edit to-dos, set status, needs (see README)
//   ideas [--json]                  list the ideas that are not projects yet
//   idea-add <title> [<description>] [--tags a,b] [--hours n] [--print-hours n] [--favorite]   add an idea (change or delete one in the app)
//   idea-to-project <idea>          turn an idea (id or exact title) into a project
//   install-hook [--remove]         Claude Code hook that reminds the agent to run /sync-project after progress
//   prints-import <project> [<report>]   read the PRINT LIST of a CAD build report into the project (keeps counts printed)

import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { join, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { ROOT, DATA, INV_DIR, PROJ_DIR, norm, unitOf, inventoryExists, loadInventory, loadProjects, computeCheck, validateAll, initData, installSkill,
  loadCadLibrary, cadWarnings, CAD_FILES, adjustStock, findProjectFile, updateProjectPlan, installHook, uninstallHook, importPrints, loadIdeas, saveIdea, ideaToProject } from "./lib.mjs";
import { renderApp } from "./html.mjs";

function requireInventory() {
  if (!inventoryExists()) {
    console.error(`No inventory at ${INV_DIR}. Run:  node ${join(ROOT, "inv.mjs")} init`);
    process.exit(2);
  }
  return loadInventory();
}

function resolveProject(p) {
  for (const c of [p, join(PROJ_DIR, p), join(PROJ_DIR, `${p}.yaml`), join(ROOT, "examples", "projects", p), join(ROOT, "examples", "projects", `${p}.yaml`)])
    if (existsSync(c)) return resolve(c);
  console.error(`Project not found: ${p}`); process.exit(2);
}

function check(projectPath, asJson) {
  const inv = requireInventory();
  const proj = YAML.parse(readFileSync(projectPath, "utf8"));
  const rows = computeCheck(inv, proj);
  if (asJson) return console.log(JSON.stringify({ project: proj.name, rows }, null, 2));

  const icon = { OK: "✅", SHORT: "🟡", MISSING: "❌" };
  console.log(`# ${proj.name ?? basename(projectPath)} – inventory check\n`);
  console.log("| | Need | Qty | Have | From | Notes |");
  console.log("|---|---|---|---|---|---|");
  for (const r of rows) {
    const from = r.from.map((f) => `${f.id}${f.verified ? "" : " ⚠"}${f.location ? ` (${f.location})` : ""}`).join(", ");
    const notes = [r.purpose && `for: ${r.purpose}`, r.optional && "optional", r.unsure && "unsure if needed", r.note, r.unverified && "⚠ not verified",
      ...r.from.filter((f) => f.in_use).map((f) => `in use in ${f.in_use} (must be taken out)`),
      ...r.alternatives.slice(0, 3).map((a) => `alt (${a.why}): ${a.name} ${a.qty} ${a.unit}${a.diff?.length ? ` [${a.diff.map((d) => `${d.key} ${d.have ?? "–"}`).join(", ")}]` : ""}`), r.alternatives.length > 3 && `+${r.alternatives.length - 3} more`].filter(Boolean).join("; ");
    console.log(`| ${icon[r.status]} | ${r.need} | ${r.qty} ${r.unit} | ${r.got} | ${from || "–"} | ${notes} |`);
  }
  const buy = rows.filter((r) => r.status !== "OK");
  const count = (s) => rows.filter((r) => r.status === s).length;
  console.log(`\n**${count("OK")} in stock, ${count("SHORT")} short, ${count("MISSING")} missing.**`);
  if (buy.length) {
    console.log("\n## Shopping list\n");
    for (const r of buy) {
      const note = r.buy?.note;
      console.log(`- [ ] ${r.need}: ${r.buy?.qty ?? r.qty - r.got} ${r.unit}${r.optional ? " (optional)" : r.unsure ? " (unsure if needed)" : ""}${r.buy?.price !== undefined ? ` – ${r.buy.price}` : ""}${r.buy?.stage === "planned" ? " [planned]" : r.buy?.stage === "ordered" ? ` [ordered ${r.buy.ordered ?? ""}]`.replace(" ]", "]") : ""}`);
      if (note)console.log(String(note).split(/\r?\n/).map((l) => `  ${l}`).join("\n"));
    }
    const priced = buy.filter((r) => r.buy?.price !== undefined);
    if (priced.length) console.log(`\nTotal: ${Math.round(priced.reduce((a, r) => a + r.buy.price, 0) * 100) / 100}${priced.length < buy.length ? ` (${priced.length} of ${buy.length} rows have a price)` : ""}`);
    // Where the rows to buy are on their way in: still to explore, planned (picked, not ordered), ordered.
    const stageOf = (r) => r.buy?.stage ?? "explore";
    const part = (st, label) => { const l = buy.filter((r) => stageOf(r) === st), sum = Math.round(l.reduce((a, r) => a + (r.buy?.price ?? 0), 0) * 100) / 100;
      return `${l.length} ${label}${l.some((r) => r.buy?.price !== undefined) ? ` (${sum})` : ""}`; };
    console.log(`\nStages: ${part("explore", "to explore")}, ${part("planned", "planned")}, ${part("ordered", "ordered")}`);
  }
  const unv = rows.filter((r) => r.unverified);
  if (unv.length) console.log(`\n⚠ ${unv.length} row(s) rely on unverified items – check the drawer before trusting them.`);
}

function show(items) {
  if (!items.length) return console.log("(no matches)");
  for (const it of items) {
    const bits = [it.material, it.color, it.finish].filter(Boolean).join(" ");
    console.log(`${String(it.id).padEnd(30)} ${String(it.qty ?? "?").padStart(6)} ${unitOf(it).padEnd(3)} ${it.name}${bits && !String(it.name).includes(bits) ? ` [${bits}]` : ""}` +
      `${it.verified === false ? "  ⚠ unverified" : ""}${it.location ? `  @ ${it.location}` : ""}`);
  }
}

function find(words) {
  const hay = (it) => norm([it.id, it.name, it.category, it.material, it.color, it.finish, it.brand, it._file,
    ...(it.tags ?? []), ...Object.entries(it.specs ?? {}).flat(), it.notes].join(" "));
  show(requireInventory().filter((it) => words.every((w) => hay(it).includes(norm(w)))));
}

function validate() {
  const inv = requireInventory();
  const errs = validateAll(inv);
  const warns = cadWarnings(inv);
  if (errs.length) { console.log(errs.join("\n")); process.exitCode = 1; }
  else { console.log(`OK: ${inv.length} items, no errors.`); writeHtml(); }
  if (warns.length) console.log(`\n⚠ CAD links (warnings, not errors):\n${warns.map((w) => `  ${w}`).join("\n")}`);
}

// Which stock rows link to a CAD dimension file, which could, and which links are broken.
function cad() {
  const inv = requireInventory();
  const lib = loadCadLibrary();
  console.log(`CAD library: ${lib.dir}${lib.exists ? "" : "  (folder not found; set MAKER_CAD_LIBRARY)"}`);
  console.log(`${Object.keys(lib.components).length} component file(s)`);
  // Can each value be checked? A value needs a source with a link (or its own url) unless it was measured.
  for (const c of Object.values(lib.components)) {
    if (c.error) { console.log(`  ${c.file}: unreadable (${c.error})`); continue; }
    const noSrc = c.dims.filter((d) => d.src !== "MEASURED" && !d.url && !(d.ref && c.sources[d.ref])).length;
    const noLink = Object.values(c.sources).filter((s) => !s.url).map((s) => s.key);
    console.log(`  ${c.file}: ${c.dims.length} dims` + (noSrc ? `, ${noSrc} without a source` : "") + (noLink.length ? `, source(s) without a link: ${noLink.join(", ")}` : ""));
  }
  console.log("");
  const linked = inv.filter((it) => it.cad_component && lib.components[it.cad_component]);
  const broken = inv.filter((it) => it.cad_component && !lib.components[it.cad_component]);
  const unlinked = inv.filter((it) => !it.cad_component && CAD_FILES.includes(it._file));
  const suggest = (it) => Object.values(lib.components).find((c) => c.inventory_ids.includes(it.id))?.id;
  console.log("## Linked");
  for (const it of linked) console.log(`${it.id.padEnd(30)} -> ${it.cad_component} (${lib.components[it.cad_component].dims.length} dims)`);
  if (!linked.length) console.log("(none)");
  if (broken.length) { console.log("\n## Broken (no such file)"); for (const it of broken) console.log(`${it.id.padEnd(30)} -> ${it.cad_component}`); }
  console.log(`\n## No CAD dimensions yet (${CAD_FILES.join(", ")})`);
  for (const it of unlinked) { const s = suggest(it); console.log(`${it.id.padEnd(30)} ${it.name}${s ? `   <- listed in ${s}.yaml: add cad_component: ${s}` : ""}`); }
  if (!unlinked.length) console.log("(none)");
}

function writeHtml() {
  const inv = requireInventory();
  const out = join(DATA, "overview.html");
  writeFileSync(out, renderApp({ snapshot: { items: inv, projects: loadProjects(inv), ideas: loadIdeas().ideas, cad: loadCadLibrary(), generatedAt: new Date().toISOString() } }));
  console.log(`Overview: ${out}`);
}

// ---------- projects at a glance (for people and for the sync-project skill) ----------
function projectFileOrExit(q) {
  let f;
  try { f = findProjectFile(q); } catch (e) { console.error(e.message); process.exit(2); }
  if (!f) { console.error(`No project matches "${q}". Projects: ${loadProjects(loadInventory()).map((p) => p.file).join(", ") || "(none)"}`); process.exit(2); }
  return f;
}

function projectShow(q, asJson) {
  const projects = loadProjects(requireInventory());
  if (!q) {
    if (asJson) return console.log(JSON.stringify(projects.map((p) => ({ file: p.file, name: p.name, status: p.status ?? null }))));
    for (const p of projects) console.log(`${p.file.padEnd(32)} ${p.name}${p.status ? `  [${p.status}]` : ""}`);
    if (!projects.length) console.log("(no projects)");
    return;
  }
  const p = projects.find((x) => x.file === projectFileOrExit(q));
  const count = (s) => p.rows.filter((r) => r.status === s).length;
  if (asJson) {
    return console.log(JSON.stringify({ file: p.file, name: p.name, status: p.status ?? null, folder: p.folder ?? null, notes: p.notes ?? null, version: p.version,
      todos: p.todos.map((t, i) => ({ n: i + 1, text: t.text, done: !!t.done, ...(t.group ? { group: t.group } : {}) })), links: p.links.map((l, i) => ({ n: i + 1, ...l })), artifacts: p.artifacts.map((a, i) => ({ n: i + 1, ...a })),
      images: p.images.length, needs: { ok: count("OK"), short: count("SHORT"), missing: count("MISSING"),
        open: p.rows.filter((r) => r.status !== "OK").map((r) => ({ need: r.need, qty: r.qty, have: r.got, unit: r.unit, optional: r.optional, unsure: r.unsure, stage: r.buy?.stage ?? "explore", ordered: r.buy?.ordered ?? null })),
        list: p.rows.map((r, i) => ({ n: i + 1, need: r.need, status: r.status, qty: r.qty, have: r.got, unit: r.unit, purpose: r.purpose ?? null, sources: r.sources })) } }, null, 2));
  }
  console.log(`# ${p.name}  (${p.file})${p.status ? `  [${p.status}]` : ""}`);
  if (p.folder) console.log(`Folder: ${p.folder}`);
  if (p.notes) console.log(`\n${p.notes}`);
  if (p.artifacts.length) { console.log(`\n## Artifacts`); p.artifacts.forEach((a, i) => console.log(`${String(i + 1).padStart(3)}. ${a.title}  ${a.url}`)); }
  const done = p.todos.filter((t) => t.done).length;
  console.log(`\n## To do (${done}/${p.todos.length} done)`);
  p.todos.forEach((t, i) => console.log(`${String(i + 1).padStart(3)}. [${t.done ? "x" : " "}] ${t.text}`));
  if (!p.todos.length) console.log("(none)");
  // Old project links (projects take no new ones; links go in shopping notes and item sources).
  if (p.links.length) { console.log(`\n## Old links (remove with links.remove)`); p.links.forEach((l, i) => console.log(`${String(i + 1).padStart(3)}. ${l.title ? `${l.title} – ` : ""}${l.url}`)); }
  console.log(`\n## Needs: ${count("OK")} in stock, ${count("SHORT")} short, ${count("MISSING")} missing (details: check ${p.file.replace(/\.ya?ml$/, "")})`);
  const mark = { OK: "ok ", SHORT: "½  ", MISSING: "-  " };
  p.rows.forEach((r, i) => {
    console.log(`${String(i + 1).padStart(3)}. ${mark[r.status]}${r.need}${r.purpose ? `  – ${r.purpose}` : "  (purpose not given)"}`);
    for (const x of r.sources) console.log(`       source (${x.kind}): ${[x.title, x.url, x.file, x.note, x.read && `read ${x.read}`].filter(Boolean).join(" · ")}`);
    // The shopping note, so an agent sees what it would replace with project-update needs.buy.
    if (r.buy?.group) console.log(`       group: ${r.buy.group}`);
    if (r.buy?.price !== undefined) console.log(`       price: ${r.buy.price}`);
    if (r.buy?.stage) console.log(`       stage: ${r.buy.stage}${r.buy.ordered ? ` (${r.buy.ordered})` : ""}`);
    if (r.buy?.note) console.log(r.buy.note.split(/\r?\n/).map((l, j) => `       ${j ? "     " : "buy: "}${l}`).join("\n"));
  });
  if (p.prints.length) {
    const all = p.prints.reduce((a, x) => a + x.qty, 0), done = p.prints.reduce((a, x) => a + x.done, 0);
    console.log(`\n## Printed parts: ${done}/${all}${p.print_report ? `  (from ${p.print_report})` : ""}`);
    p.prints.forEach((x, i) => console.log(`${String(i + 1).padStart(3)}. ${x.done >= x.qty ? "[x]" : "[ ]"} ${x.part}  ${x.done}/${x.qty}${x.g != null ? `  ${x.g} g each` : ""}`));
  }
  if (p.drawings.length) {
    console.log(`\n## Drawings`);
    p.drawings.forEach((d, i) => console.log(`${String(i + 1).padStart(3)}. ${d.title}  ${d.file}\n${(d.parts ?? []).map((x) => `       "${x.label}" -> need ${x.need}`).join("\n") || "       (no parts linked)"}`));
  }
  if (p.guides.length) {
    console.log(`\n## Guides`);
    p.guides.forEach((g, i) => console.log(`${String(i + 1).padStart(3)}. ${g.title}  ${g.file}`));
  }
  if (p.images.length) console.log(`\n${p.images.length} picture(s)`);
}

async function projectUpdate(q, src, dryRun) {
  if (!q || !src) { console.error('usage: project-update <project> <json|-> [--dry-run]\n  e.g. project-update vending \'{"todos":{"done":[3],"add":["Order springs"]}}\''); process.exit(2); }
  const file = projectFileOrExit(q);
  let text = src;
  if (src === "-") { text = ""; for await (const c of process.stdin) text += c; }
  else if (existsSync(src)) text = readFileSync(src, "utf8");
  let patch;
  try { patch = JSON.parse(text); } catch (e) { console.error(`not valid JSON: ${e.message}`); process.exit(2); }
  try {
    const r = updateProjectPlan({ file, patch, dryRun });
    console.log(r.changes.length ? r.changes.map((c) => `${dryRun ? "would " : ""}${c}`).join("\n") : "nothing to change");
    if (r.written) console.log(`saved ${file}`);
  } catch (e) { console.error(e.message); process.exit(1); }
}

const ideaTime = (x) => [x.hours && `~${x.hours} h`, x.print_hours && `up to ${x.print_hours} h printing`].filter(Boolean).join(" + ");

function init() {
  const created = initData();
  for (const f of created) console.log(`created: ${f}`);
  if (!created.length) console.log(`Inventory already set up in ${INV_DIR}`);
  console.log(`
Projects go in ${PROJ_DIR}. Example: ${join(ROOT, "examples", "projects")}`);
}

const [cmd, ...args] = process.argv.slice(2);
const flags = args.filter((a) => a.startsWith("--"));
const pos = args.filter((a) => !a.startsWith("--"));
const flagVal = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

switch (cmd) {
  case "init": init(); break;
  case "app": case "serve": {
    if (!inventoryExists()) { initData(); console.log(`Created an empty inventory in ${INV_DIR}`); }
    const { startServer } = await import("./server.mjs");
    startServer({ port: Number(flagVal("--port") ?? process.env.PORT ?? 4310), open: !flags.includes("--no-open") });
    break;
  }
  case "desktop": {
    if (!inventoryExists()) initData();
    const { runDesktop } = await import("./desktop.mjs");
    await runDesktop({ port: Number(flagVal("--port") ?? process.env.PORT ?? 4310) });
    break;
  }
  case "install-desktop": {
    const { installDesktop, uninstallDesktop } = await import("./desktop.mjs");
    if (flags.includes("--remove")) console.log(`Removed: ${uninstallDesktop()}`);
    else console.log(`Shortcut: ${installDesktop()}
Find "Maker Inventory" in the Start menu; right-click it to pin it to the taskbar.`);
    break;
  }
  case "check":
    if (!pos[0]) { console.error("usage: check <project>"); process.exit(2); }
    check(resolveProject(pos[0]), flags.includes("--json"));
    break;
  case "find": find(pos); break;
  case "list": {
    const inv = requireInventory();
    show(pos[0] ? inv.filter((it) => it._file === norm(pos[0]) || norm(it.category) === norm(pos[0])) : inv);
    break;
  }
  case "adjust": {
    const [id, d] = [pos[0], args.find((a, i) => i > 0 && /^[+-]?\d+(\.\d+)?$/.test(a))];
    if (!id || d === undefined) { console.error("usage: adjust <id> <+n|-n>   e.g. adjust sg90-servo +2"); process.exit(2); }
    const inv = requireInventory();
    const it = inv.find((i) => i.id === id);
    if (!it) { console.error(`no item "${id}" (find it with: find <text>; a new part is added in the app or by the agent skill)`); process.exit(1); }
    try { adjustStock([{ id, delta: Number(d) }]); } catch (e) { console.error(e.message); process.exit(1); }
    const after = loadInventory().find((i) => i.id === id);
    if (flags.includes("--json")) console.log(JSON.stringify({ id, before: it.qty, after: after.qty, unit: unitOf(after) }));
    else console.log(`${id}: ${it.qty} -> ${after.qty} ${unitOf(after)}`);
    break;
  }
  case "low": {
    const inv = requireInventory();
    console.log("## Below min_qty"); show(inv.filter((it) => it.min_qty !== undefined && Number(it.qty) < Number(it.min_qty)));
    console.log("\n## Unverified"); show(inv.filter((it) => it.verified === false));
    break;
  }
  case "validate": validate(); break;
  case "html": writeHtml(); break;
  case "install-skill": console.log(`Installed: ${installSkill()}`); break;
  case "cad": cad(); break;
  case "install-hook":
    try { console.log(flags.includes("--remove") ? `Removed the sync reminder from ${uninstallHook()}` : `Sync reminder added to ${installHook()} (backup: settings.json.bak-maker-inventory). Restart Claude Code sessions to load it.`); }
    catch (e) { console.error(e.message); process.exit(1); }
    break;
  case "project": projectShow(pos[0], flags.includes("--json")); break;
  case "project-update": await projectUpdate(pos[0], pos[1], flags.includes("--dry-run")); break;
  case "ideas": {
    const { ideas } = loadIdeas();
    if (flags.includes("--json")) console.log(JSON.stringify(ideas, null, 2));
    else console.log(ideas.map((x) => `- ${x.favorite ? "★ " : ""}${x.title}${ideaTime(x) ? ` (${ideaTime(x)})` : ""}${x.tags ? ` [${x.tags.join(", ")}]` : ""}${x.description ? `\n${x.description.split("\n").map((l) => `  ${l}`).join("\n")}` : ""}`).join("\n") || "(no ideas)");
    break;
  }
  case "idea-to-project": {
    const { ideas } = loadIdeas(), x = ideas.find((i) => i.id === pos[0]) ?? ideas.find((i) => norm(i.title) === norm(pos[0]));
    if (!pos[0] || !x) { console.error(pos[0] ? `no idea "${pos[0]}" (list them with: ideas --json)` : "usage: idea-to-project <id or exact title>"); process.exit(2); }
    try { const file = ideaToProject({ id: x.id, note: ideaTime(x) ? `Estimated time: ${ideaTime(x)}` : "" }); if (inventoryExists()) writeHtml(); console.log(`Created project: ${file}`); }
    catch (e) { console.error(e.message); process.exit(1); }
    break;
  }
  case "idea-add": {
    const words = args.filter((a, i) => !a.startsWith("--") && !["--tags", "--hours", "--print-hours"].includes(args[i - 1]));
    if (!words[0]) { console.error('usage: idea-add "<title>" ["<description>"] [--tags a,b] [--hours n] [--print-hours n] [--favorite]'); process.exit(2); }
    try { const x = saveIdea({ title: words[0], description: words[1], tags: flagVal("--tags"), hours: flagVal("--hours"), print_hours: flagVal("--print-hours"), favorite: flags.includes("--favorite") }); if (inventoryExists()) writeHtml(); console.log(`Added idea: ${x.title}`); }
    catch (e) { console.error(e.message); process.exit(1); }
    break;
  }
  case "prints-import": {
    if (!pos[0]) { console.error("usage: prints-import <project> [<build_report.txt>]   (the report path is remembered)"); process.exit(2); }
    try {
      const r = importPrints({ file: projectFileOrExit(pos[0]), report: pos[1] });
      console.log(`${r.parts} printed parts in ${r.file}${r.changes.length ? "\n" + r.changes.join("\n") : ""}`);
    } catch (e) { console.error(e.message); process.exit(1); }
    break;
  }
  default: {
    const src = readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n");
    console.log(src.slice(1, src.findIndex((l, i) => i > 3 && !l.startsWith("//"))).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"));
  }
}
