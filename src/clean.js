// Words nobody may write where others read them (signs, bottle notes, names). The database holds the same list
// (text_is_clean, supabase/migrations/20261210c_safety.sql) and refuses them whatever a client sends; this is
// so the game can say so kindly first. Spaces, punctuation and digits are taken out before matching ("ㅅ1ㅂ",
// "f.u.c.k"); 시발점 (a starting point) is fine. Words that are also everyday words (보지 "to see", 걸레 "a rag")
// are left out: a false alarm on a kind note is worse than the rare rude one, which can be reported.
export const BAD_SRC = '(씨발|씨빨|씨벌|시발(?!점)|ㅅㅂ|ㅆㅂ|ㅆㅃ|병신|븅신|빙신|ㅂㅅ|좆|좃|존나|졸라|ㅈㄴ|개새끼|개새기|개색기|개색끼|개쌔끼|니미|느금|니애미|느개비|엠창|섹스|자위|강간|창녀|야동|fuck|fuk|shit|bitch|cunt|nigger|nigga|faggot|whore|slut|asshole|dick|pussy|porn|rape)';
const BAD = new RegExp(BAD_SRC);
const flat = (t) => String(t ?? '').toLowerCase().replace(/[\s\p{P}\p{S}0-9]/gu, '');
export const isClean = (t) => !BAD.test(flat(t));
/** what someone else wrote, as it may be shown: as it is, or (with words from the list) hidden behind a note */
export const shown = (t, hidden = '···') => (isClean(t) ? String(t ?? '') : hidden);
