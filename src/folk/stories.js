// What the people of the land say, ask and become (people.js: who they are). Everything here is said in two languages,
// each its own way of talking and not a translation word for word: ko and en sit side by side, one bubble to a line.
//
// A person's beats, the furthest along first: the first whose `need` are all done and which is not done itself is what
// they have to say now (and why they wear the ❗). Hearing it out does it (id), unless it waits on something:
//   ask    two answers to choose from: the first goes ahead, the second leaves it for later (no: what they say then)
//   deed   something to do first: 'race' to the flag, 'still' ten seconds without moving, 'bring' (bring: [item, how many])
//          to give, 'emote' (emote: any one of these) to do with them, 'find' (find: [prop, how many]) to look for about them
//          (after / lost / short: what they say when it is done, lost, or you haven't enough)
//   skip   { if, n }: the first n bubbles are left out when you have heard them already
//   give   a reward (rewards.js); end: the story's end, everyone together (ENDS)
// {dir} and {km}: which way and how far the story goes on from there.
// The first four stories are written out here; the others are tales (tales/*.js), put together below (tale).
import T1 from './tales/a.js';
import T2 from './tales/b.js';
import T3 from './tales/c.js';
import T4 from './tales/d.js';
import { FIRST, FIRST_BEATS, FIRST_IDLE, FIRST_QUEST, FAVOUR } from './first.js';

const b = (id, ko, en, more = {}) => ({ id, ko, en, need: [], ...more });
const LATER = { ko: '다음에요', en: 'Maybe later' };

