import {sipDemoEmployees, withSipDemoLines} from './sip-numbers-demo.js';
import {readSavedSipRows, sipOutboundEnabled, sipStorageKey} from './sip-outgoing-rules.js';
import {applyNumberEdit, outgoingListIds, outgoingPhoneKey, regionNames, uniquePhones} from './outgoing-call-rules.js';
import {demoDepartmentDirectory, demoEmployees, departmentStorageKey} from './department-defaults.js';
import {externalPbxEmployees, loadPbx, outboundPhones, pbxStorageKey} from './external-pbx-data.js';

export const outgoingListsKey = 'uis-outgoing-number-lists-v1';
const outgoingListSequenceKey = 'uis-outgoing-number-list-sequence-v1';
export {outgoingPhoneKey};

export function sharedOutgoingPhones(lists) {
  if (!lists.length) return [];
  const keys = lists.slice(1).map(list => new Set(list.phones.map(outgoingPhoneKey)));
  return uniquePhones(lists[0].phones).filter(phone => keys.every(list => list.has(outgoingPhoneKey(phone))));
}

export function validateNumberEdit(shared, edit, available) {
  const common = new Set(shared.map(outgoingPhoneKey));
  const candidates = new Set(available.map(outgoingPhoneKey));
  if (edit.action === 'add') {
    return edit.phones.length && edit.phones.every(phone => candidates.has(outgoingPhoneKey(phone)))
      ? '' : 'Выберите номера для добавления';
  }
  if (edit.action === 'exclude') {
    return common.has(outgoingPhoneKey(edit.source)) ? '' : 'Выберите общий номер для исключения';
  }
  const sources = edit.replacements.map(row => outgoingPhoneKey(row.source));
  if (!sources.length || sources.some(source => !common.has(source))) return 'Выберите номера для замены';
  if (new Set(sources).size !== sources.length) return 'Выберите разные номера для замены';
  if (edit.replacements.some(({source, phone}) => !candidates.has(outgoingPhoneKey(phone)) ||
    outgoingPhoneKey(source) === outgoingPhoneKey(phone))) return 'Выберите новые номера';
  return '';
}

