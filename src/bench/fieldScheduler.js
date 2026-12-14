// Run wave solves one at a time. Show every finished frame for the current
// detectors, keep only the newest waiting edit, and settle a draft preview to
// full resolution once edits pause.

// Never apply an exposure from a previous layout to a newly placed, removed or moved detector.
export const detectorKey = (parts) =>
  JSON.stringify(
    parts
      .filter((p) => p.type === 'detector')
      .map(({ id, x, y, height, angle, clearDiameter }) => [id, x, y, height, angle, clearDiameter]),
  );

export function createFieldScheduler({
  dispatch,
  onResult,
  onIdle,
  settleMs = 120,
  draftSize = 128,
  fullSize = 512,
}) {
  let nextId = 1;
  let activeJob = null;
  let queuedJob = null;
  let lastJob = null;
  let settleTimer = null;
  let currentDetectorKey = null;
  // A faster solver can run full resolution while dragging.
  let supportsFullInteractive = false;

  function start() {
    if (activeJob || !queuedJob) return;
    activeJob = queuedJob;
    queuedJob = null;
    dispatch(activeJob);
  }

  function enqueue(parts, limits, size) {
    const draft = size < fullSize;
    queuedJob = lastJob = {
      id: nextId++,
      parts,
      limits,
      size,
      draft,
      detectorKey: currentDetectorKey,
    };
    clearTimeout(settleTimer);
    settleTimer = draft ? setTimeout(settle, settleMs) : null;
    start();
  }

  function cancel() {
    clearTimeout(settleTimer);
    settleTimer = null;
    activeJob = queuedJob = lastJob = null;
  }

  function request(parts, limits, { interactive = false } = {}) {
    const key = detectorKey(parts);
    if (key === '[]') {
      cancel();
      currentDetectorKey = null;
      onIdle?.();
      return;
    }
    currentDetectorKey = key;
    enqueue(parts, limits, interactive && !supportsFullInteractive ? draftSize : fullSize);
  }

  // Solve the newest draft at full resolution now.
  function settle() {
    if (lastJob?.draft) enqueue(lastJob.parts, lastJob.limits, fullSize);
  }

  function complete(jobId, result) {
    if (activeJob?.id !== jobId) return;
    const job = activeJob;
    activeJob = null;
    if (job.detectorKey === currentDetectorKey) onResult(result, job);
    start();
  }

  function fail(jobId) {
    if (activeJob?.id !== jobId) return;
    activeJob = null;
    start();
  }

  return {
    request,
    settle,
    complete,
    fail,
    cancel,
    setFullInteractive: (flag) => (supportsFullInteractive = !!flag),
    // A job is running or waiting. A pending settle does not count.
    get pending() {
      return !!(activeJob || queuedJob);
    },
  };
}
