import { runProgram } from "./interpreter.js";
let pendingInput = null,
  busy = false;
self.onmessage = async ({ data }) => {
  if (data.type === "input" && pendingInput) {
    const resolve = pendingInput;
    pendingInput = null;
    resolve(data.value);
    return;
  }
  if (data.type !== "run" || busy) return;
  busy = true;
  try {
    const result = await runProgram(data.source, {
      onOutput: (text) => self.postMessage({ type: "output", text }),
      onInput: (name) =>
        new Promise((resolve) => {
          pendingInput = resolve;
          self.postMessage({ type: "input", name });
        }),
    });
    self.postMessage({ type: "done", ...result });
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error.message,
      line: error.line ?? 1,
      frames: error.frames ?? [],
      truncated: error.truncated ?? false,
    });
  } finally {
    busy = false;
  }
};
