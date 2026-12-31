// 文字の資料（文字起こし）を、文字だけにする（v52）。txt・md・vtt・srt・Word（docx）。ブラウザと node の両方で動く
const u16 = (b, i) => b[i] | (b[i + 1] << 8), u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const MAX_XML = 20_000_000;
/** 文字コードを見分けて読む（UTF-8 → だめなら Shift_JIS） */
export function decodeText(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('shift_jis').decode(b); }
}
/** 字幕の形（vtt・srt）から、時刻と番号を外す */
export function stripTimes(t) {
  const out = [];
  for (const l of t.replace(/\r/g, '').split('\n')) {
    const s = l.replace(/<[^>]+>/g, '').trim();
    if (!s || /^WEBVTT/.test(s) || /^\d+$/.test(s) || /-->/.test(s)) continue;
    if (out[out.length - 1] !== s) out.push(s);
  }
  return out.join('\n');
}
/** docx（zip）から本文の文字だけを取り出す */
export async function docxText(b) {
  let e = -1; for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('Word のファイルとして読めない');
  for (let i = u32(b, e + 16), n = u16(b, e + 10); n > 0 && u32(b, i) === 0x02014b50; n--) {
    const nl = u16(b, i + 28), name = new TextDecoder().decode(b.subarray(i + 46, i + 46 + nl));
    if (name === 'word/document.xml') {
      const size = u32(b, i + 20), at = u32(b, i + 42), from = at + 30 + u16(b, at + 26) + u16(b, at + 28), raw = b.subarray(from, from + size);
      if (u32(b, i + 24) > MAX_XML) throw new Error('Word のファイルが大きすぎる');
      const xml = u16(b, i + 10) === 0 ? new TextDecoder().decode(raw) : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      return xml.replace(/<w:del\b[\s\S]*?<\/w:del>/g, '').replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();
    }
    i += 46 + nl + u16(b, i + 30) + u16(b, i + 32);
  }
  throw new Error('Word のファイルに本文が見つからない');
}
export const LIMIT = { image: 8, pdf: 3, text: 3, pdfBytes: 8_000_000, chars: 60_000 };
/** ファイルの種類：image・pdf・text・docx。読めないものは、どうすればよいかを返す */
export function kindOf(name, type = '') {
  const x = String(name).toLowerCase().split('.').pop();
  if (/^image\//.test(type) || /^(jpe?g|png|webp|heic|heif|gif)$/.test(x)) return { kind: 'image' };
  if (type === 'application/pdf' || x === 'pdf') return { kind: 'pdf' };
  if (x === 'docx') return { kind: 'docx' };
  if (/^(txt|md|vtt|srt|csv)$/.test(x) || /^text\//.test(type)) return { kind: 'text' };
  if (/^(audio|video)\//.test(type) || /^(m4a|mp3|wav|mp4|mov)$/.test(x)) return { ng: '録音・録画はそのままでは読めない。文字起こしにしてから入れる' };
  if (/^(doc|xlsx?|pptx?|pages|numbers)$/.test(x)) return { ng: 'この形は読めない。PDF にしてから入れる' };
  return { ng: '読めない種類のファイル' };
}
export async function textOf(bytes, name, kind) {
  if (kind === 'docx') return docxText(bytes);
  const t = decodeText(bytes); return /\.(vtt|srt)$/i.test(name) ? stripTimes(t) : t.trim();
}
