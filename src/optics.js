import * as THREE from 'three';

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

function renderMonitor(ctx, meter, raster) {
  ctx.fillStyle = '#050608';
  ctx.fillRect(0, 0, 768, 432);
  if (!meter) return;
  const { label, image, failed } = meter;
  ctx.fillStyle = '#cceafa';
  ctx.font = 'bold 25px monospace';
  ctx.fillText(label + '   /   IRRADIANCE', 28, 44);
  if (!image) {
    ctx.fillText(failed ? 'UNAVAILABLE' : 'CALCULATING', 434, 44);
    return;
  }
  ctx.fillText('X PROFILE', 434, 44);
  if (raster) ctx.drawImage(raster.canvas, 28, 72, 330, 330);
  else ctx.fillText('NO LIGHT', 132, 245);

  ctx.fillStyle = '#244153';
  for (let i = 0; i <= 10; i++) {
    ctx.fillRect(434 + i * 30, 72, 1, 330);
    ctx.fillRect(434, 72 + i * 33, 300, 1);
  }
  ctx.fillStyle = '#aac9db';
  ctx.font = '18px monospace';
  ctx.fillText('100%', 380, 84);
  ctx.fillText('0%', 402, 402);
  ctx.fillStyle = ctx.strokeStyle = '#ffb24f';
  ctx.fillRect(13, 235, 15, 4);
  ctx.fillRect(358, 235, 15, 4);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const { pixels, size, peak } = image;
  const start = Math.floor(size / 2) * size;
  for (let col = 0; col < size; col++) {
    const level = peak > 0 ? pixels[start + col] / peak : 0;
    ctx.lineTo(434 + (300 * (col + 0.5)) / size, 402 - 330 * level);
  }
  ctx.stroke();
}

export function installOptics(room, button, editor, invalidate, mobile) {
  const screen = room.getObjectByName('Readout');
  const disc = room.getObjectByName('Fringes');
  const size = mobile ? 256 : 512;
  const face = display(disc, size, size);
  face.textAlign = 'center';
  face.font = `bold ${size / 16}px monospace`;
  face.canvas.setAttribute('aria-hidden', 'true');
  button.prepend(face.canvas);
  const monitor = display(screen, 768, 432);
  let selectedId;
  let drawn = {};

  function update(advance = false) {
    const meters = editor.detectors;
    const index = meters.findIndex((m) => m.id === selectedId);
    const meter = meters[advance ? index + 1 : index] ?? meters[0];
    selectedId = meter?.id;
    const { label, image, failed } = meter ?? {};
    const raster = image?.peak > 0 ? editor.detectorRaster(meter.id, image) : null;
    button.disabled = meters.length < 2;
    button.title = button.disabled ? '' : 'Next detector (Space)';
    if (
      drawn.label === label &&
      drawn.raster === raster &&
      drawn.image === image &&
      drawn.failed === failed
    ) return;
    drawn = { label, raster, image, failed };
    button.querySelector('output').value = label || 'None';
    face.fillStyle = '#050608';
    face.fillRect(0, 0, size, size);
    if (raster) face.drawImage(raster.canvas, 0, 0, size, size);
    if (label) {
      face.fillStyle = '#cceafa';
      face.fillText(label, size / 2, size * 0.14);
    }
    renderMonitor(monitor, meter, raster);
    disc.material.map.needsUpdate = screen.material.map.needsUpdate = true;
  }
  function cycle() {
    if (button.disabled) return;
    update(true);
    invalidate();
  }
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
  return {
    update,
    tap(hit) {
      if (hit === disc || hit === screen) cycle();
    },
  };
}
