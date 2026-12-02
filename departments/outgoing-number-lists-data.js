import {demoDepartmentDirectory, demoEmployees, departmentStorageKey} from './department-defaults.js';
import {externalPbxEmployees, loadPbx, outboundPhones} from './external-pbx-data.js';

export const outgoingListsKey = 'uis-outgoing-number-lists-v1';

const demoLists = Array.from({length: 6}, (_, index) => ({
  id: 'demo-outgoing-' + (index + 1),
  name: 'Название группы_' + (index + 1),
  phones: Array.from({length: 3}, (_, offset) => outboundPhones[(index + offset) % outboundPhones.length]),
  employeeIds: index % 2 ? ['2'] : ['1', '4'],
  departmentIds: ['demo-1', 'demo-2', 'demo-3'],
}));

export function loadOutgoingNumberLists({empty = false} = {}) {
  try {
    const saved = JSON.parse(localStorage.getItem(outgoingListsKey));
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
  const employees = new Map((saved?.employees ?? demoEmployees).map(({id, name}) => [id, name]));
  for (const employee of externalPbxEmployees()) employees.set(employee.id, employee.description || employee.extension);
  const departments = new Map((saved?.departments ?? demoDepartmentDirectory)
    .filter(({kind}) => !kind || kind === 'company')
    .map(({id, name}) => [id, name]));
  return {employees, departments};
}

export function pbxUsingOutgoingList(id) {
  return loadPbx({empty: false}).filter(({method, outgoing}) => method !== 'SIP-URI'
    && outgoing.mode !== 'fixed' && outgoing.mode !== 'trunk'
    && outgoing.scope === 'list' && outgoing.numberListId === id);
}
