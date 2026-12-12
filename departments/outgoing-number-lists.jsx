import React, {useEffect, useRef, useState} from 'react';
import {flushSync} from 'react-dom';
import {Alert, Button, ConfigProvider, Icon, Modal, Table, TextField, Typography} from '@comagic/ui';
import {DirectoryBulkBar, DirectoryRowActions, ListSelect, UsageLinks, directorySelectionColumn, notifyBulkSuccess} from './department-list.jsx';
import {Choice, Hint, formatHint, ico} from './form-controls.jsx';
import {pbxStorageKey} from './external-pbx-data.js';
import {deleteOutgoingNumberLists, loadOutgoingNumberLists, outgoingListDirectory, outgoingListReferences, outgoingListsKey,
  outgoingPhoneKey, planOutgoingNumberEdit, storeOutgoingNumberLists} from './outgoing-number-lists-data.js';
import OutgoingNumberEdit, {PhoneChoice, companyPhones, numberOwners} from './outgoing-number-edit.jsx';
import {sipStorageKey} from './sip-outgoing-rules.js';
import {csvExport} from './virtual-pbx-export.js';
import {outgoingListText} from './outgoing-number-lists-en.js';
import './outgoing-number-lists.css';

const russianTitle = 'Списки исходящих номеров';
const editionKey = 'uis-outgoing-lists-edition';
const empty = () => new URLSearchParams(location.search).get('empty') === '1';
const readLists = () => loadOutgoingNumberLists({empty: empty()});
export const blankList = () => ({name: '', phones: [], employeeIds: [], departmentIds: []});
const optionNames = directory => Array.from(directory, ([value, label]) => ({value, label}));
const collator = new Intl.Collator('ru', {numeric: true, sensitivity: 'base'});
const englishCollator = new Intl.Collator('en', {numeric: true, sensitivity: 'base'});
const phoneDigits = outgoingPhoneKey;
function accessLinks(ids, names, href, unavailable) {
  return ids.map(id => names.has(id) ? {id, name: names.get(id), href: href(id)} : {id, name: unavailable});
}

function formAt(hash, lists) {
  if (hash === '#new') return blankList();
  return lists.find(list => hash === '#edit/' + encodeURIComponent(list.id)) ?? null;
}

function ListCell({values}) {
  if (!values.length) return '—';
  const text = values.join(', ');
  return <Hint text={text}><div className="department-cell-ellipsis">{text}</div></Hint>;
}

function DeleteListsDialog({deleting, lists, references, onCancel, onConfirm, t, english}) {
  const [replacements, setReplacements] = useState({});
  const affected = deleting.filter(list => references.has(list.id));
  const alternatives = lists.filter(list => list.phones.length && !deleting.some(row => row.id === list.id));
  const blocked = affected.some(list => !alternatives.some(option => option.id === replacements[list.id]));
  return <Modal visible title={deleting.length === 1 ? t('Удаление списка исходящих номеров') : t('Удаление списков исходящих номеров')}
    width={460} className="directory-delete-dialog" onCancel={onCancel}
    onOk={() => {if (!blocked) onConfirm(replacements);}} okText={t('Удалить')} cancelText={t('Отменить')}
    okButtonProps={{theme: 'error', size: 'medium', disabled: blocked}} cancelButtonProps={{size: 'medium'}}>
    <div className="department-delete-body">
      <p>{english ? 'Are you sure you want to delete ' + deleting.map(list => '“' + list.name + '”').join(', ') + '?'
        : formatHint('Вы точно хотите удалить ' + deleting.map(list => '«' + list.name + '»').join(', ') + '?')}</p>
      {affected.map(list => <div className="department-delete-body" key={list.id}>
        <div>{english ? `“${list.name}” is used in` : `«${list.name}» используется в настройках`}{' '}
          <UsageLinks references={references.get(list.id)}/></div>
        {alternatives.length > 0 && <ListSelect label={english ? `Replacement for “${list.name}”` : `Замена для «${list.name}»`} placeholder={t('Выберите список')}
          value={replacements[list.id]} options={alternatives} required
          onChange={value => setReplacements(current => ({...current, [list.id]: value}))}/>}
      </div>)}
      {!!affected.length && !alternatives.length && <p>{t('Для замены нужен другой список исходящих номеров.')}</p>}
    </div>
  </Modal>;
}

