import { renderGraph, renderTable } from "./graph-view.js";

export function setupRunner({
  getSource,
  showLine,
  onGraphSetup = () => {},
  createWorker = () =>
    new Worker(new URL("./execution.worker.js", import.meta.url), {
      type: "module",
    }),
}) {
  const panel = document.createElement("section");
  panel.className = "runtime-panel";
  panel.hidden = true;
  panel.setAttribute("aria-label", "Execution results");
  panel.innerHTML = `<div class="runtime-toolbar"><div role="tablist" aria-label="Execution views"><button id="console-tab" role="tab" aria-selected="true" aria-controls="console-view">Console</button><button id="trace-tab" role="tab" aria-selected="false" aria-controls="trace-view">Graph / trace</button></div><span id="run-status" role="status">Ready</span><button id="close-output" class="icon-button" aria-label="Hide results">×</button></div>
    <div id="console-view" role="tabpanel" aria-labelledby="console-tab"><div id="console-lines" role="log" aria-live="polite"></div><form id="console-input" hidden><label for="input-value" id="input-label">Input</label><input id="input-value" autocomplete="off" spellcheck="false"><button type="submit" class="button">Submit</button></form></div>
    <div id="trace-view" role="tabpanel" aria-labelledby="trace-tab" hidden><div class="trace-controls"><button id="trace-first" title="First step">First</button><button id="trace-prev" title="Previous step">Previous</button><button id="trace-play">Play</button><button id="trace-next" title="Next step">Next</button><button id="trace-last" title="Last step">Last</button><input id="trace-slider" type="range" min="0" max="0" value="0" aria-label="Trace step"><span id="trace-counter">0 / 0</span><select id="trace-speed" aria-label="Playback speed"><option value="1300">0.5×</option><option value="650" selected>1×</option><option value="325">2×</option><option value="130">5×</option></select></div><div id="trace-caption" role="status">Run code to generate a trace.</div><div class="trace-layout"><div class="graph-column"><div id="graph-view"></div><div class="graph-legend"><span>Green: selected / visited</span><span>Orange: current</span></div></div><div class="trace-data"><div id="algorithm-table"></div><h3>Variables</h3><div id="variables-table"></div></div></div></div><p id="trace-stale" role="status" hidden>Code changed. Run again to update these results.</p>`;
  document
    .querySelector(".editor-card")
    .insertBefore(panel, document.querySelector(".editor-status"));
  const $ = (id) => document.getElementById(id);
  let worker = null,
    frames = [],
    position = 0,
    playTimer = null,
    snapshot = null,
    inputWaiting = false;
  let changed = false;
  const buttons = [
    "trace-first",
    "trace-prev",
    "trace-play",
    "trace-next",
    "trace-last",
    "trace-slider",
  ];
  function switchTab(tab) {
    const isTrace = tab === "trace";
    $("console-view").hidden = isTrace;
    $("trace-view").hidden = !isTrace;
    $("console-tab").setAttribute("aria-selected", String(!isTrace));
    $("trace-tab").setAttribute("aria-selected", String(isTrace));
    $("console-tab").tabIndex = isTrace ? -1 : 0;
    $("trace-tab").tabIndex = isTrace ? 0 : -1;
    if (!isTrace) pause();
  }
  function append(text, type = "output", at) {
    const row = document.createElement(at ? "button" : "div");
    row.className = `console-line ${type}`;
    row.textContent = text;
    if (at) {
      row.type = "button";
      row.addEventListener("click", () => showLine(at, snapshot));
    }
    $("console-lines").append(row);
    $("console-lines").scrollTop = $("console-lines").scrollHeight;
  }
  function setRunning(value) {
    $("run-code").disabled = value;
    $("stop-code").disabled = !value;
    $("close-output").disabled = value;
  }
  function pause() {
    clearInterval(playTimer);
    playTimer = null;
    $("trace-play").textContent = "Play";
  }
  function showFrame(index) {
    position = Math.max(0, Math.min(frames.length - 1, index));
    const frame = frames[position];
    $("trace-counter").textContent = frames.length
      ? `${position + 1} / ${frames.length}`
      : "0 / 0";
    $("trace-slider").max = String(Math.max(0, frames.length - 1));
    $("trace-slider").value = String(position);
    buttons.forEach((id) => ($(id).disabled = !frames.length));
    $("trace-first").disabled = $("trace-prev").disabled =
      !frames.length || position === 0;
    $("trace-last").disabled = $("trace-next").disabled =
      !frames.length || position === frames.length - 1;
    $("trace-caption").textContent = frame
      ? `Line ${frame.line} · ${frame.label}`
      : "Run code to generate a trace.";
    renderGraph($("graph-view"), frame);
    renderTable($("algorithm-table"), frame?.columns, frame?.rows);
    renderTable($("variables-table"), ["Variable", "Value"], frame?.variables);
    if (frame && !changed) showLine(frame.line, snapshot);
  }
  function stop(notify = true) {
    if (worker) {
      worker.terminate();
      worker = null;
      if (notify) {
        append("Execution stopped.", "system");
        $("run-status").textContent = "Stopped";
      }
    }
    inputWaiting = false;
    $("console-input").hidden = true;
    setRunning(false);
    pause();
  }
  function reset() {
    stop(false);
    frames = [];
    snapshot = null;
    changed = false;
    $("trace-stale").hidden = true;
    panel.hidden = true;
    $("console-lines").replaceChildren();
    showFrame(0);
    showLine(null);
  }
  function finish(data) {
    worker?.terminate();
    worker = null;
    inputWaiting = false;
    $("console-input").hidden = true;
    setRunning(false);
    frames = data.frames ?? [];
    showFrame(frames.length - 1);
    if (data.type === "error") {
      append(`Line ${data.line}: ${data.message}`, "error", data.line);
      $("run-status").textContent = "Error";
      showLine(data.line, snapshot);
      switchTab("console");
    } else {
      $("run-status").textContent =
        `Finished · ${data.steps.toLocaleString()} operations${data.truncated ? " · trace capped" : ""}`;
      append(
        data.definitionsOnly
          ? `Defined ${data.functions.join(", ")}. Add a call below the definition to run it; graph examples show how to supply a graph and start vertex.`
          : "Finished.",
        "system",
      );
      if (data.definitionsOnly) {
        const button = document.createElement("button");
        button.className = "button console-graph-action";
        button.textContent = "Supply a graph…";
        button.addEventListener("click", onGraphSetup);
        $("console-lines").append(button);
      }
      if (frames.some((f) => f.graph)) switchTab("trace");
    }
    if (data.truncated)
      append(
        "Trace limit reached: showing the first 2,000 steps. Execution continued.",
        "system",
      );
  }
  function run() {
    if (worker) return;
    stop(false);
    snapshot = getSource();
    changed = false;
    $("trace-stale").hidden = true;
    panel.hidden = false;
    frames = [];
    showFrame(0);
    $("console-lines").replaceChildren();
    switchTab("console");
    append(snapshot.name, "system");
    $("run-status").textContent = "Running…";
    setRunning(true);
    showLine(null);
    try {
      const thisWorker = createWorker();
      worker = thisWorker;
      thisWorker.onmessage = ({ data }) => {
        if (worker !== thisWorker) return;
        if (data.type === "output") append(data.text);
        else if (data.type === "input") {
          inputWaiting = true;
          $("console-input").hidden = false;
          $("input-label").textContent = `${data.name} =`;
          $("input-value").value = "";
          switchTab("console");
          $("run-status").textContent = "Waiting for input";
          $("input-value").focus();
        } else if (data.type === "done" || data.type === "error") finish(data);
      };
      thisWorker.onerror = (event) => {
        if (worker !== thisWorker) return;
        finish({
          type: "error",
          line: 1,
          message:
            event.message ||
            "Could not start the execution worker. Reload and try again.",
          frames: [],
        });
      };
      thisWorker.postMessage({ type: "run", source: snapshot.code });
    } catch (error) {
      finish({ type: "error", line: 1, message: error.message, frames: [] });
    }
  }
  $("run-code").addEventListener("click", run);
  $("stop-code").addEventListener("click", () => stop());
  $("close-output").addEventListener("click", () => {
    panel.hidden = true;
    pause();
    showLine(null);
  });
  $("console-tab").addEventListener("click", () => switchTab("console"));
  $("trace-tab").addEventListener("click", () => switchTab("trace"));
  for (const id of ["console-tab", "trace-tab"])
    $(id).addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
        return;
      event.preventDefault();
      const next =
        event.key === "Home"
          ? "console"
          : event.key === "End"
            ? "trace"
            : id === "console-tab"
              ? "trace"
              : "console";
      switchTab(next);
      $(next + "-tab").focus();
    });
  $("console-input").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!worker || !inputWaiting) return;
    const value = $("input-value").value;
    append(`${$("input-label").textContent} ${value}`, "input");
    inputWaiting = false;
    $("console-input").hidden = true;
    $("run-status").textContent = "Running…";
    worker.postMessage({ type: "input", value });
  });
  $("trace-first").addEventListener("click", () => {
    pause();
    showFrame(0);
  });
  $("trace-last").addEventListener("click", () => {
    pause();
    showFrame(frames.length - 1);
  });
  $("trace-prev").addEventListener("click", () => {
    pause();
    showFrame(position - 1);
  });
  $("trace-next").addEventListener("click", () => {
    pause();
    showFrame(position + 1);
  });
  $("trace-slider").addEventListener("input", () => {
    pause();
    showFrame(Number($("trace-slider").value));
  });
  function play() {
    if (!frames.length) return;
    if (position === frames.length - 1) showFrame(0);
    $("trace-play").textContent = "Pause";
    playTimer = setInterval(
      () => {
        showFrame(position + 1);
        if (position >= frames.length - 1) pause();
      },
      Number($("trace-speed").value),
    );
  }
  $("trace-play").addEventListener("click", () => {
    if (playTimer) {
      pause();
      return;
    }
    play();
  });
  $("trace-speed").addEventListener("change", () => {
    if (playTimer) {
      pause();
      play();
    }
  });
  const keyboard = (event) => {
    if (
      event.defaultPrevented ||
      event.key !== "F5" ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      document.querySelector("dialog[open]")
    )
      return;
    event.preventDefault();
    if (event.shiftKey) stop();
    else if (!worker) run();
  };
  document.addEventListener("keydown", keyboard);
  showFrame(0);
  return {
    run,
    stop,
    reset,
    sourceChanged: () => {
      if (snapshot) {
        changed = true;
        pause();
        $("trace-stale").hidden = false;
        showLine(null);
      }
    },
    destroy: () => {
      stop(false);
      document.removeEventListener("keydown", keyboard);
      panel.remove();
    },
  };
}
