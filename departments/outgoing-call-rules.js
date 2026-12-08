export const outgoingPhoneKey = value => String(value ?? '').replace(/\D/g, '');

export const outgoingRegions = [
  'г. Москва', 'г. Санкт-Петербург', 'Московская область', 'Ленинградская область',
  'Краснодарский край', 'Республика Татарстан', 'Свердловская область', 'Новосибирская область',
];

export const otherRegions = 'Остальные регионы';

export function regionNames(row) {
  return row.regions ?? (row.region ? [
    ['Москва', 'Санкт-Петербург'].includes(row.region) ? 'г. ' + row.region : row.region,
  ] : []);
}

export function outgoingListIds(rules) {
  if (!rules || rules.mode === 'fixed' || rules.mode === 'trunk') return [];
  if (rules.scope === 'list') return rules.numberListIds ?? (rules.numberListId ? [rules.numberListId] : []);
  if (rules.scope !== 'regions' || rules.regionSource === 'phones') return [];
  return [...(rules.otherRegionListIds ?? []), ...(rules.regionRules ?? []).flatMap(row => row.listIds ?? [])];
}

export const usesAutomaticNumbers = rules => rules && rules.mode !== 'fixed' && rules.mode !== 'trunk';
export const usesDirectNumbers = rules => usesAutomaticNumbers(rules) &&
  (rules.scope === 'selected' || (rules.scope === 'regions' && rules.regionSource === 'phones'));

export function configuredPhones(rules) {
  if (rules.scope === 'selected') return rules.allowedPhones ?? [];
  return [...(rules.otherRegionPhones ?? []), ...rules.regionRules.flatMap(row => row.phones ?? [])];
}

export function withoutExcludedPhones(phones, excludedPhones = []) {
  const excluded = new Set(excludedPhones.map(outgoingPhoneKey));
  return phones.filter(phone => phone && !excluded.has(outgoingPhoneKey(phone)));
}

export function automaticPhones(rules, lists, companyPhones) {
  if (!usesAutomaticNumbers(rules)) return [];
  if (rules.scope === 'all') {
    return withoutExcludedPhones([...companyPhones, ...(rules.mode === 'random' ? [] : [rules.defaultPhone])], rules.excludedPhones);
  }
  if (usesDirectNumbers(rules)) return configuredPhones(rules);
  const ids = new Set(outgoingListIds(rules));
  return lists.filter(list => ids.has(list.id)).flatMap(list => list.phones);
}

export function companyOutgoingPhones(defaults, directory = globalThis.virtualPbxDirectory) {
  return uniquePhones([...defaults, ...(directory?.readNumbers() ?? []).map(row => row.number)]);
}

export function uniquePhones(phones) {
  return [...new Map(phones.filter(Boolean).map(phone => [outgoingPhoneKey(phone), phone])).values()];
}

export function applyNumberEdit(phones, edit) {
  if (edit.action === 'add') return uniquePhones([...phones, ...edit.phones]);
  if (edit.action === 'exclude') return phones.filter(phone => outgoingPhoneKey(phone) !== outgoingPhoneKey(edit.source));
  const replacements = new Map(edit.replacements.map(({source, phone}) => [outgoingPhoneKey(source), phone]));
  return uniquePhones(phones.map(phone => replacements.get(outgoingPhoneKey(phone)) ?? phone));
}
