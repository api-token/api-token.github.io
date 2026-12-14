import { library } from '../mechanics/library.js';
import { benchCatalog, readBenchModel } from './models.js';
import { catalogTap, matchesModel, mountingPoints } from './mountingPoints.js';
import { cubeTaps } from './postMounts.js';
import { datum } from '../mechanics/cad.js';
import {
  mounts,
  kit,
  inserts,
  faces,
  availableJoint,
  rotatedPort,
  assemblyLimit,
  stack,
  tapAt,
  boardPattern,
  forBoard,
  deckCode,
  looseMount,
  attach,
  detachTop,
  onBoard,
  looseOnly,
} from './mounts.js';
import { makePart, parts } from './layout.js';
import { createPreview } from './preview.js';
import { categories } from './categories.js';
import { motions } from './travel.js';

const $ = (id) => document.getElementById(id);
const featured = [
  'KM100',
  'LMR1/M',
  'PH40/M',
  'TR30/M',
  'DTS25/M',
  'RP01/M',
  'RP005/M',
  'MS1/M',
  'LMR2/M',
  'KS1',
  'KCB1/M',
  'POLARIS-K1',
];
let catalog = benchCatalog();
const name = (code) =>
  catalog
    .get(code)
    ?.title?.replace(/<[^>]*>/g, '')
    .replaceAll('&Oslash;', 'Ø') ||
  mounts[code]?.name ||
  '';
const available = (cad) => cad.codes.every((c) => catalog.has(c));
const group = (code) => catalog.get(code)?.category;

function describeJoint(profile, tap) {
  if (tap?.reversible && tap.exit)
    return tap.type === tap.exit.type
      ? tap.type + ' on both faces'
      : tap.type + ' / ' + tap.exit.type + ' · snaps on either face';
  if (tap)
    return (
      tap.type + ' bottom' + (tap.exit ? ' · ' + tap.exit.type + ' top' : '') + ' · Check drawing'
    );
  if (profile?.kind === 'tube')
    return profile.sockets.map((s) => s.thread + (s.male ? ' external' : ' internal')).join(' · ');
  if (profile?.kind === 'rod')
    return (
      (profile.rod === 'ER' ? '30 / 60 mm' : '16 mm') +
      ' cage · ' +
      (profile.pack ? 'four rods' : 'one rod')
    );
  if (profile?.kind === 'carrier') return 'Slides on RLA dovetail rails';
  if (profile?.kind === 'breadboard')
    return profile.sockets.length + ' threaded holes · ' + profile.pitch + ' mm grid';
  if (profile?.pattern)
    return profile.pattern.label ?? '4 clearance holes · ' + profile.pattern.spacing + ' mm square';
  if (profile?.slot) return 'M6 / ¼-20 slot · ' + profile.sockets[0].label;
  if (profile?.base) return profile.base + ' bottom';
  if (profile?.postOnly) return 'M4 / #8 clearance · fits a ½″ post';
  if (profile?.clearance) return 'M4 / #8 clearance';
  if (profile?.kind === 'holder') return profile.sockets[0].label + ' · separate table clamp';
  return '';
}

