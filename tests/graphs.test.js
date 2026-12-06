import { test } from "node:test";
import assert from "node:assert/strict";
import { Graph, graphAlgorithm as run } from "../src/graphs.js";
const weighted = () =>
  new Graph([
    ["A", "B", 4],
    ["A", "C", 2],
    ["B", "C", 1],
    ["B", "D", 5],
    ["C", "D", 8],
    ["C", "E", 10],
    ["D", "E", 2],
  ]);
test("Prim and Kruskal produce a minimum tree with stable snapshots", () => {
  const g = weighted(),
    frames = [];
  const result = run("prim", g, "A", (f) => frames.push(f));
  assert.equal(result.totalWeight, 10);
  assert.equal(result.edges.length, 4);
  assert.equal(run("kruskal", g).totalWeight, 10);
  assert.equal(frames[0].selected.length, 0);
  assert.equal(frames.at(-1).selected.length, 4);
});
test("MST constraints and zero/negative weights", () => {
  assert.throws(
    () => run("prim", new Graph([["A", "B", 1]], true)),
    /undirected/,
  );
  const g = new Graph([
    ["A", "B", 0],
    ["B", "C", -3],
    ["A", "C", 5],
  ]);
  assert.equal(run("prim", g).totalWeight, -3);
  g.addVertex("Z");
  assert.throws(() => run("prim", g), /disconnected/);
  assert.throws(() => run("kruskal", g), /disconnected/);
});
test("traversals follow deterministic order and DFS selects depth-first tree edges", () => {
  const g = new Graph([
    ["A", "B"],
    ["A", "C"],
    ["B", "C"],
    ["B", "D"],
  ]);
  const frames = [];
  assert.deepEqual(run("bfs", g, "A"), ["A", "B", "C", "D"]);
  assert.deepEqual(
    run("dfs", g, "A", (f) => frames.push(f)),
    ["A", "B", "C", "D"],
  );
  assert.ok(frames.at(-1).selected.includes(g.edgeId("B", "C")));
  assert.ok(!frames.at(-1).selected.includes(g.edgeId("A", "C")));
});
test("Dijkstra, Bellman-Ford, and Floyd-Warshall agree for positive weights", () => {
  const g = weighted();
  g.addVertex("Z");
  const expected = { A: 0, B: 3, C: 2, D: 8, E: 10, Z: Infinity };
  assert.deepEqual(run("dijkstra", g, "A").distance, expected);
  assert.deepEqual(run("bellmanford", g, "A").distance, expected);
  assert.deepEqual(run("floydwarshall", g).A, expected);
});
test("negative edges and negative cycles are handled explicitly", () => {
  const g = new Graph(
    [
      ["A", "B", 2],
      ["B", "C", -4],
      ["A", "C", 5],
    ],
    true,
  );
  assert.equal(run("bellmanford", g, "A").distance.C, -2);
  assert.throws(() => run("dijkstra", g, "A"), /non-negative/);
  g.addEdge("C", "B", 1);
  assert.throws(() => run("bellmanford", g, "A"), /negative cycle/);
  assert.throws(() => run("floydwarshall", g), /negative cycle/);
});
test("transitive closure is directed and reflexive; topological sort rejects cycles", () => {
  const g = new Graph(
    [
      ["A", "B"],
      ["B", "C"],
    ],
    true,
  );
  const r = run("transitiveclosure", g);
  assert.equal(r.A.C, true);
  assert.equal(r.C.A, false);
  assert.equal(r.C.C, true);
  assert.deepEqual(run("topologicalsort", g), ["A", "B", "C"]);
  g.addEdge("C", "A");
  assert.throws(() => run("topologicalsort", g), /cycle/);
});
test("PageRank conserves probability and redistributes dangling nodes", () => {
  const g = new Graph(
    [
      ["A", "B"],
      ["B", "A"],
      ["C", "B"],
    ],
    true,
  );
  g.addVertex("D");
  const r = run("pagerank", g);
  assert.ok(Math.abs(Object.values(r).reduce((a, b) => a + b) - 1) < 1e-10);
  assert.ok(r.B > r.C);
  assert.ok(r.D > 0);
  assert.throws(() => run("pagerank", g, 1), /damping/);
});
