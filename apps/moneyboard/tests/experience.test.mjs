import test from 'node:test';
import assert from 'node:assert/strict';
import {blank, example} from '../public/model.mjs';
import {experienceProfiles, reviewItems} from '../public/experience.mjs';

test('review puts cash and date risks before setup and monthly planning', () => {
  const budget = example();
  budget.checking = 0;
  budget.monthlyIncome = 0;
  budget.plan.find(row => row.id === 'fun').spent = 26000;
  const items = reviewItems(budget, {asOf: '2026-12-20'});
  assert.match(items[0].title, /shortfall/);
  assert.equal(items[1].title, 'The entered payday has passed');
  assert.equal(items[2].title, '2 overdue bill entries');
  assert.equal(items[3].title, 'Confirm your starting numbers');
  assert.equal(items[4].action, 'category-edit');
  assert.equal(items[4].id, 'fun');
  assert.match(items[5].title, /Monthly plan.*over income/);
  assert.equal(items[0].tone, 'warn');
  assert.equal(items[3].tone, 'info');
});

test('example review uses its snapshot date and keeps monthly allocation separate from available cash', () => {
  const items = reviewItems(example());
  assert.equal(items.length, 1);
  assert.equal(items[0].title, '$200 of monthly income is unassigned');
  assert.match(items[0].copy, /different from the cash available before payday/);
  assert.equal(items[0].action, 'nav-budget');
  assert.equal(items[0].tone, 'info');
});

test('zero income remains valid and completed setup is not treated as missing', () => {
  const budget = blank('Zero income', '2026-12-12');
  assert.equal(reviewItems(budget)[0].title, 'Confirm your starting numbers');
  budget.progress.milestones.push('cash-setup');
  assert.deepEqual(reviewItems(budget), []);
  budget.plan[0].planned = 12500;
  const items = reviewItems(budget);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Monthly plan is $125 over income');
  assert.doesNotMatch(JSON.stringify(items), /NaN|Infinity|savings rate|net cash flow/i);
});

test('overdue review excludes paid and same-day bills, and reports entered totals', () => {
  const budget = example();
  const onDueDate = reviewItems(budget, {asOf: '2026-12-12'});
  assert.equal(onDueDate.some(item => /overdue/.test(item.title)), false);
  const later = reviewItems(budget, {asOf: '2026-12-13'});
  const overdue = later.find(item => /overdue/.test(item.title));
  assert.equal(overdue.title, '1 overdue bill entry');
  assert.match(overdue.copy, /^\$80 in unpaid entries/);
  assert.equal(overdue.action, 'nav-cashflow');
});

test('multiple category overruns are combined without offsetting against under-budget categories', () => {
  const budget = example();
  budget.plan.find(row => row.id === 'groceries').spent = 35000;
  budget.plan.find(row => row.id === 'fun').spent = 30000;
  const item = reviewItems(budget).find(item => /categories are over plan/.test(item.title));
  assert.equal(item.title, '2 categories are over plan');
  assert.match(item.copy, /\$100 in total/);
  assert.equal(item.action, 'nav-budget');
  assert.equal(item.id, undefined);
});

test('mode presentation and repeated reviews never mutate budget or learning data', () => {
  const budget = example(), before = structuredClone(budget);
  const freeze = value => {Object.freeze(value); for (const child of Object.values(value)) if (child && typeof child === 'object') freeze(child);};
  freeze(budget);
  assert.deepEqual(Object.keys(experienceProfiles), ['simple', 'moderate', 'expert']);
  for (const profile of Object.values(experienceProfiles)) {
    assert.equal(typeof profile.label, 'string');
    assert.equal(typeof profile.summary, 'string');
    assert.ok(profile.features.length);
    reviewItems(budget);
    reviewItems(budget, {asOf: '2027-01-01'});
  }
  assert.deepEqual(budget, before);
});

test('invalid review dates cannot quietly suppress date warnings', () => {
  for (const asOf of ['2026-13-01', '2026-02-30', 'today', '', null]) {
    assert.throws(() => reviewItems(example(), {asOf}), /review date/);
  }
});
