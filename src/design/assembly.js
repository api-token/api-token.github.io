import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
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

function cellMaterial(i, lens, selected, edge) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = Math.min(512, Math.max(40, Math.round((2048 * edge) / (Math.PI * lens.diameter))));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.font = '500 ' + Math.min(29, canvas.height * 0.38) + 'px monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const text =
    String(i + 1).padStart(2, '0') + '   ' + lens.glass.toUpperCase() + '   Ø' + lens.diameter;
  for (let j = 0; j < 4; j++) ctx.fillText(text, 140 + j * 512, canvas.height / 2);
  const map = new THREE.CanvasTexture(canvas);
  map.anisotropy = 4;
  return new THREE.ShaderMaterial({
    uniforms: { label: { value: map }, selected: { value: selected } },
    vertexShader,
    fragmentShader:
      lighting +
      `
    uniform sampler2D label;
    uniform bool selected;
    void main(){
      vec3 n=normalize(norm);
      vec3 v=normalize(cameraPosition-world);
      vec3 r=reflect(-v,n);
      float t=tex.y;
      float knurl=.5+.5*cos(tex.x*1256.637);
      vec3 light=studio(r);
      float shoulder=smoothstep(.7,.96,abs(n.x));
      vec3 base=vec3(.008,.012,.019)+light*(.135-.09*shoulder);
      base*=1.-.38*knurl*smoothstep(.24,.27,abs(t-.5));
      base+=vec3(.39,.42,.46)*texture2D(label,vec2(tex.x,t)).a;
      if(selected && abs(t-.16)<.048)base=vec3(.96,.13,.052);
      gl_FragColor=vec4(base,1.);
      #include <colorspace_fragment>
    }`,
  });
}

const arc = (r, x, diameter, reverse = false) =>
  Array.from({ length: 41 }, (_, j) => {
    const h = diameter * 0.5 * (reverse ? 1 - j / 40 : j / 40);
    return new THREE.Vector2(h, x + sag(r, h));
  });

function elementMesh(lens, i, index, selected, cells) {
  const group = new THREE.Group();
  const radius = lens.diameter / 2;
  const front = arc(lens.r1, 0, lens.diameter);
  const rear = arc(lens.r2, lens.thickness, lens.diameter, true);
  const a = front.at(-1).y,
    b = rear[0].y;
  const edge = b - a;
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
  if (cells && edge > 0.04) {
    const casing = cellMaterial(i, lens, selected, edge);
    const dr = Math.min(0.85, edge * 0.28);
    const section = [
      [0, 0],
      [dr * 0.65, 0],
      [dr, 0.08],
      [dr, 0.17],
      [dr, 0.22],
      [dr, 0.78],
      [dr, 0.83],
      [dr, 0.92],
      [dr * 0.65, 1],
      [0, 1],
      [0, 0],
    ];
    const metalCell = lathe(
      section.map(([r, t]) => new THREE.Vector2(radius + 0.03 + r, a + edge * t)),
      casing,
    );
    const uv = metalCell.geometry.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setY(k, section[k % section.length][1]);
    for (const t of [0.09, 0.88]) rim(radius + 0.04 + dr, a + edge * t, edge * 0.024, metal(0x818997));
  }
  return group;
}

