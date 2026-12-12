import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createHardware, orient } from './hardware.js';
import { axes, modules } from './stages.js';
import { mountingPlan } from './mounts.js';
import { sag } from './optics.js';

const vertexShader = `
  varying vec3 norm, world;
  varying vec2 tex;
  void main(){
    norm = mat3(modelMatrix) * normal;
    world = (modelMatrix * vec4(position, 1.)).xyz;
    tex = uv;
    gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
  }`;

const lighting = `
  varying vec3 norm, world;
  varying vec2 tex;
  float strip(float a, float width, float falloff){
    return 1.-smoothstep(width, width+falloff, abs(a));
  }
  vec3 studio(vec3 r){
    vec3 color = vec3(.04,.065,.10) * (.9+.7*r.y);
    color += vec3(.48,.66,.86) * strip(r.y-.52+.2*r.z,.055,.28);
    color += vec3(1.8,2.2,2.7) * strip(r.y-.69+.16*r.z,.035,.045);
    color += vec3(.65,.84,1.1) * strip(r.y-.58+.16*r.z,.01,.012);
    color += vec3(.8,1.,1.2) * strip(r.x+.52+.22*r.y,.04,.095) * smoothstep(-.3,.3,r.y);
    color += vec3(.37,.56,.72) * strip(r.y+.58,.02,.09);
    color += vec3(.82,.12,.07) * strip(r.y+.12-.18*r.x,.008,.06) * max(0.,-r.z);
    return color;
  }`;

function glassMaterial(index) {
  return new THREE.ShaderMaterial({
    uniforms: { index: { value: index } },
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader,
    fragmentShader:
      lighting +
      `
    uniform float index;
    void main(){
      vec3 n=normalize(norm);
      vec3 v=normalize(cameraPosition-world);
      float incidence=abs(dot(v,n));
      float f0=pow((index-1.)/(index+1.),2.);
      float fresnel=f0+(1.-f0)*pow(1.-incidence,4.);
      vec3 r=reflect(-v,n);
      vec3 reflection=studio(r);
      float highlight=length(reflection);
      vec3 tint=mix(vec3(.027,.09,.125),vec3(.086,.057,.17),smoothstep(1.52,1.79,index));
      vec3 color=tint+reflection*(.24+fresnel*.95);
      float alpha=clamp(.10+.7*fresnel+.17*highlight,.12,.90);
      gl_FragColor=vec4(color,alpha);
      #include <colorspace_fragment>
    }`,
  });
}

const arc = (r, x, diameter, reverse = false) =>
  Array.from({ length: 41 }, (_, j) => {
    const h = diameter * 0.5 * (reverse ? 1 - j / 40 : j / 40);
    return new THREE.Vector2(h, x + sag(r, h));
  });

function elementMesh(lens, i, index, selected) {
  const group = new THREE.Group();
  const radius = lens.diameter / 2;
  const front = arc(lens.r1, 0, lens.diameter);
  const rear = arc(lens.r2, lens.thickness, lens.diameter, true);
  const a = front.at(-1).y,
    b = rear[0].y;

  function lathe(profile, material) {
    const obj = new THREE.Mesh(new THREE.LatheGeometry(profile, 128), material);
    obj.rotation.z = -Math.PI / 2;
    obj.userData.element = i;
    group.add(obj);
    return obj;
  }
  const glass = lathe([...front, ...rear], glassMaterial(index));
  glass.renderOrder = 1;
  const metal = (color) => new THREE.MeshBasicMaterial({ color });
  const rim = (r, x, w, mat) => lathe([new THREE.Vector2(r, x), new THREE.Vector2(r, x + w)], mat);
  for (const x of [a, b]) {
    rim(radius + 0.005, x - 0.04, 0.08, metal(selected ? 0xff987f : 0xaed5ef));
  }
  return group;
}

function clear(group) {
  group.traverse((o) => {
    o.geometry?.dispose();
    o.material?.map?.dispose();
    o.material?.dispose();
  });
  group.clear();
}

