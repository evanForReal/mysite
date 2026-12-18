// static build: posts/*.md -> dist/. relative urls throughout, so it serves from /mysite/ or a custom domain.
import { readFile, writeFile, mkdir, readdir, cp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, render, slugify, readingMinutes } from "../shared/render.mjs";
import { icons } from "../shared/icons.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist");
const site = JSON.parse(await readFile(join(root, "site/site.json"), "utf8"));
const ARTWORKS = JSON.parse(await readFile(join(root, "site/artworks.json"), "utf8"));
const cache = join(root, ".art-cache");
const FILES = existsSync(join(cache, "manifest.json")) ? JSON.parse(await readFile(join(cache, "manifest.json"), "utf8")) : {};

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmtDate = (d) => (d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }) : "");

function page({ title, desc, rel, body, theme = "gallery", head = "", art = false }) {
  const paper = theme === "paper";
  return `<!doctype html>
<html lang="en" data-base="${rel}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta name="theme-color" content="${paper ? "#e4ddce" : "#15120f"}">
${paper ? `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&display=swap">` : ""}
<link rel="stylesheet" href="${rel}assets/site.css">
<link rel="alternate" type="application/atom+xml" title="${esc(site.name)}" href="${rel}feed.xml">
${head}${art ? `<script type="module" src="${rel}assets/art.js"></script>` : ""}
</head>
<body${paper ? ' class="paper"' : ""}>
<a class="skip" href="#main">skip to content</a>
${body}
</body>
</html>
`;
}

const foot = (rel) => `<footer class="site-foot"><span>${esc(site.footer || "")}</span><a href="${rel}feed.xml">feed</a></footer>`;
const back = (href, label) => `<a class="back-btn" href="${href}">${icons.back}${esc(label)}</a>`;

const metaLine = (p, rel, linkTags) =>
  `<div class="meta"><time datetime="${esc(p.date)}">${esc(fmtDate(p.date))}</time><span aria-hidden="true">·</span><span>${p.minutes} min read</span>${(p.tags || [])
    .map((t) => (linkTags ? `<a class="tag" href="${rel}tags/${slugify(t)}/">${esc(t)}</a>` : `<span class="tag">${esc(t)}</span>`))
    .join("")}</div>`;

const cardList = (posts, rel) =>
  posts.length
    ? `<ul class="cards">${posts
        .map((p) => `<li><a class="card" href="${rel}posts/${p.slug}/"><div class="card-title">${esc(p.title)}</div>${p.summary ? `<div class="card-summary">${esc(p.summary)}</div>` : ""}${metaLine(p, rel, false)}</a></li>`)
        .join("")}</ul>`
    : `<div class="empty"><h2>a blank page</h2><p>nothing written yet. start something.</p></div>`;

async function emit(path, html) {
  await mkdir(dirname(join(out, path)), { recursive: true });
  await writeFile(join(out, path), html);
}

// ---- collect posts ----
const posts = [];
const postDir = join(root, "posts");
for (const f of existsSync(postDir) ? (await readdir(postDir)).filter((f) => f.endsWith(".md")) : []) {
  const { meta, body } = parse(await readFile(join(postDir, f), "utf8"));
  if (meta.draft === true) continue;
  const slug = meta.slug || slugify(f.replace(/\.md$/, "").replace(/^\d{4}-\d{2}-\d{2}-/, ""));
  posts.push({
    ...meta,
    title: meta.title || slug,
    tags: Array.isArray(meta.tags) ? meta.tags : meta.tags ? [meta.tags] : [],
    slug,
    date: meta.date || "",
    body,
    minutes: readingMinutes(body),
  });
}
posts.sort((a, b) => (b.date || "").localeCompare(a.date || ""));

// ---- static assets ----
await rm(out, { recursive: true, force: true });
await mkdir(join(out, "assets"), { recursive: true });
await cp(join(root, "site/assets"), join(out, "assets"), { recursive: true });
await cp(join(root, "shared/art.mjs"), join(out, "assets/art-core.js"));
await cp(join(root, "shared/icons.mjs"), join(out, "assets/icons.js"));
await writeFile(join(out, "assets/art-data.js"), `export const ARTWORKS = ${JSON.stringify(ARTWORKS)};\nexport const FILES = ${JSON.stringify(FILES)};\n`);
await cp(join(root, "node_modules/katex/dist/katex.min.css"), join(out, "assets/katex/katex.min.css"));
await cp(join(root, "node_modules/katex/dist/fonts"), join(out, "assets/katex/fonts"), { recursive: true });
if (Object.keys(FILES).length) for (const f of Object.values(FILES)) await cp(join(cache, f), join(out, "artworks", f));
for (const d of ["resume", "media"]) if (existsSync(join(root, d))) await cp(join(root, d), join(out, d), { recursive: true });

// ---- home: gallery, today's painting, three orbs ----
const latest = posts[0];
await emit(
  "index.html",
  page({
    title: site.name,
    desc: site.about,
    rel: "",
    art: true,
    body: `<main id="main" class="home">
<div class="home-backdrop"><div class="art" data-art data-variant="hero" data-seed="today" data-credit-target=".home"></div></div>
<div class="home-scrim"></div>
<div class="home-content">
<header>
<h1 class="home-title">${esc(site.name)}</h1>
<p class="home-line">${esc(site.tagline)}</p>
${latest ? `<a class="home-latest" href="posts/${latest.slug}/"><span>latest</span>${esc(latest.title)}</a>` : ""}
</header>
<nav class="orb-grid" aria-label="site">
<div class="orb-col">
<a class="orb orb-w" href="writing/"><span class="orb-label" aria-hidden="true">w</span><span class="sr">writing</span></a>
<a class="orb orb-a" href="art/"><span class="orb-label" aria-hidden="true">a</span><span class="sr">bookmarked art</span></a>
</div>
<div class="orb-col orb-col-offset">
<a class="orb orb-cv" href="resume/Resume.pdf"><span class="orb-label" aria-hidden="true">cv</span><span class="sr">resume (pdf)</span></a>
</div>
</nav>
</div>
</main>`,
  })
);

// ---- writing index (paper) ----
await emit(
  "writing/index.html",
  page({
    title: `writing · ${site.name}`,
    desc: site.about,
    rel: "../",
    theme: "paper",
    body: `<div class="shell"><div class="topbar">${back("../", "home")}</div>
<main id="main"><h1 class="hand-title">writing</h1><p class="page-sub">${esc(site.about)}</p>${cardList(posts, "../")}</main>${foot("../")}</div>`,
  })
);

// ---- posts (paper, raw torn art seeded by slug) ----
for (const [i, p] of posts.entries()) {
  const rel = "../../";
  const newer = posts[i - 1], older = posts[i + 1];
  const artAttr = p.art === false || p.art === "none" ? "" : `<div class="art art-raw" data-art data-variant="raw" data-seed="post-${esc(p.slug)}"${p.art ? ` data-id="${esc(p.art)}"` : ""}></div>`;
  const body = `<div class="shell"><div class="topbar">${back(rel + "writing/", "writing")}</div>
<main id="main"><article>
${artAttr}
<header class="post-head"><h1>${esc(p.title)}</h1>${p.summary ? `<p class="summary">${esc(p.summary)}</p>` : ""}${metaLine(p, rel, true)}</header>
<div class="prose">${render(p.body)}</div>
<nav class="post-foot" aria-label="more writing"><div>${newer ? `newer<a href="${rel}posts/${newer.slug}/">${esc(newer.title)}</a>` : ""}</div><div>${older ? `older<a href="${rel}posts/${older.slug}/">${esc(older.title)}</a>` : ""}</div></nav>
</article></main>${foot(rel)}</div>`;
  await emit(`posts/${p.slug}/index.html`, page({ title: `${p.title} · ${site.name}`, desc: p.summary || site.about, rel, theme: "paper", art: true, body, head: `<link rel="stylesheet" href="${rel}assets/katex/katex.min.css">\n` }));
}

// ---- tags ----
const tags = [...new Set(posts.flatMap((p) => p.tags))];
for (const t of tags) {
  const rel = "../../";
  await emit(
    `tags/${slugify(t)}/index.html`,
    page({ title: `${t} · ${site.name}`, desc: site.about, rel, theme: "paper", body: `<div class="shell"><div class="topbar">${back(rel + "writing/", "writing")}</div><main id="main"><h1 class="hand-title">${esc(t)}</h1><p class="page-sub">${posts.filter((p) => p.tags.includes(t)).length} piece(s)</p>${cardList(posts.filter((p) => p.tags.includes(t)), rel)}</main>${foot(rel)}</div>` })
  );
}

// ---- bookmarked art (gallery) ----
await emit(
  "art/index.html",
  page({
    title: `art · ${site.name}`,
    desc: "paintings kept from the daily rotation",
    rel: "../",
    art: true,
    body: `<div class="shell"><div class="topbar">${back("../", "home")}</div><main id="main"><h1 class="home-title" style="margin-bottom:6px">bookmarked art</h1><p class="page-sub">kept in this browser. a new painting hangs on the home page each day.</p><div class="art-grid" data-bookmark-grid></div></main></div>`,
  })
);

// ---- feed, misc ----
const updated = latest?.date || new Date().toISOString().slice(0, 10);
await emit(
  "feed.xml",
  `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>${esc(site.name)}</title><link href="${esc(site.url)}"/><id>${esc(site.url)}</id><updated>${updated}T00:00:00Z</updated><author><name>${esc(site.name)}</name></author>
${posts.map((p) => `<entry><title>${esc(p.title)}</title><link href="${esc(site.url)}posts/${p.slug}/"/><id>${esc(site.url)}posts/${p.slug}/</id><updated>${p.date}T00:00:00Z</updated><summary>${esc(p.summary || "")}</summary></entry>`).join("\n")}
</feed>
`
);
await emit("robots.txt", "User-agent: *\nDisallow: /mysite/studio/\nDisallow: /studio/\n");
await emit(".nojekyll", "");
await emit("404.html", page({ title: `lost · ${site.name}`, desc: "", rel: site.base, theme: "paper", body: `<div class="shell"><main id="main" class="empty"><h2>nothing hangs here</h2><p><a href="${site.base}">back home</a></p></main></div>` }));

// ---- studio: copied as-is, plus browser builds of the same render deps ----
await cp(join(root, "studio"), join(out, "studio"), { recursive: true });
await cp(join(root, "shared"), join(out, "studio/shared"), { recursive: true });
const v = (a, b) => cp(join(root, "node_modules", a), join(out, "studio/vendor", b));
await v("marked/lib/marked.esm.js", "marked.js");
await v("marked-footnote/dist/index.js", "marked-footnote.js");
await v("marked-katex-extension/lib/index.esm.js", "marked-katex-extension.js");
await v("katex/dist/katex.mjs", "katex.js");

console.log(`built ${posts.length} post(s), ${tags.length} tag(s), ${Object.keys(FILES).length}/${ARTWORKS.length} paintings cached -> dist/`);
