import { limits, pitch } from '../layout.js';

/**
 * A model provider. `input` and streamed items use the OpenAI Responses API
 * item format (message, function_call, function_call_output, reasoning). The
 * ChatGPT/Codex backend speaks the same format, so a subscription provider
 * can implement this interface unchanged.
 *
 * @typedef {object} Provider
 * @property {string} id
 * @property {string} label
 * @property {() => {signedIn: boolean, label: string}} account
 * @property {(credential: string) => Promise<void>} signIn Rejects with a readable Error.
 * @property {() => void} signOut
 * @property {() => Promise<string[]>} models Model ids, the default first.
 * @property {(model: string) => void} [chooseModel] Remembers the user's choice.
 * @property {(request: {
 *   model: string,
 *   instructions: string,
 *   input: object[],
 *   tools: object[],
 *   signal?: AbortSignal,
 * }) => AsyncIterable<{type: 'text', delta: string} | {type: 'item', item: object}>} stream
 *   Yields text deltas as they arrive and each output item once it is complete.
 *   Throws a readable Error on failure, or the AbortError when signal aborts.
 */

export const MAX_ROUNDS = 30;
const x = [pitch - limits.x, limits.x].join(' to ');
const y = [pitch - limits.y, limits.y].join(' to ');

export const instructions = `You design optical layouts on a virtual optical breadboard and build them with tools.

The board
- Coordinates are in mm: +x is right and +y is up (toward the back of the board). Every assembly bolts to an M6 hole on a ${pitch} mm grid, so base x and y are multiples of ${pitch}: x runs ${x} and y runs ${y}.
- The board holds at most 48 assemblies. An assembly is a stack of components listed bottom first; a component's index is its position in that list.
- Angles are whole degrees counterclockwise from +x and set an optic's surface normal. A laser emits along its normal. A detector or mirror must face the incoming beam. A mirror's normal bisects the reversed incoming direction and the outgoing direction: a beam travelling +y turns to +x off a mirror at -45°. A beam splitter at -45° splits a beam travelling +x into +x and +y. A detector at 180° faces a beam travelling +x.
- Beams travel parallel to the board at the laser's height. An optic acts on a beam only where the beam crosses its clear aperture.
- An optic's face can sit off its base hole: a kinematic mirror mount holds the mirror about 16 mm in front of its post. Align beams with the optic face position that read_design reports, not with the base hole.

How to work
1. Call read_design to see what is already on the board.
2. Call search_parts to find entry ids. Mounted optics come complete with a post and holder.
3. Use place_part on free holes, or mount_part to add a component to a bare hardware assembly. Use set_property for settings such as laser power, focal length or reflection.
4. Call read_design again. Follow the chief ray: each segment names the part it ends at, and stops means the beam ended there. Check incident_mW on each optic and the detector readings.
5. Fix problems with move_part, rotate_part, set_property or remove_part, then read again.

Never say a design works until read_design shows the beam reaching where it should and the detectors reading the power you expect. When a tool returns an error, follow its advice instead of repeating the call. Keep the user's existing parts unless they ask for changes.

Reply in short plain text without Markdown. Say what you built and what the readings show.`;

export const toolSpecs = (tools) =>
  Object.entries(tools).map(([name, tool]) => ({
    type: 'function',
    name,
    description: tool.description,
    parameters: tool.parameters,
    strict: false,
  }));

async function run(tools, call) {
  if (!Object.hasOwn(tools, call.name))
    return {
      ok: false,
      error: `Unknown tool ${call.name}. Available: ${Object.keys(tools).join(', ')}.`,
    };
  let args;
  try {
    args = call.arguments ? JSON.parse(call.arguments) : {};
  } catch (error) {
    return { ok: false, error: `Arguments were not valid JSON (${error.message}).` };
  }
  if (!args || typeof args !== 'object' || Array.isArray(args))
    return { ok: false, error: 'Arguments must be a JSON object.' };
  try {
    return await tools[call.name].run(args);
  } catch (error) {
    return { ok: false, error: 'The tool failed: ' + (error?.message ?? String(error)) };
  }
}

// Every function call needs an output before the next request.
function answerPending(history, error) {
  const answered = new Set(
    history.filter((i) => i.type === 'function_call_output').map((i) => i.call_id),
  );
  for (const item of history)
    if (item.type === 'function_call' && !answered.has(item.call_id))
      history.push({
        type: 'function_call_output',
        call_id: item.call_id,
        output: JSON.stringify({ ok: false, error }),
      });
}

/**
 * Runs one user turn: stream a response, run its function calls in order, and
 * repeat until a response makes no calls. Appends every item to history.
 * Never throws. Resolves to {status: 'done' | 'stopped' | 'limit' | 'error', error?}.
 * A tool event carries `before`, the layout snapshot, when the call changed the board.
 */
export async function runTurn({
  provider,
  model,
  tools,
  history,
  signal,
  onEvent = () => {},
  snapshot,
}) {
  const specs = toolSpecs(tools);
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const calls = [];
      for await (const event of provider.stream({
        model,
        instructions,
        input: history,
        tools: specs,
        signal,
      })) {
        if (event.type === 'item') {
          history.push(event.item);
          if (event.item.type === 'function_call') calls.push(event.item);
        }
        onEvent(event);
      }
      if (!calls.length) return { status: 'done' };
      for (const call of calls) {
        signal?.throwIfAborted();
        const before = tools[call.name]?.mutates ? snapshot?.() : undefined;
        const result = await run(tools, call);
        const changed = before !== undefined && snapshot() !== before;
        history.push({
          type: 'function_call_output',
          call_id: call.call_id,
          output: JSON.stringify(result),
        });
        onEvent({ type: 'tool', call, result, ...(changed && { before }) });
      }
    }
    return { status: 'limit' };
  } catch (error) {
    const stopped = signal?.aborted;
    answerPending(
      history,
      stopped ? 'Stopped by the user.' : 'Not run because the request failed.',
    );
    if (stopped) return { status: 'stopped' };
    return { status: 'error', error: error?.message ?? String(error) };
  }
}