function glow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d'),
    gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, col] of [
    [0, '#fff'],
    [0.03, '#ffffff'],
    [0.12, '#ffffffcc'],
    [0.4, '#ffffff33'],
    [1, '#ff160000'],
  ])
    gradient.addColorStop(r, col);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function beamGroup(result, diameter, color, visible, screen = {}) {
  const light = new THREE.Color(color);
  const group = new THREE.Group(),
    positions = [],
    colors = [];
  const spatial = !!result.spots;
  for (const [k, ray] of result.rays.entries()) {
    const count = spatial ? 1 : k === 0 ? 1 : k === result.rays.length - 1 ? 20 : 4;
    if (k % 2 && count === 4) continue;
    for (let j = 0; j < count; j++) {
      const a = (j * 2 * Math.PI) / count;
      for (let p = 1; p < ray.points.length; p++) {
        for (const [x, y, z] of [ray.points[p - 1], ray.points[p]]) {
          if (spatial) positions.push(x, y, z);
          else positions.push(x, y * Math.cos(a), y * Math.sin(a));
          colors.push(
            light.r,
            light.g,
            light.b,
            spatial ? 0.52 : k === 0 ? 0.98 : count === 20 ? 0.58 : 0.37,
          );
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  const rays = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  rays.raycast = () => {};
  rays.renderOrder = 3;
  rays.visible = visible;
  group.add(rays);
  const marginal = result.rays.findLast((ray) => !ray.blocked);
  if (visible && !spatial && marginal) {
    const profile = [];
    for (const [x, r] of marginal.points) {
      const last = profile.at(-1);
      if (last && Math.sign(last.x) * Math.sign(r) < 0) {
        profile.push(new THREE.Vector2(0, last.y + ((x - last.y) * last.x) / (last.x - r)));
      }
      profile.push(new THREE.Vector2(r, x));
    }
    profile.forEach((p) => (p.x = Math.abs(p.x)));
    const envelope = new THREE.Mesh(
      new THREE.LatheGeometry(profile, 96),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        opacity: 0.052,
        blending: THREE.AdditiveBlending,
      }),
    );
    envelope.raycast = () => {};
    envelope.rotation.z = -Math.PI / 2;
    envelope.renderOrder = 2;
    group.add(envelope);
  }
  {
    const x = result.length + result.plane;
    const size = diameter * 0.72;
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        vertexShader,
        fragmentShader: `varying vec2 tex;
      void main(){
        vec2 p=abs(tex-.5);
        float edge=max(p.x,p.y);
        float ring=abs(length(p)-.28);
        float stroke=max(max(1.-smoothstep(.001,.006,ring),1.-smoothstep(.001,.005,min(p.x,p.y))),smoothstep(.49,.498,edge));
        gl_FragColor=vec4(.54,.69,.8,.045+.46*stroke);
      }`,
      }),
    );
    plane.rotation.y = -Math.PI / 2;
    const y = screen.shiftY ?? 0,
      z = screen.shiftZ ?? 0;
    plane.position.set(x, y, z);
    plane.userData.slide = 'screen';
    group.add(plane);
    const spot = new THREE.Sprite(
      new THREE.SpriteMaterial({
        color,
        map: glow(),
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    spot.scale.setScalar(diameter * 0.55);
    const [dy, dz] = result.centroid ?? [0, 0];
    spot.position.set(x, y + dy, z + dz);
    spot.visible = visible && result.rms !== null;
    spot.renderOrder = 4;
    spot.material.opacity = Math.min(1, (0.04 * diameter) / Math.max(0.001, result.rms ?? diameter));
    group.add(spot);
  }
  return group;
}

export function createAssembly(surface, invalidate, onSelect, beginSlide) {
  const scene = new THREE.Scene();
  const backdrop = document.createElement('canvas');
  backdrop.width = backdrop.height = 512;
  const ctx = backdrop.getContext('2d');
  const gradient = ctx.createRadialGradient(256, 245, 12, 256, 245, 300);
  gradient.addColorStop(0, '#17212c');
  gradient.addColorStop(0.7, '#0b1017');
  gradient.addColorStop(1, '#070a0e');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 512);
  scene.background = new THREE.CanvasTexture(backdrop);
  scene.background.colorSpace = THREE.SRGBColorSpace;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 25000);
  const controls = new OrbitControls(camera, surface);
  controls.enableDamping = false;
  controls.screenSpacePanning = true;
  controls.addEventListener('change', invalidate);
  const beams = new THREE.Group();
  const hardware = createHardware(scene);
  scene.add(beams);
  let axisOffset = 0,
    station;
  let mounts = [],
    points = [],
    span = 0,
    center = 0,
    diameter = 0;
  const picker = new THREE.Raycaster();
  function pointerRay(e) {
    const r = surface.getBoundingClientRect();
    picker.setFromCamera(
      { x: ((e.clientX - r.x) * 2) / r.width - 1, y: 1 - ((e.clientY - r.y) * 2) / r.height },
      camera,
    );
    return picker.ray;
  }
  function pick(e) {
    pointerRay(e);
    const targets = hardware.root.visible ? [...mounts, ...hardware.holders, beams] : mounts;
    return picker.intersectObjects(targets).find((hit) => hit.object.isMesh);
  }
  let start;
  surface.addEventListener('pointermove', (e) => {
    if (e.buttons || e.pointerType !== 'mouse') return;
    let object = pick(e)?.object;
    while (
      object &&
      !object.userData.axis &&
      !object.userData.slide &&
      object.userData.element === undefined
    )
      object = object.parent;
    const { axis, slide } = object?.userData ?? {};
    surface.style.cursor = axis ? 'ns-resize' : slide ? 'ew-resize' : object ? 'pointer' : '';
    surface.title = axis ? modules[axis].name + ' · Drag up or down' : slide ? 'Drag along rail' : '';
  });
  surface.addEventListener(
    'pointerdown',
    (e) => {
      start = null;
      if (!e.isPrimary || e.button !== 0) return;
      const hit = pick(e);
      if (!hit) return;
      let object = hit.object,
        axis;
      while (object) {
        const data = object.userData;
        axis ??= data.axis;
        if (axis && data.element !== undefined) {
          e.stopImmediatePropagation();
          beginSlide(e, data.element, (event) => (e.clientY - event.clientY) * 0.02, axis);
          return;
        }
        if (data.slide) {
          const normal = camera.getWorldDirection(new THREE.Vector3());
          normal.x = 0;
          if (normal.length() < 0.15) break;
          const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal.normalize(), hit.point);
          const point = new THREE.Vector3();
          e.stopImmediatePropagation();
          beginSlide(e, data.slide, (event) =>
            pointerRay(event).intersectPlane(plane, point) ? point.x - hit.point.x : null,
          );
          return;
        }
        if (data.element !== undefined) {
          start = { x: e.clientX, y: e.clientY, i: data.element };
          return;
        }
        object = object.parent;
      }
    },
    true,
  );
  surface.addEventListener('pointerup', (e) => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) <= 4) onSelect(start.i);
    start = null;
  });
  function fit(reset = false) {
    const direction = reset
      ? new THREE.Vector3(-0.34, 0.39, 1)
      : camera.position.clone().sub(controls.target);
    direction.normalize();
    controls.target.set(center, axisOffset, 0);
    camera.position.copy(controls.target).add(direction);
    camera.lookAt(controls.target);
    const v = new THREE.Vector3();
    const inverse = camera.quaternion.clone().invert();
    let distance = 0;
    for (const p of points) {
      v.copy(p).sub(controls.target).applyQuaternion(inverse);
      distance = Math.max(
        distance,
        v.z +
          Math.max(
            (Math.abs(v.x) * 1.16) / camera.aspect,
            Math.abs(v.y) * (hardware.root.visible ? 1.29 : 1.4),
          ) /
            Math.tan(Math.PI / 12),
      );
    }
    controls.minDistance = diameter * 0.35;
    controls.maxDistance = distance * 6;
    camera.position.copy(controls.target).addScaledVector(direction, distance);
    controls.update();
    invalidate();
  }
  function inspect() {
    if (!station) return;
    const range = Math.max(105, station.rise * 2.8 + 57, 85 / camera.aspect);
    controls.target.set(station.x, -station.r - station.rise / 2 - 4, 7);
    camera.position
      .copy(controls.target)
      .addScaledVector(new THREE.Vector3(-0.55, 0.28, 1).normalize(), range);
    controls.update();
    invalidate();
  }
  function resize(w, h) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (points.length) fit();
  }
  function draw(elements, result, indices, selected, options, reset) {
    clear(beams);
    function discard(mount) {
      clear(mount);
      scene.remove(mount);
    }
    mounts.slice(elements.length).forEach(discard);
    let x = 0;
    diameter = Math.max(...elements.map((e) => e.diameter));
    const plan = mountingPlan(elements, result, options.design);
    const mounted = options.cells;
    const stations = plan.groups.flatMap((g) => g.parts);
    station = stations.find(
      (s) => s.target === selected || (s.kind === 'lens' && s.pivot === plan.centers[selected]),
    );
    hardware.draw(plan, selected, options.color, mounted);
    controls.maxPolarAngle = mounted ? Math.PI * 0.498 : Math.PI;
    const first = mounted ? plan.source - 61 : result.rays[0].points[0][0];
    const last = plan.screen;
    const left = Math.min(first, -diameter * 0.58);
    const right = Math.max(result.length + diameter * 0.4, Math.min(last, result.length + diameter * 3));
    points = [new THREE.Vector3(left, 0, 0), new THREE.Vector3(right, 0, 0)];
    if (mounted) {
      for (const station of plan.groups) {
        if (station.x > right + 10) continue;
        points.push(
          new THREE.Vector3(station.x, -plan.height, 14),
          new THREE.Vector3(station.x, -plan.height, -14),
        );
      }
      const sourceSize = Math.max(15, plan.beamRadius + 4);
      points.push(new THREE.Vector3(first, sourceSize, 16), new THREE.Vector3(first, -sourceSize, 16));
      for (const s of stations) {
        points.push(new THREE.Vector3(s.x, s.r + 5, 0));
      }
    }
    mounts = elements.map((lens, i) => {
      const key = [
        lens.r1,
        lens.r2,
        lens.thickness,
        lens.diameter,
        lens.glass,
        indices[i],
        i === selected,
      ].join('/');
      let m = mounts[i];
      if (!m || m.userData.key !== key) {
        if (m) discard(m);
        m = elementMesh(lens, i, indices[i], i === selected);
        m.userData.key = key;
        scene.add(m);
      }
      orient(m, lens, plan.centers[i] - x);
      m.position.x += x;
      for (const sign of [-1, 1]) {
        for (let k = 0; k < 16; k++) {
          const a = (k * Math.PI) / 8,
            r = lens.diameter / 2 + (mounted ? 4 : 1);
          points.push(
            new THREE.Vector3(x + ((sign + 1) * lens.thickness) / 2, r * Math.sin(a), r * Math.cos(a)),
          );
        }
      }
      x += lens.thickness + lens.gap;
      return m;
    });
    if (options.rays || mounted) {
      const rays =
        mounted && !axes.some((key) => options.design.emitter?.[key])
          ? result.rays.map((ray) => ({
              ...ray,
              points: [[plan.source, ...ray.points[0].slice(1)], ...ray.points.slice(1)],
            }))
          : result.rays;
      beams.add(
        beamGroup(
          { ...result, rays },
          mounted ? plan.radius * 2 : diameter,
          options.color,
          options.rays,
          options.design.screen,
        ),
      );
    }
    const oldSpan = span;
    span = right - left;
    center = (left + right) / 2;
    axisOffset = mounted ? -(plan.height - plan.radius - 6) * 0.5 : 0;
    if (mounted) center = (first + right) / 2;
    if (reset) fit(true);
    else if (span > oldSpan * 1.4 || span < oldSpan * 0.65) fit();
    invalidate();
  }
  return { scene, camera, draw, resize, fit, inspect };
}
