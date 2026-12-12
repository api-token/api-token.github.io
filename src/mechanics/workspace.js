import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { softboxes } from '../design/hardware.js';
import { parts, threads, starter, joint, place, detach } from './joints.js';
import { makePart, screwFor } from './models.js';
import { decodeModel, datum, faceBores, customPart } from './cad.js';
import './workspace.css';

const $ = (id) => document.getElementById(id);
const store = 'observatory:mounts:1';
const label = (code, part) => code + ' · ' + part.name;
const turn = new THREE.Vector3(0, 1, 0);

export function createMechanics(invalidate) {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50000);
  const surface = $('rigView'),
    controls = new OrbitControls(camera, surface);
  controls.addEventListener('change', invalidate);
  scene.background = new THREE.Color(0x0b0f15);
  const root = new THREE.Group();
  const key = new THREE.DirectionalLight(0xfff5ec, 2.8);
  key.position.set(-135, 230, 105);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.normalBias = 0.06;
  Object.assign(key.shadow.camera, { left: -145, right: 145, top: 145, bottom: -145, near: 1, far: 520 });
  key.shadow.camera.updateProjectionMatrix();
  const fill = new THREE.DirectionalLight(0xc5dfff, 1.4);
  fill.position.set(1, 0.4, -1);
  scene.add(root, key, fill, new THREE.HemisphereLight(0xe4efff, 0x5c6377, 1.45));
  const definitions = Object.assign(Object.create(null), parts),
    catalog = new Map(),
    cad = new Map(),
    shapes = new Map(),
    history = [];
  let nodes = starter,
    selected = 5,
    port = 0,
    exploded = false,
    review = null,
    ready = false,
    row;
  try {
    const saved = JSON.parse(localStorage.getItem(store));
    if (saved?.length) {
      place(saved);
      nodes = saved;
      selected = nodes.length - 1;
    }
  } catch {}
  const active = () => !$('mechanics').hidden;
  const error = (text) => {
    $('jointError').textContent = text;
  };
  const ring = new THREE.TorusGeometry(1, 0.12, 8, 44);
  const selectedMat = new THREE.MeshBasicMaterial({ color: 0xff6546 });
  const openMat = new THREE.MeshBasicMaterial({ color: 0x90c8de, transparent: true, opacity: 0.6 });
  const pin = new THREE.CircleGeometry(1.18, 32);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  function marker(parent, x, y, z, r, chosen, entry, normal = turn) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.scale.setScalar(r);
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    group.add(new THREE.Mesh(ring, chosen ? selectedMat : openMat), new THREE.Mesh(pin, hitMat));
    group.userData.pick = entry;
    parent.add(group);
  }
  function fit() {
    const bounds = new THREE.Box3().setFromObject(root);
    const radius = bounds.getSize(new THREE.Vector3()).length() * 0.5;
    bounds.getCenter(controls.target);
    const distance = (radius * 3.5) / Math.min(camera.aspect, 1);
    camera.position
      .copy(controls.target)
      .addScaledVector(new THREE.Vector3(0.54, 0.55, 1).normalize(), distance);
    camera.near = Math.max(0.05, distance / 5000);
    camera.far = Math.max(2500, distance * 10);
    camera.updateProjectionMatrix();
    controls.update();
    invalidate();
  }
  function shape(item) {
    if (!shapes.has(item.code)) shapes.set(item.code, makePart(item.part, cad.get(item.code)));
    return shapes.get(item.code).clone();
  }
  const previewMat = new THREE.MeshStandardMaterial({
    color: 0xff9b7d,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    roughness: 0.42,
  });
  let ghost;
  function pending() {
    return {
      code: $('component').value,
      parent: selected,
      port,
      angle: +$('clocking').value,
      depth: +$('depth').value,
    };
  }
  function preview() {
    ghost?.removeFromParent();
    ghost = null;
    error('');
    if (row && !exploded) {
      try {
        const item = place([...nodes, pending()], definitions).at(-1);
        ghost = new THREE.Group();
        ghost.add(shape(item));
        ghost.position.set(item.x, item.y, item.z);
        ghost.rotation.y = item.angle;
        ghost.traverse((o) => {
          if (o.isMesh) {
            o.material = previewMat;
            o.castShadow = false;
            o.receiveShadow = false;
            o.raycast = () => {};
          }
        });
        root.add(ghost);
      } catch (e) {
        error(e.message);
      }
    }
    $('bolt').disabled = !row || !!$('jointError').textContent;
    invalidate();
  }
  function draw() {
    root.clear();
    const placed = place(nodes, definitions);
    const heights = [];
    for (const [id, item] of placed.entries()) {
      const g = new THREE.Group();
      const extra = exploded && id ? heights[item.parent] + 20 + item.depth : 0;
      heights.push(extra);
      g.position.set(item.x, item.y + extra, item.z);
      g.rotation.y = item.angle;
      g.userData.pick = { id };
      g.add(shape(item));
      if (id && item.screw.includes('setscrew')) {
        const key = 'screw' + item.seat.type;
        if (!shapes.has(key)) shapes.set(key, screwFor(item));
        const screw = shapes.get(key).clone();
        screw.position.y = exploded ? -10 : 0;
        g.add(screw);
      }
      item.part.sockets.forEach((s, i) => {
        if (nodes.some((n) => n.parent === id && n.port === i)) return;
        const radius = { clamp: 6.5, stud: 2.7 }[s.type] ?? threads[s.type].diameter / 2 + 0.5;
        marker(g, s.x, s.y + (s.type === 'stud' ? 5.2 : 0.35), s.z, radius, id === selected && i === port, {
          id,
          port: i,
        });
      });
      root.add(g);
    }
    const count = placed.filter((p) => cad.has(p.code)).length;
    $('rigCaption').textContent =
      placed.length +
      ' parts' +
      (count ? '  /  ' + count + ' STEP models' : '  /  Dimensioned models') +
      '\nSelect a ring to mount · Drag to orbit';
    preview();
  }
  function focus(id, preferred = 0) {
    selected = id;
    $('boardType').value = nodes[0].code;
    const node = nodes[id],
      part = definitions[node.code];
    const seats = part.sockets
      .map((s, i) => [i, s])
      .filter(([i]) => !nodes.some((n) => n.parent === id && n.port === i));
    port = seats.find(([i]) => i === preferred)?.[0] ?? seats[0]?.[0] ?? -1;
    $('seat').replaceChildren(
      ...seats.map(
        ([i, s]) =>
          new Option(
            node.code + ' · ' + s.label + (s.type === 'stud' || s.type === 'clamp' ? '' : '  /  ' + s.type),
            i,
          ),
      ),
    );
    if (!seats.length) $('seat').add(new Option(node.code + ' · No free mounting points', -1));
    $('seat').value = port;
    const socket = part.sockets[port];
    const choices = Object.entries(definitions).filter(([, p]) => socket && joint(part, socket, p));
    const previous = $('component').value;
    $('component').replaceChildren(...choices.map(([c, p]) => new Option(label(c, p), c)));
    if (choices.some(([code]) => code === previous)) $('component').value = previous;
    else if (socket?.type === 'M4') $('component').value = 'LMR1/M';
    else if (socket?.type === '8-32') $('component').value = 'LMR1';
    else if (socket?.type === 'clamp') $('component').value = node.code === 'PH2' ? 'TR2' : 'TR50/M';
    if (!choices.length)
      $('component').add(
        new Option(socket ? 'No matching part · check library' : 'Choose another part below', ''),
      );
    $('component').disabled = !choices.length;
    $('clocking').disabled = !choices.length;
    $('clocking').value = '0';
    configure();
    const placed = place(nodes, definitions);
    $('bill').replaceChildren();
    for (const [i, item] of placed.entries()) {
      const line = document.createElement('div');
      line.className = 'rig-line';
      const select = document.createElement('button');
      select.textContent = item.code + (cad.has(item.code) ? ' · STEP' : '');
      select.setAttribute('aria-pressed', i === id);
      select.onclick = () => focus(i);
      const sub = document.createElement('small');
      sub.textContent = i
        ? nodes[item.parent].code + ' / ' + item.seat.label + ' · ' + item.screw
        : '24 × ' + item.part.sockets[0].type + ' · ' + item.part.pitch + ' mm pitch';
      select.append(sub);
      line.append(select);
      if (i) {
        const remove = document.createElement('button');
        remove.textContent = '×';
        remove.title = 'Remove ' + item.code + ' and attached parts';
        remove.setAttribute('aria-label', remove.title);
        remove.onclick = () => commit(detach(nodes, i), item.parent, item.port);
        line.append(remove);
      }
      $('bill').append(line);
    }
    $('unboltUndo').disabled = !history.length;
    draw();
  }
  function configure() {
    error('');
    const part = definitions[nodes[selected].code];
    const next = definitions[$('component').value];
    row = next && joint(part, part.sockets[port], next);
    $('fastener').textContent = row ? 'Fastener · ' + row.screw : '';
    $('depthRow').hidden = !row?.depth;
    $('depth').max = row?.depth || 0;
    $('depth').value = row?.depth || 0;
    $('bolt').disabled = !row;
    $('bolt').textContent = row?.depth
      ? 'Insert & clamp'
      : row?.screw.includes('stud')
        ? 'Thread onto stud'
        : 'Bolt together';
  }
  function commit(next, id, target = 0, undo = false) {
    try {
      place(next, definitions);
    } catch (e) {
      error(e.message);
      return;
    }
    if (!undo) history.push({ nodes, selected, port });
    if (history.length > 60) history.shift();
    nodes = next;
    if (nodes.every((n) => parts[n.code])) {
      try {
        localStorage.setItem(store, JSON.stringify(nodes));
      } catch {}
    }
    focus(id, target);
    fit();
  }
  $('seat').onchange = () => focus(selected, +$('seat').value);
  $('component').onchange = () => {
    configure();
    preview();
  };
  $('clocking').onchange = preview;
  $('depth').oninput = preview;
  for (let i = 0; i < 360; i += 15) $('clocking').add(new Option(i + '°', i));
  $('bolt').onclick = () => {
    if (!row) return;
    commit([...nodes, pending()], nodes.length);
  };
  $('unboltUndo').onclick = () => {
    const old = history.pop();
    if (old) commit(old.nodes, old.selected, old.port, true);
  };
  $('rackClear').onclick = () => commit(nodes.slice(0, 1), 0, 8);
  $('boardType').onchange = () => commit([{ code: $('boardType').value }], 0, 8);
  $('rackReset').onclick = () => commit(starter, 5);
  $('rigFit').onclick = fit;
  $('explode').onclick = () => {
    exploded = !exploded;
    $('explode').setAttribute('aria-pressed', exploded);
    $('explode').textContent = exploded ? 'Assemble' : 'Explode';
    draw();
    fit();
  };
  const ray = new THREE.Raycaster();
  let down;
  surface.addEventListener('pointerdown', (e) => {
    down = e.isPrimary ? [e.clientX, e.clientY] : null;
  });
  surface.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const rect = surface.getBoundingClientRect();
    ray.setFromCamera(
      {
        x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
        y: 1 - ((e.clientY - rect.top) / rect.height) * 2,
      },
      camera,
    );
    for (const hit of ray.intersectObject(root)) {
      let o = hit.object;
      while (o && !o.userData.pick) o = o.parent;
      if (!o) return;
      const pick = o.userData.pick;
      if (review) {
        $('cadEntry').value = pick.index;
        chooseEntry();
      } else focus(pick.id, pick.port);
      return;
    }
  });
  const detailMaterial = new THREE.MeshStandardMaterial({
    color: 0x697685,
    metalness: 0.55,
    roughness: 0.34,
    side: THREE.DoubleSide,
  });
  function showReview(open) {
    for (const id of [
      'jointPanel',
      'library',
      'bill',
      'assemblyLabel',
      'explode',
      'rackClear',
      'rackReset',
      'unboltUndo',
    ])
      $(id).hidden = open;
    $('modelReview').hidden = !open;
    $('mechanic').scrollTop = 0;
  }
  const boreLabel = (b, i) =>
    '#' +
    (i + 1) +
    ' · ' +
    b.type +
    (b.type.startsWith('M') ? ' × ' + threads[b.type].pitch : '') +
    '? · Ø' +
    b.diameter.toFixed(2) +
    ' · ' +
    (b.side < 0 ? '−' : '+') +
    'XYZ'[b.axis] +
    ' · ' +
    b.point.map((x) => x.toFixed(1)).join(', ');
  function highlight() {
    $('confirmTap').checked = false;
    $('useCad').disabled = true;
    root.clear();
    const m = new THREE.Mesh(review.geometry, detailMaterial);
    root.add(m);
    const selected = [+$('cadEntry').value, +$('cadExit').value];
    const bore = review.options[selected[0]];
    if (bore) {
      const h = review.info.bores[bore.index];
      const body = review.info.bodies[h.body];
      const span = Math.hypot(...h.b.map((x, i) => x - h.a[i]));
      $('tapInfo').textContent =
        'Body ' +
        (h.body + 1) +
        ' · ' +
        (body?.name || 'Unnamed') +
        ' · ' +
        span.toFixed(2) +
        ' mm cylindrical length';
    }
    review.options.forEach((b, i) => {
      const normal = new THREE.Vector3().setComponent(b.axis, b.side);
      const point = new THREE.Vector3(...b.point).addScaledVector(normal, 0.25);
      marker(root, ...point.toArray(), b.diameter / 2 + 0.5, selected.includes(i), { index: i }, normal);
    });
    invalidate();
  }
  function chooseEntry() {
    const b = review.options[+$('cadEntry').value];
    $('cadExit').replaceChildren(new Option('None', -1));
    if (b)
      review.options.forEach((p, i) => {
        if (p.index !== b.index && p.axis === b.axis && p.side !== b.side)
          $('cadExit').add(new Option(boreLabel(p, i), i));
      });
    highlight();
  }
  function back() {
    if (review && cad.get(review.info.code)?.geometry !== review.geometry) review.geometry.dispose();
    review = null;
    showReview(false);
    focus(selected, port);
    fit();
  }
  $('backRig').onclick = back;
  $('cadEntry').onchange = chooseEntry;
  $('cadExit').onchange = highlight;
  $('confirmTap').onchange = () => {
    $('useCad').disabled = !$('confirmTap').checked;
  };
  $('useCad').onclick = () => {
    if (!$('confirmTap').checked) return;
    const { info, options, geometry } = review;
    const entry = options[+$('cadEntry').value],
      exit = options[+$('cadExit').value];
    const part = customPart(info, entry, exit);
    definitions[info.code] = part;
    cad.set(info.code, { geometry, origin: part.origin });
    back();
    const match = nodes
      .flatMap((n, id) => definitions[n.code].sockets.map((s, i) => ({ s, id, i })))
      .filter(
        ({ s, id, i }) =>
          joint(definitions[nodes[id].code], s, part) && !nodes.some((n) => n.parent === id && n.port === i),
      );
    const target = match.find((m) => m.id === selected && m.i === port) ?? match[0];
    if (target) {
      focus(target.id, target.i);
      $('component').value = info.code;
      configure();
      preview();
    } else error('Added ' + info.code + '. Free a compatible ' + part.base + ' connection to use it.');
  };
  function search() {
    const needle = $('sku').value.trim().toUpperCase();
    const matches = [...catalog.keys()]
      .filter((k) => k.toUpperCase().includes(needle))
      .sort()
      .slice(0, 100);
    $('matches').replaceChildren(...matches.map((code) => new Option(code, code)));
    $('inspectCad').disabled = !matches.length;
  }
  $('browseCad').onclick = () => $('localCad').click();
  $('sku').oninput = search;
  async function installModels() {
    const failed = [];
    for (const [code, file] of catalog) {
      if (!Object.hasOwn(parts, code) || cad.has(code)) continue;
      try {
        const { info, geometry } = await decodeModel(file);
        if (info.code !== code) throw Error('Mismatched part number');
        cad.set(code, { geometry, origin: datum(parts[code], info) });
        shapes.get(code)?.traverse((o) => o.geometry?.dispose());
        shapes.delete(code);
      } catch {
        failed.push(code);
      }
    }
    if (!review) {
      focus(selected, port);
      if (failed.length) error('Could not read ' + failed.join(', '));
    }
  }
  $('localCad').onchange = async (e) => {
    catalog.clear();
    for (const file of e.target.files) {
      if (!file.name.endsWith('.optomech')) continue;
      try {
        catalog.set(decodeURIComponent(file.name.slice(0, -9)), file);
      } catch {}
    }
    e.target.value = '';
    $('browseCad').textContent = catalog.size + ' models · Change folder';
    for (const id of ['sku', 'matches', 'inspectCad']) $(id).hidden = !catalog.size;
    search();
    await installModels();
  };
  $('inspectCad').onclick = async () => {
    const code = $('matches').value;
    $('inspectCad').disabled = true;
    try {
      const model = await decodeModel(catalog.get(code));
      const { info } = model;
      if (info.code !== code) throw Error('Mismatched part number.');
      const options = faceBores(info);
      const url = new URL(info.drawing || 'https://www.thorlabs.com');
      review = { ...model, options };
      $('cadCode').textContent = code;
      $('cadTitle').textContent = info.title;
      $('cadInfo').textContent =
        info.bodies.length +
        (info.bodies.length === 1 ? ' body · ' : ' bodies · ') +
        info.bores.length +
        ' cylindrical bores · ' +
        options.length +
        ' candidate tap ends. Diameter alone does not determine thread size.';
      $('bodyList').replaceChildren(
        ...info.bodies.map((body, i) => {
          const li = document.createElement('li');
          li.textContent =
            (body.name || 'Body ' + (i + 1)) +
            ' · ' +
            body.max.map((v, k) => (v - body.min[k]).toFixed(1)).join(' × ');
          return li;
        }),
      );
      $('cadDrawing').hidden = url.origin !== 'https://media.thorlabs.com';
      $('cadDrawing').href = url.href;
      $('candidates').hidden = !options.length;
      $('registerCad').hidden = Object.hasOwn(definitions, code);
      $('cadEntry').replaceChildren(...options.map((b, i) => new Option(boreLabel(b, i), i)));
      showReview(true);
      chooseEntry();
      fit();
      $('rigCaption').textContent =
        code +
        '  /  STEP · mm\n' +
        (options.length ? 'Select a ring to inspect its axis' : 'No supported tap candidates');
    } catch (e) {
      error('Cannot inspect this file. ' + e.message);
    } finally {
      $('inspectCad').disabled = false;
    }
  };
  function resize(w, h) {
    if (!w || !h) return;
    camera.aspect = w / h;
    if (!ready) {
      ready = true;
      scene.environment = softboxes();
      focus(selected, port);
      const pack = document.getElementById('local-models');
      if (pack) {
        for (const [code, bytes] of Object.entries(JSON.parse(pack.textContent))) {
          catalog.set(code, new Blob([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))]));
        }
        for (const id of ['sku', 'matches', 'inspectCad']) $(id).hidden = false;
        search();
        installModels();
      }
    }
    fit();
  }
  return { active, scene, camera, resize };
}
