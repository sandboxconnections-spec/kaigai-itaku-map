// 現地調査の写真の読み取り（field_survey）：node --experimental-transform-types --no-warnings supabase/checks/ocr_survey_check.ts
// 名前・番号はすべて架空
import assert from "node:assert/strict";
import { normalizeSurvey, SURVEY_SCHEMA, SURVEY_SYSTEM } from "../functions/ocr-extract/handler.ts";
let n = 0; const t = (name: string, f: () => void) => { f(); n++; console.log("○", name); };
const base = { product_name: "見本の米菓", importer_name: "Mihon Foods (Thailand) Co., Ltd.", importer_country: "タイ", barcode: "4900000000028", price: 89, currency: "thb", confidence: {} };
t("ラベルの番号（タイ13けた・インド14けた）を、電話番号として消さずに残す", () => {
  assert.equal(normalizeSurvey({ ...base, label_reg_no: "10-3-04556-5-0001" }).label_reg_no, "1030455650001");
  assert.equal(normalizeSurvey({ ...base, label_reg_no: "Lic. No. 10012022000123" }).label_reg_no, "10012022000123");
});
t("けた数が合わないもの・バーコードと同じ数字・数字でない型は、空にする", () => {
  for (const v of ["12345", "4900000000028", "", null, 1030455650001, "10-3-04556-5-00011234"]) assert.equal(normalizeSurvey({ ...base, label_reg_no: v }).label_reg_no, "", String(v));
});
t("ほかの欄は、今までと同じ形で返る", () => { const r = normalizeSurvey(base); assert.equal(r.importer_name, base.importer_name); assert.equal(r.barcode, "4900000000028"); assert.equal(r.currency, "THB"); assert.equal(r.price, 89); });
t("AI への頼み方：番号の場所（อย.・FSSAI）と、バーコードを入れないことを書いてある", () => { assert.match(SURVEY_SYSTEM, /อย\./); assert.match(SURVEY_SYSTEM, /FSSAI/); assert.ok((SURVEY_SCHEMA.required as string[]).includes("label_reg_no")); });
console.log(`${n}本すべて通った`);
