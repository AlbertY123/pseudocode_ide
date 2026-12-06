import { test } from "node:test";
import assert from "node:assert/strict";
import {
  graphFromText,
  graphProgram,
  GRAPH_ALGORITHMS,
} from "../src/graph-setup.js";
import { runProgram } from "../src/interpreter.js";

test("graph setup preserves zero weights, direction and isolated vertices", () => {
  const graph = graphFromText("A B 0\nB,A,-1\n# note\nB C", "X", true);
  assert.deepEqual(graph.vertices(), ["A", "B", "C", "X"]);
  assert.equal(graph.edge("A", "B").w, 0);
  assert.equal(graph.edge("B", "A").w, -1);
  assert.equal(graph.edge("B", "C").w, 1);
  assert.match(graphProgram(graph), /addVertex\(G, "X"\)/);
});

test("graph setup rejects invalid edges and incompatible algorithm options", () => {
  assert.throws(() => graphFromText("A B four"), /line 1/);
  assert.throws(() => graphFromText("A B\nB A"), /already exists/);
  assert.throws(() => graphFromText(""), /Enter an edge/);
  assert.throws(
    () =>
      graphProgram(graphFromText("A B", "", true), {
        algorithm: "prim",
        start: "A",
      }),
    /undirected/,
  );
  assert.throws(
    () =>
      graphProgram(graphFromText("A B -1"), {
        algorithm: "dijkstra",
        start: "A",
      }),
    /Bellman/,
  );
  assert.throws(
    () => graphProgram(graphFromText("A B"), { variable: "G); print 3" }),
    /variable name/,
  );
  assert.throws(
    () =>
      graphProgram(graphFromText("A B"), {
        algorithm: "custom",
        functionName: "test",
        args: "G)\nprint 7\nprint (",
      }),
    /arguments|Unmatched/,
  );
});

test("generated programs execute for every built-in graph algorithm", async () => {
  for (const [algorithm] of GRAPH_ALGORITHMS) {
    const graph = graphFromText(
      "A B 3\nA C 1\nC B 1",
      "",
      algorithm === "topologicalSort",
    );
    const output = [];
    await runProgram(graphProgram(graph, { algorithm, start: "A" }), {
      onOutput: (text) => output.push(text),
    });
    assert.equal(output.length, algorithm === "none" ? 0 : 1, algorithm);
  }
});
