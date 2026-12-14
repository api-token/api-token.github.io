import { analyze, glasses, indexAt } from './optics.js';
import { createAssembly } from './assembly.js';
import { check, designs, example, shape, shapes } from './prescriptions.js';
import { section, spot, thumbnail } from './plots.js';
import {
  modules,
  installed,
  available,
  members,
  toggle,
  dial,
  adjust,
  exercise,
  alignmentReport,
} from './stages.js';
import './studio.css';

const $ = (id) => document.getElementById(id);
const icons = {
  charts: 'M3 3v18h18M6 14l4-5 4 3 6-8',
  add: 'M12 5v14M5 12h14',
  undo: 'M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3',
  open: 'M3 18V5h7l3 3h8v3M3 19l3-8h16l-3 8Z',
  export: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2.2q-2 1.2-2 2.8M12 17v.1',
  rays: 'M3 5l18 9M3 12h18M3 19l18-9',
  fit: 'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',
  cell: 'M17 12c0-5-2-9-5-9s-5 4-5 9 2 9 5 9 5-4 5-9ZM12 3h4c7 0 7 18 0 18h-4',
  focus: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M12 1v6m0 10v6M1 12h6m10 0h6',
  orbit: 'M21 12a9 4-20 1 1-18 0 9 4-20 1 1 18 0M8 5a8 8 0 0 1 11 12M16 19a8 8 0 0 1-11-11',
  up: 'M12 20V4m-7 7 7-7 7 7',
  down: 'M12 4v16m-7-7 7 7 7-7',
  flip: 'M12 2v20M8 5v14H2ZM16 5v14h6Z',
  copy: 'M8 8h12v13H8zM4 16V3h12',
  remove: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  close: 'M5 5l14 14M5 19 19 5',
};
const icon = (k) =>
  `<svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
const storage = 'observatory:prescription:1';
const format = (value, digits = 2) => (Number.isFinite(value) ? value.toFixed(digits) : '—');
const number = (i) => String(i + 1).padStart(2, '0');
const params = {
  r1: 'Front radius',
  r2: 'Rear radius',
  thickness: 'Thickness',
  gap: 'Air gap after',
  diameter: 'Diameter',
};
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(storage));
    if (!check(saved)) return saved;
  } catch {}
  return example(exercise);
}

export function createStudio(invalidate) {
  let design = load(),
    selected = 0,
    result;
  let alignment = !!design.practice,
    terminal = null;
  const target = () => terminal ?? selected;
  const history = [];
  const view = { cells: true, rays: true };
  const scene = createAssembly($('orbit'), invalidate, select, beginSlide);
  $('reseat').onclick = () => {
    const next = example(exercise);
    const lens = next.elements[0];
    for (const key of Object.keys(lens.seat)) {
      const amount = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 1.4);
      lens[key] = lens.seat[key] = +amount.toFixed(2);
    }
    next.sensor = +(25 + Math.random() * 4).toFixed(1);
    commit(next, 0, true, false, { alignment: true, terminal: null });
  };
  const active = () => !$('studio').hidden;
  const message = (text) => ($('design-message').textContent = text);
  const designsMenu = $('designs');
  for (const node of document.querySelectorAll('[data-icon]'))
    node.insertAdjacentHTML('afterbegin', icon(node.dataset.icon));
  for (const name of ['Custom assembly', exercise, ...Object.keys(designs)])
    designsMenu.add(new Option(name, name));
  designsMenu.options[0].disabled = true;
  function loadExample(name) {
    commit(example(name), 0, true, false, { alignment: name === exercise, terminal: null });
  }
  designsMenu.onchange = () => loadExample(designsMenu.value);
  $('practice').onclick = () => {
    if (!design.practice) return loadExample(exercise);
    commit({ ...custom(), practice: false });
  };

  function draw(reset = false) {
    const { elements, wavelength } = design;
    view.color = lightColor(wavelength);
    $('studio').style.setProperty('--laser', view.color);
    scene.draw(
      elements,
      result,
      elements.map((e) => indexAt(e.glass, wavelength)),
      target(),
      { ...view, design },
      reset,
    );
    section($('section'), elements, result, selected, design.screen);
  }
  function report() {
    const { efl, bfl, rms, throughput } = result;
    const progress = design.practice ? alignmentReport(design, result) : null;
    $('task-guide').hidden = !progress;
    $('reseat').hidden = !progress;
    $('practice').textContent = progress ? 'Free design' : 'Align a triplet';
    $('auto-focus').disabled = !!progress;
    $('auto-focus').lastChild.textContent = progress ? 'Manual focus' : 'Best focus';
    if (progress) {
      $('task-guide').classList.toggle('complete', progress.done);
      $('goal').textContent = progress.hint;
      $('tolerance').textContent =
        'Lens 01 · ≤0.05 mm / 0.05°    Spot · ≤80 µm off center / ≤115 µm RMS';
    }
    const metrics = progress
      ? [
          ['Lens 01 · center', format(progress.center, 3), 'mm'],
          ['Lens 01 · angle', format(progress.angle, 2), '°'],
          ['Spot offset', format(progress.offset * 1000, 0), 'µm'],
          ['RMS spot radius', format(rms === null ? null : rms * 1000, 1), 'µm'],
        ]
      : [
          [result.spots ? 'Nominal EFL' : 'Effective focal length', format(efl), 'mm'],
          [result.spots ? 'Nominal back focus' : 'Back focus', format(bfl), 'mm'],
          ['RMS spot radius', format(rms === null ? null : rms * 1000, 1), 'µm'],
          ['Pupil transmission', format(throughput * 100, 1), '%'],
        ];
    $('keyfigures').innerHTML = metrics
      .map(([label, v, unit]) => `<div><span>${label}</span><b>${v}</b> ${unit}</div>`)
      .join('');
    $('section-label').textContent = result.spots ? 'Vertical projection' : 'Optical section';
    $('spot-label').textContent = progress
      ? 'Screen target'
      : result.spots
        ? 'Spot · centroid'
        : 'Spot diagram';
    $('offset').textContent = result.centroid
      ? 'Y ' + format(result.centroid[0], 3) + '  Z ' + format(result.centroid[1], 3) + ' mm'
      : '';
    $('spotScale').textContent = spot($('spot'), result, !!progress);
    $('source').textContent = design.wavelength + ' nm';

    for (const key of ['aperture', 'wavelength']) $(key).value = design[key];
    $('sensor').value = design.sensor ?? format(result.plane);
    $('sensor').placeholder = 'No real focus';
    $('auto-focus').setAttribute('aria-pressed', design.sensor === null);
    if (!result.bestFocus && design.sensor === null) {
      message(
        'No forward focus. Showing a reference plane ' +
          format(result.plane) +
          ' mm after the last surface.',
      );
    }
  }
  function stack(keepFields = false) {
    document
      .querySelectorAll('[data-terminal]')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.terminal === terminal));
    const list = $('stack');
    while (list.children.length > design.elements.length) list.lastElementChild.remove();
    design.elements.forEach((e, i) => {
      const button = list.children[i] ?? list.appendChild(document.createElement('button'));
      button.dataset.lens = i;
      button.setAttribute('aria-pressed', !terminal && i === selected);
      button.innerHTML = `<span>${number(i)}</span>${thumbnail(e)}<b>${shape(e)}</b><small>${e.glass}</small>`;
    });
    const row = list.children[selected];
    if (
      row.offsetTop < list.scrollTop ||
      row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight
    )
      list.scrollTop = row.offsetTop;
    if (
      row.offsetLeft < list.scrollLeft ||
      row.offsetLeft + row.offsetWidth > list.scrollLeft + list.clientWidth
    )
      list.scrollLeft = row.offsetLeft;
    const e = design.elements[selected];
    if (keepFields) {
      if (alignment) {
        const p = members(design, target())[0];
        for (const out of document.querySelectorAll('[data-residual]')) {
          const key = out.dataset.residual;
          out.textContent = 'Δ ' + format(p[key] ?? 0, 2) + ' ' + modules[key].unit;
        }
      }
      if (!alignment)
        $('element-fields').querySelector('.index-value b').textContent = format(
          indexAt(e.glass, design.wavelength),
          5,
        );
      return;
    }
    const mode = `<button class="mode-switch" data-edit="align">${alignment ? 'Lens settings' : 'Stages'}</button>`;
    if (alignment) {
      const parts = members(design, target()),
        fitted = installed(parts);
      const name =
        terminal === 'emitter' ? 'Laser' : terminal === 'screen' ? 'Screen' : 'Lens ' + number(selected);
      const rows = available(target()).map((key) => {
        const { name, unit } = modules[key];
        const error = parts[0][key] ?? 0;
        const attached = fitted.includes(key);
        const readout = `<small title="Residual error" data-residual="${key}">Δ ${format(error, 2)} ${unit}</small>`;
        return `<div class="stage-row" data-module="${key}">
          <div><b>${name}</b>${readout}</div>
          ${attached ? `<label><input type="number" data-dial="${key}" aria-label="${name} dial" step=".01" value="${dial(parts[0], key)}"><span>${unit}</span></label>` : ''}
          <button data-attach="${key}" aria-label="${attached ? 'Remove' : 'Attach'} ${name}" title="${attached ? 'Remove' : 'Attach'} ${name}">${attached ? '×' : '+ Attach'}</button>
        </div>`;
      });
      $('element-fields').innerHTML = `<div class="field-header"><h3>${name} · Stages</h3>${mode}</div>
      <div class="interface">M4 · ${parts.length > 1 ? 'Cemented group' : 'Optic holder'}<button data-edit="inspect" title="Zoom to this mount">Inspect</button></div>
      <div class="stage-list">${rows.reverse().join('')}</div>
      <div class="interface">M4 · Post adapter</div>`;
      return;
    }
    const actions = [
      ['up', 'Move earlier', !selected],
      ['down', 'Move later', selected === design.elements.length - 1],
      ['flip', 'Flip lens'],
      ['copy', 'Duplicate lens'],
      ['remove', 'Remove lens', design.elements.length === 1],
    ];
    $('element-fields').innerHTML = `<div class="field-header"><h3>Element ${number(selected)}</h3>
      ${mode}${actions.map(([k, title, disabled]) => `<button data-edit="${k}" title="${title}" aria-label="${title}" ${disabled ? 'disabled' : ''}>${icon(k)}</button>`).join('')}</div>
      <div class="inputs">${Object.entries(params)
        .map(
          ([k, label]) =>
            `<label>${label}<span><input type="number" step=".1" data-param="${k}" value="${e[k]}" ${k === 'gap' && selected === design.elements.length - 1 ? 'disabled' : ''}>mm</span></label>`,
        )
        .join('')}
      <label>Glass<select data-param="glass">${Object.keys(glasses)
        .map((key) => `<option ${key === e.glass ? 'selected' : ''}>${key}</option>`)
        .join('')}</select></label></div>
      <div class="index-value">Refractive index <b>${format(indexAt(e.glass, design.wavelength), 5)}</b></div>`;
  }
  function select(i) {
    terminal = typeof i === 'string' ? i : null;
    if (terminal) alignment = true;
    else selected = i;
    stack();
    draw();
  }
  function refresh(reset, keepFields = false) {
    result = analyze(design.elements, design);
    designsMenu.value = design.practice
      ? exercise
      : Object.hasOwn(designs, design.name)
        ? design.name
        : 'Custom assembly';
    $('revert').disabled = !history.length;
    stack(keepFields);
    report();
    draw(reset);
  }
  function save() {
    try {
      localStorage.setItem(storage, JSON.stringify(design));
    } catch {
      message('Local storage unavailable. Export to keep this design.');
    }
  }
  function commit(next, index = selected, reset = false, keepFields = false, panel) {
    const error = check(next);
    if (error) {
      message(error);
      return false;
    }
    history.push({ design, selected, terminal, alignment });
    if (history.length > 60) history.shift();
    if (panel) ({ terminal, alignment } = panel);
    selected = index;
    design = next;
    message('');
    refresh(reset, keepFields);
    save();
    return true;
  }
  function custom() {
    return { ...structuredClone(design), name: 'Custom assembly' };
  }
  function change(e) {
    const input = e.target;
    if (!input.matches('input[type=number], [data-param]')) return;
    const axis = input.dataset.dial;
    const param = input.dataset.param;
    const next = custom();
    if (axis) {
      const old = dial(members(design, target())[0], axis);
      if (old === input.valueAsNumber) return;
      adjust(next, target(), axis, input.valueAsNumber);
      if (!commit(next, selected, false, true)) input.value = old;
      return;
    }
    const key = param || input.id;
    const obj = param ? next.elements[selected] : next;
    const old = obj[key];
    obj[key] = param === 'glass' ? input.value : input.valueAsNumber;
    if (obj[key] === old) return;
    if (key !== 'sensor') next.practice = false;
    if (!commit(next, selected, false, true)) input.value = old ?? format(result.plane);
  }
  $('inspector').onchange = change;
  $('inspector').onkeydown = (e) => {
    if (e.key === 'Enter' && e.target.type === 'number') e.target.blur();
  };
  for (const button of document.querySelectorAll('[data-terminal]'))
    button.onclick = () => select(button.dataset.terminal);
  $('stack').onclick = (e) => {
    const row = e.target.closest('[data-lens]');
    if (row) select(+row.dataset.lens);
  };
  function beginSlide(e, target, displacement, axis) {
    const surface = e.currentTarget;
    if (document.activeElement.matches('input')) document.activeElement.blur();
    const screen = !axis && target === 'screen';
    if (axis) alignment = true;
    select(target);
    if (!target && !axis) return;
    const original = design;
    const read = (d) =>
      axis ? dial(members(d, target)[0], axis) : screen ? d.sensor : d.elements[target - 1].gap;
    const start = read(original) ?? result.plane;
    if (axis)
      $('element-fields')
        .querySelector('[data-module="' + axis + '"]')
        .classList.add('adjusting');
    surface.setPointerCapture(e.pointerId);
    surface.style.cursor = axis ? 'ns-resize' : 'ew-resize';
    function move(event) {
      if (event.pointerId !== e.pointerId) return;
      const delta = displacement(event);
      if (!Number.isFinite(delta) || (design === original && Math.abs(delta) < (axis ? 0.01 : 0.05)))
        return;
      const value = axis
        ? Math.max(-5, Math.min(5, Math.round((start + delta) * 100) / 100))
        : Math.min(
            screen ? 5000 : 500,
            Math.max(screen ? 0.1 : 0, Math.round((start + delta) * 10) / 10),
          );
      if (read(design) === value) return;
      const next = custom();
      if (axis) {
        adjust(next, target, axis, value);
      } else if (screen) next.sensor = value;
      else {
        next.practice = false;
        next.elements[target - 1].gap = value;
      }
      const error = check(next);
      if (error) {
        message(error);
        return;
      }
      design = next;
      refresh(false, true);
      if (axis) {
        $('element-fields').querySelector('[data-dial="' + axis + '"]').value = value;
        message(
          modules[axis].name + ' · ' + format(value, 2) + (axis.startsWith('shift') ? ' mm' : '°'),
        );
        return;
      }
      message(
        (screen ? 'Image distance' : 'Air gap before element ' + number(target)) +
          ' · ' +
          format(value, 1) +
          ' mm',
      );
    }
    function finish(event) {
      if (event.pointerId !== e.pointerId) return;
      surface.removeEventListener('pointermove', move);
      surface.removeEventListener('lostpointercapture', finish);
      surface.style.cursor = '';
      const next = design;
      design = original;
      if (read(next) !== read(original)) commit(next);
      else {
        message('');
        refresh(false);
      }
    }
    surface.addEventListener('pointermove', move);
    surface.addEventListener('lostpointercapture', finish);
  }
  const drawing = $('section');
  drawing.onpointerdown = (e) => {
    const lens = e.target.closest('[data-lens]');
    if (!lens || !e.isPrimary || e.button !== 0) return;
    const scale = +drawing.dataset.scale;
    beginSlide(e, +lens.dataset.lens, (event) => (event.clientX - e.clientX) / scale);
  };
  $('element-fields').onclick = (e) => {
    const button = e.target.closest('button');
    const axis = button?.dataset.attach;
    if (axis) {
      const next = custom();
      toggle(next, terminal ?? selected, axis);
      commit(next);
      return;
    }
    const action = button?.dataset.edit;
    if (!action) return;
    if (action === 'inspect') {
      if (!view.cells) $('cells').click();
      scene.inspect();
      return;
    }
    if (action === 'align') {
      alignment = !alignment;
      terminal = null;
      select(selected);
      return;
    }
    const next = custom(),
      arr = next.elements,
      lens = arr[selected];
    let target = selected;
    next.practice = false;
    if (action === 'flip') [lens.r1, lens.r2] = [-lens.r2, -lens.r1];
    if (action === 'copy') {
      arr.splice(selected + 1, 0, { ...lens });
      target++;
    }
    if (action === 'remove') {
      arr.splice(selected, 1);
      target = Math.min(selected, arr.length - 1);
    }
    if (action === 'up' || action === 'down') {
      target += action === 'up' ? -1 : 1;
      [arr[target], arr[selected]] = [arr[selected], arr[target]];
    }
    commit(next, target, action === 'copy' || action === 'remove');
  };
  $('lens-types').innerHTML = Object.entries(shapes)
    .map(([name, lens]) => `<button data-shape="${name}">${thumbnail(lens)}${name}</button>`)
    .join('');
  $('lens-types').onclick = (e) => {
    const name = e.target.closest('button')?.dataset.shape;
    if (!name) return;
    const next = custom();
    next.practice = false;
    next.elements.splice(selected + 1, 0, { ...shapes[name] });
    $('lens-menu').close();
    commit(next, selected + 1, true, false, { terminal: null, alignment: false });
  };
  $('add-element').onclick = () => $('lens-menu').showModal();
  $('manual').onclick = () => $('handbook').showModal();
  $('auto-focus').onclick = () => {
    const next = custom();
    next.sensor = design.sensor === null ? Number(format(result.plane)) : null;
    commit(next);
  };
  $('revert').onclick = () => {
    if (!history.length) return;
    ({ design, selected, terminal, alignment } = history.pop());
    message('');
    refresh(true);
    save();
  };
  window.addEventListener('keydown', (e) => {
    if (!active() || e.target.matches('input,select') || document.querySelector('#studio dialog[open]'))
      return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      $('revert').click();
    }
  });
  $('save-file').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(design, null, 2)], { type: 'application/json' }),
    );
    a.download = 'lens-prescription.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('load-file').onclick = () => $('file').click();
  $('file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 64000) throw Error();
      const data = JSON.parse(await file.text());
      commit({ ...data, name: 'Custom assembly' }, 0, true, false, {
        terminal: null,
        alignment: !!data.practice,
      });
    } catch {
      message('Open a valid lens prescription JSON file.');
    } finally {
      e.target.value = '';
    }
  };
  $('charts').onclick = () => {
    const open = $('studio').classList.toggle('show-charts');
    $('charts').setAttribute('aria-pressed', open);
    if (open) section($('section'), design.elements, result, selected, design.screen);
  };
  $('fit').onclick = () => scene.fit(true);
  for (const id of ['cells', 'show-rays']) {
    const key = id === 'cells' ? 'cells' : 'rays';
    $(id).onclick = () => {
      $(id).setAttribute('aria-pressed', (view[key] = !view[key]));
      draw(id === 'cells');
    };
  }
  function resize(width, height) {
    const screen = $('viewport');
    $('studio').style.setProperty('--plots-top', screen.offsetTop + 48 + 'px');
    $('studio').style.setProperty('--plots-height', Math.max(0, height - 48) + 'px');
    $('studio').style.setProperty('--plots-width', width + 'px');
    if (!result) refresh(true);
    scene.resize(width, height);
    section($('section'), design.elements, result, selected, design.screen);
  }
  return { scene: scene.scene, camera: scene.camera, resize, active };
}

function lightColor(wavelength) {
  return wavelength < 460
    ? '#8875ff'
    : wavelength < 500
      ? '#54b8ff'
      : wavelength < 565
        ? '#62ea9c'
        : wavelength < 600
          ? '#ffbe53'
          : '#ff3422';
}
