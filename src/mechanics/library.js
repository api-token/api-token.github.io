import { decodeModel } from './cad.js';

export const catalog = new Map();
export const library = new EventTarget();

export async function readModel(code, options = {}) {
  const entry = catalog.get(code);
  if (!entry) throw Error('Choose the models folder containing ' + code + '.');
  const { signal, maxBytes = Infinity } = options;
  let file = entry.file;
  if (!file) {
    const response = await fetch('/__optomech/model?code=' + encodeURIComponent(code), { signal });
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
  } else if (import.meta.env.DEV) {
    try {
      const response = await fetch('/__optomech/catalog');
      const entries = await response.json();
      if (!catalog.size) {
        for (const { code, title, category } of entries) catalog.set(code, { title, category });
      }
    } catch {
      // Folder selection also works without a local catalog server.
    }
  }
  if (catalog.size) notify();
}
