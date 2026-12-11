// Per-process cache for read-only analytic responses. Imports are separate processes;
// their changes become visible after this short TTL, or immediately with no-cache.
export function createResponseCache({ ttlMs = 0, maxEntries = 128, maxBytes = 16 * 1024 * 1024, now = Date.now } = {}) {
  const entries = new Map();
  let bytes = 0;
  function remove(key) {
    const entry = entries.get(key);
    if (entry) { bytes -= entry.bytes; entries.delete(key); }
  }
  return {
    get(key) {
      if (ttlMs <= 0) return null;
      const entry = entries.get(key);
      if (!entry) return null;
      if (entry.expiresAt <= now()) { remove(key); return null; }
      entries.delete(key); entries.set(key, entry);
      return { body: entry.body, ageMs: Math.max(0, now() - entry.createdAt) };
    },
    set(key, body) {
      if (ttlMs <= 0 || maxEntries <= 0) return;
      const size = Buffer.byteLength(JSON.stringify(body));
      if (size > maxBytes) return;
      remove(key);
      while (entries.size >= maxEntries || bytes + size > maxBytes) remove(entries.keys().next().value);
      const createdAt = now();
      entries.set(key, { body, bytes: size, createdAt, expiresAt: createdAt + ttlMs });
      bytes += size;
    },
  };
}
