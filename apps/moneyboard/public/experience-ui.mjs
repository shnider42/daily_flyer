import {budgetSummary, cashSummary, goalProjection} from './model.mjs';
import {experienceProfiles, reviewItems} from './experience.mjs';
import {esc, icon, money, dateText, groupNames, button, panel} from './ui.mjs';

// Disclosure and comparison templates keep every experience on the same card shell.
export function disclosure(id, title, description, body, open = false) {
  return `<details class="detail-section" data-disclosure="${esc(id)}"${open ? ' open' : ''}><summary class="card disclosure-summary"><span><strong>${esc(title)}</strong><small>${esc(description)}</small></span><span class="disclosure-marker" aria-hidden="true">+</span></summary><div class="disclosure-body stack">${body}</div></details>`;
}

export function experienceOptions(current) {
  return `<div class="experience-options">${Object.entries(experienceProfiles).map(([key, profile]) => `<button type="button" class="experience-option${key === current ? ' selected' : ''}" data-action="experience" data-level="${key}" aria-pressed="${key === current}"><span class="experience-option-heading"><strong>${profile.label}</strong>${key === current ? icon('check', 18) : ''}</span><span>${profile.summary}</span><small>${profile.features.map(esc).join(' · ')}</small></button>`).join('')}</div><p class="hint">This changes how much is shown and explained. All tools remain available. Your numbers and learning progress stay the same.</p>`;
}

export function experienceComparison(current) {
  return experienceOptions(current) + `<div class="table-wrap experience-comparison"><table><caption>What changes with your experience</caption><thead><tr><th scope="col">Area</th><th scope="col">Simple</th><th scope="col">Moderate</th><th scope="col">Expert</th></tr></thead><tbody>${[
    ['Overview', 'Today’s money, one next step and upcoming bills', 'Allocation, checking projection and savings alongside today’s money', 'Review items, monthly totals and explicit assumptions'],
    ['Budget', 'Editable category cards; more detail expands', 'Groups, percentages and recent activity', 'Category table with planned, recorded and remaining amounts'],
    ['Guidance', 'Plain explanations and a three-step setup', 'Contextual explanations, available when needed', 'Brief labels, assumptions and help on demand'],
    ['Projections', 'A purchase check and simple savings timeline', 'Checking breakdown and payment comparisons', 'Goal timelines and debt payment schedules expanded'],
    ['Settings', 'Essential preferences first; data tools expand', 'Preferences and data tools together', 'All controls and explanations together']
  ].map(row => `<tr>${row.map((value, i) => i ? `<td>${esc(value)}</td>` : `<th scope="row">${esc(value)}</th>`).join('')}</tr>`).join('')}</tbody></table></div><p class="hint">Experience is a display preference on this device, separate from your learning level. Simple is the starting point when no preference has been saved.</p>`;
}

export function reviewPanel(budget, referenceDate) {
  const items = reviewItems(budget, {asOf: referenceDate});
  const body = items.length ? `<ul class="review-list">${items.map(item => `<li><div><strong${item.tone === 'warn' ? ' class="negative"' : ''}>${esc(item.title)}</strong><p>${esc(item.copy)}</p></div>${button(item.action, 'Review ' + icon('arrow', 15), 'text-btn', `${item.id ? `data-id="${esc(item.id)}"` : ''} aria-label="${esc('Review: ' + item.title)}"`)}</li>`).join('')}</ul>` : '<p class="hint">No review items found in the numbers entered. Check for missing costs and keep the checking snapshot current.</p>';
  return panel('Items to review', `Based on the entered budget · dates checked against ${dateText(referenceDate)}.`, body, '', 'review-panel');
}

