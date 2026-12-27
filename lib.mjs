// Shared logic for the CLI (inv.mjs) and the web app server (server.mjs).
import { readFileSync, readdirSync, existsSync, writeFileSync, renameSync, mkdirSync, copyFileSync, unlinkSync, rmdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import YAML from "yaml";
import { VOCAB, canon, allCategories } from "./vocab.mjs";

export const ROOT = dirname(fileURLToPath(import.meta.url));
// Your data lives here. Default: next to the tool (git-ignored). Override with MAKER_INVENTORY_DIR.
export const DATA = resolve(process.env.MAKER_INVENTORY_DIR ?? ROOT);
export const INV_DIR = join(DATA, "inventory");
export const PROJ_DIR = join(DATA, "projects");
export const FILES = ["filament", "electronics", "hardware", "consumables", "tools"];

export const norm = (v) => String(v ?? "").trim().toLowerCase();
export const unitOf = (it) => it.unit ?? (it._file === "filament" ? "g" : "pcs");
const hash = (s) => createHash("sha1").update(s).digest("hex").slice(0, 12);

export function inventoryExists() { return existsSync(INV_DIR); }

const invFiles = () => readdirSync(INV_DIR).filter((f) => /\.ya?ml$/.test(f)).sort();

// Returns items (each tagged with _file) and a version hash per file.
export function loadInventoryWithVersions() {
  const items = [];
  const versions = {};
  for (const f of invFiles()) {
    const text = readFileSync(join(INV_DIR, f), "utf8");
    const name = basename(f).replace(/\.ya?ml$/, "");
    versions[name] = hash(text);
    const data = YAML.parse(text) ?? [];
    if (!Array.isArray(data)) throw new Error(`${f}: top level must be a list`);
    for (const it of data) items.push({ ...it, _file: name });
  }
  return { items, versions };
}
export const loadInventory = () => loadInventoryWithVersions().items;

export function loadProjects(inv) {
  if (!existsSync(PROJ_DIR)) return [];
  return readdirSync(PROJ_DIR).filter((f) => /\.ya?ml$/.test(f)).sort().map((f) => {
    const text = readFileSync(join(PROJ_DIR, f), "utf8");
    const proj = YAML.parse(text) ?? {};
    proj.needs = (proj.needs ?? []).map(withFoldedBuy);
    return { file: f, name: proj.name ?? f, notes: proj.notes, needs: proj.needs, version: hash(text),
      status: proj.status, todos: proj.todos ?? [], links: proj.links ?? [], artifacts: proj.artifacts ?? [], images: proj.images ?? [],
      drawings: proj.drawings ?? [], guides: proj.guides ?? [], prints: proj.prints ?? [], print_report: proj.print_report ?? null, folder: proj.folder ?? null,
      log: readLog(proj.folder),
      example: f.startsWith("_"), rows: computeCheck(inv, proj) };
  }).sort((a, b) => a.example - b.example);
}

// ---------- shopping note ----------
// What to know when buying a need is one free note (shop, price, links, anything), editable as a whole
// in the app. Older files and agents may still give buy.where / est_price / link: they are folded into
// the note (shop · price, then the link, then the old note) so nothing is hidden or uneditable.
// buy.price is separate: a number, what buying the row would cost, so the shopping list can add it up.
// A price in a file that is not a number is moved to the top of the note instead of being lost.
// buy.stage is where the row is on its way in: none = still to explore (shopping list), "planned" = looked
// into and picked, not ordered yet (can still change), "ordered" = ordered and waiting for it (buy.ordered is
// the day, YYYY-MM-DD). Older files say ready: true for planned. When it arrives it is added to stock and the
// stage is cleared. buy.qty is how many are bought when that is not just what is missing (a 2-pack, a spare):
// Received adds that many. Left out, it is what is missing. buy.group is a free label the purchases list groups
// rows by (e.g. "Omgång 1": what is bought together); rows without one come last.
export const BUY_STAGES = ["planned", "ordered"];
const dayStr = (v) => (v instanceof Date && !isNaN(v) ? v.toISOString().slice(0, 10) : /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "").trim()) ? String(v).trim() : undefined);
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export function foldBuy(buy) {
  if (!buy || typeof buy !== "object") return undefined;
  const s = (v) => String(v ?? "").trim();
  const note = s(buy.note);
  let price; try { price = parsePrice(buy.price); } catch { price = undefined; }
  const badPrice = price === undefined && s(buy.price) ? s(buy.price) : "";
  const lines = [[s(buy.where), s(buy.est_price), badPrice].filter(Boolean).join(" · "), s(buy.link)].filter((l) => l && !note.includes(l));
  const all = [...lines, note].filter(Boolean).join("\n");
  const st = String(buy.stage ?? "").trim().toLowerCase();
  const stage = BUY_STAGES.includes(st) ? st : buy.ready === true || buy.ready === "true" ? "planned" : undefined;
  const ordered = stage === "ordered" ? dayStr(buy.ordered) : undefined;
  let qty; try { qty = parseBuyQty(buy.qty); } catch { qty = undefined; }
  const group = s(buy.group);
  const out = { ...(all ? { note: all } : {}), ...(group ? { group } : {}), ...(qty !== undefined ? { qty } : {}), ...(price !== undefined ? { price } : {}), ...(stage ? { stage } : {}), ...(ordered ? { ordered } : {}) };
  return Object.keys(out).length ? out : undefined;
}
// How many are bought: a number > 0 ("2", "2,5"). Empty or null -> undefined; anything else is an error.
export function parseBuyQty(v) {
  if (v === undefined || v === null || String(v).trim() === "") return undefined;
  const n = typeof v === "number" ? v : Number(String(v).trim().replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) throw new InputError(`buy qty must be a number > 0, not "${v}"`);
  return Math.round(n * 1000) / 1000;
}
// A price from the app or an agent: 49, "49,90", "49.90 kr", "1 299 kr". Empty or null -> undefined.
// Anything else that is not a non-negative number is an error, so a typo never turns into 0.
export function parsePrice(v) {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v === "number") { if (Number.isFinite(v) && v >= 0) return Math.round(v * 100) / 100; throw new InputError(`bad price: ${v}`); }
  const t = String(v).trim().replace(/[\s ]/g, "").replace(/(kr|sek|usd|eur|\$|€|:-)$/i, "").replace(",", ".");
  if (t === "") return undefined;
  if (!/^\d+(\.\d+)?$/.test(t)) throw new InputError(`bad price: ${v}`);
  return Math.round(Number(t) * 100) / 100;
}
function withFoldedBuy(n) {
  if (!n || typeof n !== "object" || !("buy" in n)) return n;
  const { buy, ...rest } = n;
  const b = foldBuy(buy);
  return b ? { ...rest, buy: b } : rest;
}

// ---------- matching ----------
// Keys: category, material, color, finish, brand, file -> equal (case-insensitive)
//       tags -> item has all of them; text -> substring of name/id; specs -> each spec equal
export function matches(it, m) {
  for (const [k, want] of Object.entries(m)) {
    if (k === "tags") {
      const have = (it.tags ?? []).map(norm);
      if (![].concat(want).every((t) => have.includes(norm(t)))) return false;
    } else if (k === "text") {
      if (!norm(`${it.name} ${it.id}`).includes(norm(want))) return false;
    } else if (k === "specs") {
      for (const [sk, sv] of Object.entries(want)) if (norm(it.specs?.[sk]) !== norm(sv)) return false;
    } else if (k === "file") {
      if (it._file !== norm(want)) return false;
    } else if (VOCAB_FIELD[k]) {
      // color/finish/category/unit: "grön" matches "green", "skruv" matches "screw"
      const c = (v) => canon(VOCAB_FIELD[k](), v) ?? norm(v);
      if (c(it[k]) !== c(want)) return false;
    } else if (norm(it[k]) !== norm(want)) return false;
  }
  return true;
}

const VOCAB_FIELD = { color: () => VOCAB.colors, finish: () => VOCAB.finishes, category: allCategories, unit: () => VOCAB.units };

function relaxations(m) {
  const out = [];
  if (m.color) { const { color, finish, ...r } = m; out.push(["other color", r]); }
  if (m.specs) { const { specs, ...r } = m; out.push(["other specs", r]); }
  if (m.tags && m.category) out.push(["same category", { category: m.category }]);
  if (m.material && !m.color) { const { finish, brand, ...r } = m; if (finish || brand) out.push(["other finish/brand", r]); }
  return out;
}

const num = (v) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : null; };

// Near matches the user already owns, closest first. With specs, items that share more of the wanted
// specs rank higher, earlier keys weigh more (thread before length), then numerically closer values
// (15 mm for 16 mm). Items that miss the first wanted spec are dropped when some item has it. Each alternative lists how its specs differ.
function findAlternatives(inv, m, cands) {
  const seen = new Set(cands.map((c) => c.id));
  const wanted = Object.entries(m.specs ?? {});
  const all = [];
  relaxations(m).forEach(([why, r], tier) => {
    for (const it of inv.filter((i) => matches(i, r) && !seen.has(i.id))) {
      seen.add(it.id);
      let same = 0, dist = 0, lead = wanted.length === 0;
      const diff = [];
      for (const [k, want] of wanted) {
        const have = it.specs?.[k];
        if (norm(have) === norm(want)) { same += 2 ** (wanted.length - 1 - wanted.findIndex(([x]) => x === k)); if (k === wanted[0][0]) lead = true; continue; }
        diff.push({ key: k, want: String(want), have: have == null ? null : String(have) });
        const a = num(have), b = num(want);
        dist += a != null && b != null ? Math.abs(a - b) / Math.max(Math.abs(b), 1) : 1;
      }
      all.push({ why, tier, same, dist, lead, alt: { why, id: it.id, name: it.name, qty: it.qty, unit: unitOf(it), diff } });
    }
  });
  const anyLead = all.some((a) => a.why === "other specs" && a.lead);
  const kept = all.filter((a) => a.why !== "other specs" || a.lead || !anyLead)
    .sort((a, b) => a.tier - b.tier || b.same - a.same || a.dist - b.dist);
  return kept.map((a) => a.alt);
}

