// Names for the bot explorers (bots.js), each one written out by hand as the ids people really pick for a game: a first name
// with a letter doubled because the plain one was taken, a name and a word, two words run together, a half sentence, a pet,
// a snack, a place, now and then a number that means something to them. Nothing here is put together from parts in the
// code, and no ending comes round again and again (the same _k, two digits on every second one): that is what gives bots away.
//
// Every other one has kept the name the game gives a newcomer (탐험가2324, Explorer2324), as so many players do; of the names
// here, nineteen in twenty are English, a rare one Japanese or Chinese (jehoon, Dec 27). `lang` goes on the name tag so Japanese and
// Chinese characters are drawn in their own shapes; the letters themselves all come from the phone's own fonts. Every name
// is one a player could have typed (16 characters at most, clean.js), none is a famous person, a brand or somebody's
// character, none is one of the people of the land (folk/), and none is a rude word in the other languages here.
const words = (s) => s.split('\n').flatMap((l) => l.split('|')).map((s) => s.trim()).filter(Boolean);

export const BOT_NAMES = [
  { lang: 'en', w: 95, names: words(`
    jakeyy|itsmaddie|notdaniel|benji_k|sambosa|Ellie May|tylerrr|hey its liv|Callum R|mattyice|joshuaaa|kaylaaa|emmajean|ryanfromohio|alexx|its just tom|lil nate|zoeyb|Marcus_T|priyaaa
    chloe.m|Finnegan|graceee|dannyboyy|kev1n|Laurennn|big ben ish|andyy|owenn|abbs|Tessa J|MikeyD_|laylaa|ollie w|Jess|sean o|nat nat|hannah_h|coopz|ritaa
    maxxine|willow k|Joelle|petey|heyitsrob|gabbyg|Theo_|bex|harrisonnn|missmolly|jordo|katie bug|Devon|imogen|sidd|ameliaaa|lukeee|connor_p|jojo mo|Bridget
    sleepykoala|toastghost|wetsocks|mossyrock|pebblepants|lostmitten|soggywaffle|couchpotahto|tiredbean|slowturtle|moonbiscuit|rainydayz|cloudnap|frogsitter|mudpuddle|sockthief|leafpile|fogbank|owlhours|batteredhat
    snackpack_|breadloaf|picklejar|burnttoast|crispyrice|oatmilkpls|jamsandwich|extrapickles|coldpizza|noodlearms|peachpit|gravyboat|beansontoast|mangotree|cerealkiller_|onionring|halfabagel|lemonzest|dumplingday|butterknife
    pnwhiker|trailmixx|campfirekid|northbound_|windypoint|driftwoodd|hillwalker|backroads|tidepool|ridgeline_|lowtide|offtrail|longwayhome|riverbend|cedarsmoke|baycoast|highmeadow|stonepath|saltspray|foothills
    whereami_|justvibin|brb dinner|afk soon|no thoughts|one more hill|idk man|send help|im new lol|oops wrong way|ok but why|dont mind me|be right there|not lost|just looking|5 more mins|its raining|wait what|who took my hat|hi hello
    nightowl_22|jays0n|sk8rdan|Robbie77|mi4_|lucas_04x|7ofclubs|toby3|cass1dy|gr8ful|kris10|studio54b|mr2shoes|route9|b3cca|j_harlow|two2many|apt4b|deedee_|4leafclover
    BlueHeron|QuietFox|RustyKettle|OldMapleTree|PaperLantern|TinCanTelephone|GreyWolfe|CopperPenny|SilverBirch|WildPlum|NorthStarr|IronwoodJim|DustyBoots|RedCanoe|HollowOak|LuckyPenny|StormChaserr|VelvetMoth|SundayDriver|JuneBug
    voidpancake|orbitt|pixelmoss|kestrel_|echolot|novaaa|zephyrr|quartzy|driftr|lumenn|haze_y|solsticee|vantablue|static_|nimbuss|emberly|onyxx|tundraa|cosmicdust_|fable_
    dadof3|nurse_jen|teach_sarah|grandpa joe|momma bee|nightshift_nik|retired_ray|uncle dave|coachpete|farmgirl_|truckertodd|thirdshift|librarylady|bassplayer_|gardenerd|ceramicsmom|doggrandma|vanlifeleo|bikecommuter|poolguy
    biscuitsdad|mochismom|remythecat|goodboycooper|ruffles_|catnamedsteve|pugsy_w|twocats1dog|pickles n me|hamsterwheel|sirmeows|tabbycat|corgibutt|snailmail_|ducksinarow|goosechase_|ferretface|otterly|beetlejar|magpiee
    lostinmaine|texasheat_|yorkshirelass|dublinrain|chicagowind|mtl_marc|kiwi_kate|aussie_jo|ohiomike|brooklynbee|glasgow_g|cornwalljen|utah_red|denverdrew|perthling|leedslad|capecodder|torontotim|galwaygirl_|savannahsky
    hmmmm|meh_|oof|zzzz|yep|welp|umm hi|eh|yikesss|nopee|okayyy|lolol|bloop|womp womp|tada|psst|whoops_|yawnnn|blergh|heh
    mollycoddle|knickknack|wobbly|gumption|higgledy|snickerdoodl|brouhaha|flapjackk|doohickey|bumblefoot|skedaddle|hootenanny|dillydally|fiddlesticks|razzmatazz|hodgepodge|lollygag|shenanigan|whatsit|thingamabob
    quietstorm|secondwind|sundaymorning|paperplanes|latebloomer|openwindow|slowdance_|halfmoon|oldsoul_|goldenhour|firstsnow_|summerteeth|afterglow_|lastbus|frontporch|blueymonday|softrain|nightbus|streetlamp|warmsocks`) },
  { lang: 'ja', w: 3, names: words(`
    おにぎり食べたい|たまごやき|からあげ定食|プリン泥棒|大福もち|焼きそばパン|えだまめ|メロンパン|うどん派|梅干し|ほうじ茶|みかん箱|あんころもち|カレー三日目
    はるとん|ゆいまる|そうた|さくらこ|みおりん|けんじ|ひなたぼっこ|りくと|なつみ|こはる|たくみ|まゆゆん|ゆうと|しおりん|かずき|ともや|あやの|だいち
    ねむい|おなかすいた|まいご中|さんぽ中|ひまじん|のんびり屋|ぼーっと|明日から本気|寝落ち|帰りたい|雨やだ|初心者です|とりあえず
    くろねこ|しばいぬ|たぬき寝入り|かもめ|すずめ|くらげ|かめ吉|こむぎ|きなこ|ごましお|つくし|どんぐり|こもれび|夕焼け|月夜|そよかぜ|みずたまり
    もぐもぐ|てくてく|へへ|うーん|長ぐつ|あまがさ|つうがくろ|北の旅人|山ねこ|海辺の人`) },
  { lang: 'zh', w: 2, names: words(`
    小笼包|豆浆油条|番茄炒蛋|糖葫芦|珍珠奶茶|蛋挞|芋圆|酸梅汤|桂花糕|西瓜皮|小鱼干|葱油饼|冰豆花|火锅加辣
    阿明|小雨|晓雯|子轩|阿杰|小林同学|嘉怡|浩然|思琪|大伟|佳佳|阿凯
    好困啊|迷路了|散步中|不想上班|下雨天|慢慢走|路过|再睡五分钟|周末愉快|随便走走|今天也很累|别催我|晚安啦
    晚风|蒲公英|小石头|月亮|南方有雨|山里的猫|橘猫老板|一只鸽子|半夏|白云|松果|向北走|旧书店|海盐`) },
];

const KEEP = 160, KEY = 'echo-bot-names';
const deviceStore = {
  read() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
  write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* not kept */ } },
};

/** hands out names. A name met is not met again for the next KEEP of them (kept on this device, so not after closing
 *  the game either), and no more than one of those about at once has a Japanese name, or a Chinese one.
 *  plain: what a newcomer is called before their four digits; of those about, one in two is called so */
export function createNames({ rand = Math.random, store = deviceStore, plain = 'Explorer', lang = 'en' } = {}) {
  const got = store.read();
  const met = Array.isArray(got) ? got.filter((s) => typeof s === 'string').slice(-KEEP) : [];
  return {
    /** about: the ones already here, as [{ name, lang }] → { name, lang } */
    next(about = []) {
      const here = about.map((o) => o.name), open = [];
      if (about.filter((o) => o.plain).length * 2 <= about.length) { let name; do name = plain + (1000 + Math.floor(rand() * 9000)); while (here.includes(name)); return { name, lang, plain: true }; }
      for (const g of BOT_NAMES) {
        if (g.lang !== 'en' && about.filter((o) => o.lang === g.lang).length >= 1) continue;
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
