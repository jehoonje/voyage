// Region names (지역 이름): two words, a word that colours the place and the place's own kind of ground, as in
// 속삭이는 숲 (Whispering Forest) or 은빛 소금평원 (Silver Salt Pan). The world is cut in 350 m squares (progress.js
// REGION) and each square gets a name for each kind of ground in it.
//
// No two places of the same kind within 20 km share a name, and two squares side by side never do: a name is not
// drawn at random but read off the square's place on a fixed lattice (rx + B·rz, mod N: the squares that would get
// the same name lie at least LATTICE_MIN squares apart, tools/region-names-test.mjs). Each kind of ground has its
// own words (the sea's of waves and light on water, the desert's of heat and red rock...) on top of a set that suits
// any place; the place words are the kind's own and no two kinds share one, so a forest is never named like a bog.
//   · a salt flat: each of the five (wonders.js SALTS) names its few squares one by one, so no two salt names repeat
//   · the blossom hills (벚꽃 동산, blossom.js, when the land has them: s.bloom): spring words and places of their own
// Korean and English lists go in step, so a place keeps its name, in meaning, across languages.
// A region is still known by its square and ground (progress.js: 'rx,rz,biome'), not its name: saves are untouched.
import { saltOf, SALTS } from './wonders.js';

const pairs = (s) => s.trim().split(/\s*,\s*/).map((p) => p.split('|'));

/* ---------- words that suit any place: light, time, mood, the old stories ---------- */
const ANY = pairs(`
고요한|Quiet, 잊힌|Forgotten, 잠든|Sleeping, 아득한|Faraway, 외로운|Lonely, 오래된|Ancient, 새벽|Dawn, 노을|Sunset,
별빛|Starlit, 달빛|Moonlit, 은빛|Silver, 금빛|Golden, 속삭이는|Whispering, 메아리치는|Echoing, 그늘진|Shadowed,
쓸쓸한|Desolate, 다정한|Gentle, 그리운|Longed-for, 숨겨진|Hidden, 낯선|Strange, 머나먼|Distant, 꿈꾸는|Dreaming,
깨어난|Waking, 기다리는|Waiting, 노래하는|Singing, 떠도는|Wandering, 빛나는|Shining, 희미한|Dim, 맑은|Clear,
깊은|Deep, 너른|Broad, 작은|Little, 커다란|Great, 푸른|Blue, 붉은|Red, 하얀|White, 검은|Black, 잿빛|Ashen,
쪽빛|Indigo, 보랏빛|Violet, 장밋빛|Rosy, 호박빛|Amber, 진주빛|Pearl, 비취빛|Jade, 수정빛|Crystal, 무지개|Rainbow,
햇빛|Sunlit, 어스름|Dusky, 한낮|Noonday, 한밤|Midnight, 저녁|Evening, 아침|Morning, 비밀의|Secret,
전설의|Legendary, 약속의|Promised, 기억의|Remembered, 마지막|Last, 첫|First, 옛|Olden, 영원한|Eternal,
끝없는|Endless, 평화로운|Peaceful, 신비한|Mystic, 아련한|Hazy, 조용한|Still, 잔잔한|Calm, 흐린|Overcast,
바람의|Wind's, 구름의|Cloud's, 안개|Misty, 반짝이는|Glittering, 일렁이는|Shimmering, 빛바랜|Faded, 늙은|Elder,
젊은|Young, 새|New, 나지막한|Low, 드높은|Lofty, 넓은|Wide, 좁은|Narrow, 긴|Long, 둥근|Round, 굽은|Crooked,
여행자의|Traveller's, 순례자의|Pilgrim's, 방랑자의|Rover's, 왕의|King's, 여왕의|Queen's, 거인의|Giant's,
요정의|Fairy, 마법사의|Wizard's, 용의|Dragon's, 은자의|Hermit's, 시인의|Poet's, 사냥꾼의|Hunter's,
나그네의|Stranger's, 수호자의|Warden's, 기사의|Knight's, 현자의|Sage's, 아이들의|Children's, 연인의|Lovers',
쌍둥이|Twin, 갈림길|Crossroads, 일곱|Seven, 아홉|Nine, 천년의|Thousand-year, 백년의|Hundred-year, 고대의|Elder-age,
잃어버린|Lost, 되찾은|Regained, 돌아온|Returning, 떠나간|Departed, 머무는|Lingering, 지나가는|Passing,
설레는|Fluttering, 수줍은|Shy, 졸린|Drowsy, 느긋한|Easy, 한가로운|Idle, 상냥한|Kindly, 용감한|Brave,
슬픈|Sorrowful, 기쁜|Joyful, 웃는|Laughing, 우는|Weeping, 침묵의|Silent, 그림자|Shadow, 빛의|Light's,
하늘빛|Sky-blue, 먹빛|Ink, 녹슨|Rusted, 무명의|Nameless`);