export const BEATS = {
  /* ------------------------------------------------ 1. 맡아 둔 옆자리 */
  mandeok: [
    b('md2', ['뭐?', '기름을 연화가 썼다고?', '...', '사십 년을.', '허.', '그 할멈은. 온대?', '...저기 오는 거 저거 누구야.'],
      ['What?', 'YEONHWA used the oil?', '...', 'Forty years.', 'Hah.', 'And her? Is she coming?', "...who's that walking over here."], { need: ['yh1'], end: 1 }),
    b('md1', ['거긴 자리 있어.', '사십 년째 맡아 둔 거라.', '...', '자네 다리 튼튼해 보이네.', '이 쪽지 좀 전해 줘. 콩 심는 할멈한테.', '{dir} {km}. 굴뚝 있는 집이야.'],
      ["That one's taken.", 'Forty years now.', '...', "You've got good legs on you.", 'Take this note for me. To the old lady with the beans.', '{km} {dir}. House with a chimney.'],
      { ask: { ko: ['전해 줄게요', LATER.ko], en: ["I'll take it", LATER.en] }, no: { ko: ['그래.', '사십 년도 기다렸는데 뭐.'], en: ['Fine.', "I've waited forty years."] } }),
  ],
  boksun: [
    b('bs1', ['쪽지?', '이리 내 봐.', '...', '"밥은 먹었나."', '사십 년 만에 한다는 말이 이거냐.', '됐고 이거나 가져가. 하나 더 만들어 둔 거야.', '그 영감 주려던 거 아니다.', '답장은 다리 쪽 꼬맹이한테 줬다. {dir} {km}.'],
      ['A note?', 'Give it here.', '...', '"Have you eaten."', "Forty years and THAT'S what he comes up with?", 'Whatever. Take this. I made a spare.', 'It was NOT for him.', 'The kid by the bridge has my answer. {km} {dir}.'], { need: ['md1'], give: 'chair' }),
    b('bs0', ['그 영감 아직도 거기 있냐.', '다리 멀쩡하면 지가 오라 그래.', '콩 까느라 바빠.', '누구긴. 의자 지키는 영감. {dir} {km}.'],
      ["He's still out there?", 'His legs work. Tell him to walk over himself.', "I've got beans to shell.", 'Who? The old man guarding a chair. {km} {dir}.'], { not: 'md1' }),
  ],
  eden: [
    b('ed1', ['있잖아 있잖아', '비밀 하나 알려 줄까?', '둘이 쪽지 내용이 똑같아', '진짜 글자까지 똑같다니까ㅋㅋ', '근데 왜 싸웠는지는 아무도 몰라', '아 연화 할머니는 알걸?', '등 고치는 집. {dir} {km}', '얼른 가 봐!'],
      ['psst psst', 'wanna know a secret', 'their notes say the SAME THING', 'like word for word haha', 'but nobody knows why they even fought', 'oh wait. Yeonhwa might', 'the lamp fixing lady. {km} {dir}', 'go go go'], { need: ['bs1'], skip: { if: 'ed0', n: 4 } }),
    b('ed0', ['있잖아 있잖아', '비밀 하나 알려 줄까?', '둘이 쪽지 내용이 똑같아', '진짜 글자까지 똑같다니까ㅋㅋ', '누구냐고?', '{dir} {km}에 가 보면 알아!'],
      ['psst psst', 'wanna know a secret', 'their notes say the SAME THING', 'like word for word haha', 'who? lol', "go {km} {dir}. you'll see"], { not: 'bs1' }),
  ],
  yeonhwa: [
    b('yh1', ['그날 그 기름이요.', '사실 제가 썼어요.', '...', '두 분은 서로가 다 쓴 줄 알고 싸우신 거예요.', '사십 년째 말을 못 했네요.', '이거 받으세요. 같은 기름이에요. 오래가요.', '만덕 씨한테 전해 주실래요? {dir} {km}예요.', '제가 썼다고요.'],
      ['That lamp oil, back then.', 'It was me who used it.', '...', 'Each of them thought the other had finished it. That was the whole fight.', "And I've kept quiet for forty years.", 'Here. The same oil. It lasts.', 'Would you tell Mandeok for me? {km} {dir}.', 'That it was me.'], { need: ['ed1'], give: 'oil' }),
    b('yh0', ['어머, 손님이네요.', '잠깐만요. 심지 좀 다듬고요.', '...', '저 할 말이 있긴 한데...', '아직은 못 하겠어요.', '{dir} {km}쯤에 있는 사람부터 만나 보실래요?'],
      ['Oh my, a visitor.', 'One moment, just trimming this wick.', '...', 'There is something I should say...', "but I can't yet.", 'Would you go and see someone first? {km} {dir}.'], { not: 'ed1' }),
  ],
  /* ------------------------------------------------ 2. 지기 싫은 두 사람 */
  taeo: [
    b('to2', ['왔어?', '미루가 먼저 같이 뛰재', '같은 신발 신고', '...', '이번엔 신발 끈 안 풀려', '진짜야', '심판은 네가 봐 줘'],
      ['hey', 'Miru asked ME to run', 'same shoes and everything', '...', 'laces are staying tied this time', 'really', "you're the judge ok"], { need: ['sd1'], end: 2 }),
    b('to1', ['야, 너 좀 빨라 보인다?', '저 깃발까지 한판 어때', '지는 사람이 장작 줍기야', '아 잠깐만, 신발 끈'], ['hey', 'race you to that flag', 'loser gets firewood', 'wait hold on. shoelace'],
      { ask: { ko: ['좋아, 뛰자', LATER.ko], en: ["You're on", LATER.en] }, no: { ko: ['왜, 질까 봐?'], en: ['scared?'] }, deed: 'race',
        after: { ko: ['아', '신발 끈', '진짜 신발 끈 때문이라니까', '그래 인정, 너 빠르네', '근데 나도 못 이기는 애가 하나 있어', '신발 만드는 미루라고. {dir} {km}', '내가 이런 말 했다고 하지는 마라'],
          en: ['ugh', 'shoelace', 'it was literally the shoelace', "ok fine you're fast", "there's one person i can't beat though", 'Miru. makes shoes. {km} {dir}', 'do NOT tell her i said that'] },
        lost: { ko: ['하하 봤지!', '내가 이겼다', '장작은 봐줄게', '근데 나도 못 이기는 애가 하나 있어', '신발 만드는 미루라고. {dir} {km}', '내가 이런 말 했다고 하지는 마라'],
          en: ['LMAO', 'i win', "i'll let the firewood slide", "there's one person i can't beat though", 'Miru. makes shoes. {km} {dir}', 'do NOT tell her i said that'] } }),
  ],
  miru: [
    b('mi1', ['걔 또 끈 풀렸다 그러지?', '그거 내가 묶어 준 건데.', '(하품)', '이거 신어 봐. 새로 지은 거야.', '...', '사실 다음엔 한번 져 줄까 고민 중이야.', '봉구 아저씨한테 물어봐 줘. {dir} {km}.', '언덕에서 맨날 혼자 중계하는 아저씨.'],
      ["He's blaming the laces again, huh?", 'I tied those.', '(yawns)', 'Here, try these on. Just finished them.', '...', "Honestly I'm thinking of letting him win one.", 'Ask Bonggu what he thinks. {km} {dir}.', 'The guy on the hill commentating to nobody.'], { need: ['to1'], give: 'wind' }),
    b('mi0', ['신발?', '그냥은 안 줘.', '태오랑 한번 뛰고 와. {dir} {km}.', '(하품)'], ['Shoes?', "I don't just give them out.", 'Go race Taeo first. {km} {dir}.', '(yawns)'], { not: 'to1' }),
  ],
  bonggu: [
    b('bg1', ['자, 지금 한 분이 언덕을 올라오고 계십니다!', '어, 어, 힘을 냅니다!', '올라왔습니다!!', '네? 한번 져 주면 어떻겠냐고요?', '...', '제가요, 결승선 바로 앞에서 넘어진 사람입니다.', '그때 누가 일부러 져 줬으면 아직도 속상했을 거예요.', '아, 그리고 순덕 할머니께 신발 탓 아니라고 좀 전해 주세요!', '{dir} {km}입니다!'],
      ['AND we have someone coming up the hill!', 'ohhh, ohhhhh', "THEY'VE DONE IT!!", 'Sorry? Should she let him win?', '...', "Folks, I'm the guy who fell right before the finish line.", "If someone had LET me win that day, I'd still be sore about it.", 'Oh and one more thing! Tell Sundeok it was never the shoes!', "That's {km} {dir}!!"], { need: ['mi1'], skip: { if: 'bg0', n: 3 } }),
    b('bg0', ['자, 지금 한 분이 언덕을 올라오고 계십니다!', '어, 어, 힘을 냅니다!', '올라왔습니다!!', '혹시 선수세요? 그럼 {dir} {km}로 가 보셔야죠!'],
      ['AND we have someone coming up the hill!', 'ohhh, ohhhhh', "THEY'VE DONE IT!!", 'Are you a racer?! Then the place to be is {km} {dir}!'], { not: 'mi1' }),
  ],
  sundeok: [
    b('sd1', ['나는 일흔둘에도 담 넘는다.', '넌 젊은 게 걸어 다니냐.', '뭐? 봉구가 그래?', '신발 탓이 아니래?', '...', '이 할미가 그 밑창을 몇 년을 고쳤는데.', '자. 이거 신고 뛰어. 통통 튄다.', '태오 그놈한테 가 봐라. {dir} {km}. 오늘 볼 만할 거다!'],
      ['Seventy-two and I still hop fences.', 'And you, at your age, you WALK?', 'What? Bonggu said that?', "It wasn't the shoes?", '...', 'I spent YEARS fixing that sole.', "Here. Run in these. They've got bounce.", "Go see that Taeo. {km} {dir}. It'll be a good one today!"], { need: ['bg1'], skip: { if: 'sd0', n: 2 }, give: 'bouncy' }),
    b('sd0', ['나는 일흔둘에도 담 넘는다.', '넌 젊은 게 걸어 다니냐.', '뛰어 뛰어!', '{dir} {km}까지 뛰었다 와!'], ['Seventy-two and I still hop fences.', 'And you, at your age, you WALK?', 'Run, run!', 'Off you go, {km} {dir}!'], { not: 'bg1' }),
  ],
  /* ------------------------------------------------ 3. 반쪽짜리 지도 */
  garam: [
    b('gr2', ['네?', '나머지 반쪽을 스승님이 갖고 계신다고요?', '화나신 게 아니라 보고 싶다고 하셨다고요?', '...', '저 길 잃은 거 맞아요.', '삼 년 전부터요.', '어, 저기 오시는 분...'],
      ['Wait.', 'Seori has the other half?', "And she's not angry? She MISSES me?", '...', 'okay. I am lost.', 'I have been for three years.', 'oh. is that...'], { need: ['dd1'], end: 3 }),
    b('gr1', ['저 길 잃은 거 아니에요.', '지도가 이상한 거예요.', '...혹시 여기가 어디예요?', '스승님이 주신 지도라 틀릴 리가 없거든요.', '근데 강이 여기서 뚝 끊겨요.', '스승님께 한번만 여쭤봐 주실래요? {dir} {km}요.', '제가 부탁했다고는 하지 마시고요.'],
      ["I'm not lost", 'the map is wrong', '...where is this, by the way?', "My teacher gave me this map, so it can't be wrong.", 'But the river just stops. Right here.', 'Could you ask her about it? {km} {dir}.', "And please don't say I sent you."],
      { ask: { ko: ['물어볼게요', LATER.ko], en: ["I'll ask her", LATER.en] }, no: { ko: ['아 네.', '저 진짜 길 잃은 거 아니에요.'], en: ['Oh. Sure.', "I'm really not lost, though."] } }),
  ],
  seori: [
    b('se1', ['방금 열네 걸음 오셨어요.', '보통은 열여섯이거든요.', '다리가 기시네요.', '가람이가 물어보라던가요?', '아니라고 하라고 했죠?', '...', '나머지 반쪽은 제가 갖고 있어요. 달라고만 하면 줄 건데, 삼 년째 안 오네요.', '이건 심부름값이에요. 멀리까지 보여요.', '{dir} {km}, 유적에 마루라는 애가 있어요.', '가람이한테 무슨 말을 하고 다니는지 들어 봐 주세요.'],
      ['That took you fourteen steps.', 'Most people need sixteen.', 'Long legs.', 'Garam sent you, didn\'t he?', 'And told you to say he didn\'t.', '...', "I have the other half. He only has to ask. It's been three years.", 'This is for your trouble. You can see a long way with them.', "There's a kid named Maru at the ruins. {km} {dir}.", "Find out what he's been telling Garam."], { need: ['gr1'], skip: { if: 'se0', n: 3 }, give: 'glasses' }),
    b('se0', ['방금 열네 걸음 오셨어요.', '보통은 열여섯이거든요.', '다리가 기시네요.', '혹시 지도 들고 헤매는 사람 보셨어요?', '{dir} {km}쯤에 있을 텐데요.'],
      ['That took you fourteen steps.', 'Most people need sixteen.', 'Long legs.', 'Have you seen someone wandering around with a map?', 'He should be about {km} {dir}.'], { not: 'gr1' }),
  ],
  maru: [
    b('ma1', ['야 들어 봐', '서리 쌤이 그러는데', '가람 형 신발도 거꾸로 신는대', '나도 몰라, 들은 거야', '...', '아 알았어. 내가 지어냈어.', '쌤은 그냥 보고 싶다 그랬어.', '근데 형한테는 쌤이 화났다고 했어', '...미안', '도담 아줌마가 그 강 끝을 봤대. {dir} {km}. 진짜야 이건.'],
      ['ok listen', 'Seori says', 'Garam wears his SHOES backwards too', "i don't know, that's just what I heard", '...', 'ok FINE. I made it up.', 'She only said she misses him.', 'and I told him she was mad', '...sorry', 'Dodam saw where the river ends. {km} {dir}. this ones real I swear'], { need: ['se1'] }),
    b('ma0', ['쉿', '지금 메아리한테 길 묻는 중', '...', '대답했다!', '{dir} {km}로 가래', '나도 몰라, 들은 거야'], ['shhh', "I'm asking the echo for directions", '...', 'IT ANSWERED', 'it says go {km} {dir}', "i don't know, that's just what I heard"], { not: 'se1' }),
  ],
  dodam: [
    b('dd1', ['.........', '후.', '미안해요, 숨 참는 중이었어요.', '강이 끝나는 데요? 봤어요. 물속에서요.', '말로 하면 놓쳐요. 숨으로 들어야 해요.', '저랑 같이 열만 세 볼래요? 움직이지 말고요.'],
      ['.........', 'Hah.', 'Sorry, I was holding my breath.', 'Where the river ends? I saw it. From underwater.', "You'd miss it if I just told you. You have to be still for it.", 'Count to ten with me? No moving.'],
      { need: ['ma1'], skip: { if: 'dd0', n: 3 }, ask: { ko: ['해 볼게요', LATER.ko], en: ["Let's try", LATER.en] }, no: { ko: ['천천히 해요.', '바다는 어디 안 가요.'], en: ['No rush.', "The sea isn't going anywhere."] }, deed: 'still',
        after: { ko: ['후우.', '잘하시네요.', '들렸죠? 물소리가 여기서 하나 더 겹쳐요.', '그 강, 바로 여기서 바다가 돼요. 반쪽 두 장을 맞대면 보일 거예요.', '이건 숨이 모자랄 때 쓰세요.', '가람 씨한테 가 주세요. {dir} {km}예요.'],
          en: ['Phew.', "You're good at this.", 'You heard it, right? Two waters, one on top of the other.', 'That river turns into the sea right here. Put the two halves together and it shows.', "This is for when your breath won't stretch.", 'Go tell Garam. {km} {dir}.'] },
        lost: { ko: ['아, 움직이셨어요.', '괜찮아요. 다들 그래요.', '다시 해 봐요.'], en: ['Ah, you moved.', "That's okay. Everyone does.", 'Try again whenever.'] }, give: 'tank' }),
    b('dd0', ['.........', '후.', '미안해요, 숨 참는 중이었어요.', '숨은요, 급하면 더 짧아져요.', '볼일부터 보고 오세요. {dir} {km}에서 누가 기다릴 거예요.'],
      ['.........', 'Hah.', 'Sorry, I was holding my breath.', 'Breath gets shorter when you rush, you know.', "Finish your errand first. Someone's waiting {km} {dir}."], { not: 'ma1' }),
  ],
  /* ------------------------------------------------ 4. 꺼지지 않는 불 */
  noah: [
    b('no2', ['...', '형?', '형이야?', '...', '나 안 잤어', '진짜야'], ['...', 'bro?', 'is that you?', '...', "i wasn't asleep", 'i swear'], { need: ['gj1'], end: 4 }),
    b('no1', ['나 안 자', '눈만 감고 있었어', '진짜...', '진짜로...', '이 불 꺼지면 안 돼', '우리 형이 이거 보고 찾아오거든', '근데 나무가 다 떨어졌어', '장작 다섯 개만 줄 수 있어?'],
      ['not asleep', 'just resting my eyes', 'i swe', 'swwea', "fire can't go out", "it's how my brother finds his way back", "but i'm out of wood", 'can you spare 5...'],
      { ask: { ko: ['장작 5개 주기', LATER.ko], en: ['Give 5 wood', LATER.en] }, no: { ko: ['응, 괜찮아', '나 안 자'], en: ['ok', 'not asleep'] }, deed: 'bring', bring: ['wood', 5],
        short: { ko: ['...없구나', '저쪽에 나무 많아', '조금만 베어다 줘', '나 안 자고 있을게'], en: ["...you don't have 5", 'lots of trees over there', 'just chop some', "i'll be awake"] },
        after: { ko: ['오', '살았다. 고마워', '장수 아저씨네 진짜 큰 장작이 있대', '졸려... 아니, 바빠서 못 가지러 갔어', '{dir} {km}', '나 안 잔다니까'], en: ['oh', 'lifesaver', 'Jangsu has this HUGE log', "but i'm too sleep. busy. too busy", '{km} {dir}', 'not asleep'] } }),
  ],
  jangsu: [
    b('js1', ['이놈은 십오 분 탄다.', '저놈은 오 분.', '너는?', '노아가 보냈다고?', '이제야.', '그놈 형이 석 달 전에 부탁해 둔 거다.', '하나는 네가 써라. 제일 큰 놈이다.', '노아 건 내가 지고 간다.', '형은 산꼭대기에 있다. {dir} {km}. 그만 내려오라고 해라.'],
      ['This one burns fifteen minutes.', 'That one, five.', 'You?', 'Noah sent you?', 'About time.', 'His brother ordered it three months back.', 'Take one. The biggest.', "I'll carry Noah's myself.", 'The brother is on the peak. {km} {dir}. Tell him to come down.'], { need: ['no1'], skip: { if: 'js0', n: 3 }, give: 'log' }),
    b('js0', ['이놈은 십오 분 탄다.', '저놈은 오 분.', '너는?', '불 지키는 애가 있다. {dir} {km}.', '걔부터 봐라.'], ['This one burns fifteen minutes.', 'That one, five.', 'You?', "There's a kid minding a fire. {km} {dir}.", 'See him first.'], { not: 'no1' }),
  ],
  haeyul: [
    b('hy1', ['저 아래 불 보여?', '내 동생이야.', '에이그 아직도 안 자네.', '어? 장수 아저씨가 그만 내려오래?', '...', '나 길 안 잃었어. 걔가 혼자 서는 거 보고 있었어.', '근데 보고만 있으면 뭐 해. 그치.', '내려갈게. 근데 이 꼴로 가면 걔 운다.', '금자 할머니한테 조끼 얘기 좀 해 줄래? {dir} {km}.'],
      ['See that fire down there?', "That's my little brother.", 'Aish, still up.', 'Huh? Jangsu says come down?', '...', "I'm not lost. I was watching him stand on his own.", "But what good is just watching, right.", "I'll go. But if he sees me like this he'll cry.", 'Could you ask Geumja about the vests? {km} {dir}.'], { need: ['js1'], skip: { if: 'hy0', n: 3 } }),
    b('hy0', ['저 아래 불 보여?', '내 동생이야.', '에이그 아직도 안 자네.', '가까이 가게 되면 안부 좀. {dir} {km}야.', '내가 여기 있단 말은 말고.'],
      ['See that fire down there?', "That's my little brother.", 'Aish, still up.', 'If you pass by, check on him for me. {km} {dir}.', "Don't tell him I'm up here."], { not: 'js1' }),
  ],
  geumja: [
    b('gj1', ['옷이 그게 뭐냐.', '늑대가 웃겠다.', '이리 와 봐, 솔기 터졌어. 이걸 옷이라고.', '조끼? 둘이 같이 와야 준다니까.', '...내려온다고?', '진작 그럴 것이지.', '두 벌은 내가 갖다 입힌다. 넌 이거 입어.', '세 겹 누볐다. 늑대 이빨도 좀 덜 들어가.', '얼른 가 봐. {dir} {km}. 불 앞에 다 모였겠다.'],
      ['What are you wearing?', 'A wolf would laugh.', "Come here, that seam's split. Call that a coat.", 'The vests? I said they come TOGETHER or not at all.', "...he's coming down?", 'Took him long enough.', "I'll put the two on them myself. You wear this.", 'Three layers. Even a wolf has to work for it.', "Go on now. {km} {dir}. They'll all be at the fire."], { need: ['hy1'], skip: { if: 'gj0', n: 3 }, give: 'quilt' }),
    b('gj0', ['옷이 그게 뭐냐.', '늑대가 웃겠다.', '이리 와 봐, 솔기 터졌어. 이걸 옷이라고.', '바쁘니까 얼른 가. {dir} {km}. 거기도 옷 얇은 놈 하나 있다.'],
      ['What are you wearing?', 'A wolf would laugh.', "Come here, that seam's split. Call that a coat.", "I'm busy, off you go. {km} {dir}. There's another one there dressed for summer."], { not: 'hy1' }),
  ],
};