function clear(group) {
  group.traverse((o) => {
    o.geometry?.dispose();
    o.material?.uniforms?.label?.value.dispose();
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

function beamGroup(result, diameter, color) {
  const light = new THREE.Color(color);
  const group = new THREE.Group(),
    positions = [],
    colors = [];
  const end = result.rays.find((ray) => !ray.blocked)?.points.at(-1);
  for (const [k, ray] of result.rays.entries()) {
    const count = k === 0 ? 1 : k === result.rays.length - 1 ? 20 : 4;
    if (k % 2 && count === 4) continue;
    for (let j = 0; j < count; j++) {
      const a = (j * 2 * Math.PI) / count;
      for (let p = 1; p < ray.points.length; p++) {
        for (const [x, y] of [ray.points[p - 1], ray.points[p]]) {
          positions.push(x, y * Math.cos(a), y * Math.sin(a));
          colors.push(light.r, light.g, light.b, k === 0 ? 0.98 : count === 20 ? 0.58 : 0.37);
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
  rays.renderOrder = 3;
  group.add(rays);
  const marginal = result.rays.findLast((ray) => !ray.blocked);
  if (marginal) {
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
    envelope.rotation.z = -Math.PI / 2;
    envelope.renderOrder = 2;
    group.add(envelope);
  }
  if (end) {
    const [x] = end;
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
    plane.position.x = x;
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
    spot.position.x = x;
    spot.renderOrder = 4;
    spot.material.opacity = Math.min(1, (0.04 * diameter) / Math.max(0.001, result.rms ?? diameter));
    group.add(spot);
  }
  return group;
}

function stageFloor() {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(12000, 12000),
    new THREE.ShaderMaterial({
      vertexShader,
      transparent: true,
      depthWrite: false,
      uniforms: { center: { value: 0 }, span: { value: 100 } },
      fragmentShader: `varying vec3 world;
      uniform float center,span;
      float grid(vec2 p){
        vec2 g=abs(fract(p-.5)-.5)/max(fwidth(p),vec2(.0001));
        return 1.-min(1.,min(g.x,g.y));
      }
      void main(){
        vec2 p=world.xz-vec2(center,0.);
        float falloff=exp(-dot(p,p)*3.2/(span*span));
        float line=.10*grid(world.xz/5.)+.14*grid(world.xz/25.);
        vec3 base=vec3(.095,.126,.16)+line*vec3(.48,.57,.7);
        gl_FragColor=vec4(base,falloff*.85);
      }`,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  return floor;
}

export function createAssembly(surface, invalidate, onSelect) {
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
  const beams = new THREE.Group(),
    floor = stageFloor();
  scene.add(beams, floor);
  let mounts = [],
    points = [],
    span = 0,
    center = 0,
    diameter = 0;
  let start;
  surface.addEventListener('pointerdown', (e) => {
    start = e.isPrimary && e.button === 0 ? [e.clientX, e.clientY] : null;
  });
  surface.addEventListener('pointerup', (e) => {
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 4) return;
    const r = surface.getBoundingClientRect(),
      ray = new THREE.Raycaster();
    ray.setFromCamera(
      { x: ((e.clientX - r.x) * 2) / r.width - 1, y: 1 - ((e.clientY - r.y) * 2) / r.height },
      camera,
    );
    const hit = ray.intersectObjects(mounts)[0];
    if (hit) onSelect(hit.object.userData.element);
  });
  function fit(reset = false) {
    const direction = reset
      ? new THREE.Vector3(-0.72, 0.32, 1)
      : camera.position.clone().sub(controls.target);
    direction.normalize();
    controls.target.set(center, 0, 0);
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
          Math.max((Math.abs(v.x) * 1.16) / camera.aspect, Math.abs(v.y) * 1.4) / Math.tan(Math.PI / 12),
      );
    }
    controls.minDistance = diameter * 0.35;
    controls.maxDistance = distance * 6;
    camera.position.copy(controls.target).addScaledVector(direction, distance);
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
    const first = result.rays[0].points[0][0];
    const last = result.rays[0].points.at(-1)[0];
    const left = Math.min(first, -diameter * 0.58);
    const right = Math.max(result.length + diameter * 0.4, Math.min(last, result.length + diameter * 3));
    points = [new THREE.Vector3(left, 0, 0), new THREE.Vector3(right, 0, 0)];
    mounts = elements.map((lens, i) => {
      const key = [
        lens.r1,
        lens.r2,
        lens.thickness,
        lens.diameter,
        lens.glass,
        indices[i],
        i === selected,
        options.cells,
      ].join('/');
      let m = mounts[i];
      if (!m || m.userData.key !== key) {
        if (m) discard(m);
        m = elementMesh(lens, i, indices[i], i === selected, options.cells);
        m.userData.key = key;
        scene.add(m);
      }
      m.position.x = x;
      for (const sign of [-1, 1]) {
        for (let k = 0; k < 16; k++) {
          const a = (k * Math.PI) / 8,
            r = lens.diameter / 2 + 1;
          points.push(
            new THREE.Vector3(x + ((sign + 1) * lens.thickness) / 2, r * Math.sin(a), r * Math.cos(a)),
          );
        }
      }
      x += lens.thickness + lens.gap;
      return m;
    });
    if (options.rays) beams.add(beamGroup(result, diameter, options.color));
    const oldSpan = span;
    span = right - left;
    center = (left + right) / 2;
    floor.position.y = -diameter * 0.63;
    floor.material.uniforms.center.value = center;
    floor.material.uniforms.span.value = span * 1.6;
    if (reset) fit(true);
    else if (span > oldSpan * 1.4 || span < oldSpan * 0.65) fit();
    invalidate();
  }
  return { scene, camera, draw, resize, fit };
}
