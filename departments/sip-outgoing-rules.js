import {applyNumberEdit, configuredPhones, otherRegions, outgoingPhoneKey, outgoingRegions, regionNames,
  uniquePhones, usesAutomaticNumbers, usesDirectNumbers, withoutExcludedPhones} from './outgoing-call-rules.js';

export const sipStorageKey = 'uis-prototype-sip-numbers-v1';
export const sipDirections = ['Входящая и исходящая', 'Только входящая'];
export const sipOutboundEnabled = row => row.direction === sipDirections[0];

export function readSavedSipRows(storage = localStorage) {
  try {
    const rows = JSON.parse(storage.getItem(sipStorageKey));
    if (Array.isArray(rows)) return rows;
  } catch {}
  return null;
}

export function migrateSipOutgoing(row) {
  if (row.outgoing) return row.outgoing;
  const mode = row.mode === 'fixed' ? 'fixed' : ({
    'Фиксированный для абонента': 'familiar',
    'Региональный фиксированный для абонента': 'familiarRegional',
    'Региональный случайный': 'randomRegional',
    'Случайный': 'random',
  })[row.rule] ?? 'familiar';
  const regionRules = row.substitution ? (row.regionRules ?? []).filter(rule => regionNames(rule).length && rule.phones?.length)
    .map(rule => ({id: rule.id, regions: regionNames(rule), phones: rule.phones, listIds: []})) : [];
  return {
    mode, scope: regionRules.length ? 'regions' : 'all',
    fixedPhone: row.outgoingPhone, defaultPhone: row.outgoingPhone, regionSource: 'phones',
    allowedPhones: [], numberListIds: [], regionRules, otherRegionListIds: [],
    otherRegionPhones: regionRules.length ? uniquePhones([row.outgoingPhone, ...regionRules.flatMap(rule => rule.phones)]) : [],
  };
}

export function editableSipTargets(rows, companyPhones = []) {
  return rows.flatMap(row => {
    if (!sipOutboundEnabled(row)) return [];
    const {outgoing} = row;
    if (usesDirectNumbers(outgoing)) return [{...row, phones: configuredPhones(outgoing)}];
    if (companyPhones.length && usesAutomaticNumbers(outgoing) && outgoing.scope === 'all') {
      return [{...row, phones: withoutExcludedPhones(companyPhones, outgoing.excludedPhones)}];
    }
    return [];
  });
}

export function excludeCompanyPhone(rules, source, replacementDefault = '') {
  const excludedPhones = uniquePhones([...(rules.excludedPhones ?? []), source]);
  const defaultPhone = outgoingPhoneKey(rules.defaultPhone) === outgoingPhoneKey(source) ? replacementDefault : rules.defaultPhone;
  return {...rules, excludedPhones, defaultPhone};
}

export function editSipRegions(rules, edit) {
  if (edit.action !== 'add') return {
    ...rules,
    otherRegionPhones: applyNumberEdit(rules.otherRegionPhones, edit),
    regionRules: rules.regionRules.map(row => ({...row, phones: applyNumberEdit(row.phones, edit)})),
  };

  const selected = new Set(edit.regions);
  const assigned = new Set(rules.regionRules.flatMap(row => row.regions));
  const leftover = outgoingRegions.filter(region => selected.has(region) && !assigned.has(region));
  const fallback = rules.otherRegionPhones;
  const applyFallback = selected.has(otherRegions);
  const regionRules = rules.regionRules.flatMap(row => {
    const included = row.regions.filter(region => selected.has(region));
    const phones = applyNumberEdit(row.phones, edit);
    if (!included.length || JSON.stringify(phones) === JSON.stringify(row.phones)) return [row];
    if (included.length === row.regions.length) return [{...row, phones}];
    return [
      {...row, regions: row.regions.filter(region => !selected.has(region))},
      {id: crypto.randomUUID(), regions: included, phones, listIds: row.listIds},
    ];
  });
  const added = applyNumberEdit(fallback, edit);
  if (leftover.length && !applyFallback && JSON.stringify(added) !== JSON.stringify(fallback)) {
    regionRules.push({id: crypto.randomUUID(), regions: leftover, phones: added, listIds: rules.otherRegionListIds});
  }
  return {...rules, regionRules, otherRegionPhones: applyFallback ? added : fallback};
}
