import './chat.css';
import { MAX_ROUNDS, runTurn } from './agent.js';
import { createOpenAIProvider } from './openai.js';

const $ = (id) => document.getElementById(id);
const UNDO_HINT = 'Undo, or Ctrl+Z on the board, steps back one AI edit at a time.';
const USAGE_KEYS = ['requests', 'input', 'cached', 'output', 'reasoning', 'total'];
const count = (n) => n.toLocaleString('en-US');
const usageText = (u) =>
  `${count(u.requests)} ${u.requests === 1 ? 'request' : 'requests'} · ${count(u.input)} in` +
  (u.cached ? ` (${count(u.cached)} cached)` : '') +
  ` · ${count(u.output)} out`;

function element(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'role' || key.startsWith('aria-')) node.setAttribute(key, value);
    else node[key] = value;
  }
  node.append(...children);
  return node;
}

// Inspector and AI designer share #panel. The tab sets data-tab on it.
function panelTabs() {
  const panel = $('panel');
  const list = $('panelTabs');
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  function choose(tab, focus) {
    for (const t of tabs) {
      t.setAttribute('aria-selected', t === tab);
      t.tabIndex = t === tab ? 0 : -1;
    }
    panel.dataset.tab = tab.dataset.tab;
    if (focus) tab.focus();
  }
  list.onclick = (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (tab) choose(tab);
  };
  list.onkeydown = (e) => {
    const i = tabs.indexOf(document.activeElement);
    const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (i < 0 || next === undefined) return;
    // The board uses arrow keys to move the selected part.
    e.preventDefault();
    e.stopPropagation();
    choose(tabs[(next + tabs.length) % tabs.length], true);
  };
}

/**
 * Mounts the AI designer tab. board is the editor's port: layout(), apply(layout, selectId)
 * and readings(). tools is the registry from createDesignTools.
 */
