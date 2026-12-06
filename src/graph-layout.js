const intersects = (a, b, gap = 5) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 + gap &&
  Math.abs(a.y - b.y) < (a.height + b.height) / 2 + gap;

function crossingCount(order, edges) {
  const index = new Map(order.map((v, i) => [v, i]));
  let count = 0;
  for (let i = 0; i < edges.length; i++) {
    const [a, b] = [index.get(edges[i].u), index.get(edges[i].v)].sort(
      (x, y) => x - y,
    );
    for (let j = i + 1; j < edges.length; j++) {
      const c = index.get(edges[j].u),
        d = index.get(edges[j].v);
      if (a === c || a === d || b === c || b === d || a === b || c === d)
        continue;
      if ((a < c && c < b) !== (a < d && d < b)) count++;
    }
  }
  return count;
}

function vertexOrder(graph) {
  const order = [...graph.vertices];
  // Small classroom graphs benefit from reordering the circle to remove crossings.
  // Keep the first vertex fixed so equivalent rotations do not move the drawing.
  if (order.length > 12) return order;
  let best = crossingCount(order, graph.edges);
  for (let pass = 0; pass < 4 && best; pass++) {
    let improved = false;
    for (let i = 1; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        [order[i], order[j]] = [order[j], order[i]];
        const count = crossingCount(order, graph.edges);
        if (count < best) {
          best = count;
          improved = true;
        } else [order[i], order[j]] = [order[j], order[i]];
      }
    }
    if (!improved) break;
  }
  return order;
}

function edgeGeometry(edge, graph, positions) {
  const a = positions.get(edge.u),
    b = positions.get(edge.v);
  if (edge.u === edge.v) {
    const p0 = { x: a.x - 12, y: a.y - 12 },
      p1 = { x: a.x - 60, y: a.y - 80 },
      p2 = { x: a.x + 60, y: a.y - 80 },
      p3 = { x: a.x + 12, y: a.y - 12 };
    return {
      edge,
      path: `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`,
      point(t) {
        const s = 1 - t;
        return {
          x:
            s ** 3 * p0.x +
            3 * s * s * t * p1.x +
            3 * s * t * t * p2.x +
            t ** 3 * p3.x,
          y:
            s ** 3 * p0.y +
            3 * s * s * t * p1.y +
            3 * s * t * t * p2.y +
            t ** 3 * p3.y,
        };
      },
    };
  }
  const length = Math.hypot(b.x - a.x, b.y - a.y),
    ux = (b.x - a.x) / length,
    uy = (b.y - a.y) / length,
    start = { x: a.x + ux * 20, y: a.y + uy * 20 },
    end = { x: b.x - ux * 23, y: b.y - uy * 23 },
    curve =
      graph.directed &&
      graph.edges.some((other) => other.u === edge.v && other.v === edge.u)
        ? 40
        : 0,
    control = {
      x: (a.x + b.x) / 2 - uy * curve,
      y: (a.y + b.y) / 2 + ux * curve,
    };
  return {
    edge,
    path: `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`,
    point(t) {
      const s = 1 - t;
      return {
        x: s * s * start.x + 2 * s * t * control.x + t * t * end.x,
        y: s * s * start.y + 2 * s * t * control.y + t * t * end.y,
      };
    },
  };
}

export function layoutGraph(graph) {
  const scale = Math.max(
      1,
      graph.vertices.length / 14,
      Math.sqrt(graph.edges.length / 18),
    ),
    width = Math.ceil(560 * scale),
    height = Math.ceil(360 * scale),
    order = vertexOrder(graph),
    positions = new Map(
      order.map((v, i) => {
        const angle = (2 * Math.PI * i) / order.length - Math.PI / 2;
        return [
          v,
          order.length === 1
            ? { x: width / 2, y: height / 2 }
            : {
                x: width / 2 + (width / 2 - 70) * Math.cos(angle),
                y: height / 2 + (height / 2 - 85) * Math.sin(angle),
              },
        ];
      }),
    ),
    edges = graph.edges.map((edge) => edgeGeometry(edge, graph, positions)),
    occupied = [...positions.values()].map((p) => ({
      ...p,
      width: 54,
      height: 46,
    }));
  for (const geometry of edges) {
    geometry.label = {
      text: String(geometry.edge.w),
      width: String(geometry.edge.w).length * 7.4 + 12,
      height: 22,
    };
    geometry.samples = Array.from({ length: 25 }, (_, i) =>
      geometry.point(i / 24),
    );
  }
  const inside = (box) =>
    box.x - box.width / 2 >= 8 &&
    box.x + box.width / 2 <= width - 8 &&
    box.y - box.height / 2 >= 8 &&
    box.y + box.height / 2 <= height - 8;
  const clear = (box) =>
    inside(box) && !occupied.some((other) => intersects(box, other));
  // Place the widest labels first. Try several points along the edge before moving
  // a label off the line; a short leader keeps any displaced label unambiguous.
  for (const geometry of [...edges].sort(
    (a, b) => b.label.width - a.label.width,
  )) {
    let best = null;
    for (const t of [0.5, 0.35, 0.65, 0.2, 0.8]) {
      const anchor = geometry.point(t),
        next = geometry.point(t + 0.01),
        length = Math.hypot(next.x - anchor.x, next.y - anchor.y) || 1,
        nx = -(next.y - anchor.y) / length,
        ny = (next.x - anchor.x) / length;
      for (const offset of [0, 20, -20, 36, -36, 56, -56, 80, -80]) {
        const box = {
          ...geometry.label,
          x: anchor.x + nx * offset,
          y: anchor.y + ny * offset,
          anchor,
        };
        if (!clear(box)) continue;
        const crossed = edges.filter(
          (other) =>
            other !== geometry &&
            other.samples.some((p) =>
              intersects(box, { ...p, width: 0, height: 0 }, 2),
            ),
        ).length;
        const score =
          crossed * 1000 + Math.abs(offset) + Math.abs(t - 0.5) * 70;
        if (!best || score < best.score) best = { ...box, score };
      }
    }
    if (!best) {
      const anchor = geometry.point(0.5);
      for (
        let y = 8 + geometry.label.height / 2;
        y <= height - 8 - geometry.label.height / 2;
        y += 12
      ) {
        for (
          let x = 8 + geometry.label.width / 2;
          x <= width - 8 - geometry.label.width / 2;
          x += 12
        ) {
          const box = { ...geometry.label, x, y, anchor },
            score = Math.hypot(x - anchor.x, y - anchor.y);
          if ((!best || score < best.score) && clear(box))
            best = { ...box, score };
        }
      }
    }
    if (!best) throw new Error("Graph labels need more drawing space");
    geometry.label = best;
    occupied.push(best);
  }
  for (const geometry of edges) delete geometry.samples;
  return { width, height, positions, edges };
}
