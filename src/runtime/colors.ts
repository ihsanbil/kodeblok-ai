/** a colour value from a block: "#RRGGBB" stays, anything else is off (black) */
export const COLOR_HEX = (c: string): string => (/^#[0-9a-fA-F]{6}$/.test(c) ? c.toUpperCase() : '#000000');
