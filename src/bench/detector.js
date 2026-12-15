import './detector.css';

// Detector image viewer. The solver owns the physics; this only presents the
// irradiance maps it hands over, and never invents a value for a pixel.

const DECADES = 4;
const MARGIN = 14;
const TIGHT_MARGIN = 8;
const SIDE_INFO = 216;
const POWER_UNITS = [
  ['W', 1e3],
  ['mW', 1],
  ['µW', 1e-3],
  ['nW', 1e-6],
  ['pW', 1e-9],
];

// Polynomial fit of matplotlib's inferno: perceptually uniform, dark at zero.
const INFERNO = [
  [0.0002189403691192265, 0.001651004631001012, -0.01948089843709184],
  [0.1065134194856116, 0.5639564367884091, 3.932712388889277],
  [11.60249308247187, -3.972853965665698, -15.9423941062914],
  [-41.70399613139459, 17.43639888205313, 44.35414519872813],
  [77.162935699427, -33.40235894210092, -81.80730925738993],
  [-71.31942824499214, 32.62606426397723, 73.20951985803202],
  [25.13112622477341, -12.24266895238567, -23.07032500287172],
];
const LUT = new Uint8ClampedArray(256 * 3);
for (let i = 0; i < 256; i++)
  for (let c = 0; c < 3; c++) {
    let v = 0;
    for (let k = INFERNO.length - 1; k >= 0; k--) v = v * (i / 255) + INFERNO[k][c];
    LUT[i * 3 + c] = Math.round(255 * Math.min(1, Math.max(0, v)));
  }
const RAMP = Array.from({ length: 9 }, (_, i) => {
  const j = Math.round((i / 8) * 255) * 3;
  return `rgb(${LUT[j]} ${LUT[j + 1]} ${LUT[j + 2]}) ${i * 12.5}%`;
}).join(',');

