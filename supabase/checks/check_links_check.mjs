// リンクの状態の決め方の試験：node supabase/checks/check_links_check.mjs
import assert from 'node:assert/strict';
import { stateOf } from '../../scripts/check_links.mjs';
const u = 'https://www.pref.example.jp/a/b.html';
const t = [
  ['開けた', { status: 200, from: u, to: u }, 'ok'],
  ['引っ越し先へ送られて開けた', { status: 200, from: u, to: 'https://www.pref.example.jp/c/d.html' }, 'ok'],
  ['404 は無い', { status: 404, from: u, to: u }, 'gone'],
  ['410 は無い', { status: 410, from: u, to: u }, 'gone'],
  ['403（自動の確認を断る）は言い切らない', { status: 403, from: u, to: u }, 'unsure'],
  ['503（混雑）は言い切らない', { status: 503, from: u, to: u }, 'unsure'],
  ['つながらないときは言い切らない', { status: 0 }, 'unsure'],
  ['トップに送られたら言い切らない', { status: 200, from: u, to: 'https://www.pref.example.jp/' }, 'unsure'],
];
for (const [name, r, want] of t) { assert.equal(stateOf(r), want, name); console.log('○', name); }
console.log(`${t.length}本すべて通った`);
