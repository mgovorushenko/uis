import {demoDepartmentDirectory, demoEmployees, departmentStorageKey} from './department-defaults.js';
import {externalPbxEmployees, loadPbx, outboundPhones, pbxStorageKey} from './external-pbx-data.js';

export const outgoingListsKey = 'uis-outgoing-number-lists-v1';

const demoLists = Array.from({length: 6}, (_, index) => ({
  id: 'demo-outgoing-' + (index + 1),
  name: 'Название группы_' + (index + 1),
  phones: Array.from({length: 3}, (_, offset) => outboundPhones[(index + offset) % outboundPhones.length]),
  employeeIds: index % 2 ? ['2'] : ['1', '4'],
  departmentIds: ['demo-1', 'demo-2', 'demo-3'],
}));

export function loadOutgoingNumberLists({empty = false, storage = localStorage} = {}) {
  try {
    const saved = JSON.parse(storage.getItem(outgoingListsKey));
    if (Array.isArray(saved)) return saved;
  } catch {}
  return empty ? [] : demoLists;
}

export function storeOutgoingNumberLists(rows) {
  localStorage.setItem(outgoingListsKey, JSON.stringify(rows));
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
    const listId = outgoing.numberListId;
    if (method === 'SIP-URI' || outgoing.mode === 'fixed' || outgoing.mode === 'trunk' || outgoing.scope !== 'list' || !listId) continue;
    if (!references.has(listId)) references.set(listId, []);
    references.get(listId).push({id, name, href: '../external-pbx/?pbx=' + encodeURIComponent(id)});
  }
  return references;
}

export function deleteOutgoingNumberLists(ids, replacements, {empty = false, storage = localStorage} = {}) {
  const removing = new Set(ids);
  const lists = loadOutgoingNumberLists({empty, storage});
  const remaining = lists.filter(list => !removing.has(list.id));
  const eligible = new Set(remaining.filter(list => list.phones.length).map(list => list.id));
  const pbx = loadPbx({empty: false, storage});
  const references = outgoingListReferences(pbx);
  if (ids.some(id => references.has(id) && !eligible.has(replacements[id]))) return null;
  const referencesChanged = pbx.some(row => removing.has(row.outgoing.numberListId));
  const previousPbx = referencesChanged ? storage.getItem(pbxStorageKey) : null;
  if (referencesChanged) {
    const updatedPbx = pbx.map(row => removing.has(row.outgoing.numberListId) ? {
      ...row, outgoing: {...row.outgoing, numberListId: eligible.has(replacements[row.outgoing.numberListId])
        ? replacements[row.outgoing.numberListId] : ''},
    } : row);
    storage.setItem(pbxStorageKey, JSON.stringify(updatedPbx));
  }
  try {
    storage.setItem(outgoingListsKey, JSON.stringify(remaining));
  } catch (error) {
    if (referencesChanged) {
      if (previousPbx === null) storage.removeItem(pbxStorageKey);
      else storage.setItem(pbxStorageKey, previousPbx);
    }
    throw error;
  }
  return remaining;
}
