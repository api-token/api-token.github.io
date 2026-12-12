const KEYS = {
  KeyW: ['forward', 1],
  ArrowUp: ['forward', 1],
  KeyS: ['forward', -1],
  ArrowDown: ['forward', -1],
  KeyD: ['right', 1],
  KeyA: ['right', -1],
  ArrowRight: ['turn', 1],
  ArrowLeft: ['turn', -1],
};
const TAP_SLOP = 6;
const TAP_MS = 300;

const clamp = (v) => Math.max(-1, Math.min(1, v));

export function createInput(canvas, stick, onTap) {
  let dx = 0,
    dy = 0;
  const keys = new Set();
  const pointers = new Map();
  const thumb = stick.firstElementChild;

  const moveThumb = (x = 0, y = 0) => {
    thumb.style.transform = `translate(${x}px, ${y}px)`;
  };

  const stickVector = (p) => {
    const ox = p.x - p.cx;
    const oy = p.y - p.cy;
    const scale = 1 / Math.max(Math.hypot(ox, oy), p.r);
    return [ox * scale, oy * scale];
  };

  const start = (e, record) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, ...record });
  };

  const end = (id) => {
    if (pointers.get(id)?.kind === 'stick') moveThumb();
    pointers.delete(id);
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    start(e, {
      kind: 'look',
      t: e.timeStamp,
      dragged: false,
    });
  });

  stick.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const rect = stick.getBoundingClientRect();
    const r = (rect.width - thumb.offsetWidth) / 2 || rect.width / 2;
    start(e, { kind: 'stick', cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2, r });
    const [x, y] = stickVector(pointers.get(e.pointerId));
    moveThumb(x * r, y * r);
  });

  window.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    if (p.kind === 'look') {
      if (!p.dragged && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= TAP_SLOP) return;
      p.dragged = true;
      dx += e.clientX - p.x;
      dy += e.clientY - p.y;
    }
    p.x = e.clientX;
    p.y = e.clientY;
    if (p.kind === 'stick') {
      const [x, y] = stickVector(p);
      moveThumb(x * p.r, y * p.r);
    }
  });

  window.addEventListener('pointerup', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    end(e.pointerId);
    const quick = e.pointerType === 'mouse' || e.timeStamp - p.t < TAP_MS;
    if (p.kind === 'look' && !p.dragged && quick) onTap(e.clientX, e.clientY);
  });

  window.addEventListener('pointercancel', (e) => {
    if (pointers.get(e.pointerId)?.kind === 'look') dx = dy = 0;
    end(e.pointerId);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    pointers.clear();
    dx = dy = 0;
    moveThumb();
  });

  window.addEventListener('keydown', (e) => {
    if (
      document.body.classList.contains('editing') ||
      !(e.code in KEYS) ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey
    )
      return;
    e.preventDefault();
    keys.add(e.code);
  });

  window.addEventListener('keyup', (e) => keys.delete(e.code));

  return function read() {
    const axes = { forward: 0, right: 0, turn: 0 };
    for (const code of keys) {
      const [axis, sign] = KEYS[code];
      axes[axis] += sign;
    }
    for (const p of pointers.values()) {
      if (p.kind === 'stick') {
        const [x, y] = stickVector(p);
        axes.forward -= y;
        axes.right += x;
      }
    }
    let forward = clamp(axes.forward);
    let right = clamp(axes.right);
    const length = Math.hypot(forward, right);
    if (length > 1) {
      forward /= length;
      right /= length;
    }
    const motion = { forward, right, turn: clamp(axes.turn), dx, dy };
    dx = dy = 0;
    return motion;
  };
}
