import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Alert, Button, Checkbox, Icon, List, Modal, Select, Tab, Table, Tabs, TextField, notification} from '@comagic/ui';
import {Hint as Tooltip, OverflowText, formatHint} from './form-controls.jsx';
import {groupNumberOwner, pbxNumberOwners} from './external-pbx-data.js';

const tabs = [
  {kind: 'company', title: 'Отделы', empty: 'Отдел — команда сотрудников с общими правилами приёма звонков, графиком и отчётностью'},
  {kind: 'group', title: 'Группы', empty: 'Объединяйте номера сотрудников и внешних АТС в группы, чтобы использовать их в сценариях обработки звонков'},
];
const collator = new Intl.Collator('ru', {numeric: true, sensitivity: 'base'});
const addIcon = <Icon component="Add20"/>;
const downloadLabel = 'Скачать список отделов с сотрудниками и их номерами';

export function DirectoryRowActions({name, onEdit, onDelete, t = String}) {
  return <div className="department-row-actions">
    {onEdit && <button type="button" className="department-table-action" title={t('Редактировать')} aria-label={`${t('Редактировать')} ${name}`} onClick={onEdit}>
      <Icon component="Settings20"/>
    </button>}
    <button type="button" className="department-table-action" title={t('Удалить')} aria-label={`${t('Удалить')} ${name}`} onClick={onDelete}>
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

export function ListSelect({label, placeholder = label, value, options, onChange, required = false, multiple = false}) {
  return (
    <Select
      width={required ? '100%' : 260} size={required ? 'medium' : 'extrasmall'}
      placeholder={placeholder} label={required ? label : undefined} required={required}
      mode={multiple ? 'multiple' : undefined} search={multiple}
      value={value || undefined} onChange={selection => onChange(selection ?? (multiple ? [] : ''))} clearable={!required}
    >
      {options.map(({id, name}) => <List.Option key={id} value={id}>{name}</List.Option>)}
    </Select>
  );
}

export function DirectoryFilterButton({id, open, active = false, onClick}) {
  return <Button round theme="secondary" isActive={open || active} aria-label="Фильтры"
    aria-controls={id} aria-expanded={open} onClick={onClick}>
    <Icon component="Filter20"/>
    <span className="department-visually-hidden">Фильтры</span>
  </Button>;
}

export function directorySelectionColumn(rows, selected, setSelected, getName = row => row.name, t = String) {
  function toggleSelection(ids, checked) {
    const changed = new Set(ids);
    setSelected(current => checked ? [...new Set([...current, ...ids])] : current.filter(id => !changed.has(id)));
  }

  const visibleIds = rows.map(row => row.id);
  const checkedCount = visibleIds.filter(id => selected.includes(id)).length;
  return {
      key: 'selection', width: 44, align: 'center',
      title: <Checkbox checked={visibleIds.length > 0 && checkedCount === visibleIds.length} disabled={!visibleIds.length}
        indeterminate={checkedCount > 0 && checkedCount < visibleIds.length}
        label={<span><span className="department-visually-hidden">{t('Выбрать все записи на странице')}</span></span>}
        onChange={event => toggleSelection(visibleIds, event.target.checked)}/>,
      render: (_, row) => <Checkbox checked={selected.includes(row.id)}
        label={<span><span className="department-visually-hidden">{`${t('Выбрать')} ${getName(row)}`}</span></span>}
        onChange={event => toggleSelection([row.id], event.target.checked)}/>,
  };
}

export function DirectoryOptionSettings({label, href, onClick}) {
  const Element = href ? 'a' : 'button';
  return <Element {...(href ? {href} : {type: 'button'})} className="directory-option-settings"
    aria-label={label} title="Настроить" onClick={onClick}><Icon component="Settings20"/></Element>;
}

export function DirectoryOptionCreate({children, onClick}) {
  return <button type="button" className="directory-option-create" onClick={onClick}>
    <Icon component="Add20"/>{children}
  </button>;
}

export function notifyBulkSuccess(title) {
  notification.success({title, placement: 'topRight'});
}

export function DirectoryBulkBar({count, children, fixedHeader = false, t = String}) {
  const anchor = useRef(null);
  const [placement, setPlacement] = useState(null);
  useLayoutEffect(() => {
    const host = anchor.current.parentElement;
    const header = host.querySelector('.cmgui-table-header-container');
    const [checkbox, ...covered] = header?.querySelectorAll('thead tr:first-child > th') ?? [];
    if (!checkbox) return;

    const measure = () => {
      const checkboxWidth = checkbox.getBoundingClientRect().width;
      if (!fixedHeader) {
        setPlacement({target: header, style: {insetInlineStart: checkboxWidth}});
        return;
      }
      const bounds = header.getBoundingClientRect();
      const container = host.getBoundingClientRect();
      setPlacement({target: host, style: {
        insetInlineStart: bounds.left - container.left + checkboxWidth - host.clientLeft,
        insetBlockStart: bounds.top - container.top - host.clientTop,
        insetBlockEnd: 'auto', height: bounds.height,
      }});
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(checkbox);
    if (fixedHeader) {
      observer.observe(header);
      observer.observe(host);
    }
    const interactive = covered.filter(cell => !cell.inert);
    for (const cell of interactive) cell.inert = true;
    return () => {
      observer.disconnect();
      for (const cell of interactive) cell.inert = false;
    };
  }, [fixedHeader]);

  return <>
    <span hidden ref={anchor}/>
    {placement && createPortal(
      <div className="directory-bulk-bar" role="group" aria-label={t('Действия с выбранными')}
        style={placement.style}>
        <span>{t('Выбрано')}: {count}</span>
        <div className="directory-bulk-buttons">{children}</div>
      </div>, placement.target)}
  </>;
}

export function UsageLinks({references}) {
  if (!references.length) return '—';
  const links = () => references.map((scenario, index) => (
    <React.Fragment key={scenario.id}>
      {index > 0 && ', '}{scenario.href ? <a href={scenario.href}>{scenario.name}</a> : scenario.name}
    </React.Fragment>
  ));
  return (
    <Tooltip className="department-scenario-tooltip" placement="bottom" maxWidth={252} text={links()}>
      <div className="department-cell-ellipsis department-scenario-links">{links()}</div>
    </Tooltip>
  );
}

function DeleteDepartmentDialog({rows, departments, references, onCancel, onConfirm}) {
  const [replacements, setReplacements] = useState({});
  const group = rows[0].kind === 'group';
  const affected = rows.filter(row => references.get(row.id)?.length);
  const removing = new Set(rows.map(row => row.id));
  const alternatives = departments.filter(item => !removing.has(item.id));
  const noun = group ? 'групп' : 'отделов';
  const title = rows.length > 1 ? `Удаление ${noun}` : group ? 'Удаление группы' : 'Удаление отдела';
  const entities = rows.map(row => row.name).join(', ');

  return (
    <Modal visible title={title} width={380} className="directory-delete-dialog"
      onCancel={onCancel} onOk={() => onConfirm(rows, replacements)} okText="Удалить" cancelText="Отменить"
      okButtonProps={{theme: 'error', size: 'medium', disabled: affected.some(row => !replacements[row.id])}}
      cancelButtonProps={{size: 'medium'}}>
      {affected.length ? (
        <div className="department-delete-body">
          {affected.map(row => <div key={row.id} className="department-delete-body">
            <Alert type="error" withIcon width="100%" description={formatHint(
              `«${row.name}» используется в настройках: ${references.get(row.id).map(item => item.name).join(', ')}`)}/>
            <p>{formatHint(group ? 'Выберите группу для замены в этих настройках.' : 'Выберите отдел для замены в этих настройках.')}</p>
            <ListSelect label={group ? 'Новая группа' : 'Новый отдел'} value={replacements[row.id]}
              options={alternatives} onChange={value => setReplacements(previous => ({...previous, [row.id]: value}))} required/>
          </div>)}
          {!alternatives.length && <p>{formatHint(group ? 'Для замены нужна другая группа.' : 'Для замены нужен другой отдел.')}</p>}
        </div>
      ) : <p className="department-delete-copy">Вы точно хотите удалить <strong>{entities}</strong>?</p>}
    </Modal>
  );
}

function AssignManagerDialog({rows, managers, onCancel, onConfirm}) {
  const [manager, setManager] = useState('');
  return <Modal visible title="Назначение руководителя" width={380}
    onCancel={onCancel} onOk={() => onConfirm(rows.map(row => row.id), manager)}
    okText="Назначить" cancelText="Отменить" okButtonProps={{disabled: !manager, size: 'medium'}} cancelButtonProps={{size: 'medium'}}>
    <div className="department-delete-body">
      <p>{formatHint('Выберите руководителя для отделов: ' + rows.map(row => row.name).join(', '))}</p>
      <ListSelect label="Руководитель" placeholder="Выберите руководителя" required options={managers} value={manager} onChange={setManager}/>
    </div>
  </Modal>;
}

export default function DepartmentList({
  tab, onTabChange, departments, employees, references, onAdd, onEdit, onDelete, onAssignManager, managers, storageError,
}) {
  const [query, setQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [employeeIds, setEmployeeIds] = useState([]);
  const [managerId, setManagerId] = useState('');
  const [numberFilter, setNumberFilter] = useState([]);
  const [sort, setSort] = useState({key: 'name', order: 'asc'});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selected, setSelected] = useState([]);
  const [deletion, setDeletion] = useState(null);
  const deletingIds = deletion?.ids ?? [];
  const [assigning, setAssigning] = useState(false);

  const activeTab = tabs[tab];
  const company = activeTab.kind === 'company';
  const group = activeTab.kind === 'group';
  const addLabel = group?'Создать группу':'Добавить отдел';
  const employeeById = new Map(employees.map(employee => [employee.id, employee]));
  const departmentsInTab = departments.filter(department => (department.kind ?? 'company') === activeTab.kind);
  const numberOwners = group ? pbxNumberOwners() : new Map();
  const numberOptions = group
    ? [...new Set(departmentsInTab.flatMap(row => row.numberRecipients.map(item => item.number)))]
      .sort(collator.compare).map(number => ({id: number, name: number}))
    : [];
  const filterText = query.trim().toLocaleLowerCase('ru');
  const filterDigits = /^[+\d\s()-]+$/.test(filterText) ? filterText.replace(/\D/g, '') : '';
  const filtered = departmentsInTab.filter(department =>
    (department.name.toLocaleLowerCase('ru').includes(filterText) || String(department.extension ?? '').includes(filterText) ||
      (group && department.numberRecipients.some(({number}) =>
        number.toLowerCase().includes(filterText) || (filterDigits && number.replace(/\D/g, '').includes(filterDigits))))) &&
    (!group || !numberFilter.length || department.numberRecipients.some(row => numberFilter.includes(row.number))) &&
    (!employeeIds.length || employeeIds.some(id => department.members.includes(id))) && (!managerId || department.manager === managerId)
  );
  const sortValue = row => sort.key === 'numbers' ? row.numberRecipients?.map(item => item.number).join(', ')
    : sort.key === 'manager' ? employeeById.get(row.manager)?.name : row[sort.key];
  if (sort.order) {
    filtered.sort((a, b) => (sort.order === 'asc' ? 1 : -1) * collator.compare(sortValue(a) ?? '', sortValue(b) ?? ''));
  }
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const deleteRows = departmentsInTab.filter(row => deletingIds.includes(row.id));
  const selectedRows = departmentsInTab.filter(row => selected.includes(row.id));

  useEffect(() => {
    if (page !== currentPage) setPage(currentPage);
  }, [page, currentPage]);

  function changeTab(index) {
    onTabChange(index);
    setQuery('');
    setFiltersOpen(false);
    setEmployeeIds([]);
    setManagerId('');
    setNumberFilter([]);
    setSort({key: 'name', order: 'asc'});
    setSelected([]);
    setPage(1);
  }

  function updateFilter(setter, value) {
    setter(value);
    setSelected([]);
    setPage(1);
  }

  function confirmDeletion(rows, replacements) {
    if (!onDelete(rows, replacements, deletion.bulk)) return;
    setSelected(current => deletion.bulk ? [] : current.filter(id => !deletingIds.includes(id)));
    setDeletion(null);
  }


  const columns = [
    directorySelectionColumn(visible, selected, setSelected),
    {
      title: 'Название', key: 'name', dataIndex: 'name', sorter: true,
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
      title: 'Внутренний номер', key: 'extension', dataIndex: 'extension', width: 138, sorter: true,
      render: value => value || '—',
    },
    {
      title: 'Где участвует', key: 'scenarios',
      render: (_, row) => <UsageLinks references={references.get(row.id) ?? []}/>,
    },
    ...(group ? [{
      title: 'Номера', key: 'numbers', dataIndex: 'numberRecipients', sorter: true,
      render: recipients => {
        const numbers = recipients.map(row => ({...row, owner: groupNumberOwner(row, employeeById, numberOwners)}));
        if (!numbers.length) return '—';
        return <OverflowText text={numbers.map(row => row.owner ? `${row.number} (${row.owner})` : row.number).join(', ')}>
          {numbers.map((row, index) => <React.Fragment key={row.id}>
            {index > 0 && ', '}{row.number}{row.owner && <span className="directory-number-owner"> ({row.owner})</span>}
          </React.Fragment>)}
        </OverflowText>;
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
      title: 'Руководитель', key: 'manager', dataIndex: 'manager', sorter: true,
      render: id => {
        const name = employeeById.get(id)?.name;
        return <div className="department-cell-ellipsis" title={name}>{name || '—'}</div>;
      },
    }] : []),
    {
      title: 'Порядок дозвона', key: 'mode', dataIndex: 'mode', width: 220, sorter: true,
      render: value => value || '—',
    },
    {
      key: 'actions', width: 72, fixed: 'right',
      onHeaderCell: () => ({'aria-label': 'Действия'}),
      render: (_, row) => <DirectoryRowActions name={row.name} onEdit={() => onEdit(row)} onDelete={() => setDeletion({ids: [row.id], bulk: false})}/>,
    },
  ].map(column => ({...column, sortOrder: sort.key === column.key && sort.order}));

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
              <DirectoryFilterButton id="department-list-filters" open={filtersOpen}
                active={Boolean(employeeIds.length || managerId || numberFilter.length)}
                onClick={() => setFiltersOpen(open => !open)}/>
            </div>
            <Button prefix={addIcon} onClick={onAdd}>{addLabel}</Button>
          </div>
          <div className="department-list-filters" id="department-list-filters" hidden={!filtersOpen}>
            {group ? <ListSelect label="Номера" multiple value={numberFilter} options={numberOptions}
              onChange={value => updateFilter(setNumberFilter, value)}/> : <>
              <ListSelect label="Сотрудники" multiple value={employeeIds} options={employees}
                onChange={ids => updateFilter(setEmployeeIds, ids)}/>
              <ListSelect label="Руководитель" value={managerId} options={employees} onChange={id => updateFilter(setManagerId, id)}/>
            </>}
          </div>
          <div className="department-list-card" role="region" aria-label={activeTab.title}>
            {!!selectedRows.length && <DirectoryBulkBar count={selectedRows.length}>
              {company && <Button theme="secondary" type="outline" size="extrasmall"
                onClick={() => setAssigning(true)}>Назначить руководителя</Button>}
              <Button theme="error" type="outline" size="extrasmall" prefix={<Icon component="Delete16"/>}
                onClick={() => setDeletion({ids: selectedRows.map(row => row.id), bulk: true})}>Удалить выбранные</Button>
            </DirectoryBulkBar>}
            <Table
              data={visible} columns={columns} rowKey="id" isBgWhite isFixedRowHeight noData="Нет данных"
              onSortChange={(column, order) => {setSort({key: column.key, order}); setPage(1);}}
              paginationConfig={{current: currentPage, pageSize, total: filtered.length}}
              onPaginationChange={(nextPage, nextSize) => {setPage(nextPage); setPageSize(nextSize);}}
            />
          </div>
        </>
      )}
      {!!deleteRows.length && <DeleteDepartmentDialog rows={deleteRows} departments={departmentsInTab}
        references={references} onCancel={() => setDeletion(null)} onConfirm={confirmDeletion}/>}
      {assigning && <AssignManagerDialog rows={selectedRows} managers={managers} onCancel={() => setAssigning(false)}
        onConfirm={(ids, manager) => {if (onAssignManager(ids, manager)) {setAssigning(false); setSelected([]);}}}/>}
    </>
  );
}
