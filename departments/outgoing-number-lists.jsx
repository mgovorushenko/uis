import React, {useEffect, useRef, useState} from 'react';
import {flushSync} from 'react-dom';
import {Button, Icon, Table, TextField, Typography} from '@comagic/ui';
import {DirectoryRowActions} from './department-list.jsx';
import {ExternalDeleteDialog} from './external-directory-controls.jsx';
import {Choice, Hint, formatHint, ico} from './form-controls.jsx';
import {outboundPhones} from './external-pbx-data.js';
import {loadOutgoingNumberLists, outgoingListDirectory, pbxUsingOutgoingList, storeOutgoingNumberLists} from './outgoing-number-lists-data.js';
import './outgoing-number-lists.css';

const title = 'Списки исходящих номеров';
const empty = () => new URLSearchParams(location.search).get('empty') === '1';
const readLists = () => loadOutgoingNumberLists({empty: empty()});
const blankList = () => ({name: '', phones: [], employeeIds: [], departmentIds: []});
const optionNames = directory => Array.from(directory, ([value, label]) => ({value, label}));

function formAt(hash, lists) {
  if (hash === '#new') return blankList();
  return lists.find(list => hash === '#edit/' + encodeURIComponent(list.id)) ?? null;
}

function ListCell({values}) {
  if (!values.length) return '—';
  const text = values.join(', ');
  return <Hint text={text}><div className="department-cell-ellipsis">{text}</div></Hint>;
}

function NumberListForm({initial, directory, onCancel, onSave}) {
  const [form, setForm] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const field = (key, value) => setForm(current => ({...current, [key]: value}));
  const cancel = () => dirty ? window.unsavedChanges.confirm(onCancel) : onCancel();
  useEffect(() => window.unsavedChanges.guardNavigation(() => dirty, undefined, {warnOnUnload: true}), [dirty]);

  const nameError = !form.name.trim() ? 'Укажите название списка' : '';
  const phonesError = !form.phones.length ? 'Выберите хотя бы один номер' : '';
  const accessError = !form.employeeIds.some(id => directory.employees.has(id)) && !form.departmentIds.some(id => directory.departments.has(id))
    ? 'Выберите хотя бы одного сотрудника или один отдел' : '';
  const phoneOptions = [...new Set([...outboundPhones, ...form.phones])];
  const employeeOptions = optionNames(directory.employees);
  const departmentOptions = optionNames(directory.departments);
  // Keep saved selections visible if their directory entry was removed.
  for (const id of form.employeeIds) {
    if (!directory.employees.has(id)) employeeOptions.push({value: id, label: 'Сотрудник недоступен'});
  }
  for (const id of form.departmentIds) {
    if (!directory.departments.has(id)) departmentOptions.push({value: id, label: 'Отдел недоступен'});
  }

  function submit(event) {
    event.preventDefault();
    if (nameError || phonesError || accessError) {
      const submitted = event.currentTarget;
      flushSync(() => setAttempted(true));
      const firstError = submitted.querySelector('.cmgui-text-field-error, .cmgui-select-error');
      firstError?.querySelector('input')?.focus({preventScroll: true});
      firstError?.scrollIntoView({block: 'center', behavior: 'smooth'});
      return;
    }
    onSave({...form, id: form.id ?? crypto.randomUUID(), name: form.name.trim()});
  }

  return <main className="department-page outgoing-number-list-page">
    <header>
      <button className="back" type="button" aria-label="Назад к спискам исходящих номеров" onClick={cancel}>{ico('arrow-left-16')}</button>
      <h1>{form.id ? 'Редактирование списка' : 'Добавление списка'}</h1>
    </header>
    <form onSubmit={submit} noValidate>
      <section className="card outgoing-number-list-fields">
        <TextField label="Название" placeholder="Введите название" required width={380} value={form.name}
          validation={attempted && nameError ? 'error' : undefined} notificationText={attempted ? nameError : undefined}
          onChange={event => field('name', event.target.value)}/>
        <Choice label="Номера" showRequired multiple search width={380} value={form.phones} options={phoneOptions}
          error={attempted ? phonesError : undefined} onChange={value => field('phones', value)}/>
        <Choice label="Доступна для сотрудников" required multiple withTags search width={380} value={form.employeeIds} options={employeeOptions}
          error={attempted ? accessError : undefined} onChange={value => field('employeeIds', value)}/>
        <Choice label="Доступна для отделов" required multiple withTags search width={380} value={form.departmentIds} options={departmentOptions}
          error={attempted ? accessError : undefined}
          onChange={value => field('departmentIds', value)}/>
      </section>
      <footer className="outgoing-number-list-actions">
        <Button htmlType="submit">Сохранить</Button>
        <Button theme="secondary" type="outline" onClick={cancel}>Отменить</Button>
      </footer>
    </form>
  </main>;
}

