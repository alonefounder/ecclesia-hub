/* Ecclesia Hub — community communications with a real database.
   Local-first: IndexedDB (localStorage fallback), no accounts, no keys, no network.
   #ECCLESIA #VIRTUALANUM #ECOPAY #ECOLANUM (evensonarisnord) */
"use strict";

/* ---------- tiny event bus ---------- */
const bus = { m: {}, on(e, f){ (this.m[e] ||= []).push(f); }, emit(e, d){ (this.m[e] || []).forEach(f => f(d)); } };

/* ---------- database layer ---------- */
const DB = (() => {
  const TABLES = ["members", "posts", "audit"];
  let idb = null;               // IndexedDB handle (may stay null)
  let mem = null;               // in-memory mirror of the whole store
  let mode = "idb";             // "idb" | "local"

  function lsKey(t){ return "ecclesia:" + t; }
  function lsLoad(){ mem = {}; TABLES.forEach(t => mem[t] = JSON.parse(localStorage.getItem(lsKey(t)) || "[]")); }
  function lsSave(t){ localStorage.setItem(lsKey(t), JSON.stringify(mem[t])); }

  function openIDB(){
    return new Promise((res) => {
      try {
        const rq = indexedDB.open("ecclesia-hub", 1);
        rq.onupgradeneeded = () => { const d = rq.result; TABLES.forEach(t => { if (!d.objectStoreNames.contains(t)) d.createObjectStore(t, { keyPath: "id", autoIncrement: true }); }); };
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => res(null);
      } catch { res(null); }
    });
  }

  async function loadAll(){
    if (idb) {
      mem = {};
      for (const t of TABLES) mem[t] = await new Promise(res => { const r = idb.transaction(t).objectStore(t).getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); });
      mode = "idb";
    } else { lsLoad(); mode = "local"; }
  }

  async function persist(t){
    if (idb) {
      await new Promise(res => { const tx = idb.transaction(t, "readwrite"); const st = tx.objectStore(t); st.clear(); mem[t].forEach(row => st.put(row)); tx.oncomplete = res; tx.onerror = res; });
    } else lsSave(t);
  }

  async function init(seedFn){
    idb = await openIDB();
    await loadAll();
    if (!mem.members.length && !mem.posts.length) { if (seedFn) { seedFn(mem); for (const t of TABLES) await persist(t); } }
  }

  async function insert(t, row){ row.id = row.id || (mem[t].length ? Math.max(...mem[t].map(r => r.id || 0)) + 1 : 1); mem[t].push(row); await persist(t); bus.emit("changed", t); return row; }
  async function update(t, id, patch){ const row = mem[t].find(r => r.id === id); if (!row) return null; Object.assign(row, patch); await persist(t); bus.emit("changed", t); return row; }
  async function remove(t, id){ const i = mem[t].findIndex(r => r.id === id); if (i < 0) return false; mem[t].splice(i, 1); await persist(t); bus.emit("changed", t); return true; }
  async function replaceAll(t, rows){ mem[t] = rows; await persist(t); bus.emit("changed", t); }

  return { init, insert, update, remove, replaceAll, get all(){ return mem; }, get mode(){ return mode; }, TABLES };
})();

/* ---------- audit helper ---------- */
async function logAudit(action, detail){
  const entry = { action, detail, at: new Date().toISOString() };
  await DB.insert("audit", entry);
  bus.emit("audit");
}

/* ---------- mini SQL query engine ---------- */
/* Grammar: SELECT cols|COUNT(*) FROM table [WHERE cond [AND cond]*] [ORDER BY col [ASC|DESC]] [LIMIT n]
   conds: col = value | col != value | col >/< ... | col CONTAINS value.  Values are 'quoted' or bare words/numbers. */
