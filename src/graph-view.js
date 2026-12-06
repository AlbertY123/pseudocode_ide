import { displayValue } from "./interpreter.js";
import { layoutGraph } from "./graph-layout.js";
const NS = "http://www.w3.org/2000/svg";
let renderId = 0;
const layouts = new Map();
function graphLayout(graph) {
  const key = JSON.stringify(graph);
  if (!layouts.has(key)) {
    if (layouts.size >= 8) layouts.delete(layouts.keys().next().value);
    layouts.set(key, layoutGraph(graph));
  }
  return layouts.get(key);
}
function svgElement(tag, attrs = {}, text) {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs))
    el.setAttribute(key, String(value));
  if (text !== undefined) el.textContent = text;
  return el;
}
export function renderGraph(container, frame) {
  container.replaceChildren();
  if (!frame?.graph) {
    const empty = document.createElement("p");
    empty.className = "trace-empty";
    empty.textContent = "No graph at this step.";
    container.append(empty);
    return;
  }
  const graph = frame.graph,
    layout = graphLayout(graph),
    svg = svgElement("svg", {
      viewBox: `0 0 ${layout.width} ${layout.height}`,
      role: "img",
      "aria-label": `${graph.directed ? "Directed" : "Undirected"} graph with ${graph.vertices.length} vertices and ${graph.edges.length} edges`,
    });
  svg.style.minWidth = `${layout.width * 0.75}px`;
  const markerPrefix = `edge-${++renderId}-`;
  const defs = svgElement("defs");
  for (const [name, color] of Object.entries({
    normal: "#aaa3b3",
    selected: "#21866b",
    active: "#ce7c24",
  })) {
    const marker = svgElement("marker", {
      id: `${markerPrefix}${name}`,
      viewBox: "0 0 10 10",
      refX: 8,
      refY: 5,
      markerWidth: 5,
      markerHeight: 5,
      orient: "auto-start-reverse",
    });
    marker.append(
      svgElement("path", { d: "M 0 0 L 10 5 L 0 10 z", fill: color }),
    );
    defs.append(marker);
  }
  svg.append(defs);
  const positions = layout.positions;
  const edgeLayer = svgElement("g", { class: "graph-edges" }),
    leaderLayer = svgElement("g", { class: "graph-leaders" }),
    labelLayer = svgElement("g", { class: "graph-weights" });
  svg.append(edgeLayer, leaderLayer, labelLayer);
  const selected = new Set(frame.selected ?? []),
    visited = new Set(frame.visited ?? []),
    active = new Set(frame.active ?? []);
  for (const geometry of layout.edges) {
    const e = geometry.edge;
    const status =
      frame.currentEdge === e.id
        ? "active"
        : selected.has(e.id)
          ? "selected"
          : "normal";
    const color = { normal: "#aaa3b3", selected: "#21866b", active: "#ce7c24" }[
      status
    ];
    const path = svgElement("path", {
      d: geometry.path,
      fill: "none",
      stroke: color,
      "stroke-width": status === "normal" ? 1.6 : 3,
      ...(graph.directed
        ? { "marker-end": `url(#${markerPrefix}${status})` }
        : {}),
    });
    path.append(
      svgElement(
        "title",
        {},
        `${e.u} ${graph.directed ? "→" : "—"} ${e.v}: ${e.w}`,
      ),
    );
    edgeLayer.append(path);
    const { text: label, x: mx, y: my, width, height, anchor } = geometry.label;
    if (Math.hypot(mx - anchor.x, my - anchor.y) > 8)
      leaderLayer.append(
        svgElement("path", {
          d: `M ${anchor.x} ${anchor.y} L ${mx} ${my}`,
          stroke: color,
          "stroke-width": 1,
          "stroke-dasharray": "3 2",
          fill: "none",
        }),
      );
    labelLayer.append(
      svgElement("rect", {
        x: mx - width / 2,
        y: my - height / 2,
        width,
        height,
        rx: 3,
        fill: "#fff",
      }),
      svgElement(
        "text",
        {
          x: mx,
          y: my + 3,
          "text-anchor": "middle",
          class: "graph-weight",
          fill: color,
        },
        label,
      ),
    );
  }
  for (const [v, p] of positions) {
    const group = svgElement("g");
    group.append(svgElement("title", {}, v));
    group.append(
      svgElement("circle", {
        cx: p.x,
        cy: p.y,
        r: 19,
        fill: active.has(v)
          ? "#fff1d9"
          : visited.has(v)
            ? "#e3f1eb"
            : "#f6f3fb",
        stroke: active.has(v)
          ? "#ce7c24"
          : visited.has(v)
            ? "#21866b"
            : "#9e8cba",
        "stroke-width": active.has(v) ? 2.5 : 1.5,
      }),
    );
    group.append(
      svgElement(
        "text",
        { x: p.x, y: p.y + 4, "text-anchor": "middle", class: "graph-label" },
        v.length > 7 ? v.slice(0, 6) + "…" : v,
      ),
    );
    svg.append(group);
  }
  container.append(svg);
}
export function renderTable(container, columns, rows) {
  container.replaceChildren();
  if (!columns?.length) return;
  const table = document.createElement("table"),
    head = document.createElement("thead"),
    tr = document.createElement("tr");
  for (const value of columns) {
    const th = document.createElement("th");
    th.textContent = value;
    th.scope = "col";
    tr.append(th);
  }
  head.append(tr);
  table.append(head);
  const body = document.createElement("tbody");
  for (const row of rows ?? []) {
    const tr = document.createElement("tr");
    for (const value of row) {
      const td = document.createElement("td");
      td.textContent =
        typeof value === "number" && Number.isFinite(value)
          ? Number(value.toPrecision(8)).toString()
          : displayValue(value);
      tr.append(td);
    }
    body.append(tr);
  }
  table.append(body);
  container.append(table);
}
