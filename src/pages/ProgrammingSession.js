import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "./ProgrammingSession.css";

const STORAGE_KEY = "funviz.arduinoSketch";
const starterSketch = `// FunViz Arduino sketch
// Select a board, edit your program, then download the .ino file.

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
  const [code, setCode] = useState(() => localStorage.getItem(STORAGE_KEY) || starterSketch);
  const [board, setBoard] = useState("uno");
  const [status, setStatus] = useState("Local sketch");
  const [savedAt, setSavedAt] = useState(null);
  const lineNumbersRef = useRef(null);
  const lines = code.split("\n").length;

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, code);
  }, [code]);

  const saveSketch = () => {
    localStorage.setItem(STORAGE_KEY, code);
    setSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    setStatus("Saved in this browser");
  };

  const downloadSketch = () => {
    const file = new Blob([code], { type: "text/plain;charset=utf-8" });
    const fileUrl = URL.createObjectURL(file);
    const anchor = document.createElement("a");
    anchor.href = fileUrl;
    anchor.download = "funviz_sketch.ino";
    anchor.click();
    URL.revokeObjectURL(fileUrl);
    setStatus("Sketch downloaded");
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
          <span>WORKSPACE / ARDUINO</span>
          <h1>Programming session</h1>
        </div>
        <div className="editor-actions">
          <span className="save-indicator">{savedAt ? `Saved ${savedAt}` : status}</span>
          <button type="button" className="editor-button secondary" onClick={saveSketch}>Save</button>
          <button type="button" className="editor-button primary" onClick={downloadSketch}>Download .ino</button>
        </div>
      </header>

      <div className="programming-workspace">
        <aside className="sketch-sidebar">
          <div className="sketch-sidebar-heading">SKETCH</div>
          <button type="button" className="sketch-file active">
            <span className="ino-file-icon">INO</span>
            funviz_sketch.ino
          </button>
          <div className="board-picker">
            <label htmlFor="target-board">TARGET BOARD</label>
            <select id="target-board" value={board} onChange={(event) => setBoard(event.target.value)}>
              <option value="uno">Arduino Uno</option>
              <option value="nano">Arduino Nano</option>
              <option value="mega">Arduino Mega 2560</option>
              <option value="micro">Arduino Micro</option>
            </select>
          </div>
          <div className="sidebar-session-status">
            <span className="session-status-dot" />
            <span>EDITOR READY</span>
          </div>
        </aside>

        <section className="sketch-editor" aria-label="Arduino sketch editor">
          <div className="editor-tabbar">
            <div className="active-editor-tab"><span className="ino-file-icon">INO</span>funviz_sketch.ino</div>
            <span className="editor-language">C++</span>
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
            <span>{board.toUpperCase()} <b>·</b> {lines} LINES</span>
          </footer>
        </section>
      </div>
    </main>
  );
};

export default ProgrammingSession;