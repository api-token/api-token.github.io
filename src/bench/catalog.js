import { library } from '../mechanics/library.js';
import { opticalReference } from './opticalHeads.js';
import { benchCatalog, prepareBenchModel, readBenchModel } from './models.js';
import { catalogTap, matchesModel, mountingPoints } from './mountingPoints.js';
import { cubeTaps } from './postMounts.js';
import {
  mounts,
  kit,
  mountOptics,
  faces,
  availableJoint,
  assemblyLimit,
  stack,
  tapAt,
  boardPattern,
  forBoard,
  deckCode,
  looseMount,
  attach,
  attachDroppingSupport,
  detachTop,
  onBoard,
  looseOnly,
  synthetic,
} from './mounts.js';
import { catalogPart, makePart, mountedOptic, parts } from './layout.js';
import { createPreview } from './preview.js';
import { categories } from './categories.js';
import { findParts, partEntries, plainTitle } from './partCatalog.js';
import { insertionPosition, jointRotation, stageAxes, stagePosition } from './adjustments.js';

const $ = (id) => document.getElementById(id);
let catalog = benchCatalog();
const name = (code) => plainTitle(catalog.get(code)?.title) || mounts[code]?.name || '';
const available = (cad) => cad.codes.every((c) => catalog.has(c));

function describeJoint(profile, tap) {
  if (tap?.reversible && tap.exit)
    return tap.type === tap.exit.type
      ? tap.type + ' on both faces'
      : tap.type + ' / ' + tap.exit.type + ' · snaps on either face';
  if (tap)
    return (
      tap.type + ' bottom' + (tap.exit ? ' · ' + tap.exit.type + ' top' : '') + ' · Check drawing'
    );
  if (profile?.inferredThread) return profile.base + ' inferred · verify post thread';
  if (profile?.projection) return 'SM1 external · empty SM1L10 or longer tube';
  if (profile?.head && profile.thread)
    return profile.thread + ' mm housing · fits a matching clamp';
  if (profile?.kind === 'tube')
    return profile.sockets
      .map((s) => s.thread + (s.type === 'tubeClamp' ? ' clamp' : s.male ? ' external' : ' internal'))
      .join(' · ');
  if (profile?.kind === 'rod')
    return (
      (profile.rod === 'ER' ? '30 / 60 mm' : '16 mm') +
      ' cage · ' +
      (profile.pack ? 'four rods' : 'one rod')
    );
  if (profile?.kind === 'carrier') return 'Slides on RLA dovetail rails';
  if (profile?.kind === 'breadboard')
    return `${profile.sockets.length} threaded holes · ${Number(profile.pitch.toFixed(3))} mm grid`;
  if (profile?.rim) return profile.base + ' center tap · flat breadboard support';
  if (profile?.pillarOnly) return 'Center bore · fits M6 or ¼-20 RS pillar posts';
  if (profile?.platformOnly) return 'Loose platform · top taps only';
  if (profile?.stackOn) return profile.pattern.label + ' · fits ' + profile.stackOn + ' crosswise';
  if (profile?.overhang) return profile.pattern.label + ' · raised breadboard edge';
  if (profile?.relief) return profile.pattern.label + ' · breadboard with center opening';
  if (profile?.pinSpacing) return profile.pattern.label + ' · LNR50 with 63.5 mm dowel spacing';
  if (profile?.bracket) return profile.pattern.label + ' · illustrated bracket required';
  if (profile?.inverted) return 'Inverted · fixed M6 accessory tap';
  if (profile?.pattern)
    return profile.pattern.label ?? '4 clearance holes · ' + profile.pattern.spacing + ' mm square';
  if (profile?.slot)
    return profile.sockets.length
      ? 'M6 / ¼-20 slot · ' + profile.sockets[0].label
      : 'M6 / ¼-20 counterbore';
  if (profile?.base) return profile.base + ' bottom';
  if (profile?.postOnly) return 'M4 / #8 clearance · fits a ½″ post';
  if (profile?.clearance) return 'M4 / #8 clearance';
  if (profile?.kind === 'riser') return profile.sockets[0].label + ' on top';
  if (profile?.kind === 'holder') return profile.sockets[0].label + ' · separate table clamp';
  if (profile?.cage) return profile.cage.spacing + ' mm cage';
  return '';
}