const describe = (need) =>
  need.name ?? need.id ?? Object.entries(need.match ?? {}).map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : v}`).join(", ");

export function computeCheck(inv, proj) {
  const used = new Map(); // id -> qty already allocated to earlier needs
  const rows = [];
  for (const need of proj.needs ?? []) {
    const qty = Number(need.qty ?? 1);
    let cands;
    if (need.id) cands = inv.filter((it) => it.id === need.id);
    else if (need.match) cands = inv.filter((it) => matches(it, need.match));
    else cands = [];

    let got = 0;
    const from = [];
    for (const it of cands) {
      const free = Number(it.qty ?? 0) - (used.get(it.id) ?? 0);
      if (free <= 0 || got >= qty) continue;
      const take = Math.min(free, qty - got);
      used.set(it.id, (used.get(it.id) ?? 0) + take);
      got += take;
      from.push({ id: it.id, name: it.name, take, verified: it.verified !== false, location: it.location, in_use: it.in_use });
    }
    const status = got >= qty ? "OK" : got > 0 ? "SHORT" : "MISSING";
    const unit = need.unit ?? (cands[0] ? unitOf(cands[0]) : need.match?.material ? "g" : "pcs");
    const alternatives = status !== "OK" && need.match ? findAlternatives(inv, need.match, cands) : [];
    rows.push({ need: describe(need), qty, unit, got, status, from, alternatives,
      unverified: from.some((f) => !f.verified), optional: !!need.optional, unsure: !need.optional && !!need.unsure, buy: foldBuy(need.buy), note: need.note,
      purpose: need.purpose, sources: cleanSources(need.sources), match: need.match, id: need.id });
  }
  return rows;
}

// ---------- validation ----------
export function itemErrors(it, file) {
  const errs = [];
  if (!it.id) errs.push("missing id");
  else if (!/^[a-z0-9][a-z0-9.-]*$/.test(it.id)) errs.push("id must be kebab-case (a-z, 0-9, -, .)");
  if (!it.name) errs.push("missing name");
  if (it.qty === undefined || it.qty === "" || isNaN(Number(it.qty)) || Number(it.qty) < 0) errs.push("qty must be a number >= 0");
  if (it.min_qty !== undefined && (isNaN(Number(it.min_qty)) || Number(it.min_qty) < 0)) errs.push("min_qty must be a number >= 0");
  if (file === "filament" && (!it.material || !it.color)) errs.push("filament needs material and color");
  if (it.cad_component !== undefined && !/^[a-z0-9][a-z0-9._-]*$/.test(String(it.cad_component))) errs.push("cad_component must be a library id (kebab-case)");
  return errs;
}

// ---------- CAD component library (read-only) ----------
// One YAML per bought-part type with dimensions and where each came from. Kept outside the inventory
// so dimensions have one source of truth; items only link to it with `cad_component: <id>`.
const CAD_SUB = ["skills", "cad-validation", "cadkit", "library", "components"];
const expandHome = (p) => (p === "~" ? homedir() : /^~[\\/]/.test(p) ? join(homedir(), p.slice(2)) : p);

// `cad_library: <path>` in ~/.cadkit/config.yaml (flat key: value).
function cadConfigLibrary() {
  try {
    const text = readFileSync(join(homedir(), ".cadkit", "config.yaml"), "utf8");
    const m = text.match(/^cad_library:[ \t]*(.+?)[ \t]*$/m);
    if (!m) return null;
    const v = m[1].replace(/\s+#.*$/, "").replace(/^(["'])(.*)\1$/, "$2");
    return v ? resolve(expandHome(v)) : null;
  } catch { return null; }
}

// Newest installed cadkit plugin version in the Claude Code plugin cache.
function cadPluginLibrary() {
  const base = join(homedir(), ".claude", "plugins", "cache", "cadkit", "cadkit");
  try {
    const cmp = (a, b) => a.localeCompare(b, undefined, { numeric: true });
    const versions = readdirSync(base).sort(cmp).reverse();
    for (const v of versions) {
      const dir = join(base, v, ...CAD_SUB);
      if (existsSync(dir)) return dir;
    }
  } catch { /* no plugin cache */ }
  return null;
}

// Lookup order: MAKER_CAD_LIBRARY, cad_library in ~/.cadkit/config.yaml,
// newest installed plugin version, then the pre-plugin skills path.
export const CAD_LIB = resolve(
  process.env.MAKER_CAD_LIBRARY ? expandHome(process.env.MAKER_CAD_LIBRARY)
    : cadConfigLibrary() ?? cadPluginLibrary() ?? join(homedir(), ".claude", ...CAD_SUB));
const cadFiles = () => (existsSync(CAD_LIB) ? readdirSync(CAD_LIB).filter((f) => /\.ya?ml$/i.test(f)).sort() : []);

// Only http(s) links are ever shown as links.
const httpUrl = (u) => (typeof u === "string" && /^https?:\/\/\S+$/i.test(u.trim()) ? u.trim() : null);
// A source is a string ("Arduino board file, https://…, read 2026-11-23") or { title, url, read }.
function cadSource(key, v) {
  if (v && typeof v === "object") {
    return { key, title: String(v.title ?? v.name ?? v.text ?? key), url: httpUrl(v.url ?? v.link), read: v.read ?? v.accessed ?? v.date ?? null };
  }
  const s = String(v ?? "");
  const url = httpUrl((s.match(/https?:\/\/[^\s,;)]+/i) ?? [])[0]);
  return { key, title: s || key, url, read: null };
}

export function loadCadLibrary() {
  const components = {};
  for (const f of cadFiles()) {
    const id = f.replace(/\.ya?ml$/i, "");
    try {
      const doc = YAML.parse(readFileSync(join(CAD_LIB, f), "utf8")) ?? {};
      const num = (v) => (v === undefined || v === null || v === "" || isNaN(Number(v)) ? v ?? null : Number(v));
      // label/group texts may be a string or { en, sv }; the app picks the user's language.
      const text = (v) => (v && typeof v === "object" ? v : v == null || v === "" ? null : String(v));
      components[id] = {
        id, file: f, name: text(doc.name) ?? id, notes: text(doc.notes), frame: text(doc.frame), unit: doc.unit ?? "mm",
        inventory_ids: [].concat(doc.inventory_ids ?? []).map(String),
        sources: Object.fromEntries(Object.entries(doc.sources ?? {}).map(([k, v]) => [k, cadSource(k, v)])),
        confirm: [].concat(doc.confirm ?? []).map(String),
        groups: Object.fromEntries(Object.entries(doc.groups ?? {}).map(([k, v]) => [k, text(v)])),
        dims: Object.entries(doc.dims ?? {}).map(([name, d]) => (d && typeof d === "object"
          ? { name, v: num(d.v), src: d.src ?? null, unc: num(d.unc), ref: d.ref ?? null, url: httpUrl(d.url), note: d.note ?? null, label: text(d.label), group: d.group ?? null }
          : { name, v: num(d), src: null, unc: null, ref: null, url: null, note: null, label: null, group: null })),
      };
    } catch (e) {
      components[id] = { id, file: f, name: id, error: String(e.message ?? e).split("\n")[0], inventory_ids: [], dims: [], sources: {}, confirm: [] };
    }
  }
  return { dir: CAD_LIB, exists: existsSync(CAD_LIB), components };
}
export const cadLibraryVersion = () => hash(cadFiles().map((f) => f + readFileSync(join(CAD_LIB, f), "utf8")).join("\n"));

// Kinds of stock that usually have a shape worth describing (screws and wire don't need a file each).
export const CAD_FILES = ["electronics", "hardware"];

// Warnings, not errors: broken links, and library files that name an item that doesn't link back.
export function cadWarnings(inv, lib = loadCadLibrary()) {
  const out = [];
  for (const it of inv) if (it.cad_component && !lib.components[it.cad_component])
    out.push(`${it._file}.yaml:${it.id}: cad_component "${it.cad_component}" has no file in ${lib.dir}`);
  for (const c of Object.values(lib.components)) {
    if (c.error) { out.push(`${c.file}: could not be read (${c.error})`); continue; }
    for (const id of c.inventory_ids) {
      const it = inv.find((i) => i.id === id);
      if (it && it.cad_component !== c.id) out.push(`${it._file}.yaml:${id}: listed in ${c.file} but has ${it.cad_component ? `cad_component "${it.cad_component}"` : "no cad_component"}`);
    }
  }
  return out;
}

export function validateAll(inv) {
  const errs = [];
  const ids = new Map();
  for (const it of inv) {
    const where = `${it._file}.yaml:${it.id ?? it.name ?? "?"}`;
    for (const e of itemErrors(it, it._file)) errs.push(`${where}: ${e}`);
    if (it.id && ids.has(it.id)) errs.push(`${where}: duplicate id (also in ${ids.get(it.id)})`);
    ids.set(it.id, it._file);
  }
  return errs;
}

// ---------- writing ----------
const FIELD_ORDER = ["id", "name", "category", "material", "color", "finish", "brand", "qty", "unit", "spools",
  "min_qty", "tags", "specs", "cad_component", "location", "in_use", "verified", "source", "notes"];

// Clean an item coming from the UI: drop empty values and internal fields, coerce numbers, stable key order.
export function cleanItem(raw, file) {
  raw = canonicalize(raw, file);
  const it = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k.startsWith("_") || v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) { const a = v.map((x) => String(x).trim()).filter(Boolean); if (a.length) it[k] = a; continue; }
    if (typeof v === "object") {
      const o = Object.fromEntries(Object.entries(v).filter(([sk, sv]) => sk.trim() && sv !== "" && sv != null).map(([sk, sv]) => [sk.trim(), sv]));
      if (Object.keys(o).length) it[k] = o;
      continue;
    }
    it[k] = typeof v === "string" ? v.trim() : v;
  }
  for (const k of ["qty", "min_qty", "spools"]) if (it[k] !== undefined && !isNaN(Number(it[k]))) it[k] = Number(it[k]);
  if (it.verified === true) delete it.verified; // verified is the default
  if (it.unit === (file === "filament" ? "g" : "pcs")) delete it.unit; // default unit
  const ordered = {};
  for (const k of FIELD_ORDER) if (k in it) ordered[k] = it[k];
  for (const k of Object.keys(it)) if (!(k in ordered)) ordered[k] = it[k];
  return ordered;
}

// Store known vocabulary in canonical form (key), whatever language it was typed in.
// Unknown values (a custom color, a new category) are kept as typed.
export function canonicalize(raw, file) {
  const it = { ...raw };
  const cats = VOCAB.categories[file] ?? allCategories();
  const fix = (k, table) => { if (it[k]) it[k] = canon(table, it[k]) ?? it[k]; };
  fix("color", VOCAB.colors); fix("finish", VOCAB.finishes); fix("category", cats); fix("unit", VOCAB.units);
  if (it.specs && typeof it.specs === "object") {
    it.specs = Object.fromEntries(Object.entries(it.specs).map(([k, v]) => [canon(VOCAB.specKeys, k) ?? k, v]));
  }
  return it;
}

function readFile(file) {
  const p = join(INV_DIR, `${file}.yaml`);
  const text = existsSync(p) ? readFileSync(p, "utf8") : "";
  const lines = text.split(/\r?\n/);
  let i = 0;
  while (i < lines.length && (/^\s*#/.test(lines[i]) || lines[i].trim() === "")) i++;
  const header = lines.slice(0, i).join("\n").replace(/\s+$/, "");
  const items = YAML.parse(text) ?? [];
  return { p, text, header, items, version: hash(text) };
}

function writeFile(p, header, items) {
  const doc = new YAML.Document(items);
  YAML.visit(doc, {
    Pair(_, pair) { if (["tags", "specs"].includes(pair.key?.value) && pair.value) pair.value.flow = true; },
  });
  if (YAML.isSeq(doc.contents)) doc.contents.items.forEach((n, i) => { if (i) n.spaceBefore = true; });
  const body = items.length ? doc.toString({ lineWidth: 0 }) : "[]\n";
  const tmp = `${p}.tmp`;
  writeFileSync(tmp, (header ? `${header}\n\n` : "") + body);
  renameSync(tmp, p);
}

export class ConflictError extends Error {}
export class InputError extends Error {}

// Add, update (and move between files) or delete an item. `expect` = { file: version } the client saw.
export function saveItem({ originalId, file, item, expect = {} }) {
  if (!FILES.includes(file) && !existsSync(join(INV_DIR, `${file}.yaml`))) throw new InputError(`unknown file ${file}`);
  const clean = cleanItem(item, file);
  const errs = itemErrors(clean, file);
  if (errs.length) throw new InputError(errs.join("; "));

  const { items: all } = loadInventoryWithVersions();
  const prev = originalId ? all.find((i) => i.id === originalId) : null;
  if (originalId && !prev) throw new ConflictError(`item ${originalId} no longer exists`);
  if (all.some((i) => i.id === clean.id && i.id !== originalId)) throw new InputError(`id "${clean.id}" is already used`);

  const target = readFile(file);
  const touched = prev && prev._file !== file ? [prev._file, file] : [file];
  for (const f of touched) {
    const cur = f === file ? target : readFile(f);
    if (expect[f] && expect[f] !== cur.version) throw new ConflictError(`${f}.yaml was changed elsewhere`);
  }

  if (prev && prev._file !== file) {
    const src = readFile(prev._file);
    writeFile(src.p, src.header, src.items.filter((i) => i.id !== originalId));
    target.items.push(clean);
  } else if (prev) {
    const idx = target.items.findIndex((i) => i.id === originalId);
    target.items[idx] = clean;
  } else {
    target.items.push(clean);
  }
  writeFile(target.p, target.header, target.items);
  return clean;
}

export function deleteItem({ id, expect = {} }) {
  const { items: all } = loadInventoryWithVersions();
  const prev = all.find((i) => i.id === id);
  if (!prev) throw new ConflictError(`item ${id} no longer exists`);
  const src = readFile(prev._file);
  if (expect[prev._file] && expect[prev._file] !== src.version) throw new ConflictError(`${prev._file}.yaml was changed elsewhere`);
  const raw = src.items.find((i) => i.id === id);
  writeFile(src.p, src.header, src.items.filter((i) => i.id !== id));
  return trashAdd({ kind: "item", label: raw?.name || id, data: { file: prev._file, item: raw } });
}

// ---------- ideas: loose ideas that are not projects yet ----------
// projects/ideas/ideas.yaml: a list of { id, title, description, tags, hours, print_hours, favorite }. hours is a rough
// guess of the hands-on time to build it (design, code, solder, assemble); print_hours is the 3D print time in the
// worst case, failed and redone prints included (0 = nothing to print). The order in the file is the user's own
// order: the app numbers favorites and the other ideas 1, 2, 3 ... from it. In a subfolder of projects/, so it is never
// read as a project but follows along when that folder is backed up. A row written by hand may leave out id.
export const IDEAS_FILE = join(PROJ_DIR, "ideas", "ideas.yaml");
const IDEAS_HEADER = "# Ideas that are not projects yet: title and description. Edited in the maker-inventory app or by hand.";
const freeIdeaId = (title, taken) => {
  const base = projectFileName(title).replace(/\.yaml$/, "");
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  return id;
};
// Labels are free text, lower case, without # and doubles: "Hund, #wtf" -> ["hund", "wtf"].
const cleanIdeaTags = (v) => [...new Set([].concat(v ?? []).flatMap((x) => String(x).split(",")).map((x) => norm(x).replace(/^#+/, "").trim()).filter(Boolean))];
function parseIdeaHours(v, name = "hours", min = 0.1) {
  if (v === null || String(v).trim() === "") return undefined;
  const n = Number(String(v).trim().replace(",", "."));
  if (!Number.isFinite(n) || n < min) throw new InputError(`${name} must be a number ${min ? "> 0" : ">= 0"}, not "${v}"`);
  return Math.round(n * 10) / 10;
}
export function loadIdeas() {
  const text = existsSync(IDEAS_FILE) ? readFileSync(IDEAS_FILE, "utf8") : "";
  const data = YAML.parse(text) ?? [];
  if (!Array.isArray(data)) throw new Error("ideas.yaml: top level must be a list");
  const rows = data.filter(Boolean).map((r) => (typeof r === "object" ? r : { title: String(r) }));
  const taken = new Set(rows.map((r) => r.id).filter(Boolean).map(String)), seen = new Set();
  const ideas = rows.map((r) => {
    const title = String(r.title ?? "").trim();
    let id = r.id ? String(r.id) : "";
    if (!id || seen.has(id)) { id = freeIdeaId(title || "idea", taken); taken.add(id); }
    seen.add(id);
    const { tags, ...rest } = r, labels = cleanIdeaTags(tags);
    return { ...rest, id, title, description: String(r.description ?? "").trim(), ...(labels.length ? { tags: labels } : {}) };
  });
  return { ideas, version: hash(text) };
}
function writeIdeas(ideas) {
  mkdirSync(dirname(IDEAS_FILE), { recursive: true });
  const rows = ideas.map(({ description, ...r }) => orderKeys(description ? { ...r, description } : r, ["id", "title", "favorite", "hours", "print_hours", "tags", "description"]));
  const doc = new YAML.Document(rows);
  YAML.visit(doc, { Pair(_, pair) { if (pair.key?.value === "tags" && pair.value) pair.value.flow = true; } });
  writeFileSync(`${IDEAS_FILE}.tmp`, `${IDEAS_HEADER}\n\n${doc.toString({ lineWidth: 0 })}`);
  renameSync(`${IDEAS_FILE}.tmp`, IDEAS_FILE);
}
// Without an id: add last, so the numbers of the others stay. With one: change that idea; fields left out stay as they are.
// `expect` is the file version the client saw.
export function saveIdea({ id, title, description, tags, hours, print_hours, favorite, expect }) {
  const { ideas, version } = loadIdeas();
  const set = {};
  if (title !== undefined || !id) {
    set.title = String(title ?? "").replace(/\s+/g, " ").trim();
    if (!set.title) throw new InputError("an idea needs a title");
  }
  if (description !== undefined || !id) set.description = String(description ?? "").replace(/\r\n/g, "\n").trim();
  if (tags !== undefined) { const l = cleanIdeaTags(tags); set.tags = l.length ? l : undefined; }
  if (hours !== undefined) set.hours = parseIdeaHours(hours);
  if (print_hours !== undefined) set.print_hours = parseIdeaHours(print_hours, "print_hours", 0);
  if (favorite !== undefined) set.favorite = favorite === true ? true : undefined;
  const merge = (x) => Object.fromEntries(Object.entries({ ...x, ...set }).filter(([, v]) => v !== undefined));
  if (!id) {
    const idea = merge({ id: freeIdeaId(set.title, new Set(ideas.map((x) => x.id))) });
    writeIdeas([...ideas, idea]);
    return idea;
  }
  if (expect && expect !== version) throw new ConflictError("ideas.yaml was changed elsewhere");
  const i = ideas.findIndex((x) => x.id === id);
  if (i < 0) throw new ConflictError(`idea ${id} no longer exists`);
  const next = merge(ideas[i]);
  // Starred or unstarred: last in the list it moves to.
  if (!!next.favorite !== !!ideas[i].favorite) { ideas.splice(i, 1); ideas.push(next); } else ideas[i] = next;
  writeIdeas(ideas);
  return next;
}
// The user's own order: every idea id, once.
export function orderIdeas({ order, expect }) {
  const { ideas, version } = loadIdeas();
  if (expect && expect !== version) throw new ConflictError("ideas.yaml was changed elsewhere");
  const byId = new Map(ideas.map((x) => [x.id, x]));
  if (!Array.isArray(order) || order.length !== ideas.length || new Set(order).size !== order.length || !order.every((id) => byId.has(id)))
    throw new ConflictError("the order must name every idea once");
  writeIdeas(order.map((id) => byId.get(id)));
}
export function deleteIdea({ id, expect }) {
  const { ideas, version } = loadIdeas();
  if (expect && expect !== version) throw new ConflictError("ideas.yaml was changed elsewhere");
  const index = ideas.findIndex((x) => x.id === id);
  if (index < 0) throw new ConflictError(`idea ${id} no longer exists`);
  const [idea] = ideas.splice(index, 1);
  writeIdeas(ideas);
  return trashAdd({ kind: "idea", label: idea.title, data: { index, idea } });
}

// Start on an idea: it becomes a project (status idea) with its title and description, and leaves the list.
// The idea goes to the trash, so it can be put back. `note` is an extra line for the project's notes (build time).
export function ideaToProject({ id, note, expect }) {
  const { ideas, version } = loadIdeas();
  if (expect && expect !== version) throw new ConflictError("ideas.yaml was changed elsewhere");
  const idea = ideas.find((x) => x.id === id);
  if (!idea) throw new ConflictError(`idea ${id} no longer exists`);
  const notes = [idea.description, String(note ?? "").trim()].filter(Boolean).join("\n\n");
  const file = saveProject({ project: { name: idea.title, notes, status: "idea" } });
  deleteIdea({ id });
  return file;
}

// ---------- trash: what the app deletes can be restored ----------
// trash/trash.json lists deleted items, projects, ideas, needs and pictures (newest first); pictures and the
// pictures of deleted projects are moved to trash/media instead of being deleted. Entries are kept
// TRASH_DAYS days. Agents editing the YAML directly bypass this.
export const TRASH_DIR = join(DATA, "trash");
const TRASH_FILE = join(TRASH_DIR, "trash.json");
const TRASH_DAYS = 30, TRASH_MAX = 300;
const readTrash = () => { try { return JSON.parse(readFileSync(TRASH_FILE, "utf8")); } catch { return []; } };
function writeTrash(list) {
  mkdirSync(TRASH_DIR, { recursive: true });
  writeFileSync(`${TRASH_FILE}.tmp`, JSON.stringify(list, null, 1));
  renameSync(`${TRASH_FILE}.tmp`, TRASH_FILE);
}
const trashMedia = (name) => join(TRASH_DIR, "media", name);
// Move a project picture into the trash; returns its name there.
function stashMedia(rel) {
  const from = mediaFile(rel);
  if (!existsSync(from)) return null;
  mkdirSync(join(TRASH_DIR, "media"), { recursive: true });
  const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}-${basename(rel)}`;
  renameSync(from, trashMedia(name));
  try { rmdirSync(dirname(from)); } catch { /* folder not empty */ }
  return name;
}
function unstashMedia(name, rel) {
  if (!name || !existsSync(trashMedia(name))) return false;
  const to = mediaFile(rel);
  mkdirSync(dirname(to), { recursive: true });
  renameSync(trashMedia(name), to);
  return true;
}
const entryMedia = (e) => e.kind === "image" ? [e.data.stored] : e.kind === "project" ? (e.data.media ?? []).map((m) => m.stored) : [];
function dropMedia(entries) {
  for (const e of entries) for (const n of entryMedia(e)) if (n) try { unlinkSync(trashMedia(n)); } catch { /* already gone */ }
}
function trashAdd(entry) {
  const now = new Date();
  const e = { id: `${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: now.toISOString(), ...entry };
  const cutoff = now.getTime() - TRASH_DAYS * 864e5;
  const all = [e, ...readTrash()];
  const keep = all.filter((x, i) => i < TRASH_MAX && Date.parse(x.at) >= cutoff);
  dropMedia(all.filter((x) => !keep.includes(x)));
  writeTrash(keep);
  return e.id;
}
// What the app shows: no payloads, just enough to list and restore.
export function listTrash() {
  return readTrash().map(({ id, at, kind, label, project, data }) => ({ id, at, kind, label, ...(project ? { project } : {}),
    ...(kind === "item" ? { file: data?.file } : {}), ...(kind === "project" ? { needs: data?.needs ?? 0 } : {}) }));
}
export const trashVersion = () => (existsSync(TRASH_FILE) ? hash(readFileSync(TRASH_FILE, "utf8")) : "");

// Put a deleted thing back. Returns { kind, file?, id? } so the app can show where it went.
export function restoreTrash(id) {
  const list = readTrash();
  const e = list.find((x) => x.id === id);
  if (!e) throw new ConflictError("that is no longer in the trash");
  let out;
  if (e.kind === "item") {
    const { items } = loadInventoryWithVersions();
    if (items.some((i) => i.id === e.data.item.id)) throw new InputError(`id "${e.data.item.id}" is used by another item now`);
    const target = readFile(e.data.file);
    target.items.push(e.data.item);
    writeFile(target.p, target.header, target.items);
    out = { kind: "item", id: e.data.item.id, file: e.data.file };
  } else if (e.kind === "project") {
    mkdirSync(PROJ_DIR, { recursive: true });
    let file = e.data.file;
    for (let i = 2; existsSync(join(PROJ_DIR, file)); i++) file = e.data.file.replace(/(\.ya?ml)$/i, `-${i}$1`);
    for (const m of e.data.media ?? []) unstashMedia(m.stored, m.rel);
    writeFileSync(projPath(file), e.data.text);
    out = { kind: "project", file };
  } else if (e.kind === "idea") {
    const { ideas } = loadIdeas(), taken = new Set(ideas.map((x) => x.id)), { idea, index } = e.data;
    const back = taken.has(idea.id) ? { ...idea, id: freeIdeaId(idea.title, taken) } : idea;
    ideas.splice(Math.min(index, ideas.length), 0, back);
    writeIdeas(ideas);
    out = { kind: "idea", id: back.id };
  } else if (e.kind === "need" || e.kind === "image") {
    const proj = readProject(e.data.file);
    if (e.kind === "need") {
      const needs = [...(proj.needs ?? [])];
      const at = Math.min(e.data.index, needs.length);
      needs.splice(at, 0, e.data.need);
      // Drawing links that point at needs by number move back with them; the ones that pointed here return.
      const drawings = (proj.drawings ?? []).map((d, di) => {
        const parts = (d.parts ?? []).map((x) => (typeof x.need === "number" && x.need > at ? { ...x, need: x.need + 1 } : x));
        for (const x of (e.data.parts ?? []).filter((p) => p.drawing === di)) parts.splice(Math.min(x.pos ?? parts.length, parts.length), 0, { label: x.label, need: at + 1 });
        return withParts(d, parts);
      });
      writeProjectFile(e.data.file, { ...proj, needs, drawings });
    } else {
      if (!unstashMedia(e.data.stored, e.data.image.file)) throw new ConflictError("the picture file is gone");
      const images = [...(proj.images ?? [])];
      images.splice(Math.min(e.data.index, images.length), 0, e.data.image);
      writeProjectFile(e.data.file, { ...proj, images });
    }
    out = { kind: e.kind, file: e.data.file };
  } else throw new InputError(`unknown trash entry ${e.kind}`);
  writeTrash(readTrash().filter((x) => x.id !== id));
  return out;
}

// Delete for good: one entry, or everything when id is omitted.
export function purgeTrash(id) {
  const list = readTrash();
  const gone = id ? list.filter((x) => x.id === id) : list;
  if (id && !gone.length) throw new ConflictError("that is no longer in the trash");
  dropMedia(gone);
  writeTrash(list.filter((x) => !gone.includes(x)));
  return gone.length;
}

// ---------- projects ----------
const PROJECT_HEADER = "# Project: needs and planning. Edited in the maker-inventory app or by hand; format: README.md \"Project file\".";
const NEED_ORDER = ["name", "purpose", "id", "match", "qty", "unit", "optional", "unsure", "note", "sources", "buy"];
const MATCH_ORDER = ["file", "category", "material", "color", "finish", "brand", "tags", "specs", "text"];
const orderKeys = (o, order) => { const r = {}; for (const k of order) if (k in o) r[k] = o[k]; for (const k of Object.keys(o)) if (!(k in r)) r[k] = o[k]; return r; };
const projPath = (file) => {
  if (!/^[a-z0-9_][a-z0-9_.-]*\.ya?ml$/i.test(file ?? "")) throw new InputError(`bad project file name: ${file}`);
  return join(PROJ_DIR, file);
};
export const projectFileName = (name) => `${(norm(name).normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "project").slice(0, 60)}.yaml`;

// Where the facts about a need come from: sources [{ kind, title, url, file, note, read }].
// kind: product (shop page), datasheet, dims (measurements), cad (3D model) or other. url is a web page;
// file is a path, relative to the project folder unless it is absolute. note says what was taken from it
// or how far to trust it; read is the day it was read (YYYY-MM-DD). A plain string is a link or a title.
export const SOURCE_KINDS = ["product", "datasheet", "dims", "cad", "other"];
export function cleanSources(raw) {
  const s = (v) => String(v ?? "").trim();
  return (Array.isArray(raw) ? raw : raw ? [raw] : []).map((x) => {
    const o = typeof x === "string" ? (httpUrl(x) ? { url: x } : { title: x }) : x && typeof x === "object" ? x : {};
    const kind = s(o.kind).toLowerCase(), r = {};
    for (const k of ["title", "url", "file", "note"]) if (s(o[k])) r[k] = s(o[k]);
    const read = dayStr(o.read) ?? s(o.read);
    if (read) r.read = read;
    return Object.keys(r).length ? { kind: kind || "other", ...r } : null;
  }).filter(Boolean);
}
function sourceErrors(list) {
  return cleanSources(list).flatMap((x, i) => {
    const w = `source ${i + 1}${x.title ? ` (${x.title})` : ""}`;
    return [!SOURCE_KINDS.includes(x.kind) && `${w}: kind must be ${SOURCE_KINDS.join(", ")}, not "${x.kind}"`,
      x.url && !httpUrl(x.url) && `${w}: the link must start with http:// or https://`,
      x.read && !dayStr(x.read) && `${w}: read must be a date (YYYY-MM-DD)`].filter(Boolean);
  });
}

