# Plant Plot

A Daily Flyer landscaping journal for remembering what was done where and planning the next visit. The opening map shows fictional sample records around Boston. Add a plot to replace the samples with an empty personal journal and the new plot. Sample edits are temporary. Each plot supports a recurring task plus incidental work. For independent schedules at one site, add separate plots at the same coordinates.

## Run and deploy

From this directory, use Node 22 or newer for the test suite. No package install is needed.

```sh
node --test tests/*.test.mjs
python3 -m http.server 8160 --directory public
```

Render serves apps/plant-plot/public on the feat/plant-plot branch after the tests pass. Use HTTPS or localhost for GPS and secure browser APIs. There is no backend, background job or required account.

## Planning and review

A completed visit for the matching task restarts the interval. Extra work leaves it unchanged. Users can book the next date explicitly or download an all-day iCalendar file. A calendar file is a single snapshot. A booking stays fixed until a matching visit or a manual change.

The task rules in public/plan.mjs consider wind, hot or freezing temperatures, forecast precipitation and recent precipitation. Plant Plot checks up to three days after the target date. Hot, dry weather can advance a moisture check by one day. An overdue plot stays flagged, with the original due date retained alongside the suggested date. These scheduling heuristics do not measure plant health or soil moisture. Review conditions locally.

Mark caught up records a checkpoint of the dates and statuses on screen. Catch up shows visits logged since that check and changed suggestions. The next matching visit can compare its completion date against a weather estimate from the checkpoint. The difference measures when the visit happened, not whether the weather forecast was accurate.

## Data and services

Journal data is stored in localStorage on this origin. Export a JSON backup before clearing site data or changing devices. Import replaces the journal after confirmation. Backups include exact locations and notes. The app sends no journal data to a personal account, analytics service or public repository. Optional directions open coordinates in Google Maps, and a calendar entry includes the plot name.

The viewed region is visible to the tile provider. User-initiated searches use [Photon](https://photon.komoot.io/) and, if needed, GeoNames via [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api). GPS runs only on request. Weather lookups use coordinates rounded to 0.01 degrees. Open pages refresh on return and every 30 minutes. Recent weather is a model estimate. Cached forecasts up to 12 hours old can be displayed after failures but never used for scheduling when stale.

- [Open-Meteo](https://open-meteo.com/en/docs) weather data adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This free deployment assumes noncommercial use. The [US National Weather Service](https://www.weather.gov/documentation/services-web-api) hourly fallback lacks past totals. Review provider licenses before commercial use.
- [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/) data from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The five unmodified vector tiles in public/boston come from the 20261220_080001_pt OpenFreeMap planet release, distributed under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). They are used for the sample view only. The live map requests vector tiles on demand. OpenStreetMap standard tiles are a fallback for failed requests, with visible credits and standard browser caching.
- Leaflet 1.9.4 and Inter are shared with the Weather Lab theme. Fraunces 600 from Google Fonts. Font and library licenses are in public and public/vendor.
- public/vendor/decoder.mjs is an ESM bundle of @mapbox/vector-tile 2.0.4 and pbf 4.0.1. The entry reexports VectorTile and Pbf (default from pbf), bundled and minified via esbuild 0.25.0. Third-party licenses are in decoder-licenses.txt.
