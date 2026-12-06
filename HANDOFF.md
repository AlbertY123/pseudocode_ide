# Agent handoff

Updated 6 December 2026. Read this alongside [README.md](README.md) and [LANGUAGE.md](LANGUAGE.md).

The interpreter supports textbook Prim and Dijkstra notation, recursive functions, BYREF procedures, records, matrices, set algebra and tuple assignment. The graph dialog can supply data to a user-written function. **66 automated tests pass**. The latest graph layout reduces crossings on small graphs and separates edge-weight labels. This layout change was tested automatically; the user stopped its browser check.

## User intent and constraints

Build a small, useful pseudocode IDE for VCE study. The user wants a restrained interface, syntax colouring, suggestions, keyboard indentation, multiple files, `.pseudo` imports, execution, and graph tracing. “Graphs” means **VCE Algorithmics graph algorithms, especially Prim**, not mathematical function plots.

The user explicitly requested a public GitHub repository named `pseudocode_ide` and GitHub Pages hosting. Publishing changes to that repository/site is authorized. They explicitly said **do not add the assistant as a contributor**. Use the existing user Git identity; do not add AI coauthor trailers or change author/committer identity. Keep UI text factual and brief.

Follow VCAA notation where applicable. The keyboard conversions are `<-` → `←`, `<=` → `≤`, `>=` → `≥`, and `!=` / `<>` → `≠`. Strings and comments remain literal. `=>` is intentionally unchanged. The executable graph/data-structure helpers are extensions provided by this app, not an official VCAA executable language.

Do not overwrite the user's saved algorithms to demonstrate a feature. Opening an example creates a new file. Treat local browser workspaces as user data.

## Repository and environment

- Checkout: `C:/Users/658542/sites/pseudocode-studio`
- Branch: `main`
- Remote: <https://github.com/AlbertY123/pseudocode_ide>
- Public app: <https://alberty123.github.io/pseudocode_ide/>
- Actions: <https://github.com/AlbertY123/pseudocode_ide/actions>
- Local app: <http://127.0.0.1:4173/>
- Git identity: `Albert Yao <66402324+AlbertY123@users.noreply.github.com>`
- GitHub CLI is authenticated as `AlbertY123` using the system credential store. Do not print or copy tokens.

The local server was restarted for the continuation (session `9846`). Session IDs are conversation-specific; on handoff, check whether port 4173 is serving before starting another server. It serves `dist/` with `Cache-Control: no-cache`. There is no build watcher: rebuild and refresh after source edits.

Windows tool locations, if not already on PATH:

```powershell
$env:PATH = 'C:/Users/658542/sites/tools/node-v22.23.4-win-x64;C:/Users/658542/sites/tools/git/cmd;C:/Users/658542/sites/tools/gh/bin;' + $env:PATH
Set-Location C:/Users/658542/sites/pseudocode-studio
npm ci
npm test
npm run build
npm run dev
```

`package.json` is marked private to prevent npm publication. That does not make the GitHub repository private. An ignored `.openai/` directory is left from an earlier Sites registration; the chosen hosting is GitHub Pages. Do not publish a second copy through Sites unless asked.

## Implemented behaviour

The existing editor uses CodeMirror 6, with per-file undo history and cursor/scroll positions during a session. Browser storage contains the file workspace; no server stores user files. Import supports multiple UTF-8 `.pseudo` files, preserves contents and creates distinct names on collisions. Import never replaces an existing file.

The new runtime executes the active file in a dedicated worker. It supports variables, arithmetic, comparisons, booleans, lists, dictionaries, sets, queues, stacks, priority queues, branching, counted/collection/while/repeat loops, break/continue, functions and recursion, console input and output. Errors identify source lines. Stop terminates the worker. Switching files also stops an active run.

Both explicit block endings and colon-and-indentation blocks are accepted. Dictionary notation `dist(v)`, graph properties `G.vertices` / `G.edges`, collection methods such as `q.pop()`, `new min_priority_queue(values, priorities)`, `decreaseKey`, and selected textbook graph-loop forms are supported. See the exact grammar and examples in `LANGUAGE.md`; do not imply arbitrary prose is executable.

Graph algorithms with built-in trace tables:

- Prim and Kruskal minimum spanning trees.
- Breadth-first and depth-first search.
- Dijkstra, Bellman–Ford and Floyd–Warshall shortest paths.
- Transitive closure, PageRank and topological sort.

There are 18 runnable examples, including full editable Prim, BFS, Dijkstra and merge-sort implementations using normal pseudocode statements. These demonstrate writing an algorithm rather than only invoking a prebuilt function. `visit`, `selectEdge` and `trace` annotate custom graph execution.

**New graph…** accepts weighted edges, isolated vertices, direction, start vertex and algorithm, with a live SVG preview. It can create a separate file or append graph setup and a call to the current file. User-defined functions from the current file appear in the algorithm selector with editable arguments. Definition-only runs offer **Supply a graph…**. Generated code stays editable and is tested through the same interpreter as user code.

