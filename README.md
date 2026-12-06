# Pseudocode IDE

A minimalist editor for writing pseudocode using [VCAA's notation](https://www.vcaa.vic.edu.au/curriculum/vce-curriculum/vce-study-designs/pseudocode).

Development context and continuation notes are in [HANDOFF.md](HANDOFF.md).

- Syntax colouring, keyword suggestions, and expandable code blocks.
- Tab / Shift+Tab indentation and automatic block indentation.
- Keyboard shortcuts for symbols: `<-` becomes `←`, `<=` becomes `≤`, `>=` becomes `≥`, and `!=` becomes `≠`.
- Multiple files with independent undo history while the app is open.
- Import one or more `.pseudo` files. Existing files are never replaced on import.
- Automatic browser-local saving, file naming, copying, and downloads.
- Find and replace, undo/redo, and keyboard shortcuts for opening and saving files.
- Run pseudocode in a background worker with console input/output, source-line errors, and Stop.
- Textbook syntax includes procedures and BYREF parameters, records, matrices, sets, tuple assignment, destructured edge loops and common English graph-selection expressions.
- Step forward/backward through execution, with variable watches and graph visualisation.
- Set up your own directed or undirected graph with a live preview, then generate editable pseudocode or call a function from your current file.
- Trace BFS, DFS, Prim, Dijkstra, Bellman–Ford, Floyd–Warshall, transitive closure, PageRank, Kruskal, and topological sort. Editable examples include custom Prim, BFS, and Dijkstra implementations.

Quotes and comments are left unchanged by symbol conversion. **Run** executes the active file; **Graph / trace** displays recorded steps. See the [executable language reference](LANGUAGE.md) for supported syntax, graph operations, collections, and limits. Graph helpers are editor extensions; arbitrary English descriptions are not executable.

## Write and run your own code

Create a file with **+**, type or paste pseudocode, and press **Run** / **F5**. For example:

```text
input n
total ← 0
for i from 1 to n:
    total ← total + i
print total
```

Enter `5` in the console to get `15`. Function definitions need a call such as `print factorial(5)`. For a graph function, choose **New graph…**, enter edges, select your function under **Your functions**, check its arguments, and use **Add to current file**. This appends the graph and call without replacing your algorithm. Then press **Run**. Graph setup can also create a separate file using any built-in algorithm.

Use **Graph / trace** to inspect variables and graph changes, navigate recorded steps, or play them at 0.5×–5× speed. Changing the code marks the displayed results as out of date until the next run. **Shift+F5** stops execution.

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

- `src/` — editor, parser/interpreter, worker, graph algorithms, visualiser, and file storage.
- `dist/` — HTML, styling, and the generated JavaScript bundle.
- `tests/` — editor integration, worker execution, graph correctness, language semantics, and file storage tests.
- `serve.mjs` — local static preview server.
- `LANGUAGE.md` — runnable syntax, graph algorithms, and data structures.

Graph algorithm coverage is based on the [VCE Algorithmics (HESS) curriculum](https://vcaa.vic.edu.au/curriculum/vce-curriculum/vce-study-designs/algorithmics/vce-algorithmics-hess). This is an independent editor, not an official VCAA product.
