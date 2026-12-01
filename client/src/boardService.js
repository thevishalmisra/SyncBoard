export const backendUrl = import.meta.env.DEV ? "" : (import.meta.env.VITE_BACKEND_URL ?? "").replace(/\/$/, "");
export const validRoomCode = code => typeof code === "string" && /^[a-z0-9]{6,8}$/i.test(code);

export async function requestRoom(create, code) {
  const response = await fetch(`${backendUrl}/api/v1/boards${create ? "" : "/join"}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(create ? {} : { roomId: code }),
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404 && !create && response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("No board matches that room code. Check it with the person who invited you.");
  }
  if (response.status !== (create ? 201 : 200) || !response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("The board service is unavailable or out of date. Restart or update the backend, then try again.");
  }
  const { roomId } = await response.json();
  if (!validRoomCode(roomId) || (!create && roomId !== code)) {
    throw new Error("The board service returned an invalid room code. Update the backend and try again.");
  }
  return roomId;
}
