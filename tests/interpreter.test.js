import { test } from "node:test";
import assert from "node:assert/strict";
import { runProgram, parseProgram } from "../src/interpreter.js";
import { initialDocument } from "../src/language.js";
import { EXAMPLES } from "../src/examples.js";
import { graphFromText, graphProgram } from "../src/graph-setup.js";
async function run(code, options = {}) {
  const output = [];
  const result = await runProgram(code, {
    onOutput: (s) => output.push(s),
    ...options,
  });
  return { ...result, output };
}

test("user-written functions execute with a supplied graph and multiline expressions", async () => {
  const ownCode = `define totalEdgeWeight(network):
    total ← 0
    for item in edges(network):
        total ← total + item[3]
        selectEdge(network, item[1], item[2])
    return total
`;
  const graph = graphFromText("A B 4\nB C -2\nC A 0", "Isolated", true);
  const setup = graphProgram(graph, {
    variable: "network",
    algorithm: "custom",
    functionName: "totalEdgeWeight",
    args: "network",
  });
  const result = await run(ownCode + "\n" + setup);
  assert.deepEqual(result.output, ["2"]);
  assert.equal(result.frames.at(-1).selected.length, 3);
  assert.equal(result.frames.at(-1).graph.vertices.length, 4);
});

test("multiline collections and calls allow comments and trailing commas", async () => {
  const result = await run(`values ← [
    1, // first
    2,
    3,
]
d ← {
    "total": sum(
        values,
    ),
}
print d["total"]`);
  assert.deepEqual(result.output, ["6"]);
  assert.equal(result.frames.at(-1).line, 11);
  assert.throws(
    () => parseProgram("x ← [\n  1,\n  2"),
    (error) => error.line === 1 && /Unclosed/.test(error.message),
  );
  assert.throws(
    () => parseProgram("x ← [\n  1)\n]"),
    (error) => error.line === 2 && /Unmatched/.test(error.message),
  );
});

test("quoted punctuation and keywords remain ordinary string data", async () => {
  const result = await run(
    'print "("\nprint ["]", "(", "and", "="]\nd ← {"}": 2}\nprint d["}"]\nx ← "else"\nprint x',
  );
  assert.deepEqual(result.output, ["(", "[], (, and, =]", "2", "else"]);
});

test("graph annotations stay with their own graph and priority queue contents are inspectable", async () => {
  const result = await run(
    'G ← graph([["A", "B"]])\nvisit(G, "A")\nselectEdge(G, "A", "B")\nH ← graph([["X", "Y"]])\nvisit(H, "X")\nvisit(G, "B")\nq ← priorityQueue()\nenqueue(q, "B", 4)\nenqueue(q, "A", 1)\nprint q',
  );
  assert.deepEqual(
    result.frames.find((frame) => frame.label === "Visit X").visited,
    ["X"],
  );
  assert.deepEqual(
    result.frames.find((frame) => frame.label === "Visit B").visited,
    ["A", "B"],
  );
  assert.equal(
    result.frames.find((frame) => frame.label === "Visit B").selected.length,
    1,
  );
  assert.deepEqual(result.output, ["PriorityQueue([A: 1, B: 4])"]);
});
test("the existing editor example runs unchanged", async () =>
  assert.deepEqual((await run(initialDocument)).output, ["24"]));
