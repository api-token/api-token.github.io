import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';

import { optomech } from './tools/optomech.js';

export default defineConfig(({ mode }) => {
  const { THORLABS_MODELS } = loadEnv(mode, process.cwd(), 'THORLABS_');
  return {
    plugins: [optomech(THORLABS_MODELS ? path.resolve(THORLABS_MODELS) : '')],
  };
});
