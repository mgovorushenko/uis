import React, {useState} from 'react';
import {Tab, Table, Tabs, TextField} from '@comagic/ui';
import {formatHint} from './form-controls.jsx';
import {externalPbxEmployees} from './external-pbx-data.js';
import {externalDirectoryReferences} from './external-directory-references.js';
import {PbxStatus} from './external-directory-controls.jsx';
import {UsageLinks} from './department-list.jsx';
import './external-employees.css';

const columns = [
  {title: <span className="pbx-visually-hidden">Статус</span>, key: 'status', dataIndex: 'status', width: 44,
    render: (status, row) => <PbxStatus status={status} employee uisPbxName={row.pbxId ? undefined : row.pbx}/>},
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
  const empty = new URLSearchParams(window.location.search).get('empty') === '1';
  const [employees] = useState(() => externalPbxEmployees());
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const search = query.trim().toLocaleLowerCase('ru');
  const filtered = employees.filter(({description, extension, pbx}) =>
    [description, extension, pbx].some(value => value.toLocaleLowerCase('ru').includes(search)));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const references = externalDirectoryReferences(employees);
  const tableColumns = [...columns,
    {title: 'Где участвует', key: 'usage', width: '28%',
      render: (_, row) => <UsageLinks references={references.get(row.id) ?? []}/>},
  ];

  function updateSearch(value) {
    setQuery(value);
    setPage(1);
  }

  return <>
    <prototype-rail/>
    <main className="department-page department-list-page employees-page">
      <header><h1>Сотрудники</h1></header>
      <Tabs className="department-tabs" current={1} contentPadding={false}>
        <Tab title="Сотрудники компании" disabled/>
        <Tab title="Внешние сотрудники"/>
      </Tabs>
      {empty || !employees.length ? <EmptyEmployees/> : <>
        <div className="employees-search">
          <TextField id="external-employee-search" placeholder="Найти сотрудника" width="100%"
            prefix={<img width="20" height="20" src="../assets/icons/search_20.svg" alt=""/>} clearable
            value={query} onChange={event => updateSearch(event.target.value)} onClear={() => updateSearch('')}/>
        </div>
        <div className="employees-table" role="region" aria-label="Внешние сотрудники">
          <Table data={filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)} columns={tableColumns}
            rowKey="id" isBgWhite isFixedRowHeight noData="Ничего не найдено"
            paginationConfig={{current: currentPage, pageSize, total: filtered.length, showGoToPage: true}}
            onPaginationChange={(nextPage, nextSize) => {setPage(nextPage); setPageSize(nextSize);}}/>
        </div>
      </>}
    </main>
  </>;
}
