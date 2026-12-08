const phone = '+0 (000) 000-00-01';

export const connectionMethods = ['SIP-логин', 'SIP-транк', 'SIP-URI'];
export const outboundPhones = [phone, '+0 (000) 000-00-02', '+0 (000) 000-00-03', '+0 (000) 000-00-04'];

function makeOutgoingRules(pbx = {}) {
  const number = pbx.phone || phone;
  const mode = pbx.numberMode === 'automatic'
    ? (pbx.outboundRule === 'По региону клиента' ? 'familiarRegional' : 'familiar')
    : pbx.numberMode === 'trunk' && pbx.method === 'SIP-транк' ? 'trunk' : 'fixed';
  return {
    mode, scope: 'all', fixedPhone: number, defaultPhone: number,
    regionRules: [], otherRegionListIds: [],
  };
}


export function makePbx(login = 'demo-pbx-01') {
  return {
    name: '', method: connectionMethods[0], login, password: crypto.randomUUID().slice(0, 12),
    uri: '', splitIp: false,
    endpoints: [{host: '', port: '5060'}], inbound: [{host: '', port: '5060'}], outbound: [{host: '', port: '5060'}],
    channels: 30, extension: '', employees: [], outgoing: makeOutgoingRules(), status: 'unknown',
  };
}

const demoPbx = [
  ['Астерикс АТС РОГАиКопыта', 0, '83948', 'registered'],
  ['Ленинский', 1, '72839', 'registered'],
  ['Отдел ОТМ', 2, '29394', 'unknown'],
  ['Отдел HR', 1, '92049', 'unregistered'],
  ['Отдел Used МСК', 1, '92049', 'registered'],
].map(([name, method, extension, status], index) => ({
  ...makePbx('demo-pbx-0' + (index + 1)),
  id: 'demo-' + index, name, method: connectionMethods[method], extension, status,
  uri: method === 2 ? 'demo-line@sip.example.test' : '',
  endpoints: [{host: '192.0.2.' + (160 + index), port: '5060'}],
  employees: index === 1 ? [
    {number: '431', description: 'Демо-оператор 01', id: 'demo-431'},
    {number: '432', description: 'Демо-оператор 02', id: 'demo-432'},
    {number: '42X', description: 'Демо-оператор 03', id: 'demo-42x'},
  ] : [],
}));

export const pbxStorageKey = 'uis-third-party-pbx-v1';
const removedUisEmployeesKey = 'uis-removed-external-employees-v1';

export function externalEmployeeName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  return /^[-–—]+$/.test(name) ? '' : name;
}

const uisConnections = [
  {name: 'Название внешней АТС', status: 'registered', employees: [
    {id: '3', description: 'Демо-сотрудник 03', extension: '1003'},
    {id: 'uis-1234', description: 'Демо-сотрудник 09', extension: '1234'},
    {id: 'uis-3456', description: 'Демо-сотрудник 11', extension: '3456'},
  ]},
  {name: 'АТС службы поддержки', status: 'unregistered', employees: [
    {id: 'uis-2345', description: 'Демо-сотрудник 10', extension: '2345'},
    {id: 'uis-3349', description: 'Демо-сотрудник 12', extension: '3349'},
    {id: 'uis-6789', description: 'Демо-сотрудник 13', extension: '6789'},
  ]},
];

export function loadPbx({empty = new URLSearchParams(location.search).get('empty') === '1', storage = localStorage} = {}) {
  try {
    const saved = JSON.parse(storage.getItem(pbxStorageKey));
    if (Array.isArray(saved)) {
      return saved.map(pbx => ({
        ...pbx,
        name: pbx.name ?? '',
        uri: pbx.uri ?? '',
        extension: String(pbx.extension ?? ''),
        channels: pbx.channels ?? 30,
        endpoints: pbx.endpoints?.length ? pbx.endpoints : [{host: '', port: '5060'}],
        inbound: pbx.inbound?.length ? pbx.inbound : [{host: '', port: '5060'}],
        outbound: pbx.outbound?.length ? pbx.outbound : [{host: '', port: '5060'}],
        method: connectionMethods.includes(pbx.method) ? pbx.method : connectionMethods[0],
        employees: pbx.employees ?? [],
        outgoing: {...makeOutgoingRules(pbx), ...pbx.outgoing},
      }));
    }
  } catch {}
  return empty ? [] : demoPbx;
}

export function storePbx(rows) {
  localStorage.setItem(pbxStorageKey, JSON.stringify(rows));
}

export function pbxEmployees(pbx) {
  if (pbx.method === 'SIP-URI') return [];
  return pbx.employees.filter(employee => String(employee.number ?? '').trim()).map(employee => ({
    id: `sip:${pbx.id}:${employee.id}`, sourceId: employee.id, pbxId: pbx.id,
    description: employee.description, extension: String(employee.number).trim(), pbx: pbx.name,
    status: pbx.status, method: pbx.method,
  }));
}

export function pbxDialTarget(pbx) {
  const number = pbx.method === 'SIP-URI' ? pbx.uri : pbx.extension;
  return number ? {id: `pbx:${pbx.id}`, number, type: connectionMethods.indexOf(pbx.method) + 5, pbx: pbx.name, pbxId: pbx.id, owner: pbx.name, detail: pbx.method === 'SIP-URI' ? 'SIP-URI АТС' : 'Внутренний номер АТС'} : null;
}

export function pbxDialTargets(pbx) {
  const target = pbxDialTarget(pbx);
  const extension = pbx.method === 'SIP-URI' && pbx.extension && {
    id: `pbx-extension:${pbx.id}`, number: pbx.extension, type: 7, pbx: pbx.name, pbxId: pbx.id,
    owner: pbx.name, detail: 'Внутренний номер АТС',
  };
  return [extension, target].filter(Boolean);
}

export function pbxNumberOwners() {
  return new Map(loadPbx({empty: false}).flatMap(pbxDialTargets).map(target => [target.id, target.owner]));
}

export function groupNumberOwner(row, employees, pbxOwners) {
  const employee = employees.get(row.employeeId);
  const pbx = pbxOwners.get(row.id);
  const name = pbx ?? employee?.name ?? row.owner;
  if (!name) return '';
  if (pbx || row.id.startsWith('pbx:') || row.id.startsWith('pbx-extension:')) return `Внешняя АТС «${name}»`;
  if (employee?.external || row.ownerKind === 'externalEmployee' || /^demo-(login|trunk|uri)-/.test(row.id)) {
    return `Внешний сотрудник «${name}»`;
  }
  return name;
}

function removedUisEmployees() {
  try {
    const saved = JSON.parse(localStorage.getItem(removedUisEmployeesKey));
    if (Array.isArray(saved)) return saved;
  } catch {}
  return [];
}

export function externalPbxEmployees(rows = loadPbx({empty: false})) {
  const removed = removedUisEmployees();
  return [...uisConnections.flatMap(connection => connection.employees
    .filter(employee => !removed.includes(employee.id))
    .map(employee => ({...employee, pbx: connection.name, status: connection.status}))),
    ...rows.flatMap(pbxEmployees)]
    .map(employee => ({...employee, description: externalEmployeeName(employee.description)}))
    .filter(employee => employee.description);
}
