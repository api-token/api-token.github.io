import { parts, restoreBoard } from './layout.js';

const legacy = 'observatory:bench:v1';
const prefix = 'observatory:bench:design:';
const indexKey = 'observatory:bench:designs';
const newDesign = (name = 'My bench') => ({
  id: prefix + crypto.getRandomValues(new Uint32Array(3)).join('-'),
  name,
  modified: Date.now(),
});

function restore(text) {
  const saved = JSON.parse(text);
  if (!Array.isArray(saved) || saved.length > 48) throw new Error('Invalid bench layout.');
  for (const p of saved) {
    if (p?.type === 'laser' && !('wavelength' in p)) p.wavelength = parts.laser.wavelength;
    if (p?.type === 'mirror' && !('piston' in p)) p.piston = parts.mirror.piston;
  }
  const layout = restoreBoard(saved);
  if (saved.length && !layout.length) throw new Error('Cannot restore this layout.');
  return { layout, partial: layout.length !== saved.length };
}

export function parseLayout(text) {
  const { layout, partial } = restore(text);
  if (partial) throw new Error('Cannot import an incomplete layout.');
  return layout;
}

function readIndex(storage) {
  if (!storage) throw new Error('Local storage is unavailable.');
  const raw = storage.getItem(indexKey);
  let index;
  try {
    index = JSON.parse(raw);
  } catch {}
  const entries = new Map();
  if (Array.isArray(index?.designs)) {
    for (const entry of index.designs) {
      const { id, name, modified } = entry ?? {};
      if (typeof id !== 'string' || (id !== legacy && !id.startsWith(prefix))) continue;
      if (typeof name === 'string' && name.trim() && Number.isFinite(modified))
        entries.set(id, { id, name, modified });
    }
  }
  for (let i = 0; i < storage.length; i++) {
    const id = storage.key(i);
    if (entries.has(id)) continue;
    if (id === legacy) entries.set(id, { id, name: 'My bench', modified: Date.now() });
    else if (id?.startsWith(prefix))
      entries.set(id, { id, name: 'Recovered design ' + (entries.size + 1), modified: 0 });
  }
  const designs = [...entries.values()].sort((a, b) => b.modified - a.modified);
  return { active: index?.active, designs };
}

export function openDesigns(storage) {
  let opened;
  function select(next) {
    opened = next;
    return next.layout;
  }

  function commit(designs, entry, id, text) {
    const previous = storage.getItem(indexKey);
    storage.setItem(indexKey, JSON.stringify({ active: entry.id, designs }));
    if (!id) return;
    try {
      if (text === null) storage.removeItem(id);
      else storage.setItem(id, text);
    } catch (error) {
      if (previous === null) storage.removeItem(indexKey);
      else storage.setItem(indexKey, previous);
      throw error;
    }
  }

  function readable(designs) {
    for (const entry of designs) {
      const text = storage.getItem(entry.id);
      try {
        return { entry, text, ...restore(text) };
      } catch {}
    }
  }

  function load() {
    try {
      storage ??= localStorage;
      const { active, designs } = readIndex(storage);
      const next = readable([...designs].sort((a, b) => (b.id === active) - (a.id === active)));
      if (next) {
        if (next.entry.id !== active) {
          try {
            commit(designs, next.entry);
          } catch {}
        }
        return select(next);
      }
      return write(newDesign(designs.length ? 'New design' : 'My bench'), []);
    } catch {
      return select({ entry: newDesign(), text: null, layout: [] });
    }
  }

  function write(entry, layout) {
    const { designs } = readIndex(storage);
    const text = JSON.stringify(layout);
    const others = designs.filter((d) => d.id !== entry.id);
    commit([entry, ...others], entry, entry.id, text);
    return select({ entry, text, layout });
  }

  function checked() {
    const { entry, text } = opened;
    if (!storage) throw new Error('Local storage is unavailable.');
    if (storage.getItem(entry.id) !== text)
      throw new Error('This design changed in another tab. Export your changes before reloading.');
    return entry;
  }

  return {
    initialLayout: load(),
    get current() {
      return opened.entry;
    },
    list() {
      try {
        return readIndex(storage).designs;
      } catch {
        return [opened.entry];
      }
    },
    open(id) {
      const { designs } = readIndex(storage);
      const next = readable(designs.filter((d) => d.id === id));
      if (!next) throw new Error('This design could not be read. Its data is unchanged.');
      commit(designs, next.entry);
      return select(next);
    },
    save(layout) {
      const entry = checked();
      write(
        opened.partial
          ? newDesign(entry.name + ' (recovered)')
          : { ...entry, modified: Date.now() },
        layout,
      );
    },
    create(name, layout = []) {
      return write(newDesign(name), layout);
    },
    rename(name) {
      const { designs } = readIndex(storage);
      const entry = { ...checked(), name, modified: Date.now() };
      commit([entry, ...designs.filter((d) => d.id !== entry.id)], entry);
      opened.entry = entry;
    },
    remove() {
      const { id } = checked();
      const designs = readIndex(storage).designs.filter((d) => d.id !== id);
      const next = readable(designs);
      if (!next) return write({ id, name: 'My bench', modified: Date.now() }, []);
      commit(designs, next.entry, id, null);
      return select(next);
    },
  };
}
