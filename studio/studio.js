// studio: local-first. metadata is one json blob in localStorage; audio bytes live in indexeddb and are
// read only when a note is opened (never to render a list). every record carries `author` from day one.
import { render, serialize, slugify } from "./shared/render.mjs";
import { icons } from "./shared/icons.mjs";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const fmtTime = (ts) => new Date(ts).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).toLowerCase();
const fmtSec = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const splitTags = (s) => [...new Set(String(s).split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))];

// ---------- state ----------
const KEY = "studio-v1";
const blank = () => {
  const ws = { id: uid(), name: "first post", created: Date.now() };
  return { v: 1, current: ws.id, workspaces: [ws], notes: [], drafts: [], comments: [], settings: { author: "me", repo: "evanForReal/mysite", branch: "main", token: "" } };
};
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || blank(); } catch { S = blank(); }
let saveTimer;
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { localStorage.setItem(KEY, JSON.stringify(S)); status("saved"); }, 250); };
const ws = () => S.workspaces.find((w) => w.id === S.current) || S.workspaces[0];
function draft() {
  let d = S.drafts.find((d) => d.workspaceId === ws().id);
  if (!d) { d = { id: uid(), workspaceId: ws().id, title: "", kind: "post", summary: "", tags: [], body: "", author: S.settings.author, updated: Date.now() }; S.drafts.push(d); }
  return d;
}

