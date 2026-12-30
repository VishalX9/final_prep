// Per-account outbox. Acknowledging an old request never removes a newer edit.
type Change = { key: string; value: boolean; stamp: string };
const prefix = (id: string) => "prepp-outbox:" + id + ":";
export async function persist(id: string, change: Change) {
  const key = prefix(id) + change.key;
  const raw = JSON.stringify(change);
  try {
    localStorage.setItem(key, raw);
  } catch {
    /* Still try the network. */
  }
  if (!(await send(id, key, raw))) throw Error("Edit rejected");
}
async function send(id: string, key: string, raw: string) {
  const r = await fetch("/api/progress", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Prepp-User": id },
    body: raw,
  });
  // Preserve rejected edits separately so one retired item cannot stall the queue.
  // Auth failures, timeouts and server errors must remain retryable.
  if (!r.ok && ![400, 403, 404, 409, 413].includes(r.status))
    throw Error("Sync failed");
  const conflict = !r.ok || Boolean((await r.json()).unchanged);
  try {
    if (conflict)
      localStorage.setItem(
        "prepp-conflict:" +
          id +
          ":" +
          key.slice(prefix(id).length) +
          ":" +
          Date.now(),
        raw,
      );
    if (localStorage.getItem(key) === raw) localStorage.removeItem(key);
  } catch {
    /* Browser storage may be unavailable. */
  }
  return !conflict;
}
export async function flush(id: string) {
  let entries: [string, string][];
  try {
    entries = Object.entries(localStorage).filter(([key]) =>
      key.startsWith(prefix(id)),
    );
  } catch {
    return;
  }
  let rejected = false;
  for (const [key, raw] of entries) {
    if (!(await send(id, key, raw))) rejected = true;
  }
  return rejected;
}
