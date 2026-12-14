import { simulateWaves } from '../waves.js';

self.onmessage = ({ data: { parts, limits } }) => {
  const result = simulateWaves(parts, limits);
  self.postMessage(
    result,
    [...result.images.values()].map((image) => image.pixels.buffer),
  );
};