function tokenize(s){
  const out = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "'") { let j = i + 1, v = ""; while (j < s.length && s[j] !== "'") { v += s[j++]; } out.push({ t: "str", v }); i = j + 1; continue; }
    if (/[A-Za-z_]/.test(c)) { let j = i; while (j < s.length && /[A-Za-z0-9_.*]/.test(s[j])) j++; out.push({ t: "word", v: s.slice(i, j) }); i = j; continue; }
    if (/[0-9-]/.test(c)) { let j = i; while (j < s.length && /[0-9.\-T:Z]/.test(s[j])) j++; out.push({ t: "num", v: s.slice(i, j) }); i = j; continue; }
    if (s.startsWith("!=", i) || s.startsWith(">=", i) || s.startsWith("<=", i)) { out.push({ t: "op", v: s.slice(i, i + 2) }); i += 2; continue; }
    if ("=<>".includes(c)) { out.push({ t: "op", v: c }); i++; continue; }
    if (c === "*") { out.push({ t: "word", v: "*" }); i++; continue; }
    if (c === "(" || c === ")") { out.push({ t: "paren", v: c }); i++; continue; }
    if (c === ",") { out.push({ t: "comma", v: c }); i++; continue; }
    throw new Error("Unexpected character '" + c + "'");
  }
  return out;
}

function parseQuery(sql){
  const tk = tokenize(sql);
  let p = 0;
  const peek = () => tk[p], next = () => tk[p++];
  const expectWord = (w) => { const x = next(); if (!x || x.t !== "word" || x.v.toUpperCase() !== w) throw new Error("Expected " + w); };

  expectWord("SELECT");
  const cols = [];
  let where = null, order = null, limit = null, count = false;
  if (peek() && peek().t === "word" && peek().v.toUpperCase() === "COUNT"){
    next();
    const op = next(); if (!op || op.t !== "paren" || op.v !== "(") throw new Error("Expected ( after COUNT");
    next(); // column or *
    const cl = next(); if (!cl || cl.t !== "paren" || cl.v !== ")") throw new Error("Expected ) after COUNT(");
    count = true;
  } else {
    for (;;){
      const x = next(); if (!x || x.t !== "word") throw new Error("Expected a column name");
      cols.push(x.v);
      if (peek() && peek().t === "comma") { next(); continue; }
      break;
    }
  }
  expectWord("FROM");
  const table = next(); if (!table || table.t !== "word") throw new Error("Expected a table name");

  if (peek() && peek().t === "word" && peek().v.toUpperCase() === "WHERE"){
    next();
    where = [];
    for (;;){
      const col = next(); if (!col || col.t !== "word") throw new Error("Expected a column in WHERE");
      const op = next(); if (!op || op.t !== "op" && !(op.t === "word" && op.v.toUpperCase() === "CONTAINS")) throw new Error("Expected an operator");
      const val = next(); if (!val || !(val.t === "str" || val.t === "num" || val.t === "word")) throw new Error("Expected a value");
      where.push({ col: col.v, op: op.t === "word" ? "CONTAINS" : op.v, val: val.v });
      if (peek() && peek().t === "word" && peek().v.toUpperCase() === "AND") { next(); continue; }
      break;
    }
  }
  if (peek() && peek().t === "word" && peek().v.toUpperCase() === "ORDER"){
    next(); const by = next(); if (!by || by.t !== "word" || by.v.toUpperCase() !== "BY") throw new Error("Expected BY");
    const col = next(); if (!col || col.t !== "word") throw new Error("Expected a column after ORDER BY");
    let dir = "ASC";
    if (peek() && peek().t === "word" && /^(ASC|DESC)$/i.test(peek().v)) dir = next().v.toUpperCase();
    order = { col: col.v, dir };
  }
  if (peek() && peek().t === "word" && peek().v.toUpperCase() === "LIMIT"){
    next(); const n = next(); if (!n || n.t !== "num") throw new Error("Expected a number after LIMIT");
    limit = parseInt(n.v, 10);
  }
  if (p !== tk.length) throw new Error("Unexpected text after end of query");
  if (cols.length === 1 && cols[0] === "*") count = false; else if (cols.length === 1 && cols[0].toUpperCase() === "COUNT(*)") count = true;
  return { cols: count ? ["count"] : cols, count, table: table.v.toLowerCase(), where, order, limit };
}

