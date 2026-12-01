import { Room } from "../models/room.models.js";
import { randomInt, randomUUID } from "node:crypto";

export async function createRoom(_req, res, next) {
  try {
    const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    const roomId = Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join("");
    const room = await Room.create({ roomId, viewKey: randomUUID() });
    res.status(201).json({ roomId: room.roomId });
  } catch (error) {
    next(error);
  }
}

export const joinRoom = async (req, res) => {
  const { roomId } = req.body;

  if (typeof roomId !== 'string' || !/^[a-z0-9]{6,8}$/i.test(roomId)) {
    return res.status(400).json({ error: 'Invalid roomId' });
  }

  try {
    if (!(await Room.exists({ roomId }))) return res.status(404).json({ error: "No board matches that room code." });
    return res.status(200).json({ roomId });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Server error' });
  }
};

// Get Room Info
export const getRoom = async (req, res) => {
  const { roomId } = req.params;

  try {
    const room = await Room.findOne({ roomId });
    if (!room) return res.status(404).json({ error: 'Room not found' });
    return res.status(200).json({ room });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Server error' });
  }
};
