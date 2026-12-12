import * as THREE from 'three';
import { trace } from '../physics.js';
import {
  controls,
  example,
  examples,
  fits,
  limits,
  makePart,
  parts,
  pitch,
  validLayout,
} from './layout.js';
import { createBoard, scale, tableHeight } from './model.js';
import './editor.css';

const symbols = {
  laser: 'M2 6h16v12H2zM18 10h3v4h-3m3-2h10M5 9v6m3-6v6',
  lens: 'M16 2Q5 12 16 22Q27 12 16 2ZM2 12h28',
  mirror: 'M6 21L25 2M9 22L28 3M2 11h14V2m-3 3 3-3 3 3',
  splitter: 'M6 21L25 2M2 12h28M16 12V2m-3 3 3-3 3 3M27 9l3 3-3 3',
  polarizer: 'M16 2a10 10 0 1 0 .01 0M6 13l11-11M8 18 22 4M12 21 25 8m-8 14 9-9',
  detector: 'M3 4h26v16H3ZM6 15l6-5 4 5 6-8 4 3',
  pbs: 'M6 2h20v20H6ZM6 22 26 2M2 12h28M16 12V2',
  quarter: 'M7 3h18v18H7ZM2 12h9q2-8 5 0t5 0h9',
  half: 'M7 3h18v18H7ZM2 12q3-12 7 0t7 0q3-12 7 0t7 0',
  iris: 'M16 2a10 10 0 1 0 .01 0M16 8a4 4 0 1 0 .01 0M6 12l10-4 7-3m-7 11 9-4m-9 4-7 3',
  stop: 'M19 3h7v18h-7ZM2 12h16m-5-5 5 5-5 5',
};
const icon = (type) =>
  `<svg width="32" height="24" viewBox="0 0 32 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="${symbols[type]}"/></svg>`;
const $ = (id) => document.getElementById(id);
const storageKey = 'observatory:bench:v1';
const power = (mw) =>
  Math.abs(mw) < 1e-12 ? '0.000 mW' : mw > 0 && mw < 0.0005 ? '<0.001 mW' : mw.toFixed(3) + ' mW';
const snap = (value, step) => Math.round(value / step) * step;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (validLayout(saved)) return saved;
  } catch {}
  return example('Split & focus');
}

