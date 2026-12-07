import {demoDepartmentDirectory, demoEmployees, departmentStorageKey} from './department-defaults.js';
import {externalPbxEmployees, loadPbx, outboundPhones, pbxStorageKey} from './external-pbx-data.js';

export const outgoingListsKey = 'uis-outgoing-number-lists-v1';
const outgoingListSequenceKey = 'uis-outgoing-number-list-sequence-v1';
export const outgoingPhoneKey = value => String(value ?? '').replace(/\D/g, '');

export function sharedOutgoingPhones(lists) {
  if (!lists.length) return [];
  const keys = lists.slice(1).map(list => new Set(list.phones.map(outgoingPhoneKey)));
  return [...new Map(lists[0].phones.map(phone => [outgoingPhoneKey(phone), phone])).entries()]
    .filter(([key]) => keys.every(phones => phones.has(key)))
    .map(([, phone]) => phone);
}

export function planOutgoingNumberEdit(lists, {action, source, phones}) {
  if (!lists.length) return {error: 'Выберите списки исходящих номеров'};
  const sourceKey = outgoingPhoneKey(source);
  if (action !== 'add' && (!sourceKey || lists.some(list =>
    !list.phones.some(phone => outgoingPhoneKey(phone) === sourceKey)))) {
    return {error: 'Выберите номер, который есть во всех выбранных списках'};
  }
  if (action !== 'exclude' && !phones.length) return {error: 'Выберите номер'};

  const changed = new Map();
  const empty = [];
  for (const {id, name, phones: current} of lists) {
    const keys = new Set(current.map(outgoingPhoneKey));
    let next;
    if (action === 'add') {
      const additions = phones.filter(phone => {
        const key = outgoingPhoneKey(phone);
        if (keys.has(key)) return false;
        keys.add(key);
        return true;
      });
      if (additions.length) next = [...current, ...additions];
    } else {
      const replacement = phones[0];
      if (action === 'replace' && outgoingPhoneKey(replacement) === sourceKey) {
        return {error: 'Выберите другой номер для замены'};
      }
      let insert = action === 'replace' && !keys.has(outgoingPhoneKey(replacement));
      next = current.flatMap(phone => {
        if (outgoingPhoneKey(phone) !== sourceKey) return [phone];
        if (!insert) return [];
        insert = false;
        return [replacement];
      });
    }
    if (next?.length === 0) empty.push(name);
    else if (next) changed.set(id, next);
  }
  if (empty.length) return {
    error: 'Без номеров останутся следующие списки: ' + empty.map(name => '«' + name + '»').join(', '),
  };
  return changed.size ? {changed} : {error: 'Выбранные номера уже есть во всех списках'};
}

const demoLists = Array.from({length: 6}, (_, index) => ({
  id: 'demo-outgoing-' + (index + 1),
  displayId: index + 1,
  name: 'Название группы_' + (index + 1),
  phones: Array.from({length: 3}, (_, offset) => outboundPhones[(index + offset) % outboundPhones.length]),
  employeeIds: index % 2 ? ['2'] : ['1', '4'],
  departmentIds: ['demo-1', 'demo-2', 'demo-3'],
}));

function lastDisplayId(rows) {
  return rows.reduce((max, row) => Math.max(max, row.displayId ?? 0), 0);
}

function assignDisplayIds(rows, last = lastDisplayId(rows)) {
  return rows.map(row => row.displayId ? row : {...row, displayId: ++last});
}

export function loadOutgoingNumberLists({empty = false, storage = localStorage} = {}) {
  try {
    const saved = JSON.parse(storage.getItem(outgoingListsKey));
    if (Array.isArray(saved)) return assignDisplayIds(saved);
  } catch {}
  return empty ? [] : demoLists;
}

export function storeOutgoingNumberLists(rows, {empty = false, storage = localStorage} = {}) {
  const previous = loadOutgoingNumberLists({empty, storage});
  const last = Math.max(Number(storage.getItem(outgoingListSequenceKey)) || 0, lastDisplayId(previous), lastDisplayId(rows));
  const next = assignDisplayIds(rows, last);
  storage.setItem(outgoingListSequenceKey, String(Math.max(last, lastDisplayId(next))));
  storage.setItem(outgoingListsKey, JSON.stringify(next));
  return next;
}

function directListIds(rules) {
  return rules.numberListIds ?? (rules.numberListId ? [rules.numberListId] : []);
}

