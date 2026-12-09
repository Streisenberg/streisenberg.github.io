/**
 * The real places that are baked from open map data, shared by fetch-geo.mjs
 * (which downloads the sources) and bake.mjs (which turns them into points).
 */
export const PLACES = {
  // The whole strait, from the Sea of Marmara (south) to the Black Sea (north).
  bosphorus: {
    centre: { lat: 41.088, lon: 29.035 },
    radius: 17000, // metres
    terrainZoom: 11,
    imagery: { source: 's2', zoom: 11 },
  },
  // The skyline cluster on the west side of downtown.
  'houston-downtown': {
    centre: { lat: 29.7592, lon: -95.368 },
    radius: 640,
    osm: 'houston-downtown',
    imagery: { source: 'usgs', zoom: 16 },
  },
  // MD Anderson's main campus inside the Texas Medical Center.
  'md-anderson': {
    centre: { lat: 29.7068, lon: -95.3985 },
    radius: 560,
    osm: 'md-anderson',
    imagery: { source: 'usgs', zoom: 16 },
  },
};

export const SOURCES = {
  terrain: {
    url: (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
    file: (z, x, y) => `data/terrain/terrarium-${z}-${x}-${y}.png`,
    credit: 'Mapzen Terrain Tiles on AWS (SRTM, GMTED2010, ETOPO1)',
  },
  s2: {
    url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`,
    file: (z, x, y) => `data/imagery/s2-${z}-${x}-${y}.jpg`,
    credit: 'Sentinel-2 cloudless 2016 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0',
  },
  usgs: {
    url: (z, x, y) => `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`,
    file: (z, x, y) => `data/imagery/usgs-${z}-${x}-${y}.jpg`,
    credit: 'USGS The National Map: Orthoimagery (public domain)',
  },
  osm: {
    file: (name) => `data/osm/${name}.json`,
    credit: '© OpenStreetMap contributors, ODbL',
  },
};

const DEG = Math.PI / 180;
export const M_PER_DEG_LAT = 110574;
export const mPerDegLon = (lat) => 111320 * Math.cos(lat * DEG);

/** Web-Mercator tile coordinates (fractional) of a point. */
export function tileXY(lat, lon, z) {
  const n = 2 ** z;
  return [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan(lat * DEG)) / Math.PI) / 2) * n];
}

/** Inclusive tile range covering a circle around a place. */
export function tileRange(place, z, margin = 1.06) {
  const r = place.radius * margin;
  const dLat = r / M_PER_DEG_LAT, dLon = r / mPerDegLon(place.centre.lat);
  const [x0, y1] = tileXY(place.centre.lat - dLat, place.centre.lon - dLon, z);
  const [x1, y0] = tileXY(place.centre.lat + dLat, place.centre.lon + dLon, z);
  return { z, x0: Math.floor(x0), x1: Math.floor(x1), y0: Math.floor(y0), y1: Math.floor(y1) };
}
