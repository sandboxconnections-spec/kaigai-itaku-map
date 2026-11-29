// 写真を読む（Edge Function ocr-extract を呼ぶ）
// PASSAGE と同じ決まり：送る前に長辺1600px・品質70に縮める。45秒で打ち切り、失敗したら手入力で続けてもらう
export const MAX_SIDE = 1600;
export const QUALITY = 0.7;
export const TIMEOUT_MS = 45000;

async function decode(file) {
  if (window.createImageBitmap) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* 下で読み直す */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode(); return img;
  } finally { URL.revokeObjectURL(url); }
}

// 長辺を1600pxまでに縮め、JPEG（品質70）にする。{ blob, base64, media_type, width, height }
export async function shrink(file) {
  const img = await decode(file);
  const w0 = img.width, h0 = img.height;
  const k = Math.min(1, MAX_SIDE / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  cv.getContext('2d').drawImage(img, 0, 0, w, h);
  const blob = await new Promise((ok, ng) => cv.toBlob((b) => (b ? ok(b) : ng(new Error('写真を縮められなかった'))), 'image/jpeg', QUALITY));
  const base64 = await new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => ng(r.error); r.readAsDataURL(blob); });
  return { blob, base64, media_type: 'image/jpeg', width: w, height: h };
}

const DEMO_LABEL = {
  product_name: '見本の味噌（デモの読み取り結果）', category: 'food',
  fields: { 製品名: '米みそ', 原材料: '大豆（国産）、米、食塩', 正味量: '500g', 賞味期限: '記載なし', 製造者: '見本醸造株式会社　石川県七尾市', 原産国: '日本' },
  hs_candidates: [{ code: '2103.90', confidence: 0.72, label: 'その他の調味料', basis: '第21類 21.03項' }, { code: '2106.90', confidence: 0.2, label: '調製食料品', basis: '第21類 21.06項' }],
  ocr_confidence: 0.81,
};

const DEMO_SURVEY = {
  product_name: '見本のせんべい（デモ）', product_name_en: 'Sample Rice Cracker', brand: '見本', category: 'food', hs_code: '1905.90',
  manufacturer_name: '見本製菓株式会社', manufacturer_address: '新潟県', importer_name: 'Sample Trading (Thailand) Co., Ltd.', importer_address: 'Bangkok',
  importer_country: 'タイ', price: 89, currency: 'THB', barcode: '4900000000028', confidence: { product_name: 0.9, manufacturer_name: 0.8, importer_name: 0.7, price: 0.9 },
};

async function invoke(ctx, body) {
  if (ctx.demo) { await new Promise((r) => setTimeout(r, 400)); return structuredClone(body.mode === 'field_survey' ? DEMO_SURVEY : DEMO_LABEL); }
  let timer;
  const timeout = new Promise((_, ng) => { timer = setTimeout(() => ng(new Error('45秒たっても読み取れなかった。手入力で続けてほしい。')), TIMEOUT_MS); });
  try {
    const { data, error } = await Promise.race([ctx.sb.functions.invoke('ocr-extract', { body }), timeout]);
    if (error) {
      let msg = error.message;
      try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* そのまま */ }
      throw new Error(msg);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  } finally { clearTimeout(timer); }
}

// ラベルの写真1枚 → { result: { product_name, category, fields, hs_candidates, ocr_confidence }, image: 縮めた写真 }
export async function readLabel(ctx, file) {
  const image = await shrink(file);
  const result = await invoke(ctx, { image_base64: image.base64, media_type: image.media_type });
  return { result, image };
}

// 現地調査の写真（2〜3枚）→ docs/passage_field_survey_spec.md 4章の形（段階3の調査アプリで使う）
export async function readFieldSurvey(ctx, files, countryHint = '') {
  const imgs = [];
  for (const f of [...files].slice(0, 3)) { const i = await shrink(f); imgs.push({ image_base64: i.base64, media_type: i.media_type }); }
  return invoke(ctx, { mode: 'field_survey', images: imgs, country_hint: countryHint });
}
