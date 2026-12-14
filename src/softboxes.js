import * as THREE from 'three';

export function softboxes() {
  const width = 512,
    height = 256;
  const data = new Float32Array(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = x / width,
        v = y / height;
      const wall = v > 0.18 && v < 0.78;
      const white =
        wall && ((u > 0.05 && u < 0.14) || (u > 0.61 && u < 0.645) || (u > 0.76 && u < 0.79));
      const blue = wall && ((u > 0.33 && u < 0.39) || (u > 0.85 && u < 0.92));
      const light = white ? 2.7 : blue ? 1.5 : v > 0.78 && v < 0.84 ? 1.8 : 0.055;
      data.set(
        [light * (blue ? 0.48 : 1), light * (blue ? 0.7 : 1), light * (blue ? 1.25 : 1.02), 1],
        4 * (y * width + x),
      );
    }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  return texture;
}
