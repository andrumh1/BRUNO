// Serve BRUNO-built tiles and fonts from memory (no tile server at all).
// Used by the hosted preview, and useful for kiosks or offline demos.
//   const opts = await registerOfflineMap(maplibregl, tilesJson, glyphsJson);
//   <BrunoMap styleOptions={opts} ... />

const b64 = (s) => {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
};

export function registerOfflineMap(maplibregl, tilesPack, glyphPack) {
  const tiles = tilesPack.tiles;
  maplibregl.addProtocol('bruno', async (params) => {
    const path = params.url.replace('bruno://', '');
    if (path.startsWith('tiles/')) {
      const key = path.slice(6);
      return { data: tiles[key] ? b64(tiles[key]) : new ArrayBuffer(0) };
    }
    if (path.startsWith('fonts/')) {
      const range = decodeURIComponent(path).split('/').pop().replace('.pbf', '');
      return { data: glyphPack[range] ? b64(glyphPack[range]) : new ArrayBuffer(0) };
    }
    return { data: new ArrayBuffer(0) };
  });
  const m = tilesPack.meta;
  return {
    tiles: ['bruno://tiles/{z}/{x}/{y}'],
    glyphsUrl: 'bruno://fonts/{fontstack}/{range}.pbf',
    minzoom: m.minzoom,
    maxzoom: m.maxzoom,
    bounds: m.bounds,
  };
}
