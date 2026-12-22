// 記録の下書き：電波が切れても、写真・録音・メモが消えないように、この端末の中（IndexedDB）に残す
// 送れたら消す。ログイン番号ごとに分けて持つ（同じ端末で別の学生が開いても混ざらない）
// 見られるのはこの端末のこのブラウザだけ。サーバーには送らない
const DB = 'cb-student', ST = 'draft';
function open() {
  return new Promise((ok, ng) => {
    if (!('indexedDB' in globalThis)) { ng(new Error('この端末では下書きを残せません')); return; }
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ng(r.error);
  });
}
async function run(mode, fn) {
  const db = await open();
  return new Promise((ok, ng) => {
    const t = db.transaction(ST, mode); const req = fn(t.objectStore(ST));
    t.oncomplete = () => { db.close(); ok(req?.result); };
    t.onerror = () => { db.close(); ng(t.error); };
    t.onabort = () => { db.close(); ng(t.error); };
  });
}
export const saveDraft = (key, v) => run('readwrite', (s) => s.put(v, key)).catch(() => false);
export const loadDraft = (key) => run('readonly', (s) => s.get(key)).catch(() => null);
export const clearDraft = (key) => run('readwrite', (s) => s.delete(key)).catch(() => false);
// 中身があるか（空の下書きは残さない）
export const draftHasContent = (R) => !!(R && ((R.text || '').trim() || (R.resp || '').trim() || (R.store || '').trim() || R.files?.length || R.result?.blob?.size || R.audio?.blob?.size
  || Object.values(R.m || {}).some((v) => (typeof v === 'object' ? Object.values(v || {}).some(Boolean) : !!v))));
