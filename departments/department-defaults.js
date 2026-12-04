export const departmentStorageKey = 'uis-departments-v1';

export const demoExternalPbx = 'Название внешней АТС';
export const demoEmployees=[['Демо-сотрудник 01',['ВАТС','ОМНИ','Контакт-центр']],['Демо-сотрудник 02',['ВАТС','ОМНИ','Контакт-центр']],['Демо-сотрудник 03',[],demoExternalPbx],['Демо-сотрудник 04',['ВАТС','Контакт-центр']],['Демо-сотрудник 05',['ОМНИ']],['Демо-сотрудник 06',[]],['Демо-сотрудник 07',['ВАТС']],['Демо-сотрудник 08',['ОМНИ','Контакт-центр']]].map(([name,licenses,external],i)=>({id:String(i+1),name,licenses,external,number:String(1001+i),phone:'+0 (000) 000-00-'+String(40+i),rule:i%2?'По очереди':'Одновременно',seconds:i%2?10:30,
  ...([0,1,3,6].includes(i) ? {email: `employee-${i + 1}@example.com`} : {}),
}));

const legacyDemoEmployeeNames = new Map([
  ['1', 'Лемаева Юлия'], ['2', 'Васнецов Николай'], ['4', 'Еваницкая Ольга'], ['7', 'Короткова Яна'],
]);

export function employeeEmail(employee) {
  if (employee.email !== undefined) return typeof employee.email === 'string' ? employee.email.trim() : '';
  const demo = demoEmployees.find(({id, number}) => id === employee.id && number === employee.number);
  return demo && (demo.name === employee.name || legacyDemoEmployeeNames.get(demo.id) === employee.name) ? demo.email ?? '' : '';
}

export const demoDepartmentDirectory = [
  ['Отдел консалтинга', '7443', ['7','1','2'], '2'],
  ['Отдел продаж', '', ['1','2','3'], ''],
  ['Бухгалтерия', '', ['7','1','2'], ''],
  ['Маркетинг', '4567', ['1','2','4'], '4'],
  ['Топ менеджеры', '', ['2','4','1'], '2'],
  ['Администраторы', '', [], ''],
  ['Служба поддержки', '8901', ['7','1','3'], ''],
].map(([name, extension, members, manager], index) => ({id: 'demo-' + (index + 1), name, extension, members, manager}));
import {loadPbx, pbxDialTarget, pbxEmployees} from './external-pbx-data.js';


export function withDemoPbxGroups(data, storage = localStorage) {
  if (data.demoPbxGroupsAdded) return data;

  const pbx = loadPbx({empty: false, storage});
  const leninskiy = pbx.find(row => row.id === 'demo-1');
  const moscow = pbx.find(row => row.id === 'demo-4');
  const serviceEmployee = leninskiy && pbxEmployees(leninskiy).find(employee => employee.sourceId === 'demo-431');
  const supportNumber = serviceEmployee && {
    id: `${serviceEmployee.id}-${serviceEmployee.method === 'SIP-логин' ? 5 : 6}-${serviceEmployee.extension}`,
    employeeId: serviceEmployee.id, owner: serviceEmployee.description, number: serviceEmployee.extension,
  };
  const demoGroups = [
    ['demo-pbx-incoming', 'Входящие звонки', [leninskiy && pbxDialTarget(leninskiy), moscow && pbxDialTarget(moscow)]],
    ['demo-pbx-support', 'Поддержка клиентов', [supportNumber]],
  ].flatMap(([id, name, numbers]) => {
    const numberRecipients = numbers.filter(Boolean).map(({id, employeeId, owner, number}) => ({
      id, employeeId, owner, number, seconds: '30',
    }));
    return numberRecipients.length && !data.departments.some(department => department.id === id)
      ? [{id, name, kind: 'group', members: [], numberRecipients}] : [];
  });
  return {...data, departments: [...data.departments, ...demoGroups], demoPbxGroupsAdded: true};
}
