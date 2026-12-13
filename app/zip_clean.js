// 書き出した PowerPoint（zip）から、フォルダの項目（名前が「/」で終わる空の項目）を外す
// pptxgenjs は zip にフォルダの項目を入れる。PowerPoint だけなら開けるが、OneDrive などで共同編集すると開けないことがある
// 中身（ファイルの項目）は1バイトも変えず、並べ直して目次（central directory）を作り直すだけ。ブラウザと node の両方で動く
const u16 = (b, i) => b[i] | (b[i + 1] << 8);
const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const w16 = (b, i, v) => { b[i] = v & 255; b[i + 1] = (v >>> 8) & 255; };
const w32 = (b, i, v) => { b[i] = v & 255; b[i + 1] = (v >>> 8) & 255; b[i + 2] = (v >>> 16) & 255; b[i + 3] = (v >>> 24) & 255; };

export function dropFolderEntries(input) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  // 終わりの印（EOCD）を後ろから探す
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) if (u32(b, i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('zip の終わりの印が見つからない');
  const count = u16(b, e + 10), cdSize = u32(b, e + 12), cdOff = u32(b, e + 16);
  const entries = [];
  for (let i = cdOff, n = 0; n < count; n++) {
    if (u32(b, i) !== 0x02014b50) throw new Error('zip の目次が読めない');
    const nameLen = u16(b, i + 28), extraLen = u16(b, i + 30), commLen = u16(b, i + 32);
    const len = 46 + nameLen + extraLen + commLen;
    const name = new TextDecoder().decode(b.subarray(i + 46, i + 46 + nameLen));
    entries.push({ cd: b.subarray(i, i + len), local: u32(b, i + 42), name });
    i += len;
  }
  const folders = entries.filter((x) => x.name.endsWith('/'));
  if (!folders.length) return b;
  // 各項目の中身の範囲＝自分の位置から、次の項目の位置（なければ目次の始まり）まで。データの後ろの記述子もいっしょに写る
  const starts = entries.map((x) => x.local).concat(cdOff).sort((x, y) => x - y);
  const endOf = (off) => starts.find((s) => s > off);
  const keep = entries.filter((x) => !x.name.endsWith('/'));
  const parts = []; let pos = 0; const cds = [];
  for (const x of keep.sort((p, q) => p.local - q.local)) {
    const blk = b.subarray(x.local, endOf(x.local));
    const cd = new Uint8Array(x.cd); w32(cd, 42, pos);
    parts.push(blk); cds.push(cd); pos += blk.length;
  }
  const cdStart = pos; const cdLen = cds.reduce((a, c) => a + c.length, 0);
  const tail = new Uint8Array(b.subarray(e)); // 終わりの印（コメントを含む）
  w16(tail, 8, keep.length); w16(tail, 10, keep.length); w32(tail, 12, cdLen); w32(tail, 16, cdStart);
  const out = new Uint8Array(pos + cdLen + tail.length);
  let o = 0; for (const p of [...parts, ...cds, tail]) { out.set(p, o); o += p.length; }
  void cdSize;
  return out;
}
// pptxgenjs の pres から、フォルダの項目を外した Blob を作る（ブラウザ用）
export async function pptxBlob(pres) {
  const buf = await pres.write({ outputType: 'arraybuffer' });
  return new Blob([dropFolderEntries(new Uint8Array(buf))], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}
