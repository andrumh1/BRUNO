// Light entry: importing this file does NOT download three.js.
// <BrunoMall /> loads the 3D engine on first render (its own code-split chunk).
export { default, default as LazyBrunoMall, preloadBrunoMall } from './LazyBrunoMall';
export { createMallApi, normalizeMall, normalizeStore, normalizeProduct, normalizeFloor, normalizeAisle } from './api';
export { STRINGS_EN, STRINGS_ES, STRINGS_PT, STRINGS_GN } from './strings';
