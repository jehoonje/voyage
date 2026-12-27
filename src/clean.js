// Words nobody may write where others read them (signs, bottle notes, names). The database holds the same two lists
// (text_is_clean, supabase/migrations/20261227b_clean_words.sql) and refuses them whatever a client sends; this is
// so the game can say so kindly first. tools/clean-test.mjs holds the two to each other.
//
// Read word by word: what is written with punctuation or digits in it is put together again ("f.u.c.k"), and so are
// letters standing one by one ("ㅅ ㅂ", "시 발"). Two words side by side are not run together: "모자 위에" (on the hat),
// "다시 발견" (found again), "아저씨 발자국" and "wash it" hold no such word. OK_SRC: what is innocent though written as one.
// Words that are also everyday words (보지 "to see", 걸레 "a rag") are left out: a false alarm on a kind note is worse than
// the rare rude one, which can be reported. (No lookbehind in here: an older iPhone cannot read it.)
export const BAD_SRC = '(씨발|씨빨|씨벌|시발|( |^)[씨시] 발(놈|년|새끼)|ㅅㅂ|ㅆㅂ|ㅆㅃ|병신|븅신|빙신|ㅂㅅ|좆|좃|존나|졸라|ㅈㄴ|개새끼|개새기|개색기|개색끼|개쌔끼|니미|느금|니애미|느개비|엠창|섹스|자위|강간|창녀|야동|fuck|fu ck|f uck|fuk|shit|bitch|cunt|nigger|nigga|faggot|whore|slut|asshole|dick|pussy|porn|rape)';
export const OK_SRC = '(시발[점역]|다시발|(저|가|꽃|홀)씨[발벌]|[리물]병신|[건한]강간|[머언미]니미|졸라[맨매서]|[가-힣]자위|자위[에로의대권]|야동[쪽네굴]|[a-z]rape|rapeseed|dickens|dickinson|scunthorpe|mishit|shitake|fukuoka|fukushima|pussycat|pussywillow)';
const BAD = new RegExp(BAD_SRC), OK = new RegExp(OK_SRC, 'g');
/** the words with nothing in between their letters; and again, with the letters that stand alone put together */
function flat(t) {
  const s = String(t ?? '').toLowerCase().replace(/['’]/g, ' '), words = s.replace(/[\p{P}\p{S}0-9]/gu, '').replace(/\s+/g, ' ').trim();
  let singles = '', was = false;
  for (const w of s.replace(/[\s\p{P}\p{S}0-9]+/gu, ' ').trim().split(' ')) { const one = [...w].length === 1; singles += (singles && !(one && was) ? ' ' : '') + w; was = one; }
  return words + ' ' + singles;
}
export const isClean = (t) => !BAD.test(flat(t).replace(OK, ' '));
/** what someone else wrote, as it may be shown: as it is, or (with words from the list) hidden behind a note */
export const shown = (t, hidden = '···') => (isClean(t) ? String(t ?? '') : hidden);
