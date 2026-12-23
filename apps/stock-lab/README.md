# Stock Lab

[Stock Lab](https://dfe-stock-lab.onrender.com/) shows daily USD closes, time-stamped forecasts, historical replays and a practice portfolio. All trades are simulated. There is no brokerage connection.

## Run and deploy

From this directory, run the checks and start a local server with Node 20+ and Python 3.10+.

```sh
node --test tests/*.test.js
python3 -B -m unittest discover -s tests
python3 -m http.server 8000 --directory public
```

Open http://localhost:8000/. No package install or build is needed. Render serves `apps/stock-lab/public` from `feat/stock-lab` after the Node tests pass.

## Public forecast record

[Scores](https://dfe-stock-lab.onrender.com/#scores) tracks the trend model for 19 stocks at 1, 5, 21 and 63 trading sessions. The [first 76 predictions](https://github.com/shnider42/daily_flyer/commit/4538b2c65bbe73ee593c0d5ac594a80ba37b6d06) were published before the December 23, 2026 open. [File history](https://github.com/shnider42/daily_flyer/commits/feat/stock-lab/apps/stock-lab/public/forecasts.json) lets anyone compare the original prices, forecasts and target dates with subsequent results.

The [GitHub Actions workflow](https://github.com/shnider42/daily_flyer/actions/workflows/stock-lab.yml) runs from `master` and checks out `feat/stock-lab`. It requests a weekday run at 8:47 pm, Monday through Saturday at 5:37 am and weekdays at 8:21 am, all Eastern. The schedule runs without an open browser. It commits only changed `public/closes.json` and `public/forecasts.json` on the app branch. GitHub can delay scheduled runs.

1. `python3 -B snapshot.py` appends complete sessions shared by all 19 symbols. It rejects gaps, duplicate dates, invalid bars and revisions to previously used prices. Investigate source corrections and stock splits before resuming a failed update. Never silently change published inputs or outcomes.
2. `node publish.js` resolves each pending prediction using the exact target session once its close is available, even if a run was missed. It issues at most one batch between the latest completed session and the next open. It skips missed forecasts. `public/calendar.js` contains [NYSE trading holidays and early closes](https://www.nyse.com/markets/hours-calendars) through 2029. Maintain it for unscheduled closures and extend it before October 2029 to cover the longest horizon.
3. The last morning check allows `node publish.js --late-feed`. If prices lag one trading session, the batch records the older input date and projects one extra step to the future target. With a larger delay, new forecasts pause. Existing predictions stay fixed.

The CSV export covers all records for the selected horizon and stocks. `origin` is the session preceding the forecast period, `through` is the last observed close and `target` is the due session. `issuedAt` and `recordedAt` are UTC timestamps. Errors are fractions of the actual closing price. Blank outcomes are pending and excluded from aggregates. The sample contains overlapping time periods and correlated stocks.

## Data and privacy

Closing prices come from [Pubmarks](https://github.com/Pubmarks/datasets), rounded to cents. [Stock Analysis](https://stockanalysis.com/stocks/aapl/history/) supplied the December 22, 2026 closes, marked in `sourceOverrides`. The app displays the latest published date and checks for updates every 15 minutes while visible. Prices are end of day and can arrive late.

If the published data is delayed, manual Refresh also requests public OHLCV CSVs from Pubmarks for selected, watched and held built-in stocks. The provider sees the requested symbols. These local updates only affect that browser. Practice trades, balances and imported CSVs stay in browser storage. The app skips conflicting price histories and does not automatically adjust share counts for splits.

For another stock, import a UTF-8 CSV with a Date column (YYYY-MM-DD) and a Close column in USD, one observation per trading day with a consistent split basis. Extra columns are ignored. Use 127–5,000 distinct sessions, no more than 2 MB. The program treats each supplied row as one session and cannot detect missing trading days. Browser storage is local and can be cleared. Exported trade history is for record keeping.

## Methods

Trend takes one quarter of the mean of the most recent 126 log returns as its daily drift. Flat sets drift to zero. For horizon h the median is the latest close times exp(h × drift). Multiplying by exp(±1.28155 × sample standard deviation × √h) gives the pointwise 10th and 90th percentiles. This assumes independent normal log returns with constant volatility. Such ranges can miss shocks, regime changes and parameter error. The simple shrinkage factor is a modeling choice.

The rolling backtest scores at most 252 overlapping windows. Each forecast is fit only to data available through its origin. Model and baseline errors use the mean of absolute errors divided by the realized close. Coverage counts realized closes inside the modeled interval. These examples do not establish an investing edge. Historical paper fills use hindsight, whole shares at the chosen close and average cost. No commissions, taxes, dividends, slippage, margin or short sales are simulated.

## Assets

[Inter](https://github.com/rsms/inter) is bundled under the SIL Open Font License in public/inter-license.txt. Monochrome brand paths come from [Simple Icons](https://github.com/simple-icons/simple-icons) under CC0. The marks identify the companies and belong to their respective owners.