const ICONS = {
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
  expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5"/>',
  collapse: '<path d="M20 10h-6V4M4 14h6v6M14 10l6.5-6.5M10 14l-6.5 6.5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

const escape = (text) =>
  String(text).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
const minus = (text) => text.replace(/^-/, '−');
const trim = (text) =>
  text.includes('.') && !text.includes('e') ? text.replace(/\.?0+$/, '') : text;
const powerUnit = (mw) => POWER_UNITS.find(([, s]) => mw >= s * 0.9995) ?? POWER_UNITS.at(-1);
export function formatPower(mw, suffix = '') {
  if (!(mw > 0)) return `0 mW${suffix}`;
  const [unit, size] = powerUnit(mw);
  const value = mw / size;
  return `${value < 0.01 ? '<0.01' : value.toPrecision(3)} ${unit}${suffix}`;
}
export function formatLength(mm) {
  if (Math.abs(mm) >= 1) return `${trim(mm.toPrecision(3))} mm`;
  return `${trim((mm * 1000).toPrecision(3))} µm`;
}
function niceLength(target) {
  const step = 10 ** Math.floor(Math.log10(target));
  return [5, 2, 1].map((n) => n * step).find((n) => n <= target) ?? step;
}
const level = (value, peak, scale) => {
  if (!(value > 0) || !(peak > 0)) return 0;
  if (scale === 'linear') return Math.min(1, value / peak);
  return Math.min(1, Math.max(0, 1 + Math.log10(value / peak) / DECADES));
};

export function createDetectorViewer({
  root = document.getElementById('detectorViewer'),
  button = document.getElementById('showDetector'),
  stage = root?.parentElement,
} = {}) {
  let meters = [];
  let currentId = null;
  let open = false;
  let chosen = false;
  let expanded = false;
  let scale = 'linear';
  let lockedPeak = null;
  let probe = null; // Fractional position [u, v] in the image, so it survives re-framing.
  let tabsKey = '';
  const last = new Map();
  const rasters = new Map();

  root.hidden = true;
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', 'Detector image');
  root.innerHTML = `
    <div class="dv-head">
      <div class="dv-tabs" role="group" aria-label="Detector"></div>
      <span class="dv-status" role="status"></span>
      <button type="button" class="dv-icon" data-act="expand" aria-pressed="false"></button>
      <button type="button" class="dv-icon" data-act="close" aria-label="Close detector view" title="Close (Esc)">${icon('close')}</button>
    </div>
    <div class="dv-image">
      <canvas tabindex="0" role="img"></canvas>
      <div class="dv-bar" aria-hidden="true"><i></i><span></span></div>
      <div class="dv-note"></div>
    </div>
    <div class="dv-info">
      <dl class="dv-stats">
        <div><dt>Power</dt><dd data-stat="power"></dd></div>
        <div><dt>Peak</dt><dd data-stat="peak"></dd></div>
      </dl>
      <div class="dv-key">
        <div class="dv-keyHead">
          <span>Irradiance <span class="dv-unit"></span></span>
          <div class="dv-scale" role="group" aria-label="Color scale">
            <button type="button" data-scale="linear" title="Linear color scale">Lin</button>
            <button type="button" data-scale="log" title="Logarithmic color scale, ${DECADES} decades">Log</button>
          </div>
        </div>
        <div class="dv-ramp" style="background:linear-gradient(to right,${RAMP})"></div>
        <div class="dv-ticks"><span></span><span></span><span></span></div>
      </div>
      <p class="dv-probe" aria-live="polite"></p>
      <div class="dv-foot"><p class="dv-field"></p>
        <button type="button" data-act="lock" aria-pressed="false" title="Lock the color scale at this peak to compare exposures">Lock scale</button>
      </div>
    </div>`;
  const $ = (selector) => root.querySelector(selector);
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const probeText = $('.dv-probe');
  probeText.id = 'detectorProbe';
  canvas.setAttribute('aria-describedby', probeText.id);

  button.type = 'button';
  button.innerHTML = `${icon('target')}<span>Detector</span>`;
  button.setAttribute('aria-controls', root.id || 'detectorViewer');
  button.title = 'Detector image';

  const meter = () => meters.find((m) => m.id === currentId) ?? null;
  const image = (m = meter()) => m?.image ?? last.get(m?.id) ?? null;

  function update(next = [], focusId) {
    meters = next;
    const ids = new Set(meters.map((m) => m.id));
    for (const id of last.keys()) if (!ids.has(id)) last.delete(id);
    for (const id of rasters.keys()) if (!ids.has(id)) rasters.delete(id);
    for (const m of meters) if (m.image) last.set(m.id, m.image);
    if (focusId != null && ids.has(focusId)) {
      if (currentId !== focusId) probe = null;
      currentId = focusId;
      open = chosen = true;
    } else if (!ids.has(currentId)) {
      currentId = meters[0]?.id ?? null;
      probe = null;
    }
    render();
  }

  function render() {
    // A preview under the pointer must not open a panel over the drop target.
    const has = meters.some((m) => !m.preview);
    const small = stage.clientWidth < 640 || stage.clientHeight < 420;
    if (!chosen) open = !small;
    button.hidden = !has;
    button.setAttribute('aria-expanded', String(has && open));
    root.hidden = !(has && open);
    const reserve = !root.hidden && !small;
    stage.style.setProperty(
      '--viewer-width',
      reserve ? 'clamp(230px, calc(22% + 50px), 310px)' : '0px',
    );
    if (root.hidden) {
      if (!has) lockedPeak = null;
      return;
    }
    root.dataset.mode = expanded ? 'expanded' : 'compact';
    root.toggleAttribute('data-tight', small && !expanded);
    renderTabs();
    renderText();
    layout();
    draw();
  }

  function renderTabs() {
    const key = meters.map((m) => `${m.id}\u0000${m.label}`).join('\u0001');
    const tabs = $('.dv-tabs');
    if (key !== tabsKey) {
      tabsKey = key;
      tabs.innerHTML =
        meters.length === 1
          ? `<strong>${escape(meters[0].label)}</strong>`
          : meters
              .map(
                (m) =>
                  `<button type="button" data-id="${escape(m.id)}" title="Show ${escape(m.label)}">${escape(m.label)}</button>`,
              )
              .join('');
      if (meters.length > 1)
        tabs.querySelectorAll('button').forEach((b, i) => (b.dataset.index = i));
    }
    tabs
      .querySelectorAll('button')
      .forEach((b) =>
        b.setAttribute('aria-pressed', String(meters[b.dataset.index]?.id === currentId)),
      );
    const toggle = $('[data-act=expand]');
    toggle.innerHTML = icon(expanded ? 'collapse' : 'expand');
    toggle.setAttribute('aria-pressed', String(expanded));
    toggle.setAttribute('aria-label', expanded ? 'Shrink detector view' : 'Expand detector view');
    toggle.title = expanded ? 'Shrink' : 'Expand for detail';
    root
      .querySelectorAll('[data-scale]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scale === scale)));
  }

  function renderText() {
    const m = meter();
    const img = image(m);
    const stale = !!img && (!!m.stale || !m.image);
    const dark = !!img && !(img.peak > 0);
    $('.dv-image').toggleAttribute('data-stale', stale);
    root.toggleAttribute('data-dark', dark);
    root.toggleAttribute('data-empty', !img);
    $('.dv-status').textContent = stale ? 'Updating…' : m.warning ? '⚠ Estimate' : '';
    $('.dv-status').title = m.warning ?? '';
    const note = $('.dv-note');
    note.className = 'dv-note';
    if (!img) {
      note.classList.add('busy');
      note.innerHTML = '<b>Calculating field…</b>';
    } else if (dark) {
      note.innerHTML = `<b>No light</b><span>Nothing reaches ${escape(m.label)}</span>`;
    } else note.innerHTML = '';

    const stats = (key, text) => ($(`[data-stat=${key}]`).textContent = text);
    stats('power', img ? formatPower(img.power) : '—');
    stats('peak', img ? formatPower(img.peak, '/mm²') : '—');

    // Key ticks share the peak's unit, named once in the key heading.
    const lock = $('[data-act=lock]');
    lock.disabled = !lockedPeak && !img?.peak;
    lock.textContent = lockedPeak ? 'Unlock scale' : 'Lock scale';
    lock.setAttribute('aria-pressed', String(!!lockedPeak));
    const ceiling = lockedPeak ?? img?.peak;
    const lit = ceiling > 0;
    const [unit, size] = lit ? powerUnit(ceiling) : ['mW', 1];
    $('.dv-unit').textContent = `${unit}/mm²`;
    const tick = (mw) => trim((mw / size).toPrecision(3));
    const labels = !lit
      ? ['', '', '']
      : scale === 'linear'
        ? ['0', tick(ceiling / 2), tick(ceiling)]
        : [tick(ceiling * 10 ** -DECADES), tick(ceiling * 10 ** (-DECADES / 2)), tick(ceiling)];
    root.querySelectorAll('.dv-ticks span').forEach((t, i) => (t.textContent = labels[i]));

    const bar = $('.dv-bar');
    bar.hidden = !img;
    if (img) {
      const length = niceLength(img.span * 0.28);
      bar.querySelector('i').style.width = `${(100 * length) / img.span}%`;
      bar.querySelector('span').textContent = formatLength(length);
      const zoom = m.diameter / img.span;
      $('.dv-field').textContent =
        `${formatLength(img.span)} field · Ø${formatLength(m.diameter)} detector` +
        (zoom >= 1.5 ? ` · ${zoom < 10 ? zoom.toFixed(1) : Math.round(zoom)}× zoom` : '');
    } else $('.dv-field').textContent = `Ø${formatLength(m.diameter)} detector`;

    canvas.setAttribute(
      'aria-label',
      img
        ? `${m.label} irradiance map, ${formatLength(img.span)} square field centred at ` +
            `x ${minus(img.x.toFixed(3))}, y ${minus(img.y.toFixed(3))} mm. ` +
            (dark
              ? 'No light.'
              : `Power ${formatPower(img.power)}, peak ${formatPower(img.peak, ' per square millimetre')}.`) +
            ' Use arrow keys to probe.'
        : `${m.label} irradiance map, calculating.`,
    );
    renderProbe();
  }

  function sample(img) {
    if (!probe) return null;
    const n = img.size;
    const col = Math.min(n - 1, Math.max(0, Math.floor(probe[0] * n)));
    const row = Math.min(n - 1, Math.max(0, Math.floor(probe[1] * n)));
    const pitch = img.span / n;
    return {
      col,
      row,
      x: img.x - img.span / 2 + (col + 0.5) * pitch,
      y: img.y + img.span / 2 - (row + 0.5) * pitch,
      value: img.pixels[row * n + col],
      digits: Math.min(4, Math.max(0, Math.ceil(-Math.log10(pitch)))),
    };
  }

  function renderProbe() {
    const img = image();
    const s = img && sample(img);
    if (!s) {
      probeText.textContent = img
        ? matchMedia('(any-pointer: coarse)').matches
          ? 'Touch the image to read values'
          : 'Point at the image to read values'
        : '';
      probeText.classList.remove('active');
      return;
    }
    const share = img.peak > 0 ? ` · ${Math.round((100 * s.value) / img.peak)}%` : '';
    probeText.classList.add('active');
    probeText.innerHTML =
      `<span>x <b>${minus(s.x.toFixed(s.digits))}</b> y <b>${minus(s.y.toFixed(s.digits))}</b> mm</span>` +
      `<span><b>${formatPower(s.value, '/mm²')}</b>${share}</span>`;
  }

  function layout() {
    const sw = stage.clientWidth;
    const sh = stage.clientHeight;
    const small = sw < 640 || sh < 420;
    const margin = small ? TIGHT_MARGIN : MARGIN;
    // Keep the view toolbar reachable, except for an expanded view on a small stage.
    const maxH = sh - 2 * margin - (small ? (expanded ? 0 : 40) : 46);
    root.style.setProperty('--margin', `${margin}px`);
    root.style.maxHeight = `${maxH}px`;
    let side;
    if (expanded) {
      const stacked = Math.min(sw - 2 * margin - 24, maxH - (small ? 62 : 220), 720);
      const beside = Math.min(sw - 2 * margin - 20 - SIDE_INFO - 14, maxH - 60, 720);
      const wide = beside >= stacked;
      root.toggleAttribute('data-wide', wide);
      side = wide ? beside : stacked;
    } else {
      root.removeAttribute('data-wide');
      // A thumbnail that leaves most of the board free for editing.
      side = small ? Math.min(sw * 0.42, sh * 0.5) : Math.min(260, Math.max(180, sw * 0.22));
    }
    const fit = (value) => {
      side = Math.floor(Math.max(96, value));
      root.style.setProperty('--side', `${side}px`);
    };
    fit(side);
    const over = root.scrollHeight - maxH;
    if (over > 0 && !(small && expanded)) fit(side - over);
  }

  function raster(id, img) {
    const peak = lockedPeak ?? img.peak;
    const cached = rasters.get(id);
    if (cached?.image === img && cached.scale === scale && cached.peak === peak) return cached;
    const offscreen = cached?.canvas ?? document.createElement('canvas');
    const n = img.size;
    if (offscreen.width !== n || offscreen.height !== n) offscreen.width = offscreen.height = n;
    const octx = offscreen.getContext('2d');
    const data = octx.createImageData(n, n);
    const rgba = data.data;
    for (let i = 0; i < n * n; i++) {
      const j = Math.round(255 * level(img.pixels[i], peak, scale)) * 3;
      rgba[i * 4] = LUT[j];
      rgba[i * 4 + 1] = LUT[j + 1];
      rgba[i * 4 + 2] = LUT[j + 2];
      rgba[i * 4 + 3] = 255;
    }
    octx.putImageData(data, 0, 0);
    const result = { canvas: offscreen, image: img, scale, peak };
    rasters.set(id, result);
    return result;
  }

  function draw() {
    if (root.hidden) return;
    const m = meter();
    const img = image(m);
    const dpr = window.devicePixelRatio || 1;
    const size = Math.round(canvas.clientWidth * dpr) || 1;
    if (canvas.width !== size) canvas.width = canvas.height = size;
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, size, size);
    if (!img) return;
    if (img.peak > 0) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(raster(m.id, img).canvas, 0, 0, size, size);
    }
    // Detector clear aperture, centred on the detector axis (0, 0).
    const k = size / img.span;
    const cx = (0 - (img.x - img.span / 2)) * k;
    const cy = (img.y + img.span / 2 - 0) * k;
    const r = (m.diameter / 2) * k;
    const far = Math.max(
      ...[0, size].flatMap((x) => [0, size].map((y) => Math.hypot(x - cx, y - cy))),
    );
    if (far > r && r > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, size, size);
      ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
      ctx.fillStyle = '#05060880';
      ctx.fill('evenodd');
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.setLineDash([5 * dpr, 4 * dpr]);
      ctx.lineWidth = 1.25 * dpr;
      ctx.strokeStyle = '#8df8e1cc';
      ctx.stroke();
      ctx.restore();
    }
    const s = sample(img);
    if (s) {
      const pitch = size / img.size;
      const px = (s.col + 0.5) * pitch;
      const py = (s.row + 0.5) * pitch;
      const arm = 9 * dpr;
      const gap = Math.max(3 * dpr, pitch / 2 + 1.5 * dpr);
      ctx.save();
      ctx.lineCap = 'round';
      for (const [width, color] of [
        [3 * dpr, '#000a'],
        [1.25 * dpr, '#fff'],
      ]) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.beginPath();
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          ctx.moveTo(px + dx * gap, py + dy * gap);
          ctx.lineTo(px + dx * (gap + arm), py + dy * (gap + arm));
        }
        ctx.stroke();
        if (pitch >= 6 * dpr) ctx.strokeRect(px - pitch / 2, py - pitch / 2, pitch, pitch);
      }
      ctx.restore();
    }
  }

  function setProbe(next) {
    probe = next;
    renderProbe();
    draw();
  }
  function probeAt(e) {
    const box = canvas.getBoundingClientRect();
    setProbe([
      Math.min(0.9999, Math.max(0, (e.clientX - box.left) / box.width)),
      Math.min(0.9999, Math.max(0, (e.clientY - box.top) / box.height)),
    ]);
  }
  function peakProbe(img) {
    let best = 0;
    for (let i = 1; i < img.pixels.length; i++) if (img.pixels[i] > img.pixels[best]) best = i;
    const n = img.size;
    return [((best % n) + 0.5) / n, (Math.floor(best / n) + 0.5) / n];
  }

  function setOpen(next) {
    open = next;
    if (!open) expanded = false;
    chosen = true;
    if (!open && root.contains(document.activeElement)) button.focus();
    render();
  }

  button.addEventListener('click', () => setOpen(!open));
  root.addEventListener('click', (e) => {
    const target = e.target.closest('button');
    if (!target) return;
    if (target.dataset.id != null) {
      currentId = meters[target.dataset.index]?.id ?? currentId;
      render();
    } else if (target.dataset.scale) {
      scale = target.dataset.scale;
      render();
    } else if (target.dataset.act === 'lock') {
      lockedPeak = lockedPeak ? null : image()?.peak;
      render();
    } else if (target.dataset.act === 'expand') {
      expanded = !expanded;
      render();
    } else if (target.dataset.act === 'close') setOpen(false);
  });
  root.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Keep viewer keys away from the board's shortcuts (arrows move parts, Esc leaves).
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      if (expanded) {
        expanded = false;
        render();
      } else setOpen(false);
      return;
    }
    const img = image();
    if (e.target !== canvas || !img) return;
    const step = (e.shiftKey ? 10 : 1) / img.size;
    const move = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }[e.key];
    if (move) {
      e.preventDefault();
      const [u, v] = probe ?? [0.5, 0.5];
      setProbe([
        Math.min(0.9999, Math.max(0, u + move[0])),
        Math.min(0.9999, Math.max(0, v + move[1])),
      ]);
    } else if (e.key === 'Home' || e.key.toLowerCase() === 'p') {
      e.preventDefault();
      if (img.peak > 0) setProbe(peakProbe(img));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      expanded = !expanded;
      render();
    }
  });
  canvas.addEventListener('focus', () => {
    const img = image();
    if (!probe && img?.peak > 0) setProbe(peakProbe(img));
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (!image()) return;
    canvas.setPointerCapture(e.pointerId);
    probeAt(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!image()) return;
    if (e.pointerType === 'mouse' || canvas.hasPointerCapture(e.pointerId)) probeAt(e);
  });
  canvas.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && document.activeElement !== canvas) setProbe(null);
  });
  canvas.addEventListener('dblclick', () => {
    expanded = !expanded;
    render();
  });
  if (window.ResizeObserver) new ResizeObserver(() => render()).observe(stage);
  else window.addEventListener('resize', render);

  return { update, raster };
}