// Clean a need from the UI: drop empties, canonical vocab values in `match`, numbers as numbers.
function cleanNeed(raw) {
  const n = {};
  const str = (v) => (typeof v === "string" ? v.trim() : v);
  for (const k of ["name", "purpose", "id", "unit", "note"]) if (str(raw[k])) n[k] = str(raw[k]);
  if (raw.qty !== undefined && raw.qty !== "") n.qty = Number(raw.qty);
  // Is it needed? optional = nice to have, unsure = not decided yet (check before buying). Never both.
  if (raw.optional) n.optional = true;
  else if (raw.unsure) n.unsure = true;
  if (!n.id && raw.match && typeof raw.match === "object") {
    const m = {};
    for (const [k, v] of Object.entries(raw.match)) {
      if (k === "tags") { const a = [].concat(v ?? []).map(String).map((s) => s.trim()).filter(Boolean); if (a.length) m.tags = a; }
      else if (k === "specs") { const o = Object.fromEntries(Object.entries(v ?? {}).filter(([sk, sv]) => sk.trim() && String(sv).trim()).map(([sk, sv]) => [canon(VOCAB.specKeys, sk) ?? sk.trim(), String(sv).trim()])); if (Object.keys(o).length) m.specs = o; }
      else if (str(v)) m[k] = str(v);
    }
    const c = canonicalize(m, m.file);
    if (Object.keys(c).length) n.match = orderKeys(c, MATCH_ORDER);
  }
  if (n.unit) n.unit = canon(VOCAB.units, n.unit) ?? n.unit;
  if (raw.buy && typeof raw.buy === "object") { parsePrice(raw.buy.price); parseBuyQty(raw.buy.qty); } // typed but not a number is an error
  const sources = cleanSources(raw.sources);
  if (sources.length) n.sources = sources;
  const buy = foldBuy(raw.buy);
  if (buy) n.buy = buy;
  return orderKeys(n, NEED_ORDER);
}

