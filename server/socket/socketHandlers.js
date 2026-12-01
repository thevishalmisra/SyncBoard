import { createHash, randomUUID } from "node:crypto";
import { Room } from "../models/room.models.js";

const queues = new Map();
const uuid = /^[a-f0-9-]{36}$/i;
const roomCode = /^[a-z0-9]{6,8}$/i;
const tools = new Set(["pencil", "eraser", "arrow", "rectangle", "text", "note"]);

function validMark(mark) {
  return mark && typeof mark.id === "string" && uuid.test(mark.id) && tools.has(mark.tool)
    && typeof mark.color === "string" && /^#[a-f0-9]{6}$/i.test(mark.color)
    && Number.isInteger(mark.width) && mark.width >= 1 && mark.width <= 32
    && (mark.noteSize === undefined || (mark.tool === "note" && Number.isInteger(mark.noteSize)
      && mark.noteSize >= 70 && mark.noteSize <= 160))
    && typeof mark.text === "string" && mark.text.length <= 320 && mark.text.split(/\r?\n/).length <= 10
    && Array.isArray(mark.points) && mark.points.length > 0 && mark.points.length <= 500
    && mark.points.every(point => Array.isArray(point) && point.length === 2
      && point.every((value, index) => Number.isFinite(value) && value >= 0 && value <= [1600, 1000][index]));
}

function enqueue(key, action, ack) {
  const next = (queues.get(key) ?? Promise.resolve()).then(action).catch(error => {
    console.error("Board operation failed:", error.message);
    ack({ error: "Could not save or load the board. Try again." });
  });
  queues.set(key, next);
  void next.then(() => { if (queues.get(key) === next) queues.delete(key); });
}

function snapshot(room) {
  return { marks: room.marks, revision: room.revision };
}

