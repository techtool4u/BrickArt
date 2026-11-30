/**
 * Original pixel art for the prototype levels.
 * Each art is a grid of palette characters. Procedural arts are generated in code.
 */
export const COLORS: Record<string, string> = {
  '.': '#fdf6ec', // cream background
  k: '#2b2350', // outline
  r: '#ef3b4f',
  R: '#b3243a',
  g: '#4cc75a',
  G: '#2a8a3f',
  y: '#ffe066',
  Y: '#f5b301',
  w: '#ffffff',
  o: '#ff9a3c',
  O: '#d9711f',
  c: '#f3d9a4',
  C: '#c89a5a',
  p: '#ff8cc0',
  P: '#e0558f',
  b: '#5aa9ff',
  B: '#2b6fd6',
  n: '#8b5a2b',
  s: '#cfd6e6',
  S: '#8d96ad',
  v: '#b79cff',
  V: '#3b2a7a',
  t: '#7fe0e0',
  m: '#9ef0c4',
  M: '#e04f7f',
  q: '#5b2a86',
};

export interface Art {
  id: string;
  name: string;
  album: string;
  rows: string[];
  bg?: string; // replaces '.'
}

function art(id: string, name: string, album: string, rows: string[], bg?: string): Art {
  const w = Math.max(...rows.map((r) => r.length));
  return { id, name, album, rows: rows.map((r) => r.padEnd(w, '.')), bg };
}

// ---------- procedural arts ----------
function grid(w: number, h: number, f: (x: number, y: number) => string): string[] {
  const rows: string[] = [];
  for (let y = 0; y < h; y++) {
    let s = '';
    for (let x = 0; x < w; x++) s += f(x, y);
    rows.push(s);
  }
  return rows;
}

const sunset = grid(24, 24, (x, y) => {
  const sky = 'qqVMMMMooooYyy';
  let c = '';
  if (y < 14) {
    c = sky[y] ?? 'y';
    const d = Math.hypot(x - 15.5, y - 13.5);
    if (d < 5.2) c = d < 3.5 ? 'w' : 'y';
  } else {
    c = y < 17 ? 'b' : y < 20 ? 'B' : 'V';
    if ((x * 2 + y * 3) % 9 === 0) c = 't';
    const wv = Math.max(0, 5 - (y - 14) * 0.6);
    if (Math.abs(x - 15.5) < wv && (x + y) % 2 === 0) c = 'Y';
  }
  if (y >= 6 && y <= 15) {
    const h = y - 6;
    if (x >= 5 && x <= 5 + Math.floor(h * 0.55)) c = 'w';
    if (x === 9) c = 'n';
    if (x >= 10 && x <= 10 + Math.floor(h * 0.35) && y >= 9) c = 'p';
  }
  if (y === 16 && x >= 3 && x <= 13) c = 'R';
  if (y === 17 && x >= 4 && x <= 12) c = 'n';
  if ((y === 3 && (x === 4 || x === 6)) || (y === 2 && x === 5)) c = 'k';
  return c;
});

const planet = grid(20, 20, (x, y) => {
  let c = (x * 7 + y * 13) % 23 === 0 ? 'w' : 'V';
  const d = Math.hypot(x - 9.5, y - 9.5);
  const ring = Math.abs(((x - 9.5) ** 2) / 81 + ((y - 9.5 - (x - 9.5) * 0.25) ** 2) / 4 - 1) < 0.28;
  if (ring && y < 10) c = 's';
  if (d < 6) c = (y + Math.floor(x / 7)) % 4 < 2 ? 'o' : y % 3 === 0 ? 'y' : 'O';
  if (ring && y >= 10) c = 's';
  return c;
});

const mountains = grid(24, 24, (x, y) => {
  let c = y < 4 ? 'B' : y < 9 ? 'b' : y < 13 ? 't' : 'g';
  if (Math.hypot(x - 18, y - 4) < 2.6) c = 'y';
  const m1 = 13 - Math.abs(x - 7) * 1.1;
  const m2 = 15 - Math.abs(x - 16) * 0.9;
  if (y >= 16 - m1 && y < 16) c = y < 16 - m1 + 3 ? 'w' : 'S';
  if (y >= 17 - m2 && y < 17) c = y < 17 - m2 + 2.5 ? 'w' : x > 16 ? 's' : 'S';
  if (y >= 16) c = (x + y) % 5 === 0 ? 'G' : 'g';
  if (y >= 19 && y <= 21 && x >= 6 && x <= 18) c = (x + y) % 4 === 0 ? 't' : 'b';
  return c;
});