export function projectErrors(p) {
  const errs = [];
  if (!String(p.name ?? "").trim()) errs.push("project needs a name");
  (p.needs ?? []).forEach((n, i) => {
    const where = `need ${i + 1}${n.name ? ` (${n.name})` : ""}`;
    if (!n.id && !n.match) errs.push(`${where}: pick an item or describe what matches`);
    if (n.qty !== undefined && (isNaN(n.qty) || n.qty <= 0)) errs.push(`${where}: qty must be a number > 0`);
    for (const e of sourceErrors(n.sources)) errs.push(`${where}: ${e}`);
  });
  return errs;
}

// ---------- project planning: status, to-dos, links, pictures ----------
export const PROJECT_STATUSES = ["idea", "planning", "building", "done", "paused"];
const PLAN_FIELDS = ["status", "folder", "todos", "links", "artifacts", "images", "drawings", "guides", "prints", "print_report"];
const IMAGE_TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
export const IMAGE_MAX_BYTES = 8 * 1024 * 1024;
// Pictures live in projects/media/<folder>/<file>; the project YAML stores that path relative to projects/.
const IMAGE_PATH = /^media\/[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9._-]*\.(png|jpe?g|webp|gif)$/;
export function mediaFile(rel) {
  if (!IMAGE_PATH.test(rel ?? "") || rel.includes("..")) throw new InputError(`bad picture path: ${rel}`);
  return join(PROJ_DIR, rel);
}
const str = (v) => String(v ?? "").trim();

// Validate and tidy the planning fields that are present; leaves out empty lists.
function cleanPlan(raw) {
  const out = {};
  if (raw.status !== undefined && str(raw.status)) {
    if (!PROJECT_STATUSES.includes(str(raw.status))) throw new InputError(`status must be one of ${PROJECT_STATUSES.join(", ")}`);
    out.status = str(raw.status);
  }
  const list = (v, key) => [].concat(v ?? []).map((x) => (typeof x === "string" ? { [key]: x } : x ?? {})).filter((x) => str(x[key]));
  if (raw.todos !== undefined) out.todos = list(raw.todos, "text").map((t) => ({ text: str(t.text), ...(str(t.group) ? { group: str(t.group) } : {}), ...(t.done ? { done: true } : {}) }));
  if (raw.links !== undefined) out.links = list(raw.links, "url").map((l) => {
    if (!/^https?:\/\/\S+$/i.test(str(l.url))) throw new InputError(`link must start with http:// or https://: ${str(l.url)}`);
    return str(l.title) ? { title: str(l.title), url: str(l.url) } : { url: str(l.url) };
  });
  // Artifacts: claude.ai pages about the project (a 3D Builds model, a guide, a tool), shown at the top of its page.
  if (raw.artifacts !== undefined) out.artifacts = list(raw.artifacts, "url").map((a) => {
    if (!/^https:\/\/claude\.ai\/\S+$/i.test(str(a.url))) throw new InputError(`artifact must be a https://claude.ai/ link: ${str(a.url)}`);
    return { title: str(a.title) || "Artifact", url: str(a.url) };
  });
  if (raw.images !== undefined) out.images = list(raw.images, "file").map((i) => {
    mediaFile(str(i.file));
    return str(i.caption) ? { file: str(i.file), caption: str(i.caption) } : { file: str(i.file) };
  });
  // Drawings: SVG files kept where they are made (e.g. the CAD folder), with labels in them linked to needs.
  if (raw.drawings !== undefined) out.drawings = list(raw.drawings, "file").map((d) => {
    if (!/\.svg$/i.test(str(d.file))) throw new InputError(`drawings must be .svg files: ${str(d.file)}`);
    const parts = [].concat(d.parts ?? []).filter((p) => str(p?.label) && str(p?.need))
      .map((p) => ({ label: str(p.label), need: /^\d+$/.test(str(p.need)) ? Number(p.need) : str(p.need) }));
    return { title: str(d.title) || basename(str(d.file)).replace(/\.svg$/i, ""), file: str(d.file), ...(parts.length ? { parts } : {}) };
  });
  // Guides: HTML pages that explain the project (how the circuit works, how to assemble it), kept where
  // they are made. The app shows them in a sandboxed frame.
  if (raw.guides !== undefined) out.guides = list(raw.guides, "file").map((g) => {
    if (!/\.html?$/i.test(str(g.file))) throw new InputError(`guides must be .html files: ${str(g.file)}`);
    return { title: str(g.title) || basename(str(g.file)).replace(/\.html?$/i, ""), file: str(g.file) };
  });
  // Printed parts: how many are needed and how many are printed.
  if (raw.prints !== undefined) out.prints = list(raw.prints, "part").map((p) => {
    const int = (v, k) => { const n = Number(v ?? 0); if (!Number.isFinite(n) || n < 0) throw new InputError(`${k} must be a number >= 0 (${str(p.part)})`); return Math.round(n); };
    const qty = int(p.qty ?? 1, "qty"), done = Math.min(int(p.done, "done"), qty);
    const o = { part: str(p.part), qty, done };
    if (p.g !== undefined && p.g !== "" && Number.isFinite(Number(p.g))) o.g = Number(p.g);
    if (str(p.size)) o.size = str(p.size);
    if (str(p.note)) o.note = str(p.note);
    return o;
  });
  if (raw.print_report !== undefined) out.print_report = str(raw.print_report);
  // The project's own folder (CAD files, BOM, log): lets agents and the sync reminder find its files.
  if (raw.folder !== undefined) out.folder = str(raw.folder);
  return out;
}