test("arithmetic, booleans, strings, comments, and unicode operators", async () => {
  const r = await run(
    'x <- 2\ny ← -2^2\nprint x × 3 + 1, y, 2^3^2\nif x <= 2 and not x = 0 then\n    print "<- // unchanged", true\nend if',
  );
  assert.deepEqual(r.output, ["7 -4 512", "<- // unchanged true"]);
});
test("inclusive counted loops, foreach, while, repeat, and early loop control", async () => {
  const r = await run(
    "total ← 0\nfor i from 5 to 1 step -2\n    total ← total + i\nend for\nfor each n in [1, 2, 3]\n    if n = 2 then\n        continue\n    end if\n    total ← total + n\nend for\nwhile total < 20\n    total ← total + 1\nend while\nrepeat\n    total ← total - 1\nuntil total = 18\nprint total",
  );
  assert.deepEqual(r.output, ["18"]);
});
test("recursive functions have local variables and return values", async () => {
  const r = await run(
    "define factorial(n):\n    if n <= 1 then\n        return 1\n    end if\n    return n * factorial(n - 1)\nn ← 7\nprint factorial(5), n",
  );
  assert.deepEqual(r.output, ["120 7"]);
});
test("list indexing and assignment support an ordinary sorting algorithm", async () => {
  const r = await run(
    "a ← [8, 2, 5, 1]\nfor i from 1 to length(a)\n    for j from 1 to length(a) - i\n        if a[j] > a[j+1] then\n            temp ← a[j]\n            a[j] ← a[j+1]\n            a[j+1] ← temp\n        end if\n    end for\nend for\nprint a",
  );
  assert.deepEqual(r.output, ["[1, 2, 5, 8]"]);
});
test("input waits for values and preserves source line errors", async () => {
  const r = await run("input n\nprint n * 2", {
    onInput: async (name) => {
      assert.equal(name, "n");
      return "6";
    },
  });
  assert.deepEqual(r.output, ["12"]);
  await assert.rejects(
    () => run("x ← 1\nprint missing"),
    (e) => e.line === 2 && /Unknown variable/.test(e.message),
  );
  await assert.rejects(() => run("a ← [1]\nprint a[0]"), /outside/);
});
test("graph calls return usable results and detailed graph traces", async () => {
  const r = await run(
    'G ← graph([["A", "B", 3], ["A", "C", 1], ["C", "B", 1]])\nr ← prim(G, "A")\nprint r["totalWeight"]\nfor e in edges(G)\n    print e\nend for',
  );
  assert.equal(r.output[0], "2");
  assert.equal(r.output.length, 4);
  assert.ok(r.frames.some((f) => f.graph && f.selected?.length === 2));
});
test("custom graph traversal can use dictionaries, sets, queues, and trace annotations", async () => {
  const r = await run(
    'G ← graph([["A", "B"], ["B", "C"]])\nq ← queue(["A"])\nseen ← set(["A"])\nwhile not isEmpty(q)\n    u ← dequeue(q)\n    visit(G, u)\n    for v in neighbours(G, u)\n        if not contains(seen, v) then\n            add(seen, v)\n            enqueue(q, v)\n            selectEdge(G, u, v)\n        end if\n    end for\nend while\nprint length(seen)',
  );
  assert.deepEqual(r.output, ["3"]);
  assert.equal(r.frames.at(-1).selected.length, 2);
});
test("priority queue order and dictionary updates", async () => {
  const r = await run(
    'q ← priorityQueue()\nenqueue(q, "C", 5)\nenqueue(q, "B", 1)\nd ← {}\nd["start"] ← 0\nprint extractMin(q), d["start"]',
  );
  assert.deepEqual(r.output, ["B 0"]);
});
test("malformed programs, infinite loops, and arbitrary JavaScript are rejected", async () => {
  assert.throws(() => parseProgram("if true then\nprint 1"), /Missing end if/);
  await assert.rejects(
    () => run("while true\nend while", { maxSteps: 30 }),
    /Execution limit/,
  );
  await assert.rejects(() => run("print window.location"), /Unknown variable/);
  await assert.rejects(
    () => run("x ← []\nprint x.constructor()"),
    /Unknown method/,
  );
  await assert.rejects(
    () => run('fetch("https://example.com")'),
    /Unknown function/,
  );
  await assert.rejects(() => run("print 1 / 0"), /Division by zero/);
});
test("every supplied example executes and custom Prim matches the native MST result", async () => {
  for (const [name, source] of Object.entries(EXAMPLES)) {
    const result = await run(source, { onInput: async () => "5" });
    assert.ok(result.output.length > 0, name);
    if (name === "Prim — custom pseudocode")
      assert.equal(result.output.at(-1), "10");
    if (name === "Dijkstra — custom pseudocode")
      assert.equal(result.output.at(-1), "{A: 0, B: 3, C: 2, D: 8, E: 10}");
  }
});

test("colon blocks nest, choose else branches, and preserve line numbers", async () => {
  const r = await run(
    "total ← 0\nfor i from 3 to 1 step -1:\n    if i = 3:\n        total ← 10\n    else if i = 2:\n        total ← total + 20\n    else:\n        while total < 32:\n            total ← total + 1\nprint total",
  );
  assert.deepEqual(r.output, ["32"]);
  await assert.rejects(
    () => run("if true:\n    print missing"),
    (e) => e.line === 2 && /Unknown variable/.test(e.message),
  );
  assert.throws(() => parseProgram("while true:\nprint 1"), /Indent/);
  assert.deepEqual(
    (
      await run(
        "for i from 1 to 2\n    for j from 1 to 2:\n        print i*j\nend for",
      )
    ).output,
    ["1", "2", "2", "4"],
  );
});

test("textbook Dijkstra notation supports dictionaries, graph iteration, and decrease-key", async () => {
  const r = await run(`define dijkstra(G, s):
    for all vertex in G:
        dist(vertex) = inf
    dist(s) = 0
    q = new min_priority_queue(G.vertices, dist(G.vertices))
    while q is not empty:
        minvertex = q.pop()
        for all edges (minvertex, v) of G:
            if dist(v) > dist(minvertex) + l(minvertex, v):
                dist(v) = dist(minvertex) + l(minvertex, v)
                decreasekey(q, dist(v))
    return dist
G ← graph([["A", "B", 9], ["A", "C", 2], ["C", "B", 1]])
addVertex(G, "Z")
print dijkstra(G, "A")`);
  assert.deepEqual(r.output, ["{A: 0, B: 3, C: 2, Z: ∞}"]);
});

test("collection methods, membership, and queue priorities handle decreases safely", async () => {
  const r = await run(
    'q ← new min_priority_queue(["A", "B", "C"], [inf, 8, 8])\nq.decreaseKey("A", 1)\nprint q.pop(), q.pop(), q.pop(), q is empty\ns ← new Set\ns.add("A")\nprint "B" not in s, "A" in s\nG ← new Graph\nG.add("Z")\nG.add(["A", "B", 2])\nprint G.vertices, G.edges',
  );
  assert.deepEqual(r.output, [
    "A B C true",
    "true true",
    "[A, B, Z] [[A, B, 2]]",
  ]);
  await assert.rejects(
    () =>
      run('q ← priorityQueue()\nenqueue(q, "A", 2)\ndecreaseKey(q, "A", 3)'),
    /cannot increase/,
  );
  await assert.rejects(
    () => run('q ← priorityQueue()\ndecreaseKey(q, "A", 1)'),
    /does not contain/,
  );
});
