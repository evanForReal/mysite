// deterministic fine-art selection, identical to the tracking app: same seed, same painting.
export function hashString(input) {
  let hash = 0;
  for (let i = 0; i < input.length; i++) hash = (hash * 31 + input.charCodeAt(i)) | 0;
  return Math.abs(hash);
}

export function pickArtwork(list, seed, categories) {
  const pool = categories?.length ? list.filter((a) => a.categories.some((c) => categories.includes(c))) : list;
  const l = pool.length ? pool : list;
  return l[hashString(seed) % l.length];
}

export function commonsUrl(a, width = 1400) {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(a.commonsFile.replace(/ /g, "_"))}?width=${width}`;
}

// prefer the build-cached copy; fall back to live commons
export function artUrl(a, files, base, width = 1400) {
  return files[a.id] ? `${base}artworks/${files[a.id]}` : commonsUrl(a, width);
}

export const WASHES = [
  "linear-gradient(155deg, #6b3f2a 0%, #2c1810 60%, #14100c 100%)",
  "linear-gradient(155deg, #40506b 0%, #202a3a 55%, #14100c 100%)",
  "linear-gradient(155deg, #5c4a2e 0%, #2a2015 55%, #14100c 100%)",
  "linear-gradient(155deg, #4a3350 0%, #251c2a 55%, #14100c 100%)",
  "linear-gradient(155deg, #2e4a3e 0%, #1a251f 55%, #14100c 100%)",
];

export const washFor = (seed, a) => WASHES[Math.abs(seed.length + a.id.length) % WASHES.length];

export const INK_MARK = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 44 C 18 20, 30 20, 32 32 C 34 44, 46 44, 56 20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><circle cx="32" cy="32" r="3" fill="currentColor"/></svg>`;

export const credit = (a) => `${a.artist}, ${a.year} · ${a.museum}`;