export default function OutgoingNumberLists() {
  const [lists, setLists] = useState(readLists);
  const [directory] = useState(outgoingListDirectory);
  const [form, setForm] = useState(() => formAt(location.hash, lists));
  const routeHash = useRef(location.hash);
  const restoringForm = useRef(false);
  const discardOnBack = useRef(false);
  const [deleteList, setDeleteList] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    function onHistoryChange() {
      const nextHash = location.hash;
      if (nextHash === routeHash.current) {
        if (restoringForm.current) {
          restoringForm.current = false;
          window.unsavedChanges.confirm(() => {
            discardOnBack.current = true;
            window.history.back();
          });
        }
        return;
      }

      function openRoute() {
        routeHash.current = nextHash;
        const current = readLists();
        setLists(current);
        setForm(formAt(nextHash, current));
        setError('');
        window.scrollTo(0, 0);
      }

      if (discardOnBack.current || !window.unsavedChanges.isDirty()) {
        discardOnBack.current = false;
        openRoute();
        return;
      }

      if (history.state?.outgoingListForm === routeHash.current) {
        restoringForm.current = true;
        window.history.forward();
        return;
      }

      replaceHash(routeHash.current);
      window.unsavedChanges.confirm(() => {
        replaceHash(nextHash);
        openRoute();
      });
    }

    window.addEventListener('hashchange', onHistoryChange);
    return () => window.removeEventListener('hashchange', onHistoryChange);
  }, []);

  function replaceHash(hash) {
    window.history.replaceState(null, '', hash || location.pathname + location.search);
  }

  function openForm(row) {
    const hash = row.id ? '#edit/' + encodeURIComponent(row.id) : '#new';
    window.history.replaceState({outgoingListForm: hash}, '', location.href);
    window.history.pushState(null, '', hash);
    routeHash.current = hash;
    setForm(row);
    setError('');
    setNotice('');
    window.scrollTo(0, 0);
  }

  function closeForm() {
    replaceHash('');
    routeHash.current = '';
    setForm(null);
    setError('');
    window.scrollTo(0, 0);
  }

  function changeQuery(value) {
    setQuery(value);
    setPage(1);
  }

  function commit(next) {
    try {
      storeOutgoingNumberLists(next);
      setLists(next);
      setError('');
      return true;
    } catch {
      setError('Не удалось сохранить изменения');
      return false;
    }
  }

  function saveList(row) {
    const current = readLists();
    if (form.id && !current.some(item => item.id === row.id)) {
      setError('Этот список уже удалён');
      return;
    }
    if (commit(form.id ? current.map(item => item.id === row.id ? row : item) : [...current, row])) {
      closeForm();
      setNotice(form.id ? 'Список обновлён' : 'Список добавлен');
    }
  }

  const affected = deleteList ? pbxUsingOutgoingList(deleteList.id) : [];
  function confirmDelete() {
    if (pbxUsingOutgoingList(deleteList.id).length) return;
    if (commit(readLists().filter(row => row.id !== deleteList.id))) {
      setDeleteList(null);
      setNotice('Список удалён');
    }
  }

  const search = query.trim().toLocaleLowerCase('ru');
  const digits = search.replace(/\D/g, '');
  const searchNumber = digits && /^[\d+()\s-]+$/.test(search);
  const visible = lists.filter(({name, phones}) => name.toLocaleLowerCase('ru').includes(search)
    || (searchNumber && phones.some(phone => phone.replace(/\D/g, '').includes(digits))));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(visible.length / pageSize)));
  const columns = [
    {title: 'Название', key: 'name', dataIndex: 'name', width: '18%',
      render: (name, row) => <button type="button" className="department-name-button department-cell-ellipsis" title={name}
        onClick={() => openForm(row)}>{name}</button>},
    {title: 'Номера', key: 'phones', dataIndex: 'phones', render: values => <ListCell values={values}/>},
    {title: 'Доступна для сотрудников', key: 'employees', dataIndex: 'employeeIds',
      render: ids => <ListCell values={ids.map(id => directory.employees.get(id) ?? 'Сотрудник недоступен')}/>},
    {title: 'Доступна для отделов', key: 'departments', dataIndex: 'departmentIds',
      render: ids => <ListCell values={ids.map(id => directory.departments.get(id) ?? 'Отдел недоступен')}/>},
    {key: 'actions', width: 72, fixed: 'right', onHeaderCell: () => ({'aria-label': 'Действия'}),
      render: (_, row) => <DirectoryRowActions name={row.name} onEdit={() => openForm(row)} onDelete={() => setDeleteList(row)}/>},
  ];
  const addButton = <Button prefix={<Icon component="Add20"/>} onClick={() => openForm(blankList())}>Добавить список</Button>;

  return <>
    <prototype-rail/>
    {form ? <NumberListForm initial={form} directory={directory} onSave={saveList} onCancel={closeForm}/> :
      <main className="department-page department-list-page outgoing-number-list-page">
        <header><h1>{title}</h1></header>
        {lists.length ? <>
          <div className="department-list-toolbar">
            <div className="department-search">
              <TextField placeholder="Найти номер" width="100%" value={query} clearable prefix={<Icon component="Search20"/>}
                onChange={event => changeQuery(event.target.value)} onClear={() => changeQuery('')}/>
            </div>
            {addButton}
          </div>
          <div className="department-list-card outgoing-number-list-table" role="region" aria-label={title}>
            <Table columns={columns} rowKey="id" isBgWhite isFixedRowHeight noData="Ничего не найдено"
              data={visible.slice((currentPage - 1) * pageSize, currentPage * pageSize)}
              paginationConfig={{current: currentPage, pageSize, total: visible.length}}
              onPaginationChange={(value, size) => {setPage(value); setPageSize(size);}}/>
          </div>
        </> : <div className="department-list-empty outgoing-number-list-empty">
          <img src="./assets/group-of-numbers-200.svg" alt="" width="200" height="200"/>
          <Typography>{formatHint('Объединяйте виртуальные номера в списки и используйте их в обзвонах')}</Typography>
          {addButton}
        </div>}
      </main>}
    {deleteList && <ExternalDeleteDialog title="Удаление списка исходящих номеров"
      confirmation={`Удалить список «${deleteList.name}»?`} affected={affected}
      warning="Список используется во внешних АТС" instruction="Чтобы удалить список, измените правила исходящих звонков в связанных АТС."
      onCancel={() => setDeleteList(null)} onConfirm={confirmDelete}/>}
    {notice && !error && <div className="department-toast" role="status">{notice}</div>}
    {error && <div className="department-toast" role="alert">{error}</div>}
  </>;
}
