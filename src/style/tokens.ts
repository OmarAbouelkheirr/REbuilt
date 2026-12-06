import tokensJson from './tokens.json';

export type PaletteToken = keyof typeof tokensJson.palette;
export type MaterialRole = keyof typeof tokensJson.materials;
export type AssetCategory = keyof typeof tokensJson.geometry.triangleBudgets;

export const STYLE_TOKENS = tokensJson;

export function getPaletteHex(token: PaletteToken): string {
  return tokensJson.palette[token].hex;
}

export function getTriangleBudget(category: AssetCategory): [number, number] {
  const [min, max] = tokensJson.geometry.triangleBudgets[category];
  return [min, max];
}
