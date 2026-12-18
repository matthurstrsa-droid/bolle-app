// Queue timer state, kept drift-proof against sleep/backgrounding by storing
// only the start timestamp and always deriving elapsed time from it, rather
// than running a counting interval (the original app's queue timer broke
// exactly this way).

const QUEUE_KEY = "fb_active_queue";

export function getActiveQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function startQueue(bakeryId, bakeryName) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify({ bakeryId, bakeryName, startedAt: Date.now() }));
}

export function clearQueue() {
  localStorage.removeItem(QUEUE_KEY);
}

export function elapsedMinutes(queue) {
  return Math.max(0, Math.round((Date.now() - queue.startedAt) / 60000));
}
