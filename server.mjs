// Local web app server: `node inv.mjs app`. Listens on 127.0.0.1 only.
// The YAML files stay the source of truth; agents can edit them while the app is open
// (the app notices and reloads, and refuses to overwrite a file that changed under it).
import { createServer } from "node:http";
import { readdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { DATA, ROOT, PROJ_DIR, SKILL_PATH, loadInventoryWithVersions, loadProjects, saveItem, deleteItem, saveProject, deleteProject,
  copyExampleProject, adjustStock, validateAll, installSkill, skillStatus, ConflictError, InputError,
  addProjectImage, deleteProjectImage, mediaFile, IMAGE_MAX_BYTES, loadCadLibrary, cadLibraryVersion, cadWarnings,
  hookStatus, installHook, uninstallHook, CLAUDE_SETTINGS, drawingFile, guideFile, importPrints,
  deleteNeed, moveRow, listTrash, trashVersion, restoreTrash, purgeTrash, addLogEntry, logVersion, loadIdeas, saveIdea, deleteIdea, ideaToProject, orderIdeas } from "./lib.mjs";
import YAML from "yaml";

const IMAGE_MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };
import { renderApp } from "./html.mjs";
import { claudeSessions, claudeLink } from "./claude.mjs";
import { desktopStatus, installDesktop, uninstallDesktop } from "./desktop.mjs";

function state() {
  const { items, versions } = loadInventoryWithVersions();
  const cad = loadCadLibrary();
  const { ideas, version: ideasVersion } = loadIdeas();
  return { items, versions, ideas, ideasVersion, projects: loadProjects(items), cad, trash: listTrash(), version: versionOf(versions), dataDir: DATA, generatedAt: new Date().toISOString(),
    admin: { dataDir: DATA, toolDir: ROOT, snapshot: join(DATA, "overview.html"), skill: skillStatus(), skillPath: SKILL_PATH, hook: hookStatus(), hookPath: CLAUDE_SETTINGS, desktop: desktopStatus(), node: process.version,
      cadWarnings: cadWarnings(items, cad) } };
}

// Changes to inventory, projects, ideas or the CAD library all make the open page reload.
function versionOf(versions) {
  const h = createHash("sha1").update(JSON.stringify(versions)).update(cadLibraryVersion()).update(trashVersion()).update(loadIdeas().version);
  if (existsSync(PROJ_DIR)) for (const f of readdirSync(PROJ_DIR).filter((f) => /\.ya?ml$/.test(f)).sort()) {
    const text = readFileSync(join(PROJ_DIR, f), "utf8");
    h.update(f).update(text);
    // The project's logbook lives in its own folder; an entry written there (by /log) reloads the page too.
    try { h.update(logVersion(YAML.parse(text)?.folder)); } catch { /* unreadable file: validate reports it */ }
  }
  return h.digest("hex").slice(0, 12);
}

function refreshSnapshot() {
  try {
    const s = state();
    writeFileSync(join(DATA, "overview.html"), renderApp({ snapshot: { items: s.items, projects: s.projects, ideas: s.ideas, cad: s.cad, generatedAt: s.generatedAt } }));
  } catch { /* the snapshot is a convenience; never fail a save over it */ }
}

const send = (res, code, body, type = "application/json; charset=utf-8") => {
  res.writeHead(code, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
};

async function readJson(req, limit = 1e6) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw new InputError("body too large"); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch { throw new InputError("invalid JSON"); }
}