/** what each says when there is nothing new (a tap): before their part is over, and once the story has ended */
export const IDLE = {
  mandeok: [{ ko: ['아직 안 왔지?', '괜찮아. 난 시간 많아.'], en: ['Not here yet?', "That's fine. I've got time."] }, { ko: ['앉아.', '그 자리 이제 자네 거야.'], en: ['Sit.', "That one's yours now."] }],
  boksun: [{ ko: ['뭘 봐.', '콩 처음 봐?'], en: ['What are you looking at.', 'Never seen a bean?'] }, { ko: ['이 영감 의자 먼지 두 번 턴 거 봤냐.', '아직도 저런다.'], en: ['Did you see him dust that chair? Twice?', 'Still does it.'] }],
  eden: [{ ko: ['내가 다 읽는 거 둘은 몰라ㅋㅋ', '비밀이야'], en: ["they don't know i read them lol", "don't tell"] }, { ko: ['헐 둘이 같이 앉았어', '나 이제 할 일이 없네ㅋㅋ'], en: ["oh wow they're SITTING TOGETHER", "guess i'm unemployed now lol"] }],
  yeonhwa: [{ ko: ['심지는요, 자주 다듬어야 해요.', '말도 그렇더라고요.'], en: ['A wick needs trimming often.', 'So do words, I find.'] }, { ko: ['두 분 같이 앉으셨다면서요?', '...다행이에요. 정말.'], en: ['They sat down together, I hear?', "...I'm so glad. Truly."] }],
  taeo: [{ ko: ['아 신발 끈', '아니 진짜라니까'], en: ['ugh shoelace', 'no seriously'] }, { ko: ['내가 이겼다니까', '진짜로', '걔 말 믿지 마'], en: ['i won', 'really', "don't listen to her"] }],
  miru: [{ ko: ['(하품)', '발 편해?'], en: ['(yawns)', 'Shoes good?'] }, { ko: ['걔가 이겼대?', '(하품)', '그래 그럼.'], en: ['He said he won?', '(yawns)', 'Sure, okay.'] }],
  bonggu: [{ ko: ['바람이 붑니다!', '구름이 갑니다!', '관중은 없습니다!'], en: ['WIND is blowing!', 'CLOUDS are moving!', "THERE'S NOBODY HERE!!"] }, { ko: ['무승부입니다!', '제 마음속에선 무승부예요!'], en: ["IT'S A TIE!", 'IN MY HEART IT IS A TIE!!'] }],
  sundeok: [{ ko: ['무릎 아껴서 뭐 하냐.', '닳으라고 있는 거다.'], en: ['Saving your knees for what?', "They're there to wear out."] }, { ko: ['봤지!', '내 밑창이 저렇게 뛴다!'], en: ['See that!', "That's MY sole going!"] }],
  garam: [{ ko: ['아니 이쪽이 북쪽...', '...이 아니네요.'], en: ['So this way is north...', "...it isn't."] }, { ko: ['지도요?', '이제 안 봐요. 같이 가면 되거든요.'], en: ['The map?', "Don't need it. I've got company now."] }],
  seori: [{ ko: ['저 봉우리까지 이천삼백 걸음이에요.', '제 걸음으로요.'], en: ['Two thousand three hundred steps to that peak.', 'My steps.'] }, { ko: ['가람이까지 두 걸음이에요.', '재 봤어요.'], en: ['Two steps to Garam.', 'I measured.'] }],
  maru: [{ ko: ['비밀 하나 줄까?', '...없어. 진짜 없어.'], en: ['want a secret?', '...i got nothing. for real.'] }, { ko: ['나 이제 거짓말 안 해', '이것도 진짜야'], en: ["i don't lie anymore", 'this is also true'] }],
  dodam: [{ ko: ['.........', '후.', '아, 또 왔네요.'], en: ['.........', 'Hah.', 'Oh, you again.'] }, { ko: ['소풍 좋죠.', '숨이 절로 길어져요.'], en: ['A picnic is nice.', 'Breath gets longer by itself.'] }],
  noah: [{ ko: ['안 자', '...안 잔다고'], en: ['awake', '...i said awake'] }, { ko: ['zzz', '...', '안 자'], en: ['zzz', '...', 'nt aslep'] }],
  jangsu: [{ ko: ['두드려 봐라.', '맑은 소리 나는 놈이 오래 탄다.'], en: ['Knock on it.', 'Clear sound burns long.'] }, { ko: ['잘 탄다.'], en: ['Burns well.'] }],
  haeyul: [{ ko: ['불 흔들리지?', '바람 부나 보다.'], en: ['See it flicker?', 'Must be windy down there.'] }, { ko: ['쉿.', '잔다.', '석 달 만에.'], en: ['Shh.', "He's asleep.", 'First time in three months.'] }],
  geumja: [{ ko: ['소매 뒤집어 봐.', '내 그럴 줄 알았다.'], en: ['Turn that sleeve out.', 'I knew it.'] }, { ko: ['둘 다 등이 뜨뜻하지?', '그게 옷이다.'], en: ['Warm backs, both of you?', "THAT'S a garment."] }],
};