export function monthlyLedger(budget) {
  const s = budgetSummary(budget);
  const share = amount => s.income > 0 ? (amount / s.income * 100).toFixed(1) + '%' : '—';
  return panel('Monthly plan in detail', 'Planned allocations and manual records, shown separately.', `<div class="table-wrap"><table class="monthly-ledger"><thead><tr><th scope="col">Group</th><th scope="col">Planned</th><th scope="col">Share of income</th><th scope="col">Recorded</th><th scope="col">Plan remaining</th></tr></thead><tbody>${Object.entries(s.groups).map(([key, row]) => `<tr><th scope="row">${groupNames[key]}</th><td>${money(row.planned)}</td><td>${share(row.planned)}</td><td>${money(row.spent)}</td><td${row.remaining < 0 ? ' class="negative"' : ''}>${money(row.remaining)}</td></tr>`).join('')}</tbody><tfoot><tr><th scope="row">Total</th><td>${money(s.planned)}</td><td>${share(s.planned)}</td><td>${money(s.spent)}</td><td${s.remaining < 0 ? ' class="negative"' : ''}>${money(s.remaining)}</td></tr></tfoot></table></div><div class="plan-total"><span>${s.unassigned < 0 ? 'Plan exceeds income by' : 'Unassigned monthly income'}</span><strong${s.unassigned < 0 ? ' class="negative"' : ''}>${money(Math.abs(s.unassigned))}</strong></div><p class="hint">Recorded includes entered spending, debt payments and savings transfers. Future you includes saving and extra debt payments; its income share is not a savings rate. Plan remaining is not your checking balance.${s.income === 0 ? ' Income shares are unavailable when entered monthly income is $0.' : ''}</p>`, button('nav-budget', 'Edit the plan ' + icon('arrow', 15), 'text-btn'));
}

export function cashAssumptions(budget) {
  const c = cashSummary(budget);
  return panel('Calculation assumptions', 'Manual snapshot · USD · amounts calculated in cents.', `<ul class="assumption-list"><li>${c.upcoming.length} unpaid bill${c.upcoming.length === 1 ? '' : 's'} through ${dateText(budget.nextPayday)} reserve ${money(c.billsTotal)}, including overdue bills and bills due on payday.</li><li>The ${money(budget.nextPayAmount)} future deposit is excluded from today’s available amount.</li><li>Daily essentials (${money(c.holds.essentials)}) and transfers (${money(c.holds.transfers)}) should exclude amounts already entered as bills.</li><li>The ${money(c.holds.buffer)} cushion stays in checking. It is reserved money, not an expense.</li><li>The chart deducts bills, then daily costs, then transfers. It does not predict exact daily transactions or include unentered costs.</li></ul>`);
}

export function goalTimelines(budget) {
  return panel('Goal timelines', 'Each goal uses its own entered balance and monthly contribution.', budget.goals.length ? `<div class="table-wrap"><table><thead><tr><th scope="col">Goal</th><th scope="col">Still needed</th><th scope="col">Monthly contribution</th><th scope="col">Estimated time</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead><tbody>${budget.goals.map(goal => {
    const projection = goalProjection(goal);
    return `<tr><th scope="row">${esc(goal.name)}</th><td>${money(Math.max(0, goal.target - goal.saved))}</td><td>${money(goal.monthly)}</td><td>${projection.complete ? 'Target reached' : projection.months ? projection.months + ' months' : 'Set a contribution'}</td><td>${button('goal-edit', 'Edit', 'btn subtle', `data-id="${esc(goal.id)}"`)}</td></tr>`;
  }).join('')}</tbody></table></div><p class="hint">Assumes constant monthly contributions, no growth and no withdrawals. Goal balances are not added together as total savings; separate goals may refer to the same savings account.</p>` : '<p class="hint">Add a goal to compare its target, contribution and timeline.</p>');
}

export function allocationDetail(budget, group) {
  const summary = budgetSummary(budget), rows = budget.plan.filter(row => row.group === group);
  if (group === 'unassigned') return `<p>${summary.unassigned < 0 ? 'The monthly plan exceeds entered income by ' + money(-summary.unassigned) : money(summary.unassigned) + ' of monthly income has not been assigned'}.</p><p class="hint">This is a planning amount. Check Room before payday for the estimate of cash available now.</p>${button('nav-budget', 'Open my budget', 'btn primary')}`;
  return `<div class="table-wrap"><table><thead><tr><th scope="col">Category</th><th scope="col">Planned</th><th scope="col">Recorded</th><th scope="col">Left in plan</th></tr></thead><tbody>${rows.map(row => `<tr><th scope="row">${esc(row.name)}</th><td>${money(row.planned)}</td><td>${money(row.spent)}</td><td${row.spent > row.planned ? ' class="negative"' : ''}>${money(row.planned - row.spent)}</td></tr>`).join('')}</tbody></table></div>${!rows.length ? '<p>No categories in this group yet.</p>' : ''}<p class="hint">Allocations are plans. Recorded amounts include entries made by you; they do not represent a bank feed.</p>${button('nav-budget', 'Edit categories ' + icon('arrow', 15), 'btn primary')}`;
}
