export const WIDTH = 1600;
export const HEIGHT = 1000;

export const templates = {
  Tutoring: ["Question", "Work it out", "What did we learn?"],
  Brainstorm: ["Ideas", "Group related ideas", "Next steps"],
  Flowchart: ["Start", "Decision", "Outcome"],
};

export function templateMarks(name) {
  return templates[name].flatMap((text, index) => {
    const x = 75 + index * 330;
    const mark = {
      id: crypto.randomUUID(), tool: "note", text, points: [[x, 80]],
      color: ["#dbeafe", "#fef3c7", "#dcfce7"][index], width: 3,
    };
    if (name !== "Flowchart" || index === 2) return [mark];
    return [mark, { ...mark, id: crypto.randomUUID(), tool: "arrow",
      points: [[x + 238, 141], [x + 320, 141]], color: "#263852" }];
  });
}

function wrapText(ctx, text, width) {
  return text.split(/\r?\n/).flatMap(paragraph => {
    const lines = [];
    let line = "";
    for (const token of paragraph.split(/\s+/)) {
      if (line && ctx.measureText(`${line} ${token}`).width > width) {
        lines.push(line);
        line = "";
      }
      if (line) line += " ";
      for (const character of token) {
        if (line && ctx.measureText(line + character).width > width) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    return [...lines, line];
  });
}

export function noteLayout(ctx, mark) {
  ctx.save();
  ctx.font = "18px system-ui";
  const lines = wrapText(ctx, mark.text, 206);
  ctx.restore();
  const baseHeight = Math.max(122, lines.length * 23 + 28);
  const scale = Math.min((mark.noteSize ?? 100) / 100, HEIGHT / baseHeight);
  const width = 230 * scale;
  const height = baseHeight * scale;
  return { lines, width, height, scale, x: Math.min(mark.points[0][0], WIDTH - width),
    y: Math.max(0, Math.min(mark.points[0][1], HEIGHT - height)) };
}

export function paint(ctx, mark) {
  const { points, tool, color, width, text } = mark;
  const [x, y] = points[0];
  const [endX, endY] = points.at(-1);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (tool === "text" || tool === "note") {
    ctx.font = "18px system-ui";
    if (tool === "note") {
      const note = noteLayout(ctx, mark);
      ctx.fillRect(note.x, note.y, note.width, note.height);
      ctx.strokeStyle = "#a5adc0";
      ctx.lineWidth = 1;
      ctx.strokeRect(note.x + .5, note.y + .5, note.width - 1, note.height - 1);
      ctx.fillStyle = "#172640";
      ctx.translate(note.x, note.y);
      ctx.scale(note.scale, note.scale);
      note.lines.forEach((line, row) => ctx.fillText(line, 12, 27 + row * 23));
    } else {
      const left = Math.min(x, WIDTH - 440);
      const lines = wrapText(ctx, text, 440);
      const top = Math.min(y, HEIGHT - lines.length * 23);
      lines.forEach((line, row) => ctx.fillText(line, left, top + 20 + row * 23));
    }
  } else if (tool === "rectangle") {
    ctx.strokeRect(x, y, endX - x, endY - y);
  } else {
    if (tool === "eraser") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = Math.max(16, width);
    }
    ctx.beginPath();
    ctx.moveTo(x, y);
    if (tool === "arrow") {
      const angle = Math.atan2(endY - y, endX - x);
      ctx.lineTo(endX, endY);
      for (const offset of [-0.5, 0.5]) {
        ctx.moveTo(endX, endY);
        ctx.lineTo(endX - 17 * Math.cos(angle + offset), endY - 17 * Math.sin(angle + offset));
      }
    } else {
      for (const [px, py] of points) ctx.lineTo(px, py);
      if (points.length === 1) ctx.lineTo(x + 0.01, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}
