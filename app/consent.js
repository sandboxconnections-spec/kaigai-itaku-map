// 聞き取りの前に相手へ伝えること・了解の記録（受付表 No.62・No.173）。社内ツールと学生アプリの両方から読む
// 伝えること：だれが・何のため・何を集めるか・だれが見るか・どこに・いつまで・相手ができること。名前と連絡先は聞かない
// 記録するのは「録音してよいか」だけ（research_records.consent の recording。v33 の列のまま。鍵があれば、説明して了解をもらった印）
// survey：聞き取り票（録音しない）のときの「見る人」「保管」の文。現地の言葉は決まった文を持つ（AI にその場で訳させない）。要確認：読める人に一度見てもらう。呼び方（2027-01-02 岡本さん）：ベトナム語の相手は anh/chị。タイ語は、男女で変わる「わたし」を使わず「質問する人は」と書く（学生の性別を聞かない・持たない）
import { LANGS } from './survey_core.js';

// 録音を残す期間（月）。相手に見せる文と、社内ツールの「消す期限」の両方がここを使う。変えるときは、下の文も一緒に直す
export const KEEP_MONTHS = 12;

export const SAY = {
  ja: {
    title: 'お話を聞かせてください', hello: '日本の大学の学生です。日本の会社 SandBox Connections の調査を手伝っています。',
    points: [['目的', '日本の商品やサービスを、この国の方にどう届けるかを考えるための調査です。'],
      ['集めるもの', 'お答えの内容と、年代・お仕事などです。お名前や電話番号は聞きません。'],
      ['見る人', '調査の担当者と、調査を頼んだ日本の会社です。録音を聞くのは、調査の担当者だけです。'],
      ['保管', '日本にあるサーバーに保管します。録音は、スマホの音声認識で文字にすることがあります。録音は1年以内に消します。'],
      ['あなたができること', '答えたくない質問は、答えなくてかまいません。いつでもやめられます。あとで消してほしいときは、この学生に伝えてください。']],
    survey: ['調査の担当者と、調査を頼んだ日本の会社です。', '日本にあるサーバーに保管します。'],
    yes: '協力します。録音もしてよいです', norec: '協力します。録音はしないでください', no: '今回はやめておきます',
    thanks: 'ありがとうございます。スマホを学生に返してください。', bye: 'わかりました。ありがとうございました。スマホを学生に返してください。', start: '「始める」を押すと、この内容に同意したことになります。',
  },
  en: {
    title: 'May I ask you some questions?', hello: 'I am a university student from Japan, helping with research by SandBox Connections, a company in Japan.',
    points: [['Purpose', 'We want to learn how Japanese products and services can best reach people in this country.'],
      ['What we collect', 'Your answers, and general details such as your age group and job. We do not ask for your name or phone number.'],
      ['Who sees it', 'The research staff and the Japanese company that asked for this research. Only the research staff listen to recordings.'],
      ['Storage', 'Data is kept on a server in Japan. A recording may be turned into text by the phone’s speech recognition. Recordings are deleted within 1 year.'],
      ['Your rights', 'You can skip any question and stop at any time. If you want your answers deleted later, please tell this student.']],
    survey: ['The research staff and the Japanese company that asked for this research.', 'Data is kept on a server in Japan.'],
    yes: 'I agree. You may record', norec: 'I agree, but please do not record', no: 'No, thank you',
    thanks: 'Thank you. Please hand the phone back to the student.', bye: 'We understand. Thank you. Please hand the phone back to the student.', start: 'By pressing “Start”, you agree to the above.',
  },
  th: {
    title: 'ขออนุญาตสอบถามข้อมูล', hello: 'ผู้สอบถามเป็นนักศึกษามหาวิทยาลัยจากญี่ปุ่นที่กำลังช่วยทำแบบสำรวจของบริษัท SandBox Connections ในประเทศญี่ปุ่น',
    points: [['วัตถุประสงค์', 'เพื่อศึกษาว่าจะนำสินค้าและบริการของญี่ปุ่นมาสู่ผู้คนในประเทศนี้อย่างไรให้เหมาะสม'],
      ['ข้อมูลที่เก็บ', 'คำตอบของคุณ และข้อมูลทั่วไป เช่น ช่วงอายุและอาชีพ เราไม่ถามชื่อหรือหมายเลขโทรศัพท์'],
      ['ผู้ที่เห็นข้อมูล', 'เจ้าหน้าที่ผู้ทำการสำรวจ และบริษัทญี่ปุ่นที่มอบหมายการสำรวจนี้ เฉพาะเจ้าหน้าที่ผู้ทำการสำรวจเท่านั้นที่ฟังเสียงบันทึก'],
      ['การเก็บรักษา', 'เก็บไว้ในเซิร์ฟเวอร์ที่ประเทศญี่ปุ่น เสียงที่บันทึกอาจถูกแปลงเป็นข้อความด้วยระบบรู้จำเสียงของโทรศัพท์ และจะลบเสียงที่บันทึกภายใน 1 ปี'],
      ['สิทธิของคุณ', 'คุณไม่จำเป็นต้องตอบคำถามที่ไม่ต้องการตอบ และหยุดได้ทุกเมื่อ หากต้องการให้ลบข้อมูลภายหลัง กรุณาแจ้งนักศึกษาคนนี้']],
    survey: ['เจ้าหน้าที่ผู้ทำการสำรวจ และบริษัทญี่ปุ่นที่มอบหมายการสำรวจนี้', 'เก็บไว้ในเซิร์ฟเวอร์ที่ประเทศญี่ปุ่น'],
    yes: 'ยินยอม และบันทึกเสียงได้', norec: 'ยินยอม แต่ไม่ให้บันทึกเสียง', no: 'ไม่สะดวก ขอบคุณ',
    thanks: 'ขอบคุณ กรุณาคืนโทรศัพท์ให้นักศึกษา', bye: 'รับทราบ ขอบคุณ กรุณาคืนโทรศัพท์ให้นักศึกษา', start: 'เมื่อกด “เริ่ม” ถือว่าคุณยินยอมตามข้อความข้างต้น',
  },
  vi: {
    title: 'Xin phép được hỏi anh/chị một vài câu', hello: 'Tôi là sinh viên đại học từ Nhật Bản, đang hỗ trợ khảo sát của công ty SandBox Connections tại Nhật Bản.',
    points: [['Mục đích', 'Tìm hiểu cách đưa sản phẩm và dịch vụ của Nhật Bản đến với người dân ở đất nước này sao cho phù hợp.'],
      ['Thông tin thu thập', 'Câu trả lời của anh/chị và thông tin chung như độ tuổi, nghề nghiệp. Chúng tôi không hỏi tên hoặc số điện thoại.'],
      ['Ai xem thông tin', 'Nhân viên khảo sát và công ty Nhật Bản đã yêu cầu khảo sát này. Chỉ nhân viên khảo sát nghe bản ghi âm.'],
      ['Lưu trữ', 'Dữ liệu được lưu trên máy chủ tại Nhật Bản. Bản ghi âm có thể được chuyển thành văn bản bằng tính năng nhận dạng giọng nói của điện thoại. Bản ghi âm sẽ được xóa trong vòng 1 năm.'],
      ['Quyền của anh/chị', 'Anh/chị có thể bỏ qua câu hỏi không muốn trả lời và dừng lại bất cứ lúc nào. Nếu sau này muốn xóa câu trả lời, xin hãy báo cho sinh viên này.']],
    survey: ['Nhân viên khảo sát và công ty Nhật Bản đã yêu cầu khảo sát này.', 'Dữ liệu được lưu trên máy chủ tại Nhật Bản.'],
    yes: 'Tôi đồng ý. Có thể ghi âm', norec: 'Tôi đồng ý, nhưng xin đừng ghi âm', no: 'Xin lỗi, tôi không tham gia',
    thanks: 'Xin cảm ơn. Vui lòng trả điện thoại cho sinh viên.', bye: 'Chúng tôi hiểu. Xin cảm ơn. Vui lòng trả điện thoại cho sinh viên.', start: 'Khi nhấn “Bắt đầu”, anh/chị đồng ý với nội dung trên.',
  },
  hi: {
    title: 'क्या मैं आपसे कुछ सवाल पूछ सकता/सकती हूँ?', hello: 'मैं जापान के एक विश्वविद्यालय का/की छात्र/छात्रा हूँ और जापान की कंपनी SandBox Connections के सर्वेक्षण में मदद कर रहा/रही हूँ।',
    points: [['उद्देश्य', 'यह जानना कि जापानी उत्पाद और सेवाएँ इस देश के लोगों तक बेहतर तरीके से कैसे पहुँच सकती हैं।'],
      ['हम क्या लेते हैं', 'आपके जवाब और आयु वर्ग व पेशे जैसी सामान्य जानकारी। हम आपका नाम या फ़ोन नंबर नहीं पूछते।'],
      ['कौन देखेगा', 'सर्वेक्षण के कर्मचारी और वह जापानी कंपनी जिसने यह सर्वेक्षण करवाया है। रिकॉर्डिंग केवल सर्वेक्षण के कर्मचारी सुनते हैं।'],
      ['कहाँ और कब तक', 'जानकारी जापान में स्थित सर्वर पर रखी जाती है। रिकॉर्डिंग को फ़ोन की वाक् पहचान सुविधा से लिखित रूप में बदला जा सकता है। रिकॉर्डिंग 1 वर्ष के भीतर हटा दी जाती है।'],
      ['आपके अधिकार', 'आप किसी भी सवाल का जवाब न देने और कभी भी रुकने के लिए स्वतंत्र हैं। बाद में जवाब हटवाना चाहें, तो कृपया इस छात्र/छात्रा को बताएँ।']],
    survey: ['सर्वेक्षण के कर्मचारी और वह जापानी कंपनी जिसने यह सर्वेक्षण करवाया है।', 'जानकारी जापान में स्थित सर्वर पर रखी जाती है।'],
    yes: 'मैं सहमत हूँ। रिकॉर्ड कर सकते हैं', norec: 'मैं सहमत हूँ, पर कृपया रिकॉर्ड न करें', no: 'नहीं, धन्यवाद',
    thanks: 'धन्यवाद। कृपया फ़ोन छात्र/छात्रा को वापस दें।', bye: 'ठीक है, धन्यवाद। कृपया फ़ोन छात्र/छात्रा को वापस दें।', start: '“शुरू करें” दबाने का मतलब है कि आप ऊपर लिखी बातों से सहमत हैं।',
  },
};
export const SAY_LANGS = { ...LANGS, ja: '日本語' };
export const sayOf = (lang) => SAY[lang] || SAY.en;

/** 了解の答え → 保存する列の形。まだ聞いていなければ空（＝説明した印を付けない） */
export const askToConsent = (ask) => (ask && ask.agreed === true ? { recording: ask.rec === true } : {});
/** 聞き取りの記録に出す一言。空なら、説明と了解の記録が無い */
export function consentLabel(r) {
  const c = r?.consent; if (r?.kind !== 'インタビュー' || !c || typeof c.recording !== 'boolean') return '';
  return c.recording ? '説明して了解あり（録音もよい）' : '説明して了解あり（録音はしない）';
}
/** 録音を消す期限（記録した日から KEEP_MONTHS か月。月末は、その月の最後の日） */
export function keepUntil(at) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(at || '')); if (!m) return '';
  const n = Number(m[1]) * 12 + Number(m[2]) - 1 + KEEP_MONTHS; const y = Math.floor(n / 12), mo = n % 12;
  const d = Math.min(Number(m[3]), new Date(Date.UTC(y, mo + 1, 0)).getUTCDate());
  return `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