/* ---------- words of a kind of country ---------- */
const WATER = pairs(`
출렁이는|Rolling, 찰랑이는|Lapping, 철썩이는|Crashing, 물결치는|Rippling, 넘실대는|Surging, 소용돌이|Whirling,
물보라|Spray, 물안개|Mist-veiled, 은물결|Silver-wave, 거품|Foam, 물빛|Watery, 젖은|Wet, 짠|Briny, 시원한|Cool,
갈매기|Gull, 물새|Waterbird, 백로|Heron, 물총새|Kingfisher, 수달|Otter, 물고기|Fish, 고래|Whale, 돌고래|Dolphin,
조개|Shell, 진주|Pearled, 산호|Coral, 해초|Seaweed, 물풀|Waterweed, 이슬|Dew, 빗물|Rainwater, 밀물|Flood-tide,
썰물|Ebb-tide, 파도|Wave, 너울|Billow, 물거울|Mirror-water, 물소리|Murmuring, 투명한|Glassy, 반사된|Reflected,
흐르는|Flowing, 굽이치는|Winding, 휘도는|Eddying, 넘치는|Brimming, 샘솟는|Welling, 물든|Steeped,
뱃사공의|Boatman's, 어부의|Fisher's, 등대|Lighthouse, 닻|Anchor, 돛|Sail, 노|Oar, 그물|Net, 섬|Isle`);
const GREEN = pairs(`
살랑이는|Rustling, 우거진|Lush, 무성한|Overgrown, 싱그러운|Fresh, 짙푸른|Deep-green, 연둣빛|Pale-green,
초록|Green, 이끼|Mossy, 고사리|Fern, 도토리|Acorn, 솔방울|Pinecone, 버섯|Mushroom, 딸기|Strawberry, 산딸기|Bramble,
들꽃|Wildflower, 클로버|Clover, 민들레|Dandelion, 햇살|Sunbeam, 나뭇잎|Leafy, 가지|Bough, 뿌리|Root,
옹이|Knotted, 사슴|Deer, 토끼|Hare, 여우|Fox, 다람쥐|Squirrel, 부엉이|Owl, 꾀꼬리|Oriole, 딱따구리|Woodpecker,
반딧불|Firefly, 나비|Butterfly, 벌|Bee, 곰|Bear, 오소리|Badger, 고슴도치|Hedgehog, 메뚜기|Grasshopper,
풀벌레|Cricket, 개구리|Frog, 노루|Roe, 멧돼지|Boar, 꿩|Pheasant, 종달새|Lark, 숲요정|Sprite, 목동의|Shepherd's,
나무꾼의|Woodcutter's, 포근한|Cozy, 따사로운|Warm, 향긋한|Fragrant, 그윽한|Secluded, 우렁찬|Roaring, 지저귀는|Chirping`);
const HIGH = pairs(`
높다란|Towering, 솟은|Rising, 가파른|Steep, 험한|Rugged, 바위|Rocky, 돌|Stone, 화강암|Granite, 구름|Cloud,
운무|Cloud-mist, 하늘끝|Sky's-edge, 독수리|Eagle, 매|Hawk, 산양|Ibex, 늑대|Wolf, 까마귀|Raven,
시린|Bitter, 차가운|Cold, 서늘한|Chill, 얼어붙은|Frozen, 새하얀|Snow-white, 눈부신|Dazzling, 서리|Frost,
눈보라|Blizzard, 고드름|Icicle, 얼음|Ice, 빙하의|Glacial, 바람찬|Gusty, 휘몰아치는|Howling, 우뚝한|Lone-standing,
장엄한|Majestic, 웅장한|Grand, 거친|Harsh, 메마른|Barren, 깎아지른|Sheer, 첩첩|Layered, 겹겹|Folded,
봉화|Beacon, 은둔자의|Recluse's, 등반가의|Climber's, 수도승의|Monk's, 별바라기|Stargazer, 정상의|Summit's,
천둥|Thunder, 번개|Lightning, 메아리|Echo, 하늘|Sky, 무쇠|Iron, 수정|Quartz`);