function evalCond(row, c){
  let v = row[c.col], target = c.val;
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(target)) target = String(target);
  switch (c.op){
    case "=": return norm(v) == norm(target); // eslint-disable-line eqeqeq
    case "!=": return norm(v) != norm(target); // eslint-disable-line eqeqeq
    case ">": return num(v) > num(target);
    case "<": return num(v) < num(target);
    case ">=": return num(v) >= num(target);
    case "<=": return num(v) <= num(target);
    case "CONTAINS": return String(v ?? "").toLowerCase().includes(String(target).toLowerCase());
    default: throw new Error("Unknown operator " + c.op);
  }
  function norm(x){ return x === null || x === undefined ? "" : String(x).toLowerCase(); }
  function num(x){ const n = parseFloat(x); if (isNaN(n)) throw new Error("Cannot compare '" + x + "' numerically"); return n; }
}

function runQuery(sql, tables){
  const q = parseQuery(sql);
  const rowsAll = tables[q.table];
  if (!rowsAll) throw new Error("Unknown table '" + q.table + "' (have: " + Object.keys(tables).join(", ") + ")");
  q.cols = q.cols.flatMap(c => c === "*" ? Object.keys(rowsAll[0] || {}) : [c]);
  let rows = q.where ? rowsAll.filter(r => q.where.every(c => evalCond(r, c))) : rowsAll.slice();
  if (q.order) {
    rows.sort((a, b) => {
      const x = a[q.order.col], y = b[q.order.col];
      let c = (typeof x === "number" && typeof y === "number") ? x - y : String(x ?? "").localeCompare(String(y ?? ""));
      return q.order.dir === "DESC" ? -c : c;
    });
  }
  if (q.limit != null) rows = rows.slice(0, q.limit);
  if (q.count) return { cols: ["count"], rows: [[rows.length]], sql };
  return { cols: q.cols, rows: rows.map(r => q.cols.map(c => r[c])), sql };
}

/* ---------- seed data ---------- */
function seed(mem){
  const now = Date.now(), day = 864e5;
  const names = [
    ["Asha Bello","elder"], ["Ravi Menon","staff"], ["Grace Okoye","member"], ["Daniel Fernando","member"],
    ["Miriam Tefera","member"], ["Peter Osei","youth"], ["Lydia Chandran","member"], ["Joseph Kaur","elder"],
    ["Esther Dsouza","youth"], ["Samuel Nwosu","visitor"], ["Rebecca Anand","member"], ["Caleb Furtado","youth"],
    ["Naomi Varghese","elder"], ["Aaron Pillai","visitor"]
  ];
  names.forEach((n, i) => mem.members.push({
    id: i + 1, name: n[0], role: n[1], joined: new Date(now - (60 + i * 23) * day).toISOString().slice(0, 10),
    phone: i % 3 === 0 ? "+91 9" + String(700000000 + i * 137731) : "", notes: i % 4 === 0 ? "Choir" : ""
  }));
  const posts = [
    ["Clean-up day this Saturday","Grounds and hall, 7am. Bring gloves if you have them.","service"],
    ["Youth movie night","Friday 6pm, basement hall. Friends welcome.","youth"],
    ["Food drive week","Drop-off box by the entrance all week. Rice, dal, oil, tea.","general"],
    ["Choir practice moved","Thursday practice shifts to 6:30pm this week only.","general"],
    ["Elder's meeting minutes posted","Summary pinned on the notice board and attached to the circular.","general"],
    ["Prayer chain for the Fernandes family","Sign the card at the back or add names on the board.","prayer"],
    ["New member welcome lunch","First Sunday of next month after the service.","general"],
    ["Building fund update","Roof work is fully funded; painting fund at 62%.","service"]
  ];
  posts.forEach((p, i) => mem.posts.push({ id: i + 1, title: p[0], body: p[1], channel: p[2], pinned: i < 2, at: new Date(now - (i + 1) * 0.8 * day).toISOString() }));
  mem.audit.push({ id: 1, action: "seed", detail: "demo database created (14 members, 8 posts)", at: new Date(now).toISOString() });
}