export function normalizeOutgoingLists(rules, lists) {
  function matchingList(phones = []) {
    const wanted = new Set(phones.map(outgoingPhoneKey));
    if (!wanted.size) return undefined;
    return lists.find(list => {
      const available = new Set(list.phones.map(outgoingPhoneKey));
      return available.size === wanted.size && [...wanted].every(phone => available.has(phone));
    })?.id;
  }
  const matches = phones => {
    const id = matchingList(phones);
    return id ? [id] : [];
  };
  const {allowedPhones, otherRegionPhones, regionRules = [], numberListId, ...rest} = rules;
  return {
    ...rest,
    scope: rules.scope === 'selected' ? 'list' : rules.scope,
    numberListIds: rules.scope === 'selected' ? matches(allowedPhones) : directListIds(rules),
    otherRegionListIds: rules.otherRegionListIds ?? matches(otherRegionPhones),
    regionRules: regionRules.map(({phones, ...row}) => ({...row, listIds: row.listIds ?? matches(phones)})),
  };
}

export function outgoingListDirectory() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(departmentStorageKey)); } catch {}
  const companyEmployees = (saved?.employees ?? demoEmployees).filter(employee => !employee.external);
  const employees = new Map(companyEmployees.map(({id, name}) => [id, name]));
  for (const employee of externalPbxEmployees()) employees.set(employee.id, employee.description || employee.extension);
  const departments = new Map((saved?.departments ?? demoDepartmentDirectory)
    .filter(({kind}) => !kind || kind === 'company')
    .map(({id, name}) => [id, name]));
  return {employees, departments, companyEmployees};
}

export function outgoingListReferences(rows = loadPbx({empty: false})) {
  const references = new Map();
  for (const {id, name, method, outgoing} of rows) {
    if (method === 'SIP-URI' || outgoing.mode === 'fixed' || outgoing.mode === 'trunk') continue;
    const listIds = outgoing.scope === 'list' ? directListIds(outgoing)
      : outgoing.scope === 'regions' ? regionalListIds(outgoing) : [];
    for (const listId of new Set(listIds.filter(Boolean))) {
      if (!references.has(listId)) references.set(listId, []);
      references.get(listId).push({id, name, href: '../external-pbx/?pbx=' + encodeURIComponent(id)});
    }
  }
  return references;
}

function regionalListIds(outgoing) {
  return [...(outgoing.otherRegionListIds ?? []), ...(outgoing.regionRules ?? []).flatMap(row => row.listIds ?? [])];
}

export function deleteOutgoingNumberLists(ids, replacements, {empty = false, storage = localStorage} = {}) {
  const removing = new Set(ids);
  const lists = loadOutgoingNumberLists({empty, storage});
  const remaining = lists.filter(list => !removing.has(list.id));
  const eligible = new Set(remaining.filter(list => list.phones.length).map(list => list.id));
  const pbx = loadPbx({empty: false, storage});
  const references = outgoingListReferences(pbx);
  if (ids.some(id => references.has(id) && !eligible.has(replacements[id]))) return null;
  const needsReplacement = ({outgoing}) =>
    [...directListIds(outgoing), ...regionalListIds(outgoing)].some(id => removing.has(id));
  const referencesChanged = pbx.some(needsReplacement);
  const previousPbx = referencesChanged ? storage.getItem(pbxStorageKey) : null;
  if (referencesChanged) {
    const replace = id => removing.has(id) ? (eligible.has(replacements[id]) ? replacements[id] : '') : id;
    const replaceAll = ids => ids && [...new Set(ids.map(replace).filter(Boolean))];
    const updatedPbx = pbx.map(row => needsReplacement(row) ? {
      ...row, outgoing: {
        ...row.outgoing,
        numberListId: undefined,
        numberListIds: replaceAll(directListIds(row.outgoing)),
        otherRegionListIds: replaceAll(row.outgoing.otherRegionListIds),
        regionRules: row.outgoing.regionRules?.map(rule => ({...rule, listIds: replaceAll(rule.listIds)})),
      },
    } : row);
    storage.setItem(pbxStorageKey, JSON.stringify(updatedPbx));
  }
  try {
    storeOutgoingNumberLists(remaining, {empty, storage});
  } catch (error) {
    if (referencesChanged) {
      if (previousPbx === null) storage.removeItem(pbxStorageKey);
      else storage.setItem(pbxStorageKey, previousPbx);
    }
    throw error;
  }
  return remaining;
}
