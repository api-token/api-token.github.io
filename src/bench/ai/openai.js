// Bring-your-own-key provider. The key stays in this browser and is sent only
// to api.openai.com.
const API = 'https://api.openai.com/v1';
const KEY = 'observatory:ai:openai:key';
const MODEL = 'observatory:ai:openai:model';

function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function settings(storage) {
  return {
    get(key) {
      try {
        return storage?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        storage?.setItem(key, value);
      } catch {}
    },
    remove(key) {
      try {
        storage?.removeItem(key);
      } catch {}
    },
  };
}

async function* chunks(body) {
  if (!body?.getReader) return yield* body;
  const reader = body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      yield value;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}

/** Parses a server-sent event stream into {event, data} messages. */
export async function* parseSSE(body) {
  const decoder = new TextDecoder();
  let buffer = '';
  let event = '';
  let data = [];
  function* line(text) {
    if (text.endsWith('\r')) text = text.slice(0, -1);
    if (!text) {
      if (data.length) yield { event: event || 'message', data: data.join('\n') };
      event = '';
      data = [];
      return;
    }
    if (text.startsWith(':')) return;
    const colon = text.indexOf(':');
    const field = colon < 0 ? text : text.slice(0, colon);
    let value = colon < 0 ? '' : text.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
  }
  for await (const chunk of chunks(body)) {
    buffer += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const text of lines) yield* line(text);
  }
  buffer += decoder.decode();
  if (buffer) yield* line(buffer);
  yield* line('');
}

const tokenUsage = (usage) => ({
  input: usage.input_tokens ?? 0,
  cached: usage.input_tokens_details?.cached_tokens ?? 0,
  output: usage.output_tokens ?? 0,
  reasoning: usage.output_tokens_details?.reasoning_tokens ?? 0,
  total: usage.total_tokens ?? (usage.input_tokens ?? 0) + (usage.output_tokens ?? 0),
});

/** Turns a Responses API event stream into provider events. Throws on a failed response. */
export async function* responseEvents(body) {
  for await (const { event, data } of parseSSE(body)) {
    if (data === '[DONE]') return;
    let payload;
    try {
      payload = JSON.parse(data);
    } catch {
      continue;
    }
    const type = payload.type ?? event;
    if (type === 'response.output_text.delta') yield { type: 'text', delta: payload.delta };
    else if (type === 'response.output_item.done') yield { type: 'item', item: payload.item };
    else if (type === 'response.completed' && payload.response?.usage)
      yield { type: 'usage', usage: tokenUsage(payload.response.usage) };
    else if (type === 'error')
      throw new Error(
        'OpenAI error: ' + (payload.message ?? payload.error?.message ?? 'unknown error'),
      );
    else if (type === 'response.failed')
      throw new Error(
        'The response failed: ' + (payload.response?.error?.message ?? 'unknown error'),
      );
    else if (type === 'response.incomplete')
      throw new Error(
        'The response stopped early (' +
          (payload.response?.incomplete_details?.reason ?? 'unknown reason') +
          ').',
      );
  }
}

async function failure(response) {
  let detail = '';
  try {
    detail = (await response.json())?.error?.message ?? '';
  } catch {}
  const message =
    response.status === 401
      ? 'OpenAI rejected this API key (401). Check it, or forget it and enter another.'
      : response.status === 429
        ? 'OpenAI rate limit or quota reached (429). Wait a moment, or check your plan and billing.'
        : `OpenAI returned an error (${response.status}).`;
  const error = new Error(detail && response.status !== 401 ? message + ' ' + detail : message);
  error.status = response.status;
  return error;
}

// Text models that take function tools in the Responses API.
const usable = (id) =>
  /^(gpt-|o\d|codex)/.test(id) &&
  !/^gpt-3|audio|realtime|transcribe|tts|image|search|embedding|instruct|moderation|computer-use|deep-research/.test(
    id,
  );
const version = (id) => Number(/^gpt-(\d+(?:\.\d+)?)$/.exec(id)?.[1] ?? -1);

// Stateless requests send items back in full, so drop server ids and states.
function clean({ id, status, ...item }) {
  if (item.type === 'message' && Array.isArray(item.content))
    item.content = item.content.map((c) =>
      c.type === 'output_text' ? { type: c.type, text: c.text } : c,
    );
  return item;
}

/** @returns {import('./agent.js').Provider} */
export function createOpenAIProvider({
  fetch = (...args) => globalThis.fetch(...args),
  storage = browserStorage(),
} = {}) {
  const saved = settings(storage);
  let key = saved.get(KEY);
  let listed = null;
  let cacheKey = null;

  async function request(path, init = {}, token = key) {
    let response;
    try {
      response = await fetch(API + path, {
        ...init,
        headers: {
          Authorization: 'Bearer ' + token,
          ...(init.body && { 'Content-Type': 'application/json' }),
        },
      });
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      throw new Error('Could not reach api.openai.com. Check your connection and try again.');
    }
    if (!response.ok) throw await failure(response);
    return response;
  }
  async function list(token) {
    const { data } = await (await request('/models', {}, token)).json();
    return (data ?? []).map((m) => m.id).filter(usable);
  }

  return {
    id: 'openai',
    label: 'OpenAI API key',
    account: () => ({ signedIn: !!key, label: key ? 'OpenAI key …' + key.slice(-4) : '' }),
    async signIn(credential) {
      const token = String(credential ?? '').trim();
      if (!token) throw new Error('Paste an OpenAI API key.');
      listed = await list(token);
      key = token;
      saved.set(KEY, token);
    },
    signOut() {
      key = listed = cacheKey = null;
      saved.remove(KEY);
    },
    async models() {
      listed ??= await list(key);
      const ids = [...listed].sort();
      const choice = saved.get(MODEL);
      const preferred = ids.includes(choice)
        ? choice
        : ids.reduce((best, id) => (version(id) > version(best) ? id : best), ids[0]);
      return preferred ? [preferred, ...ids.filter((id) => id !== preferred)] : ids;
    },
    chooseModel: (model) => saved.set(MODEL, model),
    async *stream({ model, instructions, input, tools, signal }) {
      cacheKey ??= 'observatory-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
      const response = await request('/responses', {
        method: 'POST',
        signal,
        body: JSON.stringify({
          model,
          instructions,
          input: input.map(clean),
          tools,
          stream: true,
          store: false,
          prompt_cache_key: cacheKey,
          // Older chat models have no reasoning to carry between requests.
          ...(!/^gpt-4/.test(model) && { include: ['reasoning.encrypted_content'] }),
        }),
      });
      yield* responseEvents(response.body);
    },
  };
}