// The PRINT LIST block of a CAD build report:  "  BackPanel_1   1   183 x 211 x 5   75   75".
export function parsePrintList(text) {
  const lines = String(text).split(/\r?\n/);
  const start = lines.findIndex((l) => /^\s*PRINT LIST\b/.test(l));
  if (start < 0) throw new InputError("no PRINT LIST section in the report");
  const rows = [];
  const num = String.raw`\d+(?:\.\d+)?`;
  const row = new RegExp(String.raw`^\s+([^\s\[]\S*)\s+(\d+)\s+(${num}\s*x\s*${num}\s*x\s*${num})\s+(${num})\s+(${num})\s*$`);
  for (const l of lines.slice(start + 1)) {
    if (/^\s*PART\s+QTY/i.test(l)) continue;
    const m = row.exec(l);
    if (!m) break;
    rows.push({ part: m[1], qty: Number(m[2]), size: m[3].replace(/\s+/g, " "), g: Number(m[4]) });
  }
  if (!rows.length) throw new InputError("the PRINT LIST section has no parts");
  return rows;
}

// Read the print list from a build report into the project. Counts already printed are kept for parts
// that are still in the list; the report path is remembered so the app can read it again.
export function importPrints({ file, report, expect }) {
  const proj = readProject(file, expect);
  const path = str(report) || str(proj.print_report);
  if (!path) throw new InputError("no build report given");
  if (!existsSync(path)) throw new InputError(`report not found: ${path}`);
  const rows = parsePrintList(readFileSync(path, "utf8"));
  const old = new Map((proj.prints ?? []).map((p) => [p.part, p]));
  const changes = [];
  const prints = rows.map((r) => {
    const was = old.get(r.part);
    if (!was) changes.push(`new: ${r.part} × ${r.qty}`);
    else if (was.qty !== r.qty) changes.push(`qty: ${r.part} ${was.qty} -> ${r.qty}`);
    return { ...r, done: Math.min(was?.done ?? 0, r.qty), ...(was?.note ? { note: was.note } : {}) };
  });
  for (const p of proj.prints ?? []) if (!rows.some((r) => r.part === p.part)) changes.push(`gone from the report: ${p.part}${p.done ? ` (${p.done} printed)` : ""}`);
  saveProject({ originalFile: file, project: { name: proj.name, notes: proj.notes, needs: proj.needs ?? [], prints, print_report: path }, expect: hash(readFileSync(projPath(file), "utf8")) });
  return { file, parts: prints.length, changes };
}

// The HTML file of a project guide, only if the project lists it.
export function guideFile(file, index) {
  const proj = readProject(file);
  const g = (proj.guides ?? [])[Number(index)];
  if (!g || !/\.html?$/i.test(String(g.file ?? ""))) throw new InputError("no such guide");
  if (!existsSync(g.file)) throw new ConflictError(`guide file not found: ${g.file}`);
  return g.file;
}

// The SVG file of a project drawing, only if the project lists it.
export function drawingFile(file, index) {
  const proj = readProject(file);
  const d = (proj.drawings ?? [])[Number(index)];
  if (!d || !/\.svg$/i.test(String(d.file ?? ""))) throw new InputError("no such drawing");
  if (!existsSync(d.file)) throw new ConflictError(`drawing file not found: ${d.file}`);
  return d.file;
}

function readProject(file, expect) {
  const p = projPath(file);
  if (!existsSync(p)) throw new ConflictError(`project ${file} no longer exists`);
  const text = readFileSync(p, "utf8");
  if (expect && hash(text) !== expect) throw new ConflictError(`${file} was changed elsewhere`);
  return YAML.parse(text) ?? {};
}

function writeProjectFile(file, project) {
  const clean = { ...project };
  for (const k of ["todos", "links", "artifacts", "images", "drawings", "guides", "prints"]) if (Array.isArray(clean[k]) && !clean[k].length) delete clean[k];
  if (!clean.status) delete clean.status;
  if (!clean.print_report) delete clean.print_report;
  if (!clean.folder) delete clean.folder;
  const doc = new YAML.Document(orderKeys(clean, ["name", "status", "folder", "notes", "artifacts", "todos", "links", "images", "drawings", "guides", "print_report", "prints", "needs"]));
  YAML.visit(doc, { Pair(_, pair) {
    const k = pair.key?.value;
    // buy stays on one line unless a multi-line note needs block style to read well.
    const multiline = k === "buy" && pair.value?.items?.some((i) => String(i.value?.value ?? "").includes("\n"));
    if (["match", "buy", "tags", "specs"].includes(k) && pair.value && !multiline) pair.value.flow = true;
    if (["todos", "links", "artifacts", "images", "guides", "prints", "parts"].includes(k) && pair.value?.items) for (const m of pair.value.items) m.flow = true;
  } });
  const out = projPath(file);
  writeFileSync(`${out}.tmp`, `${PROJECT_HEADER}\n\n${doc.toString({ lineWidth: 0 })}`);
  renameSync(`${out}.tmp`, out);
}

// Save an uploaded picture (a data: URL from the app) and add it to the project.
export function addProjectImage({ file, data, caption, expect }) {
  const proj = readProject(file, expect);
  const m = /^data:(image\/[a-z+]+);base64,([A-Za-z0-9+/=]+)$/.exec(String(data ?? ""));
  if (!m || !IMAGE_TYPES[m[1]]) throw new InputError("pictures must be PNG, JPG, WebP or GIF");
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length > IMAGE_MAX_BYTES) throw new InputError("picture is larger than 8 MB");
  const folder = file.replace(/\.ya?ml$/i, "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+/, "") || "project";
  mkdirSync(join(PROJ_DIR, "media", folder), { recursive: true });
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  const ext = IMAGE_TYPES[m[1]];
  let rel = `media/${folder}/${stamp}.${ext}`;
  for (let i = 2; existsSync(join(PROJ_DIR, rel)); i++) rel = `media/${folder}/${stamp}-${i}.${ext}`;
  writeFileSync(mediaFile(rel), bytes);
  writeProjectFile(file, { ...proj, ...cleanPlan({ images: [...(proj.images ?? []), { file: rel, caption }] }) });
  return rel;
}

// Remove a picture from the project; its file goes to the trash.
export function deleteProjectImage({ file, image, expect }) {
  const proj = readProject(file, expect);
  mediaFile(image);
  const index = (proj.images ?? []).findIndex((i) => (typeof i === "string" ? i : i.file) === image);
  if (index < 0) throw new ConflictError("that picture is no longer in the project");
  const entry = proj.images[index], img = typeof entry === "string" ? { file: entry } : entry;
  const images = proj.images.filter((_, i) => i !== index);
  writeProjectFile(file, { ...proj, ...cleanPlan({ images }) });
  const stored = stashMedia(image);
  return trashAdd({ kind: "image", label: img.caption || basename(image), project: proj.name, data: { file, image: img, index, stored } });
}

const withParts = (d, parts) => { const { parts: _, ...rest } = d; return parts.length ? { ...rest, parts } : rest; };
// Remove one need (by index) from a project. Drawing links to it are removed and links to later needs
// renumbered; the trash keeps both so a restore puts everything back.
export function deleteNeed({ file, index, expect }) {
  const proj = readProject(file, expect);
  const i = Number(index), needs = [...(proj.needs ?? [])];
  if (!Number.isInteger(i) || !needs[i]) throw new ConflictError("that need is no longer in the project");
  const [need] = needs.splice(i, 1);
  const parts = [];
  const drawings = (proj.drawings ?? []).map((d, di) => withParts(d, (d.parts ?? []).flatMap((x, pos) => {
    if (typeof x.need !== "number") return [x];
    if (x.need === i + 1) { parts.push({ drawing: di, pos, label: x.label }); return []; }
    return [x.need > i + 1 ? { ...x, need: x.need - 1 } : x];
  })));
  writeProjectFile(file, { ...proj, needs, drawings });
  return trashAdd({ kind: "need", label: need.name || describe(need), project: proj.name, data: { file, index: i, need, parts } });
}

// Put a project list (needs, prints, todos, links, images) in the user's own order: move one row from
// index `from` to index `to`, or give the whole new `order` (old indexes, e.g. a sorted view to keep).
// Drawing links that point at needs by number follow the needs.
export const MOVABLE_LISTS = ["needs", "prints", "todos", "links", "images"];
// A to-do dropped among another group's tasks also gets that `group` ("" = no group).
export function moveRow({ file, list, from, to, order: given, group, expect }) {
  if (!MOVABLE_LISTS.includes(list)) throw new InputError(`cannot reorder ${list}`);
  const proj = readProject(file, expect);
  const rows = [...(proj[list] ?? [])];
  let order = rows.map((_, i) => i);
  if (given !== undefined) {
    const ok = Array.isArray(given) && given.length === rows.length && [...given].sort((a, b) => a - b).every((x, i) => x === i);
    if (!ok) throw new ConflictError(`the ${list} changed; reload and try again`);
    order = given.map(Number);
  } else {
    const f = Number(from), t = Number(to);
    if (!Number.isInteger(f) || !rows[f]) throw new ConflictError("that row is no longer in the project");
    if (!Number.isInteger(t) || t < 0 || t >= rows.length) throw new InputError(`no place ${to} in ${list}`);
    order.splice(t, 0, ...order.splice(f, 1));
  }
  if (list === "todos" && group !== undefined && given === undefined) {
    const { group: _, ...row } = typeof rows[Number(from)] === "string" ? { text: rows[Number(from)] } : rows[Number(from)];
    rows[Number(from)] = String(group).trim() ? { ...row, group: String(group).trim() } : row;
  } else if (order.every((x, i) => x === i)) return;
  const out = { ...proj, [list]: order.map((i) => rows[i]) };
  if (list === "needs") {
    const num = new Map(order.map((old, now) => [old + 1, now + 1]));
    out.drawings = (proj.drawings ?? []).map((d) => withParts(d, (d.parts ?? []).map((x) => (typeof x.need === "number" && num.has(x.need) ? { ...x, need: num.get(x.need) } : x))));
  }
  writeProjectFile(file, out);
}

// Create or update a project. Renaming the project renames its file (unless it is an example).
// Planning fields the caller leaves out (status, todos, links, images) keep their saved values,
// so the needs editor and an agent editing needs never wipe the to-do list or pictures.
export function saveProject({ originalFile, project, expect }) {
  const clean = { name: String(project.name ?? "").trim() };
  if (String(project.notes ?? "").trim()) clean.notes = String(project.notes).trim();
  clean.needs = (project.needs ?? []).map(cleanNeed);
  const errs = projectErrors(clean);
  if (errs.length) throw new InputError(errs.join("; "));
  mkdirSync(PROJ_DIR, { recursive: true });

  let file = originalFile;
  const saved = originalFile ? readProject(originalFile, expect) : {};
  Object.assign(clean, cleanPlan(Object.fromEntries(PLAN_FIELDS.map((k) => [k, project[k] !== undefined ? project[k] : saved[k]]))));
  // Drawing links point at needs by number. When the caller says where each need was before
  // (needFrom[i] = old index, null = new), links follow their need and links to removed needs go.
  if (project.drawings === undefined && Array.isArray(project.needFrom) && project.needFrom.length === clean.needs.length && clean.drawings) {
    const num = new Map(project.needFrom.flatMap((old, now) => (Number.isInteger(old) ? [[old + 1, now + 1]] : [])));
    clean.drawings = clean.drawings.map((d) => withParts(d, (d.parts ?? []).flatMap((x) => (typeof x.need !== "number" ? [x] : num.has(x.need) ? [{ ...x, need: num.get(x.need) }] : []))));
  }
  const wanted = projectFileName(clean.name);
  if (!originalFile || (!originalFile.startsWith("_") && wanted !== originalFile)) {
    file = wanted;
    for (let i = 2; existsSync(join(PROJ_DIR, file)) && file !== originalFile; i++) file = wanted.replace(/\.yaml$/, `-${i}.yaml`);
  }
  writeProjectFile(file, clean);
  if (originalFile && originalFile !== file) unlinkSync(projPath(originalFile));
  return file;
}

