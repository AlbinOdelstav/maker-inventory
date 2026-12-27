// Smoke test: runs the CLI against a throwaway data dir. Run with `npm test`.
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "inv.mjs");
const dir = mkdtempSync(join(tmpdir(), "maker-inv-"));
const cadDir = join(dir, "cadlib");
const ENV = { ...process.env, MAKER_INVENTORY_DIR: dir, MAKER_CAD_LIBRARY: cadDir };
const run = (...a) => execFileSync(process.execPath, [CLI, ...a], { env: ENV, encoding: "utf8" });

try {
  // Alternatives: same thread and closest length first, other threads dropped.
  {
    const { computeCheck } = await import("../lib.mjs");
    const scr = (t, l) => ({ id: `${t}x${l}`, name: `${t}x${l}`, category: "screw", qty: 5, specs: { thread: t, length: l } });
    const inv = [scr("M3", 30), scr("M3", 15), scr("M4", 16), scr("M3", 20), scr("M3", 6), scr("M5", 16)];
    const [row] = computeCheck(inv, { needs: [{ name: "M3x16", match: { category: "screw", specs: { thread: "M3", length: 16 } }, qty: 4 }] });
    assert.deepEqual(row.alternatives.map((a) => a.id), ["M3x15", "M3x20", "M3x6", "M3x30"]);
    assert.deepEqual(row.alternatives[0].diff, [{ key: "length", want: "16", have: "15" }]);
  }

  run("init");
  assert.ok(existsSync(join(dir, "inventory", "filament.yaml")));

  writeFileSync(join(dir, "inventory", "electronics.yaml"), `
- { id: uno, name: Arduino Uno, category: mcu, qty: 1, tags: [5v] }
- { id: l298n, name: L298N, category: driver, qty: 1, tags: [dc-motor], verified: false }
- { id: sg90, name: SG90, category: servo, qty: 1, tags: [micro-servo], in_use: other-build }
`);
  writeFileSync(join(dir, "inventory", "filament.yaml"), `
- { id: petg-black, name: PETG black, material: PETG, color: black, qty: 500 }
`);
  assert.match(run("validate"), /OK: 4 items/);
  assert.ok(existsSync(join(dir, "overview.html")));

  const res = JSON.parse(run("check", "plant-watering", "--json"));
  const by = Object.fromEntries(res.rows.map((r) => [r.need, r]));
  assert.equal(by["Microcontroller"].status, "OK");
  assert.equal(by["Motor driver for the pump"].unverified, true);
  assert.equal(by["Small 5V water pump"].status, "MISSING");
  assert.equal(by["Enclosure in green PETG"].status, "MISSING");
  assert.equal(by["Enclosure in green PETG"].alternatives[0].id, "petg-black");
  assert.equal(by["Servo to turn the nozzle"].from[0].in_use, "other-build");

  // the same item is never allocated to two needs
  writeFileSync(join(dir, "projects", "twice.yaml"), `name: twice\nneeds:\n  - { id: uno, qty: 1 }\n  - { id: uno, qty: 1 }\n`);
  const twice = JSON.parse(run("check", "twice", "--json")).rows.map((r) => r.status);
  assert.deepEqual(twice, ["OK", "MISSING"]);

  // a bad file fails validation
  writeFileSync(join(dir, "inventory", "tools.yaml"), `- { id: Bad Id, qty: -1 }\n`);
  assert.throws(() => run("validate"));

  assert.ok(!readFileSync(join(dir, "overview.html"), "utf8").includes("</script><script>"));
  writeFileSync(join(dir, "inventory", "tools.yaml"), "# header kept\n\n[]\n");

  // web app API (server runs in a child process with the same throwaway data dir)
  const { spawn } = await import("node:child_process");
  const srv = spawn(process.execPath, [CLI, "app", "--no-open", "--port", "0"], { env: ENV });
  const base = await new Promise((ok, fail) => {
    srv.stdout.on("data", (d) => { const m = String(d).match(/http:\/\/localhost:\d+/); if (m) ok(m[0]); });
    srv.on("exit", () => fail(new Error("server exited"))); setTimeout(() => fail(new Error("server timeout")), 5000);
  });
  try {
    const call = (method, path, body, headers = { "content-type": "application/json" }) =>
      fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const st = await (await call("GET", "/api/state")).json();
    assert.equal(st.items.length, 4);
    assert.ok((await (await call("GET", "/")).text()).includes('"mode":"live"'));

    let r = await call("POST", "/api/items", { file: "tools", item: { id: "multimeter", name: "Multimeter", qty: 1, tags: ["measuring"] }, expect: { tools: st.versions.tools } });
    assert.equal(r.status, 201);
    const tools = readFileSync(join(dir, "inventory", "tools.yaml"), "utf8");
    assert.match(tools, /^# header kept/);
    assert.match(tools, /tags: \[ measuring \]/);

    // Swedish input is stored in canonical (English) form, and matching understands both languages
    r = await call("POST", "/api/items", { file: "filament", item: { id: "petg-green", name: "PETG grön", material: "PETG", color: "Grön", finish: "matt", qty: 300 } });
    assert.equal(r.status, 201);
    const fil = readFileSync(join(dir, "inventory", "filament.yaml"), "utf8");
    assert.match(fil, /color: green/); assert.match(fil, /finish: matte/); assert.doesNotMatch(fil, /unit: g/);
    r = await call("POST", "/api/items", { file: "hardware", item: { id: "m3", name: "M3", category: "skruv", qty: 5, unit: "st", specs: { "gänga": "M3" } } });
    assert.match(readFileSync(join(dir, "inventory", "hardware.yaml"), "utf8"), /category: screw\n  qty: 5\n  specs: \{ thread: M3 \}/);
    const green = JSON.parse(run("check", "plant-watering", "--json")).rows.find((x) => x.need === "Enclosure in green PETG");
    assert.equal(green.status, "OK", "green PETG found via canonical color");
    for (const id of ["petg-green", "m3"]) assert.equal((await call("DELETE", "/api/items/" + id, {})).status, 200);

    // projects: create (Swedish input), check, rename, build, delete
    r = await call("POST", "/api/projects", { project: { name: "Lampa v1", notes: "test", needs: [
      { name: "Kort", purpose: "  Styr lampan  ", id: "uno", qty: 1 },
      { name: "Hölje", match: { file: "filament", material: "PETG", color: "svart", tags: [], specs: {} }, qty: 100, unit: "g" },
      { name: "Skruv", match: { category: "skruv", specs: { "gänga": "M3" } }, qty: 4, unit: "st", buy: { where: "", est_price: "" } },
    ] } });
    assert.equal(r.status, 201);
    let pj = await r.json();
    assert.equal(pj.file, "lampa-v1.yaml");
    const ptxt = readFileSync(join(dir, "projects", "lampa-v1.yaml"), "utf8");
    assert.match(ptxt, /color: black/); assert.match(ptxt, /category: screw/); assert.match(ptxt, /thread: M3/); assert.doesNotMatch(ptxt, /buy:/);
    let proj = pj.state.projects.find((p) => p.file === "lampa-v1.yaml");
    assert.deepEqual(proj.rows.map((x) => x.status), ["OK", "OK", "MISSING"]);
    assert.equal(JSON.parse(run("check", "lampa-v1", "--json")).rows[1].status, "OK", "CLI reads app-made projects");
    r = await call("PUT", "/api/projects/lampa-v1.yaml", { project: { name: "Lampa v2", needs: proj.needs }, expect: "stale" });
    assert.equal(r.status, 409);
    r = await call("PUT", "/api/projects/lampa-v1.yaml", { project: { name: "Lampa v2", needs: proj.needs }, expect: proj.version });
    pj = await r.json(); assert.equal(pj.file, "lampa-v2.yaml");
    assert.ok(!existsSync(join(dir, "projects", "lampa-v1.yaml")), "renamed file");
    // Shopping note per row: kept in buy.note, survives a round trip, shown by the CLI.
    const noted = pj.state.projects.find((p) => p.file === "lampa-v2.yaml");
    const withNote = noted.needs.map((n, i) => (i === 2 ? { ...n, buy: { ...(n.buy || {}), note: "https://shop.example/m3 – 49 kr\n10-pack" } } : n));
    r = await call("PUT", "/api/projects/lampa-v2.yaml", { project: { name: noted.name, needs: withNote }, expect: noted.version });
    assert.equal(r.status, 200);
    pj = await r.json();
    assert.equal(pj.state.projects.find((p) => p.file === "lampa-v2.yaml").rows[2].buy.note, "https://shop.example/m3 – 49 kr\n10-pack");
    assert.match(run("check", "lampa-v2"), /- \[ \] Skruv: 4 pcs\n  https:\/\/shop\.example\/m3 – 49 kr\n  10-pack/);
    // A price from the app is saved as a number next to the note; one that is not a number is refused.
    const cur2 = pj.state.projects.find((p) => p.file === "lampa-v2.yaml");
    const priced = cur2.needs.map((n, i) => (i === 2 ? { ...n, buy: { ...n.buy, price: 129.5 } } : n));
    r = await call("PUT", "/api/projects/lampa-v2.yaml", { project: { name: cur2.name, needs: priced }, expect: cur2.version });
    assert.equal(r.status, 200); pj = await r.json();
    assert.deepEqual(pj.state.projects.find((p) => p.file === "lampa-v2.yaml").rows[2].buy, { note: "https://shop.example/m3 – 49 kr\n10-pack", price: 129.5 });
    assert.match(readFileSync(join(dir, "projects", "lampa-v2.yaml"), "utf8"), /price: 129\.5/);
    const cur3 = pj.state.projects.find((p) => p.file === "lampa-v2.yaml");
    r = await call("PUT", "/api/projects/lampa-v2.yaml", { project: { name: cur3.name, needs: cur3.needs.map((n, i) => (i === 2 ? { ...n, buy: { ...n.buy, price: "x" } } : n)) }, expect: cur3.version });
    assert.equal(r.status, 400, "bad price refused");
    // Clear it again so later tests see the need as before.
    r = await call("PUT", "/api/projects/lampa-v2.yaml", { project: { name: noted.name, needs: noted.needs }, expect: pj.state.projects.find((p) => p.file === "lampa-v2.yaml").version });
    pj = await r.json();
    assert.equal(pj.state.projects.find((p) => p.file === "lampa-v2.yaml").rows[2].buy?.note, undefined, "note cleared");
    r = await call("POST", "/api/projects", { project: { name: "", needs: [{ name: "x" }] } });
    assert.equal(r.status, 400, "name + need description required");
    r = await call("POST", "/api/stock/adjust", { changes: [{ id: "petg-black", delta: -100 }, { id: "uno", set: { in_use: "Lampa v2" } }] });
    assert.equal(r.status, 200);
    const after = (await r.json()).state.items;
    assert.equal(after.find((i) => i.id === "petg-black").qty, 400);
    assert.equal(after.find((i) => i.id === "uno").in_use, "Lampa v2");
    r = await call("POST", "/api/stock/adjust", { changes: [{ id: "uno", set: { qty: 99 } }] });
    assert.equal(r.status, 400, "adjust can't set arbitrary fields");
    // Planning: status, to-dos, links, pictures.
    let p2 = pj.state.projects.find((p) => p.file === "lampa-v2.yaml");
    r = await call("PUT", "/api/projects/lampa-v2.yaml", { project: { name: p2.name, needs: p2.needs, status: "building",
      todos: [{ text: "Print the base" }, { text: "Solder", done: true }, { text: " " }], links: [{ title: "CAD", url: "https://example.com/cad" }] }, expect: p2.version });
    assert.equal(r.status, 200);
    p2 = (await r.json()).state.projects.find((p) => p.file === "lampa-v2.yaml");
    assert.equal(p2.status, "building");
    assert.deepEqual(p2.todos, [{ text: "Print the base" }, { text: "Solder", done: true }], "empty to-dos dropped");
    r = await call("PUT", "/api/projects/lampa-v2.yaml", { project: { name: p2.name, needs: p2.needs }, expect: p2.version });
    p2 = (await r.json()).state.projects.find((p) => p.file === "lampa-v2.yaml");
    assert.equal(p2.todos.length, 2, "saving needs alone keeps the to-dos");
    assert.equal(p2.links[0].url, "https://example.com/cad");
    // To-do headings: kept when saving, and a task dropped under another heading gets it.
    r = await call("PUT", "/api/projects/lampa-v2.yaml", { project: { name: p2.name, needs: p2.needs, todos: [{ text: "a", group: "G1" }, { text: "b", group: "G2", done: true }] }, expect: p2.version });
    p2 = (await r.json()).state.projects.find((p) => p.file === "lampa-v2.yaml");
    assert.deepEqual(p2.todos, [{ text: "a", group: "G1" }, { text: "b", group: "G2", done: true }]);
    r = await call("POST", "/api/projects/lampa-v2.yaml/move", { list: "todos", from: 0, to: 0, group: "G2", expect: p2.version });
    p2 = (await r.json()).state.projects.find((p) => p.file === "lampa-v2.yaml");
    assert.equal(p2.todos[0].group, "G2");
    r = await call("PUT", "/api/projects/lampa-v2.yaml", { project: { name: p2.name, needs: p2.needs, todos: [{ text: "Print the base" }, { text: "Solder", done: true }] }, expect: p2.version });
    p2 = (await r.json()).state.projects.find((p) => p.file === "lampa-v2.yaml");
    r = await call("PUT", "/api/projects/lampa-v2.yaml", { project: { name: p2.name, needs: p2.needs, links: [{ url: "javascript:alert(1)" }] }, expect: p2.version });
    assert.equal(r.status, 400, "only http(s) links");
    r = await call("PUT", "/api/projects/lampa-v2.yaml", { project: { name: p2.name, needs: p2.needs, status: "someday" }, expect: p2.version });
    assert.equal(r.status, 400, "known statuses only");
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    r = await call("POST", "/api/projects/lampa-v2.yaml/images", { data: png, caption: "first", expect: p2.version });
    assert.equal(r.status, 201);
    const up = await r.json();
    assert.match(up.image, /^media\/lampa-v2\/\d{14}\.png$/);
    p2 = up.state.projects.find((p) => p.file === "lampa-v2.yaml");
    assert.deepEqual(p2.images, [{ file: up.image, caption: "first" }]);
    r = await fetch(base + "/projects/" + up.image);
    assert.equal(r.status, 200); assert.equal(r.headers.get("content-type"), "image/png");
    assert.equal((await fetch(base + "/projects/media/..%2F..%2Finventory%2Ftools.yaml")).status, 400, "no traversal via media");
    r = await call("POST", "/api/projects/lampa-v2.yaml/images", { data: "data:text/html;base64,PGgxPg==", expect: p2.version });
    assert.equal(r.status, 400, "pictures only");
    r = await call("DELETE", "/api/projects/lampa-v2.yaml/images", { image: up.image, expect: p2.version });
    assert.equal(r.status, 200);
    assert.ok(!existsSync(join(dir, "projects", up.image)), "picture file moved to the trash");
    assert.equal((await r.json()).state.projects.find((p) => p.file === "lampa-v2.yaml").images.length, 0);

    // CLI for agents: project overview and project-update (what /sync-project uses).
    assert.match(run("project"), /lampa-v2\.yaml\s+Lampa v2\s+\[building\]/);
    const pj1 = JSON.parse(run("project", "lampa", "--json"));
    assert.deepEqual(pj1.todos.map((x) => [x.n, x.done]), [[1, false], [2, true]]);
    const upd = (json, ...extra) => run("project-update", "lampa", json, ...extra);
    assert.match(upd(JSON.stringify({ todos: { done: [1], add: ["Paint it"] } }), "--dry-run"), /would done: Print the base\nwould add: Paint it/);
    assert.equal(JSON.parse(run("project", "lampa", "--json")).todos.length, 2, "dry run writes nothing");
    const out1 = upd(JSON.stringify({ todos: { done: ["print"], undo: [2], add: ["Paint it", "paint it"], edit: [{ ref: 2, text: "Solder the LEDs" }] },
      status: "done", notes_append: "2026-11-27: white LEDs" }));
    assert.match(out1, /done: Print the base/); assert.match(out1, /add: Paint it/); assert.match(out1, /already listed: paint it/);
    assert.match(out1, /status: building -> done/);
    const pj2 = JSON.parse(run("project", "lampa", "--json"));
    assert.deepEqual(pj2.todos.map((x) => [x.text, x.done]), [["Print the base", true], ["Solder the LEDs", false], ["Paint it", false]]);
    assert.equal(pj2.links.length, 1, "an old project link is kept"); assert.equal(pj2.status, "done"); assert.equal(pj2.notes, "2026-11-27: white LEDs");
    assert.equal(pj2.needs.ok + pj2.needs.short + pj2.needs.missing, proj.needs.length, "needs are kept");
    upd(JSON.stringify({ todos: { remove: ["paint"] }, links: { remove: ["cad"] }, status: "" }));
    const pj3 = JSON.parse(run("project", "lampa", "--json"));
    assert.equal(pj3.todos.length, 2); assert.equal(pj3.links.length, 0, "old links can be removed"); assert.equal(pj3.status, null);
    const fails = (json) => { try { upd(json); return false; } catch { return true; } };
    assert.ok(fails(JSON.stringify({ todos: { done: [9] } })), "unknown to-do number");
    assert.ok(fails(JSON.stringify({ links: { add: ["https://example.com/guide"] } })), "projects take no new links: they go in a shopping note or an item's source");
    assert.ok(fails(JSON.stringify({ status: "someday" })), "known statuses only");
    // What each part is for: kept through saves, shown by project/check, set by project-update.
    const pjN = JSON.parse(run("project", "lampa", "--json"));
    assert.equal(pjN.needs.list[0].purpose, "Styr lampan", "purpose trimmed and kept");
    assert.equal(pjN.needs.list[1].purpose, null);
    assert.match(upd(JSON.stringify({ needs: { purpose: [{ ref: "skruv", text: "Fäster foten" }, { ref: 1, text: "" }] } })), /purpose: Skruv -> Fäster foten\npurpose: Kort -> \(none\)/);
    const pjN2 = JSON.parse(run("project", "lampa", "--json"));
    assert.deepEqual(pjN2.needs.list.map((x) => x.purpose), [null, null, "Fäster foten"]);
    assert.equal(JSON.parse(run("check", "lampa-v2", "--json")).rows[2].purpose, "Fäster foten");
    assert.match(run("check", "lampa-v2"), /for: Fäster foten/);
    assert.ok(fails(JSON.stringify({ needs: { purpose: [{ ref: 9, text: "x" }] } })), "unknown need number");
    // Where the facts come from: added, replaced, removed; shown by project; bad links and kinds refused; kept through saves.
    assert.match(upd(JSON.stringify({ needs: { sources: [{ ref: "skruv", add: [{ kind: "datasheet", title: "DIN 84", url: "https://example.com/din84", read: "2026-12-23" }, { kind: "cad", title: "Skruvmodell", file: "cad/m3.step" }] }] } })), /sources: Skruv -> datasheet: DIN 84, cad: Skruvmodell/);
    upd(JSON.stringify({ needs: { sources: [{ ref: "skruv", add: [{ kind: "datasheet", title: "DIN 84 (ny)", url: "https://example.com/din84" }] }] } }));
    const needSrcs = () => JSON.parse(run("project", "lampa", "--json")).needs.list[2].sources;
    assert.deepEqual(needSrcs(), [{ kind: "datasheet", title: "DIN 84 (ny)", url: "https://example.com/din84" }, { kind: "cad", title: "Skruvmodell", file: "cad/m3.step" }]);
    assert.match(run("project", "lampa"), /source \(cad\): Skruvmodell · cad\/m3\.step/);
    assert.ok(fails(JSON.stringify({ needs: { sources: [{ ref: "skruv", add: [{ kind: "cad", url: "javascript:alert(1)" }] }] } })), "only http(s) links");
    assert.ok(fails(JSON.stringify({ needs: { sources: [{ ref: "skruv", add: [{ kind: "blog", title: "x" }] }] } })), "known kinds only");
    assert.ok(fails(JSON.stringify({ needs: { sources: [{ ref: "skruv", add: [{ kind: "cad", title: "x", read: "igår" }] }] } })), "read is a date");
    upd(JSON.stringify({ needs: { sources: [{ ref: "skruv", remove: ["din84"] }] } }));
    assert.equal(needSrcs().length, 1);
    // Is it needed: yes / unsure / optional, never both flags.
    assert.match(upd(JSON.stringify({ needs: { needed: [{ ref: "skruv", value: "unsure" }] } })), /needed: Skruv -> unsure/);
    let lv = JSON.parse(run("check", "lampa-v2", "--json")).rows[2];
    assert.equal(lv.unsure, true); assert.equal(lv.optional, false);
    assert.match(run("check", "lampa-v2"), /unsure if needed/);
    upd(JSON.stringify({ needs: { needed: [{ ref: "skruv", value: "optional" }] } }));
    lv = JSON.parse(run("check", "lampa-v2", "--json")).rows[2];
    assert.equal(lv.unsure, false); assert.equal(lv.optional, true);
    upd(JSON.stringify({ needs: { needed: [{ ref: "skruv", value: "yes" }] } }));
    lv = JSON.parse(run("check", "lampa-v2", "--json")).rows[2];
    assert.equal(lv.unsure || lv.optional, false);
    assert.ok(fails(JSON.stringify({ needs: { needed: [{ ref: 1, value: "maybe" }] } })), "known needed values only");
    // Shopping note and own note, per need. The shopping note is one text; it replaces the old one.
    assert.match(upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", note: "Kjell har 10-pack\nbilligare" }], note: [{ ref: 1, text: "Lånas från lampa v1" }] } })),
      /buy: Skruv -> note: Kjell har 10-pack …\nnote: Kort -> Lånas från lampa v1/);
    let chk = JSON.parse(run("check", "lampa-v2", "--json")).rows;
    assert.deepEqual(chk[2].buy, { note: "Kjell har 10-pack\nbilligare" }); assert.equal(chk[0].note, "Lånas från lampa v1");
    assert.match(run("project", "lampa-v2"), /buy: Kjell har 10-pack\n\s+billigare/, "project shows the shopping note to agents");
    // The old keys (where, est_price, link) still work: they go to the top of the note, once.
    upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", where: "Clas Ohlson", est_price: "20 kr", link: "https://example.com/m3" }] } }));
    assert.deepEqual(JSON.parse(run("check", "lampa-v2", "--json")).rows[2].buy, { note: "Clas Ohlson · 20 kr\nhttps://example.com/m3\nKjell har 10-pack\nbilligare" });
    assert.doesNotMatch(upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", link: "https://example.com/m3" }] } })), /buy:/, "a link already in the note is not added again");
    assert.ok(fails(JSON.stringify({ needs: { buy: [{ ref: "skruv", link: "javascript:x" }] } })), "http(s) buy links only");
    assert.match(upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", note: "" }] } })), /note removed/);
    assert.equal(JSON.parse(run("check", "lampa-v2", "--json")).rows[2].buy, undefined);
    // Price per need: a number, kept apart from the note, added up on the shopping list.
    assert.match(upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", price: "49,90 kr" }] } })), /price: Skruv -> 49\.9/);
    assert.deepEqual(JSON.parse(run("check", "lampa-v2", "--json")).rows[2].buy, { price: 49.9 });
    assert.doesNotMatch(upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", note: "Kjell" }] } })), /price:/, "a note alone keeps the price");
    assert.deepEqual(JSON.parse(run("check", "lampa-v2", "--json")).rows[2].buy, { note: "Kjell", price: 49.9 });
    assert.match(run("check", "lampa-v2"), /- \[ \] Skruv: 4 pcs – 49\.9\n  Kjell[\s\S]*Total: 49\.9\n\nStages: 1 to explore \(49\.9\), 0 planned, 0 ordered\n$/);
    // Purchase stages: explore -> planned -> ordered (dated). Kept when the note or price changes.
    const buyOf = () => JSON.parse(run("check", "lampa-v2", "--json")).rows[2].buy;
    assert.match(upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", ready: true }] } })), /stage: Skruv -> planned/, "the older ready: true means planned");
    assert.deepEqual(buyOf(), { note: "Kjell", price: 49.9, stage: "planned" });
    upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", note: "Kjell, 10-pack", price: 39 }] } }));
    assert.equal(buyOf().stage, "planned", "note and price keep the stage");
    assert.match(run("check", "lampa-v2"), /Skruv: 4 pcs – 39 \[planned\][\s\S]*Stages: 0 to explore, 1 planned \(39\), 0 ordered/);
    assert.match(upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", stage: "ordered" }] } })), /stage: Skruv -> ordered \(\d{4}-\d\d-\d\d\)/, "ordered is dated today");
    assert.match(buyOf().ordered, /^\d{4}-\d\d-\d\d$/);
    assert.match(upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", ordered: "2026-12-01" }] } })), /ordered: Skruv -> 2026-12-01/);
    assert.match(run("check", "lampa-v2"), /\[ordered 2026-12-01\][\s\S]*1 ordered \(39\)/);
    assert.match(run("project", "lampa-v2"), /stage: ordered \(2026-12-01\)/);
    assert.equal(JSON.parse(run("project", "lampa-v2", "--json")).needs.open[0].stage, "ordered");
    assert.ok(fails(JSON.stringify({ needs: { buy: [{ ref: "skruv", stage: "shipped" }] } })), "known stages only");
    assert.ok(fails(JSON.stringify({ needs: { buy: [{ ref: "skruv", ordered: "igår" }] } })), "ordered is a date");
    assert.ok(fails(JSON.stringify({ needs: { buy: [{ ref: "skruv", ready: "yes" }] } })), "ready is true or false");
    upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", stage: "planned" }] } }));
    assert.deepEqual(buyOf(), { note: "Kjell, 10-pack", price: 39, stage: "planned" }, "leaving ordered drops the date");
    assert.match(upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", stage: "explore", note: "Kjell", price: 49.9 }] } })), /stage: Skruv -> explore/);
    assert.deepEqual(buyOf(), { note: "Kjell", price: 49.9 });
    assert.match(run("project", "lampa-v2"), /price: 49\.9/);
    assert.ok(fails(JSON.stringify({ needs: { buy: [{ ref: "skruv", price: "billigt" }] } })), "a price must be a number");
    // Group: a free label the purchases list groups rows by; kept beside the rest, "" clears it.
    assert.match(upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", group: " Omgång 1 " }] } })), /group: Skruv -> Omgång 1/);
    assert.deepEqual(buyOf(), { note: "Kjell", group: "Omgång 1", price: 49.9 });
    upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", price: 45 }] } }));
    assert.equal(buyOf().group, "Omgång 1", "a price change keeps the group");
    assert.match(run("project", "lampa-v2"), /group: Omgång 1/);
    assert.match(upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", group: "", price: 49.9 }] } })), /group: Skruv -> \(none\)/);
    assert.deepEqual(buyOf(), { note: "Kjell", price: 49.9 });
    // Bought count: how many are bought when it is not just what is missing (Skruv misses 4).
    assert.match(upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", qty: "10" }] } })), /buy qty: Skruv -> 10/);
    assert.deepEqual(buyOf(), { note: "Kjell", qty: 10, price: 49.9 }, "qty is kept beside note and price");
    assert.match(run("check", "lampa-v2"), /Skruv: 10 pcs/, "the shopping list shows the bought count");
    assert.ok(fails(JSON.stringify({ needs: { buy: [{ ref: "skruv", qty: 0 }] } })), "a bought count is above 0");
    assert.match(upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", qty: "" }] } })), /buy qty: Skruv -> \(what is missing\)/);
    assert.equal(buyOf().qty, undefined);
    assert.match(upd(JSON.stringify({ needs: { buy: [{ ref: "skruv", price: "", note: "" }] } })), /price: Skruv -> \(none\)/);
    assert.equal(JSON.parse(run("check", "lampa-v2", "--json")).rows[2].buy, undefined);
    // Files that still have the old keys are shown as one note, and saved that way.
    const legacy = join(dir, "projects", "legacy.yaml");
    writeFileSync(legacy, "name: Legacy\nneeds:\n  - name: Akryl\n    match: { text: akryl }\n    buy: { where: Clas Ohlson 34-1360, est_price: 89.90 SEK, link: https://example.com/akryl, note: finns på Kjell }\n");
    assert.deepEqual(JSON.parse(run("check", "legacy", "--json")).rows[0].buy, { note: "Clas Ohlson 34-1360 · 89.90 SEK\nhttps://example.com/akryl\nfinns på Kjell" });
    const lp = (await (await call("GET", "/api/state")).json()).projects.find((p) => p.file === "legacy.yaml");
    assert.deepEqual(lp.needs[0].buy, { note: "Clas Ohlson 34-1360 · 89.90 SEK\nhttps://example.com/akryl\nfinns på Kjell" }, "the app gets the folded note");
    // A hand-written price that is not a number is not lost: it goes to the top of the note.
    const odd = join(dir, "projects", "odd-price.yaml");
    writeFileSync(odd, "name: Odd\nneeds:\n  - name: Akryl\n    match: { text: akryl }\n    buy: { price: ca 100, note: x }\n  - name: Lim\n    match: { text: lim }\n    buy: { price: 35 }\n");
    assert.deepEqual(JSON.parse(run("check", "odd-price", "--json")).rows.map((r) => r.buy), [{ note: "ca 100\nx" }, { price: 35 }]);
    rmSync(odd);
    assert.equal((await call("PUT", "/api/projects/legacy.yaml", { project: { name: lp.name, needs: lp.needs }, expect: lp.version })).status, 200);
    assert.doesNotMatch(readFileSync(legacy, "utf8"), /where:|est_price:|link:/, "saved without the old keys");
    assert.equal((await call("DELETE", "/api/projects/legacy.yaml", { expect: (await (await call("GET", "/api/state")).json()).projects.find((p) => p.file === "legacy.yaml").version })).status, 200);

    // The sync reminder hook: settings.json is merged, never overwritten, and the hook only speaks
    // for sessions in a project's folder that made progress.
    const home = join(dir, "home");
    mkdirSync(join(home, ".claude"), { recursive: true });
    const settingsFile = join(home, ".claude", "settings.json");
    writeFileSync(settingsFile, JSON.stringify({ model: "x", hooks: { Stop: [{ hooks: [{ type: "command", command: "notify" }] }] } }));
    const runHome = (...a) => execFileSync(process.execPath, [CLI, ...a], { env: { ...ENV, USERPROFILE: home, HOME: home }, encoding: "utf8" });
    runHome("install-hook"); runHome("install-hook");
    let settings = JSON.parse(readFileSync(settingsFile, "utf8"));
    assert.equal(settings.model, "x", "other settings kept");
    assert.deepEqual(settings.hooks.Stop.map((g) => g.hooks[0].command.includes("sync-reminder") ? "ours" : g.hooks[0].command), ["notify", "ours"], "installed once, next to the existing hook");
    assert.ok(existsSync(settingsFile + ".bak-maker-inventory"), "backup written");
    runHome("install-hook", "--remove");
    settings = JSON.parse(readFileSync(settingsFile, "utf8"));
    assert.deepEqual(settings.hooks.Stop.map((g) => g.hooks[0].command), ["notify"], "remove leaves other hooks alone");
    const hookScript = join(dirname(CLI), "hooks", "sync-reminder.mjs");
    const transcript = join(dir, "t.jsonl");
    writeFileSync(transcript, JSON.stringify({ type: "user", message: { content: "köpte lysdioderna idag" } }) + "\n");
    const run1 = Date.now(); // the hook remembers sessions in the temp folder; keep test sessions unique
    const hook = (cwd, sid) => execFileSync(process.execPath, [hookScript], { env: ENV, encoding: "utf8", input: JSON.stringify({ session_id: `${sid}-${run1}`, transcript_path: transcript, cwd }) });
    assert.match(JSON.parse(hook(join(dir, "cad", "lampa-v2", "v3"), "s1")).reason, /sync-project/, "reminds in the project's folder");
    assert.equal(hook(join(dir, "cad", "lampa-v2", "v3"), "s1"), "", "not again within 30 minutes");
    assert.equal(hook(join(dir, "elsewhere"), "s2"), "", "quiet outside project folders");
    // A project's folder: set by project-update, shown by project, and how the hook finds sessions.
    const pf = join(dir, "workshop", "lamp-cad");
    assert.match(upd(JSON.stringify({ folder: pf })), /folder: none -> /);
    assert.equal(JSON.parse(run("project", "lampa", "--json")).folder, pf);
    assert.match(JSON.parse(hook(join(pf, "v2"), "s3")).reason, /Lampa v2/, "a session inside the project folder belongs to it");
    assert.equal(JSON.parse(run("project", "lampa", "--json")).todos.length, 2, "folder change kept the to-dos");

    // Printed parts from a build report's PRINT LIST, counted up and kept across a re-import.
    const report = join(dir, "build_report.txt");
    writeFileSync(report, "FASTENERS\n  ok\n\nPRINT LIST\n  PART                 QTY  SIZE mm                 EACH g   TOTAL g\n  Base                   1    120 x  80 x   20       40        40 \n  Cell_A                 4     71 x  187 x   65       80       320 \n  [PASS] every STL is printable\n  TOTAL                  5\n");
    assert.match(run("prints-import", "lampa", report), /2 printed parts/);
    assert.match(upd(JSON.stringify({ prints: { printed: [{ ref: "cell", n: 3 }, { ref: 1, n: 5 }] } })), /printed: Cell_A 0 -> 3 of 4\nprinted: Base 0 -> 1 of 1/);
    writeFileSync(report, readFileSync(report, "utf8").replace("Cell_A                 4", "Cell_A                 2").replace("  [PASS]", "  Lid                    1     60 x  60 x    3        9         9 \n  [PASS]"));
    const reimp = run("prints-import", "lampa");
    assert.match(reimp, /qty: Cell_A 4 -> 2/); assert.match(reimp, /new: Lid/);
    let pp = (await (await call("GET", "/api/state")).json()).projects.find((x) => x.file === "lampa-v2.yaml");
    assert.deepEqual(pp.prints.map((x) => [x.part, x.qty, x.done]), [["Base", 1, 1], ["Cell_A", 2, 2], ["Lid", 1, 0]], "counts kept, clamped to the new qty");
    assert.equal(pp.print_report, report);

    // Drawings: an SVG the project lists, labels linked to needs; the server only hands out listed .svg files.
    const svg = join(dir, "schema.svg");
    writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect x="5" y="5" width="40" height="20"/><text x="10" y="18">Kort</text><script>alert(1)</script></svg>');
    assert.match(upd(JSON.stringify({ drawings: { add: [{ title: "Schema", file: svg }], map: [{ drawing: 1, label: "Kort", need: "kort" }] } })), /add drawing: Schema\nlink: "Kort" in Schema -> need 1 \(Kort\)/);
    pp = (await (await call("GET", "/api/state")).json()).projects.find((x) => x.file === "lampa-v2.yaml");
    assert.deepEqual(pp.drawings[0].parts, [{ label: "Kort", need: 1 }]);
    // The needs editor says where each need was before; links follow their need and go with a removed one.
    const putNeeds = async (needs, needFrom) => {
      const cur = (await (await call("GET", "/api/state")).json()).projects.find((x) => x.file === "lampa-v2.yaml");
      const res = await call("PUT", "/api/projects/lampa-v2.yaml", { project: { name: cur.name, notes: cur.notes, needs, needFrom }, expect: cur.version });
      assert.equal(res.status, 200);
      return (await res.json()).state.projects.find((x) => x.file === "lampa-v2.yaml").drawings[0].parts;
    };
    const ns = pp.needs;
    assert.deepEqual(await putNeeds([{ name: "Ny", qty: 1, match: { text: "ny" } }, ...ns], [null, ...ns.map((_, i) => i)]), [{ label: "Kort", need: 2 }], "a need put in before moves the link");
    assert.deepEqual(await putNeeds(ns, ns.map((_, i) => i + 1)), [{ label: "Kort", need: 1 }], "removing the new one moves it back");
    assert.deepEqual(await putNeeds([...ns, ns[0]].slice(1), [...ns.map((_, i) => i), 0].slice(1)), [{ label: "Kort", need: ns.length }], "moved to the end");
    await putNeeds(ns, [...ns.map((_, i) => i + 1).slice(0, -1), 0]);
    r = await call("GET", "/api/projects/lampa-v2.yaml/drawings/0");
    assert.equal(r.status, 200); assert.equal(r.headers.get("content-type"), "text/plain; charset=utf-8", "served as text; the page sanitizes it");
    assert.match(await r.text(), /<text x="10" y="18">Kort<\/text>/);
    assert.equal((await call("GET", "/api/projects/lampa-v2.yaml/drawings/5")).status, 400, "only listed drawings");
    assert.ok(fails(JSON.stringify({ drawings: { add: [{ file: join(dir, "inventory", "tools.yaml") }] } })), "drawings must be .svg");
    upd(JSON.stringify({ drawings: { unmap: [{ drawing: "schema", label: "kort" }], remove: [] } }));
    assert.equal((await (await call("GET", "/api/state")).json()).projects.find((x) => x.file === "lampa-v2.yaml").drawings[0].parts, undefined, "unlinked");

    // Guides: an HTML page the project lists, served only if listed and with a sandbox policy.
    const guide = join(dir, "guide.html");
    writeFileSync(guide, "<!doctype html><h1>Kretsen</h1><script>document.title='x'</script>");
    assert.match(upd(JSON.stringify({ guides: { add: [{ title: "Kretsen", file: guide }] } })), /add guide: Kretsen/);
    assert.deepEqual((await (await call("GET", "/api/state")).json()).projects.find((x) => x.file === "lampa-v2.yaml").guides, [{ title: "Kretsen", file: guide }]);
    r = await call("GET", "/guides/lampa-v2.yaml/0");
    assert.equal(r.status, 200); assert.match(r.headers.get("content-security-policy"), /^sandbox allow-scripts;/, "guides run sandboxed");
    assert.match(await r.text(), /<h1>Kretsen<\/h1>/);
    assert.equal((await call("GET", "/guides/lampa-v2.yaml/3")).status, 400, "only listed guides");
    assert.ok(fails(JSON.stringify({ guides: { add: [{ file: join(dir, "inventory", "tools.yaml") }] } })), "guides must be .html");
    assert.match(upd(JSON.stringify({ guides: { remove: ["kretsen"] } })), /remove guide: Kretsen/);

    // Artifacts: claude.ai links on the project; kept when other fields are saved.
    const artUrl = "https://claude.ai/artifact/AbC123";
    assert.match(upd(JSON.stringify({ artifacts: { add: [{ title: "3D", url: artUrl }] } })), /add artifact: 3D/);
    assert.match(upd(JSON.stringify({ artifacts: { add: [{ title: "3D", url: artUrl }] } })), /artifact already there/);
    assert.ok(fails(JSON.stringify({ artifacts: { add: [{ url: "https://example.com/x" }] } })), "artifacts must be claude.ai links");
    upd(JSON.stringify({ todos: { add: ["Artefakttest"] } }));
    assert.deepEqual((await (await call("GET", "/api/state")).json()).projects.find((x) => x.file === "lampa-v2.yaml").artifacts, [{ title: "3D", url: artUrl }], "kept by other updates");
    // The hook asks once about a published artifact no project lists, in any folder.
    const artLog = (id) => { const f = join(dir, `art-${id}.jsonl`); writeFileSync(f, [
      { type: "assistant", message: { content: [{ type: "tool_use", id: "a1", name: "mcp__claude-artifacts__publish_files", input: {} }] } },
      { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "a1", content: [{ type: "text", text: JSON.stringify({ slug: "s-" + id, url: "https://claude.ai/artifact/" + id }) }] }] } },
    ].map((x) => JSON.stringify(x)).join("\n")); return f; };
    const artHook = (id) => execFileSync(process.execPath, [join(dirname(CLI), "hooks", "sync-reminder.mjs")], { env: ENV, encoding: "utf8", input: JSON.stringify({ session_id: `art-${id}-${Date.now() - (Date.now() % 1e6)}-${process.pid}`, transcript_path: artLog(id), cwd: join(dir, "elsewhere") }) });
    assert.match(JSON.parse(artHook("Unlisted9")).reason, /artifact\/Unlisted9/);
    assert.equal(artHook("Unlisted9"), "", "asks once per artifact");
    assert.equal(artHook("AbC123"), "", "quiet when a project lists it");
    assert.match(upd(JSON.stringify({ artifacts: { remove: ["AbC123"] }, todos: { remove: ["Artefakttest"] } })), /remove artifact: 3D/);

    // Logbook: read from <folder>/logbok/YYYY-MM.md (what cadkit /log writes), and added to by hand.
    const lampDir = join(dir, "lampa-cad"), lampLog = join(lampDir, "logbok");
    mkdirSync(join(lampDir, "v3", "parts"), { recursive: true }); mkdirSync(lampLog);
    writeFileSync(join(lampLog, "2026-11.md"), "# Logbok lampa-cad: november 2026\n\n## 2026-11-20 fredag\n\n- 10:00 **problem** (v3) Skärmen glappar mot foten\n- 11:30 **decided** (v3) M3-skruv i foten *Varför:* den finns hemma *I stället för:* lim\n\n## 2026-11-22 söndag\n\n- --:-- **measured** Fotens hål 3,4 mm *(i efterhand)*\n");
    upd(JSON.stringify({ folder: join(lampDir, "v3", "parts") }));
    let lgp = (await (await call("GET", "/api/state")).json()).projects.find((x) => x.file === "lampa-v2.yaml");
    assert.equal(lgp.log.dir, lampLog, "logbok/ is found above a folder that points into a version folder");
    assert.equal(lgp.log.entries.length, 3);
    assert.deepEqual(lgp.log.entries[1], { day: "2026-11-20", time: "11:30", kind: "decided", tag: "v3", text: "M3-skruv i foten", why: "den finns hemma", instead: "lim", after: false, month: "2026-11" });
    assert.equal(lgp.log.entries[2].after, true);
    assert.deepEqual(lgp.log.open, [0], "the problem has no fix yet");
    const v0 = (await (await call("GET", "/api/version")).json()).version;
    r = await call("POST", "/api/projects/lampa-v2.yaml/log", { kind: "fixed", text: "Skärmen glappar inte längre: ny fot", why: "testad" });
    assert.equal(r.status, 201);
    lgp = (await r.json()).state.projects.find((x) => x.file === "lampa-v2.yaml");
    assert.equal(lgp.log.entries.length, 4); assert.deepEqual(lgp.log.open, [], "a later fix closes the problem");
    assert.match(lgp.log.entries[3].tag, /^v3$/, "the tag is the newest vN folder, like cadkit");
    assert.notEqual((await (await call("GET", "/api/version")).json()).version, v0, "a new log entry reloads the page");
    r = await call("POST", "/api/projects/lampa-v2.yaml/log", { kind: "note", text: "Glömde skriva", day: "2026-11-20", time: "10:30" });
    assert.equal(r.status, 201);
    const nov = readFileSync(join(lampLog, "2026-11.md"), "utf8");
    assert.match(nov, /- 10:00 \*\*problem\*\* \(v3\) Skärmen glappar mot foten\n- 10:30 \*\*note\*\* Glömde skriva \*\(i efterhand\)\*\n- 11:30 /, "an earlier day is sorted in by time");
    assert.equal((await call("POST", "/api/projects/lampa-v2.yaml/log", { kind: "guess", text: "x" })).status, 400);
    assert.equal((await call("POST", "/api/projects/lampa-v2.yaml/log", { text: "x", day: "2999-01-01" })).status, 400);
    assert.equal((await call("POST", "/api/projects/lampa-v2.yaml/log", { text: "  " })).status, 400);
    upd(JSON.stringify({ folder: "" }));

    r = await call("POST", "/api/projects", { example: true });
    assert.equal((await r.json()).file, "plant-watering.yaml");
    for (const f of ["lampa-v2.yaml", "plant-watering.yaml"]) assert.equal((await call("DELETE", "/api/projects/" + f, {})).status, 200);
    assert.equal((await call("DELETE", "/api/projects/..%2Finventory%2Ftools.yaml", {})).status, 400, "no path traversal");
    assert.equal((await (await call("POST", "/api/admin/validate", {})).json()).errors.length, 0);

    // CAD component links: the inventory only stores the id; dimensions are read from the library.
    mkdirSync(cadDir, { recursive: true });
    writeFileSync(join(cadDir, "uno-r3.yaml"), "id: uno-r3\nname: Uno R3\ninventory_ids: [uno, sg90]\nsources:\n  eagle: \"board file, https://example.com/uno.brd, read 2026-11-23\"\n  ds: {title: Datasheet, url: https://example.com/ds.pdf, read: 2026-11-23}\n  bad: {title: Evil, url: \"javascript:alert(1)\"}\nconfirm: [hole spacing]\nframe: origin at a corner\ngroups: { holes: Fästhål }\ndims:\n  pcb_l: {v: 68.58, src: DRAWING, unc: 0.2, ref: eagle}\n  pcb_t: 1.6\n  hole_d: {v: 3.2, label: {en: Hole diameter, sv: Håldiameter}, group: holes, url: https://example.com/hole}\n");
    writeFileSync(join(cadDir, "broken.yaml"), "dims: [unclosed\n");
    let cs = await (await call("GET", "/api/state")).json();
    const uno = cs.items.find((i) => i.id === "uno");
    r = await call("PUT", "/api/items/uno", { file: "electronics", item: { ...uno, cad_component: "uno-r3" }, expect: { electronics: cs.versions.electronics } });
    assert.equal(r.status, 200);
    cs = (await r.json()).state;
    assert.match(readFileSync(join(dir, "inventory", "electronics.yaml"), "utf8"), /cad_component: uno-r3/);
    assert.deepEqual(cs.cad.components["uno-r3"].dims[0], { name: "pcb_l", v: 68.58, src: "DRAWING", unc: 0.2, ref: "eagle", url: null, note: null, label: null, group: null });
    const srcs = cs.cad.components["uno-r3"].sources;
    assert.equal(srcs.eagle.url, "https://example.com/uno.brd", "a link inside a plain-text source is found");
    assert.deepEqual(srcs.ds, { key: "ds", title: "Datasheet", url: "https://example.com/ds.pdf", read: "2026-11-23" });
    assert.equal(srcs.bad.url, null, "only http(s) links");
    assert.equal(cs.cad.components["uno-r3"].dims[2].url, "https://example.com/hole", "a value can link to its own source");
    assert.equal(cs.cad.components["uno-r3"].dims[1].v, 1.6, "bare numbers are values without a source");
    assert.deepEqual(cs.cad.components["uno-r3"].dims[2].label, { en: "Hole diameter", sv: "Håldiameter" }, "labels pass through in both languages");
    assert.equal(cs.cad.components["uno-r3"].dims[2].group, "holes");
    assert.equal(cs.cad.components["uno-r3"].groups.holes, "Fästhål");
    assert.equal(cs.cad.components["uno-r3"].frame, "origin at a corner");
    assert.ok(cs.cad.components.broken.error, "a bad library file is reported, not fatal");
    assert.ok(cs.admin.cadWarnings.some((w) => /sg90: listed in uno-r3.yaml/.test(w)), "library names an item that does not link back");
    r = await call("PUT", "/api/items/uno", { file: "electronics", item: { ...uno, cad_component: "Not An Id!" }, expect: { electronics: cs.versions.electronics } });
    assert.equal(r.status, 400, "cad_component must look like an id");
    writeFileSync(join(cadDir, "extra.yaml"), "dims: {}\n");
    assert.notEqual((await (await call("GET", "/api/version")).json()).version, cs.version, "library changes reload the page");
    const sgItem = cs.items.find((i) => i.id === "sg90");
    r = await call("PUT", "/api/items/sg90", { file: "electronics", item: { ...sgItem, cad_component: "nope" }, expect: { electronics: cs.versions.electronics } });
    assert.equal(r.status, 200);
    const vout = run("validate");
    assert.match(vout, /OK: /, "broken links are warnings, not errors");
    assert.match(vout, /sg90: cad_component "nope" has no file/);
    const cadOut = run("cad");
    assert.match(cadOut, /uno\s+-> uno-r3 \(3 dims\)/);
    assert.match(cadOut, /## Broken[\s\S]*sg90\s+-> nope/);
    assert.match(cadOut, /## No CAD dimensions yet[\s\S]*l298n/);

    r = await call("POST", "/api/items", { file: "tools", item: { id: "multimeter", name: "dup", qty: 1 } });
    assert.equal(r.status, 400, "duplicate id refused");
    r = await call("PUT", "/api/items/uno", { file: "electronics", item: { id: "uno", name: "Uno", qty: 3 }, expect: { electronics: "stale" } });
    assert.equal(r.status, 409, "stale version refused");
    r = await call("PUT", "/api/items/multimeter", { file: "hardware", item: { id: "multimeter", name: "Multimeter", qty: 2 } });
    assert.equal(r.status, 200, "move between files");
    assert.match(readFileSync(join(dir, "inventory", "hardware.yaml"), "utf8"), /multimeter/);
    assert.doesNotMatch(readFileSync(join(dir, "inventory", "tools.yaml"), "utf8"), /multimeter/);
    r = await call("DELETE", "/api/items/multimeter", {}, { "content-type": "text/plain" });
    assert.equal(r.status, 415, "non-JSON write refused");
    r = await call("DELETE", "/api/items/multimeter", {}, { "content-type": "application/json", origin: "http://evil.example" });
    assert.equal(r.status, 403, "cross-origin write refused");
    r = await call("DELETE", "/api/items/multimeter", {});
    assert.equal(r.status, 200);
    assert.match(run("validate"), /OK: 4 items/);

    // Trash: every delete in the app can be undone.
    const undoId = (await r.json()).undo;
    assert.ok(undoId, "delete returns an undo id");
    let ts = await (await call("GET", "/api/state")).json();
    assert.equal(ts.trash[0].id, undoId); assert.equal(ts.trash[0].kind, "item"); assert.equal(ts.trash[0].label, "Multimeter");
    assert.ok(ts.trash.some((x) => x.kind === "image") && ts.trash.some((x) => x.kind === "project"), "pictures and projects are in the trash too");
    r = await call("POST", "/api/trash/" + undoId + "/restore", {});
    assert.equal(r.status, 200);
    assert.match(readFileSync(join(dir, "inventory", "hardware.yaml"), "utf8"), /id: multimeter/);
    assert.equal((await call("POST", "/api/trash/" + undoId + "/restore", {})).status, 409, "restored once only");
    // A deleted project comes back with its pictures.
    r = await call("POST", "/api/projects", { project: { name: "Trash test", needs: [
      { name: "A", id: "uno" }, { name: "B", id: "l298n" }, { name: "C", id: "sg90" }] } });
    let tp = (await r.json()).state.projects.find((p) => p.file === "trash-test.yaml");
    r = await call("POST", "/api/projects/trash-test.yaml/images", { data: png, caption: "pic", expect: tp.version });
    const pic = (await r.json()).image;
    tp = (await (await call("GET", "/api/state")).json()).projects.find((p) => p.file === "trash-test.yaml");
    r = await call("PUT", "/api/projects/trash-test.yaml", { project: { name: tp.name, needs: tp.needs,
      drawings: [{ title: "S", file: "C:/x/s.svg", parts: [{ label: "U1", need: 1 }, { label: "U2", need: 2 }, { label: "U3", need: 3 }, { label: "U9", need: "A" }] }] }, expect: tp.version });
    tp = (await r.json()).state.projects.find((p) => p.file === "trash-test.yaml");
    // Deleting need 2 drops its drawing link and renumbers the later one; undo puts both back.
    r = await call("DELETE", "/api/projects/trash-test.yaml/needs/1", { expect: tp.version });
    assert.equal(r.status, 200);
    let tr = await r.json();
    tp = tr.state.projects.find((p) => p.file === "trash-test.yaml");
    assert.deepEqual(tp.needs.map((n) => n.name), ["A", "C"]);
    assert.deepEqual(tp.drawings[0].parts, [{ label: "U1", need: 1 }, { label: "U3", need: 2 }, { label: "U9", need: "A" }]);
    assert.equal(tr.state.trash[0].label, "B"); assert.equal(tr.state.trash[0].project, "Trash test");
    assert.equal((await call("DELETE", "/api/projects/trash-test.yaml/needs/7", { expect: tp.version })).status, 409, "unknown need");
    r = await call("POST", "/api/trash/" + tr.undo + "/restore", {});
    tp = (await r.json()).state.projects.find((p) => p.file === "trash-test.yaml");
    assert.deepEqual(tp.needs.map((n) => n.name), ["A", "B", "C"]);
    assert.deepEqual(tp.drawings[0].parts, [{ label: "U1", need: 1 }, { label: "U2", need: 2 }, { label: "U3", need: 3 }, { label: "U9", need: "A" }], "links back in their old place");
    // Links from the desktop window: only http(s) is opened (successful opens are not tested: they start a browser).
    for (const bad of ["javascript:alert(1)", "file:///C:/Windows/System32/calc.exe", "not a link", ""])
      assert.equal((await call("POST", "/api/open-url", { url: bad })).status, 400, `refuses ${bad}`);
    // Moving a need puts it in a new place; numbered drawing links follow their needs.
    r = await call("POST", "/api/projects/trash-test.yaml/move", { list: "needs", from: 2, to: 0, expect: tp.version });
    assert.equal(r.status, 200);
    tp = (await r.json()).state.projects.find((p) => p.file === "trash-test.yaml");
    assert.deepEqual(tp.needs.map((n) => n.name), ["C", "A", "B"]);
    assert.deepEqual(tp.drawings[0].parts, [{ label: "U1", need: 2 }, { label: "U2", need: 3 }, { label: "U3", need: 1 }, { label: "U9", need: "A" }], "links follow the moved needs");
    assert.equal((await call("POST", "/api/projects/trash-test.yaml/move", { list: "needs", from: 9, to: 0, expect: tp.version })).status, 409, "unknown row");
    assert.equal((await call("POST", "/api/projects/trash-test.yaml/move", { list: "drawings", from: 0, to: 0, expect: tp.version })).status, 400, "only listed lists move");
    r = await call("POST", "/api/projects/trash-test.yaml/move", { list: "needs", from: 0, to: 2, expect: tp.version });
    tp = (await r.json()).state.projects.find((p) => p.file === "trash-test.yaml");
    assert.deepEqual(tp.needs.map((n) => n.name), ["A", "B", "C"], "and back again");
    r = await call("POST", "/api/projects/trash-test.yaml/move", { list: "needs", order: [1, 2, 0], expect: tp.version });
    tp = (await r.json()).state.projects.find((p) => p.file === "trash-test.yaml");
    assert.deepEqual(tp.needs.map((n) => n.name), ["B", "C", "A"], "a whole order (a sorted view kept)");
    assert.equal(tp.drawings[0].parts.find((x) => x.label === "U1").need, 3);
    assert.equal((await call("POST", "/api/projects/trash-test.yaml/move", { list: "needs", order: [0, 0, 1], expect: tp.version })).status, 409, "not a permutation");
    r = await call("POST", "/api/projects/trash-test.yaml/move", { list: "needs", order: [2, 0, 1], expect: tp.version });
    tp = (await r.json()).state.projects.find((p) => p.file === "trash-test.yaml");
    assert.deepEqual(tp.needs.map((n) => n.name), ["A", "B", "C"]);
    // Picture: moved to the trash, then back.
    r = await call("DELETE", "/api/projects/trash-test.yaml/images", { image: pic, expect: tp.version });
    tr = await r.json();
    assert.ok(!existsSync(join(dir, "projects", pic)));
    r = await call("POST", "/api/trash/" + tr.undo + "/restore", {});
    assert.ok(existsSync(join(dir, "projects", pic)), "picture file restored");
    assert.deepEqual((await r.json()).state.projects.find((p) => p.file === "trash-test.yaml").images, [{ file: pic, caption: "pic" }]);
    // Whole project.
    tp = (await (await call("GET", "/api/state")).json()).projects.find((p) => p.file === "trash-test.yaml");
    tr = await (await call("DELETE", "/api/projects/trash-test.yaml", { expect: tp.version })).json();
    assert.ok(!existsSync(join(dir, "projects", "trash-test.yaml")) && !existsSync(join(dir, "projects", pic)));
    r = await call("POST", "/api/trash/" + tr.undo + "/restore", {});
    assert.equal((await r.json()).restored.file, "trash-test.yaml");
    assert.ok(existsSync(join(dir, "projects", pic)), "project pictures restored");
    // Ideas: add, change, conflict, delete and undo; never listed as a project.
    r = await call("POST", "/api/ideas", { title: "Dog puzzle", description: "Buttons\nand servos" });
    assert.equal(r.status, 201);
    let is = (await r.json()).state;
    assert.deepEqual(is.ideas, [{ id: "dog-puzzle", title: "Dog puzzle", description: "Buttons\nand servos" }]);
    assert.equal((await call("POST", "/api/ideas", { title: " " })).status, 400, "title required");
    run("idea-add", "Dog puzzle", "same title, own id");
    assert.match(run("ideas"), /- Dog puzzle\n  same title/);
    assert.equal((await call("PUT", "/api/ideas/dog-puzzle", { title: "X", expect: is.ideasVersion })).status, 409, "changed elsewhere");
    is = await (await call("GET", "/api/state")).json();
    assert.deepEqual(is.ideas.map((x) => x.id), ["dog-puzzle", "dog-puzzle-2"], "a new idea comes last");
    r = await call("PUT", "/api/ideas/dog-puzzle", { title: "Cat puzzle", description: "", expect: is.ideasVersion });
    assert.equal(r.status, 200);
    is = (await r.json()).state;
    assert.deepEqual(is.ideas[0], { id: "dog-puzzle", title: "Cat puzzle", description: "" });
    r = await (await call("DELETE", "/api/ideas/dog-puzzle", { expect: is.ideasVersion })).json();
    assert.equal(r.state.ideas.length, 1);
    r = await (await call("POST", "/api/trash/" + r.undo + "/restore", {})).json();
    assert.deepEqual(r.state.ideas, is.ideas, "back in its place");
    assert.ok(!r.state.projects.some((p) => /idea/.test(p.file)));
    // The user's own order.
    r = await call("POST", "/api/ideas/order", { order: ["dog-puzzle-2", "dog-puzzle"], expect: r.state.ideasVersion });
    assert.deepEqual((await r.json()).state.ideas.map((x) => x.id), ["dog-puzzle-2", "dog-puzzle"]);
    assert.equal((await call("POST", "/api/ideas/order", { order: ["dog-puzzle"] })).status, 409, "every idea once");
    // Tags, build time and favorite; a field left out stays, an empty one is cleared.
    const putIdea = async (b) => { const v = (await (await call("GET", "/api/state")).json()).ideasVersion; return call("PUT", "/api/ideas/dog-puzzle", { ...b, expect: v }); };
    assert.deepEqual((await (await putIdea({ tags: "Dog, #wtf, dog", hours: "2,5" })).json()).idea, { id: "dog-puzzle", title: "Cat puzzle", description: "", tags: ["dog", "wtf"], hours: 2.5 });
    assert.deepEqual((await (await putIdea({ favorite: true })).json()).idea, { id: "dog-puzzle", title: "Cat puzzle", description: "", tags: ["dog", "wtf"], hours: 2.5, favorite: true });
    assert.equal((await putIdea({ hours: "soon" })).status, 400);
    assert.equal((await putIdea({ print_hours: -1 })).status, 400);
    assert.equal((await (await putIdea({ print_hours: "0" })).json()).idea.print_hours, 0, "0 = nothing to print");
    assert.equal((await (await putIdea({ print_hours: "" })).json()).idea.print_hours, undefined);
    assert.deepEqual((await (await putIdea({ favorite: false, tags: "", hours: "" })).json()).idea, { id: "dog-puzzle", title: "Cat puzzle", description: "" });
    // An idea becomes a project and leaves the list; restoring it from the trash works.
    let ip = await (await call("GET", "/api/state")).json();
    assert.equal((await call("POST", "/api/ideas/dog-puzzle-2/project", { expect: "old" })).status, 409);
    r = await call("POST", "/api/ideas/dog-puzzle-2/project", { note: "~3 h", expect: ip.ideasVersion });
    assert.equal(r.status, 201);
    ip = await r.json();
    const made = ip.state.projects.find((p) => p.file === ip.file);
    assert.deepEqual([made.name, made.status, made.notes], ["Dog puzzle", "idea", "same title, own id\n\n~3 h"]);
    assert.deepEqual(ip.state.ideas.map((x) => x.id), ["dog-puzzle"]);
    assert.equal(ip.state.trash[0].kind, "idea");
    run("idea-add", "From CLI"); assert.match(run("idea-to-project", "from cli"), /from-cli\.yaml/);
    run("idea-add", "--tags", "a,b", "Flagged", "--hours", "3", "--print-hours", "6", "text", "--favorite");
    assert.match(run("ideas"), /- ★ Flagged \(~3 h \+ up to 6 h printing\) \[a, b\]\n  text/);
    // Delete for good: one entry, then everything.
    ts = await (await call("GET", "/api/state")).json();
    const n0 = ts.trash.length;
    assert.equal((await (await call("DELETE", "/api/trash/" + ts.trash[0].id, {})).json()).state.trash.length, n0 - 1);
    r = await call("DELETE", "/api/trash", {});
    assert.equal((await r.json()).state.trash.length, 0);
    assert.equal((await call("POST", "/api/trash/nope/restore", {})).status, 409);
  } finally { srv.kill(); }
  // Claude sessions: matched by folder, and links for opening one or starting a new chat.
  {
    const cdir = join(dir, "claude-app"), org = join(cdir, "claude-code-sessions", "acc", "org"), pdir = join(dir, "cad", "robot");
    mkdirSync(org, { recursive: true });
    const sess = (id, cwd, x = {}) => writeFileSync(join(org, `local_${id}.json`), JSON.stringify({ sessionId: `local_${id}`, title: id, cwd, lastActivityAt: 1, ...x }));
    sess("a", pdir); sess("b", join(pdir, "v2"), { lastActivityAt: 2 }); sess("c", pdir + "-other"); sess("d", pdir, { isArchived: true });
    writeFileSync(join(org, "local_broken.json"), "{");
    const long = "Åäö & 100 % 🤖 ".repeat(400);
    writeFileSync(join(dir, "projects", "robot.yaml"), JSON.stringify({ name: "Robot", folder: pdir, notes: long, needs: [] }));
    writeFileSync(join(dir, "projects", "fresh.yaml"), JSON.stringify({ name: "Fresh", notes: "A new thing", status: "idea", needs: [] }));
    // lib.mjs was loaded above with another data folder, so the links are made in a process of their own.
    const node = (code) => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `import * as c from ${JSON.stringify(new URL("../claude.mjs", import.meta.url).href)};\nconst tryIt = (f) => { try { return f(); } catch (e) { return { error: e.message }; } };\nconsole.log(JSON.stringify(${code}))`], { env: { ...ENV, MAKER_CLAUDE_DIR: cdir }, encoding: "utf8" }));
    const all = node("c.claudeSessions()");
    assert.deepEqual(all.projects["robot.yaml"].sessions.map((s) => s.id), ["local_b", "local_a"]);
    assert.equal(all.projects["fresh.yaml"].suggest, join(dir, "cad", "fresh"));
    assert.equal(node('c.claudeLink({ file: "robot.yaml", session: "local_a" })').link, "claude://claude.ai/epitaxy/local_a");
    assert.ok(node('tryIt(() => c.claudeLink({ file: "robot.yaml", session: "local_c" }))').error, "another folder's session");
    const cont = new URL(node('c.claudeLink({ file: "robot.yaml", lang: "sv" })').link);
    assert.ok(cont.href.length <= 2000 && cont.searchParams.get("q").startsWith("Projekt: Robot\n") && !cont.searchParams.get("q").includes("3D Builds"));
    assert.ok(node('tryIt(() => c.claudeLink({ file: "fresh.yaml", folder: "fresh" }))').error, "relative folder");
    const first = new URL(node(`c.claudeLink({ file: "fresh.yaml", folder: ${JSON.stringify(join(dir, "cad", "fresh"))} })`).link);
    assert.equal(first.searchParams.get("folder"), join(dir, "cad", "fresh"));
    assert.match(first.searchParams.get("q"), /^Project: Fresh\n\nWhat it is:\nA new thing\n[^]*3D Builds/);
    assert.ok(existsSync(join(dir, "cad", "fresh")));
    assert.match(readFileSync(join(dir, "projects", "fresh.yaml"), "utf8"), /status: idea\nfolder: /);
  }
  console.log("smoke test passed");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
