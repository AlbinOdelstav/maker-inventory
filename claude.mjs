// Claude desktop app: which of its Code sessions belong to a project, and links that open one or start a new one.
// The sessions are only read (title, folder, last activity) from the app's own files; nothing there is changed.
// A session belongs to a project when it was started in the project's folder or below it.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { InputError, PROJ_DIR, loadProjects, projectFileName, saveProject } from "./lib.mjs";

const ls = (dir) => { try { return readdirSync(dir, { withFileTypes: true }); } catch { return []; } };

// The folders the app may keep its data in. MAKER_CLAUDE_DIR overrides them.
function sessionRoots() {
  const env = process.env, home = homedir();
  const bases = env.MAKER_CLAUDE_DIR ? [env.MAKER_CLAUDE_DIR]
    : process.platform === "win32" ? [join(env.APPDATA ?? join(home, "AppData", "Roaming"), "Claude"),
      ...[join(env.LOCALAPPDATA ?? join(home, "AppData", "Local"), "Claude-Data")].flatMap((d) => ls(d).filter((e) => e.isDirectory()).map((e) => join(d, e.name)))]
    : process.platform === "darwin" ? [join(home, "Library", "Application Support", "Claude")] : [join(env.XDG_CONFIG_HOME ?? join(home, ".config"), "Claude")];
  return bases.map((b) => join(b, "claude-code-sessions")).filter((d) => existsSync(d));
}

const cache = new Map(); // file -> { mtime, session }; the files are large and most never change
function readSession(path) {
  try {
    const mtime = statSync(path).mtimeMs, hit = cache.get(path);
    if (hit?.mtime === mtime) return hit.session;
    const j = JSON.parse(readFileSync(path, "utf8"));
    const session = { id: j.sessionId, title: j.title || "", at: j.lastActivityAt ?? j.createdAt ?? 0, archived: !!j.isArchived, dirs: [j.cwd, j.originCwd].filter((d) => typeof d === "string" && d) };
    cache.set(path, { mtime, session });
    return session;
  } catch { return null; } // being written right now, or not a session
}

function allSessions(roots) {
  const byId = new Map();
  for (const root of roots) for (const account of ls(root)) for (const org of ls(join(root, account.name))) {
    const dir = join(root, account.name, org.name);
    for (const f of ls(dir)) {
      if (!/^local_[\w-]+\.json$/.test(f.name)) continue;
      const s = readSession(join(dir, f.name));
      if (s && `${s.id}.json` === f.name && !s.archived) byId.set(s.id, s);
    }
  }
  return [...byId.values()].sort((a, b) => b.at - a.at);
}

const normDir = (d) => { const s = resolve(d).replace(/\\/g, "/").replace(/\/+$/, ""); return process.platform === "linux" ? s : s.toLowerCase(); };
const inFolder = (s, folder) => { const root = normDir(folder); return s.dirs.some((d) => { const x = normDir(d); return x === root || x.startsWith(root + "/"); }); };

// Where a project without a folder could get one: next to the other projects' folders.
function suggestFolder(p, projects) {
  const count = new Map();
  for (const x of projects) if (x.folder && !x.example) { const d = dirname(resolve(x.folder)); count.set(d, (count.get(d) ?? 0) + 1); }
  const parent = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? join(homedir(), "Documents");
  return join(parent, projectFileName(p.name).replace(/\.yaml$/, ""));
}

export function claudeSessions() {
  const roots = sessionRoots(), sessions = allSessions(roots), projects = loadProjects([]), out = {};
  for (const p of projects) if (!p.example) {
    out[p.file] = { sessions: p.folder ? sessions.filter((s) => inFolder(s, p.folder)).map(({ id, title, at }) => ({ id, title, at })) : [], ...(p.folder ? {} : { suggest: suggestFolder(p, projects) }) };
  }
  return { available: roots.length > 0, projects: out };
}

export const sessionLink = (id) => `claude://claude.ai/epitaxy/${id}`;