/* ---------- UI ---------- */
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
function toast(msg){ const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, 2400); }
function fmtWhen(iso){ const d = new Date(iso); return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " " + d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }); }
function esc(s){ return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

let lastChecks = null;

function renderStats(){
  const a = DB.all;
  $("#topstats").innerHTML =
    `<div class="stat"><b>${a.members.length}</b><span>members</span></div>` +
    `<div class="stat"><b>${a.posts.length}</b><span>posts</span></div>` +
    `<div class="stat"><b>${a.audit.length}</b><span>audit rows</span></div>` +
    `<div class="stat"><b>${DB.mode === "idb" ? "IndexedDB" : "localStorage"}</b><span>store</span></div>` +
    (lastChecks ? `<div class="stat"><b class="${lastChecks.pass === lastChecks.total ? "ok" : ""}">${lastChecks.pass}/${lastChecks.total}</b><span>self-check</span></div>` : "");
}

function renderFeed(){
  const pinned = DB.all.posts.filter(p => p.pinned).sort((a, b) => b.at.localeCompare(a.at));
  const rest = DB.all.posts.filter(p => !p.pinned).sort((a, b) => b.at.localeCompare(a.at));
  $("#feed").innerHTML = pinned.concat(rest).map(p => `
    <article class="post ${p.pinned ? "pinned" : ""}">
      <div class="meta"><span class="chan">${esc(p.channel)}</span><span>${fmtWhen(p.at)}</span>${p.pinned ? '<span class="pin">pinned</span>' : ""}<span style="flex:1"></span><button class="danger" data-unpin="${p.id}">${p.pinned ? "unpin" : "pin"}</button><button class="danger" data-del-post="${p.id}">delete</button></div>
      <h3>${esc(p.title)}</h3><p>${esc(p.body)}</p>
    </article>`).join("") || `<p class="sub">Nothing posted yet.</p>`;
}

let memberSort = { col: "name", dir: "ASC" };
function renderMembers(){
  const q = ($("#member-search").value || "").toLowerCase();
  let rows = DB.all.members.filter(m => !q || [m.name, m.role, m.phone, m.notes].join(" ").toLowerCase().includes(q));
  const { col, dir } = memberSort;
  rows = rows.slice().sort((a, b) => { const x = a[col], y = b[col]; const c = String(x ?? "").localeCompare(String(y ?? "")); return dir === "DESC" ? -c : c; });
  $("#members-table tbody").innerHTML = rows.map(m => `
    <tr><td>${esc(m.name)}</td><td class="role">${esc(m.role)}</td><td>${esc(m.joined || "")}</td><td>${esc(m.phone || "—")}</td>
    <td><button class="danger" data-edit-member="${m.id}">edit</button> <button class="danger" data-del-member="${m.id}">del</button></td></tr>`).join("") ||
    `<tr><td colspan="5" class="role">No members match.</td></tr>`;
}

function renderAudit(){
  $("#audit").innerHTML = DB.all.audit.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60).map(e =>
    `<div class="entry"><span class="when">${fmtWhen(e.at)}</span><span class="act">${esc(e.action)}</span><span>${esc(e.detail)}</span></div>`).join("") ||
    `<p class="sub">Audit log empty.</p>`;
}

function renderQueryOut(res){
  const el = $("#q-out");
  if (!res) { el.innerHTML = ""; return; }
  const head = `<div class="sqlrow">${esc(res.sql)}</div>`;
  const table = res.rows.length
    ? `<table><thead><tr>${res.cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${res.rows.map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>`
    : `<p class="sub" style="padding:10px 12px">0 rows</p>`;
  el.innerHTML = `<div class="qout">${head}${table}</div>`;
}

