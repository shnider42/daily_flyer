import { makeTask, normalizeWorkspace, safeUrl, transitionTask } from './dayboard/model.mjs';

// This adapter owns no storage, authentication or network connection. Call its
// mutations inside Mayhem Managed's revision-checked workspace transaction.
const LEGACY_TIME = '1970-01-01T00:00:00.000Z';
const DEFAULT_AREAS = [{ id: 'work', name: 'Client work', color: 'blue' }];
const WORKSPACE_LIMITS = { maxTasks: 20000 };
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const clone = value => structuredClone(value);

function plain(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    throw Error(label + ' must be an object.');
  }
  return value;
}

function timestamp(now) {
  const value = now === undefined ? new Date() : new Date(now);
  if (!Number.isFinite(value.getTime())) throw Error('Choose a valid task update time.');
  return value.toISOString();
}

function mirroredFields(record) {
  return {
    id: record.id, title: record.title, notes: record.body ?? '',
    status: record.status ?? 'inbox', due: record.date ?? '', url: record.url ?? ''
  };
}

function envelopeLimits(task) {
  if (task.notes.length > 20000) throw Error('Task notes can contain at most 20,000 characters in this workspace.');
  return task;
}

function taskForRecord(record, defaultArea) {
  const envelope = mirroredFields(record);
  if (!own(record, 'dayboard')) return makeTask({ ...envelope, area: defaultArea, createdAt: LEGACY_TIME }, LEGACY_TIME);
  plain(record.dayboard, 'Saved Dayboard task');
  const task = envelopeLimits(makeTask(record.dayboard));
  if (task.id !== record.id || task.title !== envelope.title || task.notes !== envelope.notes ||
      task.status !== envelope.status || task.due !== envelope.due || task.url !== (safeUrl(envelope.url) || '')) {
    throw Error('The saved task details do not match their client record. Restore a consistent workspace backup.');
  }
  return task;
}

/** Project a client document without changing its records or review signatures. */
export function projectBoardState(account) {
  plain(account, 'Client workspace');
  if (!Array.isArray(account.records)) throw Error('Client records must be an array.');
  const areas = own(account, 'projectAreas') ? account.projectAreas : clone(DEFAULT_AREAS);
  const defaultArea = Array.isArray(areas) && areas.find(area => area?.id === 'work') ? 'work' : areas?.[0]?.id || 'work';
  const tasks = account.records.filter(record => record?.kind === 'task').map(record => taskForRecord(record, defaultArea));
  // Legacy tasks have no saved number. Allocate unused numbers for the view;
  // only an actual task edit stores its canonical Dayboard representation.
  const used = new Set(tasks.filter(task => task.number > 0).map(task => task.number));
  let next = 1;
  for (const task of tasks) if (!task.number) {
    while (used.has(next)) next += 1;
    task.number = next; used.add(next); next += 1;
  }
  const updatedAt = tasks.reduce((latest, task) => task.updatedAt > latest ? task.updatedAt : latest, LEGACY_TIME);
  return normalizeWorkspace({
    schemaVersion: 3, revision: 0, updatedAt,
    tasks, projects: own(account, 'projects') ? account.projects : [],
    areas, settings: {}
  }, WORKSPACE_LIMITS);
}

/** Preserve rich fields when the host edits the business record envelope. */
export function retainTaskDetails(item, raw, previous, defaultArea = 'work') {
  const fields = own(raw, 'dayboard') ? raw.dayboard : previous?.dayboard;
  if (fields === undefined && !own(raw, 'dayboard')) return item;
  plain(fields, 'Dayboard task details');
  if (own(fields, 'id') && fields.id !== item.id) throw Error('A task cannot change its identity.');
  const task = envelopeLimits(makeTask({
    ...(previous?.dayboard || {}), ...fields, ...mirroredFields(item),
    area: fields.area ?? previous?.dayboard?.area ?? defaultArea
  }));
  return recordWithTask(item, task);
}

function recordWithTask(record, task, successor = false) {
  envelopeLimits(task);
  const result = {
    ...record, id: task.id, kind: 'task', title: task.title, body: task.notes,
    status: task.status, url: task.url, dayboard: clone(task)
  };
  if (task.due) result.date = task.due;
  else delete result.date;
  if (successor) {
    // A recurrence is new local work, not a second imported item or another
    // unresolved audit gap. Its customer association and provider remain useful.
    delete result.importKey;
    delete result.gap;
  }
  return result;
}

