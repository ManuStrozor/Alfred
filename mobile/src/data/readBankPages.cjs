// Transport-agnostic read-only pagination, shared with the server-side adapter.
// Only a completed statement is returned. A rejected page discards this local buffer.
async function readBankPages(fetchPage, normalize, keyOf, equal) {
  const rows = new Map(), seen = new Set();
  let key = null;
  for (let i=0; i<100; i++) {
    const data = await fetchPage(key);
    if (!Array.isArray(data.transactions)) throw Error('Page d’opérations invalide');
    for (const raw of data.transactions) {
      const row = normalize(raw); if (!row) continue;
      const id = keyOf(row);
      if (rows.has(id) && !equal(rows.get(id),row)) throw Error('Référence dupliquée incompatible');
      rows.set(id,row);
      if (rows.size>10000) throw Error('Relevé trop volumineux');
    }
    key = data.continuation_key;
    if (!key) return [...rows.values()];
    if (typeof key!=='string' || key.length>4096 || seen.has(key)) throw Error('Pagination invalide');
    seen.add(key);
  }
  throw Error('Trop de pages ; dernier relevé conservé');
}
module.exports = {readBankPages};