/** the stories: the order their beats go in, and how each ends. at: whose place they come together at; who: who comes; then:
 *  whom to look for next, and what is said of them there once the story has ended */
export const STORIES = [
  { id: 1, name: { ko: '맡아 둔 옆자리', en: 'A Seat Kept' }, path: [['mandeok', 'md1'], ['boksun', 'bs1'], ['eden', 'ed1'], ['yeonhwa', 'yh1'], ['mandeok', 'md2']], at: 'mandeok', who: ['mandeok', 'boksun'],
    end: { ko: '둘이 나란히 앉아 있고, 이제 빈 의자는 지나가는 사람 몫이에요.', en: 'They sit side by side, and the empty chair is for whoever comes by.' },
    then: { to: 'chorom', ko: ['{dir} {km}쯤에 풀에 이름 지어 주는 꼬마가 있더군.', '나더러 의자 할아버지래.'], en: ['There is a child about {km} {dir} who names the grass.', 'I am Grandpa Chair, apparently.'] } },
  { id: 2, name: { ko: '지기 싫은 두 사람', en: 'Two Sore Losers' }, path: [['taeo', 'to1'], ['miru', 'mi1'], ['bonggu', 'bg1'], ['sundeok', 'sd1'], ['taeo', 'to2']], at: 'taeo', who: ['taeo', 'miru'],
    end: { ko: '둘이 같은 신발을 신고 나란히 뛰어요. 누가 이겼는지는 서로 다르게 말해요.', en: 'Same shoes, side by side. Ask who won and you get two answers.' },
    then: { to: 'yeoul', ko: ['{dir} {km} 바닷가에', '편지 기다리는 애가 있어. 병으로 받는대'], en: ['on the shore {km} {dir}', "there's a kid waiting for mail. by bottle"] } },
  { id: 3, name: { ko: '반쪽짜리 지도', en: 'Half a Map' }, path: [['garam', 'gr1'], ['seori', 'se1'], ['maru', 'ma1'], ['dodam', 'dd1'], ['garam', 'gr2']], at: 'garam', who: ['garam', 'seori', 'maru', 'dodam'],
    end: { ko: '지도 두 장을 맞대니 강이 이어져요. 넷이 거기로 소풍을 가요.', en: 'Put together, the two halves join the river. The four of them have a picnic over it.' },
    then: { to: 'parang', ko: ['{dir} {km} 바닷가에요,', '거인 발자국을 찾았다는 아이가 있어요. 지도엔 없던데요...'], en: ['On the beach {km} {dir},', 'a kid says they found a giant\'s footprint. It isn\'t on the map...'] } },
  { id: 4, name: { ko: '꺼지지 않는 불', en: "The Fire That Won't Go Out" }, path: [['noah', 'no1'], ['jangsu', 'js1'], ['haeyul', 'hy1'], ['geumja', 'gj1'], ['noah', 'no2']], at: 'noah', who: ['noah', 'jangsu', 'haeyul', 'geumja'],
    end: { ko: '큰불 하나를 넷이 둘러앉아요. 노아는 이제 자도 된다는 걸 알아요.', en: 'Four of them round one big fire. Noah knows he can sleep now.' },
    then: { to: 'dalbo', ko: ['{dir} {km}에 별 세는 형이 있어', '밤에 나랑 같이 깨어 있어 줘'], en: ["{km} {dir} there's a guy who counts stars", 'he stays up with me at night'] } },
];
/** each step as a quest, in a few words and without a name: what the map lists while it is yours to do, and what the notice says
 *  when it is done. (A story's first word is no quest unless there is something to do for it: it begins one.) */
