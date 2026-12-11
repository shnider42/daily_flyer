import test from 'node:test';
import assert from 'node:assert/strict';
import { example, blank, validateBudget, budgetSummary, cashSummary, debtProjection, goalProjection, recordExpense, payBill, reviewWeek, completeLesson, completeScenario, progressSummary } from '../public/model.mjs';

test('fictional example reconciles monthly allocations, activity, and payday reserves', () => {
  const doc = example(), budget = budgetSummary(doc), cash = cashSummary(doc);
  assert.equal(budget.income, 280000); assert.equal(budget.planned, 260000);
  assert.equal(budget.unassigned, 20000); assert.equal(budget.spent, 163000);
  assert.equal(doc.expenses.reduce((sum, row) => sum + row.amount, 0), budget.spent);
  assert.equal(cash.available, 4000); assert.equal(cash.billsTotal, 8000);
  assert.equal(cash.daysUntilPayday, 4); assert.equal(cash.upcoming.length, 1);
  assert.equal(cash.checking - cash.totalReserved, cash.available);
});

test('same-payday and overdue bills reserve cash; paid and later bills do not', () => {
  const doc = example();
  doc.bills.find(b => b.id === 'insurance-bill').due = '2026-12-01';
  doc.bills.find(b => b.id === 'student-bill').due = '2026-12-15';
  const result = cashSummary(doc);
  assert.equal(result.billsTotal, 17000); assert.equal(result.available, -5000);
  assert.deepEqual(result.upcoming.map(b => b.id), ['insurance-bill', 'student-bill']);
});

test('bill payment posts once without double-counting or double-awarding progress', () => {
  const doc = example(), paid = payBill(doc, 'insurance-bill'), again = payBill(paid, 'insurance-bill');
  assert.equal(doc.checking, 42000); assert.equal(paid.checking, 34000);
  assert.equal(paid.plan.find(p => p.id === 'insurance').spent, 8000);
  assert.equal(cashSummary(paid).available, 4000);
  assert.equal(paid.essentialsReserve, 7500); assert.equal(paid.expenses.length, doc.expenses.length + 1);
  assert.deepEqual(again, paid); assert.equal(progressSummary(again).xp, 20);
});

test('daily essentials consume reserves, future transfers consume transfer reserves', () => {
  const doc = example();
  const groceries = recordExpense(doc, { categoryId: 'groceries', amount: 3000 });
  assert.equal(groceries.checking, 39000); assert.equal(groceries.essentialsReserve, 4500);
  assert.equal(cashSummary(groceries).available, 4000); assert.equal(doc.checking, 42000);
  const transfer = recordExpense(doc, { categoryId: 'goal', amount: 2500 });
  assert.equal(transfer.transferReserve, 0); assert.equal(cashSummary(transfer).available, 4000);
});

test('a bill already reflected in the bank snapshot is recorded without a second debit', () => {
  const doc = example(); doc.checking = 34000;
  const next = payBill(doc, 'insurance-bill', { adjustChecking: false });
  assert.equal(next.checking, 34000);
  assert.equal(next.plan.find(row => row.id === 'insurance').spent, 8000);
  assert.equal(cashSummary(next).billsTotal, 0); assert.equal(cashSummary(next).available, 4000);
  assert.equal(next.essentialsReserve, 7500);
  assert.deepEqual(payBill(next, 'insurance-bill', { adjustChecking: false }), next);
});

test('unexpected essential spending does not consume the groceries reserve', () => {
  const next = recordExpense(example(), { categoryId: 'insurance', amount: 5000, useReserve: false });
  assert.equal(next.checking, 37000); assert.equal(next.essentialsReserve, 7500);
  assert.equal(cashSummary(next).available, -1000);
  const transfer = recordExpense(example(), { categoryId: 'goal', amount: 1000, useReserve: false });
  assert.equal(transfer.transferReserve, 2500); assert.equal(cashSummary(transfer).available, 3000);
});

test('past spending already included in checking can be recorded without changing cash', () => {
  const doc = example(); doc.checking = 39000;
  const next = recordExpense(doc, { categoryId: 'groceries', amount: 3000, adjustChecking: false, useReserve: true });
  assert.equal(next.checking, 39000); assert.equal(next.essentialsReserve, 4500);
  assert.equal(next.plan.find(row => row.id === 'groceries').spent, 13000);
  assert.equal(cashSummary(next).available, 4000); assert.equal(doc.essentialsReserve, 7500);
  const withoutReserve = recordExpense(doc, { categoryId: 'fun', amount: 1000, adjustChecking: false, useReserve: false });
  assert.equal(withoutReserve.checking, 39000); assert.equal(withoutReserve.essentialsReserve, 7500);
});

