// Graph data and deterministic traceable algorithms. Labels are ordered alphabetically.
export const compareLabels = (a, b) =>
  String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
export class Graph {
  constructor(edges = [], directed = false) {
    if (!Array.isArray(edges)) throw new Error("graph expects a list of edges");
    if (typeof directed !== "boolean")
      throw new Error("The directed flag must be true or false");
    this.directed = directed;
    this.nodes = new Set();
    this.links = [];
    for (const edge of edges) {
      if (!Array.isArray(edge) || edge.length < 2 || edge.length > 3)
        throw new Error("Each edge must be [from, to, weight]");
      this.addEdge(...edge);
    }
  }
  addVertex(v) {
    if (!["string", "number"].includes(typeof v) || String(v).length > 40)
      throw new Error("Vertex labels must be short strings or numbers");
    v = String(v);
    if (this.nodes.size >= 40 && !this.nodes.has(v))
      throw new Error("Graphs are limited to 40 vertices");
    this.nodes.add(v);
    return v;
  }
  addEdge(u, v, w = 1) {
    if (typeof w !== "number" || !Number.isFinite(w))
      throw new Error("Edge weights must be finite numbers");
    u = this.addVertex(u);
    v = this.addVertex(v);
    const old = this.links.find((e) => this.matches(e, u, v));
    if (old) old.w = w;
    else {
      if (this.links.length >= 400)
        throw new Error("Graphs are limited to 400 edges");
      this.links.push({ u, v, w });
    }
    return this;
  }
  matches(e, u, v) {
    return (
      (e.u === String(u) && e.v === String(v)) ||
      (!this.directed && e.u === String(v) && e.v === String(u))
    );
  }
  edge(u, v) {
    return this.links.find((e) => this.matches(e, u, v));
  }
  vertices() {
    return [...this.nodes].sort(compareLabels);
  }
  neighbours(u) {
    u = String(u);
    this.require(u);
    const result = [];
    for (const e of this.links) {
      if (e.u === u) result.push({ v: e.v, w: e.w, e });
      else if (!this.directed && e.v === u) result.push({ v: e.u, w: e.w, e });
    }
    return result.sort((a, b) => compareLabels(a.v, b.v));
  }
  require(v) {
    if (!this.nodes.has(String(v))) throw new Error(`Unknown vertex "${v}"`);
    return String(v);
  }
  snapshot() {
    return {
      directed: this.directed,
      vertices: this.vertices(),
      edges: this.links.map((e) => ({ ...e, id: this.edgeId(e.u, e.v) })),
    };
  }
  edgeId(u, v) {
    return JSON.stringify(
      this.directed
        ? [String(u), String(v)]
        : [String(u), String(v)].sort(compareLabels),
    );
  }
}
export const isGraph = (value) => value instanceof Graph;
function check(g) {
  if (!isGraph(g)) throw new Error("Expected a graph");
}
function startVertex(g, start) {
  check(g);
  if (!g.nodes.size) throw new Error("The graph has no vertices");
  return g.require(start ?? g.vertices()[0]);
}
function undirected(g) {
  check(g);
  if (g.directed)
    throw new Error("A minimum spanning tree requires an undirected graph");
}
function table(g, dist, parent) {
  return g.vertices().map((v) => [v, dist.get(v), parent.get(v) ?? "—"]);
}