// Find a project file from what a person or agent would type: file name (with or without .yaml),
// project name, or a unique part of either.
export function findProjectFile(query) {
  if (!existsSync(PROJ_DIR)) return null;
  const files = readdirSync(PROJ_DIR).filter((f) => /\.ya?ml$/.test(f));
  const q = norm(query).replace(/\.ya?ml$/, "");
  const named = files.map((f) => ({ f, base: f.replace(/\.ya?ml$/, "").toLowerCase(), name: norm((YAML.parse(readFileSync(join(PROJ_DIR, f), "utf8")) ?? {}).name) }));
  const exact = named.filter((x) => x.base === q || x.name === q);
  if (exact.length === 1) return exact[0].f;
  const part = named.filter((x) => x.base.includes(q) || x.name.includes(q));
  if (part.length === 1) return part[0].f;
  if (part.length > 1) throw new InputError(`"${query}" matches several projects: ${part.map((x) => x.f).join(", ")}`);
  return null;
}

// Apply a small change list to a project's planning (used by agents after a work session):
//   { status, notes_append, todos: { done, undo, remove, add, edit: [{ ref, text }] }, links: { remove } (old links only),
//     needs: { purpose: [{ ref, text }], buy: [{ ref, note, group, qty, price, stage, ordered }], sources: [{ ref, add, remove, set }], note, needed: [{ ref, value: yes|unsure|optional }] }, folder,
//     prints: { printed: [{ ref, n }], set: [{ ref, done }] },
//     drawings: { add: [{ title, file }], remove: [ref], map: [{ drawing, label, need }], unmap: [{ drawing, label }] },
//     guides: { add: [{ title, file }], remove: [ref] }, artifacts: { add: [{ title, url }], remove: [ref] } }
// A ref is a 1-based number, the exact text, or a part of the text that matches only one entry.
// Returns what changed; with dryRun nothing is written.
export function updateProjectPlan({ file, patch, expect, dryRun = false }) {
  const proj = readProject(file, expect);
  const todos = (proj.todos ?? []).map((t) => (typeof t === "string" ? { text: t } : { ...t }));
  const links = (proj.links ?? []).map((l) => (typeof l === "string" ? { url: l } : { ...l }));
  const changes = [];
  const find = (list, ref, key, what) => {
    if (typeof ref === "number" || /^\d+$/.test(String(ref))) {
      const i = Number(ref) - 1;
      if (!list[i]) throw new InputError(`${what} ${ref} does not exist (there are ${list.length})`);
      return i;
    }
    const r = norm(ref);
    const exact = list.findIndex((x) => norm(x[key]) === r);
    if (exact >= 0) return exact;
    const hits = list.map((x, i) => [x, i]).filter(([x]) => norm(x[key]).includes(r) || (key === "url" && norm(x.title).includes(r)));
    if (hits.length === 1) return hits[0][1];
    throw new InputError(hits.length ? `"${ref}" matches ${hits.length} ${what}s; use the number` : `no ${what} matches "${ref}"`);
  };
  const p = patch ?? {};
  // Resolve every ref against the list as it was, so numbers don't shift while we work.
  const t = p.todos ?? {};
  for (const ref of t.done ?? []) { const i = find(todos, ref, "text", "to-do"); if (!todos[i].done) { todos[i].done = true; changes.push(`done: ${todos[i].text}`); } }
  for (const ref of t.undo ?? []) { const i = find(todos, ref, "text", "to-do"); if (todos[i].done) { delete todos[i].done; changes.push(`not done: ${todos[i].text}`); } }
  for (const { ref, text } of t.edit ?? []) { const i = find(todos, ref, "text", "to-do"); if (String(text ?? "").trim() && todos[i].text !== text.trim()) { changes.push(`edit: ${todos[i].text} -> ${text.trim()}`); todos[i].text = text.trim(); } }
  const dropTodos = new Set((t.remove ?? []).map((ref) => find(todos, ref, "text", "to-do")));
  for (const i of dropTodos) changes.push(`remove: ${todos[i].text}`);
  const keptTodos = todos.filter((_, i) => !dropTodos.has(i));
  for (const a of t.add ?? []) {
    const s = String((a && typeof a === "object" ? a.text : a) ?? "").trim(), group = String(a?.group ?? "").trim();
    if (!s) continue;
    if (keptTodos.some((x) => norm(x.text) === norm(s))) { changes.push(`already listed: ${s}`); continue; }
    keptTodos.push(group ? { text: s, group } : { text: s }); changes.push(`add: ${s}`);
  }
  const l = p.links ?? {};
  const dropLinks = new Set((l.remove ?? []).map((ref) => find(links, ref, "url", "link")));
  for (const i of dropLinks) changes.push(`remove link: ${links[i].title || links[i].url}`);
  const keptLinks = links.filter((_, i) => !dropLinks.has(i));
  // Project-wide links are no longer added: a link belongs with the thing it is about, in a need's
  // shopping note (needs.buy) or an item's source. Old links in a file are kept and can be removed.
  if ((l.add ?? []).length) throw new InputError("projects no longer take links: put a shop link in the need's shopping note (needs.buy) and where a part came from in the item's source");
  for (const link of l.add ?? []) {
    const add = typeof link === "string" ? { url: link } : link;
    if (keptLinks.some((x) => norm(x.url) === norm(add.url))) { changes.push(`link already there: ${add.url}`); continue; }
    keptLinks.push(add); changes.push(`add link: ${add.title ? add.title + " – " : ""}${add.url}`);
  }
  // What each part is for: needs.purpose [{ ref, text }], ref = need number or (part of) its name.
  const needs = (proj.needs ?? []).map((n) => ({ ...n }));
  for (const { ref, text } of p.needs?.purpose ?? []) {
    const i = find(needs.map((n) => ({ name: n.name ?? n.id ?? "" })), ref, "name", "need");
    const v = String(text ?? "").trim();
    if ((needs[i].purpose ?? "") !== v) { changes.push(`purpose: ${needs[i].name ?? needs[i].id} -> ${v || "(none)"}`); if (v) needs[i].purpose = v; else delete needs[i].purpose; }
  }
  // Shopping note of a need: needs.buy [{ ref, note }] replaces it ("" clears it). where / est_price / link
  // are still accepted and added to the top of the note, unless the note already says them.
  // price sets what buying the row costs (a number; "" or null clears it). Left out, it is kept.
  // qty sets how many are bought when it is not just what is missing ("" or null clears it). Left out, it is kept.
  // stage: "explore" (shopping list), "planned" or "ordered"; ordered: the day it was ordered (default today).
  // The older ready: true / false means planned / explore. Left out, the stage is kept.
  // group sets the label the purchases list groups the row under (e.g. "Omgång 1"); "" or null clears it. Left out, it is kept.
  for (const { ref, note, price, qty, ready, stage, ordered, group, ...old } of p.needs?.buy ?? []) {
    const i = find(needs.map((n) => ({ name: n.name ?? n.id ?? "" })), ref, "name", "need");
    if (old.link && !/^https?:\/\/\S+$/i.test(String(old.link).trim())) throw new InputError(`buy link must start with http:// or https://: ${old.link}`);
    const was = foldBuy(needs[i].buy) ?? {}, name = needs[i].name ?? needs[i].id;
    const before = was.note ?? "";
    const after = foldBuy({ ...old, note: note !== undefined ? note : before })?.note ?? "";
    if (after !== before) changes.push(`buy: ${name} -> ${after ? `note: ${after.split(/\r?\n/)[0]}${after.includes("\n") ? " …" : ""}` : "note removed"}`);
    const pr = price !== undefined ? parsePrice(price) : was.price;
    if (pr !== was.price) changes.push(`price: ${name} -> ${pr ?? "(none)"}`);
    const gr = group !== undefined ? String(group ?? "").trim() || undefined : was.group;
    if (gr !== was.group) changes.push(`group: ${name} -> ${gr ?? "(none)"}`);
    const bq = qty !== undefined ? parseBuyQty(qty) : was.qty;
    if (bq !== was.qty) changes.push(`buy qty: ${name} -> ${bq ?? "(what is missing)"}`);
    if (ready !== undefined && typeof ready !== "boolean") throw new InputError(`buy ready must be true or false, not "${ready}"`);
    let st = stage === undefined || stage === null ? stage : String(stage).trim().toLowerCase();
    if (st !== undefined && st !== null && !["explore", "", ...BUY_STAGES].includes(st)) throw new InputError(`buy stage must be explore, planned or ordered, not "${stage}"`);
    if (st === undefined && ready !== undefined) st = ready ? "planned" : "explore";
    const sg = st === undefined ? was.stage : BUY_STAGES.includes(st) ? st : undefined;
    if (ordered !== undefined && !dayStr(ordered)) throw new InputError(`buy ordered must be a date (YYYY-MM-DD), not "${ordered}"`);
    const od = sg !== "ordered" ? undefined : ordered !== undefined ? dayStr(ordered) : was.stage === "ordered" && was.ordered ? was.ordered : today();
    if (sg !== was.stage) changes.push(`stage: ${name} -> ${sg ?? "explore"}${od ? ` (${od})` : ""}`);
    else if (od !== was.ordered && sg === "ordered") changes.push(`ordered: ${name} -> ${od}`);
    const b = { ...(after ? { note: after } : {}), ...(gr ? { group: gr } : {}), ...(bq !== undefined ? { qty: bq } : {}), ...(pr !== undefined ? { price: pr } : {}), ...(sg ? { stage: sg } : {}), ...(od ? { ordered: od } : {}) };
    if (Object.keys(b).length) needs[i].buy = b; else delete needs[i].buy;
  }
  // Is it needed: needs.needed [{ ref, value: "yes" | "unsure" | "optional" }].
  for (const { ref, value } of p.needs?.needed ?? []) {
    const i = find(needs.map((n) => ({ name: n.name ?? n.id ?? "" })), ref, "name", "need");
    const v = String(value ?? "").trim().toLowerCase();
    if (!["yes", "unsure", "optional"].includes(v)) throw new InputError(`needed must be yes, unsure or optional, not "${value}"`);
    const was = needs[i].optional ? "optional" : needs[i].unsure ? "unsure" : "yes";
    if (was !== v) {
      changes.push(`needed: ${needs[i].name ?? needs[i].id} -> ${v}`);
      delete needs[i].optional; delete needs[i].unsure;
      if (v !== "yes") needs[i][v] = true;
    }
  }
  // Where the facts come from: needs.sources [{ ref, add: [source], remove: [n or part of title/link], set: [source] }].
  // set replaces the whole list. A source with the same kind and link/file as one already there replaces it.
  for (const { ref, add, remove, set } of p.needs?.sources ?? []) {
    const i = find(needs.map((n) => ({ name: n.name ?? n.id ?? "" })), ref, "name", "need");
    const name = needs[i].name ?? needs[i].id, was = cleanSources(needs[i].sources);
    let list = set !== undefined ? cleanSources(set) : was;
    const drop = new Set((remove ?? []).map((x) => find(list.map((y) => ({ title: [y.title, y.url, y.file].filter(Boolean).join(" ") })), x, "title", "source")));
    list = list.filter((_, j) => !drop.has(j));
    for (const x of cleanSources(add)) {
      const at = list.findIndex((y) => y.kind === x.kind && norm(y.url ?? y.file ?? y.title) === norm(x.url ?? x.file ?? x.title));
      if (at >= 0) list[at] = x; else list.push(x);
    }
    const bad = sourceErrors(list);
    if (bad.length) throw new InputError(`${name}: ${bad.join("; ")}`);
    if (JSON.stringify(list) !== JSON.stringify(was)) {
      changes.push(`sources: ${name} -> ${list.length ? list.map((x) => `${x.kind}: ${x.title ?? x.url ?? x.file ?? x.note}`).join(", ") : "(none)"}`);
      if (list.length) needs[i].sources = list; else delete needs[i].sources;
    }
  }
  // A need's note: needs.note [{ ref, text }] replaces it ("" clears it).
  for (const { ref, text } of p.needs?.note ?? []) {
    const i = find(needs.map((n) => ({ name: n.name ?? n.id ?? "" })), ref, "name", "need");
    const v = String(text ?? "").trim();
    if ((needs[i].note ?? "") !== v) { changes.push(`note: ${needs[i].name ?? needs[i].id} -> ${v || "(none)"}`); if (v) needs[i].note = v; else delete needs[i].note; }
  }
  let status = proj.status;
  if (p.status !== undefined && p.status !== status) { status = p.status || undefined; changes.push(`status: ${proj.status ?? "none"} -> ${p.status || "none"}`); }
  let folder = proj.folder;
  if (p.folder !== undefined && String(p.folder ?? "").trim() !== (proj.folder ?? "")) { folder = String(p.folder ?? "").trim(); changes.push(`folder: ${proj.folder ?? "none"} -> ${folder || "none"}`); }
  let notes = proj.notes;
  if (String(p.notes_append ?? "").trim()) { notes = [notes, String(p.notes_append).trim()].filter(Boolean).join("\n"); changes.push(`notes: + ${String(p.notes_append).trim()}`); }

  // Printed parts: { prints: { printed: [{ ref, n }], set: [{ ref, done }] } } (ref = number or part name).
  const prints = (proj.prints ?? []).map((x) => ({ ...x }));
  const partRef = (ref) => find(prints.map((x) => ({ part: x.part })), ref, "part", "printed part");
  for (const { ref, n } of p.prints?.printed ?? []) {
    const i = partRef(ref), was = prints[i].done ?? 0;
    prints[i].done = Math.max(0, Math.min(prints[i].qty, was + Number(n ?? 1)));
    if (prints[i].done !== was) changes.push(`printed: ${prints[i].part} ${was} -> ${prints[i].done} of ${prints[i].qty}`);
  }
  for (const { ref, done } of p.prints?.set ?? []) {
    const i = partRef(ref), was = prints[i].done ?? 0;
    prints[i].done = Math.max(0, Math.min(prints[i].qty, Number(done ?? 0)));
    if (prints[i].done !== was) changes.push(`printed: ${prints[i].part} ${was} -> ${prints[i].done} of ${prints[i].qty}`);
  }

  // Drawings: { drawings: { add: [{ title, file }], remove: [ref], map: [{ drawing, label, need }], unmap: [{ drawing, label }] } }
  let drawings = (proj.drawings ?? []).map((d) => ({ ...d, parts: [...(d.parts ?? [])] }));
  const dw = p.drawings ?? {};
  const drawRef = (ref) => find(drawings.map((d) => ({ title: `${d.title} ${d.file}` })), ref, "title", "drawing");
  for (const ref of dw.remove ?? []) { const i = drawRef(ref); changes.push(`remove drawing: ${drawings[i].title}`); drawings = drawings.filter((_, j) => j !== i); }
  for (const d of dw.add ?? []) {
    const f = String(d.file ?? "").trim();
    if (drawings.some((x) => norm(x.file) === norm(f))) { changes.push(`drawing already there: ${f}`); continue; }
    drawings.push({ title: String(d.title ?? "").trim(), file: f, parts: [] }); changes.push(`add drawing: ${d.title || f}`);
  }
  for (const { drawing, label, need } of dw.map ?? []) {
    const i = drawRef(drawing ?? 1), l = String(label ?? "").trim();
    const ni = find(needs.map((n) => ({ name: n.name ?? n.id ?? "" })), need, "name", "need");
    drawings[i].parts = [...drawings[i].parts.filter((x) => norm(x.label) !== norm(l)), { label: l, need: ni + 1 }];
    changes.push(`link: "${l}" in ${drawings[i].title} -> need ${ni + 1} (${needs[ni].name ?? needs[ni].id})`);
  }
  for (const { drawing, label } of dw.unmap ?? []) {
    const i = drawRef(drawing ?? 1), before = drawings[i].parts.length;
    drawings[i].parts = drawings[i].parts.filter((x) => norm(x.label) !== norm(label));
    if (drawings[i].parts.length !== before) changes.push(`unlink: "${label}" in ${drawings[i].title}`);
  }

  // Guides: { guides: { add: [{ title, file }], remove: [ref] } }
  let guides = (proj.guides ?? []).map((g) => ({ ...g }));
  const gw = p.guides ?? {};
  for (const ref of gw.remove ?? []) { const i = find(guides.map((g) => ({ title: `${g.title} ${g.file}` })), ref, "title", "guide"); changes.push(`remove guide: ${guides[i].title}`); guides = guides.filter((_, j) => j !== i); }
  for (const g of gw.add ?? []) {
    const f = String(g.file ?? "").trim();
    if (guides.some((x) => norm(x.file) === norm(f))) { changes.push(`guide already there: ${f}`); continue; }
    guides.push({ title: String(g.title ?? "").trim(), file: f }); changes.push(`add guide: ${g.title || f}`);
  }

  // Artifacts: { artifacts: { add: [{ title, url }], remove: [ref] } }. Adding a listed url with a new title renames it.
  let artifacts = (proj.artifacts ?? []).map((a) => ({ ...a }));
  const aw = p.artifacts ?? {};
  const dropArts = new Set((aw.remove ?? []).map((ref) => find(artifacts, ref, "url", "artifact")));
  for (const i of dropArts) changes.push(`remove artifact: ${artifacts[i].title}`);
  artifacts = artifacts.filter((_, i) => !dropArts.has(i));
  for (const a of aw.add ?? []) {
    const url = String((typeof a === "string" ? a : a?.url) ?? "").trim(), title = String(a?.title ?? "").trim();
    const was = artifacts.find((x) => x.url === url);
    if (was && (!title || title === was.title)) { changes.push(`artifact already there: ${was.title}`); continue; }
    if (was) { changes.push(`rename artifact: ${was.title} -> ${title}`); was.title = title; continue; }
    artifacts.push({ title, url }); changes.push(`add artifact: ${title || url}`);
  }

  const real = changes.filter((c) => !/^(artifact already there|already listed|link already there|drawing already there|guide already there)/.test(c));
  if (!dryRun && real.length) {
    // saveProject validates everything (status, http links) and refuses if the file changed meanwhile.
    const project = { name: proj.name, notes, needs, status: status ?? "", folder: folder ?? "", todos: keptTodos, links: keptLinks, artifacts, prints, drawings, guides };
    saveProject({ originalFile: file, project, expect: expect ?? hash(readFileSync(projPath(file), "utf8")) });
  }
  return { file, changes, written: !dryRun && real.length > 0 };
}

