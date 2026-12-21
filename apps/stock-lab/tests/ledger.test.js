const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../public/ledger.js');
const {parseCSV, account} = globalThis.Ledger;
const dates = n => Array.from({length:n}, (_, i) => new Date(Date.UTC(2024, 0, i + 1)).toISOString().slice(0, 10));
const csv = n => ['Date,Close', ...dates(n).map((day, i) => `${day},${i + 1}`)].join('\n');

test('CSV honors BOM, CRLF, extra and quoted columns, embedded newlines and descending dates', () => {
  const days = dates(127);
  const rows = days.map((day, i) => `"${i + 1}.005","A,B ""quoted""\r\nfield","${day}"`);
  const data = parseCSV('\uFEFF"ClOsE",Notes,date\r\n' + rows.reverse().join('\r\n') + '\r\n');
  assert.deepEqual(data.dates, days);
  assert.deepEqual(data.prices, days.map((_, i) => i + 1.01));
});

test('CSV accepts valid boundaries, thousands separators and numeric fractions', () => {
  const base = csv(127);
  const parsed = parseCSV(base.replace(',1\n', ',"1,000,000.00"\n').replace(',2\n', ',.005\n'));
  assert.deepEqual(parsed.prices.slice(0, 2), [1000000, 0.01]);
  assert.equal(parseCSV(csv(5000)).prices.length, 5000);
  assert.throws(() => parseCSV(csv(126)), /127/);
  assert.throws(() => parseCSV(csv(5001)), /5,000/);
});

test('CSV rejects ambiguous headers, invalid dates, duplicates and malformed rows', () => {
  const base = csv(127);
  for (const header of ['Title,Close', 'Date,Adj Close', 'Date,Close,close', 'Date,Date,Close']) {
    assert.throws(() => parseCSV(base.replace('Date,Close', header)), /header/);
  }
  for (const day of ['2023-02-29','2024-04-31','2024-13-01','2024-1-2','2024/01/01','2024-01-01T10:00','']) {
    assert.throws(() => parseCSV(base.replace('2024-01-01', day)), /YYYY-MM-DD/);
  }
  assert.throws(() => parseCSV(base + '\n2024-02-29,1'), /Duplicate/);
  assert.throws(() => parseCSV(base + '\n2025-02-28,100,'), /columns/);
  assert.throws(() => parseCSV(base + '\n2025-02-28'), /columns/);
  for (const bad of ['"1', '1"', '"3"x']) {
    assert.throws(() => parseCSV(base + '\n2025-02-28,' + bad), /quotation/);
  }
});

test('CSV never silently truncates bad prices', () => {
  for (const value of ['NaN','Infinity','-12.3','0.0049','0','1000000.001','1000001','10 USD','0x10','"1,23"','', '=1+1']) {
    assert.throws(() => parseCSV(csv(127) + '\n2025-02-28,' + value), /Close/);
  }
});

const trade = (side, qty, price, symbol = 'AAPL', date = '2026-12-18') => ({side, qty, price, symbol, date});

test('practice book values open positions and realized gains without changing its inputs', () => {
  const orders = Object.freeze([
    trade('buy', 2, 100), trade('buy', 3, 150), trade('buy', 10, 300, 'MSFT'), trade('sell', 2, 140)
  ].map(Object.freeze));
  const quotes = Object.freeze({AAPL:160, MSFT:298});
  const expected = {
    cash:6630, value:10090, gain:90, realized:20,
    positions:[
      {symbol:'AAPL', qty:3, avg:130, price:160, value:480, gain:90},
      {symbol:'MSFT', qty:10, avg:300, price:298, value:2980, gain:-20}
    ]
  };
  assert.deepEqual(account(orders, quotes), expected);
  assert.deepEqual(account(orders, quotes), expected);
});

test('fractional average cost reconciles to the cent after partial and full sales', () => {
  const orders = [trade('buy', 2, 10), trade('buy', 1, 10.01)];
  for (let i = 0; i < 3; i++) {
    orders.push(trade('sell', 1, 11));
    const marked = account(orders, {AAPL:11});
    assert.equal(marked.gain, 2.99);
    assert.equal(Math.round((marked.realized + (marked.positions[0]?.gain || 0)) * 100), 299);
  }
  assert.deepEqual(account(orders, {}), {cash:10002.99, value:10002.99, gain:2.99, realized:2.99, positions:[]});
  orders.push(trade('buy', 1, 22));
  assert.equal(account(orders, {AAPL:25}).positions[0].avg, 22);
});

test('cash checks apply when the order occurs and allow exact spending', () => {
  assert.deepEqual(account([], {}), {cash:10000, value:10000, gain:0, realized:0, positions:[]});
  const orders = [trade('buy', 100000, 0.1)];
  assert.equal(account(orders, {AAPL:0.1}).cash, 0);
  assert.throws(() => account([...orders, trade('buy', 1, 0.01)], {AAPL:500}), /cash/);
  assert.throws(() => account([trade('buy', 1, 10000.01), trade('sell', 1, 10000.01)], {}), /cash/);
  assert.throws(() => account([trade('sell', 1, 60)], {}), /only hold/);
  assert.throws(() => account([...orders, trade('sell', 1, 60, 'MSFT')], {AAPL:20}), /only hold/);
  assert.throws(() => account([...orders, trade('sell', 100001, 11)], {AAPL:1}), /only hold/);
});

test('reject invalid dates, reversed trades, unsafe quantities, missing or invalid quotes', () => {
  const first = trade('buy', 1, 10);
  for (const patch of [
    {date:'2026-12-17'}, {date:'2026-02-29'}, {side:'short'}, {symbol:'__proto__'},
    {qty:0}, {qty:1.5}, {qty:-1}, {qty:'2'}, {qty:Number.MAX_SAFE_INTEGER},
    {price:NaN}, {price:0}, {price:Infinity}, {price:'4'}
  ]) assert.throws(() => account([first, {...first, ...patch}], {AAPL:10}));
  assert.throws(() => account([first], {}), /Missing/);
  assert.throws(() => account([first], Object.create({AAPL:10})), /Missing/);
  assert.throws(() => account([first], {AAPL:0}), /price/);
});