/* ---------- words of one kind of ground, and its places ---------- */
const KINDS = {
  sea: {
    mods: [...WATER, ...pairs(`사파이어|Sapphire, 짙은|Dark, 망망한|Boundless, 아스라한|Remote, 해적의|Pirate's,
      선원의|Sailor's, 인어의|Mermaid's, 상어|Shark, 문어|Octopus, 해파리|Jellyfish, 거북|Turtle, 바다새|Seabird,
      잠잠한|Becalmed, 소금바람|Salt-wind, 폭풍|Storm, 먼|Far, 깊푸른|Deep-blue, 은하|Galaxy`)],
    nouns: pairs(`바다|Sea, 만|Bay, 해협|Strait, 먼바다|Open Sea, 앞바다|Near Sea, 물길|Sound, 내해|Inland Sea,
      바닷길|Seaway, 물목|Narrows, 너울바다|Swell Sea, 난바다|High Sea, 바다목|Sea Gate, 물마루|Wave Crest,
      수평선|Horizon, 해원|Wide Waters, 큰바다|Great Sea`),
  },
  river: {
    mods: [...WATER, ...pairs(`재잘대는|Babbling, 졸졸대는|Trickling, 콸콸대는|Gushing, 느릿한|Slow, 급한|Swift,
      맑디맑은|Crystal-clear, 차디찬|Ice-cold, 버들|Willow, 갈대|Reed, 조약돌|Pebble, 징검다리|Stepping-stone,
      물레방아|Watermill, 빨래터|Washing, 나룻배|Ferry, 송어|Trout, 연어|Salmon, 비버|Beaver, 물오리|Duck`)],
    nouns: pairs(`강|River, 시내|Stream, 여울|Rapids, 냇물|Brook, 강줄기|Reach, 물줄기|Run, 개울|Creek, 강물|Waters,
      강굽이|Bend, 물굽이|Meander, 실개천|Rill, 하구|Estuary, 나루|Ford, 강변|Riverside, 냇가|Brookside, 개천|Burn`),
  },
  beach: {
    mods: [...WATER, ...pairs(`따스한|Warm-sand, 햇볕든|Sunny, 흰모래|White-sand, 금모래|Gold-sand, 은모래|Silver-sand,
      조개빛|Shell-hued, 소라|Conch, 게|Crab, 불가사리|Starfish, 모래성|Sandcastle, 발자국|Footprint, 표류|Driftwood,
      야자|Palm, 해당화|Beach-rose, 바닷바람|Sea-breeze, 노을진|Sunset-lit, 파도치는|Breaking, 조가비|Cockle`)],
    nouns: pairs(`해안|Coast, 모래밭|Sands, 모래톱|Sandbar, 해변|Beach, 바닷가|Seaside, 갯벌|Mudflat, 백사장|Strand,
      물가|Shore, 포구|Harbour, 곶|Cape, 해변길|Beach Walk, 갯바위|Rock Shore, 조약돌밭|Pebble Shore, 갯가|Tideside,
      해안선|Coastline, 모래곶|Sand Spit`),
  },
  swamp: {
    mods: [...WATER, ...pairs(`탁한|Murky, 질척한|Sodden, 축축한|Damp, 가라앉은|Sunken, 잠긴|Drowned, 썩은|Rotting,
      흐느끼는|Sobbing, 음산한|Gloomy, 으스스한|Eerie, 이끼낀|Moss-hung, 덩굴진|Vine-hung, 맹꽁이|Toadsong,
      두꺼비|Toad, 왜가리|Egret, 모기|Gnat, 도깨비불|Will-o'-wisp, 마녀의|Witch's, 연꽃|Lotus, 부들|Cattail,
      검푸른|Blue-black, 김서린|Steaming, 숨죽인|Hushed, 버려진|Abandoned, 뒤엉킨|Tangled, 늪거북|Mud-turtle`)],
    nouns: pairs(`늪|Bog, 습지|Fen, 수렁|Mire, 늪지|Marshland, 진펄|Morass, 갈대밭|Reedbed, 물웅덩이|Pools, 늪숲|Swampwood,
      소택지|Wetland, 진흙탕|Mudhole, 늪길|Bog Path, 물이끼밭|Moss Bog, 갈대늪|Reed Marsh, 맹그로브|Mangroves,
      습원|Moor, 수렁길|Mire Path`),
  },
  meadow: {
    mods: [...GREEN, ...pairs(`흔들리는|Swaying, 나부끼는|Streaming, 이삭|Grain, 바람결|Breezy, 너울대는|Billowing,
      양떼|Sheep, 망아지|Foal, 소떼|Cattle, 염소|Goat, 연날리기|Kite, 피리|Pipe, 건초|Hay, 밀밭|Wheat, 보리|Barley,
      해바라기|Sunflower, 꿀벌|Honeybee, 무당벌레|Ladybird, 들쥐|Field-mouse, 노란|Yellow, 나른한|Languid`)],
    nouns: pairs(`초원|Meadow, 들판|Fields, 언덕|Hills, 풀밭|Grassland, 벌판|Plain, 들녘|Lea, 둔덕|Knoll, 구릉|Downs,
      풀언덕|Green Hill, 목초지|Pasture, 들길|Field Path, 너른들|Broad Field, 잔디밭|Lawn, 풀벌판|Grass Plain,
      언덕길|Hill Road, 들머리|Field's End`),
  },
  forest: {
    mods: [...GREEN, ...pairs(`울창한|Dense, 서늘한|Cool-shade, 녹음진|Leaf-shaded, 낙엽진|Leaf-fallen, 단풍든|Autumn,
      향나무|Juniper, 소나무|Pine, 자작|Birch, 참나무|Oak, 너도밤|Beech, 밤나무|Chestnut, 은행|Ginkgo, 오래묵은|Old-grown,
      나이테|Ringed, 송진|Resin, 숲속의|Woodland, 길잃은|Astray, 사냥꾼|Huntsman, 숯|Charcoal, 장작|Firewood`)],
    nouns: pairs(`숲|Forest, 수풀|Woods, 오솔길|Trail, 숲길|Woodland Path, 솔숲|Pinewood, 자작나무숲|Birchwood,
      참나무숲|Oakwood, 전나무숲|Firwood, 숲속|Deepwood, 나무숲|Grove, 숲그늘|Shade, 숲골|Wood Hollow,
      단풍숲|Maplewood, 너도밤나무숲|Beechwood, 숲언덕|Wooded Hill, 숲터|Clearing`),
  },
  jungle: {
    mods: [...GREEN, ...pairs(`휘감긴|Entwined, 무더운|Sultry, 습한|Humid, 물방울|Dripping, 끈적한|Steamy, 뒤얽힌|Snarled,
      앵무새|Parrot, 원숭이|Monkey, 재규어|Jaguar, 호랑이|Tiger, 표범|Leopard, 코끼리|Elephant, 큰부리새|Toucan,
      카멜레온|Chameleon, 뱀|Serpent, 난초|Orchid, 바나나|Banana, 망고|Mango, 북소리|Drumbeat, 비오는|Rain-soaked`)],
    nouns: pairs(`밀림|Wilds, 정글|Jungle, 덤불|Tangle, 우림|Rainforest, 넝쿨숲|Vine Wood, 야자숲|Palm Grove, 밀림길|Jungle Path,
      고사리숲|Fernwood, 대숲|Bamboo Grove, 덩굴길|Vine Trail, 밀림골|Jungle Hollow, 원시림|Old Growth, 수림|Thicket,
      열대림|Tropic Wood, 이끼숲|Mosswood, 녹음|Greenwood`),
  },
  mountain: {
    mods: [...HIGH, ...pairs(`바위투성이|Craggy, 높푸른|High-blue, 아찔한|Dizzying, 숨찬|Breathless, 구불구불|Switchback,
      산사람의|Highlander's, 광부의|Miner's, 금맥|Gold-vein, 은맥|Silver-vein, 동굴|Cavern, 폭포|Waterfall, 낙석|Rockfall,
      산새|Mountain-bird, 곰바위|Bear-rock, 산그림자|Mountain-shadow, 구름바다|Cloud-sea, 해돋이|Sunrise, 산안개|Fell-mist`)],
    nouns: pairs(`산맥|Range, 봉우리|Peak, 고원|Highlands, 산등성이|Ridge, 산마루|Summit, 능선|Ridgeline, 바위산|Crag,
      고개|Pass, 벼랑|Cliffs, 산골|Glen, 산기슭|Foothills, 암벽|Rock Wall, 산길|Mountain Path, 골짜기|Valley,
      높은땅|Uplands, 산자락|Slopes`),
  },
  snow: {
    mods: [...HIGH, ...pairs(`눈덮인|Snow-clad, 순백의|Pure-white, 백야|White-night, 눈송이|Snowflake, 첫눈|First-snow,
      싸락눈|Sleet, 함박눈|Snowfall, 눈사람|Snowman, 썰매|Sled, 북극여우|Arctic-fox, 흰올빼미|Snowy-owl, 순록|Reindeer,
      오로라|Aurora, 얼음꽃|Frost-flower, 입김|Breath, 설국|Snow-country, 별무리|Star-cluster, 겨울왕의|Winter-king's`)],
    nouns: pairs(`설원|Snowfields, 빙원|Icecap, 서리능선|Frost Ridge, 눈벌판|Snow Plain, 얼음벌판|Ice Plain, 빙하|Glacier,
      눈언덕|Snow Hill, 눈봉우리|Snow Peak, 얼음골|Ice Hollow, 눈밭|Snowland, 설산|Snow Mount, 빙벽|Ice Wall,
      눈길|Snow Trail, 서리벌|Frost Plain, 만년설|Everfrost, 눈고개|Snow Pass`),
  },
  desert: {
    mods: [...pairs(`이글대는|Blazing, 뜨거운|Scorching, 타는듯한|Burning, 목타는|Parching, 갈라진|Cracked, 바스락대는|Crackling,
      불타는|Fiery, 붉은빛|Crimson, 주홍빛|Vermilion, 황톳빛|Ochre, 모래빛|Sandy, 구릿빛|Copper, 신기루|Mirage,
      아지랑이|Heat-haze, 모래바람|Sandstorm, 회오리|Whirlwind, 열풍|Hot-wind, 해골|Skull, 뼈|Bone, 화석|Fossil,
      전갈|Scorpion, 낙타|Camel, 도마뱀|Lizard, 독수리떼|Vulture, 코요테|Coyote, 방울뱀|Rattlesnake, 선인장|Cactus,
      대추야자|Date-palm, 가시덤불|Thornbush, 마른|Dry, 목마른|Thirsty, 바랜|Bleached, 무너진|Crumbling,
      대상의|Caravan, 유목민의|Nomad's, 사막여우|Fennec, 모래시계|Hourglass, 태양의|Sun's, 별무늬|Star-marked,
      침묵하는|Wordless, 텅빈|Empty, 흩날리는|Drifting, 물결무늬|Wave-carved, 깎인|Carved, 우물|Well,
      황금|Gold, 구리|Brass, 소금기|Salt-crusted, 쇳빛|Iron-red,
      바위|Rocky, 돌기둥|Pillar, 가시|Thorn, 사자|Lion, 정오의|High-noon, 반달|Half-moon, 독사|Viper, 들개|Jackal`), ...ANY.filter(([k]) => !['차가운', '안개'].includes(k))],
    nouns: pairs(`사막|Desert, 모래언덕|Dunes, 황무지|Wastes, 사구|Dune Field, 모래벌판|Sand Plain, 메사|Mesa, 협곡|Canyon,
      바위사막|Stone Desert, 오아시스|Oasis, 모래바다|Sand Sea, 마른골|Dry Gulch, 모래길|Sand Road, 황야|Badlands,
      사막길|Desert Road, 붉은벌판|Red Plain, 모래골|Sand Hollow`),
  },
  // the burning ring (volcano.js)
  volcano: {
    mods: [...pairs(`들끓는|Seething, 타오르는|Ablaze, 잿가루|Cinder, 용암|Lava, 유황|Sulphur, 그을린|Scorched, 끓는|Boiling, 벌건|Red-hot,
      연기나는|Smoking, 재덮인|Ash-clad, 불티|Spark, 숯검정|Soot, 갈라터진|Riven, 으르렁대는|Growling, 불씨|Ember, 화산재|Tephra,
      흑요석|Obsidian, 녹아내린|Molten, 메마른|Barren, 불길|Flame, 분노한|Wrathful, 땅울림|Earth-rumble, 부석|Pumice,
      대장장이의|Smith's, 풀무|Bellows, 모루|Anvil, 불새|Firebird, 살라만더|Salamander, 불뱀|Fire-serpent, 재투성이|Cinder-strewn,
      현무암|Basalt, 불꽃|Blaze, 검붉은|Dark-red, 굳어버린|Hardened, 불타버린|Burnt-out, 열기|Heat, 분화하는|Erupting, 잿바람|Ash-wind,
      무너져내린|Fallen-in, 식지않는|Uncooled, 화덕|Hearth, 가마솥|Cauldron, 지옥불|Hellfire, 타들어가는|Smouldering,
      불길한|Ominous, 핏빛|Blood-red, 석탄|Coal, 재의|Ash's`), ...ANY.filter(([k]) => !['안개', '맑은', '무지개', '장밋빛', '푸른', '비취빛', '하늘빛', '흐린'].includes(k))],
    nouns: pairs(`화산|Volcano, 분화구|Crater, 용암밭|Lava Field, 잿더미|Ash Heaps, 용암강|Lava River, 잿벌판|Ash Plain, 불의땅|Fire Land,
      화구|Caldera, 재언덕|Cinder Hill, 용암길|Lava Road, 탄숲|Burnt Wood, 검은들|Black Field, 화산골|Fire Hollow, 마른바다|Dry Sea,
      불모지|Barrens, 용암고원|Lava Plateau, 잉걸밭|Ember Field, 유황골|Sulphur Hollow`),
  },
  // the salt flats: few squares, named one by one (see saltIndex)
  salt: {
    mods: pairs(`거울|Mirror, 저녁물|Evening-water, 새하얀|Snow-white, 반짝이는|Glittering, 은빛|Silver, 고요한|Quiet,
      끝없는|Endless, 눈부신|Dazzling, 투명한|Glassy, 잔물결|Ripple, 꿈꾸는|Dreaming, 하늘거울|Sky-glass, 별거울|Star-glass,
      노을거울|Sunset-glass, 달빛|Moonlit, 새벽|Dawn, 소금꽃|Salt-bloom, 하얀|White, 고운|Fine, 맑은|Clear,
      잠잠한|Becalmed, 빛나는|Shining, 아득한|Faraway, 차가운|Cool, 비단|Silken, 수정|Crystal`),
    nouns: pairs(`소금평원|Salt Pan, 소금사막|Salt Flat, 거울평원|Mirror Flats, 소금밭|Salt Field, 소금호수|Salt Lake,
      흰벌판|White Plain, 소금길|Salt Road, 거울호수|Mirror Lake, 소금바다|Salt Sea, 소금바닥|Saltbed`),
  },
  // the blossom hills: always spring (blossom.js)
  bloom: {
    mods: pairs(`분홍빛|Pink, 연분홍|Blush, 꽃비|Petal-rain, 나풀대는|Fluttering, 봄바람|Spring-breeze, 꽃잎|Petal,
      벚꽃|Cherry, 진달래|Azalea, 개나리|Forsythia, 철쭉|Rhododendron, 박태기|Redbud, 조팝|Spirea, 코스모스|Cosmos,
      양귀비|Poppy, 수레국화|Cornflower, 데이지|Daisy, 루피너스|Lupine, 꽃향기|Blossom-scented, 나비|Butterfly,
      꿀벌|Bee, 따스한|Warm, 아지랑이|Haze, 봄햇살|Spring-sun, 화사한|Bright,
      소녀의|Maiden's, 첫사랑|First-love, 설렘|Heart-flutter, 꽃잔치|Flower-feast, 꽃마중|Flower-greeting, 사월|April,
      오월|May, 꽃구름|Blossom-cloud, 꽃물든|Blossom-tinted, 휘날리는|Swirling, 하늘하늘|Swaying-petal`),
    nouns: pairs(`꽃동산|Blossom Hill, 벚꽃길|Cherry Lane, 꽃언덕|Flower Hill, 꽃들판|Flower Field, 꽃길|Flower Path,
      벚꽃숲|Cherry Wood, 꽃그늘|Blossom Shade, 꽃호숫가|Blossom Lake, 봄동산|Spring Hill, 봄들판|Spring Field,
      꽃밭|Garden, 꽃비탈|Flower Slope, 진달래골|Azalea Glen, 벚꽃동산|Cherry Hill, 꽃물가|Blossom Shore`),
  },
};
// the generic words join every kind that roams the whole land (desert has them in already, less the cold and the mist)
for (const k of ['sea', 'river', 'beach', 'swamp', 'meadow', 'forest', 'jungle', 'mountain', 'snow']) KINDS[k].mods.push(...ANY);

