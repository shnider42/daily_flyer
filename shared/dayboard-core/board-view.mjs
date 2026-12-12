/**
 * Pure board presentation. Input tasks use model.mjs's canonical task fields.
 * These functions return HTML; they never access storage, auth, a DOM, or a
 * network. Hosts own event delegation, persistence, filters and application UI.
 *
 * Options shared by renderTaskCard, renderUrgencyBadge and renderBoard:
 *   icon(name): trusted icon HTML (optional; defaults to an empty string).
 *   areaById(id), projectById(id): host context records; names are escaped here.
 *   assignmentLine(task): optional trusted host HTML, such as an assignee/provider.
 *   issueKey(task): plain text identifier, escaped here.
 *   today: a YYYY-MM-DD day, normally supplied by the host's calendar refresh.
 *   dateLabel(day): plain text for dates, escaped here.
 *   actions: optional {edit, pin, complete, reopen, newTask} event names.
 * renderBoard additionally accepts mobileStatus and columns (valid status IDs).
 * Event attributes match Dayboard: data-action/data-id, data-status-id,
 * data-task-id, data-drop-status, data-mobile-status and data-new-status.
 */
import {dueBucket, safeUrl, STATUSES} from './model.mjs';

export const STATUS_NAMES = Object.freeze({
  inbox: 'Inbox', next: 'Next', doing: 'In progress', waiting: 'Waiting',
  done: 'Done', someday: 'Someday',
});
export const BOARD_STATUSES = Object.freeze(STATUSES.filter(status => status !== 'someday'));
const ACTIONS = Object.freeze({edit: 'edit', pin: 'pin', complete: 'complete', reopen: 'reopen', newTask: 'new-task'});
const COLUMN_HINTS = Object.freeze({
  inbox: 'Capture it. Sort it later.', next: 'Ready when you are.',
  doing: 'Keep this small.', waiting: 'Give it a follow-up date.',
  done: 'Finished means finished.', someday: 'Keep an idea for another day.',
});
const EMPTY_COLUMNS = Object.freeze({
  inbox: ['inbox', 'Nothing to sort', 'Add a thought, a task, or a loose end.'],
  next: ['list', 'Room for a next step', 'Move something here when it is ready to act on.'],
  doing: ['focus', 'One thing at a time', 'Move a task here when you actually start.'],
  waiting: ['later', 'Nothing on hold', 'Waiting on a reply? Keep it here with a follow-up date.'],
  done: ['check', 'Room for a finish', 'Completed tasks will show up here.'],
  someday: ['later', 'Room for an idea', 'Keep future possibilities here until you choose a next step.'],
});

export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g,
  character => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[character]));

function localDay() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function context(options) {
  const today = options.today || localDay();
  return {
    icon: options.icon || (() => ''),
    areaById: options.areaById || (id => ({id, name: id, color: 'slate'})),
    projectById: options.projectById || (() => null),
    assignmentLine: options.assignmentLine || (() => ''),
    issueKey: options.issueKey || (task => `DB-${String(task.number).padStart(3, '0')}`),
    dateLabel: options.dateLabel || (value => value === today ? 'Today' : new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {month: 'short', day: 'numeric'})),
    today,
    actions: {...ACTIONS, ...options.actions},
  };
}
function iconButton(icon, name, action, label, extra = '') {
  return `<button class="icon-button" data-action="${escapeHtml(action)}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" ${extra}>${icon(name)}</button>`;
}
export function renderStatusOptions(selected) {
  return Object.entries(STATUS_NAMES).map(([value, label]) => `<option value="${value}" ${value === selected ? 'selected' : ''}>${label}</option>`).join('');
}
export function renderAreaBadge(id, options = {}) {
  const area = context(options).areaById(id);
  return `<span class="area-label" data-area-id="${escapeHtml(id)}" title="${escapeHtml(area?.name || id)}"><span class="area-dot" data-area-id="${escapeHtml(id)}" data-color="${escapeHtml(area?.color || 'slate')}" aria-hidden="true"></span><span class="area-label-text">${escapeHtml(area?.name || id)}</span></span>`;
}

/** Same deadline rules and accessible descriptions in both products. */
export function renderUrgencyBadge(task, options = {}) {
  const {today, dateLabel, icon} = context(options);
  const urgency = task.archived ? 'archived' : task.status === 'done' ? 'done' : dueBucket(task, today);
  const value = task.status === 'waiting' ? [task.followUp, task.due].filter(Boolean).sort()[0] || '' : task.due;
  const followUp = task.status === 'waiting' && task.followUp === value;
  const labels = {overdue: followUp ? 'Follow-up overdue' : 'Overdue', today: followUp ? 'Follow up today' : 'Due today', soon: followUp ? 'Follow up soon' : 'Due soon', later: followUp ? 'Follow up later' : 'Later', none: 'No date', done: 'Done', archived: 'Archived'};
  const icons = {overdue: 'alert', today: 'calendar', soon: 'later', later: 'calendar', none: 'minus', done: 'check', archived: 'archive'};
  const dated = value && !['none', 'done', 'archived'].includes(urgency);
  const description = `${labels[urgency]}${dated ? ` · ${followUp ? 'Follow-up' : 'Due'} ${value}` : ''}${urgency === 'soon' ? ' · Within 7 days' : ''}`;
  return `<span class="urgency-badge" data-urgency="${urgency}" role="img" aria-label="${escapeHtml(description)}" title="${escapeHtml(description)}">${icon(icons[urgency])}<span class="urgency-label">${escapeHtml(labels[urgency])}</span>${dated && urgency !== 'today' ? `<span class="urgency-date">${escapeHtml(dateLabel(value))}</span>` : ''}</span>`;
}

