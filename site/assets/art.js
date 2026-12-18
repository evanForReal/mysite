import { pickArtwork, artUrl, washFor, INK_MARK, credit } from "./art-core.js";
import { ARTWORKS, FILES } from "./art-data.js";
import { icons } from "./icons.js";

const base = document.documentElement.dataset.base || "./";
const byId = Object.fromEntries(ARTWORKS.map((a) => [a.id, a]));
const KEY = "bookmarked-art";
const marks = () => new Set(JSON.parse(localStorage.getItem(KEY) || "[]"));
const setMark = (id, on) => { const s = marks(); on ? s.add(id) : s.delete(id); localStorage.setItem(KEY, JSON.stringify([...s])); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

function bookmarkToggle(a) {
  const on = marks().has(a.id);
  const label = document.createElement("label");
  label.className = "art-bookmark";
  label.innerHTML = `<input type="checkbox" ${on ? "checked" : ""} aria-label="bookmark ${esc(a.title)}"><span>${on ? "bookmarked" : "bookmark"}</span>`;
  const input = label.querySelector("input");
  input.addEventListener("click", (e) => e.stopPropagation());
  input.addEventListener("change", () => { setMark(a.id, input.checked); label.querySelector("span").textContent = input.checked ? "bookmarked" : "bookmark"; });
  return label;
}

let dialog;
function openLightbox(a) {
  dialog?.remove();
  dialog = document.createElement("dialog");
  dialog.className = "lightbox";
  dialog.setAttribute("aria-label", `${a.title} by ${a.artist}`);
  dialog.innerHTML = `<button class="lightbox-close" aria-label="close">${icons.close}</button>
<img src="${artUrl(a, FILES, base, 2400)}" alt="${esc(a.title)} by ${esc(a.artist)}">
<div class="lightbox-caption"><div class="art-title">${esc(a.title)}</div><div class="art-meta">${esc(credit(a))}</div></div>
<div class="lightbox-row"></div>`;
  dialog.querySelector(".lightbox-row").append(bookmarkToggle(a));
  dialog.querySelector(".lightbox-close").onclick = () => dialog.close();
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

function mount(el) {
  const variant = el.dataset.variant || "panel";
  let seed = el.dataset.seed || "";
  if (seed === "today") seed = `home-${todayISO()}`;
  const a = byId[el.dataset.id] || pickArtwork(ARTWORKS, seed, el.dataset.categories?.split(","));
  const alt = `${a.title} by ${a.artist}`;
  el.innerHTML = "";
  const img = new Image();
  img.className = "art-img";
  img.alt = alt;
  img.decoding = "async";
  if (variant !== "hero") img.loading = "lazy";
  img.src = artUrl(a, FILES, base, variant === "raw" ? 800 : 1600);
  img.onerror = () => {
    const fb = document.createElement("div");
    fb.className = "art-fallback";
    fb.style.background = washFor(seed || a.id, a);
    fb.innerHTML = INK_MARK;
    img.replaceWith(fb);
  };
  if (variant === "raw") { el.append(img); return; }
  const tap = document.createElement("button");
  tap.className = "art-tap";
  tap.setAttribute("aria-label", `view ${a.title} full screen`);
  tap.append(img);
  tap.onclick = () => openLightbox(a);
  const scrim = Object.assign(document.createElement("div"), { className: "art-scrim" });
  el.append(tap, scrim);
  if (variant === "panel") el.append(bookmarkToggle(a));
  const cr = document.createElement("div");
  cr.className = "art-credit";
  cr.innerHTML = `<div class="art-title">${esc(a.title)}</div><div class="art-meta">${esc(credit(a))}</div>`;
  (el.dataset.creditTarget ? document.querySelector(el.dataset.creditTarget) : el).append(cr);
}

document.querySelectorAll("[data-art]").forEach(mount);

const grid = document.querySelector("[data-bookmark-grid]");
if (grid) {
  const ids = [...marks()].filter((id) => byId[id]);
  if (!ids.length) grid.outerHTML = `<div class="empty"><h2>no art kept yet</h2><p>open any painting and tick bookmark.</p></div>`;
  else for (const id of ids) {
    const d = document.createElement("div");
    d.className = "art";
    d.dataset.art = "";
    d.dataset.id = id;
    grid.append(d);
    mount(d);
  }
}
