import {outboundPhones} from './external-pbx-data.js';
import {outgoingRegions} from './outgoing-call-rules.js';
import {sipDirections} from './sip-outgoing-rules.js';

export const sipDemoEmployees = Array.from({length: 16}, (_, index) => ({
  id: 'demo-sip-employee-' + (index + 1),
  name: 'Демо-сотрудник SIP ' + String(index + 1).padStart(2, '0'),
  number: String(1101 + index),
  licenses: ['ВАТС'],
}));

export function sipDemoLines(numberLists) {
  const [first, second, third, fourth] = outboundPhones;
  const listIds = numberLists.filter(list => list.phones.length).slice(0, 2).map(list => list.id);
  const patterns = [
    {mode: 'fixed', scope: 'all'},
    {mode: 'random', scope: 'all'},
    {mode: 'familiar', scope: 'all', excludedPhones: [fourth]},
    {mode: 'familiarRegional', scope: 'selected', allowedPhones: [first, second, third]},
    {mode: 'random', scope: 'selected', allowedPhones: [first, second, fourth]},
    {mode: 'randomRegional', scope: 'regions', regionSource: 'phones', otherRegionPhones: [first, second],
      regionRules: [{id: 'demo-regional-rule', regions: outgoingRegions.slice(0, 2), phones: [first, third]}]},
    listIds.length ? {mode: 'familiar', scope: 'list', numberListIds: listIds.slice(0, 1)}
      : {mode: 'familiar', scope: 'selected', allowedPhones: [second, third]},
    listIds.length ? {mode: 'familiarRegional', scope: 'regions', regionSource: 'lists', otherRegionListIds: listIds.slice(-1),
      regionRules: [{id: 'demo-regional-rule', regions: outgoingRegions.slice(0, 2), listIds: listIds.slice(0, 1)}]}
      : {mode: 'familiarRegional', scope: 'all'},
  ];
  return sipDemoEmployees.flatMap((employee, employeeIndex) => [0, 1].map(line => {
    const index = employeeIndex * 2 + line;
    const phone = outboundPhones[index % outboundPhones.length];
    const active = index % 9 !== 8;
    return {
      id: 'demo-sip-line-' + (index + 1), employeeId: employee.id,
      number: String(4900100 + index).padStart(8, '0'),
      active, registered: active && index % 3 === 0,
      multi: index % 3 !== 1, channels: employeeIndex % 2 + 1,
      password: 'Demo-SIP-Line-' + (index + 1),
      direction: index % 11 === 10 ? sipDirections[1] : sipDirections[0],
      outgoing: {fixedPhone: phone, defaultPhone: phone, ...patterns[index % patterns.length]},
      softphone: index % 5 === 0, softphonePhones: [phone, first].filter((value, position, phones) => phones.indexOf(value) === position),
    };
  }));
}
