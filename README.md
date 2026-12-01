# 🎨 Collaborative Whiteboard App

A real-time collaborative whiteboard built using the **MERN Stack** and **Socket.IO**, allowing multiple users to draw together and share cursor movements instantly — no authentication required. Simply share a room code and start collaborating!

---

## 🚀 Project Overview

This project is a real-time collaborative whiteboard web application where multiple users can join a shared room and draw together simultaneously.

Users can join rooms using simple alphanumeric codes, and all drawing actions and cursor movements are synchronized instantly across connected clients.

---

## Live Link

https://sync-board-vert-xi.vercel.app/

---

## 🛠️ Tech Stack

| Layer                   | Technology           |
| ----------------------- | -------------------- |
| Frontend                | React.js             |
| Backend                 | Node.js + Express.js |
| Database                | MongoDB              |
| Real-Time Communication | Socket.IO            |
| Styling                 | Tailwind CSS / CSS   |

---

## ✨ Features

### Shared boards

- Create a board in one click, then share its edit link or a separate view-only link. A 6–8 character room code also grants edit access, so share it only with editors.
- Boards save completed marks to MongoDB and reload them when participants join or reconnect. The connection status is visible while the board reloads.
- Use pencil, eraser, arrows, rectangles, text, sticky notes, or Pan with mouse, touch, and pen. Undo removes your latest mark. Clearing affects everyone and requires confirmation.
- Add a tutoring, brainstorm, or flowchart template to the canvas, or export the saved board as a PNG. Each board supports up to 500 marks.
- To enable adoption metrics, set `BOARD_METRICS_TOKEN` on the server and request `GET /api/v1/board-metrics` with that token as a bearer credential. The counts cover boards, boards marked by at least two distinct browser profiles, and boards opened on a later UTC date. Divide each outcome by the board count to get its rate.
- Deploy the Socket.IO backend on a host that supports persistent WebSocket connections. Serve the frontend over HTTPS and route direct `/room/*` and `/view/*` requests to the frontend entry page.

### 🏠 Room Management

* Join a room using a 6–8 character alphanumeric code.
* No login or registration required.
* Use **New board** to create a room. Joining requires an existing room code or a valid invite link.
* Enter a display name to appear in the participant list and on live cursors.

### ✏️ Drawing Features

* Pencil drawing tool.
* Multiple color options (Black, Red, Blue, Green).
* Adjustable stroke width using a slider.
* Clear canvas functionality.
* Smooth drawing experience using the HTML5 Canvas API.

### ⚡ Real-Time Collaboration

* Live drawing synchronization across all connected users.
* Real-time cursor tracking with unique colors for each user.
* Active user count display for each room.
* Multi-tab synchronization support.

---

## 📂 Project Structure

```text
project-root/
├── client/
│   ├── src/
│   │   ├── components/
│   │   │   ├── RoomJoin.jsx
│   │   │   ├── Whiteboard.jsx
│   │   │   ├── DrawingCanvas.jsx
│   │   │   ├── Toolbar.jsx
│   │   │   └── UserCursors.jsx
│   │   ├── socket.js
│   │   └── App.js
│   └── package.json
│
├── server/
│   ├── models/
│   │   └── Room.js
│   ├── routes/
│   │   └── roomRoutes.js
│   ├── socket/
│   │   └── socketHandlers.js
│   ├── server.js
│   └── package.json
│
└── README.md
```

---

## ⚙️ Installation & Setup

### Prerequisites

Make sure you have the following installed:

* Node.js (v16 or higher)
* MongoDB (Local or Atlas)
* npm or yarn

---

### 1️⃣ Clone the Repository

```bash
git clone https://github.com/your-username/collab-whiteboard.git
cd collab-whiteboard
```

---

### 2️⃣ Backend Setup

```bash
cd server
npm install
```

Create a `.env` file inside the `server/` directory:

```env
PORT=8000
MONGODB_URI=your_mongodb_connection_string
```

Start the backend server:

```bash
npm start
```

---

### 3️⃣ Frontend Setup

```bash
cd ../client
npm install
```

Create a `.env` file inside the `client/` directory:

```env
VITE_BACKEND_URL=http://localhost:8000
```

During Vite development, API and Socket.IO requests are proxied to this backend. If the variable is omitted, the proxy uses `http://127.0.0.1:8000`. Restart Vite after changing the backend URL.

Start the frontend:

```bash
npm run dev
```

---

## 📚 API Documentation

### Join or Create Room

| Method | Endpoint          |
| ------ | ----------------- |
| POST   | `/api/rooms/join` |

#### Request Body

```json
{
  "roomId": "abc123"
}
```

---

### Get Room Details

| Method | Endpoint             |
| ------ | -------------------- |
| GET    | `/api/rooms/:roomId` |

---

## 🔌 Socket.IO Events

### Client → Server

| Event          | Description                |
| -------------- | -------------------------- |
| `join-room`    | Join a room                |
| `cursor-move`  | Send cursor position       |
| `draw-start`   | Start drawing              |
| `draw-move`    | Continue drawing           |
| `draw-end`     | Finish drawing             |
| `clear-canvas` | Clear canvas for all users |

### Server → Client

| Event           | Description                 |
| --------------- | --------------------------- |
| `user-count`    | Updated active user count   |
| `cursor-update` | Receive cursor positions    |
| `draw-start`    | Start drawing event         |
| `draw-move`     | Receive drawing data        |
| `draw-end`      | End drawing event           |
| `clear-canvas`  | Clear canvas across clients |

---

## 🏗️ Architecture Overview

```text
[Client Browser]
        │
        ▼
[React Frontend]
        │
        ▼
[Express + Socket.IO Server]
        │
        ▼
[MongoDB]
```

---

## 🚀 Deployment Guide

### Backend Deployment

Deploy the backend using:

* Render
* Railway
* Vercel
* VPS / Docker Hosting

Ensure:

* WebSocket transport is enabled.
* CORS is configured correctly.
* MongoDB Atlas connection string is added to environment variables.

Example production environment variables:

```env
PORT=8000
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/whiteboard
```

---

### Frontend Deployment

Deploy the frontend using:

* Vercel
* Netlify

Set the following environment variable:

```env
VITE_BACKEND_URL=https://your-backend-url.com
```

---

### MongoDB Atlas Setup

1. Create a MongoDB Atlas cluster.
2. Add your backend server IP to the whitelist.
3. Replace the local MongoDB URI with the Atlas URI.
4. Redeploy the backend.

---

## ✅ Current Status

* [x] Join/Create room via room code
* [x] Real-time drawing synchronization
* [x] Real-time cursor tracking
* [x] Multi-tab synchronization
* [x] Shared canvas clearing
* [x] Active user tracking

---

## 📄 License

made with ❤️ by Vishal