// A deleted project goes to the trash with its pictures.
export function deleteProject({ file, expect }) {
  const proj = readProject(file, expect);
  const text = readFileSync(projPath(file), "utf8");
  const media = [];
  for (const i of proj.images ?? []) {
    const rel = typeof i === "string" ? i : i.file;
    try { const stored = stashMedia(rel); if (stored) media.push({ rel, stored }); } catch { /* keep going */ }
  }
  unlinkSync(projPath(file));
  return trashAdd({ kind: "project", label: proj.name || file, data: { file, text, media, needs: (proj.needs ?? []).length } });
}

export function copyExampleProject() {
  mkdirSync(PROJ_DIR, { recursive: true });
  const src = join(ROOT, "examples", "projects", "plant-watering.yaml");
  let file = "plant-watering.yaml";
  for (let i = 2; existsSync(join(PROJ_DIR, file)); i++) file = `plant-watering-${i}.yaml`;
  copyFileSync(src, join(PROJ_DIR, file));
  return file;
}

// ---------- stock changes ----------
// Apply several changes at once (e.g. "mark project as built"): [{ id, delta } | { id, set: { field: value } }].
export function adjustStock(changes) {
  if (!Array.isArray(changes) || !changes.length) throw new InputError("no changes");
  const { items } = loadInventoryWithVersions();
  const byFile = new Map();
  for (const ch of changes) {
    const it = items.find((i) => i.id === ch.id);
    if (!it) throw new ConflictError(`item ${ch.id} no longer exists`);
    if (!byFile.has(it._file)) byFile.set(it._file, readFile(it._file));
    const f = byFile.get(it._file);
    const target = f.items.find((i) => i.id === ch.id);
    if (ch.delta !== undefined) {
      if (isNaN(Number(ch.delta))) throw new InputError(`bad delta for ${ch.id}`);
      target.qty = Math.max(0, Math.round((Number(target.qty ?? 0) + Number(ch.delta)) * 1000) / 1000);
    }
    for (const [k, v] of Object.entries(ch.set ?? {})) {
      if (!["in_use", "location", "verified"].includes(k)) throw new InputError(`can't set ${k} here`);
      if (v === null || v === "") delete target[k]; else target[k] = v;
    }
  }
  for (const f of byFile.values()) writeFile(f.p, f.header, f.items);
}

// ---------- setup / admin ----------
export function initData() {
  mkdirSync(INV_DIR, { recursive: true });
  mkdirSync(PROJ_DIR, { recursive: true });
  const tdir = join(ROOT, "templates", "inventory");
  const created = [];
  for (const f of readdirSync(tdir)) {
    const dst = join(INV_DIR, f);
    if (!existsSync(dst)) { copyFileSync(join(tdir, f), dst); created.push(dst); }
  }
  return created;
}

// ---------- project logbook ----------
// The cadkit /log skill keeps a logbook in the project's own folder: <folder>/logbok/YYYY-MM.md, one file
// per month, "## YYYY-MM-DD weekday" per day and one line per entry: "- HH:MM **kind** (tag) text", with
// "*Varför:*", "*I stället för:*" and "*(i efterhand)*" inside the text. The app reads it and can add an entry
// by hand in the same format (keep it in step with cadkit's logbook.mjs). The logbook stays in the project
// folder; nothing of it is stored in projects/.
export const LOG_DIR_NAME = "logbok";
export const LOG_KINDS = ["note", "done", "measured", "problem", "fixed", "decided", "bought", "printed"];
const LOG_ENTRY = /^- (\d{2}:\d{2}|--:--) \*\*(\w+)\*\*(?: \(([^)]*)\))? (.*)$/;
const LOG_MAX = 3000;
const pad2 = (n) => String(n).padStart(2, "0");

// The logbook folder of a project folder: its own logbok/, else the nearest one above it (the folder may
// point into a version folder), never above the home folder.
export function logDirOf(folder) {
  if (!folder || typeof folder !== "string") return null;
  const home = resolve(homedir()).toLowerCase();
  for (let d = resolve(folder), i = 0; i < 4; i++, d = dirname(d)) {
    const l = join(d, LOG_DIR_NAME);
    try { if (statSync(l).isDirectory()) return l; } catch { /* not here */ }
    if (d.toLowerCase() === home || dirname(d) === d) break;
  }
  return null;
}
const logFiles = (dir) => readdirSync(dir).filter((n) => /^\d{4}-\d{2}\.md$/.test(n)).sort();

