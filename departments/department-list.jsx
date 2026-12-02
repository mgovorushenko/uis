import React, {useEffect, useState} from 'react';
import {Alert, Button, Icon, List, Modal, Select, Tab, Table, Tabs, TextField} from '@comagic/ui';
import {Hint as Tooltip, formatHint} from './form-controls.jsx';

const tabs = [
  {kind: 'company', title: 'Отделы', empty: 'Отдел — команда сотрудников с общими правилами приёма звонков, графиком и отчётностью'},
  {kind: 'group', title: 'Группы', empty: 'Объединяйте номера сотрудников и внешних АТС в группы, чтобы использовать их в сценариях обработки звонков'},
];
const collator = new Intl.Collator('ru', {numeric: true, sensitivity: 'base'});
const addIcon = <Icon component="Add20"/>;
const downloadLabel = 'Скачать список отделов с сотрудниками и их номерами';

export function DirectoryRowActions({name, onEdit, onDelete}) {
  return <div className="department-row-actions">
    {onEdit && <button type="button" className="department-table-action" title="Редактировать" aria-label={`Редактировать ${name}`} onClick={onEdit}>
      <Icon component="Settings20"/>
    </button>}
    <button type="button" className="department-table-action" title="Удалить" aria-label={`Удалить ${name}`} onClick={onDelete}>
      <Icon component="Delete20"/>
    </button>
  </div>;
}