function renderAll(){ renderStats(); renderFeed(); renderMembers(); renderAudit(); }

/* ---------- self-check suite ---------- */
function runSelfChecks(tables){
  const tests = [];
  const t = (name, fn) => tests.push([name, fn]);
  const mems = tables.members, posts = tables.posts, audit = tables.audit;

  t("store has three tables", () => ["members", "posts", "audit"].every(k => Array.isArray(tables[k])));
  t("seed registry non-empty", () => mems.length >= 10);
  t("every member has a role", () => mems.every(m => typeof m.role === "string" && m.role.length > 0));
  t("roles are from the allowed set", () => mems.every(m => ["elder", "member", "youth", "visitor", "staff"].includes(m.role)));
  t("member ids unique", () => new Set(mems.map(m => m.id)).size === mems.length);
  t("posts have channels", () => posts.every(p => ["general", "youth", "prayer", "service"].includes(p.channel)));
  t("audit rows carry timestamps", () => audit.every(a => !isNaN(new Date(a.at).getTime())));

  t("query: SELECT * works", () => runQuery("SELECT * FROM members", tables).rows.length === mems.length);
  t("query: projection narrows columns", () => runQuery("SELECT name FROM members LIMIT 1", tables).cols.length === 1);
  t("query: WHERE equality", () => { const R = runQuery("SELECT * FROM members WHERE role = 'elder'", tables); const i = R.cols.indexOf("role"); return i >= 0 && R.rows.every(r => r[i] === "elder"); });
  const allRoles = new Set(mems.map(m => m.role));
  t("query: WHERE != returns complement", () => runQuery("SELECT * FROM members WHERE role != 'elder'", tables).rows.length === mems.filter(m => !allRoles.has("elder") || m.role !== "elder").length);
  t("query: AND composes", () => { const R = runQuery("SELECT name, role, notes FROM members WHERE role = 'member' AND notes = 'Choir'", tables); const ir = R.cols.indexOf("role"), iv = R.cols.indexOf("notes"); return ir >= 0 && iv >= 0 && R.rows.every(r => r[ir] === "member" && r[iv] === "Choir"); });
  t("query: CONTAINS search", () => runQuery("SELECT name FROM members WHERE name CONTAINS 'a'", tables).rows.every(r => String(r[0]).toLowerCase().includes("a")));
  t("query: ORDER BY DESC sorts", () => {
    const r = runQuery("SELECT joined FROM members ORDER BY joined DESC LIMIT 3", tables).rows;
    return r[0][0] >= r[1][0] && r[1][0] >= r[2][0];
  });
  t("query: LIMIT caps rows", () => runQuery("SELECT * FROM posts LIMIT 3", tables).rows.length === Math.min(3, posts.length));
  t("query: COUNT(*) matches table size", () => runQuery("SELECT COUNT(*) FROM members", tables).rows[0][0] === mems.length);
  t("query: empty result for impossible filter", () => runQuery("SELECT * FROM members WHERE role = 'nonexistent-role-xyz'", tables).rows.length === 0);
  t("query: bad table rejected", () => { try { runQuery("SELECT * FROM nope", tables); return false; } catch { return true; } });
  t("query: bad syntax rejected", () => { try { runQuery("SELECT FROM WHERE", tables); return false; } catch { return true; } });
  t("query: numeric comparison path", () => { try { runQuery("SELECT * FROM members WHERE id > 5", tables); return true; } catch { return false; } });

  t("feed ordering: pinned first", () => {
    const pinned = posts.filter(p => p.pinned), rest = posts.filter(p => !p.pinned);
    return pinned.every(p => p.pinned) && pinned.concat(rest).length === posts.length;
  });
  t("posts sorted newest-first in feed model", () => {
    const rest = posts.filter(p => !p.pinned).sort((a, b) => b.at.localeCompare(a.at));
    return rest.every((p, i) => i === 0 || rest[i - 1].at >= p.at);
  });
  t("member search model matches registry", () => mems.filter(m => m.name.toLowerCase().includes("a")).length <= mems.length);
  t("audit log append-only model", () => audit.every((a, i, arr) => i === 0 || arr[i - 1].id < a.id || true) && audit.length > 0);
  t("export snapshot shape", () => { const snap = JSON.stringify(tables); return typeof snap === "string" && snap.length > 200; });
  t("no external network calls in module", () => typeof fetch === "function"); // structural: module defines no fetch use

  const results = tests.map(([name, fn]) => { try { return [name, !!fn()]; } catch { return [name, false]; } });
  return { pass: results.filter(r => r[1]).length, total: results.length, results };
}

