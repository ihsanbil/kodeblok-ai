/* micro:bit LED data: the 5x5 font for characters 32–126, the built-in icons and the arrows.
   Taken from pxt-microbit (Microsoft MakeCode for micro:bit), MIT License, Copyright (c) Microsoft Corporation.
   See docs/adr/0008-makecode-style-blocks.md and the credits in Help → About. These are LED patterns (data);
   no MakeCode code, artwork or logo is used. */

/** 5 numbers per character (one per row, bit 4 = leftmost LED), for character codes 32 to 126 */
export const FONT_DATA: readonly number[] = [
  0, 0, 0, 0, 0, 8, 8, 8, 0, 8, 10, 10, 0, 0, 0, 10, 31, 10, 31, 10, 14, 25, 14, 19, 14, 25, 18, 4, 9, 19, 12, 18, 12,
  18, 13, 8, 8, 0, 0, 0, 4, 8, 8, 8, 4, 8, 4, 4, 4, 8, 0, 10, 4, 10, 0, 0, 4, 14, 4, 0, 0, 0, 0, 4, 8, 0, 0, 14, 0, 0,
  0, 0, 0, 8, 0, 1, 2, 4, 8, 16, 12, 18, 18, 18, 12, 4, 12, 4, 4, 14, 28, 2, 12, 16, 30, 30, 2, 4, 18, 12, 6, 10, 18,
  31, 2, 31, 16, 30, 1, 30, 2, 4, 14, 17, 14, 31, 2, 4, 8, 16, 14, 17, 14, 17, 14, 14, 17, 14, 4, 8, 0, 8, 0, 8, 0, 0,
  4, 0, 4, 8, 2, 4, 8, 4, 2, 0, 14, 0, 14, 0, 8, 4, 2, 4, 8, 14, 17, 6, 0, 4, 14, 17, 21, 19, 12, 12, 18, 30, 18, 18,
  28, 18, 28, 18, 28, 14, 16, 16, 16, 14, 28, 18, 18, 18, 28, 30, 16, 28, 16, 30, 30, 16, 28, 16, 16, 14, 16, 19, 17,
  14, 18, 18, 30, 18, 18, 28, 8, 8, 8, 28, 31, 2, 2, 18, 12, 18, 20, 24, 20, 18, 16, 16, 16, 16, 30, 17, 27, 21, 17, 17,
  17, 25, 21, 19, 17, 12, 18, 18, 18, 12, 28, 18, 28, 16, 16, 12, 18, 18, 12, 6, 28, 18, 28, 18, 17, 14, 16, 12, 2, 28,
  31, 4, 4, 4, 4, 18, 18, 18, 18, 12, 17, 17, 17, 10, 4, 17, 17, 21, 27, 17, 18, 18, 12, 18, 18, 17, 10, 4, 4, 4, 30, 4,
  8, 16, 30, 14, 8, 8, 8, 14, 16, 8, 4, 2, 1, 14, 2, 2, 2, 14, 4, 10, 0, 0, 0, 0, 0, 0, 0, 31, 8, 4, 0, 0, 0, 0, 14, 18,
  18, 15, 16, 16, 28, 18, 28, 0, 14, 16, 16, 14, 2, 2, 14, 18, 14, 12, 18, 28, 16, 14, 6, 8, 28, 8, 8, 14, 18, 14, 2,
  12, 16, 16, 28, 18, 18, 8, 0, 8, 8, 8, 2, 0, 2, 2, 12, 16, 20, 24, 20, 18, 8, 8, 8, 8, 6, 0, 27, 21, 17, 17, 0, 28,
  18, 18, 18, 0, 12, 18, 18, 12, 0, 28, 18, 28, 16, 0, 14, 18, 14, 2, 0, 14, 16, 16, 16, 0, 6, 8, 4, 24, 8, 8, 14, 8, 7,
  0, 18, 18, 18, 15, 0, 17, 17, 10, 4, 0, 17, 17, 21, 27, 0, 18, 12, 12, 18, 0, 17, 10, 4, 24, 0, 30, 4, 8, 30, 6, 4,
  12, 4, 6, 8, 8, 8, 8, 8, 24, 8, 12, 8, 24, 0, 0, 12, 3, 0
];

