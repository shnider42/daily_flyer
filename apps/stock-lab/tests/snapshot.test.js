const {test} = require('node:test');
const assert = require('node:assert/strict');
const {dates,stocks} = require('../public/closes.json');
require('../public/ledger.js');
require('../public/model.js');
require('../public/equity.js');

test('the fallback dataset has unique sorted sessions and valid daily USD closes', () => {
  assert.deepEqual(dates,[...new Set(dates)].sort());
  assert.ok(dates.length >= 442);
  assert.equal(new Set(stocks.map(t=>t.symbol)).size, stocks.length);
  assert.ok(stocks.length>=8);
  for(const t of stocks){
    assert.equal(t.prices.length,dates.length);
    const csv=['Date,Close',...dates.map((d,i)=>d+','+t.prices[i])].join('\n');
    assert.deepEqual(Ledger.parseCSV(csv),{dates,prices:t.prices});
  }
});

test('every ticker supports every model and horizon and matches its last held-out forecast', () => {
  for(const t of stocks){
    for(const mode of ['trend','flat'])for(const h of [1, 5, 21, 63]){
      const r=StockModel.backtest(t.prices,h,mode);
      assert.equal(r.count,252);
      const f=StockModel.forecast(t.prices.slice(0,-h),h,mode).at(-1);
      const last=r.rows.at(-1);
      assert.equal(last.actual,t.prices.at(-1));
      for(const k of ['low','mid','high'])assert.equal(f[k],last[k]);
      assert.ok(f.low<=f.mid && f.mid<=f.high);
    }
  }
});

test('simulated purchases, a partial sale and portfolio history reconcile to the cent', () => {
  const universe=Object.fromEntries(stocks.map(t=>[t.symbol,{...t,dates}]));
  const quotes=Object.fromEntries(stocks.map(t=>[t.symbol,t.prices.at(-1)]));
  const fill=(symbol,side,i,qty)=>({symbol,side,price:universe[symbol].prices.at(i),date:dates.at(i),qty});
  const orders=[fill('AAPL','buy',-127,5),fill('MSFT','buy',-21,2),fill('AAPL','sell',-1,2)];
  const a=Ledger.account(orders,quotes);
  assert.equal(a.positions.length,2);
  assert.equal(equityCurve(orders,universe).prices.at(-1),a.value);
  assert.equal(a.gain.toFixed(2),(a.realized+a.positions.reduce((v,p)=>v+p.gain,0)).toFixed(2));
});
