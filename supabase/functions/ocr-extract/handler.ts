// ============================================================================
//  Edge Function: ocr-extract（写真を読む部品）
//  PASSAGE の ocr-extract を本体へ移したもの（指示書 v0.2 段階2）
//
//  呼び方（ログインしたメンバーか、調査アプリの学生だけ。公開キー単体では動かない）
//   1) ラベル（商品登録の補助）… PASSAGE と同じ
//      { image_base64, media_type }   または   { storage_path }（バケット product-images のパス）
//      返す：{ product_name, category, fields{製品名…原産国}, hs_candidates[], ocr_confidence }
//   2) 現地調査（店頭の写真2〜3枚）
//      { mode: "field_survey", images: [{ image_base64, media_type }, …], country_hint }
//      返す：docs/passage_field_survey_spec.md の 4章の形
//         { product_name, product_name_en, brand, category, hs_code, manufacturer_name, manufacturer_address,
//           importer_name, importer_address, importer_country, price, currency, barcode, confidence{…} }
//   3) 営業資料の英語の下訳（段階4。メンバーだけ。学生は使えない）
//      { mode: "translate", texts: { "<欄の場所>": "日本語の文", … } }
//      返す：{ texts: { "<欄の場所>": "English", … } }。文の中の [#記録ID] はそのまま残す
//
//  見えない決まり（PASSAGE と同じにする）
//   - 画像は送る前に長辺1600px・品質70に縮める（画面側）。ここでは base64 で 7,000,000字を超えたら断る
//   - Anthropic が混んでいるとき（429・5xx）は最大3回やり直す
//   - モデルは PASSAGE と同じ claude-haiku-4-5
//
//  要る秘密（Edge Functions の Secrets。値はチャットに貼らない）：ANTHROPIC_API_KEY
//  自動で入るもの：SUPABASE_URL・SUPABASE_ANON_KEY
// ============================================================================

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MODEL = "claude-haiku-4-5";
export const MAX_IMAGE_B64 = 7_000_000;
const MAX_SURVEY_IMAGES = 3;
const MEDIA = ["image/jpeg", "image/png", "image/webp", "image/gif"];

// ---- ラベル（PASSAGE と同じ形）--------------------------------------------------
const LABEL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    product_name: { type: "string", description: "代表的な製品名（日本語）" },
    category: { type: "string", enum: ["food", "cosmetic", "cutlery", "general"], description: "食品=food/化粧品=cosmetic/刃物・調理器具=cutlery/その他=general" },
    fields: {
      type: "object",
      additionalProperties: false,
      properties: { "製品名": { type: "string" }, "原材料": { type: "string" }, "正味量": { type: "string" }, "賞味期限": { type: "string" }, "製造者": { type: "string" }, "原産国": { type: "string" } },
      required: ["製品名", "原材料", "正味量", "賞味期限", "製造者", "原産国"],
    },
    hs_candidates: {
      type: "array",
      description: "輸出 HS コード候補（確度の高い順に2〜3件）",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { code: { type: "string" }, confidence: { type: "number" }, label: { type: "string" }, basis: { type: "string" } },
        required: ["code", "confidence", "label", "basis"],
      },
    },
    ocr_confidence: { type: "number", description: "読み取り全体の信頼度 0.0〜1.0" },
  },
  required: ["product_name", "category", "fields", "hs_candidates", "ocr_confidence"],
};
const LABEL_SYSTEM =
  "あなたは日本からの輸出を支援する通関アシスタントです。商品ラベルや仕様書の画像から、" +
  "通関に必要な情報を正確に読み取り、構造化します。読み取れない項目は推測で埋めず「記載なし」と書いてください。" +
  "HSコードは日本の輸出統計品目表に基づき、確度の高い順に2〜3件、分類の根拠（通則・類注の要点）を簡潔に添えてください。" +
  "これらは確認用の候補であり、最終判断は有資格者が行います。";

