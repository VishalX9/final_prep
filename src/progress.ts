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
  await send(id, key, raw);
}
async function send(id: string, key: string, raw: string) {
  const r = await fetch("/api/progress", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Prepp-User": id },
    body: raw,
  });
  if (!r.ok) throw Error("Sync failed");
  const result = await r.json();
  try {
    if (result.unchanged)
      localStorage.setItem(
        "prepp-conflict:" + id + ":" + JSON.parse(raw).stamp,
        raw,
      );
    if (localStorage.getItem(key) === raw) localStorage.removeItem(key);
  } catch {
    /* Browser storage may be unavailable. */
  }
  if (result.unchanged) throw Error("Newer edit already saved");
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
  for (const [key, raw] of entries) await send(id, key, raw);
}