// Split an entry's text into its parts: what happened, why, what was rejected, written afterwards.
function splitLogText(text) {
  let t = text, after = false, why = "", instead = "";
  if (/\s*\*\(i efterhand\)\*\s*$/.test(t)) { after = true; t = t.replace(/\s*\*\(i efterhand\)\*\s*$/, ""); }
  const ins = t.match(/\s*\*I stället för:\*\s*(.*)$/); if (ins) { instead = ins[1].trim(); t = t.slice(0, ins.index); }
  const w = t.match(/\s*\*Varför:\*\s*(.*)$/); if (w) { why = w[1].trim(); t = t.slice(0, w.index); }
  return { text: t.trim(), why, instead, after };
}

// All entries, oldest first, plus the problems that look unsolved (no later "fixed" sharing two words).
export function readLog(folder) {
  const dir = logDirOf(folder);
  if (!dir) return { dir: folder ? join(resolve(folder), LOG_DIR_NAME) : null, exists: false, entries: [], open: [] };
  const entries = [];
  for (const f of logFiles(dir)) {
    let day = "";
    for (const line of readFileSync(join(dir, f), "utf8").split(/\r?\n/)) {
      const h = line.match(/^## (\d{4}-\d{2}-\d{2})/);
      if (h) { day = h[1]; continue; }
      const e = line.match(LOG_ENTRY);
      if (e) entries.push({ day, time: e[1], kind: e[2], tag: e[3] || "", ...splitLogText(e[4]), month: f.slice(0, 7) });
    }
  }
  const words = (s) => new Set(s.toLowerCase().match(/[a-zåäö0-9]{4,}/g) || []);
  const fixes = entries.filter((e) => e.kind === "fixed");
  const open = entries.map((e, i) => [e, i]).filter(([e]) => e.kind === "problem").filter(([pr]) => {
    const w = words(pr.text);
    return !fixes.filter((f) => `${f.day} ${f.time}` >= `${pr.day} ${pr.time}`).some((f) => [...words(f.text)].filter((x) => w.has(x)).length >= 2);
  }).map(([, i]) => i);
  const skip = Math.max(0, entries.length - LOG_MAX);
  return { dir, exists: true, entries: entries.slice(skip), open: open.filter((i) => i >= skip).map((i) => i - skip), total: entries.length };
}

// Changes when any month file changes, so an open page reloads when an agent logs something.
export function logVersion(folder) {
  const dir = logDirOf(folder);
  if (!dir) return "";
  return logFiles(dir).map((f) => { const s = statSync(join(dir, f)); return `${f}:${s.size}:${s.mtimeMs}`; }).join("|");
}

// The tag cadkit writes: the phase in project.yaml, else the newest vN folder.
function logTag(root) {
  try {
    const y = join(root, "project.yaml");
    if (existsSync(y)) { const m = readFileSync(y, "utf8").match(/^phase:\s*["']?([\w-]+)/m); if (m) return m[1]; }
    const vs = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && /^v\d+$/i.test(e.name)).map((e) => Number(e.name.slice(1)));
    if (vs.length) return `v${Math.max(...vs)}`;
  } catch { /* no tag */ }
  return "";
}

const LOG_README = (name) => `# Logbok: ${name}

En fil per månad (\`ÅÅÅÅ-MM.md\`), en rubrik per dag, en rad per händelse med klockslag.
Nyast längst ner. Skrivs av Claude (cadkit \`/log\`, \`logbook.mjs\`) eller i maker-inventory; redigera fritt.

Rad: \`- HH:MM **typ** (version/fas) text\`

| typ | betyder |
|---|---|
| decided | beslut: vad som valdes, *varför*, och *i stället för* vad |
| measured | uppmätt värde, med enhet och förhållanden |
| problem / fixed | något gick fel / vad som löste det |
| done | ett steg är klart |
| printed / bought | utskrivet (del, material, inställning) / köpt (del, butik, pris) |
| note | allt annat värt att minnas |
`;

// Add one entry to a project's logbook (creating logbok/ in the project folder if there is none).
// `day` (YYYY-MM-DD, not in the future) writes it afterwards: sorted into its day, marked "(i efterhand)",
// time "--:--" unless `time` (HH:MM) is given.
export function addLogEntry({ file, kind, text, why, instead, tag, day, time, now = new Date() }) {
  const proj = readProject(file);
  if (!proj.folder) throw new InputError("the project has no folder: set one under Edit first");
  if (!existsSync(proj.folder)) throw new InputError(`project folder not found: ${proj.folder}`);
  const k = str(kind || "note").toLowerCase();
  if (!LOG_KINDS.includes(k)) throw new InputError(`kind must be one of ${LOG_KINDS.join(", ")}`);
  const flat = (s) => str(s).replace(/\s*\n+\s*/g, " ");
  if (!flat(text)) throw new InputError("nothing to log");
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(str(time))) throw new InputError("time must be HH:MM");
  let when = now, late = false;
  if (day) {
    const m = str(day).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    when = m && new Date(+m[1], +m[2] - 1, +m[3]);
    if (!m || when.getMonth() !== +m[2] - 1 || when.getDate() !== +m[3]) throw new InputError("day must be a real YYYY-MM-DD");
    const todayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    if (str(day) > todayStr) throw new InputError("the day is in the future");
    late = str(day) !== todayStr;
  }
  const dir = logDirOf(proj.folder) ?? join(resolve(proj.folder), LOG_DIR_NAME);
  const root = dirname(dir);
  mkdirSync(dir, { recursive: true });
  if (!existsSync(join(dir, "README.md"))) writeFileSync(join(dir, "README.md"), LOG_README(basename(root)));
  const f = join(dir, `${when.getFullYear()}-${pad2(when.getMonth() + 1)}.md`);
  const dayStrOf = `${when.getFullYear()}-${pad2(when.getMonth() + 1)}-${pad2(when.getDate())}`;
  const weekday = when.toLocaleDateString("sv-SE", { weekday: "long" });
  const hhmm = time ? str(time) : late ? "--:--" : `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  let body = flat(text);
  if (flat(why)) body += ` *Varför:* ${flat(why)}`;
  if (flat(instead)) body += ` *I stället för:* ${flat(instead)}`;
  if (late) body += " *(i efterhand)*";
  const tg = tag === undefined || tag === null ? (late ? "" : logTag(root)) : flat(tag).replace(/[()]/g, "");
  const line = `- ${hhmm} **${k}**${tg ? ` (${tg})` : ""} ${body}`;
  let txt = existsSync(f) ? readFileSync(f, "utf8").replace(/\r\n/g, "\n")
    : `# Logbok ${basename(root)}: ${when.toLocaleDateString("sv-SE", { month: "long", year: "numeric" })}\n`;
  if (!late && !time) {
    if (!new RegExp(`^## ${dayStrOf}\\b`, "m").test(txt)) txt = txt.replace(/\n*$/, "\n") + `\n## ${dayStrOf} ${weekday}\n\n`;
    txt = txt.replace(/\n*$/, "\n") + line + "\n";
  } else {
    // Sorted in: after the day's entries with an earlier or equal time ("--:--" sorts first).
    const L = txt.replace(/\n*$/, "").split("\n");
    const heads = L.map((l, i) => [i, (l.match(/^## (\d{4}-\d{2}-\d{2})/) || [])[1]]).filter(([, d]) => d);
    const own = heads.find(([, d]) => d === dayStrOf);
    if (own) {
      const next = heads.find(([i]) => i > own[0]);
      let at = own[0] + 1;
      for (let i = own[0] + 1; i < (next ? next[0] : L.length); i++) { const m = L[i].match(LOG_ENTRY); if (m && m[1] <= hhmm) at = i + 1; }
      if (at === own[0] + 1 && L[at] === "") at++;
      L.splice(at, 0, line);
    } else {
      const later = heads.find(([, d]) => d > dayStrOf);
      if (later) L.splice(later[0], 0, `## ${dayStrOf} ${weekday}`, "", line, "");
      else L.push("", `## ${dayStrOf} ${weekday}`, "", line);
    }
    txt = L.join("\n").replace(/\n{3,}/g, "\n\n");
  }
  writeFileSync(f, txt.replace(/\n*$/, "\n"));
  return { path: f, line };
}

// Claude Code skills shipped with the tool: the template in skill/ -> ~/.claude/skills/<name>/SKILL.md,
// with the tool and data folders filled in.
const SKILLS_DIR = join(homedir(), ".claude", "skills");
const SKILLS = [["inventory", "SKILL.md"], ["sync-project", "sync-project.md"]];
export const SKILL_PATH = join(SKILLS_DIR, "inventory", "SKILL.md");
export function installSkill() {
  const out = [];
  for (const [name, template] of SKILLS) {
    const path = join(SKILLS_DIR, name, "SKILL.md");
    mkdirSync(dirname(path), { recursive: true });
    const body = readFileSync(join(ROOT, "skill", template), "utf8")
      .replaceAll("{{TOOL_DIR}}", ROOT.replaceAll("\\", "/"))
      .replaceAll("{{DATA_DIR}}", DATA.replaceAll("\\", "/"));
    writeFileSync(path, body);
    out.push(path);
  }
  return out.join(", ");
}
// The sync reminder is a Claude Code Stop hook in ~/.claude/settings.json, next to any hooks the user
// already has. Installing merges it in (after a backup); removing takes out only this one.
export const CLAUDE_SETTINGS = join(homedir(), ".claude", "settings.json");
const HOOK_SCRIPT = join(ROOT, "hooks", "sync-reminder.mjs");
const isOurHook = (h) => String(h?.command ?? "").includes("sync-reminder.mjs");
function readSettings() {
  if (!existsSync(CLAUDE_SETTINGS)) return {};
  try { return JSON.parse(readFileSync(CLAUDE_SETTINGS, "utf8")); }
  catch (e) { throw new InputError(`${CLAUDE_SETTINGS} is not valid JSON (${e.message}); fix it first`); }
}
function writeSettings(s) {
  mkdirSync(dirname(CLAUDE_SETTINGS), { recursive: true });
  if (existsSync(CLAUDE_SETTINGS)) copyFileSync(CLAUDE_SETTINGS, `${CLAUDE_SETTINGS}.bak-maker-inventory`);
  writeFileSync(CLAUDE_SETTINGS, JSON.stringify(s, null, 2) + "\n");
}
function withoutOurHook(s) {
  const stop = (s.hooks?.Stop ?? []).map((g) => ({ ...g, hooks: (g.hooks ?? []).filter((h) => !isOurHook(h)) })).filter((g) => g.hooks.length);
  const hooks = { ...(s.hooks ?? {}), Stop: stop };
  if (!stop.length) delete hooks.Stop;
  return { ...s, hooks };
}
export function hookStatus() {
  try { return (readSettings().hooks?.Stop ?? []).some((g) => (g.hooks ?? []).some(isOurHook)) ? "installed" : "missing"; }
  catch { return "missing"; }
}
export function installHook() {
  const s = withoutOurHook(readSettings());
  const env = process.env.MAKER_INVENTORY_DIR ? `MAKER_INVENTORY_DIR="${process.env.MAKER_INVENTORY_DIR.replaceAll("\\", "/")}" ` : "";
  const command = `${env}node "${HOOK_SCRIPT.replaceAll("\\", "/")}"`;
  s.hooks = { ...(s.hooks ?? {}), Stop: [...(s.hooks?.Stop ?? []), { hooks: [{ type: "command", command, timeout: 15 }] }] };
  writeSettings(s);
  return CLAUDE_SETTINGS;
}
export function uninstallHook() {
  const s = readSettings();
  if (hookStatus() === "installed") writeSettings(withoutOurHook(s));
  return CLAUDE_SETTINGS;
}
export function skillStatus() {
  const paths = SKILLS.map(([name]) => join(SKILLS_DIR, name, "SKILL.md"));
  if (!paths.every((p) => existsSync(p))) return "missing";
  return paths.every((p) => readFileSync(p, "utf8").includes(DATA.replaceAll("\\", "/"))) ? "installed" : "other";
}