test('cash and reserve options require explicit boolean values', () => {
  assert.throws(() => recordExpense(example(), { categoryId: 'groceries', amount: 1000, adjustChecking: 'false' }));
  assert.throws(() => recordExpense(example(), { categoryId: 'groceries', amount: 1000, useReserve: 0 }));
  assert.throws(() => payBill(example(), 'insurance-bill', { adjustChecking: 'false' }));
});

test('overspending and negative checking remain visible; budget overshoot stays negative', () => {
  const spent = recordExpense(example(), { categoryId: 'fun', amount: 50000 });
  assert.equal(spent.checking, -8000); assert.equal(cashSummary(spent).available, -46000);
  assert.equal(budgetSummary(spent).groups.wants.remaining, -37500);
  const overbudget = example(); overbudget.monthlyIncome = 10000;
  assert.equal(budgetSummary(overbudget).unassigned, -250000);
});

test('learning and weekly reviews award once; changing wealth never awards XP', () => {
  let doc = example(); doc = completeLesson(doc, 'cash-flow'); doc = completeLesson(doc, 'cash-flow');
  doc = completeScenario(doc, 'concert'); doc = completeScenario(doc, 'concert');
  doc = reviewWeek(doc, '2026-12-11'); doc = reviewWeek(doc, '2026-12-13');
  assert.equal(progressSummary(doc).xp, 60); assert.deepEqual(doc.progress.reviews, ['2026-12-07']);
  doc.checking += 100000; doc.monthlyIncome += 100000;
  assert.equal(progressSummary(doc).xp, 60);
  doc = reviewWeek(doc, '2026-12-14'); assert.equal(progressSummary(doc).xp, 75);
});

test('debt handles exact final payment, interest, zero APR, and insufficient payments', () => {
  assert.deepEqual(debtProjection(0, 24, 0).months, 0);
  const zero = debtProjection(10001, 0, 5000);
  assert.equal(zero.months, 3); assert.equal(zero.totalPaid, 10001); assert.equal(zero.interest, 0);
  const card = debtProjection(120000, 24, 15000);
  assert.equal(card.schedule[0].interest, 2400); assert.equal(card.schedule[0].principal, 12600);
  assert.equal(card.balance, 0); assert.equal(card.totalPaid, 120000 + card.interest);
  assert.equal(debtProjection(120000, 24, 2400).canRepay, false);
  assert.equal(debtProjection(10000, 0, 0).canRepay, false);
  assert.equal(debtProjection(1000000, 0, 1).limited, true);
  assert.equal(debtProjection(1000000, 0, 1).months, null);
});

test('goal estimates do not invent progress, growth, or a date for zero contributions', () => {
  const estimate = goalProjection({ saved: 10000, target: 60000, monthly: 15000 });
  assert.equal(estimate.remaining, 50000); assert.equal(estimate.months, 4);
  assert.ok(Math.abs(estimate.percent - 100 / 6) < 0.000001);
  assert.equal(estimate.complete, false); assert.equal(estimate.canReach, true);
  assert.equal(goalProjection({ saved: 0, target: 60000, monthly: 0 }).months, null);
  assert.equal(goalProjection({ saved: 70000, target: 60000, monthly: 0 }).months, 0);
  assert.equal(goalProjection({ saved: 70000, target: 60000, monthly: 0 }).percent, 100);
});

test('imports reject wrong types, invalid dates, duplicate IDs, unknown fields, and dangling references', () => {
  const mutations = [
    d => { d.checking = '42000'; }, d => { d.checking = 0.1; }, d => { d.monthlyIncome = Infinity; },
    d => { d.cashBuffer = -1; }, d => { d.asOf = '2026-02-30'; }, d => { d.version = 2; },
    d => { d.plan.push({ ...d.plan[0] }); }, d => { d.bills[0].categoryId = 'missing'; },
    d => { d.profile.currency = 'EUR'; }, d => { d.profile.extra = true; },
    d => { d.plan[0].group = '__proto__'; }, d => { d.progress.reviews.push('2026-12-11'); },
    d => { d.progress.lessons = ['duplicate', 'duplicate']; }, d => { d.debt.apr = NaN; }
  ];
  for (const mutate of mutations) { const doc = example(); mutate(doc); assert.throws(() => validateBudget(doc)); }
  assert.throws(() => recordExpense(example(), { categoryId: 'fun', amount: -1 }));
  assert.throws(() => recordExpense(example(), { categoryId: 'missing', amount: 100 }));
  assert.throws(() => payBill(example(), 'missing'));
  assert.throws(() => blank('Name', '2026-13-01'));
  assert.equal(budgetSummary(blank()).unassigned, 0);
});