const needsTap = (code, known) => !mounts[code] && code !== deckCode && !known.has(code);

export function learnTaps(layout, models, known) {
  const learned = new Map();
  const missing = (code) => needsTap(code, known) && !learned.has(code);
  for (const [code, model] of models) {
    const tap = missing(code) && catalogTap(model);
    if (tap) learned.set(code, tap);
  }
  let mismatch;
  for (const { cad } of layout) {
    for (const [i, code] of cad.codes.entries()) {
      const tap = tapAt(cad, i);
      const model = models.get(code);
      if (!tap || !model) continue;
      if (!matchesModel(model, tap)) mismatch ??= code;
      else if (tap.point && missing(code)) learned.set(code, tap);
    }
  }
  return { learned, mismatch };
}

export function createCatalog(models, refresh, current, place, replace, adjust) {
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
    return catalogPart(0, cad);
  };
  let selectedIndex;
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
  // The loose part a catalog entry places on the board, before it has an id.
  function template(entry) {
    if (entry.kind === 'optic') return structuredClone(entry.part);
    const cad = entry.kind === 'kit' ? kit(entry.code) : forBoard(hardware(entry.code).cad);
    return catalogPart(0, looseMount(cad));
  }
  // The base assembly with the entry attached at component index, or null.
  function fitFor(entry, base, index) {
    if (entry.kind === 'hardware') {
      const child = hardware(entry.code);
      child.cad = looseMount(child.cad);
      return suggestedFit(base, child, index) ?? null;
    }
    const { part } = entry;
    const child = entry.kind === 'kit' ? { ...part, cad: looseMount(part.cad) } : part;
    return attachDroppingSupport(base, child, undefined, index);
  }
  function attachCode(base, code, index) {
    const next = fitFor(byId.get(code), base, index);
    if (next) replace(next);
  }
  function register(code, model) {
    if (!model || !needsTap(code, definitions)) return;
    const tap = catalogTap(model);
    if (tap) define(code, tap);
  }
  function closePoints() {
    $('jointEditor')?.remove();
    $('partActions').hidden = rows.hidden = false;
    preview.mark([]);
  }
  function configure(model, existing, index) {
    const { code } = model.info;
    const selected = existing && tapAt(existing.cad, index);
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
          taps[index] = tap;
          dialog.close();
          replace({ ...existing, cad: { ...cad, codes, taps } }, index);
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
  function offerAttach(base, fits, run) {
    const candidates = base ? [selectedIndex, ...base.cad.codes.map((_, i) => i).reverse()] : [];
    const index = candidates.find(fits);
    attachButton.hidden = index === undefined;
    if (attachButton.hidden) return;
    const { codes } = base.cad;
    const position = codes.length > 1 ? ` · ${index + 1}/${codes.length}` : '';
    attachButton.textContent = 'Attach to ' + codes[index] + position;
    attachButton.onclick = () => {
      dialog.close();
      run(index);
    };
  }
  function showActions(code, model) {
    const entry = chosen;
    const base = current();
    $('previewName').textContent = entry.name;
    $('previewCode').textContent = entry.sku;
    const fit = (i) => fitFor(entry, base, i);
    if (entry.kind !== 'hardware') {
      $('previewJoint').textContent = entry.description;
      $('setTaps').hidden = true;
      offerAttach(base, fit, (i) => replace(fit(i)));
      $('placePreview').textContent = 'Place on board';
      return;
    }
    register(code, model);
    const child = hardware(code);
    const tap = definitions.get(code);
    $('previewJoint').textContent = describeJoint(mounts[code], tap);
    if (model && tap) preview.mark([tap, tap.exit]);
    offerAttach(base, fit, (i) => replace(fit(i)));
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
    preview.close();
    closePoints();
  });

  let entries = partEntries(catalog);
  let byId = new Map(entries.map((e) => [e.id, e]));
  let chosen;
  function add(entry) {
    dialog.close();
    place(template(entry));
  }
  $('placePreview').onclick = () => add(chosen);
  field.onkeydown = (event) => {
    const current = rows.querySelector('[aria-pressed="true"]');
    if (rows.hidden || !current || event.isComposing) return;
    if (!['Enter', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Enter') return add(chosen);
    const row = current.parentElement;
    const next = event.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
    const button = next?.querySelector('.partOption');
    if (button) {
      button.click();
      button.scrollIntoView({ block: 'nearest' });
    }
  };
  const pending = new Map();
  const errors = new Map();
  function sync(layout) {
    const needed = new Set(layout.flatMap((p) => p.cad?.codes ?? []));
    for (const code of needed) if (synthetic(code)) needed.delete(code);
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
          prepareBenchModel(code, model);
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
    const { learned, mismatch } = learnTaps(layout, models, definitions);
    for (const [code, tap] of learned) define(code, tap);
    $('cadStatus').textContent = unavailable
      ? errors.get(unavailable) || 'Reconnect folder for ' + unavailable
      : mismatch
        ? mismatch + ' · saved mounting points do not match this model.'
        : pending.size
          ? 'Loading STEP geometry…'
          : !catalog.has(deckCode)
            ? 'Illustrated board · Choose a folder for local STEP models.'
            : '';
  }

  let availableCategories = new Set(entries.map((e) => e.category));
  let category = 'all';
  const tabs = $('partTabs');
  const picker = $('partCategory');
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
    picker.add(new Option(label, id));
  }
  tabs.onclick = (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (!tab || tab.dataset.category === category) return;
    category = tab.dataset.category;
    search();
  };
  picker.onchange = () => {
    category = picker.value;
    search();
  };
  tabs.onkeydown = (event) => {
    const list = [...tabs.children].filter((tab) => !tab.hidden);
    const i = list.indexOf(document.activeElement);
    const next = {
      ArrowUp: i - 1,
      ArrowLeft: i - 1,
      ArrowDown: i + 1,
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

  function row(entry) {
    const row = document.createElement('div');
    row.className = 'partRow';
    const b = document.createElement('button');
    b.className = 'partOption';
    b.setAttribute('aria-pressed', 'false');
    const image = document.createElement('canvas');
    image.width = image.height = 112;
    image.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = entry.name;
    const sku = document.createElement('b');
    sku.textContent = entry.sku + (entry.illustrated ? ' · Illustration' : '');
    const about = document.createElement('small');
    about.textContent = entry.description;
    text.append(title, sku, about);
    b.append(image, text);
    b.onclick = () => {
      chosen = entry;
      preview.select(b);
    };
    const plus = document.createElement('button');
    plus.className = 'addPart';
    plus.textContent = '+';
    plus.title = 'Add ' + entry.name + ' · ' + entry.sku;
    plus.setAttribute('aria-label', plus.title);
    plus.onclick = () => add(entry);
    row.append(b, plus);
    rows.append(row);
    preview.watch(image, entry);
  }

  function search() {
    closePoints();
    preview.clear();
    const { results, counts } = findParts(entries, field.value, category);
    for (const [i, tab] of Array.from(tabs.children).entries()) {
      const id = tab.dataset.category;
      const active = id === category;
      const count = counts[id] ?? 0;
      const text = count.toLocaleString('en-US');
      tab.setAttribute('aria-selected', active);
      if (active) rows.setAttribute('aria-labelledby', tab.id);
      tab.tabIndex = active ? 0 : -1;
      tab.hidden = id !== 'all' && !availableCategories.has(id);
      tab.dataset.empty = !count;
      tab.lastChild.textContent = text;
      tab.setAttribute(
        'aria-label',
        tab.dataset.label + ', ' + text + (count === 1 ? ' part' : ' parts'),
      );
      const option = picker.options[i];
      option.hidden = option.disabled = tab.hidden;
      option.textContent = tab.dataset.label + ' (' + text + ')';
    }
    picker.value = category;
    $('partCount').textContent =
      results.length.toLocaleString('en-US') + (results.length === 1 ? ' part' : ' parts');
    rows.replaceChildren();
    let offset = 0;
    function more() {
      for (const entry of results.slice(offset, offset + 40)) row(entry);
      offset += 40;
      if (offset < results.length) {
        const b = document.createElement('button');
        b.className = 'showMore';
        b.textContent = 'Show more';
        b.onclick = () => {
          b.remove();
          more();
        };
        rows.append(b);
      }
    }
    $('partBrowser').hidden = !results.length;
    more();
    rows.scrollTop = 0;
    if (results.length) rows.querySelector('.partOption').click();
    $('partMessage').textContent = !results.length
      ? counts.all
        ? 'No ' +
          categories.find((c) => c.id === category).label.toLowerCase() +
          ' match. ' +
          counts.all.toLocaleString('en-US') +
          ' in All parts.'
        : 'No parts found. Try a name, purpose or part number.'
      : '';
  }
  $('openParts').onclick = () => {
    field.value = '';
    category = 'all';
    search();
    dialog.showModal();
    tabs.scrollTop = 0;
    if (matchMedia('(pointer: fine)').matches) field.focus();
  };
  $('chooseParts').onclick = () => $('localCad').click();
  field.oninput = search;
  library.addEventListener('empty', () => {
    $('partMessage').textContent = 'No .optomech files found in this folder.';
  });
  library.addEventListener('change', () => {
    pending.clear();
    catalog = benchCatalog();
    entries = partEntries(catalog);
    byId = new Map(entries.map((e) => [e.id, e]));
    availableCategories = new Set(entries.map((e) => e.category));
    definitions = new Map(cubeTaps);
    catalogVersion++;
    errors.clear();
    for (const model of models.values()) model.geometry.dispose();
    models.clear();
    preview.close();
    if (dialog.open) {
      category = 'all';
      search();
    }
    refresh();
  });

  function inspect(p, index) {
    selectedIndex = index;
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
      return select;
    }
    const { codes } = p.cad;
    const { items, top, opening, center } = stack(p.cad);
    const item = items[index];
    const apply = (cad, type = p.type) => {
      const { id, x, y, angle } = p;
      const next = p.type === type ? { ...p } : makePart(id, type, x, y, { angle });
      if (type !== p.type && cad === p.cad && stageAxes(top.code).some((a) => a.key === 'tip')) {
        for (const key of ['tip', 'tilt']) {
          if (type === 'mirror') next[key] = top.travel?.[key] ?? 0;
          cad = stagePosition(cad, top.index, key, p[key]);
        }
      }
      next.cad = cad;
      if (type === 'laser') next.width = Math.min(next.width, Math.floor(opening));
      if (type === 'iris') next.opening = Math.min(next.opening, Math.floor(opening));
      replace(next, cad.codes.length === codes.length ? index : undefined);
    };
    const model = models.get(item.code);
    const tap = tapAt(p.cad, index);
    const title = synthetic(item.code)
      ? 'Centered reference mirror'
      : name(item.code) || model?.info.title;
    if (title) note(title);
    if (model?.articulated) note('Bench motion uses an articulated illustration.');
    if (item !== top || p.type !== 'mirror') stageControls(p, item, apply, box);
    if (index > 0) {
      const i = index - 1;
      const parent = items[item.parentIndex];
      const child = item.code;
      const pair = item.pair;
      if (
        pair.holes ||
        pair.locked ||
        item.part?.clearance ||
        item.part?.pillarOnly ||
        item.part?.slot ||
        p.cad.parents ||
        parent.part.sockets[item.port].type === 'fork'
      )
        note(parent.code + ' → ' + child + ' · ' + pair.screw);
      const joint = jointRotation(p.cad, items, item);
      if (joint) {
        const rotation = choice(
          'Joint rotation ' + index,
          joint.angles.map((angle) => [angle, child + ' · ' + angle + '°']),
          joint.value,
          (v) => apply(joint.turn(+v)),
        );
        rotation.dataset.motion = 'joint';
      }
      if (parent.part.kind !== 'rail') {
        const seats = parent.part.sockets
          .map((s, j) => [
            j,
            pair.locked ? s.label : s.label + ' · ' + (s.threads?.join(' / ') ?? s.type),
          ])
          .filter(([j]) => availableJoint(parent, child, tap, j, p.cad.turns?.[i], index));
        if (seats.length > 1) {
          note(parent.code + ' → ' + child + (pair.locked ? ' · connection' : ' · mounting hole'));
          choice('Mounting hole ' + index, seats, p.cad.ports?.[i] ?? 0, (v) => {
            const ports = p.cad.ports?.slice() ?? Array(codes.length - 1).fill(0);
            ports[i] = +v;
            apply({ ...p.cad, ports });
          });
        }
      }
    }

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
    } else if (codes.length === 1 && (!item.part || item.part.kind === 'board')) {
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
    if (model && !mounts[item.code] && item.code !== deckCode) {
      action(tap ? 'Edit mounting points' : 'Set mounting points', () => {
        field.value = item.code;
        category = 'all';
        search();
        dialog.showModal();
        configure(model, p, index);
      });
    }
    if (item.insertion) {
      const { minimum, maximum, depth } = item.insertion;
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'number';
      input.dataset.motion = 'depth';
      input.min = minimum;
      input.max = maximum;
      input.step = 'any';
      input.value = depth;
      input.onchange = () => {
        if (!input.value || !input.validity.valid) {
          input.value = depth;
          return;
        }
        const next = insertionPosition(p.cad, items, index, input.valueAsNumber);
        input.value = depth;
        apply(next);
      };
      label.append(item.insertion.label ?? 'Insertion (mm)', input);
      box.append(label);
    }
    if (item === top && opening) {
      note(
        'Axis ' +
          Number(center.toFixed(3)) +
          ' mm above board · Ø' +
          opening.toFixed(2) +
          ' mm clear',
      );
      if (codes.length === 1) {
        const cad = top.part.head ? mountedOptic(p).cad : { ...kit(top.code), yaw: p.cad.yaw ?? 0 };
        if (top.travel) cad.travel = [null, null, top.travel];
        if (available(cad)) action('Add holder & post', () => apply(cad));
      }
      // A clamped source turns with its mount, not on its own.
      if (codes.length > 1 && !top.pair.locked) {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'number';
        input.dataset.motion = 'mount';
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
      }
      if (codes.length > 1) {
        const types = mountOptics({ top, opening });
        if (p.type === 'hardware') {
          if (types.length === 1) {
            const [type] = types;
            action('Install ' + parts[type].name.toLowerCase(), () => apply(p.cad, type));
          } else {
            choice(
              'Install optic',
              [['', 'Install optic…'], ...types.map((t) => [t, parts[t].name])],
              '',
              (t) => {
                if (t) apply(p.cad, t);
              },
            );
          }
        } else {
          note('Visual reference · Thorlabs ' + opticalReference(p));
          if (!top.part.head) {
            if (!types.includes(p.type))
              note('Legacy layout · original optical position preserved');
            action('Remove ' + parts[p.type].name.toLowerCase(), () => apply(p.cad, 'hardware'));
          }
        }
      }
    }
    if (item === top && codes.length > 1) {
      const label = synthetic(item.code) ? parts[p.type].name.toLowerCase() : item.code;
      action('Detach ' + label, () => apply(detachTop(p.cad), 'hardware'));
    }
    if (
      p.type === 'hardware' &&
      codes.length < assemblyLimit &&
      item.part?.sockets.some((socket) => !item.used.has(socket))
    ) {
      const key = [JSON.stringify(p.cad), item.index, catalogVersion].join('|');
      if (fitCache?.key !== key)
        fitCache = {
          key,
          options: [...Object.keys(mounts), ...definitions.keys()].filter(
            (c) => catalog.has(c) && suggestedFit(p, hardware(c), item.index),
          ),
        };
      const options = fitCache.options;
      if (options.length) {
        const nextCodes = [
          'PH40/M',
          'TR30/M',
          'LMR1/M',
          'KM100',
          'BSH1/M',
          'BS013',
          'PBS251',
          'AD11F',
          'CPS635R',
          'SM1T2',
          'SM1D25',
          'DET36A2',
          'BT610/M',
          'AS4M25E',
          'EO-PM-NR-C1',
          'MS1/M',
          'RP01/M',
          'RP005/M',
          'ER2-P4',
          'SM1L10',
          'CP02/M',
        ].filter((c) => options.includes(c));
        for (const c of nextCodes) action('+ Attach ' + c, () => attachCode(p, c, item.index));
        choice(
          'Attach component',
          [['', 'All compatible parts…'], ...options.map((c) => [c, c + ' · ' + name(c)])],
          '',
          (code) => attachCode(p, code, item.index),
        );
      }
    }
    if (model) {
      const { min, max } = (item.part && !tap && model.fitted ? model.fitted : model).info;
      note(
        (item === top && opening && p.type !== 'hardware' && !item.part.head ? 'Mount · ' : '') +
          (model.illustrated
            ? 'Illustration · '
            : item.part?.bracket
              ? 'STEP + illustrated bracket · '
              : 'STEP · ') +
          max.map((n, i) => (n - min[i]).toFixed(1)).join(' × ') +
          ' mm',
      );
    }
    if (index === 0)
      note(
        boardPattern(p.cad)
          ? 'Anchored · ' + boardPattern(p.cad).length + ' × M6 on the 25 mm grid'
          : items[0].part?.slot
            ? items[0].part.sockets.length
              ? 'Anchored · M6 through slot'
              : 'Anchored · M6 through counterbore'
            : onBoard(p.cad)
              ? 'M6 · anchored at board hole'
              : 'Loose on board · no matching M6 base',
      );
  }
  // Slide or turn a stage carriage. Dragging previews every step and
  // releasing records a single undo step.
  function stageControls(p, item, apply, box) {
    const original = p.cad;
    const moved = (axis, value) => stagePosition(original, item.index, axis, value);
    for (const { key: axis, label: axisName, min, max, step, unit: symbol } of stageAxes(
      item.code,
    )) {
      const title = item.code + ' · ' + axisName;
      const value = item.travel?.[axis] ?? 0;
      const field = document.createElement('div');
      field.className = 'field';
      const attrs = (input) => {
        Object.assign(input, { min, max, step, value });
        input.dataset.motion = axis;
        input.setAttribute('aria-label', title);
      };
      const number = document.createElement('input');
      number.type = 'number';
      attrs(number);
      const range = document.createElement('input');
      range.type = 'range';
      attrs(range);
      const unit = document.createElement('span');
      unit.textContent = symbol;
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
        p.cad = moved(axis, range.valueAsNumber);
        adjust({ interactive: true });
      };
      range.onchange = () => {
        p.cad = original;
        apply(moved(axis, range.valueAsNumber));
      };
      number.onchange = () => {
        if (!number.value || !number.validity.valid) {
          number.value = value;
          return;
        }
        apply(moved(axis, number.valueAsNumber));
      };
    }
  }
  return {
    partName: (code) => byId.get(code)?.name,
    find: (query, limit) => findParts(entries, query).results.slice(0, limit),
    entry: (id) => byId.get(id),
    template,
    fitFor,
    sync,
    inspect,
    mountingPoints: (code) => definitions.get(code),
    tapPending: (code) =>
      catalog.has(code) && needsTap(code, definitions) && !models.has(code) && !errors.has(code),
  };
}
