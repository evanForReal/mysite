# mysite

personal site: writing, resume, a daily painting. built from markdown by `site/build.mjs`, deployed to github pages by `.github/workflows/pages.yml` on every push to `main`.

- `posts/*.md`: one file per post. front matter: `title`, `date` (yyyy-mm-dd), `summary`, `tags: [a, b]`, optional `art: <artwork id>` or `art: none`, `draft: true` to hold back.
- `studio/`: private-by-convention drafting tool at `/mysite/studio/` (noindex, unlinked). voice notes with live transcription, executive bullets, workspaces, a tagged library, anchored comments, publish to `posts/` through the github api.
- `site/artworks.json`: the curated public-domain paintings (shared with the tracking app). ci caches them from wikimedia commons via `scripts/fetch-art.mjs`.
- local: `npm ci && npm run build`, then serve `dist/`.
