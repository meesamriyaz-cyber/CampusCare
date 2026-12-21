const listeners = new Set();

export function registerOnPaymentVerified(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function emitPaymentVerified(payload) {
  for (const listener of listeners) {
    try {
      await listener(payload);
    } catch (err) {
      console.error('[Payments Bridge] Listener error:', err?.message || err);
    }
  }
}
