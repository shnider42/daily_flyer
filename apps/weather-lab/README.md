# Weather Lab

DailyFlyer Visual weather outlooks, published predictions and a separate historical backtest. The default view is Boston Logan. Use a tracked location for scores or search worldwide for the current seven-day outlook. Watchlists are stored locally.

## Run

Use Python 3.10+ with time zone data and Node 20+. No package installation or API keys are required.

```sh
python3 -B -m unittest discover -s tests
node --test tests/*.test.js
python3 -m http.server 8000 -d public
```

Render serves `apps/weather-lab/public` on `feat/weather-lab`. GitHub runs [weather-lab.yml](https://github.com/shnider42/daily_flyer/actions/workflows/weather-lab.yml) from master at 02:23, 08:23, 14:23 and 20:23 UTC. Scheduled runs can be delayed. The job runs `python3 -B publish.py` and commits only the JSON under public/data on the app branch. Running publish.py locally rewrites those snapshots.

## Verification

- The index has the latest successful per-station outlook. Each field is a median across available providers. The range is the minimum to maximum across contributors. The sources share information and the range has no calibrated confidence level.
- The first successful collection in the 14:00–23:00 UTC window saves forecasts for dates 1–6 days ahead. Later collections can change the displayed outlook while the day's predictions remain fixed. Skipped days are left out. The scorecard retains 90 days of issues and [Git history](https://github.com/shnider42/daily_flyer/commits/feat/weather-lab/apps/weather-lab/public/data) retains earlier revisions.
- [NWS daily climate reports via Iowa State](https://mesonet.agron.iastate.edu/nws/clitable.php) supply observed highs, lows and measurable precipitation. Accept reports only after the standard-time day ends. Local calendar forecasts differ by one hour from standard-time reports during daylight saving. First accepted outcomes persist. Check corrections against Git history before any manual intervention.
- The backtest uses [Open-Meteo previous runs](https://open-meteo.com/en/docs/previous-runs-api) for four global models. Each target hour has a 24-hour lead. Compute daily extremes only with complete local-day hourly coverage, including 23- and 25-hour dates. Never score a backtest as a published prediction.
- Errors are mean absolute differences. Bias is forecast minus measurement. CSV uses selected display units, retains missing fields and includes each contributing model. Verify sample size before comparing sources.

## Data and licensing

Eight global models from [Open-Meteo](https://open-meteo.com/en/docs), plus complete hourly days from [NWS](https://www.weather.gov/documentation/services-web-api) at tracked stations. Open-Meteo data are adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Geocoding by GeoNames via Open-Meteo. This deployment assumes noncommercial use of the [free service](https://open-meteo.com/en/pricing). No paid feeds. Inter is bundled under the SIL Open Font License in public/inter-license.txt.

## Hourly, observations and changes

- The Forecast and Hourly tabs request the latest observation and active point alerts directly from NWS for tracked stations. The app shows timestamps and links to the NWS. Reports more than 90 minutes old are marked delayed and those older than six hours are omitted. Active alerts refresh approximately every five minutes while visible. This is a planning tool and cannot replace official warnings.
- Hourly requests 48 hours from the same global centers on demand. Time is displayed in the selected location's zone. Open-Meteo stamps precipitation, snowfall, gusts and probability at interval end, so the chart aligns them with the start of each hour. Counts and medians are per field. No hourly values feed the daily score ledger.
- The planner returns uninterrupted full future hours with known hourly median precipitation chance and wind within the selected limits. Daylight mode requires each hour to fit completely between sunrise and sunset. It does not evaluate weather hazards.
- The published index includes one previous successful outlook per station, restricted to overlapping dates. Recent changes and original issued forecasts are independent. The head-to-head view compares absolute errors only where both forecasts and an observation exist.

## Station links and maps

Open [Kansas City](https://dfe-weather-lab.onrender.com/?station=MCI#forecast) using the station code MCI or KMCI. Tracked searches also recognize KC and KCI. Scorekeeping uses Kansas City International, Missouri. The 2026-12-20 backtest observation uses the completed day in the [December 23 NWS CF6 bulletin](https://api.weather.gov/products/94d816cb-e89f-4081-b070-2703cfda1454). The daily archive had only a partial report. All 20 overlapping dates in the initial history matched the monthly bulletin.

- [Radar](https://dfe-weather-lab.onrender.com/?station=MCI#radar) plays recent observations from [RainViewer](https://www.rainviewer.com/api/weather-maps-api.html) on request. Coverage and update timing vary. This deployment assumes noncommercial use.
- [Snowfall](https://dfe-weather-lab.onrender.com/?station=MCI#snow) samples 9 or 15 points. Totals start at the next whole UTC hour. For each 12, 24 or 48 hour interval, the app takes the median of at least two complete new snowfall totals from IFS, GFS and ICON via Open-Meteo. They do not measure snow depth. Move the map and use "Sample this area" to request new points.
- Loading a map shares the visible area with [OpenStreetMap](https://www.openstreetmap.org/copyright) tile servers. Radar requests overlays from RainViewer and Snowfall sends sample coordinates to Open-Meteo. The app bundles [Leaflet](https://leafletjs.com/) 1.9.4 under the BSD 2-Clause license in public/vendor/leaflet-license.txt.

## Adaptive guidance

The publisher computes separate weights for highs, lows and precipitation by station and lead (one through six days). It uses only prior published predictions with observed outcomes recorded before the current update. The median remains available for comparison. Historical replay results never contribute.

Within the 90-day window, at least two available sources need 14 shared days. Select the largest group with at least 14 dates in common and at least 80% as many shared dates as the best-covered pair. Break ties by larger shared count. Calculate inverse mean absolute error with offsets of 1 °F or 0.02 inches. Normalize and shrink the weights toward equal weighting using n / (n + 28), where n is the shared count. Suppress conflicting temperature estimates if the adaptive high falls below the low. Eligible predictions are frozen and scored separately.
