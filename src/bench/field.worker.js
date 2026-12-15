import 'core-js/modules/es.object.has-own.js';
import { simulateWaves } from '../waves.js';
import { createGpuWaveSolver } from '../gpuWaves.js';

let solver;
createGpuWaveSolver()
  .catch((error) => {
    console.warn('WebGPU initialization failed. Using the CPU.', error);
    return null;
  })
  .then((gpu) => {
    solver = gpu;
    self.postMessage({ type: 'ready', backend: solver ? 'webgpu' : 'cpu' });
  });

async function solve(parts, limits, size) {
  if (solver) {
    try {
      const result = await solver.solve(parts, limits, size);
      if (result) return { result, backend: 'webgpu' };
    } catch (error) {
      console.warn('WebGPU field solver failed. Using the CPU.', error);
      solver.dispose();
      solver = null;
    }
  }
  return { result: simulateWaves(parts, limits, size), backend: 'cpu' };
}

let queue = Promise.resolve();
self.onmessage = ({ data: { id, parts, limits, size } }) => {
  queue = queue.then(async () => {
    try {
      const { result, backend } = await solve(parts, limits, size);
      self.postMessage(
        { ...result, id, size, backend },
        [...result.images.values()].map((image) => image.pixels.buffer),
      );
    } catch (error) {
      // Raise the worker error event, as a synchronous throw would.
      reportError(error);
    }
  });
};