export function mountDesigner(board, tools, provider = createOpenAIProvider()) {
  panelTabs();
  const root = $('designer');
  const history = [];
  let running = null;

  function signedOut() {
    const key = element('input', {
      id: 'aiKey',
      type: 'password',
      autocomplete: 'off',
      spellcheck: false,
      placeholder: 'sk-…',
      required: true,
    });
    const save = element('button', { type: 'submit', textContent: 'Save key' });
    const problem = element('p', { className: 'aiError', role: 'alert', hidden: true });
    const form = element(
      'form',
      { className: 'aiKeyForm' },
      element('label', { htmlFor: 'aiKey', textContent: 'Use your own OpenAI API key' }),
      element('div', { className: 'aiKeyRow' }, key, save),
      element(
        'p',
        { className: 'detail' },
        'The key stays in this browser’s localStorage and is sent only to api.openai.com. ',
        element('a', {
          href: 'https://platform.openai.com/api-keys',
          target: '_blank',
          rel: 'noopener',
          textContent: 'Create a key',
        }),
      ),
      problem,
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      save.disabled = key.disabled = true;
      save.textContent = 'Checking…';
      problem.hidden = true;
      try {
        await provider.signIn(key.value);
        render();
      } catch (err) {
        save.disabled = key.disabled = false;
        save.textContent = 'Save key';
        problem.textContent = err.message;
        problem.hidden = false;
        key.focus();
      }
    };
    root.replaceChildren(
      element(
        'div',
        { className: 'aiCard' },
        element('h2', { textContent: 'AI designer' }),
        element('p', {
          textContent:
            'Describe an optical setup and the assistant builds it on this board. It searches the parts catalog, places and mounts parts, then checks the beam path and detector readings. Its edits go into Undo like yours.',
        }),
        element('button', {
          className: 'aiChatGPT',
          type: 'button',
          disabled: true,
          textContent: 'Sign in with ChatGPT',
        }),
        element('p', {
          className: 'detail',
          textContent: 'Coming later. OpenAI only lets hosted sites use ChatGPT plans after approval.',
        }),
        form,
      ),
    );
  }

  function signedIn() {
    const model = element('select', { 'aria-label': 'AI model', disabled: true });
    model.add(new Option('Loading models…', ''));
    const forget = element('button', { type: 'button', textContent: 'Forget key' });
    const log = element('div', { className: 'aiLog', role: 'log' });
    const sessionUsage = Object.fromEntries(USAGE_KEYS.map((key) => [key, 0]));
    const input = element('textarea', {
      rows: 2,
      placeholder: 'Describe a setup…',
      'aria-label': 'Message the AI designer',
    });
    const send = element('button', { type: 'submit', textContent: 'Send' });
    const compose = element(
      'form',
      { className: 'aiCompose' },
      input,
      send,
      element('p', { className: 'detail aiUndoHint', textContent: UNDO_HINT }),
    );
    root.replaceChildren(
      element(
        'div',
        { className: 'aiHead' },
        element('span', { className: 'aiAccount', textContent: provider.account().label }),
        model,
        forget,
      ),
      log,
      compose,
    );

    const atEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    function add(node) {
      const follow = atEnd();
      log.querySelector('.aiEmpty')?.remove();
      log.append(node);
      if (follow) log.scrollTop = log.scrollHeight;
      return node;
    }
    function problem(message, retry) {
      const again = element('button', { type: 'button', textContent: 'Retry' });
      const row = add(
        element(
          'div',
          { className: 'aiError', role: 'alert' },
          element('span', { textContent: message }),
          again,
        ),
      );
      again.onclick = () => {
        row.remove();
        retry();
      };
    }
    function note(text) {
      add(element('p', { className: 'aiNote', textContent: text }));
    }
    function bubble() {
      const node = add(element('div', { className: 'aiMsg assistant' }));
      let text = '';
      return {
        text: () => text,
        add(delta) {
          const follow = atEnd();
          text += delta;
          node.replaceChildren(
            ...text
              .split(/\n{2,}/)
              .filter((part) => part.trim())
              .map((part) => element('p', { textContent: part.trim() })),
          );
          if (follow) log.scrollTop = log.scrollHeight;
        },
      };
    }
    function toolRow({ call, result, before }) {
      const raw = (label, value) =>
        element('pre', { textContent: label + '\n' + JSON.stringify(value, null, 2) });
      let args = call.arguments;
      try {
        args = JSON.parse(call.arguments);
      } catch {}
      const row = add(
        element(
          'div',
          { className: 'aiTool' + (result.ok ? '' : ' failed') },
          element(
            'details',
            {},
            element(
              'summary',
              {},
              element('code', { textContent: call.name }),
              ' ',
              element('span', { textContent: result.ok ? result.summary : result.error }),
            ),
            raw('Arguments', args),
            raw('Result', result),
          ),
        ),
      );
      if (!before) return;
      const restore = element('button', {
        type: 'button',
        className: 'aiRestore',
        textContent: 'Restore',
        title: 'Return the board to how it was before this step. You can undo this too.',
      });
      restore.onclick = () => {
        if (!board.apply(JSON.parse(before), null))
          note('Could not restore that layout on the current board.');
      };
      row.append(restore);
    }

    async function turn() {
      running = new AbortController();
      send.textContent = 'Stop';
      model.disabled = forget.disabled = true;
      let reply = null;
      const result = await runTurn({
        provider,
        model: model.value,
        tools,
        history,
        signal: running.signal,
        snapshot: () => JSON.stringify(board.layout()),
        onEvent(event) {
          if (event.type === 'text') (reply ??= bubble()).add(event.delta);
          else if (event.type === 'tool') {
            reply = null;
            toolRow(event);
          } else if (event.item?.type === 'message') {
            const text = event.item.content?.map((c) => c.text ?? c.refusal ?? '').join('');
            if (!reply && text) bubble().add(text);
            reply = null;
          }
        },
      });
      running = null;
      send.textContent = 'Send';
      model.disabled = forget.disabled = false;
      if (result.usage) {
        for (const key of USAGE_KEYS) sessionUsage[key] += result.usage[key];
        add(
          element('p', {
            className: 'aiUsage',
            textContent: usageText(result.usage),
            title: 'This session: ' + usageText(sessionUsage),
          }),
        );
        console.info('[AI designer]', {
          model: model.value,
          turn: result.usage,
          session: { ...sessionUsage },
        });
      }
      if (result.status === 'error') problem(result.error, turn);
      else if (result.status === 'stopped') note('Stopped.');
      else if (result.status === 'limit')
        note(`Paused after ${MAX_ROUNDS} tool rounds. Send a message to continue.`);
    }

    function loadModels() {
      provider.models().then(
        (ids) => {
          model.replaceChildren(...ids.map((id) => new Option(id, id)));
          model.disabled = !ids.length;
          if (!ids.length) problem('This key has no models that can use tools.', loadModels);
        },
        (err) => {
          model.replaceChildren(new Option('No models', ''));
          problem(err.message, loadModels);
        },
      );
    }
    model.onchange = () => provider.chooseModel?.(model.value);
    forget.onclick = () => {
      running?.abort();
      history.length = 0;
      provider.signOut();
      render();
    };
    input.onkeydown = (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      e.preventDefault();
      if (!running) compose.requestSubmit();
    };
    compose.onsubmit = (e) => {
      e.preventDefault();
      if (running) return running.abort();
      const text = input.value.trim();
      if (!text || !model.value) return;
      input.value = '';
      add(element('div', { className: 'aiMsg user', textContent: text }));
      history.push({ type: 'message', role: 'user', content: [{ type: 'input_text', text }] });
      turn();
    };

    log.append(
      element('p', {
        className: 'aiNote aiEmpty',
        textContent:
          'Describe a setup, for example “Send a laser through a 50:50 splitter to two detectors.” ' +
          UNDO_HINT,
      }),
    );
    loadModels();
  }

  function render() {
    if (provider.account().signedIn) signedIn();
    else signedOut();
  }
  render();
}
