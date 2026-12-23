/* Prices are daily closes in chronological order. Use a consistent split basis. */
(() => {
  'use strict';
  const WINDOW = 126;
  const MAX_TESTS = 252;
  const Z90 = 1.2815515655446004;

  function validate(prices, horizon, mode) {
    if (!Array.isArray(prices)) throw new TypeError('Expected an array of daily closes.');
    for (const price of prices) {
      if (!Number.isFinite(price) || price <= 0) {
        throw new RangeError('Closes must be finite positive numbers.');
      }
    }
    if (![1, 5, 21, 63].includes(horizon)) throw new RangeError('Choose 1, 5, 21 or 63 sessions.');
    if (mode !== 'flat' && mode !== 'trend') throw new RangeError('Use flat or trend mode.');
  }

  // Fit exactly 126 returns through the origin. Welford's algorithm avoids
  // subtracting two nearly equal numbers when the returns are very similar.
  function fit(prices, origin, mode) {
    let mean = 0;
    let sumSquares = 0;
    const start = origin - WINDOW;
    for (let i = start + 1; i <= origin; i++) {
      const change = Math.log(prices[i]) - Math.log(prices[i - 1]);
      const delta = change - mean;
      mean += delta / (i - start);
      sumSquares += delta * (change - mean);
    }
    return {
      close: prices[origin],
      // Fixed damping is a modeling choice, not a fitted predictive signal.
      drift: mode === 'trend' ? mean * 0.25 : 0,
      sigma: Math.sqrt(sumSquares / (WINDOW - 1))
    };
  }

  // Pointwise quantiles under independent, normally distributed log returns.
  // This omits jumps, changes in volatility, and parameter uncertainty.
  function project({close, drift, sigma}, step) {
    const spread = Z90 * sigma * Math.sqrt(step);
    const center = drift * step;
    const low = close * Math.exp(center - spread);
    const mid = close * Math.exp(center);
    const high = close * Math.exp(center + spread);
    if (!(low > 0 && Number.isFinite(high))) throw new RangeError('Price range too extreme to project.');
    return {low, mid, high};
  }

  function forecast(prices, horizon, mode = 'trend', lag = 0) {
    validate(prices, horizon, mode);
    if (prices.length <= WINDOW) throw new RangeError('A forecast needs at least 127 closes.');
    const model = fit(prices, prices.length - 1, mode);
    if (lag !== 0 && lag !== 1) throw new RangeError('Unsupported data lag.');
    return Array.from({length: horizon + lag + 1}, (_, step) => project(model, step));
  }

  // Each row resolves one forecast made at the close of "origin". The rows
  // overlap. Both errors are mean absolute percentage errors as fractions.
  function backtest(prices, horizon, mode = 'trend') {
    validate(prices, horizon, mode);
    const last = prices.length - 1 - horizon;
    const first = Math.max(WINDOW, last - MAX_TESTS + 1);
    const rows = [];
    let hits = 0;
    let errors = 0;
    let baselineErrors = 0;
    for (let origin = first; origin <= last; origin++) {
      const {low, mid, high} = project(fit(prices, origin, mode), horizon);
      const end = origin + horizon;
      const actual = prices[end];
      rows.push({origin, end, low, mid, high, actual});
      if (low <= actual && actual <= high) hits++;
      errors += Math.abs(mid - actual) / actual;
      baselineErrors += Math.abs(prices[origin] - actual) / actual;
    }
    const count = rows.length;
    return {
      count,
      coverage: count ? hits / count : null,
      mae: count ? errors / count : null,
      baselineMae: count ? baselineErrors / count : null,
      rows
    };
  }

  globalThis.StockModel = Object.freeze({forecast, backtest});
})();
