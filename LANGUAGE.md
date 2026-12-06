# Executable pseudocode

The editor executes a defined pseudocode dialect based on VCAA conventions. It does not interpret arbitrary English instructions. Graph and collection functions below are editor extensions, not official VCAA syntax.

Choose an example in the file sidebar, then **Run** or **F5**. The active file runs independently. **Stop** or **Shift+F5** terminates execution. Use **Graph / trace** to move forward or backward through recorded steps, inspect variables and tables, and highlight the corresponding source line. Editing the source clears the highlight; rerun to trace the new version.

## Values and statements

- Assignment: `x ← 3` or `x <- 3` (`=` and `:=` are also accepted for assignment).
- Numbers, quoted strings, `true`, `false`, `null`, `infinity` / `∞`, lists `[1, 2]`, dictionaries `{"A": 0}`.
- Operators: `+ - * / ^ mod div`, `× ÷`, comparisons `= != < > <= >=` and `≠ ≤ ≥`, `and or not`. Exponentiation associates right; `-2^2` is `-4`.
- `print expression` or `print "label", expression`. `print(expression)` also works.
- `input a, b` prompts for each value in the console. Enter a number, boolean, plain text, or JSON list.
- `//` and `#` introduce comments outside strings.
- Identifiers are case-sensitive. Keywords and built-in function names are case-insensitive.
- Lists and strings are indexed from **1**: `values[1]`. Assigning the next list index appends; other out-of-bounds indices are errors. Dictionaries use keys: `distance["A"]`.
- Lists, dictionaries, calls and parenthesised expressions may span several lines. Trailing commas are accepted. Comments on continuation lines are allowed; quoted strings themselves stay on one line. Trace lines refer to the start of a multiline statement.

```text
if x > 0 then
    print "positive"
else if x = 0 then
    print "zero"
else
    print "negative"
end if

for i from 1 to 5
    print i
end for

for i from 5 to 1 step -1
    print i
end for

for item in items
    print item
end for

while condition
    // statements
end while

repeat
    // statements
until condition
```

Counted loop endpoints are inclusive. The default step is 1. `break` and `continue` work in loops. A repeat loop executes at least once.

Colon-and-indentation blocks are also supported. Replace `if condition then` with `if condition:`, or end a `for` / `while` header with `:`; indent its body and omit the matching `end`. Use `else:` and `else if condition:` for alternatives. Keep indentation consistent (a tab counts as four spaces).

## Functions and recursion

```text
define factorial(n):
    if n <= 1 then
        return 1
    end if
    return n * factorial(n - 1)

print factorial(6)
```

Indent the entire function body. Alternatively, terminate the body with `end function`. Parameters and assigned variables are local; global values may be read. Collections are passed by reference. Functions can be recursive. A function without `return` returns `null`.

### Textbook forms

The following forms execute directly, with case-insensitive keywords:

```text
PROCEDURE increment(BYREF value)
    value ← value + 1
ENDPROCEDURE

LET score = 0
CALL increment(score)
SET nextScore TO score + 1
DISPLAY nextScore
```

`procedure` works like a function and may use indentation or `end procedure` / `ENDPROCEDURE`. `BYREF` (or `ref`) parameters write through to a caller variable, record field, list element or dictionary entry. An expression such as `a + 1` cannot be passed by reference. `BYVAL` is accepted for ordinary parameters; collections still share their contents, as with unmarked parameters.

Other supported forms:

- `ELSEIF` / `elif`, `ENDIF`, `ENDFOR`, `ENDWHILE`, `ENDFUNCTION`.
- Optional `DO` on for/while headers; `for i from n downto 1` defaults to step −1.
- `EXIT FOR`, `EXIT WHILE` and `EXIT REPEAT` exit the innermost loop, like `break`.
- Simultaneous assignment: `a, b ← b, a` or `a, b ← pair()`. Addresses and values are evaluated before any writes.
- `swap a, b`, tuple values `(a, b)`, tuple returns `return a, b`.
- Destructured iteration: `for (u, v, w) in edges(G):`. Two variables may be used to ignore the weight.
- `nil` / `none` aliases for null; `condition is true`, `condition is not false`; `xor` and `∧ ∨ ¬`.

Records are dictionaries with field notation. For example, `person ← {name: "Alex", score: 0}` and `person.score ← person.score + 1`. `record()` creates an empty record. `array(n, initialValue)` makes a 1-based list (default value 0). `matrix(rows, columns, initialValue)` makes independent rows; use `table[row, column]` or `table[row][column]`.

