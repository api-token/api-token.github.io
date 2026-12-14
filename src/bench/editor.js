import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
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
import { createCatalog } from './catalog.js';
import { opticalLayout } from './mounts.js';
import './editor.css';

const partName = (p) => p.cad?.codes.at(-1) ?? parts[p.type].name;
const symbols = {
  hardware: 'M4 7L16 2L28 7V17L16 22L4 17ZM4 7L16 12L28 7M16 12V22',
  laser: 'M2 6h16v12H2zM18 10h3v4h-3m3-2h10M5 9v6m3-6v6',
  lens: 'M16 2Q5 12 16 22Q27 12 16 2ZM2 12h28',
  mirror: 'M6 21L25 2M9 22L28 3M2 11h14V2m-3 3 3-3 3 3',
  phase: 'M2 12Q5 1 8 12T14 12M14 3V21M18 3V21M18 12Q21 23 24 12T30 12',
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
    if (!Array.isArray(saved)) return example('Mach–Zehnder');
    for (const p of saved) {
      if (p.type === 'laser' && !('wavelength' in p)) p.wavelength = 632.8;
      if (p.type === 'mirror' && !('piston' in p)) p.piston = 0;
    }
    if (validLayout(saved)) return saved;
  } catch {}
  return example('Mach–Zehnder');
}

