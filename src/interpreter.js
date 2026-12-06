import { Graph, isGraph, graphAlgorithm } from "./graphs.js";

export class PseudocodeError extends Error {
  constructor(message, line = 1) {
    super(message);
    this.name = "PseudocodeError";
    this.line = line;
  }
}
const fail = (message, line) => {
  throw new PseudocodeError(message, line);
};
function stripComment(text) {
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "#" || (c === "/" && text[i + 1] === "/"))
      return text.slice(0, i);
  }
  return text;
}
function tokens(text, line) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '"' || c === "'") {
      let value = "",
        closed = false;
      i++;
      while (i < text.length) {
        if (text[i] === c) {
          i++;
          closed = true;
          break;
        }
        if (text[i] === "\\") {
          i++;
          value += { n: "\n", t: "\t", r: "\r" }[text[i]] ?? text[i] ?? "";
          i++;
        } else value += text[i++];
      }
      if (!closed) fail("Unclosed string", line);
      out.push({ type: "value", value });
      continue;
    }
    const number = /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i.exec(
      text.slice(i),
    );
    if (number) {
      out.push({ type: "value", value: Number(number[0]) });
      i += number[0].length;
      continue;
    }
    const word = /^[a-zA-Z_π]\w*/.exec(text.slice(i));
    if (word) {
      const value = word[0],
        lower = value.toLowerCase();
      out.push(
        [
          "and",
          "or",
          "xor",
          "not",
          "mod",
          "div",
          "in",
          "union",
          "intersection",
          "difference",
        ].includes(lower)
          ? { type: "op", value: lower }
          : { type: "name", value },
      );
      i += value.length;
      continue;
    }
    if ("²³".includes(c)) {
      out.push(
        { type: "op", value: "^" },
        { type: "value", value: c === "²" ? 2 : 3 },
      );
      i++;
      continue;
    }
    if (c === "∞") {
      out.push({ type: "value", value: Infinity });
      i++;
      continue;
    }
    if ("∈∉∪∩∧∨¬".includes(c)) {
      out.push({
        type: "op",
        value: {
          "∈": "in",
          "∉": "notin",
          "∪": "union",
          "∩": "intersection",
          "∧": "and",
          "∨": "or",
          "¬": "not",
        }[c],
      });
      i++;
      continue;
    }
    if (c === "∅") {
      out.push({ type: "name", value: "emptyset" });
      i++;
      continue;
    }
    const two = text.slice(i, i + 2);
    if (["<=", ">=", "!=", "<>", "==", "<-", ":=", "**"].includes(two)) {
      out.push({
        type: "op",
        value: { "==": "=", "<>": "!=", "**": "^" }[two] ?? two,
      });
      i += 2;
      continue;
    }
    if ("+-*/^%=<>≤≥≠←×÷−()[]{},:.".includes(c)) {
      out.push({
        type: "op",
        value:
          { "≤": "<=", "≥": ">=", "≠": "!=", "×": "*", "÷": "/", "−": "-" }[
            c
          ] ?? c,
      });
      i++;
      continue;
    }
    fail(`Unexpected character "${c}"`, line);
  }
  return out;
}
const precedence = {
  or: 1,
  and: 2,
  xor: 2,
  "=": 3,
  "!=": 3,
  "<": 3,
  ">": 3,
  "<=": 3,
  ">=": 3,
  in: 3,
  notin: 3,
  union: 4,
  intersection: 4,
  difference: 4,
  "+": 4,
  "-": 4,
  "*": 5,
  "/": 5,
  "%": 5,
  mod: 5,
  div: 5,
  "^": 7,
};
class ExpressionParser {
  constructor(ts, line) {
    this.ts = ts;
    this.i = 0;
    this.line = line;
    this.depth = 0;
  }
  peek() {
    const token = this.ts[this.i];
    // Quoted punctuation is data, never a delimiter or an operator.
    return token?.type === "value" ? undefined : token?.value;
  }
  take(value) {
    if (this.peek() === value) {
      this.i++;
      return true;
    }
    return false;
  }
  expect(value) {
    if (!this.take(value)) fail(`Expected "${value}"`, this.line);
  }
  expression(min = 0) {
    if (++this.depth > 100) fail("Expression is nested too deeply", this.line);
    const token = this.ts[this.i++];
    if (!token) fail("Expected an expression", this.line);
    let left;
    if (token.type === "value") left = { kind: "literal", value: token.value };
    else if (
      token.value === "-" ||
      token.value === "+" ||
      token.value === "not"
    )
      left = {
        kind: "unary",
        op: token.value,
        value: this.expression(token.value === "not" ? 3 : 6),
      };
    else if (token.type === "name" && token.value.toLowerCase() === "new") {
      const name = this.ts[this.i++];
      if (name?.type !== "name")
        fail("Expected a collection type after new", this.line);
      left = {
        kind: "call",
        name: name.value,
        args: this.take("(") ? this.list(")") : [],
      };
    } else if (token.type === "name")
      left = { kind: "name", name: token.value };
    else if (token.value === "(") {
      const items = this.list(")");
      left = items.length === 1 ? items[0] : { kind: "list", items };
    } else if (token.value === "[") {
      left = { kind: "list", items: this.list("]") };
    } else if (token.value === "{") {
      if (this.peek() !== "}" && this.ts[this.i + 1]?.value !== ":") {
        left = { kind: "set", items: this.list("}") };
      } else {
        const entries = [];
        if (!this.take("}"))
          do {
            const key = this.ts[this.i++];
            if (!key || !["name", "value"].includes(key.type))
              fail("Expected a dictionary key", this.line);
            this.expect(":");
            entries.push([key.value, this.expression()]);
            if (this.take("}")) break;
            this.expect(",");
            if (this.take("}")) break;
          } while (true);
        left = { kind: "map", entries };
      }
    } else fail(`Unexpected "${token.value}" in expression`, this.line);
    while (this.i < this.ts.length) {
      left.line = this.line;
      if (this.peek() === "[") {
        this.i++;
        const indices = this.list("]");
        if (!indices.length) fail("Expected an index", this.line);
        for (const index of indices)
          left = { kind: "index", target: left, index, line: this.line };
        continue;
      }
      if (this.peek() === "(" && left.kind === "name") {
        this.i++;
        left = { kind: "call", name: left.name, args: this.list(")") };
        continue;
      }
      if (this.take(".")) {
        const field = this.ts[this.i++];
        if (field?.type !== "name")
          fail("Expected a field or method name", this.line);
        left = this.take("(")
          ? {
              kind: "method",
              target: left,
              name: field.value,
              args: this.list(")"),
            }
          : { kind: "property", target: left, name: field.value };
        continue;
      }
      if (String(this.peek()).toLowerCase() === "is" && min <= 3) {
        this.i++;
        const negate = String(this.peek()).toLowerCase() === "not";
        if (negate) this.i++;
        const value = String(this.peek()).toLowerCase();
        if (!["empty", "true", "false", "null"].includes(value))
          fail('After "is", use empty, true, false, or null', this.line);
        this.i++;
        left =
          value === "empty"
            ? { kind: "empty", target: left, negate }
            : {
                kind: "binary",
                op: negate ? "!=" : "=",
                left,
                right: {
                  kind: "literal",
                  value: value === "null" ? null : value === "true",
                  line: this.line,
                },
              };
        continue;
      }
      if (
        this.peek() === "not" &&
        this.ts[this.i + 1]?.value === "in" &&
        min <= 3
      ) {
        this.i += 2;
        left = {
          kind: "unary",
          op: "not",
          value: {
            kind: "binary",
            op: "in",
            left,
            right: this.expression(4),
            line: this.line,
          },
        };
        continue;
      }
      let op = this.peek(),
        implicit = false;
      if (
        ((this.ts[this.i]?.type === "name" &&
          !["true", "false"].includes(String(op).toLowerCase())) ||
          op === "(") &&
        !(op in precedence)
      ) {
        op = "*";
        implicit = true;
      }
      const p = precedence[op];
      if (p === undefined || p < min) break;
      if (!implicit) this.i++;
      const right = this.expression(op === "^" ? p : p + 1);
      left = { kind: "binary", op, left, right };
    }
    this.depth--;
    left.line = this.line;
    return left;
  }
  list(end) {
    const items = [];
    if (this.take(end)) return items;
    do {
      items.push(this.expression());
      if (this.take(end)) return items;
      this.expect(",");
      if (this.take(end)) return items;
    } while (true);
  }
  all() {
    const value = this.expression();
    if (this.i !== this.ts.length)
      fail(`Unexpected "${this.ts[this.i]?.value}"`, this.line);
    return value;
  }
}
const expr = (text, line) => {
  const ts = Array.isArray(text) ? text : tokens(text, line);
  const words = ts
    .map((token) =>
      token.type === "value" && typeof token.value === "string"
        ? JSON.stringify(token.value)
        : String(token.value),
    )
    .join(" ");
  let match;
  if (
    (match =
      /^(?:the\s+)?lightest\s+edge\s+in\s+(.+?)(?:\s+with\s+exactly\s+one\s+endpoint\s+in\s+(.+))?$/i.exec(
        words,
      ))
  )
    return {
      kind: "call",
      name: "lightestEdge",
      args: [expr(match[1], line), ...(match[2] ? [expr(match[2], line)] : [])],
      line,
    };
  if (
    (match =
      /^(?:the\s+)?(?:node|vertex|endpoint)\s+in\s+(.+?)\s+not\s+in\s+(.+)$/i.exec(
        words,
      ))
  )
    return {
      kind: "call",
      name: "outsideEndpoint",
      args: [expr(match[1], line), expr(match[2], line)],
      line,
    };
  return new ExpressionParser(ts, line).all();
};
function expressionList(text, line) {
  let ts = Array.isArray(text) ? text : tokens(text, line);
  if (
    ts[0]?.type === "op" &&
    ts[0]?.value === "(" &&
    ts.at(-1)?.type === "op" &&
    ts.at(-1)?.value === ")"
  ) {
    let level = 0,
      whole = true;
    for (let i = 0; i < ts.length - 1; i++) {
      if (ts[i].type === "op" && ts[i].value === "(") level++;
      if (ts[i].type === "op" && ts[i].value === ")") level--;
      if (level === 0) {
        whole = false;
        break;
      }
    }
    if (whole) ts = ts.slice(1, -1);
  }
  if (!ts.length) return [];
  const parser = new ExpressionParser(
    [...ts, { type: "op", value: ")" }],
    line,
  );
  const result = parser.list(")");
  if (parser.i !== parser.ts.length)
    fail("Unexpected text after arguments", line);
  return result;
}
const endPattern = (kind) => new RegExp(`^end\\s*${kind}\\s*$`, "i");
function logicalLines(source) {
  const lines = [],
    brackets = [];
  let pending = null;
  const matching = { ")": "(", "]": "[", "}": "{" };
  for (const [offset, raw] of source
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .entries()) {
    const text = stripComment(raw).trim(),
      line = offset + 1;
    if (!text) continue;
    if (!pending && /^algorithm\s*:/i.test(text)) continue;
    if (!pending)
      pending = {
        text: "",
        indent: raw.match(/^\s*/)[0].replace(/\t/g, "    ").length,
        line,
      };
    for (const token of tokens(text, line)) {
      if (token.type !== "op") continue;
      if (["(", "[", "{"].includes(token.value)) {
        brackets.push({ value: token.value, line });
        if (brackets.length > 100)
          fail("Expression is nested too deeply", line);
      } else if (Object.hasOwn(matching, token.value)) {
        if (brackets.at(-1)?.value !== matching[token.value])
          fail(`Unmatched "${token.value}"`, line);
        brackets.pop();
      }
    }
    pending.text += (pending.text ? " " : "") + text;
    if (!brackets.length) {
      lines.push(pending);
      pending = null;
    }
  }
  if (brackets.length)
    fail(`Unclosed "${brackets.at(-1).value}"`, brackets.at(-1).line);
  return lines;
}
export function parseProgram(source) {
  if (source.length > 500000)
    fail("Programs are limited to 500,000 characters");
  const lines = logicalLines(source);
  let i = 0,
    depth = 0;
  const block = (stop = () => false, minIndent = -1) => {
    if (++depth > 100) fail("Blocks are nested too deeply", lines[i]?.line);
    const body = [];
    while (
      i < lines.length &&
      !stop(lines[i].text) &&
      lines[i].indent > minIndent
    ) {
      const row = lines[i++],
        line = row.line;
      const text = row.text
        .replace(/^set\s+(.+?)\s+to\s+(.+)$/i, "$1 ← $2")
        .replace(/^elseif\b|^elif\b/i, "else if")
        .replace(/^(?:let|set)\s+/i, "")
        .replace(/^call\s+/i, "");
      let match, node;
      const indented = text.endsWith(":");
      const loopBody = (kind) => {
        const result = block(
          (t) => endPattern(kind).test(t),
          indented ? row.indent : -1,
        );
        if (indented && !result.length) fail("Indent the block body", line);
        if (
          endPattern(kind).test(lines[i]?.text ?? "") &&
          (!indented || lines[i].indent === row.indent)
        )
          i++;
        else if (!indented) fail(`Missing end ${kind}`, line);
        return result;
      };
      if (/^algorithm\s*:/i.test(text)) continue;
      if ((match = /^if\s+(.+?)(?:\s+then|:)\s*$/i.exec(text))) {
        const branches = [];
        let condition = expr(match[1], line),
          branchLine = line;
        while (true) {
          const branch = block(
            (t) => /^(else|elseif|elif)\b/i.test(t) || endPattern("if").test(t),
            indented ? row.indent : -1,
          );
          if (indented && !branch.length)
            fail("Indent the block body", branchLine);
          branches.push({ condition, body: branch, line: branchLine });
          if (i >= lines.length) {
            if (!indented) fail("Missing end if", line);
            break;
          }
          if (
            (!indented || lines[i].indent === row.indent) &&
            (match =
              /^(?:else\s+if|elseif|elif)\s+(.+?)(?:\s+then|:)\s*$/i.exec(
                lines[i].text,
              ))
          ) {
            condition = expr(match[1], lines[i].line);
            branchLine = lines[i++].line;
            continue;
          }
          break;
        }
        let otherwise = [];
        if (
          (!indented || lines[i]?.indent === row.indent) &&
          /^else\s*:?\s*$/i.test(lines[i]?.text)
        ) {
          i++;
          otherwise = block(
            (t) => endPattern("if").test(t),
            indented ? row.indent : -1,
          );
          if (indented && !otherwise.length) fail("Indent the else body", line);
        }
        if (
          endPattern("if").test(lines[i]?.text ?? "") &&
          (!indented || lines[i].indent === row.indent)
        )
          i++;
        else if (!indented) fail("Expected end if", lines[i]?.line ?? line);
        node = { kind: "if", branches, otherwise };
      } else if (
        (match =
          /^for\s+(?:(?:each|all)\s+)?\(([^)]+)\)\s+in\s+(.+?)(?:\s+do)?\s*:?$/i.exec(
            text,
          ))
      ) {
        const names = match[1].split(",").map((name) => name.trim());
        if (
          names.some((name) => !/^[_a-zA-Z]\w*$/.test(name)) ||
          new Set(names).size !== names.length
        )
          fail("Invalid loop variables", line);
        node = {
          kind: "foreach",
          names,
          values: expr(match[2], line),
          body: loopBody("for"),
        };
      } else if (
        (match = /^for\s+(?:each\s+)?([a-zA-Z_]\w*)\s+of\s+(.+?)\s*:?$/i.exec(
          text,
        ))
      ) {
        node = {
          kind: "foreach",
          name: match[1],
          values: {
            kind: "call",
            name: "neighbours",
            args: [expr(match[2], line)],
            line,
          },
          body: loopBody("for"),
        };
      } else if (
        (match =
          /^for\s+all\s+edges\s*\(\s*(\w+)\s*,\s*(\w+)\s*\)\s+of\s+(\w+)\s*:?$/i.exec(
            text,
          ))
      ) {
        node = {
          kind: "foreach",
          name: match[2],
          values: expr(`neighbours(${match[3]}, ${match[1]})`, line),
          body: loopBody("for"),
        };
      } else if (
        (match =
          /^for\s+(?:(?:each|all)\s+)?([a-zA-Z_]\w*)\s+in\s+(.+?)(?:\s+do)?\s*:?$/i.exec(
            text,
          ))
      ) {
        node = {
          kind: "foreach",
          name: match[1],
          values: expr(match[2], line),
          body: loopBody("for"),
        };
      } else if (
        (match =
          /^for\s+([a-zA-Z_]\w*)\s*(?:from\s+|←|<-|=)(.+?)\s+(to|downto)\s+(.+?)(?:\s+step\s+(.+?))?(?:\s+do)?\s*:?$/i.exec(
            text,
          ))
      ) {
        node = {
          kind: "for",
          name: match[1],
          from: expr(match[2], line),
          to: expr(match[4], line),
          step: expr(
            match[5] ?? (match[3].toLowerCase() === "downto" ? "-1" : "1"),
            line,
          ),
          body: loopBody("for"),
        };
      } else if ((match = /^while\s+(.+?)(?:\s+do)?\s*:?$/i.exec(text))) {
        node = {
          kind: "while",
          condition: expr(match[1], line),
          body: loopBody("while"),
        };
      } else if (/^repeat\s*:?$/i.test(text)) {
        const body = block((t) => /^until\b/i.test(t));
        if (!/^until\s+/i.test(lines[i]?.text ?? ""))
          fail("Missing until condition", line);
        node = {
          kind: "repeat",
          body,
          condition: expr(
            lines[i].text.replace(/^until\s+/i, ""),
            lines[i].line,
          ),
        };
        i++;
      } else if (
        (match =
          /^(?:define|function|procedure)\s+([a-zA-Z_]\w*)\s*\((.*?)\)\s*:?$/i.exec(
            text,
          ))
      ) {
        const declarations = match[2].trim()
          ? match[2].split(",").map((x) => x.trim())
          : [];
        const params = [],
          refParams = [];
        for (const declaration of declarations) {
          const parameter = /^(?:(byref|ref|byval)\s+)?([a-zA-Z_]\w*)$/i.exec(
            declaration,
          );
          if (!parameter)
            fail(
              "Use parameter names, optionally prefixed by BYREF or BYVAL",
              line,
            );
          params.push(parameter[2]);
          if (parameter[1] && parameter[1].toLowerCase() !== "byval")
            refParams.push(params.length - 1);
        }
        if (new Set(params).size !== params.length)
          fail("Invalid function parameters", line);
        let explicit = false;
        for (const r of lines.slice(i)) {
          if (
            r.indent <= row.indent &&
            /^(define|function|procedure)\b/i.test(r.text)
          )
            break;
          if (
            r.indent === row.indent &&
            /^end\s*(?:define|function|procedure)\s*$/i.test(r.text)
          ) {
            explicit = true;
            break;
          }
        }
        const body = block(
          (t) => /^end\s*(?:define|function|procedure)\s*$/i.test(t),
          explicit ? -1 : row.indent,
        );
        if (!body.length)
          fail("Indent the function body or close it with end function", line);
        if (explicit) {
          if (
            !/^end\s*(?:define|function|procedure)\s*$/i.test(
              lines[i]?.text ?? "",
            )
          )
            fail("Missing end function", line);
          i++;
        }
        node = { kind: "define", name: match[1], params, refParams, body };
      } else if (
        (match = /^(?:print|output|write|display)\b\s*(.*)$/i.exec(text))
      )
        node = { kind: "print", values: expressionList(match[1], line) };
      else if ((match = /^(?:input|read)\s+(.+)$/i.exec(text))) {
        const targets = expressionList(match[1], line);
        if (
          targets.some((x) => !["name", "index", "property"].includes(x.kind))
        )
          fail("Input expects variable names", line);
        node = { kind: "input", targets };
      } else if ((match = /^return(?:\s+(.+)|\((.*)\))?$/i.exec(text))) {
        const values = expressionList(match[1] ?? match[2] ?? "null", line);
        node = {
          kind: "return",
          value:
            values.length === 1
              ? values[0]
              : { kind: "list", items: values, line },
        };
      } else if (/^(break|continue)$/i.test(text))
        node = { kind: text.toLowerCase() };
      else if (/^exit\s+(for|while|repeat)$/i.test(text))
        node = { kind: "break" };
      else if ((match = /^swap\s+(.+)$/i.exec(text))) {
        const targets = expressionList(match[1], line);
        if (
          targets.length !== 2 ||
          targets.some(
            (target) =>
              !["name", "index", "property", "call"].includes(target.kind),
          )
        )
          fail("Use swap first, second with two assignable values", line);
        node = {
          kind: "assign",
          target: { kind: "targets", items: targets, line },
          value: { kind: "list", items: [targets[1], targets[0]], line },
        };
      } else {
        const ts = tokens(text, line);
        let level = 0,
          assignment = -1;
        for (let k = 0; k < ts.length; k++) {
          if (ts[k].type !== "op") continue;
          const v = ts[k].value;
          if (["(", "[", "{"].includes(v)) level++;
          if ([")", "]", "}"].includes(v)) level--;
          if (level === 0 && ["←", "<-", ":=", "="].includes(v)) {
            assignment = k;
            break;
          }
        }
        if (assignment >= 0) {
          const targets = expressionList(ts.slice(0, assignment), line);
          const target =
            targets.length === 1
              ? targets[0]
              : { kind: "targets", items: targets, line };
          if (
            targets.some(
              (target) =>
                !["name", "index", "call", "property"].includes(target.kind) ||
                (target.kind === "call" && target.args.length !== 1),
            )
          )
            fail(
              "Assignment must target a variable or collection element",
              line,
            );
          node = {
            kind: "assign",
            target,
            value:
              target.kind === "targets"
                ? {
                    kind: "list",
                    items: expressionList(ts.slice(assignment + 1), line),
                    line,
                    unpack: true,
                  }
                : expr(ts.slice(assignment + 1), line),
          };
        } else {
          if (/^(end|else|until)\b/i.test(text))
            fail(`Unexpected "${text}"`, line);
          node = { kind: "expression", value: expr(ts, line) };
        }
      }
      body.push({ ...node, line });
    }
    depth--;
    return body;
  };
  return block();
}

