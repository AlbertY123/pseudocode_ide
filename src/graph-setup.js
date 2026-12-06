import { Graph } from "./graphs.js";
import { parseProgram } from "./interpreter.js";
import { keywords } from "./language.js";
import { renderGraph } from "./graph-view.js";

export const GRAPH_ALGORITHMS = [
  ["none", "Graph only"],
  ["prim", "Prim's algorithm"],
  ["kruskal", "Kruskal"],
  ["bfs", "Breadth-first search"],
  ["dfs", "Depth-first search"],
  ["dijkstra", "Dijkstra"],
  ["bellmanFord", "Bellman–Ford"],
  ["floydWarshall", "Floyd–Warshall"],
  ["transitiveClosure", "Transitive closure"],
  ["pageRank", "PageRank"],
  ["topologicalSort", "Topological sort"],
];
const START_ALGORITHMS = new Set([
  "prim",
  "bfs",
  "dfs",
  "dijkstra",
  "bellmanFord",
]);

export function graphFromText(edgeText, vertexText = "", directed = false) {
  const graph = new Graph([], directed);
  for (const label of vertexText.split(/[\s,]+/).filter(Boolean))
    graph.addVertex(label);
  for (const [index, raw] of edgeText.split(/\r?\n/).entries()) {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) continue;
    const values = line.split(/[\s,]+/);
    if (values.length < 2 || values.length > 3)
      throw new Error(
        `Edge line ${index + 1}: use "from to weight", for example A B 4.`,
      );
    if (
      values[2] !== undefined &&
      !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(values[2])
    )
      throw new Error(`Edge line ${index + 1}: weight must be a number.`);
    if (graph.edge(values[0], values[1]))
      throw new Error(`Edge line ${index + 1}: this edge already exists.`);
    graph.addEdge(
      values[0],
      values[1],
      values[2] === undefined ? 1 : Number(values[2]),
    );
  }
  if (!graph.nodes.size)
    throw new Error("Enter an edge or a vertex to create a graph.");
  return graph;
}

export function graphProgram(
  graph,
  { variable = "G", algorithm = "none", start, functionName, args = "" } = {},
) {
  if (
    !/^[a-zA-Z_]\w*$/.test(variable) ||
    keywords.has(variable.toLowerCase()) ||
    ["pi", "e"].includes(variable.toLowerCase())
  )
    throw new Error("Use a variable name such as G or network.");
  if (
    !GRAPH_ALGORITHMS.some(([id]) => id === algorithm) &&
    algorithm !== "custom"
  )
    throw new Error("Choose an algorithm.");
  if (graph.directed && ["prim", "kruskal"].includes(algorithm))
    throw new Error("A minimum spanning tree needs an undirected graph.");
  if (!graph.directed && algorithm === "topologicalSort")
    throw new Error("Topological sort needs a directed graph.");
  if (algorithm === "dijkstra" && graph.links.some((edge) => edge.w < 0))
    throw new Error("Use Bellman–Ford for graphs with negative edge weights.");
  const edges = graph.links.map(
    ({ u, v, w }) => `    [${JSON.stringify(u)}, ${JSON.stringify(v)}, ${w}]`,
  );
  const source = [
    `${variable} ← graph([${edges.length ? "\n" + edges.join(",\n") + "\n" : ""}], ${graph.directed})`,
  ];
  const connected = new Set(graph.links.flatMap((edge) => [edge.u, edge.v]));
  for (const label of graph.vertices())
    if (!connected.has(label))
      source.push(`addVertex(${variable}, ${JSON.stringify(label)})`);
  if (algorithm === "custom") {
    if (!/^[a-zA-Z_]\w*$/.test(functionName ?? ""))
      throw new Error("Choose a function from the current file.");
    if (functionName === variable)
      throw new Error("Use a graph variable different from the function name.");
    const call = `print ${functionName}(${args})`;
    const parsed = parseProgram(call);
    if (
      parsed.length !== 1 ||
      parsed[0].kind !== "print" ||
      parsed[0].values.length !== 1 ||
      parsed[0].values[0].kind !== "call" ||
      parsed[0].values[0].name !== functionName
    )
      throw new Error("Enter arguments as comma-separated expressions.");
    source.push("", call);
  } else if (algorithm !== "none") {
    if (START_ALGORITHMS.has(algorithm)) graph.require(start);
    source.push(
      "",
      `print ${algorithm}(${variable}${START_ALGORITHMS.has(algorithm) ? ", " + JSON.stringify(String(start)) : ""})`,
    );
  }
  return source.join("\n") + "\n";
}

