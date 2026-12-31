/** Material themes: premium finishes + a no-material clay option. */
export interface MaterialTheme {
  id: string;
  name: string;
  wallExterior: string;
  wallInterior: string;
  floor: string;
  slab: string;
  roof: string;
  door: string;
  trim: string;
  furniture: string;
  floorTexture: 'tile' | 'marble' | 'wood' | 'stone' | 'none';
  wallTexture: 'plaster' | 'stone' | 'none';
  roughness: number;
  clay?: boolean;
}

export const MATERIAL_THEMES: MaterialTheme[] = [
  { id: 'premium-marble', name: 'Premium Marble', wallExterior: '#ece5d8', wallInterior: '#f7f3ea', floor: '#e8e2d6', slab: '#cfc8ba', roof: '#8a4b32', door: '#5d3a22', trim: '#8a7a5c', furniture: '#7a5c40', floorTexture: 'marble', wallTexture: 'plaster', roughness: 0.35 },
  { id: 'premium-teak', name: 'Premium Teak Wood', wallExterior: '#e3d3b8', wallInterior: '#f3ead9', floor: '#9a6b42', slab: '#b8a88f', roof: '#6e3f28', door: '#4e2f1a', trim: '#6e5136', furniture: '#8a5a33', floorTexture: 'wood', wallTexture: 'plaster', roughness: 0.55 },
  { id: 'luxury-dark', name: 'Luxury Dark', wallExterior: '#3a3f44', wallInterior: '#e8e6e1', floor: '#4a4238', slab: '#55504a', roof: '#23262a', door: '#c9a45c', trim: '#c9a45c', furniture: '#6b5a44', floorTexture: 'marble', wallTexture: 'stone', roughness: 0.4 },
  { id: 'modern-concrete', name: 'Modern Concrete', wallExterior: '#b9b9b4', wallInterior: '#eeeeea', floor: '#a9a9a2', slab: '#8f8f89', roof: '#4c4c4c', door: '#333333', trim: '#5a5a5a', furniture: '#7d7466', floorTexture: 'stone', wallTexture: 'stone', roughness: 0.85 },
  { id: 'classic-cream', name: 'Classic Cream', wallExterior: '#f0e3c8', wallInterior: '#faf3e3', floor: '#cbb28a', slab: '#d8c9a8', roof: '#a0522d', door: '#7a4a28', trim: '#a8895c', furniture: '#96754e', floorTexture: 'tile', wallTexture: 'plaster', roughness: 0.7 },
  { id: 'terracotta-heritage', name: 'Terracotta Heritage', wallExterior: '#c98a63', wallInterior: '#f5e8d8', floor: '#b07a52', slab: '#c4a582', roof: '#8f3f24', door: '#5a3420', trim: '#7a4a30', furniture: '#8a5f3d', floorTexture: 'tile', wallTexture: 'plaster', roughness: 0.8 },
  { id: 'coastal-white', name: 'Coastal White', wallExterior: '#f7f7f2', wallInterior: '#ffffff', floor: '#d9d2c2', slab: '#e2ded2', roof: '#7a8a92', door: '#5b7a8a', trim: '#9db3ba', furniture: '#a8b8b0', floorTexture: 'wood', wallTexture: 'plaster', roughness: 0.6 },
  { id: 'sandstone', name: 'Sandstone Premium', wallExterior: '#d9bd93', wallInterior: '#f6ecd9', floor: '#c9ab7d', slab: '#cbb28f', roof: '#9a5a36', door: '#6b4226', trim: '#a07c4e', furniture: '#8f6f47', floorTexture: 'stone', wallTexture: 'stone', roughness: 0.75 },
  { id: 'clay-none', name: 'Without Material (Clay)', wallExterior: '#e6e6e6', wallInterior: '#f2f2f2', floor: '#dcdcdc', slab: '#d0d0d0', roof: '#c8c8c8', door: '#bdbdbd', trim: '#b0b0b0', furniture: '#c4c4c4', floorTexture: 'none', wallTexture: 'none', roughness: 1, clay: true },
];

export function themeById(id: string | undefined): MaterialTheme {
  return MATERIAL_THEMES.find((t) => t.id === id) ?? MATERIAL_THEMES[0];
}

/** Map free-text material words from a 2D file to a theme id. */
export function themeFromText(text: string): string | undefined {
  const t = text.toLowerCase();
  if (/clay|no material|without material|plain/.test(t)) return 'clay-none';
  if (/marble/.test(t)) return 'premium-marble';
  if (/teak|wood|oak|walnut/.test(t)) return 'premium-teak';
  if (/luxury|dark|black|gold/.test(t)) return 'luxury-dark';
  if (/concrete|industrial|grey|gray/.test(t)) return 'modern-concrete';
  if (/terracotta|heritage|brick/.test(t)) return 'terracotta-heritage';
  if (/coastal|white|beach/.test(t)) return 'coastal-white';
  if (/sandstone|stone/.test(t)) return 'sandstone';
  if (/cream|classic/.test(t)) return 'classic-cream';
  return undefined;
}
