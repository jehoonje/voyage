// Names for the bot explorers (bots.js), each one written out by hand the way people really name themselves in a game:
// a dish they like, a pet, a half sentence, a mood, a plain name, a word that sounded nice. Nothing here is put together
// from parts and nothing is added to a name afterwards (no _k, no two digits stuck on the end): that is what gave bots away.
//
// In many languages, as the players are. `lang` goes on the name tag so Japanese and Chinese characters are drawn in their
// own shapes; the letters themselves all come from the phone's own fonts. Every name is one a player could have typed
// (16 characters at most, clean.js), none is a famous person, a brand or somebody's character, and none is a rude word
// in the other languages here.
const words = (s) => s.split('\n').flatMap((l) => l.split('|')).map((s) => s.trim()).filter(Boolean);

export const BOT_NAMES = [
  { lang: 'ko', w: 40, names: words(`
    두부조림|말랑감자|김말이|떡볶이국물|누룽지|콩나물국밥|참치마요|옥수수수염|군고구마|호떡하나만|계란두판|순두부|미역줄기|꽈배기|잔치국수
    보리차|식혜한잔|약과도둑|귤까먹는중|참외|자두|살구|모과차|유자|단팥|인절미|시루떡|쑥떡|찐빵|팥빙수|묵은지|파김치|총각무|열무|부추전|김치전 뒤집기
    민트초코싫어|아이스아메|얼죽아입니다|라면은 꼬들|밥은먹었니|배고픈데|야식금지|한입만|치킨반반|돈까스 먹고옴|소금빵|마들렌|바나나우유|딸기라떼
    퇴근하고싶다|내일월요일|여기어디|길잃음|자러갑니다|비오는날|엄마몰래|5분만 더|주말어디감|월급날까지|이불밖은추워|졸려죽겠네|출근길|막차놓침|알람끔
    천천히갑니다|구경만할게요|뉴비에요|초보입니다|길치|산책중|그냥걷기|바다보러옴|노을맛집|별보러가자|낮잠|하품|멍|아무거나|이름뭐하지|닉네임고민|지나가던사람
    서연|민재|도윤|하준이|지우개|은채|수아|예준|현우|유진|재희|태오|나연이|승민|다인|소율|준서아빠|지호맘|막내|둘째딸|삼남매첫째|동네형|옆집누나|김대리|박씨
    보리네|초코아빠|콩이누나|치즈냥|고등어냥이|시고르자브종|뚱냥이집사|햄찌|거북이|수달|너구리아님|오리|참새|두더지|고라니|펭귄걸음|코끼리코|달팽이
    윤슬|노을|새벽|봄|이슬비|소나기|첫눈|도토리|솔방울|민들레|모래알|조약돌|물결|바람개비|하늘소|반딧불|은하|구름한점|달밤|여름밤|시월
    ㅇㅅㅇ|ㅎㅎ|음..|흠냐|에헴|뀨|호잇|룰루|둥둥|데굴|꼬물|몽글|쭈글|와다다|어슬렁|두리번|빼꼼
    손시려|양말한짝|단추|우산없음|안경닦이|지우개똥|연필심|서랍속|빨래널기|설거지싫어|분리수거|방구석|옥상|골목길|자전거탄다|버스정류장|할머니댁
    감귤농장|제주사람|부산갈매기|강릉가고파|대전사는데|춘천|목포|전주비빔`) },
  { lang: 'en', w: 24, names: words(`
    toast|butterbean|pancakes|soggy cereal|leftover pizza|dumpling|noodle|pickle|biscuit|crumbs|gravy|miso|peaches|plum|fig|mango|oatmilk|jam jar|sourdough|cinnamon|pretzel|waffles|spuds|beans|soup time|extra cheese|sesame
    milo|nora|Theo|hazel|jules|Maya|ben|Isla|otto|wren|sam|Elliot|june|ruby|Finn|Priya|Callum|Tess|dev|Marcus|ellie|Amara|joss|Kit|Leah
    lost again|where am i|just looking|brb tea|one more hill|five more min|sleepy|half asleep|no map|slowpoke|wrong way|out of snacks|i like rocks|hi its me|not a morning|tired dad|mom of 3|dadjokes|nightshift|day off|its raining
    moss|pebble|driftwood|puddle|fern|lichen|cricket|minnow|tadpole|heron|magpie|otter|badger|moth|barnacle|gosling|sparrow|marlo|juniper|thistle|clover|birch|foggy|drizzle|dusk
    old boots|left sock|wool hat|teaspoon|paperclip|bikes|Tuesday|sundays|attic|porch light|backseat|kettle|lanky|grumble|wobble|hmm|oh well|meh|yawn|zigzag`) },
  { lang: 'ja', w: 20, names: words(`
    おにぎり|たまごやき|からあげ|みそしる|プリン|大福|だんご|焼きそば|えだまめ|たくあん|もなか|ようかん|メロンパン|カレーの日|うどん派|そば湯|納豆|梅干し|いくら丼|ほうじ茶|麦茶|みかん|すいか|あんこ|コロッケ
    はると|ゆい|そうた|さくら|みお|けんじ|ひなた|りく|あおい|なつみ|こはる|たくみ|まゆ|ゆうと|しおり
    ねむい|おなかすいた|まいご|さんぽ中|ひまじん|のんびり|ぼーっと|明日から本気|寝落ち|帰りたい|雨やだ|週末まだ?|つりびと|初心者です|とりあえず
    ねこ|しばいぬ|たぬき|かもめ|すずめ|ひつじ|くらげ|かめ吉|こむぎ|きなこ|ごましお|つくし|どんぐり|まつぼっくり|こもれび|夕焼け|月夜|そよかぜ|みずたまり|しおかぜ
    ふわふわ|もぐもぐ|ころころ|てくてく|へへ|うーん|てへ|長ぐつ|えんぴつ|あまがさ|つうがくろ|おばあちゃん子`) },
  { lang: 'zh', w: 5, names: words(`
    小笼包|豆浆油条|番茄炒蛋|糖葫芦|珍珠奶茶|蛋挞|芋圆|酸梅汤|阿明|小雨|晓雯|子轩|好困啊|迷路了|散步中|不想上班|下雨天|晚风|蒲公英|小石头|慢慢走|路过|桂花糕|西瓜皮|月亮`) },
  { lang: 'es', w: 4, names: words(`
    churros|tortilla|Lucía|Mateo|empanada|Sofi|abuelita|caracol|nublado|tengo sueño|Javi|aguacate|mermelada|Camila|lunes otra vez|Nico|manzanilla|perdido`) },
  { lang: 'pt', w: 2, names: words(`brigadeiro|Thiago|saudade|pão de queijo|Bia|cafezinho|João|chuva|preguiça`) },
  { lang: 'fr', w: 3, names: words(`croissant|Camille|Hugo|tartine|pamplemousse|Léa|chaussette|Margaux|flaque|un café|Bastien|coquillage|dimanche`) },
  { lang: 'de', w: 2, names: words(`Brezel|Lukas|Pfannkuchen|Jonas|Hanna|Kartoffel|Regenwetter|Mia|Feierabend|Apfelstrudel|Emil`) },
  { lang: 'it', w: 1, names: words(`Giulia|gnocchi|Matteo|focaccia|pioggia|Chiara|cornetto`) },
  { lang: 'vi', w: 2, names: words(`phở bò|bánh mì|Minh|Linh|trà đá|Hương|buồn ngủ|cà phê sữa|Tuấn`) },
  { lang: 'id', w: 2, names: words(`nasi goreng|Dewi|Bayu|es teh|kerupuk|Putri|ngantuk|martabak|hujan`) },
  { lang: 'th', w: 2, names: words(`ส้มตำ|ชาเย็น|มะม่วง|ง่วงนอน|ข้าวเหนียว|น้ำฝน|ต้นไม้`) },
  { lang: 'ru', w: 2, names: words(`пельмени|Маша|блины|Саша|облако|Лёва|чайник|ёжик|Катя|дождь`) },
  { lang: 'pl', w: 1, names: words(`Zosia|pierogi|Kuba|Ola|herbata|jeżyk`) },
  { lang: 'sv', w: 1, names: words(`Linnea|kanelbulle|Axel|Freja|Nils|regn`) },
  { lang: 'tr', w: 1, names: words(`simit|Elif|çay|Deniz|baklava|Emre`) },
];