function csvCell(value) {
  const text = String(value ?? '');
  const safe = /^[\t\r\n=+@-]/.test(text.trimStart()) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function downloadDepartments(rows, employeeById) {
  const data = [
    ['Отдел', 'Внутренний номер отдела', 'Сотрудник', 'Внутренний номер сотрудника', 'Телефон'],
    ...rows.flatMap(row => {
      const members = row.members.map(id => employeeById.get(id)).filter(Boolean);
      return members.length
        ? members.map(employee => [row.name, row.extension, employee.name, employee.number, employee.phone])
        : [[row.name, row.extension, '', '', '']];
    }),
  ];
  const url = URL.createObjectURL(new Blob(['\uFEFF', data.map(row => row.map(csvCell).join(';')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Отделы.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ListSelect({label, value, options, onChange, required = false, multiple = false}) {
  return (
    <Select
      width={required ? '100%' : 260} size={required ? 'medium' : 'extrasmall'}
      placeholder={label} label={required ? label : undefined} required={required}
      mode={multiple ? 'multiple' : undefined} search={multiple}
      value={value || undefined} onChange={selection => onChange(selection ?? (multiple ? [] : ''))} clearable={!required}
    >
      {options.map(({id, name}) => <List.Option key={id} value={id}>{name}</List.Option>)}
    </Select>
  );
}

export function UsageLinks({references}) {
  if (!references.length) return '—';
  const links = () => references.map((scenario, index) => (
    <React.Fragment key={scenario.id}>
      {index > 0 && ', '}<a href={scenario.href}>{scenario.name}</a>
    </React.Fragment>
  ));
  return (
    <Tooltip className="department-scenario-tooltip" placement="bottom" maxWidth={252} text={links()}>
      <div className="department-cell-ellipsis department-scenario-links">{links()}</div>
    </Tooltip>
  );
}

function DeleteDepartmentDialog({department, departments, references, onCancel, onConfirm}) {
  const [replacementId, setReplacementId] = useState('');
  const group = department.kind === 'group';
  const usedBy = group ? [] : references.get(department.name) ?? [];
  const alternatives = departments.filter(item => item.id !== department.id);
  const replacement = alternatives.find(item => item.id === replacementId);

  return (
    <Modal
      visible title={group?'Удаление группы':'Удаление отдела'} width={420}
      onCancel={onCancel} onOk={() => onConfirm(department, replacement)}
      okText="Удалить" cancelText="Отменить"
      okButtonProps={{theme: 'error', size: 'medium', disabled: usedBy.length > 0 && !replacement}}
      cancelButtonProps={{size: 'medium'}}
    >
      {usedBy.length ? (
        <div className="department-delete-body">
          <Alert type="error" withIcon title={formatHint('Отдел используется в настройках')}
            description={usedBy.map(scenario => scenario.name).join(', ')}/>
          <p>Выберите другой отдел для настроек, указанных выше.</p>
          <ListSelect label="Отдел" value={replacementId} options={alternatives} onChange={setReplacementId} required/>
        </div>
      ) : <p className="department-delete-copy">Вы точно хотите удалить <strong>{department.name}</strong>?</p>}
    </Modal>
  );
}

export default function DepartmentList({
  tab, onTabChange, departments, employees, references, onAdd, onEdit, onDelete, storageError,
}) {
  const [query, setQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [employeeIds, setEmployeeIds] = useState([]);
  const [managerId, setManagerId] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [deletingId, setDeletingId] = useState('');

  const activeTab = tabs[tab];
  const company = activeTab.kind === 'company';
  const group = activeTab.kind === 'group';
  const addLabel = group?'Создать группу':'Добавить отдел';
  const employeeById = new Map(employees.map(employee => [employee.id, employee]));
  const departmentsInTab = departments.filter(department => (department.kind ?? 'company') === activeTab.kind);
  const filterText = query.trim().toLocaleLowerCase('ru');
  const filterDigits = /^[+\d\s()-]+$/.test(filterText) ? filterText.replace(/\D/g, '') : '';
  const filtered = departmentsInTab.filter(department =>
    (department.name.toLocaleLowerCase('ru').includes(filterText) || String(department.extension ?? '').includes(filterText) ||
      (group && department.numberRecipients.some(({number}) =>
        number.toLowerCase().includes(filterText) || (filterDigits && number.replace(/\D/g, '').includes(filterDigits))))) &&
    (!employeeIds.length || employeeIds.some(id => department.members.includes(id))) && (!managerId || department.manager === managerId)
  );
  if (sortOrder) {
    filtered.sort((a, b) => (sortOrder === 'asc' ? 1 : -1) * collator.compare(a.name, b.name));
  }
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const deleteRow = departmentsInTab.find(row => row.id === deletingId);

  useEffect(() => {
    if (page !== currentPage) setPage(currentPage);
  }, [page, currentPage]);

  function changeTab(index) {
    onTabChange(index);
    setQuery('');
    setEmployeeIds([]);
    setManagerId('');
    setPage(1);
  }

  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  function confirmDeletion(department, replacement) {
    if (onDelete(department, replacement)) setDeletingId('');
  }

  const columns = [
    {
      title: 'Название', key: 'name', dataIndex: 'name', sorter: true, sortOrder,
      render: (name, row) => {
        const emptyHint = company
          ? !row.members?.length && 'Добавьте сотрудников в отдел'
          : !row.numberRecipients?.length && 'Добавьте номера в группу';
        return <div className="department-cell-name">
          <button type="button" className="department-name-button department-cell-ellipsis" onClick={() => onEdit(row)} title={name}>{name}</button>
          {emptyHint && <Tooltip text={emptyHint}>
            <button type="button" className="department-table-action" aria-label={`${emptyHint} «${name}»`} onClick={() => onEdit(row)}>
              <Icon component="AttentionFilled20" type="warning"/>
            </button>
          </Tooltip>}
        </div>;
      },
    },
    {
      title: 'Внутренний номер', key: 'extension', dataIndex: 'extension', width: 120,
      render: value => value || '—',
    },
    {
      title: 'Где участвует', key: 'scenarios',
      render: (_, row) => <UsageLinks references={group ? [] : (references.get(row.name) ?? [])}/>,
    },
    ...(group ? [{
      title: 'Номера', key: 'numbers', dataIndex: 'numberRecipients',
      render: recipients => {
        const numbers = recipients.map(row=>row.number).join(', ');
        return numbers ? <Tooltip text={numbers}>
          <div className="department-cell-ellipsis">{numbers}</div>
        </Tooltip> : '—';
      },
    }] : [{
      title: 'Сотрудники', key: 'members', dataIndex: 'members',
      render: ids => {
        const names = ids.map(id => employeeById.get(id)).filter(Boolean)
          .map(({name, external}) => external ? `${name} (${external})` : name).join(', ');
        return names ? (
          <Tooltip text={names}>
            <div className="department-cell-ellipsis">{names}</div>
          </Tooltip>
        ) : '—';
      },
    }]),
    ...(!group ? [{
      title: 'Руководитель', key: 'manager', dataIndex: 'manager',
      render: id => {
        const name = employeeById.get(id)?.name;
        return <div className="department-cell-ellipsis" title={name}>{name || '—'}</div>;
      },
    }] : []),
    {
      title: 'Порядок дозвона', key: 'mode', dataIndex: 'mode', width: 152,
      render: value => value || '—',
    },
    {
      key: 'actions', width: 72, fixed: 'right',
      onHeaderCell: () => ({'aria-label': 'Действия'}),
      render: (_, row) => <DirectoryRowActions name={row.name} onEdit={() => onEdit(row)} onDelete={() => setDeletingId(row.id)}/>,
    },
  ];

  return (
    <>
      <header className="department-list-title">
        <h1>Отделы и группы</h1>
        {company && <Tooltip text={downloadLabel} placement="left" maxWidth={234}>
          <Button round size="extrasmall" theme="secondary" className="department-download"
            disabled={!departmentsInTab.length}
            onClick={() => downloadDepartments(departmentsInTab, employeeById)}>
            <Icon component="Download16"/>
            <span className="department-visually-hidden">{downloadLabel}</span>
          </Button>
        </Tooltip>}
      </header>
      <Tabs className="department-tabs" current={tab} onChange={changeTab} contentPadding={false}>
        {tabs.map(item => <Tab key={item.kind} title={item.title}/>)}
      </Tabs>
      {storageError}
      {!departmentsInTab.length ? (
        <div className={`department-list-empty${group?' department-group-empty':''}`}>
          <img src={group?'./assets/end-users-200.png':'./assets/employee-group-200.svg'} width="200" height="200" alt=""/>
          <p>{activeTab.empty}</p>
          <Button prefix={addIcon} onClick={onAdd}>{addLabel}</Button>
        </div>
      ) : (
        <>
          <div className="department-list-toolbar">
            <div className="department-search">
              <TextField id="department-list-search" placeholder="Найти" width="100%" clearable
                prefix={<img width="20" height="20" src="../assets/icons/search_20.svg" alt=""/>}
                value={query} onChange={event => updateFilter(setQuery, event.target.value)}
                onClear={() => updateFilter(setQuery, '')}/>
              {!group&&<Button round theme="secondary" isActive={filtersOpen}
                onClick={() => setFiltersOpen(open => !open)}>
                <Icon component="Filter20"/>
                <span className="department-visually-hidden">Фильтры</span>
              </Button>}
            </div>
            <Button prefix={addIcon} onClick={onAdd}>{addLabel}</Button>
          </div>
          {!group&&<div className="department-list-filters" id="department-list-filters" hidden={!filtersOpen}>
            <ListSelect label="Сотрудники" multiple value={employeeIds} options={employees}
              onChange={ids => updateFilter(setEmployeeIds, ids)}/>
            <ListSelect label="Руководитель" value={managerId} options={employees} onChange={id => updateFilter(setManagerId, id)}/>
          </div>}
          <div className="department-list-card" role="region" aria-label={activeTab.title}>
            <Table
              data={visible} columns={columns} rowKey="id" isBgWhite isFixedRowHeight noData="Нет данных"
              onSortChange={(_, order) => {setSortOrder(order); setPage(1);}}
              paginationConfig={{current: currentPage, pageSize, total: filtered.length}}
              onPaginationChange={(nextPage, nextSize) => {setPage(nextPage); setPageSize(nextSize);}}
            />
          </div>
        </>
      )}
      {deleteRow && <DeleteDepartmentDialog department={deleteRow} departments={departmentsInTab}
        references={references} onCancel={() => setDeletingId('')} onConfirm={confirmDeletion}/>}
    </>
  );
}