export function NumberListForm({initial, directory, onCancel, onSave, modal = false, saveError, english = false}) {
  const t = english ? outgoingListText : String;
  const fieldsRef = useRef(null);
  const [form, setForm] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const field = (key, value) => setForm(current => ({...current, [key]: value}));
  const cancel = () => dirty ? window.unsavedChanges.confirm(onCancel) : onCancel();
  useEffect(() => {
    if (!modal) return window.unsavedChanges.guardNavigation(() => dirty, undefined, {warnOnUnload: true});
  }, [dirty, modal]);

  const nameError = !form.name.trim() ? t('Укажите название списка') : '';
  const phonesError = !form.phones.length ? t('Выберите хотя бы один номер') : '';
  const accessError = english && !form.employeeIds.some(id => directory.employees.has(id)) && !form.departmentIds.some(id => directory.departments.has(id))
    ? t('Выберите хотя бы одного сотрудника или один отдел') : '';
  const owners = numberOwners(directory);
  const employeeOptions = optionNames(directory.employees);
  const departmentOptions = optionNames(directory.departments);
  // Keep saved selections visible if their directory entry was removed.
  for (const id of form.employeeIds) {
    if (!directory.employees.has(id)) employeeOptions.push({value: id, label: t('Сотрудник недоступен')});
  }
  for (const id of form.departmentIds) {
    if (!directory.departments.has(id)) departmentOptions.push({value: id, label: t('Отдел недоступен')});
  }

  function submit(event) {
    event?.preventDefault();
    if (nameError || phonesError || accessError) {
      flushSync(() => setAttempted(true));
      const firstError = fieldsRef.current?.querySelector('.cmgui-text-field-error, .cmgui-select-error');
      firstError?.querySelector('input')?.focus({preventScroll: true});
      firstError?.scrollIntoView({block: 'center', behavior: 'smooth'});
      return;
    }
    onSave({...form, id: form.id ?? crypto.randomUUID(), name: form.name.trim()});
  }

  const heading = form.id ? t('Редактирование списка') : t('Добавление списка');
  const fields = <section ref={fieldsRef} className={modal ? "outgoing-number-list-fields" : "card outgoing-number-list-fields"}>
    <TextField label={t('Название')} placeholder={t('Введите название')} required width={380} value={form.name}
      validation={attempted && nameError ? 'error' : undefined} notificationText={attempted ? nameError : undefined}
      onChange={event => field('name', event.target.value)}/>
    <PhoneChoice t={t} label={t('Номера')} placeholder={english ? t('Выберите номера') : undefined} multiple showSelectAll value={form.phones} phones={[...companyPhones(), ...form.phones]} owners={owners}
      error={attempted ? phonesError : undefined} onChange={value => field('phones', value)}/>
    {english && <>
    <Choice label={t('Доступна для сотрудников')} placeholder={t('Выберите сотрудников')} required multiple withTags search width={380} value={form.employeeIds} options={employeeOptions}
      error={attempted ? accessError : undefined} onChange={value => field('employeeIds', value)}/>
    <Choice label={t('Доступна для отделов')} placeholder={t('Выберите отделы')} required multiple withTags search width={380} value={form.departmentIds} options={departmentOptions}
      error={attempted ? accessError : undefined}
      onChange={value => field('departmentIds', value)}/>
    </>}
    {saveError && <Alert type="error" withIcon width="100%" description={formatHint(saveError)}/>}
  </section>;

  if (modal) return <Modal visible width={460} title={heading} onCancel={cancel}
    onOk={() => submit()} okText={t('Сохранить')} cancelText={t('Отменить')}
    okButtonProps={{size: 'medium'}} cancelButtonProps={{size: 'medium'}}>{fields}</Modal>;

  return <main className="department-page outgoing-number-list-page">
    <header>
      <button className="back" type="button" aria-label={t('Назад к спискам исходящих номеров')} onClick={cancel}>{ico('arrow-left-16')}</button>
      <h1>{heading}</h1>
    </header>
    <form onSubmit={submit} noValidate>
      {fields}
      <footer className="outgoing-number-list-actions">
        <Button htmlType="submit">{t('Сохранить')}</Button>
        <Button theme="secondary" type="outline" onClick={cancel}>{t('Отменить')}</Button>
      </footer>
    </form>
  </main>;
}

