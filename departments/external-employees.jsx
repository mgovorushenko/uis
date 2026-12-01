import React, {useState} from 'react';
import {Tab, Table, Tabs, TextField} from '@comagic/ui';
import {formatHint} from './form-controls.jsx';
import {externalPbxEmployees} from './external-pbx-data.js';
import PrototypeSidebar from './prototype-sidebar.jsx';
import './external-employees.css';

const demoEmployees = ['1234', '2345', '3456', '', '', '3349', '6789'].map((extension, index) => ({
  id: index + 1,
  description: 'Текст из поля Описание',
  extension,
  pbx: 'Название АТС',
}));

const columns = [
  {title: 'Сотрудник', key: 'description', dataIndex: 'description', width: '44.12%'},
  {title: <>Внутренний<br/>номер</>, key: 'extension', dataIndex: 'extension', width: 120, render: value => value || '–'},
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
  const [employees] = useState(() => [...demoEmployees, ...externalPbxEmployees()]);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const search = query.trim().toLocaleLowerCase('ru');
  const filtered = employees.filter(({description, extension, pbx}) =>
    [description, extension, pbx].some(value => value.toLocaleLowerCase('ru').includes(search)));

  function updateSearch(value) {
    setQuery(value);
    setPage(1);
  }

  return <>
    <PrototypeSidebar highlightContacts={empty}/>
    <main className="department-page department-list-page employees-page">
      <header><h1>Сотрудники</h1></header>
      <Tabs className="department-tabs" current={1} contentPadding={false}>
        <Tab title="Сотрудники компании" disabled/>
        <Tab title="Внешние сотрудники"/>
      </Tabs>
      {empty ? <EmptyEmployees/> : <>
        <div className="employees-search">
          <TextField id="external-employee-search" placeholder="Найти сотрудника" width="100%"
            prefix={<img width="20" height="20" src="../assets/icons/search_20.svg" alt=""/>} clearable
            value={query} onChange={event => updateSearch(event.target.value)} onClear={() => updateSearch('')}/>
        </div>
        <div className="employees-table" role="region" aria-label="Внешние сотрудники">
          <Table data={filtered.slice((page - 1) * pageSize, page * pageSize)} columns={columns}
            rowKey="id" isBgWhite isFixedRowHeight noData="Ничего не найдено"
            paginationConfig={{current: page, pageSize, total: filtered.length, showGoToPage: true}}
            onPaginationChange={(nextPage, nextSize) => {setPage(nextPage); setPageSize(nextSize);}}/>
        </div>
      </>}
    </main>
  </>;
}
