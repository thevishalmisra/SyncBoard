import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { requestRoom } from "../boardService.js";

export default function RoomJoin() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  async function openBoard(create) {
    setBusy(true);
    setError("");
    try {
      const roomId = await requestRoom(create, code.trim());
      navigate(`/room/${roomId}`);
    } catch (failure) {
      setError(failure instanceof TypeError || failure.name === "TimeoutError"
        ? "Cannot contact the board service. Start the backend and try again."
        : failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="start">
    <section>
      <p className="brand">SyncBoard</p>
      <h1>Draw together on a shared board.</h1>
      <p>Start a board and share the link. No account needed.</p>
      <button className="primary" disabled={busy} onClick={() => openBoard(true)}>New board</button>
      <form onSubmit={event => {
        event.preventDefault();
        void openBoard(false);
      }}>
        <label htmlFor="room-code">Have a room code?</label>
        <div className="controls">
          <input id="room-code" value={code} onChange={event => setCode(event.target.value)}
            pattern="[A-Za-z0-9]{6,8}" title="Enter 6–8 letters or numbers" maxLength={8} required />
          <button disabled={busy}>Join board</button>
        </div>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  </main>;
}
