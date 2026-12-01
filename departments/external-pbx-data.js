const phone = '+7 (926) 859-82-62';

export const connectionMethods = ['SIP-логин', 'SIP-транк', 'SIP-URI'];
export const outboundPhones = [phone, '+7 (495) 741-22-03'];

export function makePbx(login = 'app121987-01') {
  return {
    name: '', method: connectionMethods[0], login, password: 'KqG54EpYyE',
    uri: '', splitIp: false,
    endpoints: [{host: '', port: '5060'}], inbound: [{host: '', port: '5060'}], outbound: [{host: '', port: '5060'}],
    channels: 30, extension: '', employees: [], numberMode: 'fixed', outboundRule: 'Фиксированный для абонента',
    phone, autoReplace: false, status: 'unknown',
  };
}

const demoPbx = [
  ['Астерикс АТС РОГАиКопыта', 0, '83948', 'registered'],
  ['Ленинский', 1, '72839', 'registered'],
  ['Отдел ОТМ', 2, '29394', 'unknown'],
  ['Отдел HR', 1, '92049', 'unregistered'],
  ['Отдел Used МСК', 1, '92049', 'registered'],
].map(([name, method, extension, status], index) => ({
  ...makePbx('app121987-0' + (index + 1)),
  id: 'demo-' + index, name, method: connectionMethods[method], extension, status,
  uri: method === 2 ? '93040393@example.ru' : '',
  endpoints: [{host: '54.242.234.' + (160 + index), port: '5060'}],
  employees: index === 1 ? [{number: '42X', description: '', id: 'demo-42x'}] : [],
}));

const storageKey = 'uis-third-party-pbx-v1';

export function loadPbx() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved)) return saved;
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
