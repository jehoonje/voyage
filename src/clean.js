// Words nobody may write where others read them (signs, bottle notes, names). The database holds the same list
// (text_is_clean, supabase/migrations/20261209_abuse_guards.sql) and refuses them whatever a client sends; this is
// so the game can say so kindly first. Spaces, punctuation and digits are taken out before matching ("ㅅ1ㅂ",
// "f.u.c.k"); 시발점 (a starting point) is fine.
const BAD = /(씨발|씨빨|시발(?!점)|ㅅㅂ|ㅆㅂ|병신|ㅂㅅ|좆|개새끼|니미|느금|fuck|shit|bitch|cunt|nigger|faggot)/;
export const isClean = (t) => !BAD.test(String(t ?? '').toLowerCase().replace(/[\s\p{P}\p{S}0-9]/gu, ''));