export function setupGraphBuilder({ getCode, createFile, appendCode }) {
  const trigger = document.createElement("button");
  trigger.id = "graph-setup-open";
  trigger.className = "button graph-setup-open";
  trigger.textContent = "New graph…";
  document
    .querySelector(".files-panel")
    .insertBefore(trigger, document.querySelector(".examples-control"));
  const dialog = document.createElement("dialog");
  dialog.id = "graph-setup";
  dialog.setAttribute("aria-labelledby", "graph-setup-title");
  dialog.innerHTML = `<form id="graph-setup-form">
    <div class="graph-setup-heading"><h2 id="graph-setup-title">Set up a graph</h2><button type="button" id="graph-setup-close" class="icon-button" aria-label="Close graph setup">×</button></div>
    <p class="graph-setup-intro">Enter edges, preview the graph, then create editable pseudocode.</p>
    <div class="graph-setup-grid"><div class="graph-fields">
      <label for="graph-edges">Edges <span>one per line: from to weight</span></label>
      <textarea id="graph-edges" spellcheck="false" rows="7" aria-describedby="graph-edge-help">A B 4\nA C 2\nB C 1\nB D 5\nC D 8</textarea>
      <small id="graph-edge-help">Separate labels with spaces or commas. Omit a weight to use 1.</small>
      <label for="graph-vertices">Additional vertices <span>optional, including isolated vertices</span></label><input id="graph-vertices" placeholder="E, F" autocomplete="off">
      <label class="graph-checkbox"><input type="checkbox" id="graph-directed"> Directed edges</label>
      <div class="graph-field-row"><div><label for="graph-variable">Graph variable</label><input id="graph-variable" value="G" autocomplete="off" spellcheck="false"></div><div><label for="graph-start">Start vertex</label><select id="graph-start"></select></div></div>
      <label for="graph-algorithm">Algorithm</label><select id="graph-algorithm"></select>
      <div id="graph-function-arguments" hidden><label for="graph-arguments">Function arguments <span id="graph-parameters"></span></label><input id="graph-arguments" spellcheck="false" autocomplete="off"><small>Use the graph variable and any other expressions your function needs.</small></div>
    </div><div class="graph-preview-column"><div id="graph-preview" aria-label="Graph preview"></div><p id="graph-preview-summary"></p><details><summary>Generated pseudocode</summary><pre id="graph-generated"></pre></details></div></div>
    <p id="graph-setup-error" role="status"></p>
    <div class="dialog-actions"><button type="button" id="graph-append" class="button">Add to current file</button><button type="submit" id="graph-create" class="button run-primary">Create file</button></div>
  </form>`;
  document.body.append(dialog);
  const $ = (id) => document.getElementById(id);
  let functions = [],
    generated = "",
    valid = false;
  const chosenFunction = () =>
    functions.find((fn) => `user:${fn.name}` === $("graph-algorithm").value);
  function fillArguments() {
    const fn = chosenFunction();
    if (!fn) return;
    $("graph-parameters").textContent = `(${fn.params.join(", ")})`;
    $("graph-arguments").value = fn.params
      .map((param, i) =>
        i === 0
          ? $("graph-variable").value
          : /^(s|start|source|root)$/i.test(param)
            ? JSON.stringify($("graph-start").value)
            : param,
      )
      .join(", ");
  }
  function refresh() {
    valid = false;
    generated = "";
    let graphValid = false;
    const fn = chosenFunction(),
      algorithm = fn ? "custom" : $("graph-algorithm").value;
    $("graph-function-arguments").hidden = !fn;
    $("graph-start").disabled = !fn && !START_ALGORITHMS.has(algorithm);
    try {
      const graph = graphFromText(
        $("graph-edges").value,
        $("graph-vertices").value,
        $("graph-directed").checked,
      );
      const previous = $("graph-start").value;
      $("graph-start").replaceChildren(
        ...graph.vertices().map((vertex) => {
          const option = document.createElement("option");
          option.value = option.textContent = vertex;
          return option;
        }),
      );
      if (graph.nodes.has(previous)) $("graph-start").value = previous;
      renderGraph($("graph-preview"), { graph: graph.snapshot() });
      graphValid = true;
      $("graph-preview-summary").textContent =
        `${graph.nodes.size} vertices · ${graph.links.length} edges · ${graph.directed ? "Directed" : "Undirected"}`;
      generated = graphProgram(graph, {
        variable: $("graph-variable").value.trim(),
        algorithm,
        start: $("graph-start").value,
        functionName: fn?.name,
        args: $("graph-arguments").value,
      });
      if (fn) {
        const call = parseProgram(
          `print ${fn.name}(${$("graph-arguments").value})`,
        )[0].values[0];
        if (call.args.length !== fn.params.length)
          throw new Error(
            `${fn.name} expects ${fn.params.length} arguments: ${fn.params.join(", ")}.`,
          );
      }
      $("graph-setup-error").textContent = "";
      valid = true;
    } catch (error) {
      $("graph-setup-error").textContent = error.message;
      if (!graphValid) {
        $("graph-preview-summary").textContent = "";
        $("graph-preview").replaceChildren();
      }
    }
    $("graph-generated").textContent = generated;
    $("graph-create").disabled = !valid || Boolean(fn);
    $("graph-create").title = fn
      ? "This function is in the current file. Use Add to current file."
      : "";
    $("graph-append").disabled = !valid;
  }
  function open() {
    functions = [];
    try {
      functions = parseProgram(getCode()).filter(
        (node) => node.kind === "define",
      );
    } catch {
      /* The editor reports syntax errors on Run. A new graph can still be created. */
    }
    $("graph-algorithm").replaceChildren();
    for (const [id, label] of GRAPH_ALGORITHMS) {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = label;
      $("graph-algorithm").append(option);
    }
    if (functions.length) {
      const group = document.createElement("optgroup");
      group.label = "Your functions (current file)";
      for (const fn of functions) {
        const option = document.createElement("option");
        option.value = `user:${fn.name}`;
        option.textContent = `${fn.name}(${fn.params.join(", ")})`;
        group.append(option);
      }
      $("graph-algorithm").append(group);
      $("graph-algorithm").value = `user:${functions[0].name}`;
    } else $("graph-algorithm").value = "prim";
    refresh();
    fillArguments();
    refresh();
    dialog.showModal();
  }
  trigger.addEventListener("click", open);
  $("graph-setup-close").addEventListener("click", () => dialog.close());
  $("graph-algorithm").addEventListener("change", () => {
    fillArguments();
    refresh();
  });
  for (const id of [
    "graph-edges",
    "graph-vertices",
    "graph-directed",
    "graph-variable",
    "graph-arguments",
  ])
    $(id).addEventListener("input", refresh);
  $("graph-start").addEventListener("change", () => {
    fillArguments();
    refresh();
  });
  $("graph-setup-form").addEventListener("submit", (event) => {
    event.preventDefault();
    refresh();
    if (!valid || chosenFunction()) return;
    const label =
      GRAPH_ALGORITHMS.find(([id]) => id === $("graph-algorithm").value)?.[1] ??
      "Graph";
    createFile(label, generated);
    dialog.close();
  });
  $("graph-append").addEventListener("click", () => {
    refresh();
    if (!valid) return;
    appendCode(generated);
    dialog.close();
  });
  return { open };
}