`{1, 2, 3}` is a set; `∅`, `emptyset` and `set()` create empty sets. **`{}` remains an empty dictionary.** Use `∈` / `in`, `∉` / `not in`, `∪` / `union`, `∩` / `intersection`, and `difference` / set subtraction. Lists concatenate with `+`. Lists, records and sets compare by contents, including nested values.

## Graphs

**New graph…** opens a setup dialog. Enter one edge per line, such as `A B 4`; commas also work. An omitted weight means 1. Labels in this dialog cannot contain spaces or commas; use quoted labels in pseudocode when you need them. Add isolated vertices in **Additional vertices**, choose directed/undirected edges, and select an algorithm and start vertex. The preview and generated pseudocode update as you type. Duplicate edges are reported rather than silently replaced in this dialog.

To run your own function, define it in the active file, open **New graph…**, choose it under **Your functions**, and set its comma-separated argument expressions. **Add to current file** appends a graph constructor and `print yourFunction(...)`; your existing code remains intact and the addition can be undone. **Create file** makes a separate file for a built-in algorithm. You can also write the graph and function call yourself:

```text
G ← graph([["A", "B", 4], ["A", "C", 2], ["B", "C", 1]], false)
result ← prim(G, "A")
print result["totalWeight"]
```

Each edge is `[from, to, weight]`; omitted weights default to 1. The second argument is `true` for a directed graph, `false` for an undirected graph (the default). Labels are strings; numeric labels are converted to strings. Re-adding an edge updates its weight. Parallel edges are not supported. Isolated vertices can be added with `addVertex`.

| Function | Result / behaviour |
| --- | --- |
| `prim(G, start)` | Minimum spanning tree: `edges`, `totalWeight`. Rejects directed or disconnected graphs. |
| `kruskal(G)` | Minimum spanning tree with the same result fields and constraints. |
| `bfs(G, start)` | Visit order for the reachable component; traces the queue and tree edges. |
| `dfs(G, start)` | Visit order for the reachable component; traces the stack and tree edges. |
| `dijkstra(G, start)` | `distance` and `predecessor` dictionaries. Rejects negative weights. |
| `bellmanFord(G, start)` | Same result; supports negative weights and rejects reachable negative cycles. |
| `floydWarshall(G)` | Nested distance dictionary: `result["A"]["B"]`. Rejects negative cycles. |
| `transitiveClosure(G)` | Nested boolean reachability dictionary, including zero-length paths from a vertex to itself. |
| `pageRank(G, damping)` | Rank dictionary. Damping defaults to 0.85; dangling mass is distributed uniformly. Edge weights are ignored. Up to 100 iterations, stopping at L1 change below 1e-9. |
| `topologicalSort(G)` | Vertex ordering. Requires a directed acyclic graph. |

Equal choices are resolved deterministically by vertex label (or sorted edge labels for spanning trees). Unreachable distances are infinity. Named algorithms produce their own trace tables: distances and predecessors, matrices, or rank values.

### Write your own graph algorithm

| Operation | Behaviour |
| --- | --- |
| `vertices(G)` | Sorted list of labels. |
| `edges(G)` | List of `[u, v, weight]` edges. An undirected edge appears once. |
| `neighbours(G, u)` | Sorted outgoing neighbours (both directions for undirected graphs). |
| `weight(G, u, v)` | Edge weight, or infinity if no edge exists. |
| `addVertex(G, label)` | Add a vertex. |
| `addEdge(G, u, v, weight)` | Add/update an edge; omitted weight defaults to 1. |
| `removeEdge(G, u, v)` | Remove an edge. |
| `visit(G, u)` | Mark a vertex visited in the graph trace. |
| `selectEdge(G, u, v)` | Mark an existing edge selected in the graph trace. |
| `trace("message")` | Record a labelled step with current variables. |

The sidebar includes editable Prim, BFS, and Dijkstra implementations using these operations. The visualiser displays the most recently used graph. Green edges/vertices are selected/visited; orange marks the current operation. Graph layout does not affect edge weights.

Annotations are retained separately for each graph. Priority-queue watches show the values and priorities in extraction order. Trace playback speed is adjustable; a notice appears if the source has changed since the recorded run.