class Scope {
  constructor(parent = null) {
    this.parent = parent;
    this.graphContext = parent?.graphContext ?? null;
    this.values = new Map();
    this.functions = new Map();
    this.references = new Map();
  }
  get(name) {
    if (this.references.has(name)) return this.references.get(name).get();
    if (this.values.has(name)) return this.values.get(name);
    if (this.parent) return this.parent.get(name);
    throw new Error(`Unknown variable "${name}"`);
  }
  has(name) {
    return (
      this.references.has(name) ||
      this.values.has(name) ||
      Boolean(this.parent?.has(name))
    );
  }
  fn(name) {
    return this.functions.get(name) ?? this.parent?.fn(name);
  }
}
class Flow {
  constructor(kind, value) {
    this.kind = kind;
    this.value = value;
  }
}
class PriorityQueue {
  constructor() {
    this.items = [];
    this.serial = 0;
  }
}
export function displayValue(value, depth = 0) {
  if (depth > 5) return "…";
  if (value === Infinity) return "∞";
  if (value === -Infinity) return "−∞";
  if (value === null || value === undefined) return "null";
  if (isGraph(value))
    return `Graph(${value.nodes.size} vertices, ${value.links.length} edges, ${value.directed ? "directed" : "undirected"})`;
  if (value instanceof PriorityQueue)
    return `PriorityQueue([${value.items
      .slice(0, 40)
      .map(
        (item) =>
          `${displayValue(item.value, depth + 1)}: ${displayValue(item.priority, depth + 1)}`,
      )
      .join(", ")}${value.items.length > 40 ? ", …" : ""}])`;
  if (value instanceof Set)
    return `{${[...value]
      .slice(0, 40)
      .map((x) => displayValue(x, depth + 1))
      .join(", ")}}`;
  if (value instanceof Map)
    return `{${[...value]
      .slice(0, 40)
      .map(([k, v]) => `${k}: ${displayValue(v, depth + 1)}`)
      .join(", ")}}`;
  if (Array.isArray(value))
    return `[${value
      .slice(0, 50)
      .map((x) => displayValue(x, depth + 1))
      .join(", ")}${value.length > 50 ? ", …" : ""}]`;
  if (typeof value === "object")
    return `{${Object.entries(value)
      .slice(0, 40)
      .map(([k, v]) => `${k}: ${displayValue(v, depth + 1)}`)
      .join(", ")}}`;
  return String(value);
}
export function parseInput(text) {
  const clean = text.trim();
  if (clean === "") return "";
  if (/^(true|false)$/i.test(clean)) return clean.toLowerCase() === "true";
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(clean)) {
    const n = Number(clean);
    if (Number.isFinite(n)) return n;
  }
  if (clean.startsWith("[") || clean.startsWith('"')) {
    try {
      return JSON.parse(clean);
    } catch {
      throw new Error("Enter a number, text, boolean, or JSON list");
    }
  }
  return text;
}

