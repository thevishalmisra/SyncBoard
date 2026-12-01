import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getSocket } from "../socket.js";
import { validRoomCode } from "../boardService.js";
import { HEIGHT, WIDTH, noteLayout, paint, templateMarks, templates } from "./boardDrawing.js";

const colors = ["#263852", "#234ccd", "#a52f55", "#087d68", "#fef3c7"];
const tools = ["pencil", "eraser", "arrow", "rectangle", "text", "note", "pan"];

function visitorId() {
  let id = localStorage.getItem("syncboard-visitor");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("syncboard-visitor", id);
  }
  return id;
}

export default function BoardRoute({ view = false }) {
  const { roomId } = useParams();
  if (view ? !/^[a-f0-9-]{36}$/i.test(roomId) : !validRoomCode(roomId)) {
    return <main className="start"><section>
      <h1>Invalid board link</h1>
      <p>Check the room code or ask for a new link.</p>
      <Link className="brand" to="/">Back to SyncBoard</Link>
    </section></main>;
  }
  return <NamedBoard key={`${view}:${roomId}`} roomId={roomId} view={view} />;
}

function NamedBoard({ roomId, view }) {
  const [name, setName] = useState(() => localStorage.getItem("syncboard-name") ?? "");
  const [joined, setJoined] = useState(false);
  if (joined) return <Whiteboard roomId={roomId} view={view} name={name.trim()} />;
  return <main className="start"><section>
    <Link className="brand" to="/">SyncBoard</Link>
    <h1>{view ? "View the board" : "Join the board"}</h1>
    <form onSubmit={event => {
      event.preventDefault();
      if (!name.trim()) return;
      localStorage.setItem("syncboard-name", name.trim());
      setJoined(true);
    }}>
      <label htmlFor="display-name">Your display name</label>
      <input id="display-name" autoComplete="nickname" value={name} maxLength={32} required
        onChange={event => setName(event.target.value)} />
      <button className="primary" disabled={!name.trim()}>{view ? "View board" : "Join board"}</button>
    </form>
  </section></main>;
}

