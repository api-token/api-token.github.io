import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createDetectorViewer, formatPower } from './detector.js';
import { frame } from '../exposure.js';
import { SHOWN, trace } from '../physics.js';
import { createFieldScheduler, detectorKey } from './fieldScheduler.js';
import {
  boardHoles,
  controls,
  mountedExample,
  examples,
  fits,
  limits,
  nearbyCopy,
  parts,
  pitch,
  validLayout,
} from './layout.js';
import { createBoard, scale, tableHeight } from './model.js';
import { adjustments, dragValue, rotationControl } from './adjustments.js';
import { createCatalog } from './catalog.js';
import { icon } from './partIcons.js';
import {
  attach,
  attachDroppingSupport,
  splitComponent,
  stack,
  seatPosition,
  worldPoint,
  opticalLayout,
  boardPattern,
  onBoard,
  looseOnly,
  validMount,
  tapAt,
  mounts,
  synthetic,
} from './mounts.js';
import './editor.css';
import { openDesigns } from './designs.js';
import { createFileMenu } from './files.js';
import { createDesignTools } from './ai/tools.js';
import { mountDesigner } from './ai/chat.js';

const partName = (p) => parts[p.type]?.name ?? p.cad.codes.at(-1);
const componentName = (p, i) => {
  const { codes } = p.cad;
  const name = i === codes.length - 1 ? parts[p.type]?.name : null;
  const code = synthetic(codes[i]) ? null : codes[i];
  return [name, code, codes.length > 1 && `${i + 1}/${codes.length}`].filter(Boolean).join(' · ');
};
const $ = (id) => document.getElementById(id);
const power = (mw) =>
  Math.abs(mw) < 1e-12 ? '0.000 mW' : mw > 0 && mw < 0.0005 ? '<0.001 mW' : mw.toFixed(3) + ' mW';
const snap = (value, step) => Math.round(value / step) * step;
const STALE_MS = 180;