const KEEP = 160, KEY = 'echo-bot-names';
const deviceStore = {
  read() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
  write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* not kept */ } },
};

/** hands out names. A name met is not met again for the next KEEP of them (kept on this device, so not after closing
 *  the game either), and no more than two of those about at once are in the same language. */
export function createNames({ rand = Math.random, store = deviceStore } = {}) {
  const got = store.read();
  const met = Array.isArray(got) ? got.filter((s) => typeof s === 'string').slice(-KEEP) : [];
  return {
    /** about: the ones already here, as [{ name, lang }] → { name, lang } */
    next(about = []) {
      const here = about.map((o) => o.name), open = [];
      for (const g of BOT_NAMES) {
        if (about.filter((o) => o.lang === g.lang).length >= 2) continue;
        const names = g.names.filter((n) => !met.includes(n) && !here.includes(n));
        if (names.length) open.push({ g, names });
      }
      let r = rand() * open.reduce((s, o) => s + o.g.w, 0), o = open[0];
      for (o of open) if ((r -= o.g.w) < 0) break;
      const name = o.names[Math.floor(rand() * o.names.length)];
      met.push(name); if (met.length > KEEP) met.splice(0, met.length - KEEP);
      store.write(met);
      return { name, lang: o.g.lang };
    },
  };
}
