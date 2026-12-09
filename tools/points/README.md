# Point files

The site draws every landmark as a field of points. This folder holds the
offline tool that makes those point files (`public/points/*.bin`). It is not
part of the website build: run it only when a shape should change.

```
cd tools/points
npm install
node bake.mjs                 # every shape
node bake.mjs medal globe     # only these
```

Each file holds 60,000 points (720 KB). The layout is described at the top of
`bake.mjs`. To add a shape to the site, add a target in `bake.mjs`, bake it,
then list it in `lib/stage/formations.ts`.

## Where the shapes come from

| Shape | Source |
| --- | --- |
| `maidens-tower`, `white-tower`, `tunel-tram`, `airliner`, `medal` | The 3D models in `public/assets/*.glb`. The site itself never downloads these models; they are only the input here. |
| `globe` | Land outlines from Natural Earth (`world-atlas`), public domain. |
| `bosphorus` | Elevation: Mapzen Terrain Tiles on AWS (SRTM, GMTED2010, ETOPO1). Colour: Sentinel-2 cloudless 2016 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0. |
| `houston-skyline`, `md-anderson` | Building footprints and heights: © OpenStreetMap contributors, ODbL. Ground colour: USGS The National Map orthoimagery, public domain. |

These credits are also shown in the site footer. Keep them there: the
OpenStreetMap and Sentinel-2 licences require attribution.

The downloaded map data is kept in `data/` so a bake gives the same result
every time. `node fetch-geo.mjs` downloads it again (`places.mjs` lists the
places and the services).

Notes on accuracy:

- The medal is baked with the portrait of Alfred Nobel to the front. In the
  browser it turns by itself and slows as the portrait comes round (`spin` in
  `lib/stage/formations.ts`).

- Heights on the Bosphorus are exaggerated five times so the hills read at
  this size. The three bridges and the two university markers are drawn in by
  hand from their coordinates.
- OpenStreetMap has no height for several MD Anderson buildings. `bake.mjs`
  gives those an estimated height (see `md-anderson` there), so the campus is
  a faithful plan with approximate elevations.
