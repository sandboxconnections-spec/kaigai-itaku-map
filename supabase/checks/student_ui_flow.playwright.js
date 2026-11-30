const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const c = await b.newContext({ ...devices['Pixel 7'], permissions: ['microphone', 'geolocation'], geolocation: { latitude: 13.7466, longitude: 100.5393 } });
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const tab = async (t) => { await p.click(`#tabbar [data-tab="${t}"]`); await p.waitForTimeout(300); };
  const toast = async () => (await p.locator('#toast').innerText()).trim();
  await p.goto('http://localhost:8765/student/'); await p.waitForTimeout(500);
  await p.fill('#lNo', '2400001'); await p.fill('#lPw', 'x'); await p.click('#fLogin button'); await p.waitForTimeout(200);
  await p.fill('#p1', 'mypassword1'); await p.fill('#p2', 'mypassword1'); await p.click('#fPw button'); await p.waitForTimeout(400);
  console.log('[ホーム] 挨拶:', await p.locator('.hi').innerText(), '／ホームに未報告の印:', await p.locator('[data-tab="home"] .badge').count());
  // 毎朝の報告（録音して話し終えて送信）→ 出張の話なし
  await p.click('[data-rep="start"]'); await p.waitForTimeout(1500); await p.click('[data-rep="stopsend"]'); await p.waitForTimeout(1200);
  console.log('[ホーム] 録音して送信:', await toast(), '／印:', await p.locator('[data-tab="home"] .badge').count());
  // 記録する
  await tab('record'); await p.click('[data-geo="yes"]');
  const save = async (t) => { await p.fill('#rText', t); await p.dispatchEvent('#rText', 'input'); const j = await p.locator('#rJudge').innerText(); await p.click('[data-rc="save"]'); await p.waitForTimeout(500); return j + ' → ' + (await toast()); };
  console.log('[記録] メール:', await save('件名: 見積もり\n差出人: 山田 <y@ex.co.jp>\n\nABC商事 山田様\n\nお世話になっております。最小ロットは500箱です。'));
  console.log('[記録] AI:', await save('あなた:\nタイのみその市場規模は？\nChatGPT:\n約20億円です。'));
  await p.setInputFiles('#rPhoto', [process.env.PHOTO || 'c3_photo.jpg']); await p.waitForTimeout(300); await p.click('[data-rc="save"]'); await p.waitForTimeout(1200);
  console.log('[記録] 写真:', await toast());
  console.log('[記録] これまで:', await p.locator('details.mat summary', { hasText: 'これまでの記録' }).innerText());
  // 課題
  await tab('tasks'); console.log('[課題] リング:', await p.locator('.ring').getAttribute('aria-label'), (await p.locator('.ring-num').textContent()).trim(), '／', (await p.locator('.task.cur').innerText()).match(/記録 \d+件／目標 \d+件/)?.[0]);
  await p.click('[data-task]'); await p.waitForTimeout(400); console.log('[課題] 提出:', await toast(), '／状態:', await p.locator('.task.cur .tag').innerText());
  // 学ぶ → 書式の一覧 → 出張申請書
  await tab('learn'); await p.click('[data-form="trip"]'); await p.waitForTimeout(300);
  console.log('[学ぶ] 出張申請書を開く:', await p.locator('#tripCard h2').innerText());
  await p.fill('#tDest', 'チェンマイ'); await p.fill('#tDate', '2026-12-20'); await p.locator('#tCosts .tAmt').first().fill('1500'); await p.fill('#tPurpose', '輸入業者に会う');
  await p.click('[data-trip="submit"]'); await p.waitForTimeout(400);
  console.log('[出張] 申請:', await toast(), '／戻った先:', await p.locator('#tabbar .tab.on .tab-l').innerText(), '／一番上:', (await p.locator('#main section.card').first().innerText()).replace(/\s+/g, ' ').slice(0, 50));
  await tab('plan'); console.log('[予定] 出張申請:', (await p.locator('section.card', { hasText: '出張申請' }).locator('li').first().innerText()).replace(/\s+/g, ' '));
  // 学ぶ → 要点の提出
  await tab('learn'); await p.fill('#sBody', '人口は約7000万人（ジェトロ・事実・A）'); await p.click('#fSub .btn.primary'); await p.waitForTimeout(400);
  console.log('[学ぶ] 要点の提出:', await toast());
  const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); console.log('横幅:', w.join('/'));
  await p.click('#logout'); await p.waitForTimeout(300); console.log('[ログアウト] タブが消える:', await p.locator('#tabbar').count() === 0);
  console.log('エラー:', errs.length ? errs : 'なし'); await b.close();
})();
