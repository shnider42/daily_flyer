# Stock Lab

A browser-based DailyFlyer visual tool for exploring stock prices, comparing historical forecasts and managing simulated positions. It never places orders or connects to a broker.

## Run and deploy

From this directory run `node --test tests/*.test.js` with Node 20+ and `python3 -m http.server 8000 --directory public`. Open http://localhost:8000/. There is no package install or build. Render serves `apps/stock-lab/public` from `feat/stock-lab` with the tests as a build check.

## Data

The static snapshot includes 19 tickers over 504 shared sessions. Run `python3 snapshot.py` to regenerate it, then inspect the ranges and run tests before committing. Prices are USD daily closes from [Pubmarks](https://github.com/Pubmarks/datasets) and rounded to cents. The on-demand Refresh action requests the public OHLCV CSV for selected, watched and held built-in tickers directly from Pubmarks. The host sees requests for these symbols. Orders, cash balances and custom CSVs stay in the current browser. If a recorded fill disagrees with updated history, that update is skipped to prevent mixing split bases. The app does not automatically convert earlier share counts for stock splits.

For another stock, import a UTF-8 CSV with a Date column (YYYY-MM-DD) and a Close column in USD, one observation per trading day with a consistent split basis. Extra columns are ignored. Use 127–5,000 distinct sessions, no more than 2 MB. The program treats each supplied row as one session and cannot detect missing trading days. Browser storage is local and can be cleared. Exported trade history is for record keeping.

## Methods

Trend takes one quarter of the mean of the most recent 126 log returns as its daily drift. Flat sets drift to zero. For horizon h the median is the latest close times exp(h × drift). Multiplying by exp(±1.28155 × sample standard deviation × √h) gives the pointwise 10th and 90th percentiles. This assumes independent normal log returns with constant volatility. Such ranges can miss shocks, regime changes and parameter error. The simple shrinkage factor is a modeling choice.

The rolling backtest scores at most 252 overlapping windows. Each forecast is fit only to data available through its origin. Model and baseline errors use the mean of absolute errors divided by the realized close. Coverage counts realized closes inside the modeled interval. These examples do not establish an investing edge. Historical paper fills use hindsight, whole shares at the chosen close and average cost. No commissions, taxes, dividends, slippage, margin or short sales are simulated.

## Assets

[Inter](https://github.com/rsms/inter) is bundled under the SIL Open Font License in public/inter-license.txt. Monochrome brand paths come from [Simple Icons](https://github.com/simple-icons/simple-icons) under CC0. The marks identify the companies and belong to their respective owners.
