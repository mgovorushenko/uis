import {loadOutgoingNumberLists, outgoingListsKey} from './outgoing-number-lists-data.js';

const scenarioKey = 'incoming-call-scenarios-app-v1';
const specs = {
  department: {kind: 'callTransferDepartment', settings: 'callDepartment', field: 'departmentName', prefix: 'На отдел: '},
  group: {kind: 'transfer', settings: 'groupTransfer', field: 'groupName', prefix: 'На группу: '},
};
const recordType = row => row.kind === 'group' ? 'group' : 'department';

function scenarioTargets(scenario) {
  const targets = [];
  const {simpleSettings} = scenario;
  if (simpleSettings) {
    const routes = [simpleSettings.work, simpleSettings.off];
    for (const route of routes.filter(Boolean)) {
      if (specs[route.type]) targets.push({type: route.type, record: route, nameKey: 'targetName', idKey: 'target'});
      if (specs[route.outcome]) targets.push({type: route.outcome, record: route, nameKey: 'fallbackName', idKey: 'fallback'});
    }
  }
  for (const node of scenario.board?.nodes ?? []) {
    for (const [type, spec] of Object.entries(specs)) {
      const record = node.kind === spec.kind && node.settings?.[spec.settings];
      if (record) targets.push({type, record, nameKey: spec.field, node, spec});
    }
  }
  return targets;
}

function matchesTarget({type, record, idKey, nameKey}, row) {
  if (type !== recordType(row)) return false;
  return idKey && record[idKey] ? record[idKey] === row.id : record[nameKey] === row.name;
}

export function directoryReferences(storage, rows, {includeLists = true} = {}) {
  const references = new Map(rows.map(row => [row.id, []]));
  try {
    const scenarios = JSON.parse(storage.getItem(scenarioKey))?.scenarios ?? [];
    for (const scenario of scenarios) {
      const targets = scenarioTargets(scenario);
      const href = scenario.simpleSettings
        ? '../simple-call-scenario/?' + new URLSearchParams({scenario: scenario.id})
        : '../?' + new URLSearchParams({section: 'incoming-calls', scenario: scenario.id});
      for (const row of rows) {
        if (targets.some(target => matchesTarget(target, row))) references.get(row.id).push({
          id: 'scenario:' + scenario.id, name: scenario.name, href,
        });
      }
    }
  } catch {}
  if (includeLists) {
    for (const list of loadOutgoingNumberLists({storage})) {
      for (const id of new Set(list.departmentIds ?? [])) {
        if (references.has(id)) references.get(id).push({
          id: 'outgoing:' + list.id, name: list.name, href: '../outgoing-number-lists/#edit/' + encodeURIComponent(list.id),
        });
      }
    }
  }
  return references;
}

function updateBoardTarget(target, next, employees, changedId) {
  if (!target.node) return;
  if (!target.node.customTitle) target.node.title = target.spec.prefix + next.name;
  if (!changedId) return;
  if (target.type === 'group') {
    target.record.employees = (next.numberRecipients ?? []).map(row => ({
      name: row.owner ? `${row.number} (${row.owner})` : row.number,
      enabled: !next.disabledNumbers?.includes(row.id), timeout: Number(next.time) || 30,
    }));
    return;
  }
  const byId = new Map(employees.map(employee => [employee.id, employee]));
  const recipients = (next.members ?? []).map(id => byId.get(id)).filter(employee =>
    employee && (employee.external || employee.licenses.includes('ВАТС')) && !next.disabledMembers?.includes(employee.id));
  target.record.employees = recipients.map(employee => ({
    name: employee.name, number: employee.number || employee.phone || '—',
    order: employee.rule, enabled: true, timeout: employee.seconds,
  }));
  const count = recipients.length;
  const suffix = count % 100 >= 11 && count % 100 <= 14 ? 'сотрудников'
    : count % 10 === 1 ? 'сотрудник' : [2, 3, 4].includes(count % 10) ? 'сотрудника' : 'сотрудников';
  target.node.subtitle = `Участвуют ${count} ${suffix}`;
}