export async function runProgram(source, options = {}) {
  const ast = parseProgram(source),
    root = new Scope(),
    frames = [];
  let steps = 0,
    outputs = 0,
    outputSize = 0,
    depth = 0,
    started = Date.now(),
    activeGraph = null,
    graphState = {},
    line = 1,
    truncated = false;
  const graphStates = new WeakMap();
  const activateGraph = (graph, reset = false) => {
    if (activeGraph) graphStates.set(activeGraph, graphState);
    activeGraph = graph;
    graphState = reset ? {} : (graphStates.get(graph) ?? {});
  };
  const tick = () => {
    if (++steps > (options.maxSteps ?? 250000))
      fail("Execution limit reached. Check for an infinite loop.", line);
    if (Date.now() - started > (options.maxTime ?? 10000))
      fail("Execution time limit reached.", line);
  };
  const record = (at, label, scope, extra = {}) => {
    if (frames.length >= (options.maxFrames ?? 2000)) {
      truncated = true;
      return;
    }
    if (extra.graph) graphState = extra;
    const visible = new Map(root.values);
    if (scope !== root) for (const [k, v] of scope.values) visible.set(k, v);
    for (const [k, ref] of scope.references) visible.set(k, ref.get());
    frames.push({
      ...(activeGraph ? { ...graphState, graph: activeGraph.snapshot() } : {}),
      ...extra,
      line: at,
      label,
      variables: [...visible]
        .slice(0, 100)
        .map(([name, value]) => [name, displayValue(value).slice(0, 600)]),
    });
  };
  const number = (v) => {
    if (typeof v !== "number" || Number.isNaN(v))
      throw new Error("Expected a number");
    return v;
  };
  const finite = (v) => {
    number(v);
    if (!Number.isFinite(v)) throw new Error("Expected a finite number");
    return v;
  };
  const collection = (v) => {
    if (!Array.isArray(v)) throw new Error("Expected a list");
    return v;
  };
  const graphFor = (scope) => {
    const graph = scope.graphContext ?? activeGraph;
    if (!graph)
      throw new Error("Supply a graph argument or create a graph first");
    return graph;
  };
  const equal = (a, b, pairs = new Map()) => {
    tick();
    if (a === b) return true;
    if (!a || !b || typeof a !== "object" || typeof b !== "object")
      return false;
    if (pairs.get(a)?.has(b)) return true;
    if (!pairs.has(a)) pairs.set(a, new Set());
    pairs.get(a).add(b);
    if (Array.isArray(a) && Array.isArray(b))
      return (
        a.length === b.length &&
        a.every((value, i) => equal(value, b[i], pairs))
      );
    if (a instanceof Map && b instanceof Map)
      return (
        a.size === b.size &&
        [...a].every(
          ([key, value]) => b.has(key) && equal(value, b.get(key), pairs),
        )
      );
    if (a instanceof Set && b instanceof Set)
      return (
        a.size === b.size &&
        [...a].every((value) =>
          [...b].some((other) => equal(value, other, new Map(pairs))),
        )
      );
    return false;
  };
  const includes = (container, value) => {
    if (isGraph(container))
      return Array.isArray(value)
        ? Boolean(container.edge(value[0], value[1]))
        : container.nodes.has(String(value));
    if (container instanceof Map) return container.has(value);
    if (typeof container === "string") return container.includes(String(value));
    return (
      container instanceof Set ? [...container] : collection(container)
    ).some((item) => equal(item, value));
  };
  const edgeTuple = (edge, scope) => {
    const tuple =
      edge instanceof Map
        ? [edge.get("u"), edge.get("v"), edge.get("weight") ?? edge.get("w")]
        : collection(edge);
    if (tuple.length < 2 || tuple.length > 3)
      throw new Error("An edge needs two endpoints and an optional weight");
    const weight = tuple[2] ?? graphFor(scope).edge(tuple[0], tuple[1])?.w;
    if (typeof weight !== "number" || !Number.isFinite(weight))
      throw new Error("The edge needs a finite weight");
    return [tuple[0], tuple[1], weight];
  };
  const iterable = (v) =>
    isGraph(v)
      ? v.vertices()
      : v instanceof Set
        ? [...v]
        : v instanceof Map
          ? [...v.keys()]
          : collection(v);
  const bound = (v) => {
    if (
      (Array.isArray(v) && v.length > 10000) ||
      (typeof v === "string" && v.length > 100000) ||
      (v instanceof Set && v.size > 10000) ||
      (v instanceof Map && v.size > 10000)
    )
      throw new Error("Collection or text size limit reached");
    return v;
  };
  const index = (object, key, write = false) => {
    if (Array.isArray(object) || typeof object === "string") {
      if (
        !Number.isInteger(key) ||
        key < 1 ||
        key > object.length + (write && Array.isArray(object) ? 1 : 0)
      )
        throw new Error(
          `Index ${key} is outside 1..${object.length}${write ? " (or the next list position)" : ""}`,
        );
      return key - 1;
    }
    if (object instanceof Map) {
      if (!write && !object.has(key))
        throw new Error(`Missing dictionary key "${key}"`);
      return key;
    }
    if (object && Object.getPrototypeOf(object) === Object.prototype) {
      if (!Object.hasOwn(object, key) && !write)
        throw new Error(`Missing field "${key}"`);
      if (["__proto__", "constructor", "prototype"].includes(String(key)))
        throw new Error("Invalid field");
      return String(key);
    }
    throw new Error("Only lists, strings, and dictionaries can be indexed");
  };
  async function evaluate(node, scope) {
    tick();
    try {
      if (node.kind === "literal") return node.value;
      if (node.kind === "name") {
        if (scope.has(node.name)) return scope.get(node.name);
        const key = node.name.toLowerCase();
        if (key === "true") return true;
        if (key === "false") return false;
        if (key === "null") return null;
        if (key === "nil" || key === "none") return null;
        if (key === "emptyset") return new Set();
        if (key === "infinity" || key === "inf") return Infinity;
        if (key === "pi" || key === "π") return Math.PI;
        if (key === "e") return Math.E;
        return scope.get(node.name);
      }
      if (node.kind === "list" || node.kind === "set") {
        const values = [];
        for (const item of node.items) values.push(await evaluate(item, scope));
        if (node.kind === "set") {
          const unique = [];
          for (const value of values)
            if (!unique.some((item) => equal(item, value))) unique.push(value);
          return bound(new Set(unique));
        }
        return bound(
          node.unpack && values.length === 1 && Array.isArray(values[0])
            ? values[0]
            : values,
        );
      }
      if (node.kind === "map") {
        const map = new Map();
        for (const [k, v] of node.entries) map.set(k, await evaluate(v, scope));
        return map;
      }
      if (node.kind === "index") {
        const target = await evaluate(node.target, scope),
          key = index(target, await evaluate(node.index, scope));
        return target instanceof Map ? target.get(key) : target[key];
      }
      if (node.kind === "property") {
        const target = await evaluate(node.target, scope),
          name = node.name.toLowerCase();
        if (target instanceof Map && target.has(node.name))
          return target.get(node.name);
        if (
          isGraph(target) &&
          ["vertices", "nodes", "v", "edges", "e"].includes(name)
        )
          return builtin(
            ["edges", "e"].includes(name) ? "edges" : "vertices",
            [target],
            scope,
            node.line,
          );
        if (Array.isArray(target) && ["u", "v", "w", "weight"].includes(name))
          return edgeTuple(target, scope)[
            { u: 0, v: 1, w: 2, weight: 2 }[name]
          ];
        if (["length", "size"].includes(name))
          return builtin("length", [target], scope, node.line);
        const key = index(target, node.name);
        return target instanceof Map ? target.get(key) : target[key];
      }
      if (node.kind === "method") {
        const target = await evaluate(node.target, scope),
          args = [];
        for (const arg of node.args) args.push(await evaluate(arg, scope));
        let name = node.name.toLowerCase();
        if (
          ![
            "append",
            "push",
            "pop",
            "add",
            "remove",
            "enqueue",
            "dequeue",
            "extractmin",
            "peek",
            "isempty",
            "contains",
            "decreasekey",
            "vertices",
            "edges",
            "neighbours",
            "neighbors",
            "weight",
            "addvertex",
            "addedge",
            "removeedge",
          ].includes(name)
        )
          throw new Error(`Unknown method "${node.name}"`);
        if (name === "pop" && target instanceof PriorityQueue)
          name = "extractmin";
        if (name === "add" && isGraph(target)) {
          if (args.length !== 1)
            throw new Error("Graph.add expects a vertex or an edge list");
          return Array.isArray(args[0])
            ? builtin("addedge", [target, ...args[0]], scope, node.line)
            : builtin("addvertex", [target, ...args], scope, node.line);
        }
        return builtin(name, [target, ...args], scope, node.line);
      }
      if (node.kind === "empty") {
        const empty = await builtin(
          "isempty",
          [await evaluate(node.target, scope)],
          scope,
          node.line,
        );
        return node.negate ? !empty : empty;
      }
      if (node.kind === "unary") {
        const v = await evaluate(node.value, scope);
        return node.op === "not"
          ? !v
          : node.op === "-"
            ? -number(v)
            : number(v);
      }
      if (node.kind === "binary") {
        const a = await evaluate(node.left, scope);
        if (node.op === "and")
          return Boolean(a) && Boolean(await evaluate(node.right, scope));
        if (node.op === "or")
          return Boolean(a) || Boolean(await evaluate(node.right, scope));
        const b = await evaluate(node.right, scope);
        switch (node.op) {
          case "=":
            return equal(a, b);
          case "!=":
            return !equal(a, b);
          case "<":
            return a < b;
          case ">":
            return a > b;
          case "<=":
            return a <= b;
          case ">=":
            return a >= b;
          case "in":
            return includes(b, a);
          case "notin":
            return !includes(b, a);
          case "xor":
            return Boolean(a) !== Boolean(b);
          case "union":
            return bound(
              new Set(
                [...iterable(a), ...iterable(b)].filter(
                  (value, i, all) =>
                    !all.slice(0, i).some((other) => equal(value, other)),
                ),
              ),
            );
          case "intersection":
            return bound(
              new Set(iterable(a).filter((value) => includes(b, value))),
            );
          case "difference":
            return bound(
              new Set(iterable(a).filter((value) => !includes(b, value))),
            );
          case "+":
            if (Array.isArray(a) && Array.isArray(b))
              return bound([...a, ...b]);
            return bound(
              typeof a === "string" || typeof b === "string"
                ? displayValue(a) + displayValue(b)
                : number(a) + number(b),
            );
          case "-":
            if (a instanceof Set)
              return bound(
                new Set([...a].filter((value) => !includes(b, value))),
              );
            return number(a) - number(b);
          case "*":
            return number(a) * number(b);
          case "/":
            if (number(b) === 0) throw new Error("Division by zero");
            return number(a) / b;
          case "^":
            return number(a) ** number(b);
          case "%":
          case "mod":
            if (number(b) === 0) throw new Error("Division by zero");
            return ((number(a) % b) + b) % b;
          case "div":
            if (number(b) === 0) throw new Error("Division by zero");
            return Math.trunc(number(a) / b);
        }
      }
      if (node.kind === "call") {
        const fn = scope.has(node.name) ? null : scope.fn(node.name);
        if (fn && node.args.length !== fn.params.length)
          throw new Error(`${node.name} expects ${fn.params.length} arguments`);
        const args = [];
        const argumentRefs = new Map();
        for (let i = 0; i < node.args.length; i++) {
          if (fn?.refParams?.includes(i)) {
            const ref = await reference(node.args[i], scope, true);
            argumentRefs.set(i, ref);
            args.push(ref.get());
          } else args.push(await evaluate(node.args[i], scope));
        }
        if (scope.has(node.name)) {
          const target = scope.get(node.name);
          if (!(target instanceof Map) || args.length !== 1)
            throw new Error(`${node.name} is not a function or dictionary`);
          const read = (key) => target.get(index(target, key));
          return Array.isArray(args[0]) ? args[0].map(read) : read(args[0]);
        }
        if (fn) {
          if (++depth > 100) throw new Error("Recursion limit reached");
          const local = new Scope(fn.scope);
          local.graphContext = args.find(isGraph) ?? scope.graphContext;
          fn.params.forEach((p, i) => local.values.set(p, args[i]));
          for (const index of fn.refParams ?? []) {
            local.references.set(fn.params[index], argumentRefs.get(index));
            local.values.delete(fn.params[index]);
          }
          try {
            await execute(fn.body, local, { inFunction: true, loop: 0 });
            return null;
          } catch (flow) {
            if (flow instanceof Flow && flow.kind === "return")
              return flow.value;
            throw flow;
          } finally {
            depth--;
          }
        }
        if (node.name.toLowerCase() === "decreasekey" && args.length === 2) {
          const priority = node.args[1],
            key =
              priority.kind === "index"
                ? priority.index
                : priority.kind === "call" && priority.args.length === 1
                  ? priority.args[0]
                  : null;
          if (!key) throw new Error("Use decreaseKey(queue, vertex, priority)");
          args.splice(1, 0, await evaluate(key, scope));
        }
        return await builtin(node.name.toLowerCase(), args, scope, node.line);
      }
      throw new Error("Invalid expression");
    } catch (error) {
      if (error instanceof PseudocodeError || error instanceof Flow)
        throw error;
      throw new PseudocodeError(error.message, node.line);
    }
  }
  async function assign(target, value, scope) {
    bound(value);
    if (target.kind === "targets") {
      const values = collection(value);
      if (values.length !== target.items.length)
        throw new Error(
          `Expected ${target.items.length} values for simultaneous assignment`,
        );
      const refs = [];
      for (const item of target.items) refs.push(await reference(item, scope));
      for (let i = 0; i < refs.length; i++) refs[i].set(values[i]);
      return;
    }
    if (target.kind === "name") {
      if (
        [
          "true",
          "false",
          "null",
          "nil",
          "none",
          "emptyset",
          "pi",
          "infinity",
          "inf",
        ].includes(target.name.toLowerCase())
      )
        throw new Error(`"${target.name}" is a constant`);
      if (scope.references.has(target.name))
        scope.references.get(target.name).set(value);
      else scope.values.set(target.name, value);
      return;
    }
    if (target.kind === "call") {
      if (!scope.has(target.name)) {
        if (scope.fn(target.name))
          throw new Error("Cannot assign to a function call");
        scope.values.set(target.name, new Map());
      }
      const map = scope.get(target.name);
      if (!(map instanceof Map))
        throw new Error("Parenthesised assignment requires a dictionary");
      map.set(await evaluate(target.args[0], scope), value);
      bound(map);
      return;
    }
    const object = await evaluate(target.target, scope),
      key = index(
        object,
        target.kind === "property"
          ? target.name
          : await evaluate(target.index, scope),
        true,
      );
    if (typeof object === "string")
      throw new Error("Strings cannot be modified by index");
    if (object instanceof Map) object.set(key, value);
    else object[key] = value;
    bound(object);
  }
  async function reference(target, scope, resolveOuter = false) {
    if (target.kind === "name") {
      if (scope.references.has(target.name))
        return scope.references.get(target.name);
      if (
        [
          "true",
          "false",
          "null",
          "nil",
          "none",
          "pi",
          "infinity",
          "inf",
          "emptyset",
        ].includes(target.name.toLowerCase())
      )
        throw new Error("A constant cannot be passed BYREF");
      let owner = scope;
      while (
        resolveOuter &&
        owner.parent &&
        !owner.values.has(target.name) &&
        !owner.references.has(target.name)
      )
        owner = owner.parent;
      if (owner.references.has(target.name))
        return owner.references.get(target.name);
      return {
        get: () => owner.get(target.name),
        set: (value) => owner.values.set(target.name, bound(value)),
      };
    }
    if (
      !["index", "property", "call"].includes(target.kind) ||
      (target.kind === "call" && target.args.length !== 1)
    )
      throw new Error("BYREF needs a variable or collection element");
    if (target.kind === "call" && !scope.has(target.name)) {
      if (scope.fn(target.name))
        throw new Error("Cannot assign to a function call");
      scope.values.set(target.name, new Map());
    }
    const object =
      target.kind === "call"
        ? scope.get(target.name)
        : await evaluate(target.target, scope);
    const key = index(
      object,
      target.kind === "property"
        ? target.name
        : await evaluate(
            target.kind === "call" ? target.args[0] : target.index,
            scope,
          ),
      true,
    );
    if (typeof object === "string")
      throw new Error("A string element cannot be passed BYREF");
    return {
      get: () => (object instanceof Map ? object.get(key) : object[key]),
      set: (value) => {
        bound(value);
        if (object instanceof Map) object.set(key, value);
        else object[key] = value;
        bound(object);
      },
    };
  }
  async function builtin(name, args, scope, at) {
    const [a, b, c] = args;
    const arity = (min, max = min) => {
      if (args.length < min || args.length > max)
        throw new Error(
          `${name} expects ${min === max ? min : `${min}–${max}`} arguments`,
        );
    };
    const maths = {
      abs: Math.abs,
      sqrt: Math.sqrt,
      sin: Math.sin,
      cos: Math.cos,
      tan: Math.tan,
      asin: Math.asin,
      acos: Math.acos,
      atan: Math.atan,
      floor: Math.floor,
      ceil: Math.ceil,
      ceiling: Math.ceil,
      round: Math.round,
      exp: Math.exp,
      ln: Math.log,
      log: Math.log10,
    };
    if (Object.hasOwn(maths, name)) {
      arity(1);
      const result = maths[name](number(a));
      if (Number.isNaN(result))
        throw new Error(`${name}: value outside its domain`);
      return result;
    }
    if (
      [
        "prim",
        "kruskal",
        "bfs",
        "dfs",
        "dijkstra",
        "bellmanford",
        "floydwarshall",
        "transitiveclosure",
        "pagerank",
        "topologicalsort",
      ].includes(name)
    ) {
      arity(1, 2);
      if (!isGraph(a)) throw new Error(`${name} expects a graph`);
      activateGraph(a, true);
      return graphAlgorithm(
        name,
        a,
        b,
        (frame) => record(at, frame.label, scope, frame),
        tick,
      );
    }
    switch (name) {
      case "graph":
        arity(0, 2);
        activateGraph(new Graph(a ?? [], b ?? false));
        return activeGraph;
      case "vertices":
        arity(1);
        if (!isGraph(a)) throw new Error("vertices expects a graph");
        return a.vertices();
      case "edges":
        arity(1);
        if (!isGraph(a)) throw new Error("edges expects a graph");
        return a.links.map((e) => [e.u, e.v, e.w]);
      case "neighbours":
      case "neighbors":
        arity(1, 2);
        if (args.length === 1)
          return builtin("neighbours", [graphFor(scope), a], scope, at);
        if (!isGraph(a)) throw new Error("neighbours expects a graph");
        return a.neighbours(b).map((e) => e.v);
      case "weight":
        arity(3);
        if (!isGraph(a)) throw new Error("weight expects a graph");
        a.require(b);
        a.require(c);
        return a.edge(b, c)?.w ?? Infinity;
      case "l":
        arity(2);
        return builtin("weight", [graphFor(scope), a, b], scope, at);
      case "edge":
        arity(2, 3);
        return [
          a,
          b,
          args.length === 3 ? finite(c) : finite(graphFor(scope).edge(a, b)?.w),
        ];
      case "random_node":
      case "randomnode":
        arity(1);
        if (!isGraph(a) || !a.nodes.size)
          throw new Error("random_node expects a nonempty graph");
        return a.vertices()[Math.floor(Math.random() * a.nodes.size)];
      case "lightestedge": {
        arity(1, 2);
        const candidates = collection(a).filter((edge) => {
          tick();
          const [u, v] = edgeTuple(edge, scope);
          return args.length === 1 || includes(b, u) !== includes(b, v);
        });
        if (!candidates.length)
          throw new Error(
            "No eligible edge exists; check whether the graph is disconnected",
          );
        return candidates.reduce((best, edge) =>
          edgeTuple(edge, scope)[2] < edgeTuple(best, scope)[2] ? edge : best,
        );
      }
      case "outsideendpoint": {
        arity(2);
        const endpoints = edgeTuple(a, scope)
          .slice(0, 2)
          .filter((vertex) => !includes(b, vertex));
        if (endpoints.length !== 1)
          throw new Error(
            "Expected exactly one edge endpoint outside the collection",
          );
        return endpoints[0];
      }
      case "node_count":
        arity(1);
        if (!isGraph(a)) throw new Error("node_count expects a graph");
        return a.nodes.size;
      case "addvertex":
        arity(2);
        if (!isGraph(a)) throw new Error("addVertex expects a graph");
        activateGraph(a);
        return a.addVertex(b);
      case "addedge":
        arity(3, 4);
        if (!isGraph(a)) throw new Error("addEdge expects a graph");
        activateGraph(a);
        a.addEdge(b, c, args[3] ?? 1);
        return null;
      case "removeedge":
        arity(3);
        if (!isGraph(a)) throw new Error("removeEdge expects a graph");
        a.links = a.links.filter((e) => !a.matches(e, b, c));
        activateGraph(a);
        graphState.selected = (graphState.selected ?? []).filter((id) =>
          a.links.some((edge) => a.edgeId(edge.u, edge.v) === id),
        );
        if (
          graphState.currentEdge &&
          !graphState.selected.includes(graphState.currentEdge)
        )
          delete graphState.currentEdge;
        return null;
      case "visit":
        arity(2);
        if (!isGraph(a)) throw new Error("visit expects a graph");
        activateGraph(a);
        a.require(b);
        graphState = {
          ...graphState,
          graph: a.snapshot(),
          visited: [...new Set([...(graphState.visited ?? []), String(b)])],
          active: [String(b)],
          currentEdge: null,
        };
        record(at, `Visit ${b}`, scope, graphState);
        return null;
      case "selectedge":
        arity(3);
        if (!isGraph(a) || !a.edge(b, c))
          throw new Error("selectEdge expects an existing graph edge");
        activateGraph(a);
        graphState = {
          ...graphState,
          graph: a.snapshot(),
          selected: [
            ...new Set([...(graphState.selected ?? []), a.edgeId(b, c)]),
          ],
          currentEdge: a.edgeId(b, c),
        };
        record(at, `Select ${b} → ${c}`, scope, graphState);
        return null;
      case "trace":
        arity(0, 1);
        record(at, args.length ? displayValue(a) : "Trace", scope);
        return null;
      case "length":
      case "size":
        arity(1);
        if (isGraph(a)) return a.nodes.size;
        if (a instanceof Map || a instanceof Set) return a.size;
        if (a instanceof PriorityQueue) return a.items.length;
        if (Array.isArray(a) || typeof a === "string") return a.length;
        throw new Error("length expects a collection");
      case "list":
      case "queue":
      case "stack":
        arity(0, 1);
        return a === undefined ? [] : [...iterable(a)];
      case "array":
        arity(1, 2);
        finite(a);
        if (!Number.isInteger(a) || a < 0 || a > 10000)
          throw new Error("array size must be an integer from 0 to 10,000");
        return Array.from({ length: a }, () => b ?? 0);
      case "matrix":
        arity(2, 3);
        finite(a);
        finite(b);
        if (
          !Number.isInteger(a) ||
          !Number.isInteger(b) ||
          a < 0 ||
          b < 0 ||
          a > 10000 ||
          b > 10000 ||
          a * b > 10000
        )
          throw new Error(
            "matrix dimensions must be non-negative integers with at most 10,000 cells",
          );
        return Array.from({ length: a }, () =>
          Array.from({ length: b }, () => c ?? 0),
        );
      case "set":
        arity(0, 1);
        return new Set(a === undefined ? [] : iterable(a));
      case "map":
      case "dictionary":
      case "record":
        arity(0);
        return new Map();
      case "keys":
        arity(1);
        return a instanceof Map ? [...a.keys()] : Object.keys(a);
      case "contains":
        arity(2);
        return includes(a, b);
      case "append":
      case "push":
        arity(2);
        collection(a).push(b);
        bound(a);
        return null;
      case "add":
        arity(2);
        if (a instanceof Set) {
          if (!includes(a, b)) a.add(b);
        } else collection(a).push(b);
        bound(a);
        return null;
      case "remove":
        arity(2);
        if (a instanceof Map) return a.delete(b);
        if (a instanceof Set) {
          const found = [...a].find((value) => equal(value, b));
          return found === undefined && !a.has(undefined)
            ? false
            : a.delete(found);
        }
        {
          const pos = collection(a).findIndex((value) => equal(value, b));
          if (pos >= 0) a.splice(pos, 1);
          return pos >= 0;
        }
      case "pop":
        arity(1);
        if (!collection(a).length) throw new Error("Cannot pop an empty stack");
        return a.pop();
      case "priorityqueue":
      case "min_priority_queue":
        arity(0, 2);
        {
          const q = new PriorityQueue();
          if (args.length) {
            arity(2);
            const values = iterable(a),
              priorities = collection(b);
            if (values.length !== priorities.length)
              throw new Error("Each queue value needs a priority");
            for (let i = 0; i < values.length; i++)
              await builtin(
                "enqueue",
                [q, values[i], priorities[i]],
                scope,
                at,
              );
          }
          return q;
        }
      case "enqueue":
        arity(2, 3);
        if (a instanceof PriorityQueue) {
          number(c);
          a.items.push({ value: b, priority: c, serial: a.serial++ });
          a.items.sort(
            (x, y) => x.priority - y.priority || x.serial - y.serial,
          );
          if (a.items.length > 10000)
            throw new Error("Queue size limit reached");
        } else {
          arity(2);
          collection(a).push(b);
          bound(a);
        }
        return null;
      case "decreasekey":
        arity(3);
        if (!(a instanceof PriorityQueue))
          throw new Error("decreaseKey expects a priority queue");
        {
          number(c);
          const item = a.items.find((x) => x.value === b);
          if (!item) throw new Error(`Queue does not contain "${b}"`);
          if (c > item.priority)
            throw new Error("decreaseKey cannot increase the priority");
          item.priority = c;
          a.items.sort(
            (x, y) => x.priority - y.priority || x.serial - y.serial,
          );
          return null;
        }
      case "dequeue":
      case "extractmin":
        arity(1);
        if (a instanceof PriorityQueue) {
          if (!a.items.length) throw new Error("Queue is empty");
          return a.items.shift().value;
        }
        if (!collection(a).length) throw new Error("Queue is empty");
        return a.shift();
      case "peek":
        arity(1);
        if (a instanceof PriorityQueue) {
          if (!a.items.length) throw new Error("Queue is empty");
          return a.items[0].value;
        }
        if (!collection(a).length) throw new Error("Collection is empty");
        return a[0];
      case "isempty":
        arity(1);
        return a instanceof Map || a instanceof Set
          ? a.size === 0
          : a instanceof PriorityQueue
            ? a.items.length === 0
            : collection(a).length === 0;
      case "sort":
        arity(1);
        return [...collection(a)].sort((x, y) =>
          typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x) < String(y)
              ? -1
              : String(x) > String(y)
                ? 1
                : 0,
        );
      case "reverse":
        arity(1);
        return [...collection(a)].reverse();
      case "min":
      case "max": {
        const values = args.length === 1 && Array.isArray(a) ? a : args;
        if (!values.length) throw new Error(`${name} needs values`);
        values.forEach(number);
        return Math[name](...values);
      }
      case "sum":
      case "mean":
        arity(1);
        collection(a).forEach(number);
        if (name === "mean" && !a.length)
          throw new Error("Cannot average an empty list");
        return a.reduce((x, y) => x + y, 0) / (name === "mean" ? a.length : 1);
      case "range":
        arity(2, 3);
        {
          finite(a);
          finite(b);
          const step = c ?? 1;
          finite(step);
          if (step === 0) throw new Error("Step cannot be zero");
          const list = [];
          for (let x = a; step > 0 ? x <= b : x >= b; x += step) {
            tick();
            list.push(x);
            bound(list);
          }
          return list;
        }
      case "randominteger":
        arity(2);
        finite(a);
        finite(b);
        if (!Number.isInteger(a) || !Number.isInteger(b) || b < a)
          throw new Error(
            "randominteger needs integer bounds in ascending order",
          );
        return a + Math.floor(Math.random() * (b - a + 1));
      case "random":
        arity(0);
        return Math.random();
      case "number":
        arity(1);
        if (String(a).trim() === "" || !Number.isFinite(Number(a)))
          throw new Error("Cannot convert value to a number");
        return Number(a);
      case "string":
        arity(1);
        return displayValue(a);
      default:
        throw new Error(`Unknown function "${name}"`);
    }
  }
  async function execute(
    body,
    scope,
    context = { inFunction: false, loop: 0 },
  ) {
    for (const node of body)
      if (node.kind === "define")
        scope.functions.set(node.name, { ...node, scope });
    for (const node of body) {
      line = node.line;
      tick();
      try {
        if (node.kind === "assign")
          await assign(node.target, await evaluate(node.value, scope), scope);
        else if (node.kind === "expression") await evaluate(node.value, scope);
        else if (node.kind === "print") {
          const values = [];
          for (const value of node.values)
            values.push(displayValue(await evaluate(value, scope)));
          const text = values.join(" ");
          outputSize += text.length;
          if (++outputs > 1000 || outputSize > 200000)
            throw new Error("Output limit reached");
          options.onOutput?.(text);
        } else if (node.kind === "input") {
          for (const target of node.targets) {
            if (!options.onInput) throw new Error("Input is unavailable");
            record(node.line, "Waiting for input", scope);
            const wait = Date.now();
            const value = await options.onInput(
              target.kind === "name" ? target.name : "value",
            );
            started += Date.now() - wait;
            await assign(target, parseInput(String(value)), scope);
          }
        } else if (node.kind === "define") continue;
        else if (node.kind === "return") {
          if (!context.inFunction)
            throw new Error("return must be inside a function");
          const value = await evaluate(node.value, scope);
          record(node.line, `Return ${displayValue(value)}`, scope);
          throw new Flow("return", value);
        } else if (node.kind === "break" || node.kind === "continue") {
          if (!context.loop)
            throw new Error(`${node.kind} must be inside a loop`);
          throw new Flow(node.kind);
        } else if (node.kind === "if") {
          let found = false;
          for (const branch of node.branches) {
            if (await evaluate(branch.condition, scope)) {
              record(branch.line, "Condition true", scope);
              await execute(branch.body, scope, context);
              found = true;
              break;
            }
          }
          if (!found) {
            record(node.line, "Condition false", scope);
            await execute(node.otherwise, scope, context);
          }
        } else if (["for", "foreach", "while", "repeat"].includes(node.kind)) {
          let values,
            start,
            end,
            step,
            counter = 0;
          if (node.kind === "foreach")
            values = [...iterable(await evaluate(node.values, scope))];
          if (node.kind === "for") {
            start = finite(await evaluate(node.from, scope));
            end = finite(await evaluate(node.to, scope));
            step = finite(await evaluate(node.step, scope));
            if (step === 0) throw new Error("For-loop step cannot be zero");
          }
          while (true) {
            line = node.line;
            tick();
            if (
              node.kind === "while" &&
              !(await evaluate(node.condition, scope))
            )
              break;
            if (node.kind === "foreach") {
              if (counter >= values.length) break;
              if (node.names) {
                const tuple = collection(values[counter]);
                if (tuple.length < node.names.length)
                  throw new Error(
                    `Loop item needs at least ${node.names.length} values`,
                  );
                node.names.forEach((name, i) =>
                  scope.values.set(name, tuple[i]),
                );
              } else scope.values.set(node.name, values[counter]);
            }
            if (node.kind === "for") {
              const value = start + counter * step;
              if (step > 0 ? value > end : value < end) break;
              scope.values.set(node.name, value);
            }
            record(node.line, `${node.kind} iteration ${counter + 1}`, scope);
            let stop = false;
            try {
              await execute(node.body, scope, {
                ...context,
                loop: context.loop + 1,
              });
            } catch (flow) {
              if (flow instanceof Flow && flow.kind === "break") stop = true;
              else if (!(flow instanceof Flow && flow.kind === "continue"))
                throw flow;
            }
            counter++;
            if (
              stop ||
              (node.kind === "repeat" &&
                (await evaluate(node.condition, scope)))
            )
              break;
          }
        }
        record(
          node.line,
          node.kind === "assign" ? "Assignment" : node.kind,
          scope,
        );
      } catch (error) {
        if (error instanceof Flow || error instanceof PseudocodeError)
          throw error;
        throw new PseudocodeError(error.message, node.line);
      }
    }
  }
  try {
    await execute(ast, root);
    return {
      frames,
      steps,
      truncated,
      definitionsOnly:
        ast.length > 0 && ast.every((node) => node.kind === "define"),
      functions: [...root.functions.keys()],
      variables: Object.fromEntries(
        [...root.values].map(([k, v]) => [k, displayValue(v)]),
      ),
    };
  } catch (error) {
    error.frames = frames;
    error.truncated = truncated;
    throw error;
  }
}