const Q = (ko, en) => ({ ko, en });
export const QUESTS = {
  bs1: Q('콩 까는 할머니에게 쪽지 전하기', 'Take the note to the bean lady'), ed1: Q('다리 옆 꼬마에게 답장 묻기', 'Ask the kid by the bridge for the reply'), yh1: Q('등 고치는 집에서 그날 일 듣기', 'Hear what happened, at the lamp mender’s'), md2: Q('빈 의자 옆 할아버지에게 알려 주기', 'Tell the old man by the empty chair'),
  to1: Q('깃발까지 달리기 시합하기', 'Race to the flag'), mi1: Q('신발 만드는 사람 찾아가기', 'Find the shoemaker'), bg1: Q('언덕 위 중계 아저씨에게 물어보기', 'Ask the announcer on the hill'), sd1: Q('밑창 고치는 할머니에게 말 전하기', 'Take word to the old sole mender'), to2: Q('마지막 시합 심판 보기', 'Judge the last race'),
  se1: Q('끊긴 강을 지도 스승에게 물어보기', 'Ask the map teacher about the broken river'), ma1: Q('유적의 아이가 한 말 알아보기', 'Find out what the kid at the ruins said'), dd1: Q('바닷가에서 10초 숨죽이기', 'Hold still for ten seconds by the sea'), gr2: Q('길 잃은 제자에게 알려 주기', 'Tell the lost pupil'),
  no1: Q('꺼져 가는 불에 장작 5개 주기', 'Give five wood to a dying fire'), js1: Q('나무꾼에게 큰 장작 받기', 'Get a great log from the woodcutter'), hy1: Q('산꼭대기의 형에게 말 전하기', 'Take word to the brother on the peak'), gj1: Q('누비옷 할머니에게 조끼 묻기', 'Ask the quilter about the vests'), no2: Q('불가로 돌아가기', 'Go back to the fire'),
};
/* ---------------------------------------------------------------- the tales */
/** a tale, written short, made into the same beats: { id, name, end, steps, idle, then }, each text [ko, en]
 *  a step: who, q (the quest, [ko, en]; none for a mere first word), ko, en, and as above ask (the first answer), no, deed,
 *  after, lost, short, give; pre: what they say when you come before their turn, [n, ko, en]: their first n bubbles and
 *  then these (or { ko, en }: these alone) */
