import { displayValue } from "./interpreter.js";
const NS = "http://www.w3.org/2000/svg";
let renderId = 0;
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
    empty.textContent =
      "No graph at this step. Variables are shown on the right.";
    container.append(empty);
    return;
  }
  const graph = frame.graph,
    svg = svgElement("svg", {
      viewBox: "0 0 560 360",
      role: "img",
      "aria-label": `${graph.directed ? "Directed" : "Undirected"} graph with ${graph.vertices.length} vertices and ${graph.edges.length} edges`,
    });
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
  const positions = new Map(
    graph.vertices.map((v, i) => {
      const angle = (2 * Math.PI * i) / graph.vertices.length - Math.PI / 2;
      return [
        v,
        graph.vertices.length === 1
          ? { x: 280, y: 180 }
          : { x: 280 + 210 * Math.cos(angle), y: 180 + 135 * Math.sin(angle) },
      ];
    }),
  );
  const selected = new Set(frame.selected ?? []),
    visited = new Set(frame.visited ?? []),
    active = new Set(frame.active ?? []);
  for (const e of graph.edges) {
    const a = positions.get(e.u),
      b = positions.get(e.v);
    if (!a || !b) continue;
    const status =
      frame.currentEdge === e.id
        ? "active"
        : selected.has(e.id)
          ? "selected"
          : "normal";
    const color = { normal: "#aaa3b3", selected: "#21866b", active: "#ce7c24" }[
      status
    ];
    let d, mx, my;
    if (e.u === e.v) {
      d = `M ${a.x - 12} ${a.y - 12} C ${a.x - 60} ${a.y - 80}, ${a.x + 60} ${a.y - 80}, ${a.x + 12} ${a.y - 12}`;
      mx = a.x;
      my = a.y - 55;
    } else {
      const dx = b.x - a.x,
        dy = b.y - a.y,
        len = Math.hypot(dx, dy),
        ux = dx / len,
        uy = dy / len;
      const x1 = a.x + ux * 20,
        y1 = a.y + uy * 20,
        x2 = b.x - ux * 23,
        y2 = b.y - uy * 23;
      const curve =
          graph.directed &&
          graph.edges.some((other) => other.u === e.v && other.v === e.u)
            ? 32
            : 0,
        cx = (a.x + b.x) / 2 - uy * curve,
        cy = (a.y + b.y) / 2 + ux * curve;
      d = curve
        ? `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`
        : `M ${x1} ${y1} L ${x2} ${y2}`;
      mx = (x1 + 2 * cx + x2) / 4;
      my = (y1 + 2 * cy + y2) / 4;
    }
    const path = svgElement("path", {
      d,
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
    svg.append(path);
    const label = displayValue(e.w);
    svg.append(
      svgElement("rect", {
        x: mx - label.length * 3.7 - 4,
        y: my - 10,
        width: label.length * 7.4 + 8,
        height: 18,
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
