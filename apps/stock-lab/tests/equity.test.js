const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../public/ledger.js');
require('../public/equity.js');
const {equityCurve, Ledger} = globalThis;
const day = n => '2026-12-' + String(n).padStart(2, '0');
const series = (days, prices) => ({dates:days.map(day), prices});
const trade = (n, symbol, qty, price) => ({
  date:day(n), symbol, side:qty > 0 ? 'buy' : 'sell', qty:Math.abs(qty), price
});
const universe = {
  AAPL:series([10, 11, 14, 16, 17], [96, 100, 102, 97, 101]),
  MSFT:series([14, 15, 17, 18], [200, 205, 204, 207]),
  TSLA:series([21], [300])
};

function check(orders, stocks, expected) {
  const result = equityCurve(orders, stocks);
  assert.deepEqual(result, expected);
  const quotes = Object.fromEntries(Object.entries(stocks).map(([symbol, s]) => [symbol, s.prices.at(-1)]));
  assert.equal(result.prices.at(-1), Ledger.account(orders, quotes).value);
}

test('no trades return an empty series', () => {
  assert.deepEqual(equityCurve([], universe), {dates:[], prices:[]});
});

test('use only traded symbols and carry previous closes across different calendars', () => {
  const orders = [
    trade(11, 'AAPL', 2, 100), trade(14, 'MSFT', 3, 200),
    trade(16, 'AAPL', -1, 97), trade(17, 'MSFT', -2, 204)
  ];
  check(orders, universe, series([11, 14, 15, 16, 17, 18], [10000, 10004, 10019, 10009, 10010, 10013]));
});

test('fills at order prices, marks at closing prices and combines same-day trades', () => {
  const orders = Object.freeze([
    trade(14, 'AAPL', 10, 98), trade(14, 'AAPL', -4, 100), trade(16, 'AAPL', -6, 99)
  ].map(Object.freeze));
  check(orders, universe, series([14, 16, 17], [10032, 10014, 10014]));
});

test('cent rounding matches ledger and closed positions remain cash', () => {
  const stock = {ABC:series([14, 15, 16, 17], [1.005, 1.035, 1.015, 1.08])};
  const orders = [trade(14, 'ABC', 3, 1.005), trade(16, 'ABC', -3, 1.015)];
  check(orders, stock, series([14, 15, 16, 17], [10000, 10000.09, 10000.03, 10000.03]));
});

test('trade on a missing date uses earlier prices without looking ahead', () => {
  check([trade(15, 'AAPL', 1, 98)], universe, series([15, 16, 17], [10004, 9999, 10003]));
  check([trade(11, 'MSFT', 2, 199)], universe, series([11, 14, 15, 17, 18], [10000, 10002, 10012, 10010, 10016]));
});
