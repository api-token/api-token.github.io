import { decodeModel } from './cad.js';

const hostedCatalog = 'https://models.apitoken.dev/v1/catalog.json';
export const catalog = new Map();
export const library = new EventTarget();

export async function readModel(code, options = {}) {
  const entry = catalog.get(code);
  if (!entry) throw Error('Choose the models folder containing ' + code + '.');
  const { signal, maxBytes = Infinity } = options;
  let file = entry.file;
  if (!file) {
    if (entry.bytes > maxBytes) return null;
    const url = entry.url ?? '/__optomech/model?code=' + encodeURIComponent(code);
    const response = await fetch(url, { signal });
    if (!response.ok) throw Error('Could not load ' + code + '.');
    if (Number(response.headers.get('content-length')) > maxBytes) {
      await response.body?.cancel();
      return null;
    }
    file = await response.blob();
  }
  if (file.size > maxBytes) return null;
  signal?.throwIfAborted();
  const model = await decodeModel(file, options);
  if (model.info.code !== code) throw Error('Mismatched part number for ' + code + '.');
  return model;
}

export async function connectLibrary() {
  const picker = document.getElementById('localCad');
  const notify = () => library.dispatchEvent(new Event('change'));
  picker.onchange = () => {
    const entries = new Map();
    for (const file of picker.files) {
      if (!file.name.endsWith('.optomech')) continue;
      try {
        entries.set(decodeURIComponent(file.name.slice(0, -9)), { file });
      } catch {}
    }
    picker.value = '';
    if (entries.size) {
      catalog.clear();
      for (const [code, entry] of entries) catalog.set(code, entry);
      notify();
    } else library.dispatchEvent(new Event('empty'));
  };

  const pack = document.getElementById('local-models');
  if (pack) {
    for (const [code, bytes] of Object.entries(JSON.parse(pack.textContent))) {
      const file = new Blob([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))]);
      catalog.set(code, { file });
    }
  } else {
    const local = import.meta.env?.DEV;
    try {
      const response = await fetch(local ? '/__optomech/catalog' : hostedCatalog);
      if (!response.ok) throw Error('Catalog request failed: ' + response.status);
      const entries = await response.json();
      // A folder chosen while the request was in flight takes priority.
      if (catalog.size) return;
      const models = new Map();
      for (const { code, title, category, url, bytes } of entries) {
        if (local) models.set(code, { title, category });
        else {
          // The catalog already escapes filenames, including literal %2F in metric SKUs.
          if (typeof url !== 'string' || !/^[\w%.~-]+\.optomech$/.test(url))
            throw Error('Invalid catalog filename.');
          models.set(code, { title, category, bytes, url: new URL(url, hostedCatalog).href });
        }
      }
      for (const [code, entry] of models) catalog.set(code, entry);
    } catch (error) {
      console.warn('Using built-in illustrations. Could not load the parts catalog.', error);
      return;
    }
  }
  if (catalog.size) notify();
}
