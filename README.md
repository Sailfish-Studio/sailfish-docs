# Sailfish Docs

https://sailfish-docs.pages.dev/

This repository contains the documentation for [Sailfish Studio](https://github.com/Sailfish-Studio).

## Writing content

If you found a typo or have a suggestion to improve the pages, the easiest way to get it resolved is to
open a [GitHub issue](https://github.com/Sailfish-Studio/sailfish-docs/issues/new). Alternatively, you can
submit a pull request yourself containing a fix.

If you'd like to write a new page, we'd prefer that you ask us first before you spend much time writing.

## Local development

Documentation lives inside the `docs` folder, generally that is all you will have to touch when changing content.

To convert the markdown into a website we use a custom static site generator maintained in this repo in the
`builder` folder. It is written in TypeScript and runs directly on [Bun](https://bun.sh/) (no build step).

```bash
bun install
bun run start   # or: bun --watch builder/server.ts -> http://localhost:3000/
bun run build   # writes the static site to ./build
bun run deploy:pages   # build + deploy to Cloudflare Pages (sailfish-docs)
```

`PORT` changes the development server port (default `3000`).

## Project layout

- `docs/` — markdown sources, one page per file
- `builder/` — TypeScript static site generator (express dev server, markdown-it renderer, EJS templates)
- `static/` — static assets copied verbatim into the build
- `sidebar.json`, `redirects.json` — navigation and redirect configuration

## Development checks

```bash
bun run typecheck   # tsc --noEmit (strict)
bun run test        # vitest + supertest smoke tests
```