export function createCatalog(models, refresh, current, place, replace, adjust) {
  const tray = ['PH40/M', 'TR30/M', 'LMR1/M', 'DTS25/M', 'RP01/M', 'MS1/M'];
  const dialog = $('partsDialog');
  const field = $('partQuery');
  const attachButton = $('attachPreview');
  const rows = $('partResults');
  let definitions = new Map(cubeTaps);
  // Bumped whenever catalog or definitions change, so cached fit lists go stale.
  let catalogVersion = 0;
  let fitCache = null;
  const define = (code, tap) => {
    definitions.set(code, tap);
    catalogVersion++;
  };
  const hardware = (code) => {
    const cad = { codes: [code] };
    if (definitions.get(code)) cad.taps = [definitions.get(code)];
    return makePart(0, 'hardware', 0, 0, { cad });
  };
  let selectedParent;
  // A two-hole stage may need a quarter turn to fit its base. The picker
  // chooses the first valid clocking. Dragging respects the user's rotation.
  function suggestedFit(base, child, index) {
    const direct = attach(base, child, undefined, index);
    if (direct || !mounts[child.cad.codes[0]]?.pattern?.offsets) return direct;
    for (const angle of [90, -90, 180]) {
      const next = attach(base, { ...child, angle }, undefined, index);
      if (next) return next;
    }
  }
  function attachCode(base, code, index) {
    const child = hardware(code);
    child.cad = looseMount(child.cad);
    const next = suggestedFit(base, child, index);
    if (next) replace(next);
  }
  function register(code, model) {
    if (!model || mounts[code] || code === deckCode || definitions.has(code)) return;
    const tap = catalogTap(model);
    if (tap) define(code, tap);
  }
  function closePoints() {
    $('jointEditor')?.remove();
    $('partActions').hidden = rows.hidden = false;
    preview.mark([]);
  }
  function configure(model, existing) {
    const { code } = model.info;
    const selected = existing && tapAt(existing.cad, existing.cad.codes.length - 1);
    const initial = selected ?? definitions.get(code);
    const form = mountingPoints(
      model,
      matchesModel(model, initial) ? initial : null,
      preview.mark,
      (tap) => {
        define(code, tap);
        closePoints();
        if (existing) {
          const { codes, ...cad } = existing.cad;
          delete cad.face;
          delete cad.tap;
          const taps = cad.taps?.slice() ?? Array(codes.length).fill(null);
          taps[taps.length - 1] = tap;
          dialog.close();
          replace({ ...existing, cad: { ...cad, codes, taps } });
        } else {
          showActions(code, model);
        }
      },
      closePoints,
    );
    rows.hidden = $('partActions').hidden = true;
    rows.after(form);
    form.querySelector('select').focus({ preventScroll: true });
  }
  function showActions(code, model) {
    register(code, model);
    const base = current();
    const child = hardware(code);
    const tap = definitions.get(code);
    $('previewJoint').textContent = describeJoint(mounts[code], tap);
    if (model && tap) preview.mark([tap, tap.exit]);
    const candidates = base ? base.cad.codes.map((_, i) => i).reverse() : [];
    if (base && selectedParent?.cad === base.cad) candidates.unshift(selectedParent.index);
    const index = candidates.find((i) => suggestedFit(base, child, i));
    const canAttach = index !== undefined;
    attachButton.hidden = !canAttach;
    if (canAttach) {
      attachButton.textContent = 'Attach to ' + base.cad.codes[index];
      attachButton.onclick = () => {
        dialog.close();
        attachCode(base, code, index);
      };
    }
    const edit = $('setTaps');
    edit.hidden = !model || !!mounts[code] || code === deckCode;
    edit.textContent = definitions.get(code) ? 'Edit mounting points' : 'Set mounting points';
    edit.onclick = () => configure(model);
    $('placePreview').textContent = onBoard(forBoard(child.cad))
      ? 'Place on board'
      : looseOnly(child.cad)
        ? 'Set down loose'
        : 'Snap to part';
  }
  const preview = createPreview(models, showActions);
  dialog.addEventListener('close', () => {
    preview.clear();
    closePoints();
  });

  function addPart(code) {
    dialog.close();
    place(looseMount(forBoard(hardware(code).cad)));
  }
  function updateTray() {
    $('libraryCount').textContent = catalog.size.toLocaleString('en-US');
    const shelf = $('palette');
    shelf.replaceChildren();
    for (const code of tray) {
      const b = document.createElement('button');
      b.dataset.code = code;
      const detail = document.createElement('small');
      detail.textContent = {
        holder: 'Holder',
        post: 'Post',
        stage: code.startsWith('DTS')
          ? 'Translation'
          : code.startsWith('RP')
            ? 'Rotation'
            : 'Stage',
        mount: 'Lens mount',
      }[mounts[code].kind];
      b.append(code, detail);
      b.onclick = () => addPart(code);
      shelf.append(b);
    }
  }
  updateTray();
  $('placePreview').onclick = () => addPart($('previewCode').textContent);
  field.onkeydown = (event) => {
    const current = rows.querySelector('[aria-pressed="true"]');
    if (rows.hidden || !current || event.isComposing) return;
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
    if (catalog.has(deckCode)) needed.add(deckCode);
    for (const [code, model] of models) {
      if (needed.has(code)) continue;
      model.geometry.dispose();
      models.delete(code);
    }
    for (const code of needed) {
      if (!catalog.has(code) || models.has(code) || errors.has(code) || pending.has(code)) continue;
      const job = Promise.resolve(preview.take(code) ?? readBenchModel(code, { flat: true }));
      pending.set(code, job);
      job
        .then((model) => {
          if (pending.get(code) !== job) {
            model.geometry.dispose();
            return;
          }
          const part = mounts[code];
          if (part && part.kind !== 'board' && !model.illustrated)
            model.origin = datum(part, model.info);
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
    for (const { cad } of layout) {
      for (const [i, code] of cad.codes.entries()) {
        const tap = tapAt(cad, i);
        const model = models.get(code);
        if (!tap || !model) continue;
        if (!matchesModel(model, tap)) {
          $('cadStatus').textContent = code + ' · saved mounting points do not match this model.';
          return;
        }
        if (tap.point && !mounts[code] && !definitions.has(code)) define(code, tap);
      }
    }
    for (const code of needed) register(code, models.get(code));
    $('cadStatus').textContent = unavailable
      ? errors.get(unavailable) || 'Reconnect folder for ' + unavailable
      : pending.size
        ? 'Loading STEP geometry…'
        : !catalog.has(deckCode)
          ? 'Illustrated board · Choose a folder for local STEP models.'
          : '';
  }

  let availableCategories = new Set([...catalog.values()].map((entry) => entry.category));
  let category = 'all';
  const tabs = $('partTabs');
  for (const { id, label } of categories) {
    const tab = document.createElement('button');
    tab.setAttribute('role', 'tab');
    tab.id = 'partTab-' + id;
    tab.dataset.category = id;
    tab.dataset.label = label;
    tab.setAttribute('aria-controls', 'partResults');
    const count = document.createElement('small');
    count.setAttribute('aria-hidden', 'true');
    tab.append(label, count);
    tabs.append(tab);
  }
  tabs.onclick = (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (!tab || tab.dataset.category === category) return;
    category = tab.dataset.category;
    search();
  };
  tabs.onkeydown = (event) => {
    const list = [...tabs.children].filter((tab) => !tab.hidden);
    const i = list.indexOf(document.activeElement);
    const next = {
      ArrowLeft: i - 1,
      ArrowRight: i + 1,
      Home: 0,
      End: list.length - 1,
    }[event.key];
    if (i < 0 || next === undefined) return;
    event.preventDefault();
    const tab = list[(next + list.length) % list.length];
    tab.focus();
    tab.click();
  };

  function search() {
    closePoints();
    const query = field.value.trim().toUpperCase();
    preview.clear();
    const codes = [...catalog.keys()];
    const found = query
      ? codes.filter(
          (c) => c.toUpperCase().includes(query) || name(c).toUpperCase().includes(query),
        )
      : codes;
    const counts = { all: found.length };
    for (const c of found) counts[group(c)] = (counts[group(c)] ?? 0) + 1;
    const inTab = (c) => category === 'all' || group(c) === category;
    const matches = found.filter(inTab);
    for (const tab of tabs.children) {
      const active = tab.dataset.category === category;
      const count = counts[tab.dataset.category] ?? 0;
      tab.setAttribute('aria-selected', active);
      if (active) rows.setAttribute('aria-labelledby', tab.id);
      tab.tabIndex = active ? 0 : -1;
      tab.hidden = tab.dataset.category !== 'all' && !availableCategories.has(tab.dataset.category);
      tab.dataset.empty = !count;
      tab.lastChild.textContent = count.toLocaleString('en-US');
      tab.setAttribute(
        'aria-label',
        tab.dataset.label + ', ' + tab.lastChild.textContent + (count === 1 ? ' model' : ' models'),
      );
    }
    const first = query
      ? [
          ...matches.filter((c) => c.toUpperCase() === query),
          ...matches.filter((c) => c.toUpperCase().startsWith(query)),
        ]
      : featured.filter((c) => catalog.has(c) && inTab(c));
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
        if (catalog.get(code).illustrated) text.append(' · Illustration');
        b.append(image, text);
        b.onclick = () => preview.select(b);
        const add = document.createElement('button');
        add.className = 'addPart';
        add.textContent = '+';
        add.title = 'Start placing ' + code;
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
    $('partMessage').textContent = !matches.length
      ? found.length
        ? 'No ' +
          categories.find((c) => c.id === category).label.toLowerCase() +
          ' match. ' +
          found.length.toLocaleString('en-US') +
          ' in All.'
        : 'No models found. Try another part number.'
      : '';
    for (const button of $('quickParts').children)
      button.hidden =
        !button.dataset.code.startsWith(query) ||
        !inTab(button.dataset.code) ||
        !available(kit(button.dataset.code));
  }
  $('openParts').onclick = () => {
    field.value = '';
    category = 'all';
    search();
    dialog.showModal();
    tabs.scrollLeft = 0;
    field.focus();
  };
  $('chooseParts').onclick = () => $('localCad').click();
  field.oninput = search;
  $('quickParts').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    dialog.close();
    place(looseMount(kit(b.dataset.code)));
  };
  library.addEventListener('empty', () => {
    $('partMessage').textContent = 'No .optomech files found in this folder.';
  });
  library.addEventListener('change', () => {
    pending.clear();
    catalog = benchCatalog();
    availableCategories = new Set([...catalog.values()].map((entry) => entry.category));
    definitions = new Map(cubeTaps);
    catalogVersion++;
    errors.clear();
    for (const model of models.values()) model.geometry.dispose();
    models.clear();
    updateTray();
    if (dialog.open) {
      category = 'all';
      search();
    }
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
    const { codes } = p.cad;
    const { items, top, opening, center } = stack(p.cad);
    const apply = (cad, type = p.type) => {
      const { id, x, y, angle } = p;
      const next = p.type === type ? { ...p } : makePart(id, type, x, y, { angle });
      next.cad = cad;
      if (type === 'laser') next.width = Math.min(next.width, Math.floor(opening));
      if (type === 'iris') next.opening = Math.min(next.opening, Math.floor(opening));
      replace(next);
    };
    const header = document.createElement('strong');
    header.textContent = codes.join('  /  ');
    box.append(header);
    note(
      boardPattern(p.cad)
        ? 'Anchored · ' + boardPattern(p.cad).length + ' × M6 on the 25 mm grid'
        : items[0].part?.slot
          ? 'Anchored · M6 through slot'
          : onBoard(p.cad)
            ? 'M6 · anchored at board hole'
            : 'Loose on board · no matching M6 base',
    );
    const model = models.get(top.code);
    const owners =
      p.type === 'hardware' && codes.length < assemblyLimit
        ? items.filter((item) => item.part?.sockets.some((s) => !item.used.has(s)))
        : [];
    const owner =
      owners.find((item) => selectedParent?.cad === p.cad && selectedParent.index === item.index) ??
      owners.at(-1);
    if (owners.length > 1 || (owner && owner !== top)) {
      choice(
        'Attach to',
        owners.map(({ code, index }) => [index, 'Attach to ' + code + ' · ' + (index + 1)]),
        owner.index,
        (v) => {
          selectedParent = { cad: p.cad, index: +v };
          inspect(p);
        },
      );
    }
    const key = owner && [JSON.stringify(p.cad), owner.index, catalogVersion].join('|');
    if (key && fitCache?.key !== key)
      fitCache = {
        key,
        options: [...Object.keys(mounts), ...definitions.keys()].filter(
          (c) => catalog.has(c) && suggestedFit(p, hardware(c), owner.index),
        ),
      };
    const options = owner ? fitCache.options : [];
    if (options.length) {
      const nextCodes = [
        'PH40/M',
        'TR30/M',
        'LMR1/M',
        'KM100',
        'MS1/M',
        'RP01/M',
        'RP005/M',
        'ER2-P4',
        'SM1L10',
        'CP02/M',
      ].filter((c) => options.includes(c));
      for (const c of nextCodes) action('+ Attach ' + c, () => attachCode(p, c, owner.index));
      choice(
        'Attach component',
        [['', 'All compatible parts…'], ...options.map((c) => [c, c + ' · ' + name(c)])],
        '',
        (code) => attachCode(p, code, owner.index),
      );
    }
    for (const [i, upper] of items.slice(1).entries()) {
      const item = items[upper.parentIndex];
      const child = codes[i + 1];
      const tap = tapAt(p.cad, i + 1);
      const pair = upper.pair;
      if (
        pair.holes ||
        pair.locked ||
        upper.part?.clearance ||
        upper.part?.slot ||
        p.cad.parents ||
        item.part.sockets[upper.port].type === 'fork'
      )
        note(item.code + ' → ' + child + ' · ' + pair.screw);
      if (
        !pair.locked &&
        (upper.part?.kind === 'stage' ||
          upper.part?.slot ||
          (upper.part?.kind === 'mount' && (upper.part.center == null || upper !== top)) ||
          tap?.point)
      ) {
        const step = pair.holes ? 90 : 45;
        const angles = Array.from({ length: 360 / step + 1 }, (_, i) => i * step - 180).filter(
          (v) => rotatedPort(item, upper, v) !== -1,
        );
        const current = p.cad.turns?.[i] ?? 0;
        if (!angles.includes(current)) angles.push(current);
        choice(
          'Joint rotation ' + (i + 1),
          angles.map((angle) => [angle, child + ' · ' + angle + '°']),
          p.cad.turns?.[i] ?? 0,
          (v) => {
            const turns = p.cad.turns?.slice() ?? Array(codes.length - 1).fill(0);
            turns[i] = +v;
            const port = rotatedPort(item, upper, +v);
            if (port === upper.port) return apply({ ...p.cad, turns });
            const ports = p.cad.ports?.slice() ?? Array(codes.length - 1).fill(0);
            ports[i] = port;
            apply({ ...p.cad, turns, ports });
          },
        );
      }
      if (item.part.kind === 'rail') continue;
      const seats = item.part.sockets
        .map((s, j) => [
          j,
          pair.locked ? s.label : s.label + ' · ' + (s.threads?.join(' / ') ?? s.type),
        ])
        .filter(([j]) => availableJoint(item, child, tap, j, p.cad.turns?.[i], upper.index));
      if (seats.length <= 1) continue;
      note(item.code + ' → ' + child + (pair.locked ? ' · connection' : ' · mounting hole'));
      choice('Mounting hole ' + (i + 1), seats, p.cad.ports?.[i] ?? 0, (v) => {
        const ports = p.cad.ports?.slice() ?? Array(codes.length - 1).fill(0);
        ports[i] = +v;
        apply({ ...p.cad, ports });
      });
    }
    if (codes.length > 1) action('Detach ' + top.code, () => apply(detachTop(p.cad), 'hardware'));
    const title = name(top.code) || model?.info.title;
    if (title) note(title);
    if (model) {
      const { min, max } = model.info;
      note(
        (model.illustrated ? 'Illustration · ' : 'STEP · ') +
          max.map((n, i) => (n - min[i]).toFixed(1)).join(' × ') +
          ' mm',
      );
    }
    const tap = tapAt(p.cad, codes.length - 1);
    if (codes.length === 1 && !opening) {
      const holder = hardware('PH40/M');
      // apply() keeps the original base angle, so the new joint starts at zero.
      const withPost = (post) => attach(attach(holder, hardware(post)), { ...p, angle: 0 });
      const mounted = withPost('TR30/M') ?? withPost('TR2');
      if (mounted && available(mounted.cad)) action('Add holder & post', () => apply(mounted.cad));
    }
    if (tap) {
      note('Bottom · ' + tap.type + (tap.exit ? '  /  Top · ' + tap.exit.type : ''));
      if (codes.length === 1 && !mounts[top.code]) {
        action('Clear mounting points', () => {
          define(top.code, null);
          apply({ codes });
        });
      }
    } else if (!top.part || top.part.kind === 'board') {
      choice(
        'Bottom face',
        faces.map((face, i) => [i, 'Bottom face ' + face]),
        p.cad.face ?? 0,
        (v) => apply({ codes, face: +v }),
      );
    }
    if (codes.length === 1 && cubeTaps.has(top.code) && !tap?.reversible) {
      action('Use standard mounting points', () => {
        const standard = cubeTaps.get(top.code);
        define(top.code, standard);
        apply(forBoard({ codes, taps: [standard] }));
      });
    } else if (
      codes.length === 1 &&
      (tap || p.cad.face !== undefined) &&
      mounts[top.code] &&
      mounts[top.code].kind !== 'board'
    ) {
      action('Use standard mounting points', () => apply({ codes }));
    }
    if (model && !mounts[top.code] && top.code !== deckCode) {
      action(tap ? 'Edit mounting points' : 'Set mounting points', () => {
        field.value = top.code;
        category = 'all';
        search();
        dialog.showModal();
        configure(model, p);
      });
    }
    const clamps = items.filter((item) => item.insertion);
    for (const item of clamps) {
      const { minimum, maximum, depth } = item.insertion;
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'number';
      input.min = minimum;
      input.max = maximum;
      input.step = 'any';
      input.value = depth;
      input.onchange = () => {
        if (!input.value || !input.validity.valid) {
          input.value = depth;
          return;
        }
        const { depth: legacy, ...cad } = p.cad;
        const depths = items
          .slice(1)
          .map((part) => (part === item ? input.valueAsNumber : (part.insertion?.depth ?? null)));
        input.value = depth;
        apply({ ...cad, depths });
      };
      label.append(
        (clamps.length > 1 ? item.code + ' · ' : '') + (item.insertion.label ?? 'Insertion (mm)'),
        input,
      );
      box.append(label);
    }
    stageControls(p, items, apply, box);
    if (opening) {
      note(
        'Axis ' +
          Number(center.toFixed(3)) +
          ' mm above board · Ø' +
          opening.toFixed(2) +
          ' mm clear',
      );
      if (codes.length === 1 && available(kit(top.code)))
        action('Add holder & post', () => apply({ ...kit(top.code), yaw: p.cad.yaw ?? 0 }));
      if (codes.length > 1) {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'number';
        input.min = -180;
        input.max = 180;
        input.step = 'any';
        input.value = p.cad.yaw ?? 0;
        input.onchange = () => {
          if (input.value && input.validity.valid) apply({ ...p.cad, yaw: input.valueAsNumber });
          else input.value = p.cad.yaw ?? 0;
        };
        label.append('Mount rotation (°)', input);
        box.append(label);
        note('Simulated optical function');
        const types = top.part.clearance ? ['mirror'] : inserts;
        choice(
          'Simulated optical function',
          [['hardware', 'None'], ...types.map((t) => [t, parts[t].name])],
          p.type,
          (t) => apply(p.cad, t),
        );
      }
    }
  }
  // Slide or turn a stage carriage. Dragging previews every step and
  // releasing records a single undo step.
  function stageControls(p, items, apply, box) {
    const original = p.cad;
    const moved = (item, axis, value) => {
      const travel = original.travel?.slice() ?? Array(original.codes.length).fill(null);
      const own = { ...travel[item.index] };
      if (value) own[axis] = value;
      else delete own[axis];
      travel[item.index] = Object.keys(own).length ? own : null;
      const { travel: _, ...cad } = original;
      return travel.some(Boolean) ? { ...cad, travel } : cad;
    };
    const stages = items.filter((item) => motions(item.code).length);
    for (const item of stages) {
      for (const { axis, min, max } of motions(item.code)) {
        const turn = axis === 'yaw';
        const axisName = turn
          ? 'Rotation'
          : axis === 'y'
            ? 'Lift'
            : motions(item.code).filter((m) => m.axis === 'x' || m.axis === 'z').length > 1
              ? (axis === 'x' ? 'X' : 'Y') + ' travel'
              : 'Travel';
        const title = item.code + ' · ' + axisName;
        const value = item.travel?.[axis] ?? 0;
        const field = document.createElement('div');
        field.className = 'field';
        const attrs = (input) => {
          Object.assign(input, { min, max, step: turn ? 0.1 : 0.01, value });
          input.setAttribute('aria-label', title);
        };
        const number = document.createElement('input');
        number.type = 'number';
        attrs(number);
        const range = document.createElement('input');
        range.type = 'range';
        attrs(range);
        const unit = document.createElement('span');
        unit.textContent = turn ? '°' : 'mm';
        const label = document.createElement('label');
        label.append(number, unit);
        const row = document.createElement('div');
        row.className = 'row';
        const text = document.createElement('span');
        text.textContent = title;
        row.append(text, label);
        field.append(row, range);
        box.append(field);
        range.oninput = () => {
          number.value = range.value;
          p.cad = moved(item, axis, range.valueAsNumber);
          adjust();
        };
        range.onchange = () => {
          p.cad = original;
          apply(moved(item, axis, range.valueAsNumber));
        };
        number.onchange = () => {
          if (!number.value || !number.validity.valid) {
            number.value = value;
            return;
          }
          apply(moved(item, axis, number.valueAsNumber));
        };
      }
    }
  }
  return {
    sync,
    inspect,
    mountingPoints: (code) => definitions.get(code),
  };
}
