# Pseudocode IDE

A minimalist editor for writing pseudocode using [VCAA's notation](https://www.vcaa.vic.edu.au/curriculum/vce-curriculum/vce-study-designs/pseudocode).

- Syntax colouring, keyword suggestions, and expandable code blocks.
- Tab / Shift+Tab indentation and automatic block indentation.
- Keyboard shortcuts for symbols: `<-` becomes `←`, `<=` becomes `≤`, `>=` becomes `≥`, and `!=` becomes `≠`.
- Multiple files with independent undo history while the app is open.
- Import one or more `.pseudo` files. Existing files are never replaced on import.
- Automatic browser-local saving, file naming, copying, and downloads.
- Find and replace, undo/redo, and keyboard shortcuts for opening and saving files.

Quotes and comments are left unchanged by symbol conversion. The editor is a writing tool; it does not execute or validate algorithms.

## Run locally

Requires Node.js 22 or newer.

```sh
npm ci
npm run build
npm run dev
```

Open http://127.0.0.1:4173.

```sh
npm test
```

## GitHub Pages

The Pages workflow tests and builds the app, then publishes `dist/` on pushes to `main`. The repository's **Settings → Pages → Source** must be **GitHub Actions**.

All app asset paths are relative, so the editor works at a GitHub Pages project URL such as `https://USERNAME.github.io/pseudocode_ide/`.

## Saved files

Files are stored in the browser's local storage, not uploaded to GitHub. Storage is specific to the site address and browser. A local copy and the GitHub Pages copy therefore have separate workspaces. Use **Save as** locally and **Open** on the hosted editor to transfer `.pseudo` files. Import accepts UTF-8 text files up to 2 MB each. Clearing site data removes that browser's saved files.

## Project structure

- `src/` — editor, pseudocode language rules, and file storage.
- `dist/` — HTML, styling, and the generated JavaScript bundle.
- `tests/` — notation, indentation, file isolation, and migration tests.
- `serve.mjs` — local static preview server.
