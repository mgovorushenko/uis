import React, {Fragment, useEffect, useState} from 'react';
import {Button, Icon, Tab, Table, Tabs, Tag, TextField, Typography} from '@comagic/ui';
import {Choice, Hint, formatHint, ico} from './form-controls.jsx';
import {DirectoryBulkBar, DirectoryFilterButton, DirectoryRowActions, UsageLinks, directorySelectionColumn, notifyBulkSuccess} from './department-list.jsx';
import {ExternalDeleteDialog, PbxStatus} from './external-directory-controls.jsx';
import {externalDirectoryReferences, mergeExternalReferences} from './external-directory-references.js';
import ExternalPbxForm, {pbxIcon} from './external-pbx-form.jsx';
import {connectionMethods, loadPbx, makePbx, pbxDialTargets, pbxEmployees, pbxStorageKey, storePbx} from './external-pbx-data.js';
import './external-pbx.css';

const connectLabel = 'Подключить стороннюю АТС';
const createPage = /\/external-pbx\/create(?:\/index\.html|\/)?$/.test(location.pathname);
const createUrl = './create' + location.search;
const listUrl = './' + location.search;
const creationNoticeKey = 'uis-pbx-creation-notice';
const tagColors = ['color1', 'color2', 'color3'];
const localIcon = name => <img src={'./assets/' + name + '_20.svg'} alt=""/>;
const collator = new Intl.Collator('ru', {numeric: true, sensitivity: 'base'});
const visibleEmployees = row => row.method === 'SIP-URI' ? [] : row.employees;
const employeeLabel = ({description, number}) => description.trim() ? `${description.trim()} (${number})` : number;
const employeeListLabel = row => visibleEmployees(row).map(employeeLabel).join(', ');
const normalizeSearch = value => value.trim().toLocaleLowerCase('ru');
const pbxRecipients = row => [...pbxEmployees(row), ...pbxDialTargets(row)];

function takeCreationNotice() {
  if (createPage) return '';
  try {
    const message = sessionStorage.getItem(creationNoticeKey);
    sessionStorage.removeItem(creationNoticeKey);
    return message ?? '';
  } catch {
    return '';
  }
}

