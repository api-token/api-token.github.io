import { simulateWaves } from '../waves.js';

self.onmessage = ({ data: { id, parts, limits, size } }) => {
  const result = simulateWaves(parts, limits, size);
  self.postMessage(
    { ...result, id, size },
    [...result.images.values()].map((image) => image.pixels.buffer),
  );
};