function tale(T) {
  const two = (a) => (a ? { ko: a[0], en: a[1] } : undefined), path = [], seen = {};
  T.steps.forEach((s, i) => {
    const id = s.who + (seen[s.who] = (seen[s.who] || 0) + 1), was = path.length ? path.at(-1)[1] : null, B = (BEATS[s.who] ||= []), q = b(id, s.ko, s.en, { need: was ? [was] : [] });
    if (s.ask) Object.assign(q, { ask: { ko: [s.ask[0], LATER.ko], en: [s.ask[1], LATER.en] }, no: two(s.no) });
    for (const k of ['deed', 'bring', 'emote', 'find', 'give']) if (s[k]) q[k] = s[k];
    for (const k of ['after', 'lost', 'short']) if (s[k]) q[k] = two(s[k]);
    if (i === T.steps.length - 1) q.end = T.id;
    if (s.pre) { const P = Array.isArray(s.pre) ? s.pre : [0, s.pre.ko, s.pre.en], n = P[0]; if (n) q.skip = { if: s.who + 0, n }; B.push(q, b(s.who + 0, [...s.ko.slice(0, n), ...P[1]], [...s.en.slice(0, n), ...P[2]], { not: was })); } else B.unshift(q);
    if (s.q) QUESTS[id] = two(s.q);
    path.push([s.who, id]);
  });
  for (const k in T.idle) { const [a, a2, z, z2] = T.idle[k]; IDLE[k] = [{ ko: a, en: a2 }, { ko: z, en: z2 }]; }
  STORIES.push({ id: T.id, name: two(T.name), path, at: T.steps[0].who, who: Object.keys(T.idle), end: two(T.end), then: T.then ? { to: T.then[0], ko: T.then[1], en: T.then[2] } : null });
}
[...T1, ...T2, ...T3, ...T4].forEach(tale);
BEATS.duri = FIRST_BEATS; IDLE.duri = FIRST_IDLE;
export const storyOf = (id) => (id ? STORIES[id - 1] : FIRST);
/** a step's words as a quest, or undefined */
export const questOf = (id) => (id === FAVOUR ? FIRST_QUEST : QUESTS[id]);