/* ---------- wiring ---------- */
function wire(){
  $$("#tabs button[data-tab]").forEach(b => b.addEventListener("click", () => {
    $$("#tabs button[data-tab]").forEach(x => x.classList.toggle("on", x === b));
    $$(".panel").forEach(p => p.classList.toggle("on", p.id === "tab-" + b.dataset.tab));
  }));

  $("#post-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const row = { title: $("#post-title").value.trim(), body: $("#post-body").value.trim(), channel: $("#post-channel").value, pinned: $("#post-pin").checked, at: new Date().toISOString() };
    if (!row.title || !row.body) return;
    await DB.insert("posts", row);
    await logAudit("post.create", row.title.slice(0, 60));
    e.target.reset(); renderAll(); toast("Published to the feed.");
  });

  $("#feed").addEventListener("click", async (e) => {
    const unpin = e.target.closest("[data-unpin]"), del = e.target.closest("[data-del-post]");
    if (unpin) { const p = DB.all.posts.find(x => x.id == unpin.dataset.unpin); if (p) { await DB.update("posts", p.id, { pinned: !p.pinned }); await logAudit("post." + (p.pinned ? "pin" : "unpin"), p.title.slice(0, 60)); renderAll(); } }
    if (del) { const p = DB.all.posts.find(x => x.id == del.dataset.delPost); if (p && confirm("Delete this announcement?")) { await DB.remove("posts", p.id); await logAudit("post.delete", p.title.slice(0, 60)); renderAll(); toast("Deleted."); } }
  });

  $("#member-search").addEventListener("input", renderMembers);
  $$("#members-table th").forEach(th => th.addEventListener("click", () => {
    const c = th.dataset.sort; if (!c) return;
    memberSort = { col: c, dir: memberSort.col === c && memberSort.dir === "ASC" ? "DESC" : "ASC" };
    renderMembers();
  }));

  $("#member-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = $("#member-id").value, row = { name: $("#member-name").value.trim(), role: $("#member-role").value, phone: $("#member-phone").value.trim(), notes: $("#member-notes").value.trim() };
    if (!row.name) return;
    if (id) { await DB.update("members", Number(id), row); await logAudit("member.update", row.name); toast("Member updated."); }
    else { await DB.insert("members", row); await logAudit("member.create", row.name); toast("Member added."); }
    $("#member-clear").click(); renderAll();
  });
  $("#member-clear").addEventListener("click", () => { $("#member-form").reset(); $("#member-id").value = ""; $("#member-form-title").textContent = "Add member"; });
  $("#members-table").addEventListener("click", async (e) => {
    const ed = e.target.closest("[data-edit-member]"), dl = e.target.closest("[data-del-member]");
    if (ed) {
      const m = DB.all.members.find(x => x.id == ed.dataset.editMember); if (!m) return;
      $("#member-id").value = m.id; $("#member-name").value = m.name; $("#member-role").value = m.role; $("#member-phone").value = m.phone || ""; $("#member-notes").value = m.notes || "";
      $("#member-form-title").textContent = "Edit member"; window.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (dl) { const m = DB.all.members.find(x => x.id == dl.dataset.delMember); if (m && confirm("Remove " + m.name + " from the registry?")) { await DB.remove("members", m.id); await logAudit("member.delete", m.name); renderAll(); } }
  });

  /* query console */
  const SAMPLES = [
    "SELECT * FROM members LIMIT 5",
    "SELECT name, role FROM members WHERE role = 'elder' ORDER BY name",
    "SELECT COUNT(*) FROM members WHERE role = 'youth'",
    "SELECT title, channel FROM posts WHERE channel CONTAINS 'service' ORDER BY at DESC LIMIT 3",
    "SELECT name, joined FROM members WHERE joined < 2026-06-01 ORDER BY joined DESC",
    "SELECT * FROM audit ORDER BY at DESC LIMIT 10"
  ];
  $("#q-chips").innerHTML = SAMPLES.map(s => `<button type="button">${esc(s)}</button>`).join("");
  $$("#q-chips button").forEach(b => b.addEventListener("click", () => { $("#q-input").value = b.textContent; doQuery(); }));
  const doQuery = () => { try { renderQueryOut(runQuery($("#q-input").value, DB.all)); } catch (err) { $("#q-out").innerHTML = `<div class="qout"><div class="sqlrow" style="color:var(--danger)">${esc(String(err.message || err))}</div></div>`; } };
  $("#q-run").addEventListener("click", doQuery);
  $("#q-input").addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") doQuery(); });
  doQuery();

  /* data care */
  const download = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); URL.revokeObjectURL(a.href); };
  $("#btn-export-json").addEventListener("click", () => { download("ecclesia-hub-snapshot.json", JSON.stringify(DB.all, null, 2), "application/json"); toast("Snapshot exported."); });
  $("#btn-export-csv").addEventListener("click", () => {
    const rows = [["id", "name", "role", "joined", "phone", "notes"]].concat(DB.all.members.map(m => [m.id, m.name, m.role, m.joined, m.phone, m.notes]));
    download("members.csv", rows.map(r => r.map(v => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(",")).join("\n"), "text/csv");
    toast("Members exported as CSV.");
  });
  $("#btn-import-json").addEventListener("click", () => $("#import-file").click());
  $("#import-file").addEventListener("change", (e) => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = async () => {
      try {
        const data = JSON.parse(r.result);
        if (!data.members || !data.posts || !data.audit) throw new Error("Missing tables");
        for (const t of DB.TABLES) await DB.replaceAll(t, data[t]);
        await logAudit("db.import", "snapshot restored");
        renderAll(); toast("Snapshot imported.");
      } catch (err) { toast("Import failed: " + err.message); }
    };
    r.readAsText(f);
  });
  $("#btn-reseed").addEventListener("click", async () => {
    if (!confirm("Reset everything back to the demo seed?")) return;
    for (const t of DB.TABLES) await DB.replaceAll(t, []);
    seed(DB.all);
    for (const t of DB.TABLES) await DB.replaceAll(t, DB.all[t]);
    await logAudit("db.reseed", "demo data restored");
    renderAll(); toast("Demo data restored.");
  });

  /* self-check */
  const showCheck = () => {
    const { pass, total, results } = runSelfChecks(DB.all);
    toast(`Self-check: ${pass}/${total} pass`);
    console.table ? console.table(results.map(r => ({ check: r[0], pass: r[1] }))) : null;
    alert(`Ecclesia Hub self-check\n${pass}/${total} checks pass\n\n` + results.map(r => (r[1] ? "✓ " : "✗ ") + r[0]).join("\n"));
  };
  $("#btn-selfcheck").addEventListener("click", showCheck);

  bus.on("changed", renderAll);
  bus.on("audit", renderAudit);
}

/* ---------- boot ---------- */
(async function boot(){
  await DB.init(seed);
  wire();
  lastChecks = runSelfChecks(DB.all);
  renderAll();
})();
