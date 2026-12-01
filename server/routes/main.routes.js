
import express from "express";
import { createRoom, joinRoom, getRoom } from "../controllers/room.controllers.js";
import { Room } from "../models/room.models.js";

const router = express.Router();
router.post("/rooms", createRoom);
router.post("/boards", createRoom);
router.post("/boards/join", joinRoom);

router.get("/board-metrics", async (req, res, next) => {
  const token = process.env.BOARD_METRICS_TOKEN;
  if (!token || req.get("authorization") !== `Bearer ${token}`) return res.sendStatus(404);
  try {
    const [totals] = await Room.aggregate([
      { $match: { viewKey: { $exists: true } } },
      { $group: {
        _id: null,
        boards: { $sum: 1 },
        collaborative: { $sum: { $cond: ["$collaborative", 1, 0] } },
        reopened: { $sum: { $cond: ["$reopened", 1, 0] } },
      } },
      { $project: { _id: 0 } },
    ]);
    res.set("Cache-Control", "no-store").json(totals ?? { boards: 0, collaborative: 0, reopened: 0 });
  } catch (error) {
    next(error);
  }
});

// @route   POST /api/v1/rooms/join
router.post("/rooms/join", joinRoom);

// @route   GET /api/v1/rooms/:roomId
router.get("/rooms/:roomId", getRoom);

export default router;
