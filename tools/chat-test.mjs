// Chat with the players near you (chat.js, net.js, main.js, index.html): a line is cleaned, filtered, rate-limited,
// sent on the cell channel as an 'ev' (old apps pass unknown events by), shown over the speaker's head and in a
// short list; a blocked player or a rude line is dropped on the way in. Nothing is stored.
//
//   node tools/chat-test.mjs
import fs from 'fs';
import { cleanChat, chatRefusal, bubbleSecs, CHAT_MAX, CHAT_GAP, CHAT_SAME } from '../src/chat.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

/* cleaning a line */
ok('plain text stays', cleanChat('안녕하세요!') === '안녕하세요!');
ok('whitespace collapses and trims', cleanChat('  hi \n\t there  ') === 'hi there');
ok('control and bidi characters go', cleanChat('a\u202eb\u0007c\u200bd') === 'a b c d', JSON.stringify(cleanChat('a\u202eb\u0007c\u200bd')));
ok('not a string → empty', cleanChat(42) === '' && cleanChat(null) === '' && cleanChat({}) === '');
ok(`capped at ${CHAT_MAX} characters (code points, emoji kept whole)`, Array.from(cleanChat('😀'.repeat(100))).length === CHAT_MAX && cleanChat('😀'.repeat(100)).endsWith('😀'));

/* may it go */
ok('empty refused', chatRefusal('   ', null, 0) === 'empty');
ok('rude words refused', chatRefusal('ㅅ1ㅂ 뭐야', null, 0) === 'words' && chatRefusal('f.u.c.k', null, 0) === 'words');
ok('a kind line goes', chatRefusal('같이 낚시해요', null, 10) === null);
ok('too soon after the last', chatRefusal('또', { text: '하나', at: 10 }, 10 + CHAT_GAP / 2) === 'fast');
ok('after the gap it goes', chatRefusal('또', { text: '하나', at: 10 }, 10 + CHAT_GAP + 0.01) === null);
ok('the same line again too soon', chatRefusal('하나', { text: '하나', at: 10 }, 10 + CHAT_GAP + 0.5) === 'same');
ok('the same line later is fine', chatRefusal('하나', { text: '하나', at: 10 }, 10 + CHAT_SAME + 0.1) === null);

/* the bubble */
ok('a short line hangs a few seconds', bubbleSecs('hi') > 3 && bubbleSecs('hi') < 4);
ok('a long line hangs longer, at most 9 s', bubbleSecs('가'.repeat(30)) > bubbleSecs('hi') && bubbleSecs('가'.repeat(60)) === 9);

/* net.js: sent as an event, checked on the way in */
const net = read('src/net.js');
ok('net imports the chat cleaning', /import \{ cleanChat, bubbleSecs \} from '\.\/chat\.js'/.test(net));
ok('net.chat sends an ev with e:"chat"', /chat\(text\)\s*\{[^}]*send\(\{ t: 'ev', e: 'chat', tx \}\)/.test(net));
ok('net.chat checks the words before sending', /chat\(text\)\s*\{[^}]*isClean\(tx\)/.test(net));
const recv = net.slice(net.indexOf("e === 'chat'"), net.indexOf("e === 'chat'") + 400);
ok('received lines are cleaned and filtered', /cleanChat\(m\.tx\)/.test(recv) && /isClean\(tx\)/.test(recv));
ok('a blocked player is not heard', /hidePeer\(p\.id\)/.test(recv));
ok('the line hangs over the speaker (p.say)', /p\.say = tx; p\.sayT = bubbleSecs\(tx\)/.test(recv));
ok('the game hears it as type "chat"', /onEvent\(\{ type: 'chat', from: p\.id/.test(recv));
ok('old apps: still the generic ev path (unknown e passed by)', net.indexOf("e === 'chat'") > net.indexOf("m.t === 'ev'") || /t === 'ev'/.test(net));

/* main.js and the menu */
const main = read('src/main.js'), html = read('index.html');
ok('main builds the chat', /createChat\(\{\s*send: \(tx\) => net\.chat\(tx\)/.test(main));
ok('blocked players are not listed', /isBlocked: \(id\) => safety\.peerBlocked\(id\)/.test(main));
ok('tapping a line opens the player card', /openCard: \(id\) => playerCard\.open\(id\)/.test(main));
ok('main hands chat events to the list', /m\.type === 'chat'\) \{ chat\.hear\(m\)/.test(main));
ok('the list fades in the loop', /chat\.tick\(\)/.test(main));
ok('Enter opens chat on a keyboard', /'Enter'[\s\S]{0,400}chat\.open\(\)/.test(main));
ok('Chat sits in the emote menu', /<button class="mi mi-chat" data-chat>/.test(html) && /data-chat/.test(main));

/* the Korean words */
const ko = read('src/i18n/ko.js');
for (const k of ['Chat', 'Send', 'To the people near you', 'Say something to the people near you', 'Please keep it kind', 'A moment before the next one', 'You just said that', 'Me', 'Close'])
  ok(`ko: ${k}`, ko.includes(`'${k}':`));

/* styles */
const css = read('src/style.css');
ok('the list and bar are styled', /#chatLog\{/.test(css) && /#chatBar\{/.test(css));
ok('a long bubble wraps over the head', /#names \.name\.say\{white-space:normal/.test(css));

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