function applyTaskChanges(account, before, after, taskId) {
  const source = account.records.find(record => record.id === taskId && record.kind === 'task');
  if (!source) throw Error('That task no longer exists in this client workspace.');
  const priorIds = new Set(before.tasks.map(task => task.id));
  const task = after.tasks.find(item => item.id === taskId);
  const records = account.records.map(record => record.id === taskId ? recordWithTask(record, task) : record);
  for (const next of after.tasks) if (!priorIds.has(next.id)) {
    if (records.some(record => record.id === next.id) || account.personas?.some(persona => persona.id === next.id)) {
      throw Error('A new repeating task has a duplicate identity. Try the change again.');
    }
    records.push(recordWithTask(source, next, true));
  }
  if (records.length + (account.personas?.length || 0) > 20000) {
    throw Error('This client workspace has reached its 20,000-record limit. Export and remove unneeded records before adding another occurrence.');
  }
  // Validate the entire candidate before replacing any part of the host document.
  projectBoardState({ ...account, records });
  account.records = records;
  return task;
}

/** Update canonical Dayboard fields while retaining client/persona/source data. */
export function updateTask(account, taskId, patch, now) {
  plain(patch, 'Task changes');
  const before = projectBoardState(account), state = clone(before);
  const index = state.tasks.findIndex(task => task.id === taskId);
  if (index < 0) throw Error('That task no longer exists in this client workspace.');
  if (own(patch, 'id') && patch.id !== taskId) throw Error('A task cannot change its identity.');
  const original = state.tasks[index], stamp = timestamp(now);
  const status = own(patch, 'status') ? patch.status : original.status;
  state.tasks[index] = envelopeLimits(makeTask({
    ...original, ...patch, status: original.status, updatedAt: stamp, starter: false,
    // Old MM records did not store a creation time. The first real task edit
    // begins their tracked history without changing untouched legacy records.
    createdAt: original.createdAt === LEGACY_TIME ? stamp : original.createdAt
  }, stamp));
  transitionTask(state, taskId, status, { now: stamp });
  return applyTaskChanges(account, before, normalizeWorkspace(state, WORKSPACE_LIMITS), taskId);
}

/** Completion and recurrence follow the same transition rules as Dayboard. */
export function changeTaskStatus(account, taskId, status, now) {
  const before = projectBoardState(account), state = clone(before);
  const task = state.tasks.find(item => item.id === taskId);
  if (!task) throw Error('That task no longer exists in this client workspace.');
  const stamp = timestamp(now);
  transitionTask(state, taskId, status, { now: stamp });
  if (task.status === before.tasks.find(item => item.id === taskId).status) return task;
  if (task.createdAt === LEGACY_TIME) task.createdAt = stamp;
  return applyTaskChanges(account, before, normalizeWorkspace(state, WORKSPACE_LIMITS), taskId);
}

export function setTaskToday(account, taskId, value, now) {
  return updateTask(account, taskId, { today: value }, now);
}

export function setTaskArchived(account, taskId, value, now) {
  return updateTask(account, taskId, { archived: value }, now);
}

export function toggleTaskChecklist(account, taskId, itemId, now) {
  const task = projectBoardState(account).tasks.find(item => item.id === taskId);
  if (!task) throw Error('That task no longer exists in this client workspace.');
  if (!task.checklist.some(item => item.id === itemId)) throw Error('That checklist item no longer exists. Reopen the task.');
  return updateTask(account, taskId, {
    checklist: task.checklist.map(item => item.id === itemId ? { ...item, done: !item.done } : item)
  }, now);
}

/** Add or edit a project scoped to this Mayhem Managed client document. */
export function saveProject(account, fields) {
  plain(fields, 'Project');
  const state = projectBoardState(account);
  const existing = own(fields, 'id') ? state.projects.find(project => project.id === fields.id) : null;
  if (own(fields, 'id') && !existing) throw Error('That project no longer exists in this client workspace.');
  const id = existing?.id || crypto.randomUUID();
  const defaultArea = state.areas.find(area => area.id === 'work')?.id || state.areas[0].id;
  const project = { ...existing, ...fields, id, area: fields.area ?? existing?.area ?? defaultArea };
  const projects = existing ? state.projects.map(item => item.id === id ? project : item) : [...state.projects, project];
  const normalized = normalizeWorkspace({ ...state, projects }, WORKSPACE_LIMITS);
  account.projects = normalized.projects;
  return normalized.projects.find(item => item.id === id);
}