Textbook-style aliases are accepted: `G.vertices`, `G.edges`, `for all vertex in G:`, and `for all edges (u, v) of G:` (iterates over neighbours `v` of an existing `u`). `dist(v) ← value` creates/updates a dictionary, and `dist(v)` reads it; `dist(G.vertices)` returns priorities in vertex order. `l(u, v)` reads the weight in the active graph; prefer `weight(G, u, v)` when using multiple graphs. Define a function and call it with a graph and start vertex, as in the custom Dijkstra example.

These additional graph expressions support handwritten Prim-style algorithms:

```text
for neighbour of current_node:
    candidates.add(edge(neighbour, current_node))
chosen ← lightest edge in candidates with exactly one endpoint in mst
next ← node in chosen not in mst
mst.add(chosen)
```

`lightest edge in candidates` also works without the endpoint filter. These are parsed operations over your collections; they do not substitute a prebuilt Prim implementation. If no eligible edge exists, execution reports an error rather than guessing. The equivalent functions are `lightestEdge(candidates, mst)` and `outsideEndpoint(chosen, mst)`.

Inside a function, implicit graph operations (`edge(u, v)`, `l(u, v)` and `for neighbour of u`) use the **first graph argument passed to that function**, even if it creates an MST/result graph. Outside functions they use the active graph. Explicit `neighbours(G, u)` and `weight(G, u, v)` are preferable when multiple input graphs are involved. `edge(u, v, weight)` can supply a weight directly. `random_node(G)` chooses a random vertex; `node_count(G)` counts vertices. `G.nodes` / `G.V` alias vertices and `G.E` aliases edges. Edge tuples expose `.u`, `.v`, `.w` / `.weight`. Membership in a graph accepts a vertex label or an edge tuple.

The **Prim — textbook notation** example runs this style, and **Dijkstra — custom pseudocode** demonstrates dictionary/priority-queue notation. Arbitrary English instructions outside these documented forms still need to be expressed in executable statements.

## Collections

`list()`, `queue()`, and `stack()` create lists; an optional initial list is copied. `set()` accepts an optional list. `map()` / `dictionary()` create empty dictionaries.

- `length(collection)` / `size(collection)`, `contains(collection, value)`, `isEmpty(collection)`.
- `append(list, value)` / `push(list, value)`; `pop(list)` removes the last element.
- `enqueue(queue, value)`; `dequeue(queue)` removes the first element. `peek(list)` reads the first element.
- `priorityQueue()`, `enqueue(queue, value, priority)`, `extractMin(queue)`, `decreaseKey(queue, value, newPriority)`. Equal priorities retain insertion order. Infinity is allowed. `new min_priority_queue(values, priorities)` initializes a queue from two lists. `decreaseKey(q, dist(v))` is a shorthand for `decreaseKey(q, v, dist(v))`.
- `add(set, value)`, `remove(set, value)`. `remove(list, value)` removes the first matching value.
- Dictionary assignment `d[key] ← value`; `keys(d)` returns keys; `remove(d, key)` removes a key.
- `sort(list)` and `reverse(list)` return copies. `range(start, end, step)` returns an inclusive list, with default step 1.

Collection methods are also accepted: `q.enqueue(value)`, `q.pop()` (minimum item for a priority queue; last item for a list), `s.add(value)`, `q.decreaseKey(value, priority)`, and the other mutation helpers above. `q is empty` and `q is not empty` test emptiness. `value in collection` and `value not in collection` test membership. `new Graph`, `new Set`, and `new Queue` create empty collections. `G.add(label)` adds a vertex; `G.add([u, v, weight])` adds an edge.

## Number and text helpers

`abs`, `sqrt`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `floor`, `ceil`, `round`, `exp`, `ln`, `log` (base 10), `min`, `max`, `sum`, `mean`, `randominteger(low, high)`, `random()`, `number(value)`, `string(value)`. Trigonometric functions use radians. Constants include `pi` / `π` and `e` (unless a variable named `e` is assigned).

## Execution limits

Programs run in a dedicated Web Worker, with no `eval` or JavaScript access from pseudocode. Each run is limited to 250,000 interpreter operations, 10 seconds of execution (excluding time waiting for input), recursion depth 100, and 1,000 output lines / 200,000 output characters. Lists and sets are limited to 10,000 entries; graphs to 40 vertices and 400 edges. The first 2,000 trace frames are retained; execution continues after the trace cap. These limits keep the editor responsive. Only the active file runs; cross-file imports and arbitrary prose are not executable.
