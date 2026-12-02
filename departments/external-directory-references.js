import {departmentReferences} from './scenario-references.js';
import {demoDepartmentDirectory, departmentStorageKey, withDemoPbxGroups} from './department-defaults.js';

export function externalDirectoryReferences(employees, storage = localStorage) {
  let departments;
  try {
    const data = JSON.parse(storage.getItem(departmentStorageKey)) ?? {departments:demoDepartmentDirectory};
    departments = withDemoPbxGroups(data, storage).departments;
  } catch {}
  const scenarios = departmentReferences(storage);
  const references = new Map();

  for (const employee of employees) {
    const links = new Map();
    for (const department of Array.isArray(departments) ? departments : []) {
      const group = department.kind === 'group';
      const used = group ? department.numberRecipients?.some(row => row.id === employee.id || row.employeeId === employee.id ||
        row.id === `${employee.id}-4-${employee.extension}`) : department.members?.includes(employee.id);
      if (!used) continue;
      const id = `department:${department.id}`;
      links.set(id, {id, name: department.name, href: '../departments/#edit/' + encodeURIComponent(department.id)});
      if (group) continue;
      for (const scenario of scenarios.get(department.name) ?? []) {
        const key = `scenario:${scenario.id}`;
        links.set(key, {...scenario, id: key});
      }
    }
    references.set(employee.id, [...links.values()]);
  }
  return references;
}

export function mergeExternalReferences(employees, references) {
  return [...new Map(employees.flatMap(employee => (references.get(employee.id) ?? [])
    .map(reference => [reference.id, reference]))).values()];
}
