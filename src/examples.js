const weighted =
  'G ← graph([["A", "B", 4], ["A", "C", 2], ["B", "C", 1], ["B", "D", 5], ["C", "D", 8], ["C", "E", 10], ["D", "E", 2]])';
const directed =
  'G ← graph([["A", "B", 4], ["A", "C", 2], ["B", "D", 5], ["C", "B", 1], ["C", "D", 8], ["D", "E", 2]], true)';
export const EXAMPLES = {
  "Prim — textbook notation": `${weighted}

define Prims(G):
    mst ← new Graph
    current_node ← random_node(G)
    mst.add(current_node)
    edges ← []
    while node_count(G) ≠ node_count(mst):
        for neighbour of current_node:
            edges.add(edge(neighbour, current_node))
        minEdge ← lightest edge in edges with exactly one endpoint in mst
        current_node ← node in minEdge not in mst
        mst.add(minEdge)
        mst.add(current_node)
    return mst

tree ← Prims(G)
total ← 0
for (u, v, w) in tree.edges:
    total ← total + w
print "MST weight:", total`,
  "Records and procedures": `procedure awardPoint(byref player):
    player.score ← player.score + 1

student ← {name: "Alex", score: 0}
call awardPoint(student)
print student.name, student.score

cost ← matrix(3, 3, 0)
for row from 1 to 3:
    for column from 1 to 3:
        cost[row, column] ← row * column
print cost`,
  "Recursive merge sort": `define mergeSort(values):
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

print mergeSort([8, 2, 5, 2, -1, 0])`,
  "Input and loops": `input n
total ← 0
for i from 1 to n
    total ← total + i
end for
print "Total:", total`,
  "Recursive factorial": `define factorial(n):
    if n <= 1 then
        return 1
    end if
    return n * factorial(n - 1)

print factorial(6)`,
  "Prim's algorithm": `${weighted}
result ← prim(G, "A")
print "MST weight:", result["totalWeight"]
print result["edges"]`,
  "Prim — custom pseudocode": `${weighted}
included ← set(["A"])
total ← 0
visit(G, "A")

while length(included) < length(vertices(G))
    best ← infinity
    chosen ← []
    for edge in edges(G)
        u ← edge[1]
        v ← edge[2]
        if contains(included, u) != contains(included, v) then
            if edge[3] < best then
                best ← edge[3]
                chosen ← edge
            end if
        end if
    end for
    if best = infinity then
        print "Disconnected graph"
        break
    end if
    add(included, chosen[1])
    add(included, chosen[2])
    total ← total + best
    selectEdge(G, chosen[1], chosen[2])
    visit(G, chosen[1])
    visit(G, chosen[2])
    trace("MST weight: " + total)
end while
print total`,
  "Breadth-first search": `${directed}
print bfs(G, "A")`,
  "Depth-first search": `${directed}
print dfs(G, "A")`,
  "BFS — custom pseudocode": `${directed}
frontier ← queue(["A"])
discovered ← set(["A"])
while not isEmpty(frontier)
    current ← dequeue(frontier)
    visit(G, current)
    print current
    for next in neighbours(G, current)
        if not contains(discovered, next) then
            add(discovered, next)
            enqueue(frontier, next)
            selectEdge(G, current, next)
        end if
    end for
end while`,
  Dijkstra: `${weighted}
result ← dijkstra(G, "A")
print result["distance"]`,
  "Dijkstra — custom pseudocode": `${weighted}

define shortestPaths(G, s):
    for all vertex in G:
        dist(vertex) ← infinity
    dist(s) ← 0
    q ← new min_priority_queue(G.vertices, dist(G.vertices))
    while q is not empty:
        u ← q.pop()
        if dist(u) = infinity:
            break
        visit(G, u)
        for all edges (u, v) of G:
            candidate ← dist(u) + weight(G, u, v)
            if candidate < dist(v):
                dist(v) ← candidate
                decreaseKey(q, v, dist(v))
                trace("Distance to " + v + ": " + dist(v))
    return dist

print shortestPaths(G, "A")`,
  "Bellman–Ford": `G ← graph([["A", "B", 4], ["A", "C", 5], ["B", "C", -2], ["C", "D", 3]], true)
result ← bellmanFord(G, "A")
print result["distance"]`,
  "Floyd–Warshall": `${directed}
distances ← floydWarshall(G)
print distances`,
  "Transitive closure": `${directed}
reachable ← transitiveClosure(G)
print reachable`,
  PageRank: `G ← graph([["A", "B"], ["A", "C"], ["B", "C"], ["C", "A"], ["D", "C"]], true)
rank ← pageRank(G, 0.85)
print rank`,
  Kruskal: `${weighted}
result ← kruskal(G)
print result["totalWeight"]`,
  "Topological sort": `${directed}
print topologicalSort(G)`,
};
