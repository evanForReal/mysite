// one markdown pipeline for the site build (node) and the studio preview (browser, via import map).
import { Marked } from "marked";
import markedFootnote from "marked-footnote";
import markedKatex from "marked-katex-extension";

const md = new Marked({ gfm: true });
md.use(markedFootnote({ description: "notes", refMarkers: true }));
md.use(markedKatex({ throwOnError: false, nonStandard: true }));

// front matter: a leading block of `key: value` lines fenced by ---.
// lists are written `tags: [a, b]`. kept deliberately small; no yaml dependency.
export function parse(src) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(src);
  const meta = {};
  let body = src;
  if (m) {
    body = src.slice(m[0].length);
    for (const line of m[1].split(/\r?\n/)) {
      const i = line.indexOf(":");
      if (i < 0) continue;
      const k = line.slice(0, i).trim();
      let v = line.slice(i + 1).trim();
      if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(",").map((s) => s.trim()).filter(Boolean);
      else if (v === "true" || v === "false") v = v === "true";
      else v = v.replace(/^["']|["']$/g, "");
      meta[k] = v;
    }
  }
  return { meta, body };
}

export function serialize(meta, body) {
  const lines = Object.entries(meta)
    .filter(([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length))
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.join(", ")}]` : v}`);
  return `---\n${lines.join("\n")}\n---\n\n${body.trim()}\n`;
}

export function render(body) {
  return md.parse(body);
}

export function slugify(s) {
  return String(s).toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 80) || "untitled";
}

export function readingMinutes(body) {
  return Math.max(1, Math.round(body.split(/\s+/).length / 230));
}