export default function ExternalPbx() {
  const [rows, setRows] = useState(loadPbx);
  const [form, setForm] = useState(() => createPage ? makePbx('demo-pbx-' + crypto.randomUUID().slice(0, 8))
    : rows.find(row => row.id === new URLSearchParams(location.search).get('pbx')) ?? null);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortOrder, setSortOrder] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selection, setSelection] = useState([]);
  const [deletion, setDeletion] = useState(null);
  const remove = deletion?.ids ?? [];
  const [toast, setToast] = useState(takeCreationNotice);
  const references = externalDirectoryReferences(rows.flatMap(pbxRecipients));
  const usedBy = row => mergeExternalReferences(pbxRecipients(row), references);
  const deleting = rows.filter(row => remove.includes(row.id));
  const affected = mergeExternalReferences(deleting.flatMap(pbxRecipients), references);

  useEffect(() => {
    function refresh(event) {
      if (!event.key || event.key === pbxStorageKey) setRows(loadPbx());
    }
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

  function changeFilter(setter, value) {
    setter(value);
    setSelection([]);
    setPage(1);
  }

  function openForm(row) {
    setToast('');
    setForm(row);
    window.scrollTo(0, 0);
  }

  function closeForm() {
    if (createPage) {
      location.replace(listUrl);
      return;
    }
    setForm(null);
    window.scrollTo(0, 0);
  }

  function persist(next, message = '') {
    try {
      storePbx(next);
      setRows(next);
      setToast(message);
      return true;
    } catch {
      setToast('Не удалось сохранить изменения');
      return false;
    }
  }

  function save(row) {
    const current = loadPbx();
    if (form.id) {
      const remaining = new Map(pbxRecipients(row).map(recipient => [recipient.id, recipient.extension ?? recipient.number]));
      const removed = pbxRecipients(form).filter(recipient => remaining.get(recipient.id) !== (recipient.extension ?? recipient.number));
      const usages = mergeExternalReferences(removed, externalDirectoryReferences(removed));
      if (usages.length) {
        setToast('Не удалось сохранить изменения. Сначала удалите связанные номера из настроек: ' + usages.map(item => item.name).join(', '));
        return;
      }
    }
    const next = form.id ? current.map(item => item.id === row.id ? row : item) : [...current, row];
    const message = form.id ? `Настройки «${row.name}» обновлены` : `Внешняя АТС «${row.name}» добавлена`;
    if (!persist(next, message)) return;
    if (createPage) {
      try { sessionStorage.setItem(creationNoticeKey, message); } catch {}
    }
    closeForm();
  }

  function deleteRows() {
    const employees = deleting.flatMap(pbxRecipients);
    if (mergeExternalReferences(employees, externalDirectoryReferences(employees)).length) return;
    const next = rows.filter(item => !remove.includes(item.id));
    const message = remove.length > 1 ? 'Связи со сторонними АТС удалены' : 'Связь со сторонней АТС удалена';
    if (!persist(next, deletion.bulk ? '' : message)) return;
    setSelection(current => deletion.bulk ? [] : current.filter(id => !remove.includes(id)));
    setDeletion(null);
    if (deletion.bulk) notifyBulkSuccess(message);
  }

  const search = normalizeSearch(query);
  const filtered = rows.filter(row => normalizeSearch(row.name).includes(search) && (!type || row.method === type));
  if (sortOrder) {
    const direction = sortOrder === 'asc' ? 1 : -1;
    filtered.sort((first, second) => {
      const a = employeeListLabel(first);
      const b = employeeListLabel(second);
      if (!a || !b) return Number(!a) - Number(!b);
      return direction * collator.compare(a, b);
    });
  }
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));

  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const columns = [
    directorySelectionColumn(pageRows, selection, setSelection),
    {title: <span className="pbx-visually-hidden">Статус</span>, key: 'status', dataIndex: 'status', width: 44,
      render: status => <PbxStatus status={status}/>},
    {title: 'Название АТС', key: 'name', dataIndex: 'name', width: '24%',
      render: (name, row) => <button className="pbx-row-link" type="button" onClick={() => openForm(row)}>{name}</button>},
    {title: <>Тип<br/>подключения</>, key: 'method', dataIndex: 'method', width: 120,
      render: method => <Tag className="pbx-method" color={tagColors[connectionMethods.indexOf(method)]}>{method}</Tag>},
    {title: <>Внутренний<br/>номер</>, key: 'extension', dataIndex: 'extension', width: 120, render: extension => extension || '–'},
    {title: 'Внешние сотрудники', key: 'employees', dataIndex: 'employees', sorter: true, sortOrder,
      render: (_, row) => {
        const employees = visibleEmployees(row);
        if (!employees.length) return '–';
        return <Hint text={employeeListLabel(row)}>
          <div className="department-cell-ellipsis">
            {employees.map(({id, description, number}, index) => (
              <Fragment key={id}>
                {index > 0 && ', '}
                {description.trim()}
                <span className="pbx-employee-number">{description.trim() ? ` (${number})` : number}</span>
              </Fragment>
            ))}
          </div>
        </Hint>;
      }},
    {title: 'Где используется', key: 'usage', width: '24%', render: (_, row) => <UsageLinks references={usedBy(row)}/>},
    {key: 'actions', width: 72, fixed: 'right', onHeaderCell: () => ({'aria-label': 'Действия'}),
      render: (_, row) => <DirectoryRowActions name={row.name} onEdit={() => openForm(row)} onDelete={() => setDeletion({ids: [row.id], bulk: false})}/>},
  ];
  const connectButton = <Button prefix={localIcon('connect-add')} onClick={() => location.assign(createUrl)}>{connectLabel}</Button>;

  return <>
    <prototype-rail/>
    {form ? <ExternalPbxForm initial={form} onClose={closeForm} onSave={save} notify={setToast}/> :
    <main className="department-page department-list-page pbx-page">
      <header><h1>Внешние АТС</h1></header>
      <Tabs className="department-tabs" current={1} contentPadding={false}>
        <Tab title="Другие АТС UIS" disabled/>
        <Tab title="Сторонние АТС"/>
      </Tabs>
      {rows.length ? <>
        <div className="pbx-toolbar">
          <div className="pbx-filters">
            <TextField id="pbx-search" placeholder="Найти АТС" width={340} prefix={pbxIcon('search_20')}
              value={query} clearable onClear={() => changeFilter(setQuery, '')} onChange={event => changeFilter(setQuery, event.target.value)}/>
            <DirectoryFilterButton id="external-pbx-filters" open={filtersOpen} active={Boolean(type)}
              onClick={() => setFiltersOpen(open => !open)}/>
          </div>
          {connectButton}
        </div>
        <div className="department-list-filters" id="external-pbx-filters" hidden={!filtersOpen}>
          <Choice placeholder="Тип подключения" width={240} value={type} onChange={value => changeFilter(setType, value)} options={connectionMethods}/>
        </div>
        <div className="pbx-table">
          {selection.length > 0 && <DirectoryBulkBar count={selection.length}>
            <Button theme="error" type="outline" size="extrasmall" prefix={<Icon component="Delete16"/>}
              onClick={() => setDeletion({ids: selection, bulk: true})}>Удалить выбранные</Button>
          </DirectoryBulkBar>}
          <Table data={pageRows} columns={columns}
            rowKey="id" isBgWhite isFixedRowHeight noData="Ничего не найдено"
            onSortChange={(_, order) => {setSortOrder(order); setPage(1);}}
            paginationConfig={{current: currentPage, pageSize, total: filtered.length, showGoToPage: true}}
            onPaginationChange={(nextPage, nextSize) => {setPage(nextPage); setPageSize(nextSize);}}/>
        </div>
      </> : <div className="department-list-empty pbx-empty">
        <img src="./assets/external-pbx-200.svg" width="200" height="200" alt=""/>
        <Typography>{formatHint('Подключите стороннюю АТС, чтобы направлять в неё звонки и принимать запросы на исходящие вызовы')}</Typography>
        {connectButton}
      </div>}
    </main>}
    {deleting.length > 0 && <ExternalDeleteDialog
      title={deleting.length > 1 ? 'Удаление связей со сторонними АТС' : 'Удаление связи со сторонней АТС'}
      confirmation={deleting.length > 1 ? 'Удалить связи с выбранными сторонними АТС?' : `Удалить связь со сторонней АТС «${deleting[0].name}»?`}
      affected={affected} warning={deleting.length > 1 ? 'Сторонние АТС используются в настройках' : 'Сторонняя АТС используется в настройках'}
      instruction={deleting.length > 1 ? 'Чтобы удалить связи со сторонними АТС, сначала удалите их из всех связанных настроек.'
        : 'Чтобы удалить связь со сторонней АТС, сначала удалите её из всех связанных настроек.'}
      onCancel={() => setDeletion(null)} onConfirm={deleteRows}/>}
    {toast && <div className="pbx-toast" role="status">
      {!toast.startsWith('Не удалось') && <span className="pbx-toast-icon">{localIcon('checked')}</span>}
      {toast}
      <button type="button" className="department-table-action pbx-toast-close" aria-label="Закрыть уведомление"
        onClick={() => setToast('')}>{localIcon('cancel')}</button>
    </div>}
  </>;
}