// ---- 現地調査（docs/passage_field_survey_spec.md 4〜5章）----------------------------
const SURVEY_KEYS = ["product_name", "product_name_en", "brand", "hs_code", "manufacturer_name", "manufacturer_address", "importer_name", "importer_address", "importer_country", "currency", "barcode"] as const;
const SURVEY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    ...Object.fromEntries(SURVEY_KEYS.map((k) => [k, { type: "string" }])),
    category: { type: "string", enum: ["food", "cosmetic", "cutlery", "general"] },
    price: { type: ["number", "null"] },
    confidence: {
      type: "object",
      additionalProperties: false,
      properties: { product_name: { type: "number" }, manufacturer_name: { type: "number" }, importer_name: { type: "number" }, price: { type: "number" } },
      required: ["product_name", "manufacturer_name", "importer_name", "price"],
    },
  },
  required: [...SURVEY_KEYS, "category", "price", "confidence"],
};
const SURVEY_SYSTEM = [
  "あなたは海外の小売店で撮影された日本製品のラベルを読む担当です。画像（正面・裏面ラベル・値札）から次の項目を読み取ってください。",
  "- 製造者（Manufacturer / 製造者 / 販売者 / 製造元）と、その住所",
  "- 輸入者（Importer / Imported by / Nhà nhập khẩu / ผู้นำเข้า / 수입원 など現地語の表記を含む）と、その住所・国",
  "- 商品名（日本語・英語）、ブランド、JANコード（45か49で始まる13桁を優先）、価格と通貨（ISOの3文字。例 THB）",
  "- 「販売者」しか無い場合は manufacturer_name に入れ、confidence を下げる。",
  "- 見えない項目は推測せず空文字（価格は null）にする。人名・電話番号・メールアドレスは返さない。",
  "- 各項目の確からしさを confidence（0〜1）に入れる。国名は日本語で書く（例 タイ）。",
].join("\n");

// ---------------------------------------------------------------------------
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
type Env = { get(k: string): string | undefined };
type Fetch = typeof fetch;

