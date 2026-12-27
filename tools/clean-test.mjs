// The word check: kind notes pass, rude ones do not, and the game's lists are the database's: node tools/clean-test.mjs
import fs from 'node:fs';
import { isClean, BAD_SRC, OK_SRC } from '../src/clean.js';
let bad = 0;
const ok = (name, pass, more = '') => { if (!pass) bad++; console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${more ? ' · ' + more : ''}`); };

export const KIND = ['모자 위에 눈이 쌓였어', '모자위에 눈', '의자 위에 앉아 봐', '의자위', '상자 위 고양이', '혼자 위로 가 봤어', '다시 발견했어', '다시발견', '시발점', '여기가 시발점이야', '아저씨 발자국', '아저씨발자국', '아저씨 벌써 가요?',
  '아가씨 발이 예뻐요', '꽃씨 발아', '유리병 신기해', '유리병신기', '물병 신나게', '건강 간식', '건강간식', '한강 간다', '어머니 미안해', '어머니미안', '언니 미안', '할머니 미소', '야, 동쪽으로 가자', '야 동네 구경', '졸라맨',
  'grape', 'grapes on the hill', 'drape', 'wash it', 'push it up', 'wish it was summer', "who're you", 'who regrets it', 'Fukuoka', 'fukushima', 'pussycat', 'Dickens', 'Scunthorpe', '안녕하세요', 'hello there!', '', '나 좀 봐', 'a b c', '1 2 3', '탐험가1234', '😀 😀'];
export const RUDE = ['씨발', '씨1발', '시.발', '시 발', '씨 발놈아', '시발 뭐야', 'ㅅㅂ', 'ㅅ ㅂ', 'ㅅ1ㅂ', '병신', '병 신', '병신아', '개새끼야', '존나 웃겨', '존 나', '졸라 웃겨', '니미', '섹스', '자위', '자위하는', '강간', '야동', '좆같네',
  'fuck', 'FUCK you', 'f.u.c.k', 'f u c k', 'f u c k you', 'fu ck', 'sh1t shit', 's.h.i.t', 'bullshit', 'bitch', 'dickhead', 'rape', 'whore', 'asshole', 'pussy', 'p-o-r-n'];
const said = KIND.filter((s) => !isClean(s)), let_ = RUDE.filter((s) => isClean(s));
ok(`${KIND.length} kind ones pass`, !said.length, said.join(' | '));
ok(`${RUDE.length} rude ones do not`, !let_.length, let_.join(' | '));
ok('nothing said is fine', isClean(null) && isClean(undefined));

const dir = new URL('../supabase/migrations/', import.meta.url);
const last = fs.readdirSync(dir).sort().filter((f) => /function public\.text_is_clean/.test(fs.readFileSync(new URL(f, dir), 'utf8'))).pop();
const sql = fs.readFileSync(new URL(last, dir), 'utf8');
ok('the database has the same two lists', sql.includes(`'${BAD_SRC}'`) && sql.includes(`'${OK_SRC}'`), last);
ok('no lookbehind: an older iPhone would not start the game', !/\(\?<[=!]/.test(BAD_SRC + OK_SRC + fs.readFileSync(new URL('../src/clean.js', import.meta.url), 'utf8')));

// how far apart homes stand: the server's as the game's
const plots = fs.readdirSync(dir).sort().map((f) => fs.readFileSync(new URL(f, dir), 'utf8')).filter((s) => /function public\.homes_guard/.test(s)).pop();
const src = fs.readFileSync(new URL('../src/homes.js', import.meta.url), 'utf8'), [, H, I] = /HOUSE_R = ([\d.]+), IGLOO_R = ([\d.]+)/.exec(src);
ok('homes stand as far apart on the server as in the game', plots.split(`when 'house' then ${H} else ${I} end`).length === 3, `${H} m, ${I} m`);
// the game asks only for what it may read of a bottle nobody has opened
const may = /grant select \(([^)]+)\) on public\.bottles/.exec(fs.readFileSync(new URL('20261227d_bottle_words.sql', dir), 'utf8'))[1].split(', ');
const asks = /from\('bottles'\)\.select\('([^']+)'\)/.exec(fs.readFileSync(new URL('../src/worlddb.js', import.meta.url), 'utf8'))[1].split(',');
ok('a bottle’s words are not among what can be read of it', asks.every((c) => may.includes(c)) && !may.some((c) => /message/.test(c)));
console.log(bad ? `\n${bad} failed` : '\nall passed');
process.exitCode = bad ? 1 : 0;
