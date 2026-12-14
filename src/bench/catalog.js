import { catalog, library, readModel } from '../mechanics/library.js';
import { datum, faceBores } from '../mechanics/cad.js';
import { mounts, kit, inserts, faces, connection, stack, beamHeight } from './mounts.js';
import { makePart, parts, mountedInterferometer } from './layout.js';
import { createPreview } from './preview.js';

const $ = (id) => document.getElementById(id);
const featured = [
  'KM100',
  'LMR1/M',
  'PH40/M',
  'TR30/M',
  'MS1/M',
  'LMR2/M',
  'KS1',
  'KCB1/M',
  'POLARIS-K1',
];
const name = (code) =>
  catalog.get(code)?.title?.replace(/<[^>]*>/g, '') || mounts[code]?.name || '';
const available = (cad) => cad.codes.every((c) => catalog.has(c));

export function createCatalog(models, refresh, place, replace, demo) {
  const dialog = $('partsDialog');
  const field = $('partQuery');
  const preview = createPreview(models);
  const rows = $('partResults');
  dialog.addEventListener('close', preview.clear);

  function addPart(code) {
    dialog.close();
    place('hardware', { codes: [code] });
  }
  $('placePreview').onclick = () => addPart($('previewCode').textContent);
  field.onkeydown = (event) => {
    const current = rows.querySelector('[aria-pressed="true"]');
    if (!current || event.isComposing) return;
    if (event.key === 'Enter') return addPart(current.dataset.code);
    if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const row = current.parentElement;
    const next = event.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
    const button = next?.querySelector('.partOption');
    if (button) {
      preview.select(button);
      button.scrollIntoView({ block: 'nearest' });
    }
  };
  const pending = new Map();
  const errors = new Map();
  function sync(layout) {
    const needed = new Set(layout.flatMap((p) => p.cad?.codes ?? []));
    for (const [code, model] of models) {
      if (needed.has(code)) continue;
      model.geometry.dispose();
      models.delete(code);
    }
    for (const code of needed) {
      if (!catalog.has(code) || models.has(code) || errors.has(code) || pending.has(code)) continue;
      const job = Promise.resolve(preview.take(code) ?? readModel(code, { flat: true }));
      pending.set(code, job);
      job
        .then((model) => {
          if (pending.get(code) !== job) return;
          const part = mounts[code];
          if (part && part.kind !== 'board') model.origin = datum(part, model.info);
          if (!part)
            model.taps = faceBores(model.info).filter((b) => b.type === 'M4' || b.type === '8-32');
          models.set(code, model);
        })
        .catch((e) => {
          if (pending.get(code) === job) errors.set(code, e.message);
        })
        .finally(() => {
          if (pending.get(code) !== job) return;
          pending.delete(code);
          refresh();
        });
    }
    const unavailable = [...needed].find((c) => !catalog.has(c) || errors.has(c));
    $('cadStatus').textContent = unavailable
      ? errors.get(unavailable) || 'Reconnect folder for ' + unavailable
      : pending.size
        ? 'Loading STEP geometry…'
        : '';
  }

  function search() {
    const query = field.value.trim().toUpperCase();
    preview.clear();
    const codes = [...catalog.keys()];
    const matches = query
      ? codes.filter(
          (c) => c.toUpperCase().includes(query) || name(c).toUpperCase().includes(query),
        )
      : codes;
    const first = query
      ? matches.filter((c) => c.toUpperCase().startsWith(query))
      : featured.filter((c) => catalog.has(c));
    const ordered = new Set([...first, ...matches]);
    $('partCount').textContent =
      matches.length.toLocaleString('en-US') + (matches.length === 1 ? ' model' : ' models');
    rows.replaceChildren();
    const list = [...ordered];
    let offset = 0;
    function more() {
      for (const code of list.slice(offset, offset + 40)) {
        const row = document.createElement('div');
        row.className = 'partRow';
        const b = document.createElement('button');
        b.className = 'partOption';
        b.dataset.code = code;
        b.setAttribute('aria-pressed', 'false');
        const image = document.createElement('canvas');
        image.width = image.height = 112;
        image.dataset.code = code;
        image.setAttribute('aria-hidden', 'true');
        const text = document.createElement('span');
        const sku = document.createElement('b');
        sku.textContent = code;
        text.append(sku, name(code));
        b.append(image, text);
        b.onclick = () => preview.select(b);
        const add = document.createElement('button');
        add.className = 'addPart';
        add.textContent = '+';
        add.title = 'Place ' + code + ' on board';
        add.setAttribute('aria-label', add.title);
        add.onclick = () => addPart(code);
        row.append(b, add);
        rows.append(row);
        preview.watch(image);
      }
      offset += 40;
      if (offset < list.length) {
        const b = document.createElement('button');
        b.textContent = 'Show more';
        b.onclick = () => {
          b.remove();
          more();
        };
        rows.append(b);
      }
    }
    $('partBrowser').hidden = !list.length;
    more();
    rows.scrollTop = 0;
    if (list.length) preview.select(rows.querySelector('.partOption'));
    $('partMessage').textContent = !catalog.size
      ? 'Choose a folder of converted .optomech models. Files stay on this device.'
      : !matches.length
        ? 'No models found. Try another part number.'
        : '';
    for (const button of $('quickParts').children)
      button.hidden =
        !button.dataset.code.startsWith(query) ||
        !available(kit(button.dataset.code)) ||
        (button.dataset.type === 'example' && !available(kit('LMR1/M')));
  }
  $('openParts').onclick = () => {
    field.value = '';
    search();
    dialog.showModal();
    field.focus();
  };
  $('chooseParts').onclick = () => $('localCad').click();
  field.oninput = search;
  $('quickParts').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    dialog.close();
    if (b.dataset.type === 'example') {
      demo(mountedInterferometer());
    } else place(b.dataset.type, kit(b.dataset.code));
  };
  library.addEventListener('empty', () => {
    $('partMessage').textContent = 'No .optomech files found in this folder.';
  });
  library.addEventListener('change', () => {
    pending.clear();
    errors.clear();
    for (const model of models.values()) model.geometry.dispose();
    models.clear();
    $('libraryCount').textContent = catalog.size.toLocaleString('en-US');
    if (dialog.open) search();
    refresh();
  });

  function inspect(p) {
    const box = $('mountPanel');
    box.replaceChildren();
    if (!p) return;
    const note = (str) => {
      const line = document.createElement('p');
      line.textContent = str;
      box.append(line);
    };
    const action = (label, fn) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = fn;
      box.append(b);
    };
    function choice(label, options, value, fn) {
      const select = document.createElement('select');
      select.setAttribute('aria-label', label);
      for (const [key, title] of options) select.add(new Option(title, key));
      select.value = value;
      select.onchange = () => fn(select.value);
      box.append(select);
    }
    const apply = (cad, type = p.type) => {
      const { id, x, y, angle } = p;
      const next = p.type === type ? { ...p } : makePart(id, type, x, y, { angle });
      if (cad) next.cad = cad;
      else delete next.cad;
      replace(next);
    };
    if (!p.cad) {
      if (inserts.includes(p.type)) {
        const code = p.type === 'mirror' ? 'KM100' : 'LMR1/M';
        if (available(kit(code))) action('Fit ' + code + ' mount', () => apply(kit(code)));
      }
      return;
    }
    const { codes } = p.cad;
    const { top, opening, center, maxDepth } = stack(p.cad);
    const header = document.createElement('strong');
    header.textContent = codes.join('  /  ');
    box.append(header);
    const model = models.get(top.code);
    const title = name(top.code) || model?.info.title;
    if (title) note(title);
    if (model) {
      const { min, max } = model.info;
      note('STEP · ' + max.map((n, i) => (n - min[i]).toFixed(1)).join(' × ') + ' mm');
    }
    if (p.cad.tap) {
      const { index, type, side } = p.cad.tap;
      const found = model?.taps.some(
        (b) => b.index === index && b.type === type && b.side === side,
      );
      note(
        found
          ? type + ' tap · Bore ' + (index + 1)
          : 'Mount unavailable. Check the selected model and tap.',
      );
      action('Remove post assembly', () => apply({ codes: [top.code] }));
    } else if (!top.part || top.part.kind === 'board') {
      choice(
        'Bottom face',
        faces.map((face, i) => [i, 'Bottom face ' + face]),
        p.cad.face ?? 0,
        (v) => apply({ codes, face: +v }),
      );
    }
    if (model?.taps?.length && !p.cad.tap) {
      const options = model.taps.filter(
        (b) => catalog.has('PH40/M') && catalog.has(b.type === 'M4' ? 'TR30/M' : 'TR2'),
      );
      if (options.length) {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = 'Mount on a post';
        const select = document.createElement('select');
        select.setAttribute('aria-label', 'Candidate bottom tap');
        for (const [i, b] of options.entries()) {
          select.add(
            new Option(
              '#' +
                (b.index + 1) +
                ' · ' +
                b.type +
                '? · ' +
                (b.side < 0 ? '−' : '+') +
                'XYZ'[b.axis] +
                ' · ' +
                b.point.map((v) => v.toFixed(1)).join(', '),
              i,
            ),
          );
        }
        const label = document.createElement('label');
        const checked = document.createElement('input');
        checked.type = 'checkbox';
        label.append(checked, 'I verified the thread and depth against the drawing.');
        const button = document.createElement('button');
        function reset() {
          checked.checked = false;
          button.disabled = true;
          button.textContent =
            'Fit PH40/M + ' + (options[select.value].type === 'M4' ? 'TR30/M' : 'TR2');
        }
        select.onchange = reset;
        reset();
        checked.onchange = () => (button.disabled = !checked.checked);
        button.onclick = () => {
          const { index, side, type } = options[select.value];
          apply({
            codes: ['PH40/M', type === 'M4' ? 'TR30/M' : 'TR2', top.code],
            tap: { index, side, type },
          });
        };
        details.append(summary, select);
        if (
          typeof model.info.drawing === 'string' &&
          model.info.drawing.startsWith('https://media.thorlabs.com/')
        ) {
          const link = document.createElement('a');
          link.href = model.info.drawing;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Dimensioned drawing ↗';
          details.append(link);
        }
        details.append(label, button);
        box.append(details);
      }
    }
    if (maxDepth) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'number';
      input.min = 10;
      input.max = maxDepth;
      input.step = 'any';
      input.value = p.cad.depth ?? maxDepth;
      input.onchange = () => {
        if (input.value && input.validity.valid) apply({ ...p.cad, depth: input.valueAsNumber });
        else input.value = p.cad.depth ?? maxDepth;
      };
      label.append('Insertion (mm)', input);
      box.append(label);
    }
    if (opening) {
      note(
        'Axis ' +
          Number(center.toFixed(3)) +
          ' mm · Beam ' +
          beamHeight +
          ' mm · Ø' +
          opening.toFixed(2) +
          ' mm clear',
      );
      if (codes.length === 1 && top.code !== 'LMR1' && available(kit(top.code))) {
        action('Add holder & post', () => apply(kit(top.code)));
      }
      if (codes.length > 1) {
        const types = top.code === 'KM100' ? ['mirror'] : inserts;
        choice(
          'Optical insert',
          [['hardware', 'Empty mount'], ...types.map((t) => [t, parts[t].name + ' insert'])],
          p.type,
          (t) => apply(p.cad, t),
        );
      }
    }
    const choices = Object.keys(mounts).filter((c) => catalog.has(c) && connection(top.part, c));
    if (choices.length && codes.length < 12) {
      choice(
        'Attach component',
        [['', '+ Attach component'], ...choices.map((c) => [c, c + ' · ' + mounts[c].name])],
        '',
        (code) => {
          if (code) apply({ ...p.cad, codes: [...codes, code] });
        },
      );
    }
    if (p.type === 'hardware') note('Mechanical only · no ray interaction');
    else action('Use standard mount', () => apply(null));
    if (codes.length > 1) {
      const cad = { codes: codes.slice(0, -1) };
      if (cad.codes.length > 1 && p.cad.depth !== undefined) cad.depth = p.cad.depth;
      action('Detach ' + top.code, () => apply(cad, 'hardware'));
    }
  }
  return { sync, inspect };
}
