// caches every curated painting from wikimedia commons into .art-cache/ and writes the manifest.
// runs in ci before the build. polite: identifying user-agent, 250ms pace, backoff on 429/503,
// skips files already cached. a failed fetch leaves that painting on the live-commons fallback.
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { commonsUrl } from "../shared/art.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, ".art-cache");
mkdirSync(outDir, { recursive: true });
const ARTWORKS = JSON.parse(readFileSync(join(root, "site/artworks.json"), "utf8"));
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
const UA = "evanforreal-site/1.0 (personal blog build script; https://github.com/evanForReal/mysite) node-fetch";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  for (let i = 0; i <= 4; i++) {
    const res = await fetch(url, { redirect: "follow", headers: { "User-Agent": UA } });
    if (res.status === 429 || res.status === 503) {
      if (i === 4) throw new Error(`HTTP ${res.status} (retries exhausted)`);
      const ra = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 1000 * 2 ** i);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  }
}

const manifest = {};
let got = 0, kept = 0, failed = 0;
for (const a of ARTWORKS) {
  const have = ["jpg", "png", "webp", "gif"].find((e) => existsSync(join(outDir, `${a.id}.${e}`)));
  if (have) { manifest[a.id] = `${a.id}.${have}`; kept++; continue; }
  try {
    const res = await get(commonsUrl(a, 1600));
    const ext = EXT[res.headers.get("content-type")?.split(";")[0]] ?? "jpg";
    writeFileSync(join(outDir, `${a.id}.${ext}`), Buffer.from(await res.arrayBuffer()));
    manifest[a.id] = `${a.id}.${ext}`;
    got++;
  } catch (e) {
    console.warn(`skip ${a.id}: ${e.message}`);
    failed++;
  }
  await sleep(250);
}
writeFileSync(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 1));
console.log(`art: ${got} downloaded, ${kept} cached, ${failed} on live fallback`);
