import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "./ProgrammingSession.css";

const SKETCH_KEY = "funviz.sketchSource";
const ARDUINO_KEY = "funviz.arduinoSketch";
const previousStarterSketch = `// FunViz Sketch
// Write a JavaScript sketch here.

function setup() {
  createCanvas(640, 480);
}

function draw() {
  background("#202728");
  fill("#c9ef74");
  noStroke();
  circle(width / 2, height / 2, 72);
}
`;
const starterSketch = `// FunViz Sketch
// Draw with a Canvas 2D context and the provided width and height.

export function drawSketch(context, width, height) {
  context.fillStyle = "#202728";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#c9ef74";
  context.beginPath();
  context.arc(width / 2, height / 2, 36, 0, Math.PI * 2);
  context.fill();
}
`;
const starterArduino = `// FunViz ESP32 Arduino program

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);
}
`;

const ProgrammingSession = () => {
  const [activeSession, setActiveSession] = useState("sketch");
  const [sources, setSources] = useState(() => {
    const savedSketch = localStorage.getItem(SKETCH_KEY);
    return {
      sketch: !savedSketch || savedSketch === previousStarterSketch ? starterSketch : savedSketch,
      arduino: localStorage.getItem(ARDUINO_KEY) || starterArduino,
    };
  });
  const [board, setBoard] = useState("esp32");
  const [status, setStatus] = useState("Local sketch");
  const [savedAt, setSavedAt] = useState(null);
  const lineNumbersRef = useRef(null);
  const code = sources[activeSession];
  const isArduino = activeSession === "arduino";
  const filename = isArduino ? "funviz_sketch.ino" : "sketch.js";
  const lines = code.split("\n").length;

  useEffect(() => {
    localStorage.setItem(SKETCH_KEY, sources.sketch);
    localStorage.setItem(ARDUINO_KEY, sources.arduino);
  }, [sources]);

  const setCode = (nextCode) => {
    setSources((current) => ({ ...current, [activeSession]: nextCode }));
    setStatus("Editing locally");
  };

  const saveSketch = () => {
    localStorage.setItem(isArduino ? ARDUINO_KEY : SKETCH_KEY, code);
    setSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    setStatus("Saved in this browser");
  };

  const downloadSketch = () => {
    const file = new Blob([code], { type: "text/plain;charset=utf-8" });
    const fileUrl = URL.createObjectURL(file);
    const anchor = document.createElement("a");
    anchor.href = fileUrl;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(fileUrl);
    setStatus(`${filename} downloaded`);
  };

  const handleEditorKeyDown = (event) => {
    if (event.key !== "Tab") return;
    event.preventDefault();
    const input = event.currentTarget;
    const nextCode = `${code.slice(0, input.selectionStart)}  ${code.slice(input.selectionEnd)}`;
    setCode(nextCode);
    requestAnimationFrame(() => {
      input.selectionStart = input.selectionEnd = input.selectionStart + 2;
    });
  };

  return (
    <main className="programming-shell">
      <header className="programming-topbar">
        <Link className="back-to-visualizer" to="/">
          <span aria-hidden="true">&#8592;</span>
          Visualizer
        </Link>
        <div className="programming-title">
          <span>WORKSPACE / {isArduino ? "ARDUINO" : "SKETCH"}</span>
          <h1>Programming session</h1>
        </div>
        <div className="editor-actions">
          <span className="save-indicator">{savedAt ? `Saved ${savedAt}` : status}</span>
          <button type="button" className="editor-button secondary" onClick={saveSketch}>Save</button>
          <button type="button" className="editor-button primary" onClick={downloadSketch}>Download {isArduino ? ".ino" : ".js"}</button>
        </div>
      </header>

      <div className="programming-workspace">
        <aside className="sketch-sidebar">
          <div className="sketch-sidebar-heading">SESSIONS</div>
          <button
            type="button"
            className={`sketch-file${!isArduino ? " active" : ""}`}
            aria-pressed={!isArduino}
            onClick={() => {
              setActiveSession("sketch");
              setStatus("Sketch session");
            }}
          >
            <span className="ino-file-icon js-file-icon">JS</span>
            Sketch
          </button>
          <button
            type="button"
            className={`sketch-file${isArduino ? " active" : ""}`}
            aria-pressed={isArduino}
            onClick={() => {
              setActiveSession("arduino");
              setStatus("Arduino session");
            }}
          >
            <span className="ino-file-icon">INO</span>
            Arduino
          </button>
          {isArduino && (
            <div className="board-picker">
              <label htmlFor="target-board">TARGET BOARD</label>
              <select id="target-board" value={board} onChange={(event) => setBoard(event.target.value)}>
                <option value="esp32">ESP32 Dev Module</option>
                <option value="esp32s3">ESP32-S3</option>
                <option value="esp32c3">ESP32-C3</option>
              </select>
            </div>
          )}
          <div className="sidebar-session-status">
            <span className="session-status-dot" />
            <span>EDITOR READY</span>
          </div>
        </aside>

        <section className="sketch-editor" aria-label={isArduino ? "Arduino program editor" : "JavaScript sketch editor"}>
          <div className="editor-tabbar">
            <div className="active-editor-tab">
              <span className={`ino-file-icon${isArduino ? "" : " js-file-icon"}`}>{isArduino ? "INO" : "JS"}</span>
              {filename}
            </div>
            <span className="editor-language">{isArduino ? "C++" : "JavaScript"}</span>
          </div>
          <div className="editor-body">
            <div className="line-numbers" ref={lineNumbersRef} aria-hidden="true">
              {Array.from({ length: lines }, (_, index) => <span key={index}>{index + 1}</span>)}
            </div>
            <textarea
              aria-label="Sketch source code"
              className="sketch-code"
              value={code}
              spellCheck="false"
              autoCapitalize="off"
              autoCorrect="off"
              onChange={(event) => setCode(event.target.value)}
              onKeyDown={handleEditorKeyDown}
              onScroll={(event) => {
                if (lineNumbersRef.current) lineNumbersRef.current.scrollTop = event.currentTarget.scrollTop;
              }}
            />
          </div>
          <footer className="editor-statusbar">
            <span><i /> {status}</span>
            <span>{isArduino ? board.toUpperCase() : "SKETCH"} <b>·</b> {lines} LINES</span>
          </footer>
        </section>
      </div>
    </main>
  );
};

export default ProgrammingSession;