/* ---------- the lattice: B per kind, worked out once (tools/region-names-test.mjs checks LATTICE_MIN) ---------- */
export const LATTICE_MIN = 58; // squares (×350 m = 20.3 km): the nearest two squares of a kind ever share a name
const SCRAMBLE = 7919; // (a prime: the order of the names is shuffled, so the next square over is no "next word")
const lat = {};
function shortest(N, b, reach) { // the shortest step (in squares) between two squares with the same value of x + b·z mod N
  let best = Infinity;
  for (let z = 0; z <= reach; z++) {
    let x = ((-b * z) % N + N) % N; if (x > N / 2) x -= N;
    if (z === 0 && x === 0) continue;
    if (z === 0) { best = Math.min(best, N); continue; }
    best = Math.min(best, Math.hypot(x, z));
    if (x !== 0) best = Math.min(best, Math.hypot(x - Math.sign(x) * N, z));
  }
  return best;
}
/** the lattice of a kind: { N, b, min } (b: the one that keeps the same names furthest apart) */
const KNOWN_B = { 3216: 1052, 3096: 1052, 3328: 1582, 3248: 1491, 3168: 222, 3008: 806, 525: 42 }; // N → b, as worked out below (a list changed: worked out again)
export function latticeOf(kind, fresh = false) {
  if (lat[kind] && !fresh) return lat[kind];
  const K = KINDS[kind] || KINDS.meadow, N = K.mods.length * K.nouns.length;
  if (!fresh && KNOWN_B[N]) return (lat[kind] = { N, b: KNOWN_B[N], min: null });
  let b = 1, min = 0;
  for (let c = 1; c < N; c++) {
    const m = shortest(N, c, Math.ceil(Math.sqrt(N)) + 2);
    if (m > min) { min = m; b = c; }
  }
  return (lat[kind] = { N, b, min });
}