function Whiteboard({ roomId, view, name }) {
  const [visitor] = useState(visitorId);
  const [board, setBoard] = useState({ marks: [], revision: -1 });
  const [status, setStatus] = useState("Connecting…");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [members, setMembers] = useState([]);
  const [viewKey, setViewKey] = useState(null);
  const [owner, setOwner] = useState(null);
  const [tool, setTool] = useState("pencil");
  const [color, setColor] = useState(colors[0]);
  const [width, setWidth] = useState(4);
  const [label, setLabel] = useState("");
  const [note, setNote] = useState(null);
  const [draft, setDraft] = useState(null);
  const [previews, setPreviews] = useState({});
  const [cursors, setCursors] = useState({});
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState([]);
  const [attempt, setAttempt] = useState(0);
  const socketRef = useRef(null);
  const canvas = useRef(null);
  const viewport = useRef(null);
  const gesture = useRef(null);
  const live = status === "Connected";

  function accept(state) {
    setBoard(previous => state.revision >= previous.revision ? state : previous);
  }

  useEffect(() => {
    const socket = getSocket();
    socketRef.current = socket;
    socket.on("connect", () => {
      socket.timeout(12000).emit("open-existing-board", { key: roomId, view, visitor, name }, (timeout, state) => {
        if (!socket.connected) return;
        if (timeout || state.error) {
          setError(state?.error ?? "The board did not respond. Try reconnecting.");
          setStatus("Unavailable");
          return;
        }
        accept(state);
        setViewKey(state.viewKey);
        setOwner(state.owner);
        setError("");
        setStatus("Connected");
      });
    });
    socket.on("disconnect", () => {
      gesture.current = null;
      setDraft(null);
      setPreviews({});
      setCursors({});
      setMembers([]);
      setStatus("Reconnecting…");
    });
    socket.on("connect_error", () => setStatus("Reconnecting…"));
    socket.on("board-presence", setMembers);
    socket.on("board-state", accept);
    socket.on("board-preview", ({ sender, mark }) => setPreviews(previous => {
      const next = { ...previous };
      if (mark) next[sender] = mark;
      else delete next[sender];
      return next;
    }));
    socket.on("board-cursor", ({ sender, point }) => setCursors(previous => {
      const next = { ...previous };
      if (point) next[sender] = point;
      else delete next[sender];
      return next;
    }));
    socket.connect();
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [roomId, view, visitor, name, attempt]);

  useEffect(() => {
    const ctx = canvas.current.getContext("2d");
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    for (const mark of board.marks) {
      if (mark.id !== note?.original?.id) paint(ctx, mark);
    }
    if (note) paint(ctx, note.mark);
    for (const mark of Object.values(previews)) {
      if (!board.marks.some(saved => saved.id === mark.id)) paint(ctx, mark);
    }
    for (const mark of pending) {
      if (!board.marks.some(saved => saved.id === mark.id)) paint(ctx, mark);
    }
    if (draft) paint(ctx, draft);
  }, [board, previews, pending, draft, note]);

  async function change(action, marks = [], original) {
    if (!live || busy) return false;
    setBusy(true);
    setPending(marks);
    setError("");
    try {
      const state = await socketRef.current.timeout(12000).emitWithAck("board-change", {
        action, marks, originalText: original?.text, originalColor: original?.color,
        originalPoint: original?.points[0], originalSize: original?.noteSize ?? 100,
      });
      if (state.error) throw new Error(state.error);
      accept(state);
      return true;
    } catch (error) {
      setError(error.message === "operation has timed out"
        ? "The board did not confirm the save. Reconnect to check your work." : error.message);
      return false;
    } finally {
      setPending([]);
      setBusy(false);
    }
  }

  function point(event) {
    const rect = canvas.current.getBoundingClientRect();
    return [Math.round(Math.max(0, Math.min(WIDTH, (event.clientX - rect.left) * WIDTH / rect.width))),
      Math.round(Math.max(0, Math.min(HEIGHT, (event.clientY - rect.top) * HEIGHT / rect.height)))];
  }

  function start(event) {
    if (event.button !== 0 || gesture.current) return;
    if (view || tool === "pan") {
      const { scrollLeft, scrollTop } = viewport.current;
      gesture.current = { pointer: event.pointerId, pan: [event.clientX, event.clientY, scrollLeft, scrollTop] };
    } else {
      if (!live || busy) return;
      const text = label.trim();
      if (tool === "text" && !text) {
        setError("Enter text first, then tap the canvas to place it.");
        return;
      }
      const mark = { id: crypto.randomUUID(), tool, color: tool === "note" ? "#fef3c7" : color,
        width, text, points: [point(event)] };
      if (tool === "note") {
        const [x, y] = mark.points[0];
        const ctx = canvas.current.getContext("2d");
        const existing = board.marks.findLast(item => {
          if (item.tool !== "note") return false;
          const bounds = noteLayout(ctx, item);
          return x >= bounds.x && x <= bounds.x + bounds.width && y >= bounds.y && y <= bounds.y + bounds.height;
        });
        setError("");
        setNote({ original: existing, mark: existing ?? { ...mark, text: "" } });
        return;
      }
      if (tool === "text") {
        void change("add", [mark]);
        return;
      }
      gesture.current = { pointer: event.pointerId, mark, sent: 0 };
      setDraft(mark);
    }
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event) {
    const active = gesture.current;
    if (!active) {
      if (live && !view) socketRef.current.volatile.emit("board-cursor", point(event));
      return;
    }
    if (active.pointer !== event.pointerId) return;
    if (active.pan) {
      const [x, y, left, top] = active.pan;
      viewport.current.scrollTo(left + x - event.clientX, top + y - event.clientY);
      return;
    }
    const next = point(event);
    const points = active.mark.points;
    if (["arrow", "rectangle"].includes(active.mark.tool)) points[1] = next;
    else if (points.length < 500) points.push(next);
    else points[499] = next;
    const mark = { ...active.mark, points: [...points] };
    setDraft(mark);
    if (performance.now() - active.sent > 65) {
      socketRef.current.volatile.emit("board-preview", mark);
      active.sent = performance.now();
    }
  }

  function end(event, canceled = false) {
    const active = gesture.current;
    if (active?.pointer !== event.pointerId) return;
    if (active.mark && !canceled) move(event);
    gesture.current = null;
    setDraft(null);
    if (active.mark && socketRef.current.connected) {
      socketRef.current.emit("board-preview", null);
      if (!canceled) void change("add", [active.mark]);
    }
  }

  async function share(path) {
    const link = new URL(path, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(link);
      setNotice("Link copied");
    } catch {
      window.prompt("Copy this board link", link);
    }
  }

  function exportBoard() {
    const output = document.createElement("canvas");
    output.width = WIDTH;
    output.height = HEIGHT;
    const ctx = output.getContext("2d");
    for (const mark of board.marks) paint(ctx, mark);
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const download = document.createElement("a");
    download.download = "syncboard.png";
    download.href = output.toDataURL("image/png");
    download.click();
  }

  return <main className="board-shell">
    <header className="board-header">
      <div><Link className="brand" to="/">SyncBoard</Link>
        <div className="board-meta">{view ? "View only" : `Room ${roomId}`} · {members.length} online</div>
        <ul className="participants" aria-label="Online participants">
          {members.map(member => <li key={member.id}>{member.name}{member.id === socketRef.current?.id ? " (you)" : ""}{member.view ? " · viewing" : ""}</li>)}
        </ul>
      </div>
      <div className="controls">
        <span className={live ? "online" : ""} role="status">{live && busy ? "Saving…" : status}</span>
        {!live && <button onClick={() => { setStatus("Connecting…"); setError(""); setAttempt(attempt + 1); }}>Reconnect</button>}
        {!view && board.revision >= 0 && <button className="primary" onClick={() => share(`/room/${roomId}`)}>Copy invite link</button>}
        {viewKey && <button onClick={() => share(`/view/${viewKey}`)}>Copy view-only link</button>}
        <button disabled={board.revision < 0} onClick={exportBoard}>Export PNG</button>
      </div>
    </header>
    <div className="board-messages">
      {error && <p role="alert">{error}</p>}
      {notice && <button role="status" onClick={() => setNotice("")}>{notice} ×</button>}
    </div>
    {!view && board.revision >= 0 && <section className="tools" aria-label="Board tools">
      <div className="controls" aria-label="Drawing mode">
        {tools.map(name => <button key={name} aria-pressed={tool === name} onClick={() => setTool(name)}>{name}</button>)}
      </div>
      <div className="controls">
        <label>Ink <input type="color" value={color} onChange={event => setColor(event.target.value)} /></label>
        <label>Width <input type="range" min="1" max="32" value={width} onChange={event => setWidth(+event.target.value)} /></label>
        {tool === "text" && <input aria-label="Text to place" placeholder="Type, then tap the canvas"
          maxLength={160} value={label} onChange={event => setLabel(event.target.value)} />}
        {tool === "note" && <span>Tap the canvas to add a note, or tap a note to edit it.</span>}
        <button disabled={!live || busy || !board.marks.some(mark => mark.owner === owner)} onClick={() => change("undo")}>Undo my mark</button>
        <select aria-label="Add template" value="" disabled={!live || busy || board.marks.length > 495}
          onChange={event => change("add", templateMarks(event.target.value))}>
          <option value="" disabled>Add template</option>
          {Object.keys(templates).map(name => <option key={name}>{name}</option>)}
        </select>
        <button disabled={!live || busy || !board.marks.length} onClick={() => {
          if (window.confirm("Clear this board for everyone? Export a copy first if you need it.")) void change("clear");
        }}>Clear board</button>
      </div>
    </section>}
    <div className="viewport" ref={viewport} hidden={board.revision < 0}>
      <div className="paper">
        <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-label="Shared drawing canvas"
          className={view || tool === "pan" ? "pan" : ""} onPointerDown={start} onPointerMove={move}
          onPointerUp={endEvent => end(endEvent)} onPointerCancel={event => end(event, true)}
          onLostPointerCapture={event => end(event, true)}
          onPointerLeave={() => { if (live && !view) socketRef.current.emit("board-cursor", null); }} />
        {Object.entries(cursors).map(([id, [x, y]]) => <span className="remote-cursor" key={id}
          style={{ left: `${x / WIDTH * 100}%`, top: `${y / HEIGHT * 100}%`, color: colors[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 4] }}>
          <span>{members.find(member => member.id === id)?.name}</span>
        </span>)}
      </div>
    </div>
    {note && <NoteEditor note={note} setNote={setNote} busy={busy} live={live} error={error} change={change} canvas={canvas} />}
  </main>;
}

function NoteEditor({ note, setNote, busy, live, error, change, canvas }) {
  const dialog = useRef(null);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  const palette = [["Yellow", "#fef3c7"], ["Blue", "#dbeafe"], ["Green", "#dcfce7"], ["Pink", "#fce7f3"]];
  const { mark, original } = note;
  const size = mark.noteSize ?? 100;
  const tooManyLines = mark.text.split(/\r?\n/).length > 10;

  function adjust(next, dx = 0, dy = 0) {
    const context = canvas.current.getContext("2d");
    const current = noteLayout(context, mark);
    const bounds = noteLayout(context, next);
    const x = Math.min(Math.max(0, current.x + dx), Math.floor(WIDTH - bounds.width));
    const y = Math.min(Math.max(0, current.y + dy), Math.floor(HEIGHT - bounds.height));
    return { ...next, points: [[Math.floor(x), Math.floor(y)]] };
  }
  return <dialog ref={dialog} className="note-editor" aria-labelledby="note-title" onCancel={event => {
    event.preventDefault();
    if (!busy) setNote(null);
  }}>
    <form onSubmit={async event => {
      event.preventDefault();
      if (!mark.text.trim() || tooManyLines) return;
      const updated = adjust({ ...mark, text: mark.text.trim() });
      if (await change(original ? "edit-note" : "add", [updated], original)) setNote(null);
    }}>
      <h2 id="note-title">{original ? "Edit sticky note" : "New sticky note"}</h2>
      <label htmlFor="note-text">Note text</label>
      <textarea id="note-text" autoFocus rows={6} maxLength={320} required value={mark.text}
        onChange={event => setNote({ ...note, mark: { ...mark, text: event.target.value } })} />
      <small>{mark.text.length}/320 characters. Up to 10 lines.</small>
      {tooManyLines && <p role="alert">Remove some line breaks to save this note.</p>}
      <label htmlFor="note-color">Paper color</label>
      <select id="note-color" value={mark.color} onChange={event => setNote({ ...note, mark: { ...mark, color: event.target.value } })}>
        {!palette.some(([, color]) => color === mark.color) && <option value={mark.color}>Original color</option>}
        {palette.map(([name, color]) => <option key={color} value={color}>{name}</option>)}
      </select>
      <fieldset>
        <legend>Size</legend>
        <div className="controls">
          <button type="button" aria-label="Decrease note size" disabled={busy || size <= 70}
            onClick={() => setNote({ ...note, mark: adjust({ ...mark, noteSize: size - 10 }) })}>−</button>
          <output aria-live="polite">{size}%</output>
          <button type="button" aria-label="Increase note size" disabled={busy || size >= 160}
            onClick={() => setNote({ ...note, mark: adjust({ ...mark, noteSize: size + 10 }) })}>+</button>
        </div>
      </fieldset>
      <fieldset>
        <legend>Move note</legend>
        <div className="controls">
          {[["Left", -24, 0], ["Up", 0, -24], ["Down", 0, 24], ["Right", 24, 0]].map(([direction, dx, dy]) =>
            <button key={direction} type="button" disabled={busy}
              onClick={() => setNote({ ...note, mark: adjust(mark, dx, dy) })}>{direction}</button>)}
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="controls">
        <button type="button" disabled={busy} onClick={() => setNote(null)}>Cancel</button>
        <button className="primary" disabled={busy || !live || !mark.text.trim() || tooManyLines}>{busy ? "Saving…" : "Save note"}</button>
      </div>
    </form>
  </dialog>;
}