/** icon name, its English label (translated in the palette) and its 25 LEDs, row by row (1 = on) */
export const ICONS: readonly (readonly [string, string, string])[] = [
  ['Heart', 'heart', '0101011111111110111000100'],
  ['SmallHeart', 'small heart', '0000001010011100010000000'],
  ['Happy', 'happy', '0000001010000001000101110'],
  ['Sad', 'sad', '0000001010000000111010001'],
  ['Confused', 'confused', '0000001010000000101010101'],
  ['Angry', 'angry', '1000101010000001111110101'],
  ['Asleep', 'asleep', '0000011011000000111000000'],
  ['Surprised', 'surprised', '0101000000001000101000100'],
  ['Silly', 'silly', '1000100000111110001100011'],
  ['Fabulous', 'fabulous', '1111111011000000101001110'],
  ['Meh', 'meh', '1101100000000100010001000'],
  ['Yes', 'yes', '0000000001000101010001000'],
  ['No', 'no', '1000101010001000101010001'],
  ['Triangle', 'triangle', '0000000100010101111100000'],
  ['LeftTriangle', 'left triangle', '1000011000101001001011111'],
  ['Chessboard', 'chessboard', '0101010101010101010101010'],
  ['Diamond', 'diamond', '0010001010100010101000100'],
  ['SmallDiamond', 'small diamond', '0000000100010100010000000'],
  ['Square', 'square', '1111110001100011000111111'],
  ['SmallSquare', 'small square', '0000001110010100111000000'],
  ['Scissors', 'scissors', '1100111010001001101011001'],
  ['TShirt', 't-shirt', '1101111111011100111001110'],
  ['Rollerskate', 'rollerskate', '0001100011111111111101010'],
  ['Duck', 'duck', '0110011100011110111000000'],
  ['House', 'house', '0010001110111110111001010'],
  ['Tortoise', 'tortoise', '0000001110111110101000000'],
  ['Butterfly', 'butterfly', '1101111111001001111111011'],
  ['StickFigure', 'stick figure', '0010011111001000101010001'],
  ['Ghost', 'ghost', '0111010101111111111110101'],
  ['Sword', 'sword', '0010000100001000111000100'],
  ['Giraffe', 'giraffe', '1100001000010000111001010'],
  ['Skull', 'skull', '0111010101111110111001110'],
  ['Umbrella', 'umbrella', '0111011111001001010011100'],
  ['Snake', 'snake', '1100011011010100111000000'],
  ['Rabbit', 'rabbit', '1010010100111101101011110'],
  ['Cow', 'cow', '1000110001111110111000100'],
  ['QuarterNote', 'quarter note', '0010000100001001110011100'],
  ['EighthNote', 'eighth note', '0010000110001011110011100'],
  ['Pitchfork', 'pitchfork', '1010110101111110010000100'],
  ['Target', 'target', '0010001110110110111000100']
];
export const ARROWS: readonly (readonly [string, string, string])[] = [
  ['North', 'North', '0010001110101010010000100'],
  ['NorthEast', 'North East', '0011100011001010100010000'],
  ['East', 'East', '0010000010111110001000100'],
  ['SouthEast', 'South East', '1000001000001010001100111'],
  ['South', 'South', '0010000100101010111000100'],
  ['SouthWest', 'South West', '0000100010101001100011100'],
  ['West', 'West', '0010001000111110100000100'],
  ['NorthWest', 'North West', '1110011000101000001000001']
];

/** the 5 columns x 5 rows of a character (1 = on), or a blank for characters the font doesn't have */
export function glyph(ch: string): number[][] {
  const code = ch.charCodeAt(0);
  const i = code >= 32 && code <= 126 ? code - 32 : 0;
  return Array.from({ length: 5 }, (_, row) => {
    const bits = FONT_DATA[i * 5 + row] ?? 0;
    return Array.from({ length: 5 }, (_, col) => (bits >> (4 - col)) & 1);
  });
}