export function graphAlgorithm(
  name,
  g,
  start,
  emit = () => {},
  tick = () => {},
) {
  check(g);
  name = name.toLowerCase();
  const visited = new Set(),
    selected = new Set();
  const frame = (label, extra = {}) => {
    tick();
    emit({
      label,
      graph: g.snapshot(),
      visited: [...visited],
      selected: [...selected],
      ...extra,
    });
  };
  const select = (e) => selected.add(g.edgeId(e.u, e.v));
  if (name === "prim" || name === "kruskal") {
    undirected(g);
    const chosen = [];
    let total = 0;
    if (name === "prim") {
      const startNode = startVertex(g, start);
      visited.add(startNode);
      frame(`Start at ${startNode}`, { active: [startNode] });
      while (visited.size < g.nodes.size) {
        const cut = g.links
          .filter((e) => visited.has(e.u) !== visited.has(e.v))
          .sort(
            (a, b) =>
              a.w - b.w ||
              compareLabels(g.edgeId(a.u, a.v), g.edgeId(b.u, b.v)),
          );
        if (!cut.length)
          throw new Error(
            "Prim: graph is disconnected; no spanning tree exists",
          );
        const e = cut[0];
        frame(`Choose minimum crossing edge ${e.u}–${e.v} (${e.w})`, {
          currentEdge: g.edgeId(e.u, e.v),
          columns: ["From", "To", "Weight"],
          rows: cut.map((e) => [e.u, e.v, e.w]),
        });
        visited.add(e.u);
        visited.add(e.v);
        select(e);
        chosen.push([e.u, e.v, e.w]);
        total += e.w;
        frame(`Add ${e.u}–${e.v}; total weight ${total}`);
      }
    } else {
      if (!g.nodes.size) throw new Error("The graph has no vertices");
      const parent = new Map(g.vertices().map((v) => [v, v]));
      const root = (v) => {
        while (parent.get(v) !== v) v = parent.get(v);
        return v;
      };
      for (const e of [...g.links].sort(
        (a, b) =>
          a.w - b.w || compareLabels(g.edgeId(a.u, a.v), g.edgeId(b.u, b.v)),
      )) {
        const a = root(e.u),
          b = root(e.v);
        frame(`Consider ${e.u}–${e.v} (${e.w})`, {
          currentEdge: g.edgeId(e.u, e.v),
        });
        if (a === b) {
          frame(`Reject ${e.u}–${e.v}: cycle`);
          continue;
        }
        parent.set(a, b);
        select(e);
        visited.add(e.u);
        visited.add(e.v);
        chosen.push([e.u, e.v, e.w]);
        total += e.w;
        frame(`Accept ${e.u}–${e.v}; total weight ${total}`);
        if (chosen.length === g.nodes.size - 1) break;
      }
      if (chosen.length !== g.nodes.size - 1)
        throw new Error(
          "Kruskal: graph is disconnected; no spanning tree exists",
        );
    }
    frame(`Minimum spanning tree: total weight ${total}`);
    return { edges: chosen, totalWeight: total };
  }
  if (name === "bfs" || name === "dfs") {
    const root = startVertex(g, start),
      order = [],
      discovered = new Set([root]),
      frontier = [{ v: root, parent: null }];
    frame(`Start ${name.toUpperCase()} at ${root}`, {
      active: [root],
      columns: [name === "bfs" ? "Queue (front first)" : "Stack (top last)"],
      rows: [[root]],
    });
    while (frontier.length) {
      const item = name === "bfs" ? frontier.shift() : frontier.pop(),
        u = item.v;
      if (visited.has(u)) continue;
      visited.add(u);
      order.push(u);
      if (item.parent !== null) select(g.edge(item.parent, u));
      let adjacent = g.neighbours(u);
      if (name === "dfs") adjacent = [...adjacent].reverse();
      for (const { v } of adjacent)
        if (name === "bfs" ? !discovered.has(v) : !visited.has(v)) {
          discovered.add(v);
          frontier.push({ v, parent: u });
        }
      frame(`Visit ${u}`, {
        active: [u],
        columns: [
          "Visited order",
          name === "bfs" ? "Queue (front first)" : "Stack (top last)",
        ],
        rows: [
          [order.join(", "), frontier.map((x) => x.v).join(", ") || "empty"],
        ],
      });
    }
    frame(`${name.toUpperCase()} complete: ${order.join(", ")}`);
    return order;
  }
  if (name === "dijkstra" || name === "bellmanford") {
    const root = startVertex(g, start),
      dist = new Map(g.vertices().map((v) => [v, Infinity])),
      parent = new Map();
    dist.set(root, 0);
    if (name === "dijkstra" && g.links.some((e) => e.w < 0))
      throw new Error(
        "Dijkstra requires non-negative weights; use Bellman–Ford",
      );
    const state = (label, extra = {}) =>
      frame(label, {
        columns: ["Vertex", "Distance", "Predecessor"],
        rows: table(g, dist, parent),
        ...extra,
      });
    state(`Set distance(${root}) = 0`);
    const relax = (u, v, w) => {
      if (dist.get(u) !== Infinity && dist.get(u) + w < dist.get(v)) {
        dist.set(v, dist.get(u) + w);
        parent.set(v, u);
        state(`Relax ${u} → ${v}: distance ${dist.get(v)}`, {
          active: [v],
          currentEdge: g.edgeId(u, v),
        });
        return true;
      }
      return false;
    };
    if (name === "dijkstra") {
      while (visited.size < g.nodes.size) {
        const u = g
          .vertices()
          .filter((v) => !visited.has(v))
          .sort((a, b) => dist.get(a) - dist.get(b) || compareLabels(a, b))[0];
        if (dist.get(u) === Infinity) break;
        visited.add(u);
        if (parent.has(u)) select(g.edge(parent.get(u), u));
        state(`Settle ${u}`, { active: [u] });
        for (const { v, w } of g.neighbours(u)) {
          tick();
          if (!visited.has(v)) relax(u, v, w);
        }
      }
    } else {
      const arcs = g.links.flatMap((e) =>
        g.directed || e.u === e.v
          ? [[e.u, e.v, e.w]]
          : [
              [e.u, e.v, e.w],
              [e.v, e.u, e.w],
            ],
      );
      for (let pass = 1; pass < g.nodes.size; pass++) {
        let changed = false;
        state(`Pass ${pass}`);
        for (const [u, v, w] of arcs) {
          tick();
          changed = relax(u, v, w) || changed;
        }
        if (!changed) break;
      }
      for (const [u, v, w] of arcs)
        if (dist.get(u) !== Infinity && dist.get(u) + w < dist.get(v))
          throw new Error(
            "Bellman–Ford: reachable negative cycle; shortest paths are undefined",
          );
      for (const [v, u] of parent) select(g.edge(u, v));
      for (const v of g.vertices())
        if (dist.get(v) !== Infinity) visited.add(v);
    }
    state("Shortest paths complete. ∞ means unreachable.");
    return {
      distance: Object.fromEntries(dist),
      predecessor: Object.fromEntries(parent),
    };
  }
  if (name === "floydwarshall" || name === "transitiveclosure") {
    const vertices = g.vertices(),
      n = vertices.length;
    if (!n) throw new Error("The graph has no vertices");
    const closure = name === "transitiveclosure",
      d = vertices.map((u, i) =>
        vertices.map((v, j) =>
          closure
            ? i === j || !!g.edge(u, v)
            : i === j
              ? Math.min(0, g.edge(u, v)?.w ?? 0)
              : (g.edge(u, v)?.w ?? Infinity),
        ),
      );
    const state = (label, extra = {}) =>
      frame(label, {
        columns: ["From / to", ...vertices],
        rows: vertices.map((v, i) => [v, ...d[i]]),
        ...extra,
      });
    state(
      closure
        ? "Initial reachability (including zero-length paths)"
        : "Initial distance matrix",
    );
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          tick();
          if (closure) d[i][j] = d[i][j] || (d[i][k] && d[k][j]);
          else d[i][j] = Math.min(d[i][j], d[i][k] + d[k][j]);
        }
      state(`Allow ${vertices[k]} as an intermediate vertex`, {
        active: [vertices[k]],
      });
    }
    if (!closure && d.some((row, i) => row[i] < 0))
      throw new Error(
        "Floyd–Warshall: negative cycle detected; shortest paths are undefined",
      );
    state(
      closure
        ? "Transitive closure complete"
        : "All-pairs shortest paths complete",
    );
    return Object.fromEntries(
      vertices.map((v, i) => [
        v,
        Object.fromEntries(vertices.map((w, j) => [w, d[i][j]])),
      ]),
    );
  }
  if (name === "pagerank") {
    const vertices = g.vertices(),
      n = vertices.length;
    if (!n) throw new Error("The graph has no vertices");
    const damping = start ?? 0.85;
    if (
      typeof damping !== "number" ||
      !Number.isFinite(damping) ||
      damping < 0 ||
      damping >= 1
    )
      throw new Error("PageRank damping must be at least 0 and less than 1");
    let rank = new Map(vertices.map((v) => [v, 1 / n]));
    const state = (label) =>
      frame(label, {
        columns: ["Vertex", "Rank"],
        rows: vertices.map((v) => [v, rank.get(v)]),
      });
    state("Initial equal ranks; edge weights are ignored");
    for (let pass = 1; pass <= 100; pass++) {
      let dangling = 0;
      for (const v of vertices)
        if (!g.neighbours(v).length) dangling += rank.get(v);
      const next = new Map(
        vertices.map((v) => [v, (1 - damping) / n + (damping * dangling) / n]),
      );
      for (const u of vertices) {
        const out = g.neighbours(u);
        for (const { v } of out) {
          tick();
          next.set(v, next.get(v) + (damping * rank.get(u)) / out.length);
        }
      }
      const delta = vertices.reduce(
        (sum, v) => sum + Math.abs(next.get(v) - rank.get(v)),
        0,
      );
      rank = next;
      state(`Iteration ${pass}; change ${delta.toExponential(2)}`);
      if (delta < 1e-9) break;
    }
    state("PageRank complete");
    return Object.fromEntries(rank);
  }
  if (name === "topologicalsort") {
    if (!g.directed)
      throw new Error("Topological sort requires a directed graph");
    const degree = new Map(g.vertices().map((v) => [v, 0])),
      order = [];
    for (const e of g.links) degree.set(e.v, degree.get(e.v) + 1);
    while (order.length < g.nodes.size) {
      const u = g
        .vertices()
        .find((v) => !visited.has(v) && degree.get(v) === 0);
      if (u === undefined)
        throw new Error("Topological sort: the graph contains a cycle");
      visited.add(u);
      order.push(u);
      for (const { v } of g.neighbours(u)) degree.set(v, degree.get(v) - 1);
      frame(`Remove ${u}`, {
        active: [u],
        columns: ["Vertex", "Remaining indegree"],
        rows: g.vertices().map((v) => [v, degree.get(v)]),
      });
    }
    frame(`Topological order: ${order.join(", ")}`);
    return order;
  }
  throw new Error(`Unknown graph algorithm ${name}`);
}