export function socketHandlers(io) {
  function presence(channel) {
    const members = [...(io.sockets.adapter.rooms.get(channel) ?? [])].map(id => {
      const { name, view } = io.sockets.sockets.get(id).data;
      return { id, name, view };
    });
    io.to(channel).emit("board-presence", members);
  }
  io.on("connection", socket => {
    const openExistingBoard = async (data, ack) => {
      if (typeof ack !== "function" || socket.data.opening || socket.data.channel) return;
      const name = typeof data?.name === "string" ? data.name.trim() : "";
      if (!name || name.length > 32) return ack({ error: "Enter a display name of up to 32 characters." });
      if (typeof data?.key !== "string" || typeof data?.visitor !== "string"
        || !(data.view ? uuid : roomCode).test(data.key) || !uuid.test(data.visitor)) {
        return ack({ error: "Invalid board link or room code." });
      }
      socket.data.opening = true;
      try {
        const room = data.view
          ? await Room.findOne({ viewKey: data.key })
          : await Room.findOne({ roomId: data.key });
        if (!room) return ack({ error: data.view ? "This viewing link does not match a board." : "No board matches that room code." });
        const channel = `board:${room.id}`;
          socket.data.opening = channel;
        enqueue(channel, async () => {
          if (!socket.connected) return;
          const current = await Room.findById(room.id);
          if (!current.viewKey) current.viewKey = randomUUID();
          if (current.createdAt && current.createdAt.toISOString().slice(0, 10) !== new Date().toISOString().slice(0, 10)) {
            current.reopened = true;
          }
          if (current.isModified()) await current.save();
          if (!socket.connected) return;
          const owner = createHash("sha256").update(data.visitor).digest("hex");
          Object.assign(socket.data, { channel, boardId: current.id, view: !!data.view, visitor: owner, name });
          await socket.join(channel);
          ack({ ...snapshot(current), owner, viewKey: current.viewKey });
          presence(channel);
        }, ack);
      } catch (error) {
        console.error("Board open failed:", error.message);
        ack({ error: "Could not open this board. Try again." });
      } finally {
        if (socket.data.opening === true) socket.data.opening = false;
      }
    };
    socket.on("open-existing-board", openExistingBoard);
    socket.on("open-board", openExistingBoard);

    socket.on("board-change", (data, ack) => {
      const { channel, boardId, view, visitor } = socket.data;
      if (typeof ack !== "function") return;
      if (!channel || view) return ack({ error: "This connection cannot edit the board." });
      const action = data?.action;
      const incoming = data?.marks;
      if (!["add", "undo", "clear", "edit-note"].includes(action) || (action === "add"
        && (!Array.isArray(incoming) || !incoming.length || incoming.length > 5 || !incoming.every(validMark)))) {
        return ack({ error: "Invalid board change." });
      }
      enqueue(channel, async () => {
        const room = await Room.findById(boardId);
        if (action === "add") {
          const ids = new Set(room.marks.map(mark => mark.id));
          const additions = [];
          for (const { id, tool, color, width, text, points, noteSize } of incoming) {
            if (ids.has(id)) continue;
            ids.add(id);
            additions.push({ id, tool, color, width, text, points, ...(noteSize === undefined ? {} : { noteSize }), owner: visitor });
          }
          if (!additions.length) return ack(snapshot(room));
          if (room.marks.length + additions.length > 500) return ack({ error: "Board is full. Export it before clearing or start a new board." });
          room.marks.push(...additions);
          if (!room.firstEditor) room.firstEditor = visitor;
          else if (room.firstEditor !== visitor) room.collaborative = true;
        } else if (action === "edit-note") {
          const edit = incoming?.[0];
          if (!validMark(edit) || edit.tool !== "note" || !edit.text.trim()) return ack({ error: "Enter some note text." });
          const index = room.marks.findIndex(mark => mark.id === edit.id && mark.tool === "note");
          if (index < 0) return ack({ error: "This note was removed. Close the editor and try another note." });
          const current = room.marks[index];
          if (current.text !== data.originalText || current.color !== data.originalColor
            || current.points[0][0] !== data.originalPoint?.[0] || current.points[0][1] !== data.originalPoint?.[1]
            || (current.noteSize ?? 100) !== data.originalSize) {
            return ack({ error: "Someone updated this note. Close the editor and reopen it to see their changes." });
          }
          room.marks.set(index, { ...current, text: edit.text, color: edit.color,
            points: [edit.points[0]], noteSize: edit.noteSize ?? 100 });
        } else if (action === "undo") {
          const index = room.marks.findLastIndex(mark => mark.owner === visitor);
          if (index === -1) return ack(snapshot(room));
          room.marks.splice(index, 1);
        } else {
          room.marks = [];
        }
        room.revision += 1;
        room.lastActivity = new Date();
        await room.save();
        ack(snapshot(room));
        socket.to(channel).emit("board-state", snapshot(room));
      }, ack);
    });

    socket.on("board-preview", data => {
      const { channel, view } = socket.data;
      if (!channel || view) return;
      if (data !== null && !validMark(data)) return;
      const target = data === null ? socket.to(channel) : socket.volatile.to(channel);
      target.emit("board-preview", { sender: socket.id, mark: data });
    });
    socket.on("board-cursor", point => {
      const { channel, view } = socket.data;
      if (!channel || view) return;
      if (point !== null && (!Array.isArray(point) || point.length !== 2
        || !point.every((value, index) => Number.isFinite(value) && value >= 0 && value <= [1600, 1000][index]))) return;
      const target = point === null ? socket.to(channel) : socket.volatile.to(channel);
      target.emit("board-cursor", { sender: socket.id, point });
    });
    socket.on("disconnect", () => {
      const { channel } = socket.data;
      if (!channel) return;
      io.to(channel).emit("board-preview", { sender: socket.id, mark: null });
      io.to(channel).emit("board-cursor", { sender: socket.id, point: null });
      presence(channel);
    });
  });
}
