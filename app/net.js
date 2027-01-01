// 電波が切れた・弱いときの見分け（④社内ツール・③学生アプリで同じ決まり）。試験：scripts/slow_net.mjs
// Supabase の部品は、通信に失敗しても例外を出さず { error } を返す。表が無い・権限が無いの error と分けないと、「データが無い」「使えないアカウント」と見せてしまう
const NET = /failed to fetch|networkerror|network error|network request failed|load failed|fetch failed|timed? ?out|err_internet|err_network/i;
export const NET_MSG = '電波が弱いか、つながっていないため、読み込めませんでした。';
export const isNetErr = (e) => !!e && (e.name === 'AuthRetryableFetchError' || e.name === 'FunctionsFetchError' || NET.test(`${e.message || e}`) || `${e.message || ''}` === NET_MSG);
