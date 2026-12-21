(() => {
  'use strict';

  const startingCents = 1000000;
  const maxPrice = 1000000;
  const fail = message => { throw new Error(message); };

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
    const day = new Date(value + 'T00:00:00Z');
    return Number.isFinite(day.getTime()) && day.toISOString().startsWith(value);
  }

  // The sticky flag requires each field to start exactly where the previous
  // one ended. Quoted fields can include commas, escaped quotes and newlines.
  function* csvRows(text) {
    const field = /(?:[ \t]*"((?:[^"]|"")*)"[ \t]*|([^,"\r\n]*))(,|\r\n?|\n|$)/y;
    let row = 0;
    while (field.lastIndex < text.length) {
      row++;
      const cells = [];
      let match;
      do {
        match = field.exec(text);
        if (!match) fail(`Check the quotation marks in CSV row ${row}.`);
        const value = match[1] === undefined ? match[2] : match[1].replace(/""/g, '"');
        cells.push(value.trim());
      } while (match[3] === ',');
      if (cells.length > 1 || cells[0]) yield {row, cells};
    }
  }

  function parseCSV(text) {
    if (typeof text !== 'string') fail('Choose a CSV text file.');
    const closes = new Map();
    let width, dateIndex, closeIndex;
    for (const {row, cells} of csvRows(text.replace(/^\uFEFF/, ''))) {
      if (!width) {
        const header = cells.map(name => name.toLowerCase());
        if (['date', 'close'].some(key => header.filter(name => name === key).length !== 1)) {
          fail('Include one Date column and one Close column in the CSV header.');
        }
        width = cells.length;
        dateIndex = header.indexOf('date');
        closeIndex = header.indexOf('close');
        continue;
      }
      if (closes.size >= 5000) fail('Import at most 5,000 daily closes.');
      if (cells.length !== width) fail(`CSV row ${row} must have ${width} columns.`);
      const date = cells[dateIndex];
      if (!validDate(date)) fail(`Use a valid YYYY-MM-DD date in row ${row}.`);
      if (closes.has(date)) fail(`Duplicate date ${date} in row ${row}. Keep one close per day.`);

      const raw = cells[closeIndex];
      if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?|\.\d+)$/.test(raw)) {
        fail(`Enter a positive numeric Close in row ${row}.`);
      }
      // Round from decimal digits so a close of 1.005 rounds to 1.01.
      const [whole, fraction = ''] = raw.replace(/,/g, '').split('.');
      const cents = Number(whole) * 100 + Math.round(Number(fraction.slice(0, 3).padEnd(3, '0')) / 10);
      if (!cents || Number(whole) > maxPrice || (Number(whole) === maxPrice && /[1-9]/.test(fraction))) {
        fail(`Close in row ${row} must round to at least $0.01 and cannot exceed $1,000,000.`);
      }
      closes.set(date, cents / 100);
    }
    if (closes.size < 127) fail('Include at least 127 daily closes with Date and Close headers.');
    const dates = [...closes.keys()].sort();
    return {dates, prices: dates.map(date => closes.get(date))};
  }

  function priceCents(price) {
    if (!Number.isFinite(price) || price < 0.005 || price > maxPrice) {
      fail('Use a valid share price between $0.01 and $1,000,000.');
    }
    return Math.round((price + price * Number.EPSILON) * 100);
  }

  function safeCents(cents) {
    if (!Number.isSafeInteger(cents)) fail('This amount is too large for the practice account.');
    return cents;
  }

  function account(orders, quotes) {
    if (!Array.isArray(orders) || !quotes || typeof quotes !== 'object' || Array.isArray(quotes)) {
      fail('Check your order history and stock prices.');
    }
    let cash = startingCents, realized = 0, lastDate = '';
    const book = new Map();
    for (const order of orders) {
      const {date, symbol, qty, side, price} = order || {};
      if (!validDate(date)) fail('Choose a valid trade date.');
      if (date < lastDate) fail(`Choose a date on or after your last trade on ${lastDate}.`);
      lastDate = date;
      if (typeof symbol !== 'string' || !/^[A-Z][A-Z0-9.-]{0,19}$/.test(symbol)) fail('Choose a valid ticker.');
      if (!Number.isSafeInteger(qty) || qty <= 0) fail('Enter a positive whole number of shares.');
      if (side !== 'buy' && side !== 'sell') fail('Choose buy or sell.');
      const amount = safeCents(qty * priceCents(price));
      const holding = book.get(symbol) || {qty: 0, basis: 0};
      if (side === 'buy') {
        if (amount > cash) fail('Insufficient practice cash. Reduce the share count.');
        cash -= amount;
        holding.qty = safeCents(holding.qty + qty);
        holding.basis = safeCents(holding.basis + amount);
        book.set(symbol, holding);
      } else {
        if (qty > holding.qty) fail(`You only hold ${holding.qty} shares of ${symbol}.`);
        // Allocate average cost to the sale, rounding once. Remaining cents
        // stay in the position until sold, including the last partial cent.
        const shares = BigInt(holding.qty);
        const basisSold = Number((BigInt(holding.basis) * BigInt(qty) + shares / 2n) / shares);
        cash = safeCents(cash + amount);
        realized = safeCents(realized + (amount - basisSold));
        holding.basis -= basisSold;
        holding.qty -= qty;
        if (!holding.qty) book.delete(symbol);
      }
    }

    let total = cash;
    const positions = [];
    for (const [symbol, {qty, basis}] of book) {
      if (!Object.hasOwn(quotes, symbol)) fail(`Missing a closing price for ${symbol}.`);
      const mark = priceCents(quotes[symbol]);
      const value = safeCents(mark * qty);
      total = safeCents(total + value);
      positions.push({
        symbol, qty, avg: Math.round(basis / qty) / 100, price: mark / 100,
        value: value / 100, gain: (value - basis) / 100
      });
    }
    return {
      cash: cash / 100, value: total / 100, gain: (total - startingCents) / 100,
      realized: realized / 100, positions
    };
  }

  globalThis.Ledger = Object.freeze({parseCSV, account});
})();
