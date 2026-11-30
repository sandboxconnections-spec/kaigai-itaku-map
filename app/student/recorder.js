// 録音と、端末の音声入力（文字にする）を同時に動かす部品
// - 録音（MediaRecorder）が本体。音声入力が使えない・途中で止まる端末でも、録音は最後まで残す
// - 文字は端末の音声入力（無料・端末の中で動く）。文字にできなかったときは、学生があとから書き足せる
// 使い方：const c = await startCapture({ onText, onTick }); … const r = await c.stop(); // { blob, mime, ext, seconds, text, textOk }

const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
export const MAX_SECONDS = 600; // 10分で自動で止める（保存の上限 900秒より短く）

export function canRecord() {
  return !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
}
export function canTranscribe() { return !!SR; }

function pickMime() {
  const c = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const t of c) if (MediaRecorder.isTypeSupported?.(t)) return t;
  return '';
}
const extOf = (mime) => (mime.startsWith('audio/mp4') ? 'm4a' : mime.startsWith('audio/ogg') ? 'ogg' : 'webm');

export async function startCapture({ onText = () => {}, onTick = () => {}, onLimit = () => {} } = {}) {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (err) {
    const e = new Error(err?.name === 'NotAllowedError' ? 'マイクの使用が許可されていません。端末の設定で、このページのマイクを許可してください。' : 'マイクを使えませんでした。');
    e.cause = err; throw e;
  }
  const mime = pickMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
  const chunks = [];
  rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.push(ev.data); };
  rec.start(1000);
  const started = Date.now();
  const seconds = () => Math.round((Date.now() - started) / 1000);

  // 音声入力（同じマイクを使えない端末では止まるが、録音は続ける）
  let finals = '', interim = '', textOk = !!SR, sr = null, stopping = false, restarts = 0;
  const emit = () => onText((finals + interim).trim());
  if (SR) {
    const begin = () => {
      try {
        sr = new SR(); sr.lang = 'ja-JP'; sr.continuous = true; sr.interimResults = true;
        sr.onresult = (ev) => {
          interim = '';
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const t = ev.results[i][0].transcript;
            if (ev.results[i].isFinal) finals += (finals && !/[。、\s]$/.test(finals) ? '。' : '') + t; else interim += t;
          }
          emit();
        };
        // 無音（no-speech）と中断（aborted）以外の失敗は、つなぎ直さない（通信なし・マイクの取り合いなど）
        sr.onerror = (ev) => { if (!['no-speech', 'aborted'].includes(ev.error)) { textOk = false; sr = null; } };
        // 端末によっては無音で勝手に止まるので、録音中はつなぎ直す（回数に上限）
        sr.onend = () => { if (!stopping && textOk && ++restarts <= 60) begin(); };
        sr.start();
      } catch { textOk = false; sr = null; }
    };
    begin();
  }

  const timer = setInterval(() => {
    const s = seconds(); onTick(s);
    if (s >= MAX_SECONDS) onLimit();
  }, 500);

  return {
    seconds,
    stop() {
      stopping = true; clearInterval(timer);
      try { sr?.stop(); } catch { /* もう止まっている */ }
      return new Promise((resolve) => {
        const done = () => {
          stream.getTracks().forEach((t) => t.stop());
          const type = (rec.mimeType || mime || 'audio/webm').split(';')[0];
          // 音声入力の最後の結果が少し遅れて届くので、わずかに待つ
          setTimeout(() => resolve({ blob: new Blob(chunks, { type }), mime: type, ext: extOf(type), seconds: seconds(), text: (finals + interim).trim(), textOk: !!(finals + interim).trim() }), 400);
        };
        if (rec.state === 'inactive') done(); else { rec.onstop = done; rec.stop(); }
      });
    },
    cancel() {
      stopping = true; clearInterval(timer);
      try { sr?.abort(); } catch { /* もう止まっている */ }
      try { rec.stop(); } catch { /* もう止まっている */ }
      stream.getTracks().forEach((t) => t.stop());
    },
  };
}
