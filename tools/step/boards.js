// Optional local display cache. The full STEP-derived mesh stays untouched.
import { readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { compactBoard, nexusGrid } from '../../src/mechanics/nexus.js';

const dir = process.argv[2];
if (!dir) throw Error('Pass the directory containing the converted .optomech files.');
for (const name of readdirSync(dir)) {
  if (!/^B\d{4,5}[LTUN]\.optomech$/.test(name)) continue;
  const file = join(dir, name);
  const data = gunzipSync(readFileSync(file), { maxOutputLength: 288 * 1024 * 1024 });
  const start = data.indexOf(10) + 1;
  const info = JSON.parse(data.subarray(0, start));
  const grid = nexusGrid(info);
  if (!grid || info.proceduralGrid) continue;
  data.copyWithin(0, start);
  const input = new Float32Array(data.buffer, data.byteOffset, (data.length - start) / 4);
  const output = compactBoard(input, grid);
  if (!output) throw Error('Unrecognized mesh layout in ' + name);
  const header = Buffer.from(JSON.stringify({ ...info, proceduralGrid: true }) + '\n');
  const cache = file + '.display';
  writeFileSync(cache + '.tmp', gzipSync(Buffer.concat([header, Buffer.from(output.buffer)])), {
    flag: 'wx',
  });
  renameSync(cache + '.tmp', cache);
  console.log(info.code, input.length / 9, '→', output.length / 9);
}
