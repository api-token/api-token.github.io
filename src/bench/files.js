import { parseLayout } from './designs.js';
import './files.css';

const $ = (id) => document.getElementById(id);

export function createFileMenu(designs, getLayout, switchDesign) {
  const file = $('benchFile');
  const menu = $('fileMenu');
  const dialog = $('designDialog');
  const form = dialog.querySelector('form');
  const input = $('designInput');
  const list = $('designList');
  const confirm = $('confirmDesign');
  const note = $('designNote');
  let saveError = '';

  function updateTitle() {
    $('designName').textContent = (saveError ? 'Unsaved · ' : '') + designs.current.name;
    file.title = $('designName').textContent;
    file.classList.toggle('unsaved', !!saveError);
  }

  function save() {
    try {
      designs.save(getLayout());
      saveError = '';
    } catch (error) {
      saveError =
        error instanceof DOMException
          ? 'Could not save locally. Export JSON to keep your changes.'
          : error.message;
      $('hint').textContent = saveError;
    }
    updateTitle();
  }

  function run(action) {
    if (saveError) save();
    if (saveError) {
      note.textContent = saveError;
      return;
    }
    let next;
    try {
      next = action();
    } catch (error) {
      note.textContent =
        error instanceof DOMException
          ? 'Could not save locally. Check browser permissions and available space.'
          : error.message;
      return;
    }
    dialog.close();
    if (next) switchDesign(next);
    updateTitle();
  }

  menu.onbeforetoggle = (event) => {
    if (event.newState === 'open') {
      const rect = file.getBoundingClientRect();
      menu.style.left = rect.left + 'px';
      menu.style.top = rect.bottom + 4 + 'px';
    }
  };
  menu.onclick = (event) => {
    if (event.target.closest('button')) menu.hidePopover();
  };
  $('cancelDesign').onclick = () => dialog.close();

  function show(label, submit, action, name) {
    $('designTitle').textContent = label;
    list.replaceChildren();
    input.hidden = input.disabled = name === undefined;
    input.value = (name ?? '').slice(0, input.maxLength);
    confirm.hidden = !submit;
    confirm.textContent = submit;
    note.textContent = '';
    form.onsubmit = (event) => {
      event.preventDefault();
      if (action) run(() => action(input.value.trim()));
    };
    dialog.showModal();
    if (!input.hidden) {
      input.focus();
      input.select();
    }
  }

  $('newDesign').onclick = () => show('New design', 'Create', (name) => designs.create(name), '');
  $('renameDesign').onclick = () =>
    show('Rename design', 'Rename', (name) => designs.rename(name), designs.current.name);
  $('duplicateDesign').onclick = () =>
    show(
      'Duplicate design',
      'Duplicate',
      (name) => designs.create(name, getLayout()),
      designs.current.name.slice(0, input.maxLength - 5) + ' copy',
    );
  $('deleteDesign').onclick = () => {
    show('Delete design?', 'Delete', () => designs.remove());
    note.textContent =
      'Delete “' + designs.current.name + '” from this browser? This cannot be undone.';
  };
  $('openDesign').onclick = () => {
    show('Open design', '');
    note.textContent = 'Saved in this browser. Switching designs clears Undo.';
    for (const { id, name, modified } of designs.list()) {
      const row = document.createElement('button');
      row.type = 'button';
      row.disabled = id === designs.current.id;
      row.textContent = name + (row.disabled ? ' · Current' : '');
      const time = document.createElement('small');
      time.textContent = modified ? new Date(modified).toLocaleString() : 'Modified date unknown';
      row.append(time);
      row.onclick = () => run(() => designs.open(id));
      list.append(row);
    }
  };

  $('exportDesign').onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(getLayout())], { type: 'application/json' }),
    );
    link.download = designs.current.name + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  const upload = $('designFile');
  $('importDesign').onclick = () => upload.click();
  upload.onchange = async () => {
    const [source] = upload.files;
    upload.value = '';
    if (!source) return;
    try {
      if (source.size > 1024 * 1024) throw new Error();
      const layout = parseLayout(await source.text());
      show(
        'Import design',
        'Import',
        (name) => designs.create(name, layout),
        source.name.replace(/\.json$/i, ''),
      );
    } catch {
      $('hint').textContent = 'Could not import this file. Choose a valid bench layout JSON file.';
    }
  };

  updateTitle();
  return { save, active: () => dialog.open || menu.matches(':popover-open') };
}
