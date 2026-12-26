// Standard Gamepad mapping. Snapshot values, since browsers can reuse the
// same Gamepad and GamepadButton objects between polls.
function stick(x = 0, y = 0) {
  const r = Math.hypot(x, y);
  const dead = 0.18;
  if (r <= dead || !Number.isFinite(r)) return [0, 0];
  const scale = (Math.min(1, r) - dead) / ((1 - dead) * r);
  return [x * scale, y * scale];
}

export function readGamepad(pads, prev) {
  const pad = pads?.find((p) => p?.connected && p.mapping === 'standard');
  if (!pad) return null;
  if (pad.index !== prev?.index) prev = null;
  const [x, down] = stick(pad.axes[0], pad.axes[1]);
  const [lookX, lookY] = stick(pad.axes[2], pad.axes[3]);
  const held = pad.buttons.map((b, i) => {
    // Give each analogue trigger a separate release threshold.
    if (i === 6 || i === 7) return b.value >= (prev?.held[i] ? 0.35 : 0.55);
    return b.pressed;
  });
  const active = !!(x || down || lookX || lookY || held.some(Boolean));
  // After connection, focus loss or a menu, wait for neutral. A held
  // trigger must neither fire on return nor swing when finally released.
  if ((!prev || prev.waiting) && active) return { index: pad.index, waiting: true, held: [] };
  const press = (i) => held[i] && !prev?.held[i];
  const edges = {};
  if (press(0)) edges.interactPressed = true;
  if (press(1)) edges.dodgePressed = true;
  if (press(2)) edges.healPressed = true;
  if (press(3)) edges.specialPressed = true;
  if (press(6)) edges.rmbPressed = true;
  if (press(7)) edges.lmbPressed = true;
  if (prev?.held[7] && !held[7]) edges.lmbReleased = true;
  if (press(11)) edges.lockPressed = true;
  return {
    index: pad.index, held, active, edges, x, y: -down, lookX, lookY,
    sprint: held[4], guard: held[6], attack: held[7],
    confirm: press(0), back: press(1), guide: press(8), pause: press(9),
    direction: press(12) || press(14) ? -1 : press(13) || press(15) ? 1 : 0,
  };
}