Multiline lists/maps/calls and trailing commas are supported. Quoted punctuation is no longer confused with syntax. Trace playback has speed control and accessible tab navigation; F5/Shift+F5 also work outside the editor. Editing code marks results stale and pauses playback. Graph annotations are isolated by graph identity and priority-queue contents are visible in watches.

The interpreter now parses explicit English edge operations (`lightest edge in candidates with exactly one endpoint in mst`, `node in chosen not in mst`) into calls over the actual runtime data. It does not detect an algorithm name and substitute an implementation. Function scopes retain their first graph argument as the context for implicit edge/neighbour/weight operations, so constructing a separate MST does not change the input graph. BYREF parameters use resolved references to caller storage; simultaneous assignment resolves all destinations before writing. `tests/textbook.test.js` is the main compatibility regression suite.

The results panel contains Console and Graph / trace views. Trace navigation supports first/previous/next/last, playback and a slider. Each frame shows a source line, variable values, a graph, and algorithm tables when available. Source highlighting is cleared on edits and guarded against a different file or changed source. Trace navigation replays recorded execution; it is not a paused live debugger.

## Code map

| File | Responsibility |
| --- | --- |
| `src/app.js` | CodeMirror setup, completions, keyboard handling, workspace UI, runtime integration and source-line highlighting. |
| `src/language.js` | Editor highlighting, operator conversions, indentation rules and initial document. This is separate from runtime parsing. |
| `src/workspace.js` | Workspace validation, v1-to-v2 migration, file creation/import/removal and persistence helpers. |
| `src/interpreter.js` | Tokenizer, Pratt expression parser, block parser, scopes, execution, collections and graph API dispatch. Exports `parseProgram`, `runProgram`, `displayValue`, `parseInput`. |
| `src/graphs.js` | Graph model and deterministic graph algorithms. Independent of DOM and worker UI. |
| `src/execution.worker.js` | Worker protocol: `run` / `input` inbound; `output` / `input` / `done` / `error` outbound. |
| `src/runner-ui.js` | Worker lifecycle, console, input form, errors, trace navigation and playback. |
| `src/graph-view.js` | SVG graph rendering and trace/variable tables. Uses text nodes for user content. |
| `src/graph-layout.js` | Deterministic vertex ordering, edge geometry and collision-free weight-label placement. Geometry is cached by the renderer across unchanged trace frames. |
| `src/graph-setup.js` | Edge-list parsing, graph program generation, preview dialog and user-function argument setup. Pure helpers are tested independently. |
| `src/examples.js` | The runnable examples; tests execute every example. |
| `dist/index.html`, `dist/style.css`, `dist/runtime.css` | Static shell and styles. These are hand-edited source assets, not generated from another directory. |
| `dist/app.js`, `dist/execution.worker.js` | Generated esbuild bundles. Rebuild; do not edit them directly. They are tracked in Git. |
| `tests/app.test.js` | jsdom integration of the actual CodeMirror app, files and runner. |
| `tests/worker-harness.mjs` | Bridges the browser worker module to Node worker_threads for integration tests. |
| `tests/interpreter.test.js`, `tests/graphs.test.js` | Runtime semantics, graph correctness, edge cases and all examples. |
| `.github/workflows/pages.yml` | Test, build and GitHub Pages deployment on pushes to main. |

The interpreter builds an AST and evaluates it directly; it does not use `eval`, transpile to JavaScript, or expose browser globals. Built-in method dispatch is allowlisted. Graph algorithms emit snapshots through a callback. The runtime adds formatted variable values and source-line information to frames before transferring them to the UI.

## Semantics to preserve

- Lists/strings are indexed from **1**. Appending by assigning the next list position is allowed; other invalid indices produce errors.
- Identifiers are case-sensitive. Keywords/built-in names are case-insensitive.
- `^` associates right; unary minus binds so `-2^2` evaluates to `-4`.
- Counted loops include both endpoints. Descending loops use a negative step; `DOWNTO` defaults to −1.
- Functions have local assignments/parameters, can read outer values, and pass collections by reference. A file containing only definitions reports that a call is needed; it does not guess arguments.
- Graph labels are strings; numeric labels are converted. Undirected graphs store one edge per pair; re-adding an edge updates its weight. Isolated vertices are supported.
- Algorithm ties are deterministic by label/edge order. Priority queues preserve insertion order on equal priorities.
- Dijkstra rejects negative edges. Bellman–Ford rejects reachable negative cycles. Floyd–Warshall rejects negative cycles. MST helpers reject directed/disconnected graphs. Topological sort rejects cycles/undirected graphs.
- Transitive closure includes zero-length paths (true diagonal). PageRank ignores weights, redistributes dangling mass, defaults to damping 0.85, and stops after 100 iterations or L1 change below 1e-9.
- `l(u, v)` is an alias using the active graph. Prefer `weight(G, u, v)` in examples with multiple graphs.
- Browser storage is origin-specific. The localhost and Pages workspaces are separate. Transfer with Save as / Open; do not try to migrate by overwriting either workspace.