export function createEditor(scene, invalidate, resize) {
  const board = createBoard(scene);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 25);
  const surface = $('surface');
  const ray = new THREE.Raycaster();
  const panel = $('properties');
  const history = [];
  let layout = load();
  let result;
  let selected = null;
  let placing = null;
  let drag = null;
  let step = pitch;
  let top = false;
  const active = () => !$('editor').hidden;
  const current = () => layout.find((p) => p.id === selected);
  const nextId = () => Math.max(0, ...layout.map((p) => p.id)) + 1;

  function record(before) {
    if (before === JSON.stringify(layout)) return;
    history.push(before);
    if (history.length > 64) history.shift();
    $('undo').disabled = false;
    save();
  }
  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(layout));
    } catch {
      $('hint').textContent = 'Storage unavailable. Changes last until you reload.';
    }
  }
  function replace(next, id = null) {
    const before = JSON.stringify(layout);
    layout = next;
    simulate();
    select(id);
    record(before);
  }

  function projectLabels() {
    const rect = surface.getBoundingClientRect();
    const meters = layout.filter((p) => p.type === 'detector');
    const points = meters.map((p) =>
      new THREE.Vector3(p.x * scale, tableHeight, -p.y * scale).project(camera),
    );
    const tags = points.map((pos) => ({
      x: (rect.width * (1 + pos.x)) / 2,
      y: ((1 - pos.y) * rect.height) / 2,
    }));
    $('labels').innerHTML = meters
      .map((p, i) => {
        const { x, y } = tags[i];
        const crowded = tags.some(
          (tag, j) => j !== i && Math.abs(tag.x - x) < 135 && Math.abs(tag.y - y) < 27,
        );
        const left = crowded ? x : Math.max(59, Math.min(rect.width - 59, x));
        const offset = (42 * rect.width * scale) / (camera.right - camera.left);
        const top = Math.min(rect.height - 32, y + offset + 10);
        return `<div class="tag" style="left:${left}px;top:${top}px">D${i + 1}${crowded ? '' : ' · ' + power(result.readings.get(p.id).detected)}</div>`;
      })
      .join('');
  }

  function fitCamera(width, height) {
    const pixels = Math.min((width - 18) / 4.4, Math.max(height - 82, 80) / (top ? 2.18 : 2.08));
    camera.right = width / (2 * pixels);
    camera.left = -camera.right;
    camera.top = height / (2 * pixels);
    camera.bottom = -camera.top;
    camera.position.set(0, 2.98, top ? 0.001 : 1.25);
    camera.lookAt(0, tableHeight + 0.15, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    projectLabels();
    invalidate();
  }

  function simulate() {
    result = trace(layout);
    board.update(layout, result.segments);
    invalidate();
  }
  function update() {
    simulate();
    measurements();
  }
  function measurements() {
    const meters = layout.filter((p) => p.type === 'detector');
    $('readings').innerHTML =
      '<h3>Detectors</h3>' +
      (meters.length
        ? meters
            .map((p, i) => {
              const m = result.readings.get(p.id);
              return `<button class="meter ${selected === p.id ? 'current' : ''}" data-id="${p.id}">D${i + 1}<b>${power(m.detected)}</b><span class="detail">${m.detected ? m.spot.toFixed(1) + ' mm' : '—'}</span></button>`;
            })
            .join('') + '<div class="detail">Power · spot width</div>'
        : '<p>Add a detector to measure the beam.</p>');
    const input = layout.reduce((sum, p) => sum + (p.type === 'laser' ? p.power : 0), 0);
    const entries = [
      ['Input', input],
      ['Detected', meters.reduce((s, p) => s + result.readings.get(p.id).detected, 0)],
      ['Absorbed', result.absorbed],
      ['Off board', result.escaped],
    ];
    const limited = result.truncated > input * 1e-6;
    if (limited) entries.push(['Trace limit', result.truncated]);
    $('balance').innerHTML =
      '<h3>Power budget</h3>' +
      entries
        .map(([name, value]) => `<div class="row"><span>${name}</span><b>${power(value)}</b></div>`)
        .join('');
    if (limited) $('balance').innerHTML += '<p class="warning">Some paths reached a tracing limit.</p>';
    const p = current();
    if (p && $('incident')) $('incident').textContent = power(result.readings.get(p.id).incident);
    board.highlight(p);
    projectLabels();
  }

  function property(key, p) {
    const [title, unit, min, max, tick] = controls[key];
    let label = title;
    if (key === 'angle' && p.type === 'laser') label = 'Direction';
    if (key === 'axis') label = { laser: 'Polarization', polarizer: 'Pass axis' }[p.type] ?? 'Fast axis';
    const attrs = `min="${min}" max="${max}" step="${tick}" value="${key === 'focal' ? Math.abs(p[key]) : p[key]}" data-field="${key}"`;
    return `<div class="field"><div class="row"><label for="number-${key}">${label}</label>
      <label><input type="number" id="number-${key}" ${attrs}><span>${unit}</span></label></div>
      <input type="range" aria-label="${label}" ${attrs}></div>`;
  }

  function hint() {
    const moveHint = matchMedia('(pointer: coarse)').matches
      ? 'Drag to move · Tap a part to edit'
      : 'Drag to move · Arrows to nudge';
    $('hint').textContent = placing
      ? 'Tap a free position for the ' + parts[placing.type].name.toLowerCase()
      : current()
        ? moveHint
        : 'Pick a component below or select one on the board';
  }
  function properties() {
    const p = current();
    hint();
    document
      .querySelectorAll('#palette button')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.type === placing?.type));
    surface.style.cursor = placing ? 'crosshair' : '';
    surface.title = '';
    if (!p) {
      panel.innerHTML = placing
        ? `<h2>${icon(placing.type)}${parts[placing.type].name}</h2><button id="cancel">Cancel placement</button>`
        : '<h2>Workbench</h2><p>Pick a part, tap the board, then drag it into alignment. The detectors update as you move.</p><p class="detail">1,080 × 510 mm · ideal planar optics</p>';
      return;
    }
    const pos = (key) =>
      `<label>${key.toUpperCase()} <input type="number" data-field="${key}" min="${-limits[key]}" max="${limits[key]}" step="1" value="${p[key]}"></label>`;
    panel.innerHTML = `<h2>${icon(p.type)}${parts[p.type].name}</h2>
      <div class="row">${pos('x')}${pos('y')}</div><div class="detail">Center in mm</div>
      ${p.type === 'lens' ? `<div class="row"><button id="sign" title="Switch focal length sign">${p.focal > 0 ? 'Converging (+)' : 'Diverging (−)'} ⇄</button></div>` : ''}
      ${Object.keys(controls)
        .filter((key) => key in p)
        .map((key) => property(key, p))
        .join('')}
      ${p.type === 'detector' || p.type === 'mirror' ? '<div class="detail">Face the gold arrow toward the incoming beam.</div>' : ''}
      ${p.type !== 'laser' ? '<div class="row detail">Incident power <span id="incident"></span></div>' : ''}
      <div class="row"><button id="copy">Copy</button><button id="remove">Remove</button></div>`;
  }
  function select(id, part = null) {
    selected = id;
    placing = part;
    drag = null;
    properties();
    $('panel').scrollTop = 0;
    measurements();
    invalidate();
  }
  function change(p, key, value) {
    const before = JSON.stringify(layout);
    if (key === 'x' || key === 'y') {
      const candidate = { ...p, [key]: Math.round(value) };
      if (!fits(layout, candidate)) {
        $('hint').textContent = 'Outside the grid or too close to another mount.';
        return false;
      }
    }
    hint();
    p[key] = value;
    update();
    record(before);
    return true;
  }

  let sliderStart;
  panel.oninput = (e) => {
    const el = e.target;
    if (el.type !== 'range') return;
    sliderStart ??= JSON.stringify(layout);
    const p = current(),
      k = el.dataset.field;
    p[k] = el.valueAsNumber * (k === 'focal' ? Math.sign(p.focal) : 1);
    $('number-' + k).value = el.value;
    update();
  };
  panel.onchange = (e) => {
    const el = e.target;
    if (el.type === 'range') {
      if (sliderStart) record(sliderStart);
      sliderStart = null;
      return;
    }
    const p = current(),
      k = el.dataset.field;
    if (!el.validity.valid || !el.value) {
      el.value = k === 'focal' ? Math.abs(p[k]) : p[k];
      $('hint').textContent =
        'Use a value from ' + el.min + ' to ' + el.max + ' in steps of ' + el.step + '.';
      return;
    }
    const value = el.valueAsNumber * (k === 'focal' ? Math.sign(p.focal) : 1);
    if (!change(p, k, value)) el.value = p[k];
    const range = panel.querySelector('input[type=range][data-field=' + k + ']');
    if (range) range.value = el.value;
  };
  panel.onkeydown = (e) => {
    if (e.key === 'Enter' && e.target.type === 'number') e.target.blur();
  };
  panel.onclick = (e) => {
    const p = current();
    switch (e.target.id) {
      case 'sign':
        change(p, 'focal', -p.focal);
        properties();
        measurements();
        break;
      case 'remove':
        replace(layout.filter((q) => q !== p));
        break;
      case 'cancel':
        select(null);
        break;
      case 'copy':
        select(null, { ...p, id: nextId() });
        break;
    }
  };
  $('readings').onclick = (e) => {
    const button = e.target.closest('button');
    if (button) select(+button.dataset.id);
  };

  $('palette').innerHTML = Object.keys(parts)
    .map((type) => {
      const title = parts[type].name;
      const short =
        { pbs: 'PBS', quarter: 'λ/4 plate', half: 'λ/2 plate', stop: 'Stop', splitter: 'Splitter' }[
          type
        ] || title;
      return `<button data-type="${type}" title="${title}" aria-label="${title}">${icon(type)}${short}</button>`;
    })
    .join('');
  $('palette').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const type = b.dataset.type;
    select(null, placing?.type === type ? null : makePart(nextId(), type, 0, 0));
  };

  function gridPoint(e) {
    const rect = surface.getBoundingClientRect();
    ray.setFromCamera(
      {
        x: (2 * (e.clientX - rect.left)) / rect.width - 1,
        y: 1 - (2 * (e.clientY - rect.top)) / rect.height,
      },
      camera,
    );
    const point = ray.ray.at(
      (tableHeight - ray.ray.origin.y) / ray.ray.direction.y,
      new THREE.Vector3(),
    );
    return { x: point.x / scale, y: -point.z / scale };
  }
  function candidate(point) {
    const x = snap(point.x - (drag?.dx || 0), step),
      y = snap(point.y - (drag?.dy || 0), step);
    return { ...(drag ? current() : placing), x, y };
  }
  surface.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    if (document.activeElement.matches('input')) document.activeElement.blur();
    const point = gridPoint(e);
    if (placing) {
      const p = candidate(point);
      if (layout.length >= 48 || !fits(layout, p)) {
        $('hint').textContent =
          layout.length >= 48
            ? 'Limit reached. Remove a part first.'
            : 'Use a free hole with 75 mm of spacing.';
        return;
      }
      replace([...layout, p], p.id);
      return;
    }
    const id = board.pick(ray);
    const p =
      layout.find((q) => q.id === id) ||
      layout.find((q) => Math.hypot(q.x - point.x, q.y - point.y) <= 38);
    select(p?.id ?? null);
    if (p) {
      surface.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, dx: point.x - p.x, dy: point.y - p.y, before: JSON.stringify(layout) };
    }
  };
  surface.onpointermove = (e) => {
    if (!e.isPrimary) return;
    if (!placing && !drag) {
      if (e.pointerType !== 'mouse') return;
      gridPoint(e);
      const id = board.pick(ray);
      const part = layout.find((q) => q.id === id);
      surface.title = part ? parts[part.type].name + ' · ' + part.x + ', ' + part.y + ' mm' : '';
      return;
    }
    const p = candidate(gridPoint(e)),
      valid = fits(layout, p);
    if (!drag || !valid) {
      $('hint').textContent = valid
        ? parts[p.type].name + ' · ' + p.x + ', ' + p.y + ' mm'
        : 'Keep mounts on the grid and 75 mm apart.';
      board.highlight(p, valid);
      invalidate();
      return;
    }
    hint();
    if (p.x === current().x && p.y === current().y) {
      board.highlight(p);
      invalidate();
      return;
    }
    Object.assign(current(), p);
    panel.querySelector('[data-field=x]').value = p.x;
    panel.querySelector('[data-field=y]').value = p.y;
    update();
  };
  surface.onpointerleave = () => {
    if (placing) {
      hint();
      board.highlight(null);
      invalidate();
    }
  };
  surface.onlostpointercapture =
    surface.onpointerup =
    surface.onpointercancel =
      (e) => {
        if (drag?.id !== e.pointerId) return;
        record(drag.before);
        drag = null;
        hint();
        board.highlight(current());
        invalidate();
      };

  function undo() {
    if (!history.length) return;
    layout = JSON.parse(history.pop());
    simulate();
    select(null);
    $('undo').disabled = !history.length;
    save();
  }
  $('undo').onclick = undo;
  $('clear').onclick = () => replace([]);
  for (const name of Object.keys(examples)) $('examples').add(new Option(name, name));
  $('examples').onchange = (e) => {
    if (e.target.value) replace(example(e.target.value));
    e.target.value = '';
  };
  $('theory').onclick = () => $('guide').showModal();
  $('snap').onclick = (e) => {
    step = step === pitch ? 1 : pitch;
    e.target.textContent = step + ' mm grid';
    e.target.setAttribute('aria-pressed', step === pitch);
  };
  $('tilt').onclick = (e) => {
    top = !top;
    e.target.textContent = top ? 'Angle view' : 'Top view';
    resize();
  };
  function toggle(open) {
    if (drag) record(drag.before);
    $('editor').hidden = !open;
    $('hud').hidden = open;
    document.body.classList.toggle('editing', open);
    board.highlight(null);
    resize();
    if (open) {
      select(null);
      surface.focus({ preventScroll: true });
    } else $('openBench').focus({ preventScroll: true });
    invalidate();
  }
  $('openBench').onclick = () => toggle(true);
  $('leave').onclick = () => toggle(false);
  window.addEventListener('keydown', (e) => {
    if (!$('studio').hidden || !$('mechanics').hidden || $('guide').open || e.altKey) return;
    if (!active()) {
      if (e.code === 'KeyB' && !e.metaKey && !e.ctrlKey) toggle(true);
      return;
    }
    if (e.key === 'Escape') return placing ? select(null) : toggle(false);
    if (e.target.matches('input,select')) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      undo();
      return;
    }
    const p = current();
    if (!p) return;
    if (e.key === 'Delete') return $('remove').click();
    const dir = { ArrowLeft: ['x', -1], ArrowRight: ['x', 1], ArrowUp: ['y', 1], ArrowDown: ['y', -1] }[
      e.key
    ];
    if (dir) {
      e.preventDefault();
      const [k, d] = dir;
      if (change(p, k, p[k] + d * (e.shiftKey ? 1 : step)))
        panel.querySelector('[data-field=' + k + ']').value = p[k];
    }
  });
  simulate();
  return { camera, active, fitCamera, enter: () => toggle(true), group: board.group };
}