const rainbow = grid(20, 16, (x, y) => {
  const d = Math.hypot(x - 9.5, y - 16);
  const bands = 'rRoyYgbBv';
  let c = y < 8 ? 'b' : 't';
  if (y < 8 && (x * 3 + y * 5) % 17 === 0) c = 'w';
  const i = Math.floor((13 - d) * 0.9);
  if (d < 13 && d >= 4) c = bands[i] ?? c;
  if ((y >= 12 && (Math.hypot(x - 3, y - 14) < 3.2 || Math.hypot(x - 16, y - 14) < 3.2))) c = 'w';
  return c;
});

export const ARTS: Art[] = [
  art('heart', 'Little Heart', 'Sweets', [
    '.........',
    '.rr...rr.',
    'rwrr.rrrr',
    'rrrrrrrrr',
    'rrrrrrrRr',
    '.rrrrrRr.',
    '..rrrRr..',
    '...rrr...',
    '....r....',
  ]),
  art('smile', 'Sunny Smile', 'Sweets', [
    '...yyyy...',
    '.yyyyyyyy.',
    '.yykyykyy.',
    'yyykyykyyy',
    'yyyyyyyyyy',
    'yMyyyyyyMy',
    'yykyyyykyy',
    '.yykkkkyy.',
    '.yyyyyyyy.',
    '...yyyy...',
  ], 't'),
  art('cherry', 'Twin Cherries', 'Sweets', [
    '.......GG.',
    '......GG..',
    '.....G.G..',
    '....G...G.',
    '...G....G.',
    '.rrr...rrr',
    'rwrrr.rwrr',
    'rrrrr.rrrr',
    'rrrRr.rrRr',
    '.rrr...rr.',
  ]),
  art('strawberry', 'Berry', 'Sweets', [
    '................',
    '.......GG.......',
    '.....GgggG......',
    '....GgGggGgG....',
    '...GggGGGGggG...',
    '....krrrrrrk....',
    '...krrryrrrrk...',
    '..krryrrrryrrk..',
    '..krrrrrrrrrrk..',
    '..kryrrryrrryk..',
    '...krrrrrrrrk...',
    '...krryrrryrk...',
    '....krrrrrrk....',
    '.....krryrk.....',
    '......krrk......',
    '.......kk.......',
  ]),
  art('mushroom', 'Lucky Mushroom', 'Nature', [
    '................',
    '.....kkkkkk.....',
    '...kkrrrrwwkk...',
    '..krrwwrrwwrrk..',
    '.krrwwwwrrrrrrk.',
    '.krrwwwrrrwwrrk.',
    'krrrrrrrrwwwwrrk',
    'krwwrrrrrwwwwrrk',
    'kwwwwrrrrrwwrrrk',
    '.kkkkkkkkkkkkkk.',
    '....kcccccck....',
    '....kckcckck....',
    '....kcccccck....',
    '....kcccccck....',
    '.....kkkkkk.....',
    '................',
  ], 'm'),
  art('cat', 'Peach Cat', 'Pets', [
    '................',
    '..k..........k..',
    '.kok........kok.',
    '.kpok......kopk.',
    '.koookkkkkkoook.',
    '.koooooooooooook',
    'kooooooooooooook',
    'koowkoooooowkook',
    'kookkoooooookkok',
    'koooooppoooooook',
    '.koooookkooooook',
    '.kooookookooook.',
    '..kooooooooook..',
    '...kkooooooookk.',
    '.....kkkkkkk....',
    '................',
  ]),
  art('whale', 'Happy Whale', 'Ocean', [
    '................',
    '................',
    '.........w.w....',
    '..........w.....',
    '....BBBBBBBB....',
    '...BbbbbbbbbB...',
    '..BbbkbbbbbbbB.B',
    '..BbbbbbbbbbbBBB',
    '..BwwwwwbbbbbbB.',
    '...BwwwwwwbbB...',
    '....BBBBBBBB....',
    '................',
    'bb.bb.bb.bb.bb.b',
    '.bbbbbbbbbbbbbb.',
    'BBBBBBBBBBBBBBBB',
    'BBBBBBBBBBBBBBBB',
  ], 't'),
  art('icecream', 'Double Scoop', 'Sweets', [
    '....kkkk....',
    '..kkppppkk..',
    '.kpwwppppPk.',
    '.kpwpppppPk.',
    '.kpppppPPPk.',
    '..kkkkkkkk..',
    '.kmmmmmmmmk.',
    'kmwwmmmmmmGk',
    'kmwmmmmmmGGk',
    'kmmmmmmGGGGk',
    '.kkkkkkkkkk.',
    '..kccCccCck.',
    '..kcCccCcck.',
    '...kccCcck..',
    '....kcCck...',
    '.....kkk....',
  ], 'v'),
  art('sunset', 'Sunset Sail', 'Ocean', sunset),
  art('planet', 'Ringed Planet', 'Space', planet),
  art('cactus', 'Desert Buddy', 'Nature', [
    '.....kk.....',
    '....kggk....',
    '....kgGk....',
    '.kk.kggk....',
    'kggkkgGk.kk.',
    'kgGkkggkkggk',
    'kggggggkkgGk',
    '.kkggGgggggk',
    '...kggggkkk.',
    '...kgGgk....',
    '...kggGk....',
    '..kkkkkkkk..',
    '..kOOOOOOk..',
    '..kOooooOk..',
    '...kOOOOk...',
    '....kkkk....',
  ], 'y'),
  art('fish', 'Goldie', 'Ocean', [
    '................',
    '.....kkkk.......',
    '...kkooookk..kk.',
    '..koowoooookkok.',
    '.kooOkoooooookok',
    'kooooooooooooook',
    'kooOOoooooooookk',
    '.koooooooooookok',
    '..kooOooooookkok',
    '...kkoooookk..kk',
    '.....kkkkk......',
    '................',
  ], 't'),
  art('rocket', 'Moon Rocket', 'Space', [
    '.....kk.....',
    '....krrk....',
    '...krrrrk...',
    '...kwwwwk...',
    '...kwbbwk...',
    '...kwbbwk...',
    '...kwwwwk...',
    '..kkwwwwkk..',
    '.krkwwwwkrk.',
    '.krkwrrwkrk.',
    '.kkkwwwwkkk.',
    '...kkkkkk...',
    '....koOk....',
    '....oyyo....',
    '.....yy.....',
    '.....o......',
  ], 'V'),
  art('ghost', 'Boo Buddy', 'Pets', [
    '....kkkk....',
    '..kkwwwwkk..',
    '.kwwwwwwwwk.',
    '.kwkkwwkkwk.',
    'kwwkkwwkkwwk',
    'kwwwwwwwwwwk',
    'kwwwwppwwwwk',
    'kwwwwwwwwwwk',
    'kwwwwwwwwwwk',
    'kwwwwwwwwwwk',
    'kwkwwkkwwkwk',
    '.k.kk..kk.k.',
  ], 'v'),
  art('apple', 'Crunchy Apple', 'Sweets', [
    '.....nG.....',
    '.....nGG....',
    '..rrrnrrr...',
    '.rwrrrrrrr..',
    'rwrrrrrrrrr.',
    'rrrrrrrrrrr.',
    'rrrrrrrrrrr.',
    'rrrrrrrrrRr.',
    '.rrrrrrrRr..',
    '..rrrrrRr...',
    '...rr.rr....',
    '............',
  ]),
  art('frog', 'Froggo', 'Pets', [
    '..kkk....kkk..',
    '.kgwgk..kgwgk.',
    '.kgkgkkkkgkgk.',
    'kggggggggggggk',
    'kggggggggggggk',
    'kgrrrrrrrrrrgk',
    'kggrrrrrrrrggk',
    '.kggggggggggk.',
    '..kgGggggGgk..',
    '.kgGGkkkkGGgk.',
    '.kkkk....kkkk.',
    '..............',
  ], 'b'),
  art('rainbow', 'After the Rain', 'Nature', rainbow),
  art('house', 'Cozy Cottage', 'Nature', [
    '......kk......',
    '.....krrk.....',
    '....krrrrk....',
    '...krrrrrrk...',
    '..krrrrrrrrk..',
    '.kkkkkkkkkkkk.',
    '..kccccccccck.',
    '..kcbbkcccbbk.',
    '..kcbbkcnnck..',
    '..kcccccnnck..',
    '..kcccccnnck..',
    'gggggggggggggg',
    'gGgggGgggGgggg',
    'gggggggggggggg',
  ], 'b'),
  art('mountains', 'Alpine Lake', 'Nature', mountains),
  // ---- more pictures (picture levels & gallery) ----
  art('star', 'Lucky Star', 'Night', [
    '.....yy.....',
    '.....yy.....',
    '....yYYy....',
    'yyyyyYYyyyyy',
    '.yyyyyyyyyy.',
    '..yyyyyyyy..',
    '...yyyyyy...',
    '...yyyyyy...',
    '..yyyy.yyyy.',
    '..yyy...yyy.',
    '.yy.......yy',
  ], 'V'),
  art('moon', 'Sleepy Moon', 'Night', [
    '....yyyy....',
    '..yyyy......',
    '.yyyy.......',
    '.yyy.....w..',
    'yyyy........',
    'yyyy........',
    'yyyy...w....',
    'yyyy........',
    '.yyyy.......',
    '.yyyyy....yy',
    '..yyyyyyyyy.',
    '....yyyyy...',
  ], 'V'),
  art('watermelon', 'Melon Slice', 'Sweets', [
    'GgrrrrrrrrrrgG',
    '.GgrrkrrkrrgG.',
    '..GgrrrrrrgG..',
    '...GgrkrrgG...',
    '....GgrrgG....',
    '.....GggG.....',
    '......GG......',
  ], 'm'),
  art('lemon', 'Zesty Lemon', 'Sweets', [
    '....yyyy....',
    '..yyyyyyyy..',
    '.yywyyyyyyy.',
    'yyyyyyyyyyyY',
    'yyyyyyyyyyYY',
    '.yyyyyyyyYY.',
    '..yyyyyyYY..',
    '....YYYY....',
  ], 'b'),
  art('carrot', 'Crunchy Carrot', 'Nature', [
    '...g.g....',
    '....gg.g..',
    '...ggg....',
    '...oooo...',
    '...oooO...',
    '...ooOo...',
    '....ooO...',
    '....oOo...',
    '....oo....',
    '.....o....',
  ], 'm'),
  art('ladybug', 'Ladybug', 'Pets', [
    '....kkkk....',
    '...kkkkkk...',
    '..rrrkkrrr..',
    '.rrkrkkrkrr.',
    '.rrrrkkrrrr.',
    'rkrrrkkrrrkr',
    'rrrrrkkrrrrr',
    'rrkrrkkrrkrr',
    '.rrrrkkrrrr.',
    '..rrrkkrrr..',
    '...rrkkrr...',
  ], 'g'),
  art('butterfly', 'Flutter', 'Nature', [
    '.pp........pp.',
    'pPPp......pPPp',
    'pPwPp.kk.pPwPp',
    'pPPPpk..kpPPPp',
    '.pPPPkkkkPPPp.',
    '..pppkkkkppp..',
    '..vvvkkkkvvv..',
    '.vVVvkkkkvVVv.',
    'vVwVv.kk.vVwVv',
    'vVVv......vVVv',
    '.vv........vv.',
  ], 'm'),
  art('owl', 'Night Owl', 'Night', [
    '.n........n.',
    '.nn......nn.',
    '.nnnnnnnnnn.',
    'nnwwwnnwwwnn',
    'nwwkwnnwkwwn',
    'nwwwwnnwwwwn',
    'nnnnnyynnnnn',
    'nnCCnyynCCnn',
    'nCCCCnnCCCCn',
    'nCCCCCCCCCCn',
    '.nCCCCCCCCn.',
    '..nnnnnnnn..',
    '...yy..yy...',
  ], 'V'),
  art('panda', 'Bamboo Panda', 'Pets', [
    '.kk......kk.',
    'kkkwwwwwwkkk',
    '.kwwwwwwwwk.',
    '.wwkkwwkkww.',
    'wwkkwwwwkkww',
    'wwkwkwwkwkww',
    'wwwwwkkwwwww',
    'wwwwwkkwwwww',
    '.wwwkwwkwww.',
    '.wwwwkkwwww.',
    '..wwwwwwww..',
  ], 'g'),
  art('pig', 'Pinky Pig', 'Pets', [
    '.PP......PP.',
    '.PpPPPPPPpP.',
    '.pppppppppp.',
    'ppkpppppkppp',
    'pppppppppppp',
    'ppppPPPPpppp',
    'pppPkPPkPppp',
    'ppppPPPPpppp',
    '.pppppppppp.',
    '..pppppppp..',
  ], 'b'),
  art('chick', 'Little Chick', 'Pets', [
    '....yyyy....',
    '...yyyyyy...',
    '..yykyyyyy..',
    '..yyyyyoo...',
    '..yyyyyooo..',
    '.yyyyyyyy...',
    'yYyyyyyyyy..',
    'yYYyyyyyyy..',
    '.yYYyyyyyy..',
    '..yyyyyyy...',
    '....o..o....',
    '...oo.oo....',
  ], 'b'),
  art('penguin', 'Pip the Penguin', 'Pets', [
    '....kkkk....',
    '...kkkkkk...',
    '..kkwkkwkk..',
    '..kkkoookk..',
    '.kkkwwwwkkk.',
    '.kkwwwwwwkk.',
    'kkkwwwwwwkkk',
    'kk.wwwwww.kk',
    '...wwwwww...',
    '...kwwwwk...',
    '...oo..oo...',
  ], 'b'),
  art('crab', 'Sunny Crab', 'Ocean', [
    '.rr........rr.',
    'rrrr......rrrr',
    '.rr..k..k..rr.',
    '..r.rrrrrr.r..',
    '...rrrrrrrr...',
    '..rrrrrrrrrr..',
    '.r.rrrrrrrr.r.',
    'r..r.r..r.r..r',
  ], 'c'),
  art('octopus', 'Inky', 'Ocean', [
    '...vvvvvv...',
    '..vvvvvvvv..',
    '.vvvvvvvvvv.',
    '.vvwkvvwkvv.',
    '.vvvvvvvvvv.',
    '.vvvvppvvvv.',
    '..vvvvvvvv..',
    '.vv.vv.vv.vv',
    '.v..v..v..v.',
    'v..v..v..v..',
  ], 'b'),
  art('turtle', 'Slow Shell', 'Ocean', [
    '.....GGGG.....',
    '...GGgGGgGG...',
    '..GgGGgGGgGG..',
    '.GGGgGGGGgGGg.',
    'gGgGGGGgGGGGgg',
    'gggggggggggggk',
    '.g..g....g..g.',
  ], 'b'),
  art('tree', 'Old Oak', 'Nature', [
    '.....gg.....',
    '....gggg....',
    '...gggggg...',
    '..ggGgggGg..',
    '...gggggg...',
    '..gggGgggg..',
    '.gggggggGgg.',
    'gggGgggggggg',
    '.gggggGgggg.',
    '.....nn.....',
    '.....nn.....',
    '....nnnn....',
  ], 'b'),
  art('snowman', 'Frosty', 'Night', [
    '....kkkk....',
    '....kkkk....',
    '...kkkkkk...',
    '....wwww....',
    '...wkwwkw...',
    '...wwoowww..',
    '....wwww....',
    '..wwwwwwww..',
    '.wwwkwwwwww.',
    '.wwwwwwwkww.',
    '.wwwkwwwwww.',
    '..wwwwwwww..',
  ], 'B'),
  art('crown', 'Royal Crown', 'Toys', [
    '.y....y....y..',
    '.yy..yyy..yy..',
    '.yyy.yyy.yyy..',
    '.yyyyyyyyyyy..',
    '.yyryyByyryy..',
    '.yyyyyyyyyyy..',
    '.YYYYYYYYYYY..',
  ], 'v'),
  art('gift', 'Surprise Box', 'Toys', [
    '...r....r...',
    '....r..r....',
    '.....rr.....',
    '.bbbbrrbbbb.',
    '.bbbbrrbbbb.',
    '.BBBBrrBBBB.',
    '.bbbbrrbbbb.',
    '.bbbbrrbbbb.',
    '.bbbbrrbbbb.',
    '.BBBBrrBBBB.',
  ], 'p'),
  art('balloon', 'Red Balloon', 'Toys', [
    '...rrrr...',
    '..rrrrrr..',
    '.rrwrrrrr.',
    '.rwrrrrrr.',
    '.rrrrrrrr.',
    '.rrrrrrRr.',
    '..rrrrRr..',
    '...rrRr...',
    '....rr....',
    '....k.....',
    '.....k....',
    '....k.....',
    '.....k....',
  ], 'b'),
  art('umbrella', 'Rainy Day', 'Nature', [
    '......k.......',
    '....pppppp....',
    '..pppppppppp..',
    '.pppppppppppp.',
    'pppppppppppppp',
    'p..p..k..p..p.',
    '......k.......',
    '......k.......',
    '......k.......',
    '....k.k.......',
    '.....k........',
  ], 'b'),
  art('cupcake', 'Cherry Cupcake', 'Sweets', [
    '.....r......',
    '....pppp....',
    '...pppppp...',
    '..ppwppppp..',
    '..pppppppp..',
    '.pppppppppp.',
    '.CcCcCcCcCc.',
    '..cCcCcCcC..',
    '..CcCcCcCc..',
    '...cCcCcC...',
  ], 'm'),
  art('pizza', 'Pizza Night', 'Sweets', [
    'CCCCCCCCCCCC',
    'CyyyyyyyyyyC',
    '.yyryyyyryy.',
    '..yyyyyyyy..',
    '...yryyry...',
    '....yyyy....',
    '.....yr.....',
    '......y.....',
  ], 'b'),
  art('note', 'Happy Tune', 'Toys', [
    '.....kkkk.',
    '.....kkkkk',
    '.....k...k',
    '.....k...k',
    '.....k...k',
    '.....k....',
    '.....k....',
    '..kkkk....',
    '.kkkkk....',
    '.kkkk.....',
  ], 'v'),
  art('key', 'Golden Key', 'Toys', [
    '.yyy..........',
    'yYyYy.........',
    'yy.yyyyyyyyyy.',
    'yYyYy....y.y..',
    '.yyy.....y.y..',
  ], 'b'),
  art('lighthouse', 'Lighthouse', 'Ocean', [
    '....yy....',
    '...kkkk...',
    '...wyyw...',
    '...kkkk...',
    '...rrrr...',
    '...wwww...',
    '...rrrr...',
    '..wwwwww..',
    '..rrrrrr..',
    '..wwwwww..',
    '.rrrrrrrr.',
    'BBBBBBBBBB',
    'BBBBBBBBBB',
  ], 'b'),
  art('sushi', 'Salmon Roll', 'Sweets', [
    '...kkkkkk...',
    '..kwwwwwwk..',
    '.kwwoooowwk.',
    '.kwoOOOOowk.',
    '.kwwoooowwk.',
    '..kwwwwwwk..',
    '...kkkkkk...',
  ], 'c'),
  art('gamepad', 'Game On', 'Toys', [
    '..SSS....SSS..',
    '.SSSSSSSSSSSS.',
    'SSkSSSSSSrSSSS',
    'SkkkSSSSbSySSS',
    'SSkSSSSSSgSSSS',
    'SSSSS....SSSSS',
    '.SSS......SSS.',
  ], 'v'),
  art('gem', 'Sparkle Gem', 'Toys', [
    '...tttttt...',
    '..twttwttt..',
    '.tttwttttwt.',
    'bbbbbbbbbbbb',
    '.bBbbbbbbBb.',
    '..bBbbbbBb..',
    '...bBbbBb...',
    '....bBBb....',
    '.....bb.....',
  ], 'V'),
  art('flowerpot', 'Potted Daisy', 'Nature', [
    '....w.w.....',
    '...wwywww...',
    '....wwww....',
    '....w.w.....',
    '.....g......',
    '...g.g.g....',
    '....ggg.....',
    '..OOOOOOO...',
    '...ooooo....',
    '...ooooo....',
    '....ooo.....',
  ], 'b'),
];

export function artById(id: string): Art {
  const a = ARTS.find((x) => x.id === id);
  if (!a) throw new Error('unknown art ' + id);
  return a;
}