## Verification at handoff

The earlier runtime release was commit [`2071c61`](https://github.com/AlbertY123/pseudocode_ide/commit/2071c6186f93c7f925140ed80a9829a4a54d11c4), with a [successful Pages workflow](https://github.com/AlbertY123/pseudocode_ide/actions/runs/47627190171). This revision expands that implementation. For the current deployment, check the Pages workflow matching `git rev-parse HEAD`; the release procedure below includes asset verification.

The suite now contains **66 passing tests**, covering graph results and negative/disconnected/cyclic cases, custom algorithm execution, recursion, both block styles, textbook Prim/Dijkstra notation, worker input/output, Stop, source-line errors, trace navigation, file isolation, imports, migration, graph setup, records, procedures, tuple operations, sets and keyboard editing. Layout tests check that labels avoid each other and vertices, including dense directed graphs, reverse arrows, self-loops and long weights. The user's exact Dijkstra program is preserved in `tests/fixtures/dijkstra-user.pseudo`; it returns `{A: 0, B: 3, C: 2, D: 8}` unchanged. BYREF addresses are evaluated once and resolve the caller's binding; ordinary function assignments stay local. Run the suite and build when changing these semantics.

An actual Edge browser run of **Prim — custom pseudocode** completed successfully. The graph rendered five vertices and seven edges; the selected MST had total weight **10**. The results panel displayed 251 recorded frames and variables. This visual check preceded the last syntax additions; those additions were verified by runtime/worker tests and a rebuild.

The final local build was checked in Edge using a new file named **Custom graph check**, preserving the user's existing files. A typed `edgeTotal(network)` function was detected by **New graph…**. Entering `A B 4` and `B C 3`, appending the generated graph and call, and pressing F5 produced output **7**, a three-vertex graph and 13 trace frames. The dialog footer stays visible in an 800×728 browser window. The same flow is also covered by worker-backed app tests.

## Deployment and continuation

Publishing is already authorized. Commit using the existing user identity without coauthor trailers, push `main`, then verify the **matching commit's** Pages workflow. A successful push alone is not proof of deployment.

```powershell
git status --short
git diff --check
npm test
npm run build
git add <intended files>
git commit -m "Describe the concrete change"
git push origin main
gh run list --repo AlbertY123/pseudocode_ide --workflow pages.yml --limit 5
gh run view <run-id> --repo AlbertY123/pseudocode_ide
```

The workflow uses GitHub Actions Pages deployment, with relative asset paths for the `/pseudocode_ide/` project subpath. Verify the published HTML, `app.js`, `execution.worker.js`, and `runtime.css` load successfully. The worker must remain a separately served module; running the HTML via `file://` is not the supported launch method.

For the next change, read the relevant module and existing tests first. Add meaningful cases when changing runtime semantics or graph algorithms, then run the suite and build once. Do not introduce a framework/backend merely to extend this static app.

## Known boundaries and potential follow-ups

- This is a defined executable dialect with selected English graph expressions documented in `LANGUAGE.md`. Unsupported prose must be expressed using executable statements. Do not promise that any textbook's prose runs unchanged.
- Only the active file executes. There are no cross-file module imports, breakpoints, live stepping, graph drawing tools, or interactive vertex dragging.
- Graphs are entered through code/examples or the graph setup dialog. Rendering uses a circular layout, supports directed arrows and self-loops, and shows one active graph at a time. Parallel edges are not supported.
- Limits: 40 vertices, 400 edges, 250,000 interpreter operations, 10 seconds excluding input waits, recursion depth 100, 10,000 collection entries, and 1,000 output lines / 200,000 output characters.
- The first 2,000 frames are retained. Execution continues after the trace cap, and the UI reports that the trace is capped. Large custom algorithms may therefore have a partial replay even when their output completes.
- No server synchronization or cloud backup exists. Preserve the v1 backup and validated v2 storage behaviour when editing persistence.
- Local browser execution, automated tests and a production build are verified above. Deployment verification must check the workflow for the actual published commit and compare its served assets.

## References

- [VCAA pseudocode conventions](https://www.vcaa.vic.edu.au/curriculum/vce-curriculum/vce-study-designs/pseudocode)
- [VCE Algorithmics (HESS)](https://vcaa.vic.edu.au/curriculum/vce-curriculum/vce-study-designs/algorithmics/vce-algorithmics-hess)

The app is independent of VCAA. Preserve the distinction between the curriculum's pseudocode conventions and this editor's execution extensions.