// ---------- audio blobs ----------
let dbp;
const db = () => (dbp ??= new Promise((res, rej) => { const r = indexedDB.open("studio-audio", 1); r.onupgradeneeded = () => r.result.createObjectStore("audio"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
const putAudio = async (id, blob) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction("audio", "readwrite"); t.objectStore("audio").put(blob, id); t.oncomplete = res; t.onerror = () => rej(t.error); }); };
const getAudio = async (id) => { const d = await db(); return new Promise((res) => { const r = d.transaction("audio").objectStore("audio").get(id); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }); };
const delAudio = async (id) => { const d = await db(); d.transaction("audio", "readwrite").objectStore("audio").delete(id); };

// ---------- executive bullets (heuristic; editable) ----------
const FILLER = /\b(um+|uh+|like|you know|i mean|basically|actually|sort of|kind of|so yeah|right\?)\b[,]?\s*/gi;
function suggestBullets(text, n = 3) {
  const sentences = text.replace(FILLER, "").split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 4);
  if (!sentences.length) return text.trim() ? [clip(text.replace(FILLER, ""))] : [];
  const freq = {};
  for (const w of text.toLowerCase().match(/[a-z][a-z'-]{3,}/g) || []) freq[w] = (freq[w] || 0) + 1;
  const scored = sentences.map((s, i) => ({ s, i, score: (s.toLowerCase().match(/[a-z][a-z'-]{3,}/g) || []).reduce((a, w) => a + (freq[w] > 1 ? freq[w] : 0), 0) / Math.sqrt(s.split(/\s+/).length) }));
  return scored.sort((a, b) => b.score - a.score).slice(0, n).sort((a, b) => a.i - b.i).map((x) => clip(x.s));
}
function clip(s, words = 16) {
  const w = s.replace(/[.!?]+$/, "").replace(/^(so|and|but|okay|ok|well|yeah)[,]?\s+/i, "").split(/\s+/);
  const out = w.slice(0, words).join(" ");
  return (out.charAt(0).toUpperCase() + out.slice(1)) + (w.length > words ? "…" : "");
}

// ---------- ui: chrome ----------
for (const [id, ic] of [["libBtn", "search"], ["setBtn", "menu"], ["sheetClose", "close"], ["recBtn", "mic"]]) $(id).innerHTML = icons[ic];
$("libBtn").setAttribute("aria-label", "library");
let statusTimer;
function status(msg) { $("dStatus").textContent = msg; clearTimeout(statusTimer); statusTimer = setTimeout(() => ($("dStatus").textContent = ""), 2400); }

function showPane(id) {
  document.querySelectorAll(".pane").forEach((p) => p.classList.toggle("active", p.id === id));
  document.querySelectorAll(".st-nav button").forEach((b) => (b.getAttribute("data-pane") === id ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
}
document.querySelectorAll(".st-nav button").forEach((b) => (b.onclick = () => showPane(b.dataset.pane)));
showPane("paneDraft");

// ---------- sheet: drag-to-dismiss on touch, dialog on laptop ----------
let sheetOnClose = null;
function openSheet(title, html, onReady, onClose) {
  $("sheetTitle").textContent = title;
  $("sheetBody").innerHTML = html;
  $("sheetOverlay").hidden = false;
  sheetOnClose = onClose || null;
  requestAnimationFrame(() => requestAnimationFrame(() => $("sheet").classList.add("open")));
  document.body.style.overflow = "hidden";
  onReady?.($("sheetBody"));
  setTimeout(() => $("sheetBody").querySelector("input,textarea,button")?.focus({ preventScroll: true }), 60);
}
function closeSheet() {
  const sh = $("sheet");
  sh.classList.remove("open");
  sh.style.transform = "";
  document.body.style.overflow = "";
  const cb = sheetOnClose; sheetOnClose = null;
  cb?.();
  setTimeout(() => { if (!sh.classList.contains("open")) $("sheetOverlay").hidden = true; }, 320);
}
$("sheetClose").onclick = closeSheet;
$("sheetOverlay").addEventListener("click", (e) => { if (e.target === $("sheetOverlay")) closeSheet(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("sheetOverlay").hidden) closeSheet(); });
(() => {
  const h = $("sheetHandle"), sh = $("sheet");
  let y0, t0, dy = 0, last = [];
  h.addEventListener("pointerdown", (e) => { y0 = e.clientY; t0 = e.timeStamp; dy = 0; last = [[e.clientY, e.timeStamp]]; sh.classList.add("dragging"); h.setPointerCapture(e.pointerId); });
  h.addEventListener("pointermove", (e) => {
    if (y0 == null) return;
    dy = e.clientY - y0;
    const shown = dy < 0 ? dy * 0.04 : dy; // stiff above, yielding below
    sh.style.transform = `translateY(${shown}px)`;
    last.push([e.clientY, e.timeStamp]); if (last.length > 5) last.shift();
  });
  h.addEventListener("pointerup", () => {
    if (y0 == null) return;
    const [a, b] = [last[0], last[last.length - 1]];
    const v = b[1] > a[1] ? ((b[0] - a[0]) / (b[1] - a[1])) * 1000 : 0;
    sh.classList.remove("dragging");
    y0 = null;
    if (v > 700 || dy > sh.offsetHeight * 0.35) closeSheet();
    else sh.style.transform = "";
  });
})();

// ---------- workspaces ----------
function renderWs() { $("wsName").textContent = ws().name || "untitled"; }
$("wsSwitch").onclick = () => {
  const list = S.workspaces
    .map((w) => `<button class="ws-item" data-id="${w.id}" aria-current="${w.id === S.current}">${icons.folder}<span class="user-text">${esc(w.name)}</span><small>${S.notes.filter((n) => n.workspaceId === w.id).length} notes</small></button>`)
    .join("");
  openSheet("workspaces", `${list}<label>new workspace<input class="field" id="wsNew" placeholder="name"></label><div class="sheet-row"><button class="pill" id="wsRename">rename current</button><button class="primary-btn" id="wsCreate">create</button></div>`, (b) => {
    b.querySelectorAll(".ws-item").forEach((el) => (el.onclick = () => { S.current = el.dataset.id; save(); closeSheet(); renderAll(); }));
    b.querySelector("#wsCreate").onclick = () => {
      const name = b.querySelector("#wsNew").value.trim(); if (!name) return b.querySelector("#wsNew").focus();
      const w = { id: uid(), name, created: Date.now() }; S.workspaces.push(w); S.current = w.id; save(); closeSheet(); renderAll();
    };
    b.querySelector("#wsRename").onclick = () => {
      const name = b.querySelector("#wsNew").value.trim(); if (!name) return b.querySelector("#wsNew").focus();
      ws().name = name; save(); closeSheet(); renderWs();
    };
  });
};

// ---------- notes ----------
function noteCard(n, { library = false } = {}) {
  const li = document.createElement("li");
  li.className = "note" + (library ? " lib-item" : "");
  const wsName = S.workspaces.find((w) => w.id === n.workspaceId)?.name;
  li.innerHTML = `<div class="note-head">${n.kind === "voice" ? icons.mic : icons.doc}<button class="note-label user-text">${esc(n.label || "untitled note")}</button><span class="note-time">${fmtTime(n.created)}${n.duration ? " · " + fmtSec(n.duration) : ""}</span></div>
${library ? `<div class="lib-snip user-text">${esc(n.transcript || "")}</div>` : ""}
<ul class="bullets">${(library ? [] : n.bullets).map((b, i) => `<li class="bullet" draggable="true" data-i="${i}">${icons.grip}<span class="bullet-text user-text">${esc(b)}</span><button class="send" aria-label="insert into draft" title="insert into draft">${icons.arrow}</button></li>`).join("")}</ul>
${n.tags.length || library ? `<div class="chips">${library && wsName ? `<span class="chip ws-chip">${esc(wsName)}</span>` : ""}${n.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join("")}</div>` : ""}`;
  li.querySelector(".note-label").onclick = () => noteDetail(n);
  if (library) li.querySelector(".note-head").onclick = () => noteDetail(n);
  li.querySelectorAll(".bullet").forEach((el) => {
    const text = n.bullets[+el.dataset.i];
    el.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", `- ${text}\n`); e.dataTransfer.effectAllowed = "copy"; });
    el.querySelector(".send").onclick = () => insertIntoDraft(`- ${text}\n`);
  });
  return li;
}
function renderNotes() {
  const list = $("noteList");
  const notes = S.notes.filter((n) => n.workspaceId === ws().id).sort((a, b) => b.created - a.created);
  list.innerHTML = notes.length ? "" : `<li class="empty-mini"><b>quiet so far</b>record a thought. it lands here as short bullets.</li>`;
  notes.forEach((n) => list.append(noteCard(n)));
}

function noteDetail(n) {
  openSheet(
    n.kind === "voice" ? "voice note" : "note",
    `<label>label<input class="field" id="nLabel" value="${esc(n.label)}" placeholder="a few words"></label>
${n.kind === "voice" ? `<audio class="note-detail-audio" id="nAudio" controls preload="none"></audio>
<div class="sheet-row left"><button class="pill" id="nMark">${icons.comment} mark this moment</button></div><ul class="marks" id="nMarks"></ul>` : ""}
<label>executive bullets, one per line<textarea class="field" id="nBullets" style="min-height:90px">${esc(n.bullets.join("\n"))}</textarea></label>
<div class="sheet-row left"><button class="text-btn" id="nSuggest">suggest from transcript</button></div>
<label>${n.kind === "voice" ? "transcript" : "text"}<textarea class="field" id="nText">${esc(n.transcript)}</textarea></label>
<label>tags<input class="field" id="nTags" value="${esc(n.tags.join(", "))}" placeholder="comma separated"></label>
<label>workspace<select class="field" id="nWs">${S.workspaces.map((w) => `<option value="${w.id}"${w.id === n.workspaceId ? " selected" : ""}>${esc(w.name)}</option>`).join("")}</select></label>
<div class="sheet-row"><button class="pill" id="nDelete">${icons.trash} delete</button><button class="primary-btn" id="nDone">done</button></div>`,
    (b) => {
      const audio = b.querySelector("#nAudio");
      if (audio && n.audioId) getAudio(n.audioId).then((blob) => { if (blob) audio.src = URL.createObjectURL(blob); });
      const drawMarks = () => {
        const ul = b.querySelector("#nMarks"); if (!ul) return;
        ul.innerHTML = (n.marks || []).sort((a, c) => a.t - c.t).map((m) => `<li><button data-t="${m.t}">${fmtSec(m.t)}</button><span class="user-text">${esc(m.text)}</span></li>`).join("");
        ul.querySelectorAll("button").forEach((x) => (x.onclick = () => { audio.currentTime = +x.dataset.t; audio.play(); }));
      };
      drawMarks();
      b.querySelector("#nMark")?.addEventListener("click", () => {
        const t = audio.currentTime || 0;
        const text = prompt(`note at ${fmtSec(t)}`);
        if (text?.trim()) { (n.marks ||= []).push({ id: uid(), t, text: text.trim(), author: S.settings.author, created: Date.now() }); save(); drawMarks(); }
      });
      b.querySelector("#nSuggest").onclick = () => { b.querySelector("#nBullets").value = suggestBullets(b.querySelector("#nText").value).join("\n"); };
      b.querySelector("#nDone").onclick = closeSheet;
      b.querySelector("#nDelete").onclick = () => {
        if (!confirm("delete this note?")) return;
        S.notes = S.notes.filter((x) => x.id !== n.id); if (n.audioId) delAudio(n.audioId);
        sheetOnClose = null; save(); closeSheet(); renderNotes();
      };
    },
    () => {
      const b = $("sheetBody");
      n.label = b.querySelector("#nLabel").value.trim();
      n.bullets = b.querySelector("#nBullets").value.split("\n").map((s) => s.replace(/^[-*•]\s*/, "").trim()).filter(Boolean);
      n.transcript = b.querySelector("#nText").value;
      n.tags = splitTags(b.querySelector("#nTags").value);
      n.workspaceId = b.querySelector("#nWs").value;
      save(); renderNotes();
    }
  );
}

$("textNoteBtn").onclick = () => {
  const n = { id: uid(), workspaceId: ws().id, kind: "text", label: "", transcript: "", bullets: [], tags: [], marks: [], author: S.settings.author, created: Date.now() };
  S.notes.push(n); save(); renderNotes(); noteDetail(n);
};

// ---------- recording + live transcription ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
async function startRec() {
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { status("microphone blocked"); $("recLive").textContent = "microphone permission is off for this site."; return; }
  const chunks = [];
  const mr = new MediaRecorder(stream);
  mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const r = { mr, stream, chunks, start: Date.now(), finalText: "", interim: "", recog: null, live: true };
  if (SR) {
    const recog = new SR();
    recog.continuous = true; recog.interimResults = true; recog.lang = navigator.language || "en-US";
    recog.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) r.finalText += e.results[i][0].transcript.trim() + ". ";
        else interim += e.results[i][0].transcript;
      }
      r.interim = interim; paintLive();
    };
    recog.onend = () => { if (r.live) try { recog.start(); } catch {} }; // engines stop on silence; keep listening
    try { recog.start(); r.recog = recog; } catch {}
  }
  mr.start(1000);
  rec = r;
  $("recBtn").classList.add("on"); $("recBtn").innerHTML = icons.stop; $("recBtn").setAttribute("aria-label", "stop recording");
  r.tick = setInterval(paintLive, 500);
  paintLive();
}
function paintLive() {
  if (!rec) return;
  const secs = (Date.now() - rec.start) / 1000;
  $("recLive").innerHTML = `<span class="t">recording ${fmtSec(secs)}</span><span class="user-text">${esc((rec.finalText + rec.interim).slice(-180) || (SR ? "listening…" : "no live transcription in this browser. type it after."))}</span>`;
}
async function stopRec() {
  const r = rec; rec = null; r.live = false;
  clearInterval(r.tick);
  try { r.recog?.stop(); } catch {}
  await new Promise((res) => { r.mr.onstop = res; r.mr.stop(); });
  r.stream.getTracks().forEach((t) => t.stop());
  $("recBtn").classList.remove("on"); $("recBtn").innerHTML = icons.mic; $("recBtn").setAttribute("aria-label", "record a voice note");
  $("recLive").textContent = "";
  const transcript = (r.finalText + r.interim).trim();
  const blob = new Blob(r.chunks, { type: r.mr.mimeType || "audio/webm" });
  const audioId = uid();
  await putAudio(audioId, blob);
  const n = {
    id: uid(), workspaceId: ws().id, kind: "voice",
    label: transcript ? clip(transcript, 5).replace(/…$/, "") : `voice note ${fmtTime(Date.now())}`,
    transcript, bullets: suggestBullets(transcript), tags: [], marks: [],
    audioId, duration: (Date.now() - r.start) / 1000, author: S.settings.author, created: Date.now(),
  };
  S.notes.push(n); save(); renderNotes();
  if (!transcript) noteDetail(n);
}
$("recBtn").onclick = () => (rec ? stopRec() : startRec());

// ---------- draft ----------
const body = $("dBody");
let caret = null;
body.addEventListener("blur", () => (caret = [body.selectionStart, body.selectionEnd]));
function insertIntoDraft(text) {
  const [s, e] = caret || [body.value.length, body.value.length];
  const before = body.value.slice(0, s);
  const pad = before && !before.endsWith("\n") ? "\n" : "";
  body.setRangeText(pad + text, s, e, "end");
  caret = [body.selectionStart, body.selectionStart];
  syncDraft(); status("inserted");
  if (matchMedia("(max-width: 999px)").matches) showPane("paneDraft");
}
body.addEventListener("dragover", () => body.classList.add("drop"));
body.addEventListener("dragleave", () => body.classList.remove("drop"));
body.addEventListener("drop", () => { body.classList.remove("drop"); setTimeout(syncDraft, 0); });

function syncDraft() {
  const d = draft();
  d.title = $("dTitle").value; d.kind = $("dKind").value; d.summary = $("dSummary").value;
  d.tags = splitTags($("dTags").value); d.body = body.value; d.updated = Date.now();
  save();
}
["dTitle", "dKind", "dSummary", "dTags", "dBody"].forEach((id) => $(id).addEventListener("input", syncDraft));
function renderDraft() {
  const d = draft();
  $("dTitle").value = d.title; $("dKind").value = d.kind; $("dSummary").value = d.summary; $("dTags").value = d.tags.join(", "); body.value = d.body;
  body.placeholder = d.kind === "script" ? "write it to be said aloud. short lines. [pause] cues welcome." : "start here. markdown, $math$, footnotes[^1].";
}
function setView(read) {
  $("tabWrite").setAttribute("aria-selected", !read); $("tabRead").setAttribute("aria-selected", read);
  body.hidden = read; $("dPreview").hidden = !read;
  if (read) $("dPreviewInner").innerHTML = (draft().title ? `<h1 style="font-size:1.6em;margin:0 0 .6em">${esc(draft().title)}</h1>` : "") + render(body.value || "*nothing yet.*");
}
$("tabWrite").onclick = () => setView(false);
$("tabRead").onclick = () => setView(true);

// ---------- comments anchored to a quote + offset ----------
function renderComments() {
  const list = $("commentList");
  const cs = S.comments.filter((c) => c.draftId === draft().id).sort((a, b) => a.resolved - b.resolved || a.at - b.at);
  list.innerHTML = cs.length ? "" : `<li class="empty-mini"><b>clean margins</b>select text in the draft, then comment on selection.</li>`;
  for (const c of cs) {
    const li = document.createElement("li");
    li.className = "comment" + (c.resolved ? " resolved" : "");
    li.innerHTML = `<button class="comment-quote user-text">“${esc(c.quote)}”</button><div class="comment-text user-text">${esc(c.text)}</div><div class="comment-foot"><span>${esc(c.author)} · ${fmtTime(c.created)}</span><button class="text-btn" data-a="resolve">${c.resolved ? "reopen" : "resolve"}</button><button class="text-btn" data-a="delete">delete</button></div>`;
    li.querySelector(".comment-quote").onclick = () => jumpTo(c);
    li.querySelector('[data-a="resolve"]').onclick = () => { c.resolved = !c.resolved; save(); renderComments(); };
    li.querySelector('[data-a="delete"]').onclick = () => { S.comments = S.comments.filter((x) => x.id !== c.id); save(); renderComments(); };
    list.append(li);
  }
}
function jumpTo(c) {
  setView(false); showPane("paneDraft");
  const v = body.value; let best = -1, dist = Infinity, i = v.indexOf(c.quote);
  while (i >= 0) { if (Math.abs(i - c.at) < dist) { best = i; dist = Math.abs(i - c.at); } i = v.indexOf(c.quote, i + 1); }
  if (best < 0) return status("that passage has changed");
  body.focus(); body.setSelectionRange(best, best + c.quote.length);
  const lines = v.slice(0, best).split("\n").length;
  body.scrollTop = Math.max(0, (lines - 3) * parseFloat(getComputedStyle(body).lineHeight));
}
$("commentBtn").onmousedown = (e) => e.preventDefault(); // keep the textarea selection
$("commentBtn").onclick = () => {
  if (!body.hidden && document.activeElement !== body && caret) body.setSelectionRange(...caret);
  const [s, e] = [body.selectionStart, body.selectionEnd];
  if (body.hidden || s === e) return status("select some text first");
  const quote = body.value.slice(s, e).slice(0, 280);
  openSheet("comment", `<div class="banner user-text">“${esc(quote)}”</div><label>comment<textarea class="field" id="cText" placeholder="what should change, or why"></textarea></label><div class="sheet-row"><button class="primary-btn" id="cSave">add</button></div>`, (b) => {
    b.querySelector("#cSave").onclick = () => {
      const text = b.querySelector("#cText").value.trim(); if (!text) return;
      S.comments.push({ id: uid(), draftId: draft().id, quote, at: s, text, author: S.settings.author, created: Date.now(), resolved: false });
      save(); closeSheet(); renderComments(); status("comment added");
    };
  });
};

// ---------- library: every note, every workspace ----------
$("libBtn").onclick = () => {
  const tags = [...new Set(S.notes.flatMap((n) => n.tags))].sort();
  const sel = new Set(); let wsSel = "";
  openSheet("library", `<div class="lib-search">${icons.search}<input id="lQ" type="search" placeholder="search labels, transcripts, bullets" aria-label="search"></div>
<div class="chips" id="lWs"><button class="chip" aria-pressed="true" data-ws="">all workspaces</button>${S.workspaces.map((w) => `<button class="chip" aria-pressed="false" data-ws="${w.id}">${esc(w.name)}</button>`).join("")}</div>
${tags.length ? `<div class="chips" id="lTags">${tags.map((t) => `<button class="chip" aria-pressed="false" data-t="${esc(t)}">${esc(t)}</button>`).join("")}</div>` : ""}
<ul class="lib-list" id="lList"></ul>`, (b) => {
    const draw = () => {
      const q = b.querySelector("#lQ").value.toLowerCase();
      const ns = S.notes.filter((n) => (!wsSel || n.workspaceId === wsSel) && [...sel].every((t) => n.tags.includes(t)) && (!q || [n.label, n.transcript, ...n.bullets].join(" ").toLowerCase().includes(q))).sort((a, c) => c.created - a.created);
      const ul = b.querySelector("#lList"); ul.innerHTML = ns.length ? "" : `<li class="empty-mini">no notes match.</li>`;
      ns.forEach((n) => ul.append(noteCard(n, { library: true })));
    };
    b.querySelector("#lQ").oninput = draw;
    b.querySelectorAll("#lWs .chip").forEach((c) => (c.onclick = () => { wsSel = c.dataset.ws; b.querySelectorAll("#lWs .chip").forEach((x) => x.setAttribute("aria-pressed", x === c)); draw(); }));
    b.querySelectorAll("#lTags .chip").forEach((c) => (c.onclick = () => { sel.has(c.dataset.t) ? sel.delete(c.dataset.t) : sel.add(c.dataset.t); c.setAttribute("aria-pressed", sel.has(c.dataset.t)); draw(); }));
    draw();
  });
};

// ---------- settings, backup ----------
$("setBtn").onclick = () => {
  const s = S.settings;
  openSheet("settings", `<label>your name on notes and comments<input class="field" id="sAuthor" value="${esc(s.author)}"></label>
<label>publish to repository<input class="field" id="sRepo" value="${esc(s.repo)}"></label>
<label>branch<input class="field" id="sBranch" value="${esc(s.branch)}"></label>
<label>github token (fine-grained, contents read/write on that repo only)<input class="field" id="sToken" type="password" value="${esc(s.token)}" autocomplete="off"></label>
<div class="banner">the token stays in this browser's storage and is sent only to api.github.com. everything else here (notes, audio, drafts) never leaves this device unless you publish or export.</div>
<div class="sheet-row left"><button class="pill" id="sExport">${icons.download} back up everything</button><label class="pill" style="flex-direction:row">${icons.upload} restore<input type="file" id="sImport" accept="application/json" hidden></label></div>`, (b) => {
    b.querySelector("#sExport").onclick = async () => {
      const audio = {};
      for (const n of S.notes) if (n.audioId) { const bl = await getAudio(n.audioId); if (bl) audio[n.audioId] = { type: bl.type, data: await blobToB64(bl) }; }
      download(`studio-backup-${today()}.json`, JSON.stringify({ ...S, settings: { ...S.settings, token: "" }, audio }), "application/json");
    };
    b.querySelector("#sImport").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const data = JSON.parse(await f.text());
      for (const [id, a] of Object.entries(data.audio || {})) await putAudio(id, b64ToBlob(a.data, a.type));
      delete data.audio; data.settings.token = S.settings.token;
      S = data; save(); closeSheet(); renderAll(); status("restored");
    };
  }, () => {
    const b = $("sheetBody");
    s.author = b.querySelector("#sAuthor").value.trim() || "me"; s.repo = b.querySelector("#sRepo").value.trim();
    s.branch = b.querySelector("#sBranch").value.trim() || "main"; s.token = b.querySelector("#sToken").value.trim();
    save();
  });
};
const blobToB64 = (bl) => new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(",")[1]); fr.readAsDataURL(bl); });
const b64ToBlob = (b64, type) => new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type });
function download(name, text, type = "text/markdown") {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove();
}

// ---------- export + publish ----------
function markdown(d, { asDraft = false } = {}) {
  return serialize({ title: d.title || "untitled", date: d.publishedDate || today(), summary: d.summary, tags: d.tags, kind: d.kind === "post" ? undefined : d.kind, draft: asDraft ? true : undefined }, d.body);
}
$("exportBtn").onclick = () => { const d = draft(); download(`${slugify(d.title)}.md`, markdown(d)); };
const utf8b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
$("publishBtn").onclick = async () => {
  const d = draft(), s = S.settings;
  if (!d.title.trim() || !d.body.trim()) return status("needs a title and a body");
  if (!s.token || !s.repo) { status("add a github token first"); return $("setBtn").click(); }
  d.publishedDate ||= today();
  const path = d.publishedPath || `posts/${d.publishedDate}-${slugify(d.title)}.md`;
  const api = `https://api.github.com/repos/${s.repo}/contents/${path}`;
  const h = { Authorization: `Bearer ${s.token}`, Accept: "application/vnd.github+json" };
  $("publishBtn").disabled = true; status("publishing…");
  try {
    const cur = await fetch(`${api}?ref=${encodeURIComponent(s.branch)}`, { headers: h });
    const sha = cur.ok ? (await cur.json()).sha : undefined;
    const res = await fetch(api, { method: "PUT", headers: h, body: JSON.stringify({ message: `${sha ? "update" : "publish"}: ${d.title}`, content: utf8b64(markdown(d)), branch: s.branch, sha }) });
    if (!res.ok) throw new Error((await res.json()).message || res.status);
    d.publishedPath = path; save();
    status("published. live in about a minute");
  } catch (e) {
    status(`publish failed: ${String(e.message).toLowerCase()}`);
  } finally { $("publishBtn").disabled = false; }
};

// ---------- boot ----------
function renderAll() { renderWs(); renderNotes(); renderDraft(); renderComments(); setView(false); }
renderAll();
