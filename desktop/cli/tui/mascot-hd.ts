/**
 * Auto-generated solid half-block pixel sprite from assets/logo-transparent.png.
 * Each row is 1 vertical pixel; rendered 2 pixels per terminal cell using half-blocks.
 */
export type SpriteRGB = readonly [number, number, number];

export const MASCOT_PALETTE: Record<string, SpriteRGB> = {
  K: [18, 16, 18],
  D: [92, 42, 16],
  S: [198, 92, 24],
  O: [242, 130, 38],
  L: [252, 168, 76],
  C: [255, 244, 224]
};

export interface PixelSprite {
  width: number;
  height: number;
  rows: readonly string[];
}

export const FOXBACK_SPRITE_WIDE: PixelSprite = {
  width: 36,
  height: 36,
  rows: [
    '.............O......................',
    '.............LLO................L...',
    '.............OOOL..............LO...',
    '.............OSDOL...........LLOD...',
    '.............OSKDLLL........LLLKD...',
    '.............OSKKDLLLLLLLLLLLLDKD...',
    '.............OSKKDOLLLLLLLLLLLDKD...',
    '.............OLKSLLLLLLLLLLLLLLDD...',
    '.............OLSLLLLLLLLLLLLLLLLS...',
    '.............DSSSSSSSSSSSSSSSSSSSS..',
    '.............KKKKKKKKKKKKKKKKKKKKK..',
    '............KKDCDCKKDCDDKKKKKKDCCKK.',
    '............KDCSCDKKCCCCDKKKKCSCCKD.',
    '............DKCCCCKKCCCCCKKKKCSCCKO.',
    '...........SOKKDDDKKKCCCCKKSKCCCDKLS',
    '...........SSSDKKKKKKKDDKDLLODKKKSLO',
    '............SOOOLLLLOSSSOLSKDLLLLOS.',
    '.............SOOOOOOLLLLOLLKLOLLLLS.',
    '........OL.....SOOOOOOLLSDDDDSLLO...',
    '......OLLLL.....KDOOOOOOLLLLLLOO....',
    '....LLLLLLLLD...DDKDSOOOOOLOOO......',
    '...LLLLOOLL....DLOSDKKDDSOSDK.......',
    '..OLLL..OO....LLLLOOOSDDKKKD........',
    '.LLLS...S....LLLLLOOOOOOOOOO........',
    '.LLS.......LLLLLLLLLOLOOOOOS........',
    'SLL.......LLLLLLLLLLLLLLOOOO........',
    'OLO......LLOOLLLLLLLLLLOLLO.........',
    'OLL......LOOOSDDDSLLLLOLLLO.........',
    'OLO.....SLOOOOLLSKOLLLLLOO..........',
    'SOO.....LOOOOOOOLDSLLLLLS.O.........',
    '.OOO....LOOOOOOOLSDLLLO.SOO.........',
    '.SOLS...LOOOOOOOOSKOLLL.OOL.........',
    '..OOOS..SOOOOOOOODKSLLO.OOO.........',
    '...OOOOSSOOOOOOODKKDLLO.OO..........',
    '....SOOOOOOOOOOSSSDDOOLSSOO.........',
    '......SSOOOOOOOOOOO.OOOO.OOS........',
  ]
};

export const FOXBACK_SPRITE_COMPACT: PixelSprite = {
  width: 24,
  height: 24,
  rows: [
    '.........L..............',
    '.........OL..........L..',
    '.........SDLL......LLD..',
    '.........SKDLLLLLLLLDD..',
    '.........OKDLLLLLLLLDD..',
    '.........OSLLLLLLLLLLS..',
    '.........DDDDDDDDDDDDDD.',
    '........KDDCKDCKKKKKDCK.',
    '........KCCCKCCCCKKCCCD.',
    '........SDDCKDCCCKDCCCDL',
    '........SSDDDDDDDSSDDDOO',
    '........SSOOOLLLLODOLLL.',
    '.....LL...SSOOOOSDSSLO..',
    '...LLLLL...DDSOOOLOO....',
    '..LLOOL...LLSDDDDDD.....',
    '.OO..S...LLLLOOSSSO.....',
    'LLS....LLLLLLLOOOOS.....',
    'OL....LLLLLLLLOLLL......',
    'SO....LOOSDDLLLOLS......',
    'OO....OOOOLDSLLLLS......',
    'SOO...OOOOOSSLL.SO......',
    '.SOS..OOOOOSDLL.OL......',
    '..SOOOOOOOODKOLDOS......',
    '...SSOOOOOOOOOOLSO......',
  ]
};