/** which salt flat a square belongs to, and its square there: a number of its own, or -1 */
function saltIndex(rx, rz, R) {
  const S = saltOf((rx + 0.5) * R, (rz + 0.5) * R), k = SALTS.indexOf(S);
  const sx = Math.floor(S.x / R), sz = Math.floor(S.z / R), dx = rx - sx + 3, dz = rz - sz + 3;
  if (dx < 0 || dz < 0 || dx > 6 || dz > 6) return -1;
  return k * 49 + dz * 7 + dx;
}

const mod = (a, n) => ((a % n) + n) % n;
/** the name of square (rx, rz) of R m (progress.js REGION) on ground of kind b ('forest'... or 'bloom' on the blossom
 *  hills), in Korean (ko) or English: [modifier, place] */
export function regionWords(rx, rz, b, ko, R = 350) {
  const kind = KINDS[b] ? b : 'meadow'; // (a ground newer than these lists: named as a meadow)
  const K = KINDS[kind], nm = K.mods.length, nn = K.nouns.length;
  let i;
  if (kind === 'salt' && (i = saltIndex(rx, rz, R)) >= 0) i = mod(i * 37, nm * nn); // (5 flats × 49 squares ≤ 26 × 10 names; 37 is prime to 260: one each)
  else { const L = latticeOf(kind); i = mod(mod(rx + L.b * rz, L.N) * SCRAMBLE, L.N); }
  const m = K.mods[i % nm], n = K.nouns[Math.floor(i / nm) % nn];
  return [m[ko ? 0 : 1], n[ko ? 0 : 1]];
}
export function regionNameOf(rx, rz, b, ko, R = 350) { return regionWords(rx, rz, b, ko, R).join(' '); }
export { KINDS as REGION_WORDS };
