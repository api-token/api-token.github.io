import { faceBores, mountingFrame } from '../mechanics/cad.js';
import { threads } from '../mechanics/joints.js';

// A diameter alone is ambiguous. Use only an explicit catalog callout
// with one face bore for that thread. Leave plural or ambiguous taps to the user.
export function catalogTap(model) {
  const { info } = model;
  const title = typeof info.title === 'string' ? info.title.replace(/<[^>]*>/g, '') : '';
  const match = title.match(
    /\b(M[346]|4-40|8-32|1\/4"?-20)(?:\s+and\s+(M[346]|4-40|8-32|1\/4"?-20))?\s+(?:x\s*[.\d]+\s+)?(tap|tapped hole|mounting holes?)\b/i,
  );
  if (!match || (!match[2] && /holes$/i.test(match[3]))) return;
  const taps = (model.taps ??= faceBores(info));
  const found = [];
  for (const type of match.slice(1, 3).filter(Boolean)) {
    const holes = taps.filter((b) => b.type === type.toUpperCase().replace('"', ''));
    if (holes.length !== 1) return;
    const { index, axis, side, point, type: thread } = holes[0];
    found.push({ index, axis, side, point, type: thread });
  }
  const [entry, exit] = found;
  if (!exit) return entry;
  if (entry.axis !== exit.axis || entry.side === exit.side || entry.index === exit.index) return;
  return { ...entry, exit };
}

export function matchesModel(model, tap) {
  if (!tap || model.illustrated) return false;
  const { info } = model;
  const matches = (hole) => {
    if (hole.index === undefined)
      return hole.point.every((n, i) => n >= info.min[i] && n <= info.max[i]);
    model.taps ??= faceBores(info);
    return model.taps.some(
      (b) =>
        b.index === hole.index &&
        b.type === hole.type &&
        b.side === hole.side &&
        (!hole.point || (b.axis === hole.axis && b.point.every((n, i) => n === hole.point[i]))),
    );
  };
  return matches(tap) && (!tap.exit || matches(tap.exit));
}

function describe(b) {
  const face = (b.side < 0 ? '−' : '+') + 'XYZ'[b.axis];
  return (
    '#' +
    (b.index + 1) +
    ' · ' +
    b.type +
    '? · ' +
    face +
    ' · ' +
    b.point.map((v) => v.toFixed(1)).join(', ')
  );
}

function field(label, tag = 'select') {
  const input = document.createElement(tag);
  input.setAttribute('aria-label', label);
  return input;
}

export function mountingPoints(model, initial, mark, save, cancel) {
  const { info } = model;
  const taps = (model.taps ??= faceBores(info));
  const form = document.createElement('div');
  form.id = 'jointEditor';
  const back = document.createElement('button');
  back.textContent = '← Results';
  back.onclick = cancel;
  const title = document.createElement('h3');
  title.textContent = 'Mounting points · ' + info.code;
  const help = document.createElement('p');
  help.textContent =
    'Choose the bottom connection and an optional top tap. Check the drawing for the thread, depth and screw access.';
  form.append(back, title, help);
  if (typeof info.drawing === 'string' && info.drawing.startsWith('https://media.thorlabs.com/')) {
    const link = document.createElement('a');
    link.href = info.drawing;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Dimensioned drawing ↗';
    form.append(link);
  }

  function picker(label, previous, entry) {
    const group = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = label;
    const select = field(label);
    if (entry) select.add(new Option('No top tap', ''));
    const manual = document.createElement('div');
    const type = field(label + ' thread');
    for (const key of Object.keys(threads)) type.add(new Option(key, key));
    type.value = previous?.type ?? 'M6';
    const face = field(label + ' face');
    for (const [i, axis] of [...'XYZ'].entries())
      for (const side of [-1, 1])
        face.add(new Option((side < 0 ? '−' : '+') + axis, side * (i + 1)));
    face.value = previous?.point ? previous.side * (previous.axis + 1) : -2;
    const coordinates = [...'XYZ'].map((axis, i) => {
      const input = field(label + ' ' + axis, 'input');
      input.type = 'number';
      input.min = info.min[i];
      input.max = info.max[i];
      input.step = 'any';
      input.placeholder = axis;
      if (previous?.point) input.value = previous.point[i];
      return input;
    });
    manual.append(type, face, 'CAD position · X, Y, Z (mm)', ...coordinates);
    group.append(legend, select, manual);
    form.append(group);

    function refresh() {
      const bottom = entry?.read();
      const value = select.value;
      select.length = entry ? 1 : 0;
      for (const [i, b] of taps.entries()) {
        if (
          entry &&
          (!bottom || b.axis !== bottom.axis || b.side === bottom.side || b.index === bottom.index)
        )
          continue;
        select.add(new Option(describe(b), i));
      }
      select.add(new Option('Enter coordinates from the drawing…', 'manual'));
      if (Array.from(select.options).some((o) => o.value === value)) select.value = value;
      if (bottom) face.value = -bottom.side * (bottom.axis + 1);
      face.disabled = !!entry;
    }
    function read() {
      manual.hidden = select.value !== 'manual';
      if (select.value === '') return null;
      if (manual.hidden) {
        const { index, axis, side, point, type } = taps[select.value];
        return { index, axis, side, point, type };
      }
      if (coordinates.some((el) => !el.value || !el.validity.valid)) return null;
      return {
        type: type.value,
        axis: Math.abs(+face.value) - 1,
        side: Math.sign(+face.value),
        point: coordinates.map((el) => el.valueAsNumber),
      };
    }
    refresh();
    if (previous) {
      const index = taps.findIndex(
        (t) =>
          t.type === previous.type &&
          t.side === previous.side &&
          (previous.index !== undefined
            ? t.index === previous.index
            : t.axis === previous.axis && t.point.every((n, i) => n === previous.point[i])),
      );
      select.value = index === -1 ? 'manual' : index;
    }
    return { group, select, refresh, read };
  }
  const bottom = picker('Bottom hole', initial);
  const top = picker('Top tap', initial?.exit, bottom);
  const error = document.createElement('p');
  const confirm = document.createElement('label');
  const checked = document.createElement('input');
  checked.type = 'checkbox';
  confirm.append(checked, ' I verified the mounting points against the drawing.');
  const button = document.createElement('button');
  button.textContent = 'Use mounting points';
  form.append(error, confirm, button);
  function validate() {
    const tap = bottom.read();
    const exit = top.read();
    mark([tap, exit]);
    error.textContent = '';
    try {
      if (!tap || (top.select.value && !exit))
        throw Error('Enter a position within the model bounds.');
      mountingFrame(tap, exit);
    } catch (e) {
      error.textContent = e.message;
    }
    button.disabled = !!error.textContent || !checked.checked;
    button.onclick = () => save(exit ? { ...tap, exit } : tap);
  }
  form.oninput = (e) => {
    if (e.target !== checked) checked.checked = false;
    if (bottom.group.contains(e.target)) top.refresh();
    validate();
  };
  validate();
  return form;
}