export default function OutgoingNumberLists() {
  const [english, setEnglish] = useState(() => sessionStorage.getItem(editionKey) === 'octella');
  const t = english ? outgoingListText : String;
  const title = t(russianTitle);
  const [lists, setLists] = useState(readLists);
  const [directory] = useState(outgoingListDirectory);
  const [form, setForm] = useState(() => formAt(location.hash, lists));
  const routeHash = useRef(location.hash);
  const restoringForm = useRef(false);
  const discardOnBack = useRef(false);
  const [references, setReferences] = useState(outgoingListReferences);
  const [selected, setSelected] = useState([]);
  const [editingIds, setEditingIds] = useState([]);
  const [deletion, setDeletion] = useState(null);
  const deletingIds = deletion?.ids ?? [];
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sort, setSort] = useState({key: 'name', order: 'asc'});

  useEffect(() => {
    document.documentElement.lang = english ? 'en' : 'ru';
    document.title = (english ? 'Octella — ' : 'UIS — ') + title;
    sessionStorage.setItem(editionKey, english ? 'octella' : 'uis');
  }, [english, title]);

  function switchBrand(event) {
    if (!event.target.closest('[data-outgoing-environment]')) return;
    setEnglish(current => !current);
    setSort(current => !english || !['employees', 'departments'].includes(current.key)
      ? current : {key: 'name', order: 'asc'});
  }

  useEffect(() => {
    function refresh(event) {
      if (!event.key || event.key === outgoingListsKey) setLists(readLists());
      if (!event.key || event.key === pbxStorageKey || event.key === sipStorageKey) setReferences(outgoingListReferences());
    }
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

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
      setLists(storeOutgoingNumberLists(next, {empty: empty()}));
      setError('');
      return true;
    } catch {
      setError(t('Не удалось сохранить изменения'));
      return false;
    }
  }

  function saveList(row) {
    const current = readLists();
    if (form.id && !current.some(item => item.id === row.id)) {
      setError(t('Этот список уже удалён'));
      return;
    }
    const next = form.id ? current.map(item => {
      if (item.id !== row.id) return item;
      return english ? row : {...row, employeeIds: item.employeeIds, departmentIds: item.departmentIds};
    }) : [...current, row];
    if (commit(next)) {
      closeForm();
      setNotice(form.id ? t('Список обновлён') : t('Список добавлен'));
    }
  }

  function confirmDelete(replacements) {
    try {
      const next = deleteOutgoingNumberLists(deletingIds, replacements, {empty: empty()});
      if (!next) {
        setLists(readLists());
        setReferences(outgoingListReferences());
        setError(t('Проверьте списки для замены в связанных настройках'));
        return;
      }
      setLists(next);
      setReferences(outgoingListReferences());
      setSelected(current => deletion.bulk ? [] : current.filter(id => !deletingIds.includes(id)));
      setDeletion(null);
      setError('');
      const message = deletingIds.length === 1 ? t('Список удалён') : t('Списки удалены');
      if (deletion.bulk) {
        setNotice('');
        notifyBulkSuccess(message);
      } else setNotice(message);
    } catch {
      setError(t('Не удалось удалить списки'));
    }
  }

  function saveEditedNumbers(edit) {
    const current = readLists();
    const targets = current.filter(row => editingIds.includes(row.id));
    if (targets.length !== editingIds.length) return t('Один или несколько списков уже удалены');
    const {changed, error} = planOutgoingNumberEdit(targets, edit, companyPhones());
    if (!changed) {
      const emptyLists = 'Без номеров останутся следующие списки: ';
      return english && error.startsWith(emptyLists) ? 'These lists would have no numbers: ' + error.slice(emptyLists.length) : t(error);
    }
    const next = current.map(row => changed.has(row.id) ? {...row, phones: changed.get(row.id)} : row);
    if (!commit(next)) return t('Не удалось сохранить изменения');
    setEditingIds([]);
    setSelected([]);
    setNotice('');
    notifyBulkSuccess(t('Номера обновлены'));
    return '';
  }

  const locale = english ? 'en' : 'ru';
  const search = query.trim().toLocaleLowerCase(locale);
  const digits = search.replace(/\D/g, '');
  const searchNumber = digits && /^[\d+()\s-]+$/.test(search);
  const visible = lists.filter(({name, phones}) => name.toLocaleLowerCase(locale).includes(search)
    || (searchNumber && phones.some(phone => phone.replace(/\D/g, '').includes(digits))));
  const employeeNames = row => row.employeeIds.map(id => directory.employees.get(id) ?? t('Сотрудник недоступен'));
  const departmentNames = row => row.departmentIds.map(id => directory.departments.get(id) ?? t('Отдел недоступен'));
  const usageNames = row => (references.get(row.id) ?? []).map(ref => ref.name);
  const sortValue = {
    name: row => row.name, id: row => row.displayId, phones: row => row.phones.join(', '), usage: row => usageNames(row).join(', '),
    employees: row => employeeNames(row).join(', '), departments: row => departmentNames(row).join(', '),
  };
  if (sort.order) visible.sort((a, b) => (sort.order === 'asc' ? 1 : -1) * (english ? englishCollator : collator).compare(sortValue[sort.key](a), sortValue[sort.key](b)));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(visible.length / pageSize)));
  const pageRows = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selectedRows = lists.filter(row => selected.includes(row.id));
  const deleting = lists.filter(row => deletingIds.includes(row.id));
  const columns = [directorySelectionColumn(pageRows, selected, setSelected, row => row.name, t), ...[
    {title: t('Название'), key: 'name', dataIndex: 'name', width: '18%',
      render: (name, row) => <button type="button" className="department-name-button department-cell-ellipsis" title={name}
        onClick={() => openForm(row)}>{name}</button>},
    {title: 'ID', key: 'id', dataIndex: 'displayId', width: 72},
    {title: t('Номера'), key: 'phones', dataIndex: 'phones', render: values => <ListCell values={values}/>},
    ...(english ? [{title: t('Доступна для сотрудников'), key: 'employees', dataIndex: 'employeeIds',
      render: ids => <UsageLinks references={accessLinks(ids, directory.employees,
        id => '../employees/?employee=' + encodeURIComponent(id), t('Сотрудник недоступен'))}/>},
    {title: t('Доступна для отделов'), key: 'departments', dataIndex: 'departmentIds',
      render: ids => <UsageLinks references={accessLinks(ids, directory.departments,
        id => '../departments/#edit/' + encodeURIComponent(id), t('Отдел недоступен'))}/>}]: []),
    {title: t('Где используется'), key: 'usage', render: (_, row) => <UsageLinks references={references.get(row.id) ?? []}/>},
  ].map(column => ({...column, sorter: true, sortOrder: sort.key === column.key && sort.order})),
    {key: 'actions', width: 72, fixed: 'right', onHeaderCell: () => ({'aria-label': t('Действия')}),
      render: (_, row) => <DirectoryRowActions name={row.name} onEdit={() => openForm(row)}
        onDelete={() => {setError(''); setDeletion({ids: [row.id], bulk: false});}} t={t}/>},
  ];
  function downloadLists() {
    const keys = ['name', 'id', 'phones', ...(english ? ['employees', 'departments'] : []), 'usage'];
    csvExport(visible.map(row => keys.map(key => sortValue[key](row))),
      {name: title, columns: keys.map(key => columns.find(column => column.key === key).title)});
  }
  const addButton = <Button prefix={<Icon component="Add20"/>} onClick={() => openForm(blankList())}>{t('Добавить список')}</Button>;

  return <ConfigProvider locale={locale} theme={english ? 'octella' : 'comagic'}>
    <prototype-rail brand={english ? 'octella' : 'uis'} onClick={switchBrand}/>
    {form ? <NumberListForm english={english} initial={form} directory={directory} onSave={saveList} onCancel={closeForm}/> :
      <main className="department-page department-list-page outgoing-number-list-page">
        <header className="department-list-title"><h1>{title}</h1>
          <Hint text={t('Скачать списки исходящих номеров')}>
            <Button round size="extrasmall" theme="secondary" className="department-download" disabled={!visible.length}
              aria-label={t('Скачать списки исходящих номеров')} onClick={downloadLists}>
              <Icon component="Download16"/>
              <span className="department-visually-hidden">{t('Скачать списки исходящих номеров')}</span>
            </Button>
          </Hint>
        </header>
        {lists.length ? <>
          <div className="department-list-toolbar">
            <div className="department-search">
              <TextField placeholder={t('Найти номер')} width="100%" value={query} clearable prefix={<Icon component="Search20"/>}
                onChange={event => changeQuery(event.target.value)} onClear={() => changeQuery('')}/>
            </div>
            {addButton}
          </div>
          <div className="department-list-card outgoing-number-list-table" role="region" aria-label={title}>
            {!!selectedRows.length && <DirectoryBulkBar count={selectedRows.length} t={t}>
              <Button theme="secondary" type="outline" size="extrasmall"
                onClick={() => {setError(''); setEditingIds(selectedRows.map(row => row.id));}}>{t('Изменить номера')}</Button>
              <Button theme="error" type="outline" size="extrasmall" prefix={<Icon component="Delete16"/>}
                onClick={() => {setError(''); setDeletion({ids: selectedRows.map(row => row.id), bulk: true});}}>{t('Удалить выбранные')}</Button>
            </DirectoryBulkBar>}
            <Table columns={columns} rowKey="id" isBgWhite isFixedRowHeight noData={t('Ничего не найдено')}
              data={pageRows} onSortChange={(column, order) => {setSort({key: column.key, order}); setPage(1);}}
              paginationConfig={{current: currentPage, pageSize, total: visible.length}}
              onPaginationChange={(value, size) => {setPage(value); setPageSize(size);}}/>
          </div>
        </> : <div className="department-list-empty outgoing-number-list-empty">
          <img src="./assets/group-of-numbers-200.svg" alt="" width="200" height="200"/>
          <Typography>{formatHint(t('Объединяйте виртуальные номера в списки и используйте их в обзвонах'))}</Typography>
          {addButton}
        </div>}
      </main>}
    {!!editingIds.length && <OutgoingNumberEdit title={t('Изменить номера')} countText={`${t('Выбрано списков')}: ${editingIds.length}`} t={t}
      noShared={t('В выбранных списках нет общих номеров')} targets={lists.filter(row => editingIds.includes(row.id))} directory={directory}
      onCancel={() => {setEditingIds([]); setError('');}} onSave={saveEditedNumbers}/>}
    {!!deleting.length && <DeleteListsDialog english={english} t={t} deleting={deleting} lists={lists} references={references}
      onCancel={() => {setDeletion(null); setError('');}} onConfirm={confirmDelete}/>}
    {notice && !error && <div className="department-toast" role="status">{notice}</div>}
    {error && <div className="department-toast" role="alert">{error}</div>}
  </ConfigProvider>;
}