export function planOutgoingNumberEdit(lists, edit, available) {
  if (!lists.length) return {error: 'Выберите списки исходящих номеров'};
  const error = validateNumberEdit(sharedOutgoingPhones(lists), edit, available);
  if (error) return {error};
  const changed = new Map();
  const empty = [];
  for (const {id, name, phones} of lists) {
    const next = applyNumberEdit(phones, edit);
    if (!next.length) empty.push(name);
    else if (JSON.stringify(phones) !== JSON.stringify(next)) changed.set(id, next);
  }
  if (empty.length) return {
    error: 'Без номеров останутся следующие списки: ' + empty.map(name => '«' + name + '»').join(', '),
  };
  return changed.size ? {changed} : {error: 'Номера в выбранных списках не изменились'};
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

export function normalizeOutgoingLists(rules) {
  const {regionRules = [], numberListId, ...rest} = rules;
  const hasRegionalLists = Boolean(rules.otherRegionListIds?.length || regionRules.some(row => row.listIds?.length));
  const hasRegionalPhones = Boolean(rules.otherRegionPhones?.length || regionRules.some(row => row.phones?.length));
  return {
    ...rest,
    numberListIds: directListIds(rules),
    allowedPhones: rules.allowedPhones ?? [],
    regionSource: rules.regionSource ?? (hasRegionalPhones && !hasRegionalLists ? 'phones' : 'lists'),
    otherRegionListIds: rules.otherRegionListIds ?? [],
    otherRegionPhones: rules.otherRegionPhones ?? [],
    regionRules: regionRules.map(({region, ...row}) => ({
      ...row, regions: regionNames({region, regions: row.regions}), listIds: row.listIds ?? [], phones: row.phones ?? [],
    })),
  };
}

function readDepartmentDirectory(storage = localStorage) {
  let saved;
  try { saved = JSON.parse(storage.getItem(departmentStorageKey)); } catch {}
  return saved ?? {employees: demoEmployees, departments: demoDepartmentDirectory};
}

export function outgoingListDirectory() {
  const saved = readDepartmentDirectory();
  const companyEmployees = (saved.employees ?? demoEmployees).filter(employee => !employee.external);
  const employees = new Map(companyEmployees.map(({id, name}) => [id, name]));
  for (const employee of externalPbxEmployees()) employees.set(employee.id, employee.description || employee.extension);
  const departments = new Map((saved?.departments ?? demoDepartmentDirectory)
    .filter(({kind}) => !kind || kind === 'company')
    .map(({id, name}) => [id, name]));
  return {employees, departments, companyEmployees};
}

function sipRowsUsingLists(storage, lists) {
  const {employees = demoEmployees} = readDepartmentDirectory(storage);
  return withSipDemoLines(readSavedSipRows(storage), employees, lists);
}

export function outgoingListReferences(pbx = loadPbx({empty: false}),
  sip = sipRowsUsingLists(localStorage, loadOutgoingNumberLists())) {
  const references = new Map();
  function add(rules, link) {
    for (const id of new Set(outgoingListIds(rules).filter(Boolean))) {
      if (!references.has(id)) references.set(id, []);
      references.get(id).push(link);
    }
  }
  for (const {id, name, method, outgoing} of pbx) {
    if (method !== 'SIP-URI') add(outgoing, {id, name, href: '../external-pbx/?pbx=' + encodeURIComponent(id)});
  }
  for (const line of sip.filter(sipOutboundEnabled)) {
    const employee = sipDemoEmployees.find(({id}) => id === line.employeeId);
    const number = 'SIP ' + line.number;
    add(line.outgoing, {id: 'sip-' + line.id, name: employee ? employee.name + ' (' + number + ')' : number,
      href: '../sip-numbers/?sip=' + encodeURIComponent(line.id)});
  }
  return references;
}

export function deleteOutgoingNumberLists(ids, replacements, {empty = false, storage = localStorage} = {}) {
  const removing = new Set(ids);
  const lists = loadOutgoingNumberLists({empty, storage});
  const remaining = lists.filter(list => !removing.has(list.id));
  const eligible = new Set(remaining.filter(list => list.phones.length).map(list => list.id));
  const pbx = loadPbx({empty: false, storage});
  const sip = sipRowsUsingLists(storage, lists);
  const references = outgoingListReferences(pbx, sip);
  if (ids.some(id => references.has(id) && !eligible.has(replacements[id]))) return null;

  const replace = id => removing.has(id) ? (eligible.has(replacements[id]) ? replacements[id] : '') : id;
  const replaceAll = ids => ids && [...new Set(ids.map(replace).filter(Boolean))];
  const stillUsesDeletedList = ({outgoing}) => outgoing && [
    ...directListIds(outgoing), ...(outgoing.otherRegionListIds ?? []),
    ...(outgoing.regionRules ?? []).flatMap(row => row.listIds ?? []),
  ].some(id => removing.has(id));
  const rewrite = row => stillUsesDeletedList(row) ? {
    ...row, outgoing: {
      ...row.outgoing,
      numberListId: undefined,
      numberListIds: replaceAll(directListIds(row.outgoing)),
      otherRegionListIds: replaceAll(row.outgoing.otherRegionListIds),
      regionRules: row.outgoing.regionRules?.map(rule => ({...rule, listIds: replaceAll(rule.listIds)})),
    },
  } : row;

  const previous = new Map();
  try {
    for (const [key, rows] of [[pbxStorageKey, pbx], [sipStorageKey, sip]]) {
      if (!rows.some(stillUsesDeletedList)) continue;
      previous.set(key, storage.getItem(key));
      storage.setItem(key, JSON.stringify(rows.map(rewrite)));
    }
    storeOutgoingNumberLists(remaining, {empty, storage});
  } catch (error) {
    for (const [key, snapshot] of previous) {
      if (snapshot === null) storage.removeItem(key);
      else storage.setItem(key, snapshot);
    }
    throw error;
  }
  return remaining;
}