// The first message of a new chat. It is only filled in: the user reads it and presses Enter.
// build = the project has no sessions yet, so Claude is asked to start with the 3D model.
const PROMPTS = {
  en: {
    title: (n) => `Project: ${n}`, about: "What it is:", more: "(cut, the rest is in the project file)", file: (f) => `Project file (needs, to-dos, notes): ${f}`,
    build: "Read the project file and start building this. Check with me only what you must know (size, what it should do), then make a first 3D model as a 3D Builds artifact. Use parts I have at home where they fit (the inventory). When the model exists: add its link under artifacts in the project, and the needs and to-dos you found.",
    next: "Read the project file and the logbook first, so you know where the project is. What I want to do now: ",
  },
  sv: {
    title: (n) => `Projekt: ${n}`, about: "Vad det är:", more: "(avkortat, resten står i projektfilen)", file: (f) => `Projektfil (behov, att göra, anteckningar): ${f}`,
    build: "Läs projektfilen och börja bygga det här. Fråga mig bara om det du måste veta (mått, vad den ska göra) och gör sedan en första 3D-modell som en 3D Builds-artefakt. Använd delar jag har hemma där de passar (inventariet). När modellen finns: lägg in länken under artefakter i projektet, och behoven och att göra-punkterna du kom fram till.",
    next: "Läs projektfilen och loggboken först, så att du vet hur långt projektet har kommit. Det jag vill göra nu: ",
  },
};

// Windows passes on links of at most 2083 characters, so long notes are cut and the file is pointed at instead.
const MAX_LINK = 2000;
export function newSessionLink({ project, build, lang }) {
  const T = PROMPTS[lang] ?? PROMPTS.en;
  const link = (notes) => {
    const q = [T.title(project.name), notes && `${T.about}\n${notes}`, T.file(join(PROJ_DIR, project.file)), build ? T.build : T.next].filter(Boolean).join("\n\n");
    return `claude://code/new?q=${encodeURIComponent(q)}&folder=${encodeURIComponent(resolve(project.folder))}`;
  };
  const chars = [...String(project.notes ?? "").trim()]; // whole characters: half an emoji cannot be encoded
  // A project already under way has notes that grew over time: the start of them says what it is, the file has the rest.
  const max = build ? chars.length : Math.min(chars.length, 300);
  if (max === chars.length && link(chars.join("")).length <= MAX_LINK) return link(chars.join(""));
  let lo = 0, hi = max;
  const cut = (n) => (n ? `${chars.slice(0, n).join("").trimEnd()}… ${T.more}` : "");
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (link(cut(mid)).length <= MAX_LINK) lo = mid; else hi = mid - 1; }
  return link(cut(lo));
}

// The link for a button press: { session } opens that session, otherwise a new chat. A project without a
// folder needs one first (folder): it is created and saved in the project, which is how its sessions are found later.
export function claudeLink({ file, session, folder, lang, expect }) {
  let project = loadProjects([]).find((p) => p.file === file);
  if (!project || project.example) throw new InputError("no such project");
  if (session !== undefined) {
    if (!claudeSessions().projects[file].sessions.some((s) => s.id === session)) throw new InputError("no such session in this project");
    return { link: sessionLink(session) };
  }
  if (!project.folder) {
    const dir = String(folder ?? "").trim();
    if (!isAbsolute(dir) || !basename(dir)) throw new InputError("give the full path of a folder for the project");
    const saved = saveProject({ originalFile: file, project: { name: project.name, notes: project.notes, needs: project.needs, folder: dir.replace(/\\/g, "/") }, expect });
    project = { ...project, file: saved, folder: dir };
  }
  try { mkdirSync(project.folder, { recursive: true }); } catch (e) { throw new InputError(`could not create the folder: ${e.message}`); }
  const build = !claudeSessions().projects[project.file].sessions.length;
  return { link: newSessionLink({ project, build, lang }), file: project.file };
}