export function replaceDirectoryReferences(storage, replacements, employees) {
  if (!replacements.length) return;
  const scenarioRaw = storage.getItem(scenarioKey);
  const state = JSON.parse(scenarioRaw);
  let scenarioChanged = false;
  for (const scenario of state?.scenarios ?? []) {
    for (const target of scenarioTargets(scenario)) {
      const replacement = replacements.find(({old}) => matchesTarget(target, old));
      if (!replacement) continue;
      const {next, old} = replacement;
      target.record[target.nameKey] = next.name;
      if (target.idKey) target.record[target.idKey] = next.id;
      updateBoardTarget(target, next, employees, next.id !== old.id);
      scenarioChanged = true;
    }
  }

  const replacementsById = new Map(replacements.filter(({old, next}) => old.id !== next.id && recordType(old) === 'department')
    .map(({old, next}) => [old.id, next.id]));
  const listsRaw = storage.getItem(outgoingListsKey);
  let listsChanged = false;
  const lists = replacementsById.size ? loadOutgoingNumberLists({storage}).map(list => {
    if (!list.departmentIds?.some(id => replacementsById.has(id))) return list;
    listsChanged = true;
    return {...list, departmentIds: [...new Set(list.departmentIds.map(id => replacementsById.get(id) ?? id))]};
  }) : [];

  const writes = [];
  if (scenarioChanged) writes.push([scenarioKey, scenarioRaw, state]);
  if (listsChanged) writes.push([outgoingListsKey, listsRaw, lists]);
  const applied = [];
  const rollback = () => {
    for (const [key, value] of applied.reverse()) {
      if (value === null) storage.removeItem(key);
      else storage.setItem(key, value);
    }
  };
  try {
    for (const [key, previous, value] of writes) {
      storage.setItem(key, JSON.stringify(value));
      applied.push([key, previous]);
    }
  } catch (error) {
    rollback();
    throw error;
  }
  return rollback;
}

export function seedDirectoryReferences(storage, rows, readScenarios) {
  const state = readScenarios();
  if (state.directoryExamplesAdded) return;
  const department = rows.find(row => recordType(row) === 'department' && row.members?.length &&
    (row.id === 'demo-2' || row.name === 'Отдел продаж')) ??
    rows.find(row => recordType(row) === 'department' && row.members?.length);
  const support = rows.find(row => row.id !== department?.id && recordType(row) === 'department' && row.members?.length &&
    (row.id === 'demo-7' || row.name === 'Служба поддержки')) ??
    rows.find(row => row.id !== department?.id && recordType(row) === 'department' && row.members?.length);
  const group = rows.find(row => row.id === 'demo-pbx-incoming');
  const samples = [
    [department, 'Демо · Звонки в отдел', 'department'],
    [support, 'Демо · Звонки в поддержку', 'support'],
    [group, 'Демо · Звонки на группу номеров', 'group'],
  ].flatMap(([target, name, key]) => {
    if (!target) return [];
    const spec = specs[recordType(target)];
    return [{
      id: 'demo-directory-' + key, name, channels: [], settings: {}, processed: 0,
      createdAt: Date.now(), updatedAt: Date.now(),
      board: {
        nodes: [{id: 'incoming', kind: 'start', x: 40, y: 348},
          {id: 'transfer', kind: spec.kind, x: 460, y: 348, title: spec.prefix + target.name,
            operationType: target.kind === 'group' ? 'group-transfer' : undefined,
            settings: {[spec.settings]: {[spec.field]: target.name}}}],
        edges: [{id: 'incoming-transfer', source: 'incoming', target: 'transfer', outputKey: 'main', label: '', tone: 'plain'}],
        viewport: {x: 0, y: 0, k: 1},
      },
    }];
  });
  if (samples.length) storage.setItem(scenarioKey, JSON.stringify({
    ...state, directoryExamplesAdded: true,
    scenarios: [...state.scenarios, ...samples.filter(sample => !state.scenarios.some(item => item.id === sample.id))],
  }));
}
