// All monetary values are integer USD cents. Calculations are estimates, not bank balances.
const MAX = 1_000_000_000_000;
const DAY = 86_400_000;
const GROUPS = ['needs', 'wants', 'future'];
const fail = message => { throw new Error(message); };
const assert = (condition, message) => condition || fail(message);
const money = (n, label, negative = false) => assert(Number.isSafeInteger(n) && n <= MAX && n >= (negative ? -MAX : 0), `${label} must be whole cents within range.`);
const text = (s, label, max = 100, empty = false) => assert(typeof s === 'string' && s.length <= max && (empty || s.trim().length > 0) && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s), `${label} is invalid.`);
const id = value => assert(typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(value), 'An identifier is invalid.');
function object(value, keys, label) {
  assert(value && typeof value === 'object' && !Array.isArray(value), `${label} must be an object.`);
  assert(Object.keys(value).every(key => keys.includes(key)), `${label} contains an unsupported field.`);
  assert(keys.every(key => Object.hasOwn(value, key)), `${label} is missing a field.`);
}
function date(value) {
  assert(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 'Use a date in YYYY-MM-DD format.');
  const parsed = new Date(`${value}T12:00:00Z`);
  assert(Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value, 'That calendar date does not exist.');
}
function list(values, max, label, check) {
  assert(Array.isArray(values) && values.length <= max, `${label} has too many entries or is not a list.`);
  values.forEach(check);
}
const unique = (values, label) => assert(new Set(values).size === values.length, `${label} contains duplicates.`);
const sum = values => values.reduce((total, value) => total + value, 0);
const copy = doc => structuredClone(validateBudget(doc));
const newId = () => globalThis.crypto?.randomUUID?.() || `entry-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
export function currency(cents) {
  assert(Number.isSafeInteger(cents), 'Currency must be whole cents.');
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(cents / 100);
}

export function validateBudget(doc) {
  object(doc, ['version', 'profile', 'asOf', 'monthlyIncome', 'checking', 'cashBuffer', 'nextPayday', 'nextPayAmount', 'essentialsReserve', 'transferReserve', 'plan', 'bills', 'goals', 'debt', 'expenses', 'progress'], 'Budget');
  assert(doc.version === 1, 'This budget version is not supported.');
  object(doc.profile, ['name', 'currency'], 'Profile');
  text(doc.profile.name, 'Name', 80); assert(doc.profile.currency === 'USD', 'This version supports USD.');
  date(doc.asOf); date(doc.nextPayday);
  ['monthlyIncome', 'cashBuffer', 'nextPayAmount', 'essentialsReserve', 'transferReserve'].forEach(key => money(doc[key], key));
  money(doc.checking, 'Checking', true);
  list(doc.plan, 100, 'Budget categories', row => {
    object(row, ['id', 'name', 'group', 'planned', 'spent'], 'Category');
    id(row.id); text(row.name, 'Category name', 80); assert(GROUPS.includes(row.group), 'Unknown category group.');
    money(row.planned, 'Planned amount'); money(row.spent, 'Spent amount');
  });
  unique(doc.plan.map(row => row.id), 'Categories');
  const categories = new Set(doc.plan.map(row => row.id));
  list(doc.bills, 200, 'Bills', bill => {
    object(bill, ['id', 'name', 'amount', 'due', 'paid', 'categoryId'], 'Bill');
    id(bill.id); text(bill.name, 'Bill name', 100); money(bill.amount, 'Bill amount'); date(bill.due);
    assert(typeof bill.paid === 'boolean', 'Bill paid status must be true or false.');
    assert(categories.has(bill.categoryId), 'A bill refers to a missing category.');
  });
  unique(doc.bills.map(bill => bill.id), 'Bills');
  list(doc.goals, 100, 'Goals', goal => {
    object(goal, ['id', 'name', 'saved', 'target', 'monthly'], 'Goal');
    id(goal.id); text(goal.name, 'Goal name', 100);
    ['saved', 'target', 'monthly'].forEach(key => money(goal[key], `Goal ${key}`));
  });
  unique(doc.goals.map(goal => goal.id), 'Goals');
  object(doc.debt, ['balance', 'apr', 'payment'], 'Debt');
  money(doc.debt.balance, 'Debt balance'); money(doc.debt.payment, 'Debt payment');
  assert(typeof doc.debt.apr === 'number' && Number.isFinite(doc.debt.apr) && doc.debt.apr >= 0 && doc.debt.apr <= 1000, 'APR must be between 0 and 1000.');
  list(doc.expenses, 2000, 'Activity', entry => {
    object(entry, ['id', 'categoryId', 'amount', 'note', 'date'], 'Activity entry');
    id(entry.id); assert(categories.has(entry.categoryId), 'Activity refers to a missing category.');
    money(entry.amount, 'Activity amount'); assert(entry.amount > 0, 'Activity amounts must be positive.');
    text(entry.note, 'Activity note', 240, true); date(entry.date);
  });
  unique(doc.expenses.map(entry => entry.id), 'Activity');
  object(doc.progress, ['lessons', 'scenarios', 'reviews', 'milestones'], 'Progress');
  for (const key of ['lessons', 'scenarios', 'milestones']) {
    list(doc.progress[key], 200, `Completed ${key}`, id); unique(doc.progress[key], `Completed ${key}`);
  }
  list(doc.progress.reviews, 1000, 'Reviews', value => { date(value); assert(new Date(`${value}T12:00:00Z`).getUTCDay() === 1, 'Reviews must identify their Monday week start.'); });
  unique(doc.progress.reviews, 'Reviews');
  return doc;
}

export function blank(name = 'My budget', asOf = today()) {
  return validateBudget({ version: 1, profile: { name, currency: 'USD' }, asOf,
    monthlyIncome: 0, checking: 0, cashBuffer: 0, nextPayday: asOf, nextPayAmount: 0,
    essentialsReserve: 0, transferReserve: 0, plan: [
      { id: 'housing', name: 'Housing & bills', group: 'needs', planned: 0, spent: 0 },
      { id: 'everyday', name: 'Food & transport', group: 'needs', planned: 0, spent: 0 },
      { id: 'flexible', name: 'Enjoying life', group: 'wants', planned: 0, spent: 0 },
      { id: 'saving', name: 'Savings & future plans', group: 'future', planned: 0, spent: 0 }
    ], bills: [], goals: [], debt: { balance: 0, apr: 0, payment: 0 }, expenses: [],
    progress: { lessons: [], scenarios: [], reviews: [], milestones: [] } });
}

export function example() {
  const doc = blank('Alex · fictional example', '2026-12-11');
  Object.assign(doc, { monthlyIncome: 280000, checking: 42000, cashBuffer: 20000,
    nextPayday: '2026-12-15', nextPayAmount: 140000, essentialsReserve: 7500, transferReserve: 2500 });
  doc.plan = [
    ['rent', 'Rent', 'needs', 100000, 100000], ['utilities', 'Utilities', 'needs', 13000, 13000],
    ['groceries', 'Groceries', 'needs', 30000, 10000], ['transport', 'Transportation', 'needs', 10000, 2500],
    ['phone', 'Phone', 'needs', 5000, 5000], ['insurance', 'Health & insurance', 'needs', 8000, 0],
    ['student', 'Student-loan minimum', 'needs', 9000, 0], ['credit', 'Card minimum', 'needs', 5000, 0],
    ['fun', 'Enjoying life', 'wants', 25000, 12500], ['extra-debt', 'Extra card payment', 'future', 10000, 0],
    ['emergency', 'Emergency savings', 'future', 20000, 10000], ['annual', 'Annual-expense savings', 'future', 10000, 5000],
    ['goal', 'Weekend-away savings', 'future', 15000, 5000]
  ].map(([id, name, group, planned, spent]) => ({ id, name, group, planned, spent }));
  doc.bills = [
    ['rent-bill', 'Rent', 100000, '2026-12-02', true, 'rent'],
    ['utilities-bill', 'Utilities', 13000, '2026-12-04', true, 'utilities'],
    ['phone-bill', 'Phone', 5000, '2026-12-10', true, 'phone'],
    ['insurance-bill', 'Health & insurance', 8000, '2026-12-12', false, 'insurance'],
    ['student-bill', 'Student loan', 9000, '2026-12-18', false, 'student'],
    ['credit-bill', 'Card minimum', 5000, '2026-12-22', false, 'credit'],
    ['extra-debt-bill', 'Planned extra card payment', 10000, '2026-12-22', false, 'extra-debt']
  ].map(([id, name, amount, due, paid, categoryId]) => ({ id, name, amount, due, paid, categoryId }));
  doc.goals = [
    { id: 'emergency-goal', name: 'First emergency cushion', saved: 50000, target: 100000, monthly: 20000 },
    { id: 'annual-goal', name: 'Annual expenses', saved: 5000, target: 60000, monthly: 10000 },
    { id: 'weekend-goal', name: 'A weekend away', saved: 5000, target: 60000, monthly: 15000 }
  ];
  doc.debt = { balance: 120000, apr: 24, payment: 15000 };
  doc.expenses = doc.plan.filter(row => row.spent > 0).map((row, index) => ({
    id: `example-${index}`, categoryId: row.id, amount: row.spent,
    note: 'Fictional activity through December 11', date: '2026-12-11'
  }));
  return validateBudget(doc);
}

export function budgetSummary(doc) {
  validateBudget(doc);
  const groups = Object.fromEntries(GROUPS.map(group => {
    const rows = doc.plan.filter(row => row.group === group);
    const planned = sum(rows.map(row => row.planned)); const spent = sum(rows.map(row => row.spent));
    return [group, { planned, spent, remaining: planned - spent }];
  }));
  const planned = sum(doc.plan.map(row => row.planned)); const spent = sum(doc.plan.map(row => row.spent));
  return { income: doc.monthlyIncome, planned, spent, unassigned: doc.monthlyIncome - planned,
    remaining: planned - spent, groups, allocationPercent: doc.monthlyIncome > 0 ? planned / doc.monthlyIncome * 100 : null };
}

export function cashSummary(doc) {
  validateBudget(doc);
  // Include overdue bills and bills on payday: deposits may clear after bill debits.
  const upcoming = doc.bills.filter(bill => !bill.paid && bill.due <= doc.nextPayday).sort((a, b) => a.due.localeCompare(b.due));
  const billsTotal = sum(upcoming.map(bill => bill.amount));
  const holds = { bills: billsTotal, essentials: doc.essentialsReserve, transfers: doc.transferReserve, buffer: doc.cashBuffer };
  const totalReserved = sum(Object.values(holds));
  return { available: doc.checking - totalReserved, billsTotal, upcoming, holds, totalReserved, checking: doc.checking,
    daysUntilPayday: Math.round((new Date(`${doc.nextPayday}T12:00:00Z`) - new Date(`${doc.asOf}T12:00:00Z`)) / DAY),
    formula: 'Checking − unpaid bills through payday − remaining daily essentials − planned transfers − checking cushion. Bills on payday are reserved because deposits may clear later.' };
}

export function debtProjection(balanceCents, aprPercent, paymentCents) {
  money(balanceCents, 'Debt balance'); money(paymentCents, 'Debt payment');
  assert(typeof aprPercent === 'number' && Number.isFinite(aprPercent) && aprPercent >= 0 && aprPercent <= 1000, 'APR must be between 0 and 1000.');
  let balance = balanceCents, interest = 0, totalPaid = 0; const schedule = [];
  const assumptions = 'Illustration: fixed APR, monthly interest rounded to cents, equal monthly payments, no new purchases or fees. Actual card interest often uses daily balances.';
  if (balance && paymentCents <= Math.round(balance * aprPercent / 1200)) {
    return { months: null, interest: 0, totalPaid: 0, canRepay: false, limited: false, balance, schedule,
      message: 'This payment does not reduce the balance under these assumptions.', assumptions };
  }
  for (let month = 1; balance > 0 && month <= 600; month++) {
    const charge = Math.round(balance * aprPercent / 1200);
    const payment = Math.min(paymentCents, balance + charge);
    balance += charge - payment; interest += charge; totalPaid += payment;
    schedule.push({ month, interest: charge, payment, principal: payment - charge, balance });
  }
  const limited = balance > 0;
  return { months: limited ? null : schedule.length, interest, totalPaid, canRepay: true, limited, balance, schedule,
    message: limited ? 'Payoff takes more than 600 months in this illustration.' : balanceCents ? `Estimated payoff in ${schedule.length} month${schedule.length === 1 ? '' : 's'}.` : 'No balance to repay.', assumptions };
}

export function goalProjection(goal) {
  ['saved', 'target', 'monthly'].forEach(key => money(goal[key], `Goal ${key}`));
  const remaining = Math.max(0, goal.target - goal.saved); const complete = remaining === 0;
  return { remaining, months: complete ? 0 : goal.monthly > 0 ? Math.ceil(remaining / goal.monthly) : null,
    percent: goal.target > 0 ? Math.min(100, goal.saved / goal.target * 100) : 100,
    complete, canReach: complete || goal.monthly > 0 };
}

function award(doc, kind, key) {
  id(key); if (!doc.progress[kind].includes(key)) doc.progress[kind].push(key);
}
export function recordExpense(doc, { categoryId, amount, note = '', date: when = doc.asOf, adjustChecking = true, useReserve = true }) {
  money(amount, 'Amount'); assert(amount > 0, 'Enter an amount greater than zero.');
  assert(typeof adjustChecking === 'boolean' && typeof useReserve === 'boolean', 'Choose whether this entry changes checking and uses a reserve.');
  text(note, 'Note', 240, true); date(when);
  const next = copy(doc); const category = next.plan.find(row => row.id === categoryId);
  assert(category, 'Choose an existing category.');
  if (adjustChecking) next.checking -= amount;
  category.spent += amount;
  // Only consume a reserve when this expense was included in it. Listed bills use payBill.
  if (useReserve && category.group === 'needs') next.essentialsReserve = Math.max(0, next.essentialsReserve - amount);
  if (useReserve && category.group === 'future') next.transferReserve = Math.max(0, next.transferReserve - amount);
  next.expenses.unshift({ id: newId(), categoryId, amount, note, date: when });
  award(next, 'milestones', 'first-expense');
  return validateBudget(next);
}
export function payBill(doc, billId, { adjustChecking = true } = {}) {
  assert(typeof adjustChecking === 'boolean', 'Choose whether this payment changes checking.');
  const next = copy(doc); const bill = next.bills.find(row => row.id === billId);
  assert(bill, 'That bill no longer exists.');
  if (bill.paid) return next;
  bill.paid = true;
  if (adjustChecking) next.checking -= bill.amount;
  next.plan.find(row => row.id === bill.categoryId).spent += bill.amount;
  if (bill.amount) next.expenses.unshift({ id: newId(), categoryId: bill.categoryId, amount: bill.amount, note: `Paid: ${bill.name}`, date: next.asOf });
  award(next, 'milestones', 'first-bill');
  return validateBudget(next);
}
export function reviewWeek(doc, when = today()) {
  date(when); const next = copy(doc); const start = new Date(`${when}T12:00:00Z`);
  start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  const week = start.toISOString().slice(0, 10);
  if (!next.progress.reviews.includes(week)) next.progress.reviews.push(week);
  return validateBudget(next);
}
export function completeLesson(doc, lessonId) {
  const next = copy(doc); award(next, 'lessons', lessonId); return validateBudget(next);
}
export function completeScenario(doc, scenarioId) {
  const next = copy(doc); award(next, 'scenarios', scenarioId); return validateBudget(next);
}
export function progressSummary(doc) {
  validateBudget(doc); const p = doc.progress;
  const completed = { lessons: p.lessons.length, scenarios: p.scenarios.length, reviews: p.reviews.length, milestones: p.milestones.length };
  const xp = completed.lessons * 20 + completed.scenarios * 25 + completed.reviews * 15 + completed.milestones * 20;
  const level = Math.floor(xp / 100) + 1;
  return { xp, level, label: ['Getting oriented', 'Building a rhythm', 'Planning ahead', 'Keeping the habit'][Math.min(3, level - 1)],
    nextLevelXP: level * 100, progress: xp % 100, completed };
}