export function createEditor(scene, invalidate, resize) {
  const models = new Map();
  const board = createBoard(scene, models);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 25);
  const surface = $('surface');
  const tip = $('partTip');
  const ray = new THREE.Raycaster();
  const panel = $('properties');
  const history = [];
  const designs = openDesigns();
  let layout = designs.initialLayout;
  let result;
  const viewer = createDetectorViewer();
  let worker, waveResult, waveKey, waveError, dispatched, staleTimer;
  let detectors = [];
  let selected = null;
  let component;
  let clipboard;
  let hovered;
  let hoverTimer;
  let placing = null;
  let allowLoose = false;
  let drag = null;
  let join = null;
  let targets = [];
  let preview = null;
  let tappedBoard = false;
  const orbit = new OrbitControls(camera, surface);
  orbit.maxPolarAngle = Math.PI * 0.43;
  orbit.minZoom = 0.65;
  orbit.maxZoom = 16;
  orbit.zoomToCursor = true;
  orbit.screenSpacePanning = false;
  orbit.addEventListener('change', () => {
    clearHover();
    tappedBoard = false;
    camera.updateMatrixWorld();
    $('tilt').textContent = orbit.getPolarAngle() < 0.001 ? 'Angle view' : 'Top view';
    if (result && active()) projectLabels();
    invalidate();
  });
  const active = () => !$('editor').hidden;
  const current = () => layout.find((p) => p.id === selected);
  const inferable = (p) =>
    !!p && p.cad.codes.length === 1 && !tapAt(p.cad, 0) && p.cad.face === undefined;
  const nextId = () => Math.max(0, ...layout.map((p) => p.id)) + 1;
  const attachOrDropSupport = (base, child, port, index) =>
    (placing ? attachDroppingSupport : attach)(base, child, port, index);

  const catalog = createCatalog(
    models,
    () => {
      catalog.sync(placing ? [...layout, placing] : layout);
      if (inferable(placing)) {
        const tap = catalog.mountingPoints(placing.cad.codes[0]);
        if (tap) select(null, { ...placing, cad: { ...placing.cad, taps: [tap] } });
      }
      board.update(experiment(), result.segments);
      focusComponent();
      if (join?.next) {
        board.highlight(placing || current(), true, join.seat);
        board.previewJoint(join, (placing || current()).id);
      }
      invalidate();
      if ($('mountPanel')) catalog.inspect(current(), component);
    },
    current,
    (part) => select(null, { ...part, id: nextId() }),
    replacePart,
    update,
  );

  const files = createFileMenu(designs, () => layout, (next) => {
    history.length = 0;
    viewer.update([]);
    $('undo').disabled = true;
    preview = null;
    layout = next;
    simulate();
    select(null);
    resetCamera();
  });

  function record(before) {
    if (before === JSON.stringify(layout)) return;
    history.push(before);
    if (history.length > 64) history.shift();
    $('undo').disabled = false;
    files.save();
  }
  function replacePart(next, index) {
    replace(
      layout.map((p) => (p.id === next.id ? next : p)),
      next.id,
      index,
    );
  }
  function replace(next, id = null, index) {
    if (!validLayout(next)) {
      $('hint').textContent = 'Check the mounting points, orientation and available board holes.';
      return false;
    }
    preview = null;
    const before = JSON.stringify(layout);
    layout = next;
    simulate();
    select(id, null, index);
    record(before);
    return true;
  }
  function copySelection() {
    const p = current();
    if (!p || drag) return;
    const { copy, copyIndex } = splitComponent(p, component);
    clipboard = { copy, copyIndex };
    $('pasteTool').disabled = false;
    $('hint').textContent = 'Copied ' + componentName(p, component);
  }
  function paste({ copy, copyIndex }) {
    if (layout.length >= 48) {
      $('hint').textContent = 'Limit reached. Remove a part first.';
      return;
    }
    const next = nearbyCopy(layout, copy, Math.max(nextId(), copy.id + 1));
    if (!next) {
      $('hint').textContent = 'No free mounting position for this selection.';
      return;
    }
    replace([...layout, next], next.id, copyIndex);
  }

  const experiment = () => (preview ? [...layout, preview] : layout);
  function projectLabels() {
    const rect = surface.getBoundingClientRect();
    const optics = opticalLayout(experiment()).filter(
      (p) => p.type === 'detector' || p.type === 'laser',
    );
    const offset = (42 * rect.width * scale * camera.zoom) / (camera.right - camera.left);
    const lift = offset * (1 + 2 * Math.sin(orbit.getPolarAngle())) + 18;
    const compact = rect.width < 520 || rect.height < 340;
    const margin = compact ? 38 : 60;
    const toolbar = $('view').getBoundingClientRect();
    const handles = Array.from($('adjustments').children, (button) => button.getBoundingClientRect());
    let detector = 0;
    const tags = optics.map((p) => {
      const pos = new THREE.Vector3(
        p.x * scale,
        tableHeight + p.height * scale,
        -p.y * scale,
      ).project(camera);
      const x = (rect.width * (1 + pos.x)) / 2;
      const y = ((1 - pos.y) * rect.height) / 2;
      const left = Math.max(margin, Math.min(rect.width - margin, x));
      const below = Math.min(rect.height - 32, y + offset + 10);
      const clearance = left - margin < toolbar.right - rect.left ? toolbar.bottom - rect.top : 0;
      const handle = handles.find(
        (b) =>
          rect.left + left + margin > b.left && rect.left + left - margin < b.right &&
          rect.top + below + 12 > b.top && rect.top + below - 12 < b.bottom,
      );
      const above = handle ? Math.min(y - offset - 10, handle.top - rect.top - 12) : y - lift;
      return {
        part: p,
        label: p.type === 'laser' ? 'Laser' : 'D' + ++detector,
        x,
        left,
        top: (handle || y < rect.height / 2) && above > clearance + 12 ? above : below,
        visible: Math.abs(pos.x) <= 1 && Math.abs(pos.y) <= 1,
      };
    });
    $('labels').innerHTML = tags
      .map(({ part, label, x, left, top, visible }, i) => {
        if (!visible) return '';
        const crowded = tags.some(
          (tag, j) =>
            j !== i &&
            tag.visible &&
            Math.abs(tag.left - left) < margin * 2 &&
            Math.abs(tag.top - top) < (compact ? 19 : 27),
        );
        const laser = part.type === 'laser';
        const reading = laser
          ? part.power
            ? part.power + ' mW'
            : 'Off'
          : waveResult
            ? formatPower(waveResult.images.get(part.id).power)
            : waveError
              ? '—'
              : '…';
        const value = crowded ? '' : (compact ? ' ' : ' · ') + reading;
        return `<div class="tag${laser ? ' source' : ''}" style="left:${crowded ? x : left}px;top:${top}px">${label}${value}</div>`;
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
    const pixels = Math.min((width - 18) / 5.35, Math.max(height - 82, 80) / 2.91);
    camera.right = width / (2 * pixels);
    camera.left = -camera.right;
    camera.top = height / (2 * pixels);
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    projectLabels();
    invalidate();
  }

  // readings() callers waiting for the wave field to finish its pending jobs.
  const waiting = new Set();
  function fieldError(error) {
    console.error('Detector worker failed.', error);
    worker?.terminate();
    worker = null;
    clearTimeout(staleTimer);
    waveError = true;
    detectorReadings();
    field.fail(dispatched);
    releaseWaiting();
  }

  const field = createFieldScheduler({
    dispatch({ id, parts, limits, size }) {
      dispatched = id;
      try {
        if (!worker) {
          worker = new Worker(new URL('./field.worker.js', import.meta.url), { type: 'module' });
          worker.onmessage = ({ data }) => {
            field.setFullInteractive(data.backend === 'webgpu');
            if (data.type !== 'ready') field.complete(data.id, data);
          };
          worker.onerror = fieldError;
        }
        worker.postMessage({ id, parts, limits, size });
      } catch (error) {
        fieldError(error);
      }
    },
    onResult(data, job) {
      waveResult = data;
      waveResult.draft = job.draft;
      waveKey = job.detectorKey;
      waveError = false;
      const settled = !field.pending;
      if (settled) clearTimeout(staleTimer);
      for (const meter of detectors) {
        meter.image = frame(data.images.get(meter.id));
        if (settled) meter.stale = false;
      }
      detectorReadings();
      releaseWaiting();
    },
    onIdle() {
      clearTimeout(staleTimer);
      worker?.terminate();
      worker = null;
      releaseWaiting();
    },
  });
  function releaseWaiting() {
    if (field.pending) return;
    for (const done of waiting) done();
  }
  function readings() {
    const mw = (value) => Number(value.toFixed(4));
    const reading = () => {
      const rays = (id) => result.readings.get(id);
      return {
        settled: !field.pending,
        detectors: detectors.map(({ id, label }) => ({
          id,
          label,
          power_mW: waveResult?.images.has(id) ? mw(waveResult.images.get(id).power) : null,
          incident_mW: mw(rays(id).incident),
          detected_mW: mw(rays(id).detected),
        })),
        totals: {
          input_mW: mw(laserPower()),
          detected_mW: mw(detectors.reduce((sum, p) => sum + rays(p.id).detected, 0)),
          absorbed_mW: mw(result.absorbed),
          escaped_mW: mw(result.escaped),
        },
        warning: fieldStatus(),
      };
    };
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        waiting.delete(done);
        resolve(reading());
      };
      const timer = setTimeout(done, 5000);
      waiting.add(done);
      releaseWaiting();
    });
  }
  function simulate({ interactive = false } = {}) {
    const trial = experiment();
    const optics = opticalLayout(trial);
    result = trace(optics, limits, interactive ? SHOWN : undefined);
    waveError = false;
    if (detectorKey(optics) !== waveKey) waveResult = null;
    const kept = new Map(waveResult ? detectors.map((m) => [m.id, m.image]) : []);
    detectors = optics
      .filter((p) => p.type === 'detector')
      .map((p, i) => ({
        id: p.id,
        preview: p.id === preview?.id,
        diameter: p.clearDiameter,
        label: 'D' + (i + 1),
        image: kept.get(p.id) ?? null,
      }));
    clearTimeout(staleTimer);
    if (detectors.length) {
      staleTimer = setTimeout(() => {
        for (const meter of detectors) meter.stale = true;
        detectorReadings();
      }, STALE_MS);
    }
    field.request(optics, limits, { interactive });
    board.update(trial, result.segments);
    invalidate();
  }
  function update(options) {
    simulate(options);
    measurements();
  }
  const fieldStatus = () =>
    waveError
      ? 'Field calculation failed.'
      : waveResult?.limited
        ? 'Wave tracing limit reached. Readings are incomplete.'
        : waveResult?.undersampled && !waveResult.draft
          ? 'Sampling or angle limit. Fine detail and peak values may be inaccurate.'
          : '';
  const laserPower = () =>
    experiment().reduce((sum, p) => sum + (p.type === 'laser' ? p.power : 0), 0);
  function detectorReadings() {
    const input = laserPower();
    const status = fieldStatus();
    for (const meter of detectors) meter.warning = status;
    if (!active()) invalidate();
    viewer.update(waveError ? [] : detectors);
    $('readings').innerHTML =
      '<h3>Detectors</h3>' +
      (detectors.length
        ? detectors
            .map(({ id, label, image }) => {
              const signal = input && image ? (100 * image.power) / input : 0;
              const reading = image ? formatPower(image.power) : waveError ? '—' : '…';
              return `<button style="--signal:${signal}%" class="meter ${selected === id ? 'current' : ''}" data-id="${id}">${label}<b>${reading}</b><span class="detail">View field ↗</span></button>`;
            })
            .join('') + '<div class="detail">Integrated power · 2D Fresnel model</div>'
        : '<p>Add a mounted detector and place it facing the beam.</p>') +
      (status ? `<p class="warning">${status}</p>` : '');
    projectLabels();
    return input;
  }
  function measurements() {
    const input = detectorReadings();
    const entries = [
      ['Input', input],
      ['Detected', detectors.reduce((s, p) => s + result.readings.get(p.id).detected, 0)],
      ['Absorbed', result.absorbed],
      ['Off board', result.escaped],
    ];
    const limited = result.truncated > input * 1e-6;
    if (limited) entries.push(['Trace limit', result.truncated]);
    const open = $('balance').querySelector('details')?.open;
    $('balance').innerHTML =
      `<details ${open ? 'open' : ''}><summary>Geometric ray budget</summary><p class="detail">Rays sample one line across the laser aperture. Detector images include diffraction and clipping across the full beam.</p>` +
      entries
        .map(([name, value]) => `<div class="row"><span>${name}</span><b>${power(value)}</b></div>`)
        .join('') +
      '</details>';
    if (limited)
      $('balance').innerHTML += '<p class="warning">Some paths reached a tracing limit.</p>';
    const p = current();
    if (p && $('incident')) $('incident').textContent = power(result.readings.get(p.id).incident);
    board.highlight(preview || (drag?.moved ? p : null));
    focusComponent();
  }

  function property(key, p) {
    const [title, unit, min, max, step] = controls[key];
    const tick = key === 'angle' && boardPattern(p.cad) ? 90 : step;
    let label = title;
    if (key === 'angle') label = 'Base rotation';
    if (key === 'axis')
      label = { laser: 'Polarization', polarizer: 'Pass axis' }[p.type] ?? 'Fast axis';
    const upper =
      key === 'width' || key === 'opening' ? Math.min(max, Math.floor(stack(p.cad).opening)) : max;
    const attrs = `min="${min}" max="${upper}" step="${tick}" value="${key === 'focal' ? Math.abs(p[key]) : p[key]}" data-field="${key}"`;
    return `<div class="field"><div class="row"><label for="number-${key}">${label}</label>
      <label><input type="number" id="number-${key}" ${attrs}><span>${unit}</span></label></div>
      <input type="range" aria-label="${label}" ${attrs}></div>`;
  }

  function hint() {
    const moveHint = matchMedia('(pointer: coarse)').matches
      ? 'Tap a part to edit · Drag to move assembly'
      : current()?.cad.codes.length > 1
        ? 'Hover to edit · Shift-click to cycle parts · Drag to move assembly'
        : 'Hover to edit · Drag to move · R to rotate';
    $('hint').textContent = placing
      ? 'Place ' + partName(placing) + ' · ' + placing.angle + '°'
      : current()
        ? moveHint
        : layout.length
          ? 'Hover or tap a part to edit · Drag the board to orbit'
          : 'Add a part or drag the board to orbit';
  }
  function rotationButtons({ step }) {
    return `<div class="row"><button id="rotateBack">↻ ${step}°</button><button id="rotate">↺ ${step}°</button><button id="flip">Flip</button></div>`;
  }
  function rotate(direction) {
    const p = placing || current();
    if (!p) return;
    const control = rotationControl(p, drag?.moved ? undefined : component);
    const degrees = direction === 'flip' ? 180 : direction * control.step;
    const { angle, cad } = control.change(((control.value + degrees + 540) % 360) - 180);
    if (cad) return replacePart({ ...p, cad }, component);
    if (placing) {
      placing.angle = angle;
      showTargets(placing);
      if (join?.next) {
        join.next = attachOrDropSupport(join.base, placing, join.port, join.parentIndex);
        board.highlight(placing, !!join.next, join.seat);
        if (join.next) board.previewJoint(join, placing.id);
        invalidate();
      }
      if (preview) {
        const next = { ...preview, angle };
        if (fits(layout, next)) previewAt(next);
        else clearPreview();
      }
      hint();
    } else {
      if (!change(p, 'angle', angle)) return;
      properties();
      measurements();
      if (drag?.moved) {
        showTargets(p);
        join = null;
        board.highlight(p);
        invalidate();
      }
    }
  }

  function opticalProperties(p) {
    const keys = Object.keys(controls).filter(
      (key) => key in p && !['phase', 'piston', 'angle'].includes(key),
    );
    return `
      ${p.type === 'phase' ? '<p>Sweep the phase to move the fringes. With aligned arms, 180° swaps the bright and dark outputs.</p>' : ''}
      ${p.type === 'phase' ? property('phase', p) : ''}
      ${p.type === 'mirror' ? property('piston', p) : ''}
      ${p.type === 'lens' ? `<div class="row"><button id="sign" title="Switch focal length sign">${p.focal > 0 ? 'Converging (+)' : 'Diverging (−)'} ⇄</button></div>` : ''}
      ${keys.map((key) => property(key, p)).join('')}
      ${p.type === 'splitter' ? '<p class="detail">At −45°, a rightward beam splits right and up. Use another splitter to recombine the arms.</p>' : ''}
      ${p.type === 'mirror' ? '<p class="detail">Positive travel increases the optical path. At normal incidence the path changes by twice the travel.</p>' : ''}
      ${p.type === 'detector' || p.type === 'mirror' ? '<div class="detail">Point the mount normal toward the incoming beam.</div>' : ''}
      ${p.type !== 'laser' ? '<div class="row detail">Ray estimate · incident <span id="incident"></span></div>' : ''}`;
  }

  function properties() {
    const p = current();
    const handles = $('adjustments');
    handles.replaceChildren();
    if (p) {
      for (const { key, label } of adjustments(p, component)) {
        const handle = document.createElement('button');
        handle.dataset.adjust = key;
        handle.textContent = '↔ ' + label;
        handle.title = 'Drag to adjust ' + label;
        handle.onclick = () => {
          const field =
            panel.querySelector('[data-motion="' + key + '"]') ??
            panel.querySelector('[data-field="' + key + '"]');
          field?.focus();
        };
        handles.append(handle);
      }
    }
    hint();
    $('selectTool').setAttribute('aria-pressed', !placing);
    $('rotateTool').disabled = !placing && !p;
    $('copyTool').disabled = $('removeTool').disabled = !p;
    $('pasteTool').disabled = !clipboard || !!placing;
    surface.style.cursor = placing ? 'crosshair' : hovered ? 'pointer' : '';
    if (!p) {
      const needsJoint = placing && !onBoard(placing.cad) && !allowLoose;
      const guidance = needsJoint
        ? 'Choose a green mounting point. This part cannot bolt directly to the M6 board.'
        : placing && boardPattern(placing.cad)
          ? 'Align all bolts with free M6 holes or a matching stage.'
          : allowLoose
            ? 'Set down without a fastener, or snap to a green mounting point.'
            : placing && placing.type !== 'hardware'
              ? 'Tap a free hole to place the complete assembly.'
              : 'Tap a hole or a compatible assembly. Green marks a connection.';
      panel.innerHTML = placing
        ? `<h2>${icon(placing.type)}<span id="placingName"></span></h2><p>${guidance}</p>${needsJoint ? '<button id="loose">Set down loose</button>' : ''}${rotationButtons(rotationControl(placing))}<button id="cancel">Cancel placement</button>`
        : `<h2>${layout.length ? 'Optical layout' : 'Empty breadboard'}</h2><p>Open <strong>Add part</strong> to search or browse. Choose a mounted optic and tap a free hole to place it with its post and holder.</p>
        <p class="detail">${layout.length} / 48 assemblies · M6 holes</p>
        <button id="interferometer">Load reference interferometer</button>`;
      if (placing) {
        const code = placing.cad.codes.at(-1);
        const label = parts[placing.type]?.name ?? catalog.partName(code);
        $('placingName').textContent = [label, !synthetic(code) && code]
          .filter(Boolean)
          .join(' · ');
      }
      return;
    }
    const pos = (key) =>
      `<label>${key.toUpperCase()} <input type="number" data-field="${key}" min="${pitch - limits[key]}" max="${limits[key]}" step="${pitch}" value="${p[key]}"></label>`;
    const { codes } = p.cad;
    const rotation = rotationControl(p, component);
    const optical = component === codes.length - 1 && p.type !== 'hardware';
    panel.innerHTML = `<h2>${icon(optical ? p.type : 'hardware')}
      ${codes.length > 1 ? '<select id="benchComponent" aria-label="Component in assembly"></select>' : '<span id="partName"></span>'}</h2>
      <div class="row"><button id="duplicate">Duplicate</button><button id="remove">Remove</button></div>
      ${optical ? '<div class="detail">Duplicate includes the optic’s support.</div>' : codes.length > 1 ? '<div class="detail">Includes parts attached to this component.</div>' : ''}
      ${rotation.key === 'joint' ? '<div class="detail">Rotate at its mounting joint</div>' + rotationButtons(rotation) : ''}
      <div id="mountPanel"></div>
      ${optical ? opticalProperties(p) : ''}
      <button id="inspectPart">Inspect in 3D</button>
      <h3>Whole assembly</h3>
      <div class="row">${pos('x')}${pos('y')}</div><div class="detail">Base hole in mm</div>
      ${property('angle', p)}${rotation.key === 'angle' ? rotationButtons(rotation) : ''}`;
    const picker = $('benchComponent');
    if (picker) {
      codes.forEach((_, i) => picker.add(new Option(componentName(p, i), i)));
      picker.value = component;
      picker.onchange = () => select(p.id, null, +picker.value);
    } else $('partName').textContent = codes[component];
    catalog.inspect(p, component);
  }
  function select(id, part = null, index) {
    clearHover();
    clearPreview();
    join = null;
    placing = part;
    showTargets(part);
    allowLoose = !!part && looseOnly(part.cad);
    drag = null;
    catalog.sync(placing ? [...layout, placing] : layout);
    inspectComponent(id, index);
  }
  function inspectComponent(id, index) {
    selected = id;
    component = index ?? (id == null ? undefined : current().cad.codes.length - 1);
    properties();
    $('panel').scrollTop = 0;
    measurements();
    invalidate();
  }
  function change(p, key, value) {
    const before = JSON.stringify(layout);
    if (key === 'x' || key === 'y' || key === 'angle') {
      const candidate = { ...p, [key]: value };
      if (!fits(layout, candidate)) {
        $('hint').textContent = 'Choose an unoccupied hole on the 25 mm grid.';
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
    if (el.type !== 'range' || !el.dataset.field) return;
    sliderStart ??= JSON.stringify(layout);
    const p = current(),
      k = el.dataset.field;
    if (k === 'angle' && !fits(layout, { ...p, angle: el.valueAsNumber })) {
      el.value = p.angle;
      $('hint').textContent = 'All mounting holes must be free.';
      return;
    }
    p[k] = el.valueAsNumber * (k === 'focal' ? Math.sign(p.focal) : 1);
    $('number-' + k).value = el.value;
    update({ interactive: true });
  };
  panel.onchange = (e) => {
    const el = e.target;
    if (!el.dataset.field) return;
    if (el.type === 'range') {
      if (sliderStart) record(sliderStart);
      sliderStart = null;
      update();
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
        const bounds = board.bounds(p.id, component);
        if (bounds.isEmpty()) return;
        bounds.getCenter(orbit.target);
        const size = bounds.getSize(new THREE.Vector3()).length();
        const view = new THREE.Vector3(3, 2, 4);
        if (p.type !== 'hardware' && component === p.cad.codes.length - 1) {
          const [optic] = opticalLayout([p]);
          if (p.type !== 'laser') view.set(4, 2, 3);
          view.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(optic.angle));
        }
        camera.position.copy(orbit.target).add(view);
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
        return rotate(1);
      case 'rotateBack':
        return rotate(-1);
      case 'flip':
        return rotate('flip');
      case 'interferometer':
        return loadExample('Mach–Zehnder');
      case 'sign':
        change(p, 'focal', -p.focal);
        properties();
        measurements();
        break;
      case 'remove': {
        if (drag) return;
        const { remaining, parentIndex } = splitComponent(p, component);
        if (remaining) replacePart(remaining, parentIndex);
        else replace(layout.filter((q) => q !== p));
        break;
      }
      case 'loose':
        allowLoose = true;
        properties();
        break;
      case 'cancel':
        select(null);
        break;
      case 'duplicate':
        if (!drag) paste(splitComponent(p, component));
        break;
    }
  };
  $('selectTool').onclick = () => select(null);
  $('rotateTool').onclick = () => rotate(1);
  $('copyTool').onclick = copySelection;
  $('pasteTool').onclick = () => !drag && paste(clipboard);
  $('removeTool').onclick = () => $('remove').click();
  $('readings').onclick = (e) => {
    const button = e.target.closest('button');
    if (button) {
      const id = +button.dataset.id;
      select(id);
      if (!waveError) viewer.update(detectors, id);
    }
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
    const x = snap(point.x - (drag?.dx || 0), pitch),
      y = snap(point.y - (drag?.dy || 0), pitch);
    return { ...(drag ? current() : placing), x, y };
  }
  function showTargets(child) {
    targets = [];
    if (child)
      for (const base of layout) {
        if (base.id === child.id) continue;
        for (const parent of stack(base.cad).items) {
          for (const [port, socket] of (parent.part?.sockets ?? []).entries()) {
            if (parent.used.has(socket)) continue;
            const next = attachOrDropSupport(base, child, port, parent.index);
            if (!next) continue;
            const assembly = stack(next.cad).items;
            const { pair } = assembly[base.cad.codes.length];
            const position = (hole) => {
              const { x, y, z } = seatPosition(assembly[parent.index], hole);
              return { ...worldPoint(next, x, z), height: y };
            };
            const seat = position(pair.target ?? pair.seat);
            const holes = pair.holes?.map(position);
            const point = (s) =>
              new THREE.Vector3(s.x * scale, tableHeight + s.height * scale, -s.y * scale);
            targets.push({
              base,
              parentIndex: parent.index,
              port,
              seat,
              points: [point(seat), ...(holes ?? []).map(point)],
              holes,
              label: parent.code + ' · ' + (holes ? pair.screw + ' · ' : '') + socket.label,
            });
          }
        }
      }
    board.showTargets(targets);
  }
  function targetFor(p) {
    const hit = board.pick(ray, p.id);
    const base =
      layout.find((q) => q.id === hit?.id) ??
      layout.find((q) => q.id !== p.id && q.x === p.x && q.y === p.y);
    let best = null;
    for (const target of targets) {
      if (base && base !== target.base) continue;
      const distance = Math.min(...target.points.map((pt) => ray.ray.distanceToPoint(pt)));
      if (distance > (base ? 22 : 9) * scale) continue;
      if (!best || distance < best.distance) best = { ...target, distance };
    }
    const next = best && attachOrDropSupport(best.base, p, best.port, best.parentIndex);
    if (next) return { ...best, next };
    if (!base) return null;
    return {
      error:
        partName(p) +
        ' does not fit ' +
        partName(base) +
        (mounts[p.cad.codes[0]]?.pattern
          ? ' · bolt patterns do not match'
          : ' · check the thread or choose a free hole'),
    };
  }
  function connect(target, moving) {
    if (target.error) {
      $('hint').textContent = target.error;
      return;
    }
    if (moving) layout = JSON.parse(drag.before);
    const { next } = target;
    const remaining = moving ? layout.filter((q) => q.id !== selected) : layout;
    replace(
      remaining.map((q) => (q.id === next.id ? next : q)),
      next.id,
    );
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

  function focusComponent() {
    if (!active()) board.focus();
    else if (hovered) board.focus(hovered.id, hovered.index);
    else board.focus(selected, component);
  }
  function clearHover() {
    if (!hovered) return;
    clearTimeout(hoverTimer);
    hovered = null;
    tip.hidden = true;
    surface.style.cursor = '';
    focusComponent();
    invalidate();
  }
  function hover(hit, e) {
    if (!hit) return clearHover();
    const x = e.offsetX > surface.clientWidth / 2 ? 'calc(-100% - 12px)' : '12px';
    const y = e.offsetY < 48 ? '16px' : 'calc(-100% - 10px)';
    tip.style.left = e.offsetX + 'px';
    tip.style.top = e.offsetY + 'px';
    tip.style.transform = `translate(${x}, ${y})`;
    if (
      hovered?.id !== hit.id ||
      hovered.index !== hit.index ||
      hovered.adjuster !== hit.adjuster
    ) {
      hovered = hit;
      const part = layout.find((p) => p.id === hit.id);
      const control =
        hit.adjuster && adjustments(part, hit.index).find((a) => a.key === hit.adjuster);
      tip.textContent = control
        ? control.label + ' · Drag up or right'
        : componentName(part, hit.index);
      tip.hidden = false;
      surface.style.cursor = hit.adjuster ? 'ns-resize' : 'pointer';
      focusComponent();
      invalidate();
    }
    // Crossing another part on the way to the inspector shouldn't replace its controls.
    clearTimeout(hoverTimer);
    if (selected === hit.id && component === hit.index) return;
    hoverTimer = setTimeout(() => {
      if (
        document.activeElement.matches('#properties input[type=number]') ||
        files.active() ||
        $('guide').open ||
        $('partsDialog').open
      )
        return;
      inspectComponent(hit.id, hit.index);
    }, 220);
  }
  window.addEventListener('blur', clearHover);

  surface.addEventListener(
    'pointerdown',
    (e) => {
      if (drag?.adjuster) return e.stopImmediatePropagation();
      tappedBoard = false;
      clearHover();
      if (e.button !== 0 || !e.isPrimary) return;
      if (document.activeElement.matches('input')) document.activeElement.blur();
      const point = gridPoint(e);
      if (placing) {
        e.stopImmediatePropagation();
        if (inferable(placing) && catalog.tapPending(placing.cad.codes[0])) {
          $('hint').textContent = 'Loading mounting points…';
          return;
        }
        const p = candidate(point);
        const target = targetFor(p);
        if (target) return connect(target, false);
        if (!allowLoose && !onBoard(p.cad)) {
          $('hint').textContent = 'Choose a compatible part or select Set down loose.';
          return;
        }
        if (layout.length >= 48 || !fits(layout, p)) {
          $('hint').textContent =
            layout.length >= 48 ? 'Limit reached. Remove a part first.' : 'Choose a free M6 hole.';
          return;
        }
        replace([...layout, p], p.id);
        return;
      }
      const handle = e.target.dataset.adjust;
      const hit = handle ? { id: selected, index: component, adjuster: handle } : board.pick(ray);
      const p =
        layout.find((q) => q.id === hit?.id) ||
        layout.find((q) => Math.hypot(q.x - point.x, q.y - point.y) <= 11);
      tappedBoard = !p;
      if (p) {
        e.stopImmediatePropagation();
        if (e.shiftKey && p.cad.codes.length > 1) {
          const count = p.cad.codes.length;
          const start = p.id === selected ? component : (hit?.index ?? 0);
          select(p.id, null, (start + count - 1) % count);
          return;
        }
        if (!handle) select(p.id, null, hit?.index ?? 0);
        const adjuster =
          hit?.adjuster && adjustments(p, component).find((a) => a.key === hit.adjuster);
        surface.setPointerCapture(e.pointerId);
        if (adjuster) surface.style.cursor = handle ? 'ew-resize' : 'ns-resize';
        drag = {
          id: e.pointerId,
          adjuster,
          handle: handle ? e.target : null,
          dx: point.x - p.x,
          dy: point.y - p.y,
          before: JSON.stringify(layout),
          startX: e.clientX,
          startY: e.clientY,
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
    if (drag?.adjuster) {
      if (drag.id !== e.pointerId) return;
      const control = drag.adjuster;
      const dx = e.clientX - drag.startX;
      const dy = drag.startY - e.clientY;
      if (drag.horizontal === undefined) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 2) return;
        drag.horizontal = Math.abs(dx) > Math.abs(dy);
      }
      const value = dragValue(control, drag.horizontal ? dx : dy);
      const p = current();
      if (value === drag.lastValue) return;
      const next = control.change(value);
      const trial = { ...p, ...next };
      if (!validMount(trial) || !fits(layout, trial)) return;
      drag.lastValue = value;
      Object.assign(p, next);
      const attr = next.cad ? 'data-motion' : 'data-field';
      for (const input of panel.querySelectorAll('[' + attr + '=' + control.key + ']'))
        input.value = value;
      $('hint').textContent = control.label + ' · ' + value + control.unit;
      update({ interactive: true });
      return;
    }
    if (!placing && !drag) {
      if (e.shiftKey || e.target.dataset.adjust) return clearHover();
      if (e.pointerType === 'touch' || e.buttons) return;
      gridPoint(e);
      return hover(board.pick(ray), e);
    }
    const p = candidate(gridPoint(e)),
      valid = fits(layout, p) && (!placing || allowLoose || onBoard(p.cad));
    if (drag && !drag.moved) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 4) return;
      drag.moved = true;
      showTargets(p);
    }
    join = targetFor(p);
    if (drag) drag.invalid = !join && !valid;
    if (join) {
      clearPreview();
      $('hint').textContent = join.error ?? 'Attach ' + partName(p) + ' · ' + join.label;
      board.highlight(p, !join.error, join.seat);
      if (join.next) board.previewJoint(join, p.id);
      invalidate();
      return;
    }
    if (placing && layout.length >= 48) {
      $('hint').textContent = 'Limit reached. Remove a part first.';
      return;
    }
    if (!drag || !valid) {
      if (valid) previewAt(p);
      else clearPreview();
      $('hint').textContent = valid
        ? partName(p) + ' · ' + p.x + ', ' + p.y + ' mm'
        : placing && !allowLoose && !onBoard(p.cad)
          ? 'Choose a green connection or set down loose.'
          : boardPattern(p.cad)
            ? 'All mounting holes must be free.'
            : 'Choose an unoccupied M6 hole.';
      board.highlight(p, valid);
      if (boardPattern(p.cad)) board.showBolts(boardHoles(p), valid);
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
    clearHover();
    if (placing) {
      join = null;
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
        if (drag.adjuster) surface.style.cursor = '';
        if (e.type === 'pointerup' && join && !join.error) return connect(join, true);
        if (e.type !== 'pointerup' || drag.invalid || join?.error) {
          const message = join?.error ?? (drag.invalid ? 'Choose unoccupied board holes.' : '');
          layout = JSON.parse(drag.before);
          simulate();
          select(selected, null, component);
          if (message) $('hint').textContent = message;
          return;
        }
        record(drag.before);
        if (drag.adjuster) {
          if (drag.lastValue !== undefined) update();
          catalog.inspect(current(), component);
          if (drag.handle && drag.horizontal === undefined) drag.handle.click();
        }
        showTargets(null);
        drag = null;
        hint();
        board.highlight(null);
        focusComponent();
        invalidate();
      };

  function undo() {
    if (!history.length) return;
    preview = null;
    layout = JSON.parse(history.pop());
    simulate();
    select(null);
    $('undo').disabled = !history.length;
    files.save();
  }
  $('undo').onclick = undo;
  $('clear').onclick = () => {
    replace([]);
    resetCamera();
  };
  for (const name of Object.keys(examples)) $('examples').add(new Option(name, name));
  function loadExample(name) {
    const next = mountedExample(name);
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
  $('tilt').onclick = () => resetCamera(orbit.getPolarAngle() >= 0.001);
  $('benchFit').onclick = () => resetCamera();
  function toggle(open) {
    clearHover();
    board.focus();
    if (drag) record(drag.before);
    const settle = drag?.adjuster;
    drag = null;
    if (settle) simulate();
    showTargets(null);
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
      $('world').focus({ preventScroll: true });
    }
    invalidate();
  }
  $('openBench').onclick = () => toggle(true);
  $('leave').onclick = () => toggle(false);
  window.addEventListener('keydown', (e) => {
    if (
      !$('mechanics').hidden ||
      files.active() ||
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
    if (drag?.adjuster || e.target.matches('input,select,textarea') || e.target.isContentEditable)
      return;
    const command = (e.ctrlKey || e.metaKey) && !e.shiftKey;
    if (command && e.code === 'KeyZ') {
      e.preventDefault();
      undo();
      return;
    }
    if (command && e.code === 'KeyV' && clipboard && !drag && !placing) {
      e.preventDefault();
      if (!e.repeat) paste(clipboard);
      return;
    }
    // Don't apply an assembly shortcut to the previous selection during hover.
    if (hovered && (hovered.id !== selected || hovered.index !== component)) return;
    if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey) return rotate(e.shiftKey ? -1 : 1);
    const p = current();
    if (!p || drag) return;
    if (command && e.code === 'KeyC' && getSelection().isCollapsed) {
      e.preventDefault();
      return copySelection();
    }
    if (e.key === 'Delete' && !e.repeat) return $('remove').click();
    const dir = {
      ArrowLeft: ['x', -1],
      ArrowRight: ['x', 1],
      ArrowUp: ['y', 1],
      ArrowDown: ['y', -1],
    }[e.key];
    if (dir) {
      e.preventDefault();
      const [k, d] = dir;
      if (change(p, k, p[k] + d * pitch))
        panel.querySelector('[data-field=' + k + ']').value = p[k];
    }
  });
  try {
    const designBoard = { layout: () => layout, apply: (next, id) => replace(next, id), readings };
    mountDesigner(designBoard, createDesignTools({ board: designBoard, catalog }));
  } catch (error) {
    console.error('AI designer failed to start.', error);
    $('designer').textContent = 'AI designer unavailable. ' + error.message;
  }
  simulate();
  return {
    scene: board.scene,
    camera,
    active,
    fitCamera,
    enter: () => toggle(true),
    group: board.group,
    get detectors() {
      if (!preview && !waveError && !field.pending) return detectors;
      return detectors
        .filter((m) => !m.preview)
        .map(({ id, label }) => ({ id, label, image: null, failed: waveError }));
    },
    detectorRaster: viewer.raster,
  };
}
