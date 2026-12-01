import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import mongoose from "mongoose";
import express from "express";
import { Server } from "socket.io";
import { io as connect } from "../../client/node_modules/socket.io-client/build/esm/index.js";
import { socketHandlers } from "./socketHandlers.js";
import { Room } from "../models/room.models.js";
import routes from "../routes/main.routes.js";

const uri = process.env.SYNCBOARD_TEST_MONGO;
assert.ok(uri, "Set SYNCBOARD_TEST_MONGO to a disposable MongoDB instance");
await mongoose.connect(uri, { dbName: "syncboard_smoke", serverSelectionTimeoutMS: 5000 });
await Room.init();
const app = express();
app.use(express.json());
app.use("/api/v1", routes);
const http = createServer(app);
const io = new Server(http);
socketHandlers(io);
await new Promise(resolve => http.listen(0, "127.0.0.1", resolve));
const sockets = [];
const unknownCode = randomUUID().slice(0, 8);
let roomId;
const editorId = randomUUID();

async function open(key, visitor, view = false, name = view ? "Viewer" : "Editor") {
  const socket = connect(`http://127.0.0.1:${http.address().port}`, { forceNew: true, reconnection: false });
  sockets.push(socket);
  const state = await socket.timeout(3000).emitWithAck("open-existing-board", { key, visitor, view, name });
  assert.equal(state.error, undefined);
  return [socket, state];
}

const change = (socket, action, marks) => socket.timeout(3000).emitWithAck("board-change", { action, marks });
const mark = tool => ({ id: randomUUID(), tool, points: [[100, 100]], color: "#abcdef", width: 3, text: "Hello" });

try {
  const post = (path, body) => fetch(`http://127.0.0.1:${http.address().port}/api/v1${path}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  assert.equal((await post("/boards/join", { roomId: unknownCode })).status, 404);
  const unknown = connect(`http://127.0.0.1:${http.address().port}`);
  sockets.push(unknown);
  const missing = await unknown.timeout(3000).emitWithAck("open-existing-board", { key: unknownCode, visitor: editorId, name: "Editor" });
  assert.match(missing.error, /No board matches/);
  assert.equal(await Room.exists({ roomId: unknownCode }), null);
  const created = await post("/boards", {});
  assert.equal(created.status, 201);
  ({ roomId } = await created.json());
  assert.match(roomId, /^[a-z0-9]{8}$/i);
  const joinedRoom = await post("/boards/join", { roomId });
  assert.equal(joinedRoom.status, 200);
  assert.deepEqual(await joinedRoom.json(), { roomId });
  const [editor, first] = await open(roomId, editorId);
  assert.equal(first.revision, 0);
  const saved = mark("pencil");
  assert.equal((await change(editor, "add", [saved])).marks.length, 1);
  const presence = new Promise(resolve => editor.once("board-presence", resolve));
  const [guest, joined] = await open(roomId, randomUUID(), false, "Guest");
  assert.deepEqual((await presence).map(member => member.name), ["Editor", "Guest"]);
  assert.equal(joined.marks[0].id, saved.id);
  const [viewer, viewed] = await open(first.viewKey, randomUUID(), true);
  assert.equal(viewed.marks.length, 1);
  assert.match((await change(viewer, "clear")).error, /cannot edit/);
  assert.equal((await change(guest, "undo")).marks.length, 1);
  const updated = new Promise(resolve => viewer.once("board-state", resolve));
  assert.equal((await change(guest, "add", [mark("note"), mark("arrow")])).marks.length, 3);
  assert.equal((await updated).marks.length, 3);
  const note = (await Room.findOne({ roomId })).marks.find(item => item.tool === "note");
  const edited = new Promise(resolve => viewer.once("board-state", resolve));
  const edit = await guest.timeout(3000).emitWithAck("board-change", {
    action: "edit-note", marks: [{ ...note, text: "Updated\nMultiline note", points: [[124, 76]], noteSize: 130 }],
    originalText: note.text, originalColor: note.color, originalPoint: note.points[0], originalSize: 100,
  });
  assert.equal(edit.marks.find(item => item.id === note.id).text, "Updated\nMultiline note");
  const sharedNote = (await edited).marks.find(item => item.id === note.id);
  assert.equal(sharedNote.text, "Updated\nMultiline note");
  assert.deepEqual(sharedNote.points, [[124, 76]]);
  assert.equal(sharedNote.noteSize, 130);
  editor.disconnect();
  const [returning, restored] = await open(roomId, editorId);
  assert.equal(restored.marks.length, 3);
  assert.equal(restored.marks.find(item => item.id === note.id).noteSize, 130);
  const undone = await change(returning, "undo");
  assert.equal(undone.marks.length, 2);
  assert.ok(undone.marks.every(item => item.id !== saved.id));
  assert.equal((await change(returning, "clear")).marks.length, 0);
  assert.ok((await Room.findOne({ roomId })).collaborative);
  await Room.collection.updateOne({ roomId }, { $set: { createdAt: new Date("2020-01-01") } });
  await open(roomId, randomUUID());
  assert.ok((await Room.findOne({ roomId })).reopened);
  console.log("Board smoke test passed");
} finally {
  sockets.forEach(socket => socket.disconnect());
  await io.close();
  if (roomId) await Room.deleteOne({ roomId });
  await mongoose.disconnect();
}