/** Render one canonical task card, with host metadata supplied explicitly. */
export function renderTaskCard(task, options = {}) {
  const ctx = context(options), {icon, projectById, assignmentLine, issueKey, actions} = ctx;
  const project = projectById(task.projectId), checklist = task.checklist || [], link = safeUrl(task.url);
  const quiet = task.status === 'done' || task.archived ? ' is-quiet' : '';
  return `<article class="task-card area-surface${quiet} ${task.status === 'done' ? 'done' : ''}" data-area-id="${escapeHtml(task.area)}" draggable="true" data-task-id="${escapeHtml(task.id)}" aria-label="${escapeHtml(task.title)}">
    <button class="task-title" data-action="${escapeHtml(actions.edit)}" data-id="${escapeHtml(task.id)}">${escapeHtml(task.title)}</button>
    <div class="task-signals">${renderAreaBadge(task.area, ctx)}${renderUrgencyBadge(task, ctx)}</div>
    ${task.notes ? `<p class="task-note">${escapeHtml(task.notes.replace(/^Starter suggestion\.?\s*:?\s*/i, ''))}</p>` : ''}
    ${project ? `<div class="task-project">${escapeHtml(project.name)}</div>` : ''}
    ${assignmentLine(task)}
    <div class="card-meta">${task.priority === 'high' ? `<span class="tag high">${icon('flag')}High priority</span>` : task.priority === 'low' ? '<span class="tag low">Low priority</span>' : ''}${task.effort ? `<span class="tag">${icon('later')}${escapeHtml(task.effort)}m</span>` : ''}${checklist.length ? `<span class="tag" title="Checklist progress">${icon('check')}${checklist.filter(item => item.done).length}/${checklist.length}</span>` : ''}${task.repeat && task.repeat !== 'none' ? `<span class="tag" title="Repeats ${escapeHtml(task.repeat)}">${icon('repeat')}</span>` : ''}${task.starter ? '<span class="tag suggestion">Suggestion</span>' : ''}</div>
    <div class="card-bottom"><span class="issue-key">${escapeHtml(issueKey(task))}</span><select class="card-status" data-status-id="${escapeHtml(task.id)}" aria-label="Status for ${escapeHtml(task.title)}">${renderStatusOptions(task.status)}</select><div class="card-tools">${link ? `<a class="icon-button" href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer" title="Open task link" aria-label="Open task link">${icon('external')}</a>` : ''}<button class="icon-button pin ${task.today ? 'active' : ''}" data-action="${escapeHtml(actions.pin)}" data-id="${escapeHtml(task.id)}" aria-pressed="${Boolean(task.today)}" aria-label="${task.today ? 'Remove from' : 'Pin to'} Today: ${escapeHtml(task.title)}" title="${task.today ? 'Remove from' : 'Pin to'} Today">${icon('pin')}</button>${iconButton(icon, task.status === 'done' ? 'review' : 'check', task.status === 'done' ? actions.reopen : actions.complete, task.status === 'done' ? 'Reopen task' : 'Complete task', `data-id="${escapeHtml(task.id)}"`)}</div></div>
  </article>`;
}

/**
 * Render columns and cards in the supplied task order. Archived work is omitted;
 * Someday is omitted unless named in columns. Host filtering happens before this
 * call. Status selectors remain available when dragging is unavailable.
 */
export function renderBoard(tasks, options = {}) {
  const columns = options.columns || BOARD_STATUSES;
  if (!Array.isArray(columns) || !columns.length || new Set(columns).size !== columns.length || columns.some(status => !STATUSES.includes(status))) {
    throw new TypeError('Board columns must be unique supported task statuses.');
  }
  const ctx = context(options), {icon, actions} = ctx;
  const mobileStatus = columns.includes(options.mobileStatus) ? options.mobileStatus : columns.includes('next') ? 'next' : columns[0];
  const visible = tasks.filter(task => !task.archived && columns.includes(task.status));
  return `<div class="board-scroll"><div class="mobile-status-tabs" role="group" aria-label="Board column">${columns.map(status => `<button data-mobile-status="${status}" class="${mobileStatus === status ? 'active' : ''}" aria-pressed="${mobileStatus === status}">${STATUS_NAMES[status]}<small>${visible.filter(task => task.status === status).length}</small></button>`).join('')}</div><div class="board">${columns.map(status => {
    const cards = visible.filter(task => task.status === status), empty = EMPTY_COLUMNS[status];
    return `<section class="column ${mobileStatus === status ? 'mobile-active' : ''}" data-drop-status="${status}" aria-label="${STATUS_NAMES[status]}"><h2 class="column-header"><span class="status-dot ${status}"></span>${STATUS_NAMES[status]}<span class="column-count">${cards.length}</span>${iconButton(icon, 'plus', actions.newTask, `Add task to ${STATUS_NAMES[status]}`, `data-new-status="${status}"`)}</h2><p class="column-hint">${status === 'doing' && cards.length > 3 ? 'More than three active. Finish one before adding another.' : COLUMN_HINTS[status]}</p><div class="card-stack">${cards.length ? cards.map(task => renderTaskCard(task, ctx)).join('') : `<div class="column-empty">${icon(empty[0])}<strong>${empty[1]}</strong><p>${empty[2]}</p></div>`}</div><button class="column-add" data-action="${escapeHtml(actions.newTask)}" data-new-status="${status}">${icon('plus')} Add task</button></section>`;
  }).join('')}</div></div>`;
}
