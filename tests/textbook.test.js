import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runProgram, parseProgram } from "../src/interpreter.js";

async function run(source, options = {}) {
  const output = [];
  const result = await runProgram(source, {
    onOutput: (line) => output.push(line),
    ...options,
  });
  return { ...result, output };
}

test("user Dijkstra with its own builtin-name definition returns shortest distances", async () => {
  const source = await readFile(
    new URL("./fixtures/dijkstra-user.pseudo", import.meta.url),
    "utf8",
  );
  const result = await run(source);
  assert.deepEqual(result.output, ["{A: 0, B: 3, C: 2, D: 8}"]);
  assert.ok(
    result.frames.some((frame) =>
      frame.variables.some(([name]) => name === "minvertex"),
    ),
    "the user function executes rather than the built-in algorithm",
  );
});

test("the handwritten Prim algorithm executes its English edge-selection operations", async () => {
  const result = await run(`define Prims(G):
    mst = new Graph
    current_node = random_node(G)
    mst.add(current_node)
    edges = []
    while node_count(G) ≠ node_count(mst):
        for neighbour of current_node:
            edges.add(edge(neighbour, current_node))
        minEdge = lightest edge in edges with exactly one endpoint in mst
        current_node = node in minEdge not in mst
        mst.add(minEdge)
        mst.add(current_node)
    return mst

G ← graph([["A", "B", 4], ["A", "C", 2], ["B", "C", 1], ["B", "D", 5], ["C", "D", 8], ["C", "E", 10], ["D", "E", 2]])
tree ← Prims(G)
total ← 0
for (u, v, w) in tree.edges:
    total ← total + w
print node_count(tree), length(tree.edges), total`);
  assert.deepEqual(result.output, ["5 4 10"]);
});

test("procedures support BYREF scalar, record, list and dictionary arguments", async () => {
  const result = await run(`PROCEDURE increment(BYREF value)
    value ← value + 1
ENDPROCEDURE
PROCEDURE twice(BYREF value)
    CALL increment(value)
    CALL increment(value)
ENDPROCEDURE
x ← 1
a ← [4]
item ← {count: 8}
d ← {"A": 10}
CALL twice(x)
CALL increment(a[1])
CALL increment(item.count)
CALL increment(d("A"))
print x, a[1], item.count, d("A")`);
  assert.deepEqual(result.output, ["3 5 9 11"]);
  await assert.rejects(
    () => run("procedure p(byref x):\n    x ← 2\np(1+2)"),
    /BYREF/,
  );
});

test("parallel assignment and tuple returns evaluate addresses before writing", async () => {
  const result = await run(`define pair(a, b):
    return b, a
x, y ← pair(2, 7)
a ← [10, 20]
i ← 1
i, a[i] ← 2, 99
swap x, y
print x, y, i, a
d ← {}
d("A"), d("B") ← 3, 4
print d`);
  assert.deepEqual(result.output, ["2 7 2 [99, 20]", "{A: 3, B: 4}"]);
});

test("records, matrices, ELSEIF, DO and DOWNTO run a standard table calculation", async () => {
  const result = await run(`LET table = matrix(3, 3, 0)
FOR i FROM 3 DOWNTO 1 DO
    FOR j FROM 1 TO 3 DO
        table[i, j] ← i * j
    ENDFOR
ENDFOR
SET answer TO record()
answer.value ← table[2, 3]
IF answer.value = 0 THEN
    DISPLAY "zero"
ELSEIF answer.value = 6 THEN
    DISPLAY "six"
ELSE
    DISPLAY "other"
ENDIF
print table[3, 3]`);
  assert.deepEqual(result.output, ["six", "9"]);
});

test("set literals, algebra, membership and structural equality work on values", async () => {
  const result = await run(`A ← {1, 2, 3}
B ← {3, 4}
print A ∪ B, A ∩ B, A - B
print 2 ∈ A, 9 ∉ A, ∅ = set()
pairs ← {(1, 2), (1, 2)}
add(pairs, [1, 2])
print length(pairs), [1, 2] in pairs
remove(pairs, [1, 2])
print pairs is empty, true is not false, true XOR false
print {name: "Ada", marks: [3, 4]} = {name: "Ada", marks: [3, 4]}`);
  assert.deepEqual(result.output, [
    "{1, 2, 3, 4} {3} {1, 2}",
    "true true true",
    "1 true",
    "true true true",
    "true",
  ]);
});

test("a recursive merge sort uses ordinary pseudocode, tuple assignment and lists", async () => {
  const result = await run(`define mergeSort(values):
    if length(values) <= 1:
        return values
    middle ← length(values) div 2
    left, right ← [], []
    for i from 1 to length(values):
        if i <= middle:
            append(left, values[i])
        else:
            append(right, values[i])
    left ← mergeSort(left)
    right ← mergeSort(right)
    merged ← []
    while left is not empty and right is not empty:
        if left[1] <= right[1]:
            append(merged, dequeue(left))
        else:
            append(merged, dequeue(right))
    return merged + left + right
print mergeSort([8, 2, 5, 2, -1, 0])`);
  assert.deepEqual(result.output, ["[-1, 0, 2, 2, 5, 8]"]);
});

test("graph context belongs to the function even when it creates a result graph", async () => {
  const result = await run(`define copyWeights(source):
    result ← new Graph
    for (u, v) in source.E:
        result.add(edge(u, v))
    return result
G ← graph([["A", "B", 7], ["B", "C", 3]])
H ← copyWeights(G)
print H.edges
print "A" in H, ["A", "B", 7] in H`);
  assert.deepEqual(result.output, ["[[A, B, 7], [B, C, 3]]", "true true"]);
});

test("unsupported syntax and disconnected edge selection produce actionable errors", async () => {
  await assert.rejects(
    () =>
      run(
        'G ← graph([["A", "B"]])\nS ← set(["A", "B"])\ne ← lightest edge in edges(G) with exactly one endpoint in S',
      ),
    (error) => error.line === 3 && /No eligible edge/.test(error.message),
  );
  assert.throws(
    () => parseProgram("procedure p(1bad)\nprint 1\nendprocedure"),
    /parameter/,
  );
  await assert.rejects(() => run("print array(-1)"), /array size/);
  await assert.rejects(() => run("print matrix(200, 200)"), /10,000/);
});

test("algorithm titles remain descriptive and BYREF resolves an outer binding", async () => {
  const result = await run(`Algorithm: Prim's algorithm (class notes)
counter ← 0
procedure increment(byref n):
    n ← n + 1
procedure update():
    call increment(counter)
call update()
print counter`);
  assert.deepEqual(result.output, ["1"]);
});

test("BYREF evaluates a collection address once and writes to that element", async () => {
  const result = await run(`define nextIndex(indices):
    return dequeue(indices)
procedure increment(byref value):
    value ← value + 1
values ← [10, 20]
indices ← [1, 2]
call increment(values[nextIndex(indices)])
print values, indices`);
  assert.deepEqual(result.output, ["[11, 20] [2]"]);
});
