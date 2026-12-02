const phone = '+0 (000) 000-00-01';

export const connectionMethods = ['SIP-логин', 'SIP-транк', 'SIP-URI'];
export const outboundPhones = [phone, '+0 (000) 000-00-02'];

export function makePbx(login = 'demo-pbx-01') {
  return {
    name: '', method: connectionMethods[0], login, password: crypto.randomUUID().slice(0, 12),
    uri: '', splitIp: false,
    endpoints: [{host: '', port: '5060'}], inbound: [{host: '', port: '5060'}], outbound: [{host: '', port: '5060'}],
    channels: 30, extension: '', employees: [], numberMode: 'fixed', outboundRule: 'Фиксированный для абонента',
    phone, status: 'unknown',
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
    {number: '42X', description: 'Служба поддержки', id: 'demo-42x'},
  ] : [],
}));

const storageKey = 'uis-third-party-pbx-v1';

export function loadPbx() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved)) {
      return saved.map(pbx => connectionMethods.includes(pbx.method) ? pbx : {...pbx, method: connectionMethods[0]});
    }
  } catch {}
  return new URLSearchParams(location.search).get('empty') === '1' ? [] : demoPbx;
}

export function storePbx(rows) {
  localStorage.setItem(storageKey, JSON.stringify(rows));
}

export function externalPbxEmployees() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved)) return saved.filter(pbx => pbx.method !== 'SIP-URI').flatMap(pbx => pbx.employees.map(employee => ({
      id: employee.id, description: employee.description, extension: employee.number, pbx: pbx.name,
    })));
  } catch {}
  return [];
}
