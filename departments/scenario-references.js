const storageKey = 'incoming-call-scenarios-app-v1';

function departmentSettings(node) {
  return node.kind === 'callTransferDepartment' ? node.settings?.callDepartment : undefined;
}

export function departmentReferences(storage) {
  const references = new Map();
  try {
    const state = JSON.parse(storage.getItem(storageKey));
    for (const scenario of state?.scenarios ?? []) {
      const names = new Set(scenario.board?.nodes?.map(node => departmentSettings(node)?.departmentName));
      for (const name of names) {
        if (!name) continue;
        if (!references.has(name)) references.set(name, []);
        references.get(name).push({
          id: scenario.id,
          name: scenario.name,
          href: '../?' + new URLSearchParams({section: 'incoming-calls', scenario: scenario.id}),
        });
      }
    }
  } catch {
    // The scenario prototype can recover its own storage when opened.
  }
  return references;
}

export function replaceDepartmentReferences(storage, names, department, employees, replaceRecipients) {
  if (!department || !names.length) return;
  const original = storage.getItem(storageKey);
  const state = JSON.parse(original);
  if (!state) return;

  let changed = false;
  const byId = new Map(employees.map(employee => [employee.id, employee]));
  const recipients = department.members.map(id => byId.get(id)).filter(employee =>
    employee && (employee.external || employee.licenses.includes('ВАТС')) && !department.disabledMembers?.includes(employee.id)
  );
  for (const scenario of state.scenarios ?? []) {
    if (scenario.simpleSettings) {
      for (const route of [scenario.simpleSettings.work, scenario.simpleSettings.off]) {
        if (route?.type === 'department' && names.includes(route.targetName)) {
          route.target = department.id;
          route.targetName = department.name;
          changed = true;
        }
        if (route?.outcome === 'department' && names.includes(route.fallbackName)) {
          route.fallback = department.id;
          route.fallbackName = department.name;
          changed = true;
        }
      }
    }
    for (const node of scenario.board?.nodes ?? []) {
      const settings = departmentSettings(node);
      if (!names.includes(settings?.departmentName)) continue;
      settings.departmentName = department.name;
      if (replaceRecipients) settings.employees = recipients.map(employee => ({
        name: employee.name,
        number: employee.number || employee.phone || '—',
        order: employee.rule,
        enabled: true,
        timeout: employee.seconds,
      }));
      if (replaceRecipients) {
        const count = recipients.length;
        const suffix = count % 100 >= 11 && count % 100 <= 14 ? 'сотрудников'
          : count % 10 === 1 ? 'сотрудник' : [2, 3, 4].includes(count % 10) ? 'сотрудника' : 'сотрудников';
        node.subtitle = `Участвуют ${count} ${suffix}`;
      }
      if (!node.customTitle) node.title = 'На отдел: ' + department.name;
      changed = true;
    }
  }

  if (changed) {
    storage.setItem(storageKey, JSON.stringify(state));
    return () => storage.setItem(storageKey, original);
  }
}
