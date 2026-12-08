import React, {useState} from 'react';
import {Tab, Table, Tabs, TextField} from '@comagic/ui';
import {formatHint} from './form-controls.jsx';
import {externalPbxEmployees} from './external-pbx-data.js';
import {externalDirectoryReferences} from './external-directory-references.js';
import {PbxStatus} from './external-directory-controls.jsx';
import {DirectoryFilterButton, ListSelect, UsageLinks} from './department-list.jsx';
import {outgoingListDirectory} from './outgoing-number-lists-data.js';
import {sipDemoEmployees} from './sip-numbers-demo.js';
import './external-employees.css';

const collator = new Intl.Collator('ru', {numeric: true, sensitivity: 'base'});
const statusOptions = [
  {id: 'registered', name: 'Зарегистрирована'},
  {id: 'unregistered', name: 'Не зарегистрирована'},
];

const columns = [
  {title: <span className="pbx-visually-hidden">Статус</span>, key: 'status', dataIndex: 'status', width: 44,
    render: (status, row) => <PbxStatus status={status} pbxName={row.pbx}/>},
  {title: 'Сотрудник', key: 'description', dataIndex: 'description', width: '30%'},
  {title: <>Внутренний<br/>номер</>, key: 'extension', dataIndex: 'extension', width: 120},
  {title: 'Внешняя АТС', key: 'pbx', dataIndex: 'pbx', render: value => <span className="employees-pbx">{value}</span>},
];

function EmptyEmployees() {
  return <div className="employees-empty">
    <div className="employees-empty-art" aria-hidden="true">
      <img className="employees-art-lines" src="./assets/pbx-connections.svg" alt=""/>
      <img className="employees-art-current" src="./assets/current-uis-pbx.svg" alt=""/>
      <img className="employees-art-other" src="./assets/other-uis-pbx.svg" alt=""/>
    </div>
    <p>{formatHint('Здесь появятся сотрудники из других АТС UIS и сторонних АТС. Чтобы добавить сотрудников из сторонней АТС, укажите их внутренние номера при подключении.')}</p>
  </div>;
}

export default function ExternalEmployees() {
  const params = new URLSearchParams(location.search);
  const empty = params.get('empty') === '1';
  const employeeId = params.get('employee');
  const [employees] = useState(() => externalPbxEmployees());
  const [companyEmployee] = useState(() => employeeId
    ? [...outgoingListDirectory().companyEmployees, ...sipDemoEmployees].find(row => row.id === employeeId) : null);
  const [query, setQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pbxNames, setPbxNames] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [sort, setSort] = useState({key: 'description', order: 'asc'});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const search = query.trim().toLocaleLowerCase('ru');
  const references = externalDirectoryReferences(employees);
  const pbxOptions = [...new Set(employees.map(row => row.pbx))].sort(collator.compare).map(name => ({id: name, name}));
  const filtered = employees.filter(({id, description, extension, pbx, status}) =>
    (!employeeId || id === employeeId) &&
    (!pbxNames.length || pbxNames.includes(pbx)) && (!statuses.length || statuses.includes(status)) &&
    [description, extension, pbx].some(value => value.toLocaleLowerCase('ru').includes(search)));
  function sortValue(row) {
    if (sort.key === 'usage') return references.get(row.id)?.map(ref => ref.name).join(', ') ?? '';
    return row[sort.key] ?? '';
  }
  if (sort.order) filtered.sort((a, b) => (sort.order === 'asc' ? 1 : -1) * collator.compare(sortValue(a), sortValue(b)));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const tableColumns = [...columns,
    {title: 'Где участвует', key: 'usage', width: '28%',
      render: (_, row) => <UsageLinks references={references.get(row.id) ?? []}/>},
  ].map(column => ({...column, sorter: true, sortOrder: sort.key === column.key && sort.order}));

  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  return <>
    <prototype-rail/>
    <main className="department-page department-list-page employees-page">
      <header><h1>Сотрудники</h1></header>
      <Tabs className="department-tabs" current={companyEmployee ? 0 : 1} contentPadding={false}
        onChange={tab => {if (tab === 1 && companyEmployee) location.assign('./');}}>
        <Tab title="Сотрудники компании" disabled={!companyEmployee}/>
        <Tab title="Внешние сотрудники"/>
      </Tabs>
      {companyEmployee ? <div className="employees-table" role="region" aria-label="Сотрудник компании">
        <Table data={[companyEmployee]} columns={[
          {title: 'Сотрудник', key: 'name', dataIndex: 'name'},
          {title: 'Внутренний номер', key: 'number', dataIndex: 'number', render: value => value || '—'},
        ]} rowKey="id" isBgWhite isFixedRowHeight pagination={false}/>
      </div> : empty || !employees.length ? <EmptyEmployees/> : <>
        <div className="department-search employees-search">
          <TextField id="external-employee-search" placeholder="Найти сотрудника" width="100%"
            prefix={<img width="20" height="20" src="../assets/icons/search_20.svg" alt=""/>} clearable
            value={query} onChange={event => updateFilter(setQuery, event.target.value)} onClear={() => updateFilter(setQuery, '')}/>
          <DirectoryFilterButton id="external-employee-filters" open={filtersOpen} active={Boolean(pbxNames.length || statuses.length)}
            onClick={() => setFiltersOpen(open => !open)}/>
        </div>
        <div className="department-list-filters" id="external-employee-filters" hidden={!filtersOpen}>
          <ListSelect label="Внешняя АТС" multiple options={pbxOptions} value={pbxNames} onChange={value => updateFilter(setPbxNames, value)}/>
          <ListSelect label="Статус" multiple options={statusOptions} value={statuses} onChange={value => updateFilter(setStatuses, value)}/>
        </div>
        <div className="employees-table" role="region" aria-label="Внешние сотрудники">
          <Table data={filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)} columns={tableColumns}
            rowKey="id" isBgWhite isFixedRowHeight noData="Ничего не найдено"
            onSortChange={(column, order) => updateFilter(setSort, {key: column.key, order})}
            paginationConfig={{current: currentPage, pageSize, total: filtered.length, showGoToPage: true}}
            onPaginationChange={(nextPage, nextSize) => {setPage(nextPage); setPageSize(nextSize);}}/>
        </div>
      </>}
    </main>
  </>;
}
