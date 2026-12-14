import * as THREE from 'three';

const profiles = {
  Mixed: (x, y, r) =>
    0.76 * (2 * r - 1) + 0.29 * (x * x - y * y) + 0.44 * (3 * r - 2) * x + 0.58 * x * y + 0.13 * y,
  Defocus: (x, y, r) => 2 * r - 1,
  Astigmatism: (x, y) => x * x - y * y,
  Coma: (x, y, r) => (3 * r - 2) * x,
};

function display(mesh, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  mesh.material = new THREE.MeshBasicMaterial({ map });
  return canvas.getContext('2d');
}

function renderFringes(ctx, shape) {
  const size = ctx.canvas.width;
  const image = ctx.createImageData(size, size);
  const pixels = image.data;
  let seed = 39;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) * 2) / size - 1,
        y = 1 - ((j + 0.5) * 2) / size;
      const r = x * x + y * y;
      if (r > 1) continue;
      seed = (seed * 16807) % 2147483647;
      const phase = 2 * Math.PI * 2.8 * profiles[shape](x, y, r);
      const intensity = (0.53 + 0.47 * Math.cos(phase)) * (1 - 0.35 * r) + (0.07 * seed) / 2147483647;
      const k = 4 * (j * size + i);
      pixels[k] = 335 * Math.sqrt(intensity);
      pixels[k + 1] = 125 * intensity ** 2;
      pixels[k + 2] = 51 * Math.sqrt(intensity);
      pixels[k + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

function renderMonitor(ctx, shape, disc) {
  ctx.fillStyle = '#0b1822';
  ctx.fillRect(0, 0, 768, 432);
  ctx.fillStyle = '#cceafa';
  ctx.font = '22px monospace';
  ctx.fillText('01   /   ' + shape.toUpperCase(), 27, 42);
  ctx.fillText('SIMULATION   /   X PROFILE', 397, 42);
  for (let i = 0; i <= 10; i++) {
    ctx.fillStyle = '#244153';
    ctx.fillRect(390 + i * 33, 72, 1, 330);
    ctx.fillRect(390, 72 + i * 33, 330, 1);
  }
  ctx.drawImage(disc, 28, 72, 330, 330);
  for (let i = -10; i <= 10; i++) {
    ctx.strokeStyle = i === 0 ? '#ff634c' : '#7eb6ce';
    ctx.lineWidth = i === 0 ? 5 : 1.5;
    ctx.beginPath();
    const y = i / 11;
    for (let col = -165; col <= 165; col++) {
      const x = col / 165;
      const r = x * x + y * y;
      if (r <= 1) ctx.lineTo(555 + col, 237 - 92 * profiles[shape](x, y, r));
    }
    ctx.stroke();
  }
}

export function installOptics(room, button, invalidate) {
  const screen = room.getObjectByName('Readout');
  const disc = room.getObjectByName('Fringes');
  const image = display(disc, 512, 512);
  image.canvas.setAttribute('aria-hidden', 'true');
  button.prepend(image.canvas);
  const monitor = display(screen, 768, 432);
  const shapes = Object.keys(profiles);
  let index = 0;
  function draw() {
    const shape = shapes[index];
    renderFringes(image, shape);
    renderMonitor(monitor, shape, image.canvas);
    disc.material.map.needsUpdate = screen.material.map.needsUpdate = true;
    button.querySelector('output').value = shape;
    invalidate();
  }
  function cycle() {
    index = (index + 1) % shapes.length;
    draw();
  }
  draw();
  button.onclick = cycle;
  window.addEventListener('keydown', (e) => {
    if (
      !document.body.classList.contains('editing') &&
      e.code === 'Space' &&
      !e.repeat &&
      (e.target === document.body || e.target.id === 'world')
    ) {
      e.preventDefault();
      cycle();
    }
  });
  return (hit) => {
    if (hit === disc) cycle();
  };
}
