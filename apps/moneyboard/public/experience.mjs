import {budgetSummary, cashSummary} from './model.mjs';
import {money, dateText} from './ui.mjs';

// Presentation choices only. None of these profiles changes a budget document.
export const experienceProfiles = {
  simple: {
    label: 'Simple',
    summary: 'Essential numbers and one clear next step.',
    features: [
      'A quieter overview with more detail when you want it',
      'Plain-language explanations and guided setup',
      'Every budgeting and learning tool stays available'
    ]
  },
  moderate: {
    label: 'Moderate',
    summary: 'Your full overview, with context close by.',
    features: [
      'Monthly allocation, checking projection and goal progress',
      'Category progress and explanations alongside the figures',
      'The same budget with more information in view'
    ]
  },
  expert: {
    label: 'Expert',
    summary: 'Review exceptions, inspect figures and check assumptions.',
    features: [
      'Shortfalls, overdue entries and plan exceptions first',
      'Detailed category tables and calculation assumptions',
      'Debt payment detail and guidance on demand'
    ]
  }
};

function reviewDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw Error('Use a review date in YYYY-MM-DD format.');
  }
  const parsed = new Date(`${value}T12:00:00Z`);
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== value) {
    throw Error('That review date does not exist.');
  }
  return `${dateText(value)}, ${value.slice(0, 4)}`;
}

// Review dates default to the snapshot so the fictional example never ages
// into a false alert. A private workspace can explicitly supply today's date.
// All copies are plain text; callers must escape them when rendering HTML.
export function reviewItems(budget, {asOf = budget.asOf} = {}) {
  const cash = cashSummary(budget), plan = budgetSummary(budget);
  const dateLabel = reviewDate(asOf), items = [];

  if (cash.available < 0) {
    items.push({
      title: `${money(-cash.available)} shortfall before payday`,
      copy: 'The entered bills, essentials, transfers and chosen cushion exceed the checking snapshot. Review those figures and dates.',
      action: 'nav-cashflow', tone: 'warn'
    });
  }

  if (budget.nextPayday < asOf) {
    items.push({
      title: 'The entered payday has passed',
      copy: `${dateText(budget.nextPayday)}, ${budget.nextPayday.slice(0, 4)} is before the review date of ${dateLabel}. Update the checking snapshot and next payday before relying on the estimate.`,
      action: 'setup', tone: 'warn'
    });
  }

  const overdue = budget.bills.filter(bill => !bill.paid && bill.due < asOf);
  if (overdue.length) {
    const total = overdue.reduce((sum, bill) => sum + bill.amount, 0);
    items.push({
      title: `${overdue.length} overdue ${overdue.length === 1 ? 'bill entry' : 'bill entries'}`,
      copy: `${money(total)} in unpaid entries has a due date before ${dateLabel}. Check the dates and whether any payment is already reflected in checking.`,
      action: 'nav-cashflow', tone: 'warn'
    });
  }

  // Zero can be intentional. Once setup was completed, do not treat it as
  // missing income or suggest that the user must enter a positive amount.
  if (budget.monthlyIncome === 0 && !budget.progress.milestones.includes('cash-setup')) {
    items.push({
      title: 'Confirm your starting numbers',
      copy: 'Monthly take-home income is currently $0. Confirm your income, checking balance and next payday; you can revise them later.',
      action: 'setup', tone: 'info'
    });
  }

  const overages = budget.plan.filter(row => row.spent > row.planned);
  if (overages.length === 1) {
    const row = overages[0];
    items.push({
      title: `${row.name} is ${money(row.spent - row.planned)} over plan`,
      copy: `${money(row.spent)} recorded against ${money(row.planned)} planned. Recorded amounts include entered payments and transfers and are separate from the checking snapshot.`,
      action: 'category-edit', id: row.id, tone: 'warn'
    });
  } else if (overages.length > 1) {
    const total = overages.reduce((sum, row) => sum + row.spent - row.planned, 0);
    items.push({
      title: `${overages.length} categories are over plan`,
      copy: `Recorded amounts exceed those categories’ plans by ${money(total)} in total. Review their plans and entries; these figures are separate from checking.`,
      action: 'nav-budget', tone: 'warn'
    });
  }

  if (plan.unassigned < 0) {
    items.push({
      title: `Monthly plan is ${money(-plan.unassigned)} over income`,
      copy: `${money(plan.planned)} is assigned from ${money(plan.income)} of entered monthly take-home income. Review the allocations or income figure.`,
      action: 'nav-budget', tone: 'warn'
    });
  } else if (plan.unassigned > 0) {
    items.push({
      title: `${money(plan.unassigned)} of monthly income is unassigned`,
      copy: 'This is income without a planned category. It is different from the cash available before payday.',
      action: 'nav-budget', tone: 'info'
    });
  }

  return items;
}
