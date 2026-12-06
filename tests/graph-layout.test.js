import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { Graph } from "../src/graphs.js";
import { layoutGraph } from "../src/graph-layout.js";
import { renderGraph } from "../src/graph-view.js";

function verifyLabels(graph) {
  const layout = layoutGraph(graph),
    boxes = layout.edges.map((e) => e.label);
  assert.equal(boxes.length, graph.edges.length);
  for (const [i, a] of boxes.entries()) {
    assert.ok(a.x - a.width / 2 >= 0 && a.y - a.height / 2 >= 0);
    assert.ok(
      a.x + a.width / 2 <= layout.width && a.y + a.height / 2 <= layout.height,
    );
    for (const b of boxes.slice(i + 1)) {
      assert.ok(
        Math.abs(a.x - b.x) >= (a.width + b.width) / 2 ||
          Math.abs(a.y - b.y) >= (a.height + b.height) / 2,
        `${a.text} overlaps ${b.text}`,
      );
    }
    for (const p of layout.positions.values()) {
      assert.ok(
        Math.abs(a.x - p.x) >= a.width / 2 + 19 ||
          Math.abs(a.y - p.y) >= a.height / 2 + 19,
        "label covers a vertex",
      );
    }
  }
  return layout;
}

test("Dijkstra graph has readable weights and no crossing straight edges", () => {
  const graph = new Graph([
    ["A", "B", 4],
    ["A", "C", 2],
    ["B", "C", 1],
    ["B", "D", 5],
    ["C", "D", 8],
  ]).snapshot();
  const layout = verifyLabels(graph);
  const cross = (a, b, c) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (const [i, first] of graph.edges.entries()) {
    for (const second of graph.edges.slice(i + 1)) {
      if (new Set([first.u, first.v, second.u, second.v]).size < 4) continue;
      const [a, b, c, d] = [first.u, first.v, second.u, second.v].map((v) =>
        layout.positions.get(v),
      );
      assert.ok(
        !(
          cross(a, b, c) * cross(a, b, d) < 0 &&
          cross(c, d, a) * cross(c, d, b) < 0
        ),
      );
    }
  }
  assert.deepEqual(
    layoutGraph(graph).positions,
    layout.positions,
    "layout is stable between trace frames",
  );
});

test("labels avoid collisions on dense graphs, reverse arrows, self-loops and long weights", () => {
  const g = new Graph([], true);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++)
      g.addEdge(String(i), String(j), (i - j) * 12345.6789);
  verifyLabels(g.snapshot());
  verifyLabels(new Graph([["A", "A", -123456789.12345]]).snapshot());
});

test("all edge strokes render behind weight labels and annotations keep the same geometry", () => {
  const dom = new JSDOM('<div id="graph"></div>');
  globalThis.document = dom.window.document;
  const host = document.getElementById("graph"),
    graph = new Graph([
      ["A", "B", 2],
      ["B", "C", 3],
      ["A", "C", 7],
    ]).snapshot();
  renderGraph(host, { graph });
  const coordinates = [...host.querySelectorAll(".graph-weight")].map((el) => [
    el.getAttribute("x"),
    el.getAttribute("y"),
  ]);
  const layers = [...host.querySelector("svg").children].map((el) =>
    el.getAttribute("class"),
  );
  assert.ok(layers.indexOf("graph-edges") < layers.indexOf("graph-weights"));
  assert.equal(host.querySelectorAll(".graph-weight").length, 3);
  renderGraph(host, {
    graph,
    currentEdge: graph.edges[0].id,
    selected: [graph.edges[1].id],
  });
  assert.deepEqual(
    [...host.querySelectorAll(".graph-weight")].map((el) => [
      el.getAttribute("x"),
      el.getAttribute("y"),
    ]),
    coordinates,
  );
  assert.equal(
    host.querySelector(".graph-edges path").getAttribute("stroke"),
    "#ce7c24",
  );
  dom.window.close();
  delete globalThis.document;
});