/* ---------------------------------------------------------------- where you are in it (pure: tools/folk-test.mjs) */
/** what someone has to say now that you have not heard: a beat, or null. done: { beatId: 1 } */
export function beatFor(who, done) {
  for (const q of BEATS[who] || []) if (!done[q.id] && !(q.not && done[q.not]) && q.need.every((k) => done[k]) && (!q.when || q.when())) return q;
  return null;
}
/** the next step of a story ([person, beat]), or null once it has ended */
export const nextStep = (story, done) => story.path.find(([, k]) => !done[k]) || null;
export const ended = (story, done) => !nextStep(story, done);
/** is it one of the story's own steps (rather than a word on the way) */
export const isStep = (story, id) => story.path.some(([, k]) => k === id);
/** the bubbles of a beat, as many as are new to you */
export function linesOf(q, done, ko) { const l = ko ? q.ko : q.en; return q.skip && done[q.skip.if] ? l.slice(q.skip.n) : l; }

const DIRS = { ko: ['북쪽', '북동쪽', '동쪽', '남동쪽', '남쪽', '남서쪽', '서쪽', '북서쪽'], en: ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'] };
/** which way and how far from a to b, as one says it (north is −z) */
export function wayTo(a, b_, ko) {
  const dx = b_.x - a.x, dz = b_.z - a.z, d = Math.hypot(dx, dz), i = ((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8;
  return { dir: DIRS[ko ? 'ko' : 'en'][i], km: d < 950 ? `${Math.max(1, Math.round(d / 50)) * 50}${ko ? 'm' : ' m'}` : `${(d / 1000).toFixed(1)}${ko ? 'km' : ' km'}` };
}
export const fillWay = (s, w) => s.replace('{dir}', w.dir).replace('{km}', w.km);