export function createEditor(scene, invalidate, resize) {
  const models = new Map();
  const board = createBoard(scene, models);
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
  let preview = null;
  let tappedBoard = false;
  const orbit = new OrbitControls(camera, surface);
  orbit.maxPolarAngle = Math.PI * 0.43;
  orbit.minZoom = 0.65;
  orbit.maxZoom = 16;
  orbit.zoomToCursor = true;
  orbit.screenSpacePanning = false;
  orbit.addEventListener('change', () => {
    tappedBoard = false;
    camera.updateMatrixWorld();
    $('tilt').textContent = orbit.getPolarAngle() < 0.001 ? 'Angle view' : 'Top view';
    if (result && active()) projectLabels();
    invalidate();
  });
  const active = () => !$('editor').hidden;
  const current = () => layout.find((p) => p.id === selected);
  const nextId = () => Math.max(0, ...layout.map((p) => p.id)) + 1;

  const catalog = createCatalog(
    models,
    () => {
      catalog.sync(placing ? [...layout, placing] : layout);
      board.update(experiment(), result.segments);
      invalidate();
      if ($('mountPanel')) catalog.inspect(current());
    },
    (type, cad) => select(null, makePart(nextId(), type, 0, 0, { cad })),
    (next) =>
      replace(
        layout.map((p) => (p.id === next.id ? next : p)),
        next.id,
      ),
    (next) => {
      replace(next, next.find((p) => p.type === 'mirror').id);
      resetCamera();
    },
  );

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
    preview = null;
    const before = JSON.stringify(layout);
    layout = next;
    simulate();
    select(id);
    record(before);
  }

  const experiment = () => (preview ? [...layout, preview] : layout);
  function projectLabels() {
    const rect = surface.getBoundingClientRect();
    const meters = experiment().filter((p) => p.type === 'detector');
    const offset = (42 * rect.width * scale * camera.zoom) / (camera.right - camera.left);
    const lift = offset * (1 + 2 * Math.sin(orbit.getPolarAngle())) + 18;
    const compact = rect.width < 520 || rect.height < 340;
    const margin = compact ? 38 : 60;
    const toolbar = $('view').getBoundingClientRect();
    const tags = meters.map((p) => {
      const pos = new THREE.Vector3(p.x * scale, tableHeight, -p.y * scale).project(camera);
      const x = (rect.width * (1 + pos.x)) / 2;
      const y = ((1 - pos.y) * rect.height) / 2;
      const clearance = x - margin < toolbar.right - rect.left ? toolbar.bottom - rect.top : 0;
      const above = y < rect.height / 2 && y > lift + clearance + 12;
      return {
        x,
        left: Math.max(margin, Math.min(rect.width - margin, x)),
        top: above ? y - lift : Math.min(rect.height - 32, y + offset + 10),
        visible: Math.abs(pos.x) <= 1 && Math.abs(pos.y) <= 1,
      };
    });
    $('labels').innerHTML = tags
      .map(({ x, left, top, visible }, i) => {
        if (!visible) return '';
        const crowded = tags.some(
          (tag, j) =>
            j !== i &&
            tag.visible &&
            Math.abs(tag.left - left) < margin * 2 &&
            Math.abs(tag.top - top) < (compact ? 19 : 27),
        );
        const reading = power(result.readings.get(meters[i].id).detected);
        const value = crowded ? '' : (compact ? ' ' : ' · ') + reading;
        return `<div class="tag" style="left:${crowded ? x : left}px;top:${top}px">D${i + 1}${value}</div>`;
      })
      .join('');
  }

  function resetCamera(top = false) {
    orbit.target.set(0, tableHeight + 0.15, 0);
    camera.position.copy(orbit.target).add(new THREE.Vector3(top ? 0 : -0.61, 4, top ? 0 : 3.32));
    camera.zoom = 1;
    orbit.update();
    resize();
  }

  function fitCamera(width, height) {
    if (!width || !height) return;
    const pixels = Math.min((width - 18) / 4.75, Math.max(height - 82, 80) / 2.42);
    camera.right = width / (2 * pixels);
    camera.left = -camera.right;
    camera.top = height / (2 * pixels);
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    projectLabels();
    invalidate();
  }

  function simulate() {
    const trial = experiment();
    result = trace(opticalLayout(trial));
    board.update(trial, result.segments);
    invalidate();
  }
  function update() {
    simulate();
    measurements();
  }
  function measurements() {
    const meters = experiment().filter((p) => p.type === 'detector');
    const input = experiment().reduce((sum, p) => sum + (p.type === 'laser' ? p.power : 0), 0);
    $('readings').innerHTML =
      '<h3>Detectors</h3>' +
      (meters.length
        ? meters
            .map((p, i) => {
              const m = result.readings.get(p.id);
              return `<button style="--signal:${input ? (100 * m.detected) / input : 0}%" class="meter ${selected === p.id ? 'current' : ''}" data-id="${p.id}">D${i + 1}<b>${power(m.detected)}</b><span class="detail">${m.detected ? m.spot.toFixed(1) + ' mm' : '—'}</span></button>`;
            })
            .join('') + '<div class="detail">Power · spot width</div>'
        : '<p>Add a detector to measure the beam.</p>');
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
    if (limited)
      $('balance').innerHTML += '<p class="warning">Some paths reached a tracing limit.</p>';
    const p = current();
    if (p && $('incident')) $('incident').textContent = power(result.readings.get(p.id).incident);
    board.highlight(preview || p);
    projectLabels();
  }

  function property(key, p) {
    const [title, unit, min, max, tick] = controls[key];
    let label = title;
    if (key === 'angle' && p.type === 'laser') label = 'Direction';
    if (key === 'axis')
      label = { laser: 'Polarization', polarizer: 'Pass axis' }[p.type] ?? 'Fast axis';
    const attrs = `min="${min}" max="${max}" step="${tick}" value="${key === 'focal' ? Math.abs(p[key]) : p[key]}" data-field="${key}"`;
    return `<div class="field"><div class="row"><label for="number-${key}">${label}</label>
      <label><input type="number" id="number-${key}" ${attrs}><span>${unit}</span></label></div>
      <input type="range" aria-label="${label}" ${attrs}></div>`;
  }

  function hint() {
    const moveHint = matchMedia('(pointer: coarse)').matches
      ? 'Drag to move · Tap a part to edit'
      : 'Drag to move · R to rotate · Drag board to orbit';
    $('hint').textContent = placing
      ? 'Place ' + partName(placing) + ' · ' + placing.angle + '°'
      : current()
        ? moveHint
        : 'Pick a part below · Drag board to orbit';
  }
  function rotationButtons() {
    return '<div class="row"><button id="rotateBack">↻ 45°</button><button id="rotate">↺ 45°</button><button id="flip">Flip</button></div>';
  }
  function rotate(degrees) {
    const p = placing || current();
    if (!p) return;
    const angle = ((p.angle + degrees + 540) % 360) - 180;
    if (placing) {
      placing.angle = angle;
      if (preview) previewAt({ ...preview, angle });
      hint();
    } else {
      change(p, 'angle', angle);
      properties();
      measurements();
    }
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
        ? `<h2>${icon(placing.type)}<span id="placingName"></span></h2><p>Tap a free position on the board.</p>${rotationButtons()}<button id="cancel">Cancel placement</button>`
        : `<h2>${layout.length ? 'Optical layout' : 'Empty breadboard'}</h2><p>Choose a part below, then tap the board. Select any mount to move or rotate it.</p>
        <p class="detail">${layout.length} / 48 parts · planar optics</p>
        <button id="interferometer">Load Mach–Zehnder</button>`;
      if (placing) $('placingName').textContent = partName(placing);
      return;
    }
    const pos = (key) =>
      `<label>${key.toUpperCase()} <input type="number" data-field="${key}" min="${-limits[key]}" max="${limits[key]}" step="1" value="${p[key]}"></label>`;
    panel.innerHTML = `<h2>${icon(p.type)}${parts[p.type]?.name ?? 'Thorlabs hardware'}</h2>
      <div id="mountPanel"></div>
      ${p.cad ? '<button id="inspectPart">Inspect in 3D</button>' : ''}
      ${p.type === 'phase' ? '<p>Sweep from 0° to 180° to swap the outputs of a balanced interferometer.</p>' : ''}
      ${p.type === 'phase' ? property('phase', p) : ''}
      ${p.type === 'mirror' ? property('piston', p) : ''}
      <div class="row">${pos('x')}${pos('y')}</div><div class="detail">Center in mm</div>
      ${p.type === 'lens' ? `<div class="row"><button id="sign" title="Switch focal length sign">${p.focal > 0 ? 'Converging (+)' : 'Diverging (−)'} ⇄</button></div>` : ''}
      ${Object.keys(controls)
        .filter((key) => key in p && key !== 'phase' && key !== 'piston')
        .map((key) => property(key, p) + (key === 'angle' ? rotationButtons() : ''))
        .join('')}
      ${p.type === 'splitter' ? '<p class="detail">At −45°, a rightward beam splits right and up. Use another splitter to recombine the arms.</p>' : ''}
      ${p.type === 'mirror' ? '<p class="detail">Positive travel increases the optical path. At normal incidence the path changes by twice the travel.</p>' : ''}
      ${p.type === 'detector' || p.type === 'mirror' ? '<div class="detail">Face the gold arrow toward the incoming beam.</div>' : ''}
      ${p.type !== 'laser' && p.type !== 'hardware' ? '<div class="row detail">Incident power <span id="incident"></span></div>' : ''}
      <div class="row"><button id="copy">Copy</button><button id="remove">Remove</button></div>`;
    catalog.inspect(p);
  }
  function select(id, part = null) {
    clearPreview();
    selected = id;
    placing = part;
    drag = null;
    catalog.sync(placing ? [...layout, placing] : layout);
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
    if (!el.dataset.field) return;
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
      case 'inspectPart': {
        const bounds = board.bounds(p.id);
        bounds.getCenter(orbit.target);
        const size = bounds.getSize(new THREE.Vector3()).length();
        camera.position.copy(orbit.target).add(new THREE.Vector3(3, 2, 4));
        camera.zoom = THREE.MathUtils.clamp(
          (0.8 * Math.min(camera.right - camera.left, camera.top - camera.bottom)) / size,
          orbit.minZoom,
          orbit.maxZoom,
        );
        camera.updateProjectionMatrix();
        orbit.update();
        projectLabels();
        invalidate();
        return;
      }
      case 'rotate':
        return rotate(45);
      case 'rotateBack':
        return rotate(-45);
      case 'flip':
        return rotate(180);
      case 'interferometer':
        return loadExample('Mach–Zehnder');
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
        {
          phase: 'Phase',
          pbs: 'PBS',
          quarter: 'λ/4 plate',
          half: 'λ/2 plate',
          stop: 'Stop',
          splitter: 'Splitter',
        }[type] || title;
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
  function clearPreview() {
    if (!preview) return;
    preview = null;
    update();
  }
  function previewAt(p) {
    if (preview && preview.x === p.x && preview.y === p.y && preview.angle === p.angle) return;
    preview = p;
    update();
  }

  surface.addEventListener(
    'pointerdown',
    (e) => {
      tappedBoard = false;
      if (e.button !== 0 || !e.isPrimary) return;
      if (document.activeElement.matches('input')) document.activeElement.blur();
      const point = gridPoint(e);
      if (placing) {
        e.stopImmediatePropagation();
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
      tappedBoard = !p;
      if (p) {
        select(p.id);
        e.stopImmediatePropagation();
        surface.setPointerCapture(e.pointerId);
        drag = {
          id: e.pointerId,
          dx: point.x - p.x,
          dy: point.y - p.y,
          before: JSON.stringify(layout),
        };
      }
    },
    true,
  );
  surface.onclick = () => {
    if (tappedBoard && current()) select(null);
  };
  surface.onpointermove = (e) => {
    if (!e.isPrimary) return;
    if (!placing && !drag) {
      if (e.pointerType !== 'mouse') return;
      gridPoint(e);
      const id = board.pick(ray);
      const part = layout.find((q) => q.id === id);
      surface.title = part ? partName(part) + ' · ' + part.x + ', ' + part.y + ' mm' : '';
      return;
    }
    const p = candidate(gridPoint(e)),
      valid = fits(layout, p);
    if (placing && layout.length >= 48) {
      $('hint').textContent = 'Limit reached. Remove a part first.';
      return;
    }
    if (!drag || !valid) {
      if (valid) previewAt(p);
      else clearPreview();
      $('hint').textContent = valid
        ? partName(p) + ' · ' + p.x + ', ' + p.y + ' mm'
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
      clearPreview();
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
    preview = null;
    layout = JSON.parse(history.pop());
    simulate();
    select(null);
    $('undo').disabled = !history.length;
    save();
  }
  $('undo').onclick = undo;
  $('clear').onclick = () => {
    replace([]);
    resetCamera();
  };
  for (const name of Object.keys(examples)) $('examples').add(new Option(name, name));
  function loadExample(name) {
    const next = example(name);
    const control = next.find(
      (p) => p.type === 'phase' || (name === 'Michelson' && p.type === 'mirror'),
    );
    replace(next, control?.id);
    resetCamera();
  }
  $('examples').onchange = (e) => {
    if (e.target.value) loadExample(e.target.value);
    e.target.value = '';
  };
  $('theory').onclick = () => $('guide').showModal();
  $('snap').onclick = (e) => {
    step = step === pitch ? 1 : pitch;
    e.target.textContent = step + ' mm grid';
    e.target.setAttribute('aria-pressed', step === pitch);
  };
  $('tilt').onclick = () => resetCamera(orbit.getPolarAngle() >= 0.001);
  $('benchFit').onclick = () => resetCamera();
  function toggle(open) {
    if (drag) record(drag.before);
    drag = null;
    clearPreview();
    board.edit(open);
    $('editor').hidden = !open;
    $('hud').hidden = open;
    document.body.classList.toggle('editing', open);
    board.highlight(null);
    if (open) {
      resetCamera();
      select(layout.find((p) => p.type === 'phase')?.id ?? null);
      if (document.activeElement !== document.body) surface.focus({ preventScroll: true });
    } else {
      resize();
      $('openBench').focus({ preventScroll: true });
    }
    invalidate();
  }
  $('openBench').onclick = () => toggle(true);
  $('leave').onclick = () => toggle(false);
  window.addEventListener('keydown', (e) => {
    if (
      !$('studio').hidden ||
      !$('mechanics').hidden ||
      $('guide').open ||
      $('partsDialog').open ||
      e.altKey
    )
      return;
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
    if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey) return rotate(e.shiftKey ? -45 : 45);
    const p = current();
    if (!p) return;
    if (e.key === 'Delete') return $('remove').click();
    const dir = {
      ArrowLeft: ['x', -1],
      ArrowRight: ['x', 1],
      ArrowUp: ['y', 1],
      ArrowDown: ['y', -1],
    }[e.key];
    if (dir) {
      e.preventDefault();
      const [k, d] = dir;
      if (change(p, k, p[k] + d * (e.shiftKey ? 1 : step)))
        panel.querySelector('[data-field=' + k + ']').value = p[k];
    }
  });
  simulate();
  return {
    scene: board.scene,
    camera,
    active,
    fitCamera,
    enter: () => toggle(true),
    group: board.group,
  };
}