// ログインしたメンバーか学生かを、本体のデータベースの can_use_ocr() で確かめる（利用者のトークンのまま。強い鍵は使わない）
export async function requireMember(req: Request, env: Env, f: Fetch) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const url = env.get("SUPABASE_URL"), anon = env.get("SUPABASE_ANON_KEY");
  if (!url || !anon) throw new HttpError(500, "SUPABASE_URL / SUPABASE_ANON_KEY がありません。");
  if (!token || token === anon) throw new HttpError(401, "ログインが必要です（公開キー単体では実行できません）。");
  const r = await f(`${url}/rest/v1/rpc/can_use_ocr`, {
    method: "POST",
    headers: { apikey: anon, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (r.status === 401 || r.status === 403) throw new HttpError(401, "ログインが切れています。もう一度ログインしてください。");
  if (!r.ok) throw new HttpError(502, `メンバーの確認に失敗しました（${r.status}）。`);
  if ((await r.json()) !== true) throw new HttpError(403, "メンバーか、調査アプリの学生だけが使えます。");
  return token;
}

// 営業資料の下訳はメンバー（admin・partner）だけ。本体の is_member() で確かめる
export async function requireStaff(token: string, env: Env, f: Fetch) {
  const r = await f(`${env.get("SUPABASE_URL")}/rest/v1/rpc/is_member`, {
    method: "POST",
    headers: { apikey: env.get("SUPABASE_ANON_KEY")!, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!r.ok || (await r.json()) !== true) throw new HttpError(403, "営業資料の下訳は、メンバーだけが使えます。");
}

// ---- 営業資料の下訳（段階4）--------------------------------------------------------
export const MAX_TR_ITEMS = 200, MAX_TR_CHARS = 30_000;
const TR_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: { items: { type: "array", items: { type: "object", additionalProperties: false, properties: { key: { type: "string" }, en: { type: "string" } }, required: ["key", "en"] } } },
  required: ["items"],
};
const TR_SYSTEM =
  "You translate Japanese B2B sales material for overseas importers and distributors into natural, concise business English. " +
  "Keep every token of the form [#...] exactly as it is, in the same place in the sentence. Keep numbers, prices, currencies and units exactly. " +
  "Translate 確認中 as 'To be confirmed'. Do not add information that is not in the Japanese. Return one item per input key.";
export function checkTexts(texts: unknown) {
  if (!texts || typeof texts !== "object" || Array.isArray(texts)) throw new HttpError(400, "texts（欄の場所と日本語の文）を送ってください。");
  const entries = Object.entries(texts as Record<string, unknown>).filter(([k, v]) => typeof k === "string" && k.length <= 80 && typeof v === "string" && v.trim());
  if (!entries.length) throw new HttpError(400, "訳す文がありません。");
  if (entries.length > MAX_TR_ITEMS) throw new HttpError(400, `一度に訳せるのは${MAX_TR_ITEMS}か所までです。`);
  const chars = entries.reduce((n, [, v]) => n + (v as string).length, 0);
  if (chars > MAX_TR_CHARS) throw new HttpError(413, "文が長すぎます。分けてお試しください。");
  return entries as [string, string][];
}
// 返ってきた訳を、送った欄だけにそろえる。[#記録ID] が消えたり増えたりした欄は使わない
export function normalizeTranslation(entries: [string, string][], e: Record<string, unknown>) {
  const ids = (t: string) => [...t.matchAll(/\[#([A-Za-z0-9_-]+)\]/g)].map((m) => m[1]).sort().join(",");
  const want = new Map(entries);
  const out: Record<string, string> = {};
  for (const it of Array.isArray(e.items) ? e.items as Record<string, unknown>[] : []) {
    const k = String(it.key ?? ""), en = typeof it.en === "string" ? it.en.trim() : "";
    if (!want.has(k) || !en) continue;
    if (ids(en) !== ids(want.get(k)!)) continue;
    out[k] = en;
  }
  return { texts: out };
}

function checkImage(b64: unknown, media: unknown) {
  if (typeof b64 !== "string" || !b64) throw new HttpError(400, "画像がありません。");
  if (b64.length > MAX_IMAGE_B64) throw new HttpError(413, "画像サイズが大きすぎます。縮小して再度お試しください。");
  const mt = typeof media === "string" && MEDIA.includes(media) ? media : "image/jpeg";
  return { type: "image", source: { type: "base64", media_type: mt, data: b64 } };
}

// Anthropic 呼び出し。429/5xx は短い待機で最大3回やり直す
export async function callAnthropic(apiKey: string, body: string, f: Fetch, attempts = 3, wait = 600) {
  let last = "";
  for (let i = 0; i < attempts; i++) {
    const res = await f("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body,
    });
    if (res.ok) return await res.json();
    last = `(${res.status}) ${(await res.text()).slice(0, 300)}`;
    if (res.status !== 429 && res.status < 500) break;
    await new Promise((r) => setTimeout(r, wait * (i + 1)));
  }
  throw new HttpError(502, `読み取りに失敗しました ${last}`);
}

function parseModel(data: { stop_reason?: string; content?: { type: string; text?: string }[] }) {
  if (data.stop_reason === "refusal") throw new HttpError(422, "画像の解析が安全上の理由で断られました。別の写真でお試しください。");
  const t = (data.content ?? []).find((b) => b.type === "text")?.text;
  if (!t) throw new HttpError(502, "読み取り結果を受け取れませんでした。");
  try { return JSON.parse(t) as Record<string, unknown>; } catch { throw new HttpError(502, "読み取り結果の形が正しくありませんでした。もう一度お試しください。"); }
}

// 欠けたキーで画面が落ちないように形をそろえる（PASSAGE と同じ）
export function normalizeLabel(e: Record<string, unknown>) {
  const f = (e.fields ?? {}) as Record<string, unknown>;
  const fields: Record<string, string> = {};
  for (const k of ["製品名", "原材料", "正味量", "賞味期限", "製造者", "原産国"]) fields[k] = typeof f[k] === "string" ? f[k] as string : "記載なし";
  return {
    product_name: typeof e.product_name === "string" ? e.product_name : "",
    category: ["food", "cosmetic", "cutlery", "general"].includes(e.category as string) ? e.category : "general",
    fields,
    hs_candidates: Array.isArray(e.hs_candidates) ? e.hs_candidates : [],
    ocr_confidence: typeof e.ocr_confidence === "number" ? e.ocr_confidence : null,
  };
}

// 人名・電話・メールは返さない決まり。モデルが返してしまっても、電話とメールの形はここで消す
const PHONE = /(?:\+?\d[\d\s().-]{7,}\d)/g, MAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const LABEL_LEFT = /(?:TEL|Tel|tel|Phone|電話|ＴＥＬ|FAX|Fax|fax|ＦＡＸ|E-?mail|e-?mail|メール)\s*[:：.]?\s*(?=$|[\s,、／/])/g;
const scrub = (s: string) => s.replace(MAIL, "").replace(PHONE, (m) => (m.replace(/\D/g, "").length >= 9 ? "" : m)).replace(LABEL_LEFT, "").replace(/\s{2,}/g, " ").replace(/[\s,、／/]+$/, "").trim();
export function normalizeSurvey(e: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const k of SURVEY_KEYS) out[k] = typeof e[k] === "string" ? scrub(e[k] as string) : "";
  const digits = String(e.barcode ?? "").replace(/\D/g, "");
  out.barcode = /^\d{8}$|^\d{12,14}$/.test(digits) ? digits : "";
  out.currency = String(out.currency).toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
  out.category = ["food", "cosmetic", "cutlery", "general"].includes(e.category as string) ? e.category : "general";
  out.price = typeof e.price === "number" && Number.isFinite(e.price) && e.price >= 0 ? e.price : null;
  const c = (e.confidence ?? {}) as Record<string, unknown>;
  out.confidence = Object.fromEntries(["product_name", "manufacturer_name", "importer_name", "price"].map((k) => [k, typeof c[k] === "number" ? Math.max(0, Math.min(1, c[k] as number)) : 0]));
  return out;
}

function b64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function handle(req: Request, env: Env = Deno.env, f: Fetch = fetch): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  try {
    if (req.method !== "POST") throw new HttpError(405, "POST で呼んでください。");
    const token = await requireMember(req, env, f);
    const apiKey = env.get("ANTHROPIC_API_KEY");
    if (!apiKey) throw new HttpError(500, "ANTHROPIC_API_KEY が未設定です。Supabase の Edge Functions の Secrets に設定してください。");
    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { throw new HttpError(400, "送られた内容が JSON ではありません。"); }

    if (body.mode === "translate") {
      await requireStaff(token, env, f);
      const entries = checkTexts(body.texts);
      const data = await callAnthropic(apiKey, JSON.stringify({
        model: MODEL, max_tokens: 8000, system: TR_SYSTEM,
        output_config: { format: { type: "json_schema", schema: TR_SCHEMA } },
        messages: [{ role: "user", content: [{ type: "text", text: JSON.stringify(entries.map(([key, ja]) => ({ key, ja }))) }] }],
      }), f);
      return json(normalizeTranslation(entries, parseModel(data)));
    }

    if (body.mode === "field_survey") {
      const imgs = Array.isArray(body.images) ? body.images as Record<string, unknown>[] : [];
      if (!imgs.length) throw new HttpError(400, "写真を1枚以上送ってください。");
      if (imgs.length > MAX_SURVEY_IMAGES) throw new HttpError(400, `写真は${MAX_SURVEY_IMAGES}枚までです。`);
      const content = imgs.map((i) => checkImage(i.image_base64, i.media_type));
      const hint = typeof body.country_hint === "string" ? body.country_hint.slice(0, 40) : "";
      const data = await callAnthropic(apiKey, JSON.stringify({
        model: MODEL, max_tokens: 1500, system: SURVEY_SYSTEM,
        output_config: { format: { type: "json_schema", schema: SURVEY_SCHEMA } },
        messages: [{ role: "user", content: [...content, { type: "text", text: `撮影した国：${hint || "不明"}。この商品の写真から項目を読み取ってください。` }] }],
      }), f);
      return json(normalizeSurvey(parseModel(data)));
    }

    let image = body.image_base64 as string | undefined;
    let media = body.media_type as string | undefined;
    if (!image && typeof body.storage_path === "string") {
      // 後方互換：本体のバケット product-images から、利用者の権限のまま読む
      const path = body.storage_path.split("/").map(encodeURIComponent).join("/");
      const r = await f(`${env.get("SUPABASE_URL")}/storage/v1/object/authenticated/product-images/${path}`, { headers: { apikey: env.get("SUPABASE_ANON_KEY")!, Authorization: `Bearer ${token}` } });
      if (!r.ok) throw new HttpError(404, "写真が見つかりません。");
      image = b64(new Uint8Array(await r.arrayBuffer()));
      media = body.storage_path.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
    }
    const data = await callAnthropic(apiKey, JSON.stringify({
      model: MODEL, max_tokens: 2000, system: LABEL_SYSTEM,
      output_config: { format: { type: "json_schema", schema: LABEL_SCHEMA } },
      messages: [{ role: "user", content: [checkImage(image, media), { type: "text", text: "このラベル画像から通関情報を抽出し、HSコード候補を提示してください。" }] }],
    }), f);
    return json(normalizeLabel(parseModel(data)));
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    return json({ error: err instanceof Error ? err.message : String(err) }, status);
  }
}


