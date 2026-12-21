(() => {
  'use strict';

  // Same cent rounding as Ledger.account for both fills and closing prices.
  const cents = price => Math.round((price + price * Number.EPSILON) * 100);

  function equityCurve(orders, universe) {
    if (!orders.length) return {dates: [], prices: []};
    const start = orders[0].date;
    const symbols = new Set(orders.map(order => order.symbol));
    const sessions = new Set(orders.map(order => order.date));
    const series = new Map();
    for (const symbol of symbols) {
      const {dates, prices} = universe[symbol];
      series.set(symbol, {dates, prices, next: 0, qty: 0, mark: null});
      for (const day of dates) if (day >= start) sessions.add(day);
    }

    const dates = [...sessions].sort();
    const prices = [];
    let cash = 10000 * 100, nextOrder = 0;
    for (const day of dates) {
      // Combine all fills for the day before recording a single closing value.
      while (nextOrder < orders.length && orders[nextOrder].date === day) {
        const {symbol, side, price, qty} = orders[nextOrder++];
        const holding = series.get(symbol);
        const change = side === 'buy' ? qty : -qty;
        cash -= change * cents(price);
        holding.qty += change;
        if (holding.mark === null) holding.mark = cents(price);
      }
      let value = cash;
      for (const holding of series.values()) {
        // Each symbol can have its own calendar. Carry the last available
        // close across gaps, never borrowing a later day's price.
        while (holding.next < holding.dates.length && holding.dates[holding.next] <= day) {
          holding.mark = cents(holding.prices[holding.next++]);
        }
        if (holding.qty) value += holding.qty * holding.mark;
      }
      prices.push(value / 100);
    }
    return {dates, prices};
  }

  globalThis.equityCurve = equityCurve;
})();