export function startServer({ port = 4310, open = true, host = "127.0.0.1", quiet = false, opener = openExternal } = {}) {
  const server = createServer(async (req, res) => {
    try {
      // Only answer requests addressed to this machine (blocks DNS-rebinding).
      const hostHeader = (req.headers.host ?? "").replace(/:\d+$/, "");
      if (!["localhost", "127.0.0.1", "[::1]"].includes(hostHeader)) return send(res, 403, { error: "forbidden host" });

      const url = new URL(req.url, "http://localhost");
      const write = !["GET", "HEAD"].includes(req.method);
      if (write) {
        // Writes must be JSON from this origin (a cross-site form or fetch can't do both).
        if (!String(req.headers["content-type"] ?? "").startsWith("application/json")) return send(res, 415, { error: "JSON only" });
        const origin = req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host) return send(res, 403, { error: "cross-origin write refused" });
      }

      if (req.method === "GET" && url.pathname === "/") return send(res, 200, renderApp({ live: true }), "text/html; charset=utf-8");
      if (req.method === "GET" && url.pathname === "/api/state") return send(res, 200, state());
      if (req.method === "GET" && url.pathname === "/api/version") {
        const { versions } = loadInventoryWithVersions();
        return send(res, 200, { version: versionOf(versions) });
      }

      const m = url.pathname.match(/^\/api\/items(?:\/([^/]+))?$/);
      if (m) {
        const id = m[1] ? decodeURIComponent(m[1]) : null;
        const body = await readJson(req);
        if (req.method === "POST" && !id) {
          const item = saveItem({ file: body.file, item: body.item, expect: body.expect });
          refreshSnapshot();
          return send(res, 201, { item, state: state() });
        }
        if (req.method === "PUT" && id) {
          const item = saveItem({ originalId: id, file: body.file, item: body.item, expect: body.expect });
          refreshSnapshot();
          return send(res, 200, { item, state: state() });
        }
        if (req.method === "DELETE" && id) {
          const undo = deleteItem({ id, expect: body.expect });
          refreshSnapshot();
          return send(res, 200, { undo, state: state() });
        }
      }

      // Project pictures: served from projects/media (the same relative path overview.html uses).
      if (req.method === "GET" && url.pathname.startsWith("/projects/media/")) {
        const rel = decodeURIComponent(url.pathname.slice("/projects/".length));
        const p = mediaFile(rel);
        if (!existsSync(p)) return send(res, 404, { error: "not found" });
        res.writeHead(200, { "content-type": IMAGE_MIME[rel.split(".").pop()], "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" });
        return res.end(readFileSync(p));
      }
      // A project's drawing, as text: only SVG files the project lists. The page sanitizes it before
      // showing it inline (no scripts, no event handlers, no outside links).
      const dm = url.pathname.match(/^\/api\/projects\/([^/]+)\/drawings\/(\d+)$/);
      if (dm && req.method === "GET") {
        const path = drawingFile(decodeURIComponent(dm[1]), Number(dm[2]));
        const text = readFileSync(path, "utf8");
        if (text.length > 5e6) return send(res, 413, { error: "drawing is larger than 5 MB" });
        return send(res, 200, text, "text/plain; charset=utf-8");
      }
      // A project's guide page. It runs in a sandbox with its own opaque origin: its scripts work, but it
      // cannot read the app, call the API or load anything from the network.
      const gm = url.pathname.match(/^\/guides\/([^/]+)\/(\d+)$/);
      if (gm && req.method === "GET") {
        const path = guideFile(decodeURIComponent(gm[1]), Number(gm[2]));
        const buf = readFileSync(path);
        if (buf.length > 5e6) return send(res, 413, { error: "guide is larger than 5 MB" });
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff",
          "content-security-policy": "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:" });
        return res.end(buf);
      }
      // Add a logbook entry by hand (the same line cadkit's /log writes, in <folder>/logbok/YYYY-MM.md).
      const lg = url.pathname.match(/^\/api\/projects\/([^/]+)\/log$/);
      if (lg && req.method === "POST") {
        const body = await readJson(req);
        const r = addLogEntry({ file: decodeURIComponent(lg[1]), kind: body.kind, text: body.text, why: body.why, instead: body.instead, tag: body.tag, day: body.day, time: body.time });
        return send(res, 201, { ...r, state: state() });
      }
      // Claude sessions that belong to each project. Kept out of /api/state: the files change all the time while Claude works.
      if (req.method === "GET" && url.pathname === "/api/claude") return send(res, 200, claudeSessions());
      // Open a session of the project ({ session }) or a new chat about it. The link is made here, never taken from the page.
      const cl = url.pathname.match(/^\/api\/projects\/([^/]+)\/claude$/);
      if (cl && req.method === "POST") {
        const body = await readJson(req);
        const r = claudeLink({ file: decodeURIComponent(cl[1]), session: body.session, folder: body.folder, lang: body.lang, expect: body.expect });
        if (body.session === undefined) refreshSnapshot();
        opener(r.link);
        return send(res, 200, { ...r, state: state() });
      }
      const pi = url.pathname.match(/^\/api\/projects\/([^/]+)\/prints\/import$/);
      if (pi && req.method === "POST") {
        const body = await readJson(req);
        const result = importPrints({ file: decodeURIComponent(pi[1]), report: body.report, expect: body.expect });
        refreshSnapshot();
        return send(res, 200, { ...result, state: state() });
      }
      // Reorder a project list (needs, prints, todos, links, images): { list, from, to } or { list, order }, + expect.
      const mv = url.pathname.match(/^\/api\/projects\/([^/]+)\/move$/);
      if (mv && req.method === "POST") {
        const body = await readJson(req);
        moveRow({ file: decodeURIComponent(mv[1]), list: body.list, from: body.from, to: body.to, order: body.order, group: body.group, expect: body.expect });
        refreshSnapshot();
        return send(res, 200, { state: state() });
      }
      const nm = url.pathname.match(/^\/api\/projects\/([^/]+)\/needs\/(\d+)$/);
      if (nm && req.method === "DELETE") {
        const body = await readJson(req);
        const undo = deleteNeed({ file: decodeURIComponent(nm[1]), index: Number(nm[2]), expect: body.expect });
        refreshSnapshot();
        return send(res, 200, { undo, state: state() });
      }
      // Ideas: { title, description, tags, hours, print_hours, favorite }, + expect when changing or deleting one.
      const idm = url.pathname.match(/^\/api\/ideas(?:\/([^/]+))?$/);
      if (idm && write && !(req.method === "POST" && idm[1])) {
        const id = idm[1] ? decodeURIComponent(idm[1]) : null;
        const body = await readJson(req);
        if ((req.method === "POST" && !id) || (req.method === "PUT" && id)) {
          const idea = saveIdea({ id, title: body.title, description: body.description, tags: body.tags, hours: body.hours, print_hours: body.print_hours, favorite: body.favorite, expect: body.expect });
          refreshSnapshot();
          return send(res, id ? 200 : 201, { idea, state: state() });
        }
        if (req.method === "DELETE" && id) {
          const undo = deleteIdea({ id, expect: body.expect });
          refreshSnapshot();
          return send(res, 200, { undo, state: state() });
        }
      }
      if (req.method === "POST" && url.pathname === "/api/ideas/order") {
        const body = await readJson(req);
        orderIdeas({ order: body.order, expect: body.expect });
        refreshSnapshot();
        return send(res, 200, { state: state() });
      }
      const ipm = url.pathname.match(/^\/api\/ideas\/([^/]+)\/project$/);
      if (ipm && req.method === "POST") {
        const body = await readJson(req);
        const file = ideaToProject({ id: decodeURIComponent(ipm[1]), note: body.note, expect: body.expect });
        refreshSnapshot();
        return send(res, 201, { file, state: state() });
      }
      // Trash: restore one entry, or delete one (or all, without an id) for good.
      const tm = url.pathname.match(/^\/api\/trash(?:\/([^/]+))?(\/restore)?$/);
      if (tm && write) {
        await readJson(req);
        const id = tm[1] ? decodeURIComponent(tm[1]) : null;
        if (req.method === "POST" && id && tm[2]) {
          const restored = restoreTrash(id);
          refreshSnapshot();
          return send(res, 200, { restored, state: state() });
        }
        if (req.method === "DELETE" && !tm[2]) {
          const n = purgeTrash(id);
          return send(res, 200, { purged: n, state: state() });
        }
      }
      const im = url.pathname.match(/^\/api\/projects\/([^/]+)\/images$/);
      if (im) {
        const file = decodeURIComponent(im[1]);
        // base64 grows the file by a third; leave room for the JSON around it.
        const body = await readJson(req, Math.ceil(IMAGE_MAX_BYTES * 1.4) + 4096);
        if (req.method === "POST") {
          const image = addProjectImage({ file, data: body.data, caption: body.caption, expect: body.expect });
          refreshSnapshot();
          return send(res, 201, { image, state: state() });
        }
        if (req.method === "DELETE") {
          const undo = deleteProjectImage({ file, image: body.image, expect: body.expect });
          refreshSnapshot();
          return send(res, 200, { undo, state: state() });
        }
      }

      const pm = url.pathname.match(/^\/api\/projects(?:\/([^/]+))?$/);
      if (pm) {
        const file = pm[1] ? decodeURIComponent(pm[1]) : null;
        const body = await readJson(req);
        if (req.method === "POST" && !file) {
          const saved = body.example ? copyExampleProject() : saveProject({ project: body.project });
          refreshSnapshot();
          return send(res, 201, { file: saved, state: state() });
        }
        if (req.method === "PUT" && file) {
          const saved = saveProject({ originalFile: file, project: body.project, expect: body.expect });
          refreshSnapshot();
          return send(res, 200, { file: saved, state: state() });
        }
        if (req.method === "DELETE" && file) {
          const undo = deleteProject({ file, expect: body.expect });
          refreshSnapshot();
          return send(res, 200, { undo, state: state() });
        }
      }

      if (req.method === "POST" && url.pathname === "/api/stock/adjust") {
        const body = await readJson(req);
        adjustStock(body.changes);
        refreshSnapshot();
        return send(res, 200, { state: state() });
      }
      if (req.method === "POST" && url.pathname === "/api/admin/validate") {
        await readJson(req);
        const { items } = loadInventoryWithVersions();
        return send(res, 200, { errors: validateAll(items), count: items.length });
      }
      if (req.method === "POST" && url.pathname === "/api/admin/snapshot") {
        await readJson(req);
        refreshSnapshot();
        return send(res, 200, { path: join(DATA, "overview.html") });
      }
      if (req.method === "POST" && url.pathname === "/api/admin/install-skill") {
        await readJson(req);
        return send(res, 200, { path: installSkill(), state: state() });
      }
      if (req.method === "POST" && url.pathname === "/api/admin/hook") {
        const body = await readJson(req);
        const path = body.remove ? uninstallHook() : installHook();
        return send(res, 200, { path, state: state() });
      }
      // The desktop window is Edge/Chrome in app mode, where a new tab opens in that browser. Links go
      // here instead and open in the user's default browser. Only http(s), and no shell in between.
      if (req.method === "POST" && url.pathname === "/api/open-url") {
        const body = await readJson(req);
        let link;
        try { link = new URL(String(body.url ?? "")); } catch { throw new InputError("not a link"); }
        if (!["http:", "https:"].includes(link.protocol)) throw new InputError("links must start with http:// or https://");
        openExternal(link.href);
        return send(res, 200, { ok: true });
      }
      if (req.method === "POST" && url.pathname === "/api/admin/desktop") {
        const body = await readJson(req);
        const path = body.remove ? uninstallDesktop() : installDesktop();
        return send(res, 200, { path, state: state() });
      }
      send(res, 404, { error: "not found" });
    } catch (e) {
      if (e instanceof ConflictError) return send(res, 409, { error: e.message });
      if (e instanceof InputError) return send(res, 400, { error: e.message });
      console.error(e);
      send(res, 500, { error: String(e.message ?? e) });
    }
  });

  server.listen(port, host, () => {
    const url = `http://localhost:${server.address().port}`;
    if (!quiet) console.log(`maker-inventory running at ${url}  (data: ${DATA})\nCtrl+C to stop.`);
    if (open) openExternal(url);
  });
  return server;
}

// Open a link in the user's default browser. On Windows url.dll takes the link as one argument, so
// characters like & in a query string are not read by a shell.
function openExternal(link) {
  const [cmd, args] = process.platform === "win32" ? ["rundll32.exe", ["url.dll,FileProtocolHandler", link]]
    : process.platform === "darwin" ? ["open", [link]] : ["xdg-open", [link]];
  spawn(cmd, args, { stdio: "ignore", detached: true, windowsHide: true }).on("error", () => {}).unref();
}
