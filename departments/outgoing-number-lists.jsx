import React, {useEffect, useRef, useState} from 'react';
import {flushSync} from 'react-dom';
import {Alert, Button, Icon, Modal, Radio, RadioGroup, Table, TextField, Typography} from '@comagic/ui';
import {DirectoryBulkBar, DirectoryRowActions, ListSelect, UsageLinks, directorySelectionColumn} from './department-list.jsx';
import {Choice, Hint, NumberWithOwner, formatHint, ico} from './form-controls.jsx';
import {outboundPhones, pbxStorageKey} from './external-pbx-data.js';
import {deleteOutgoingNumberLists, loadOutgoingNumberLists, outgoingListDirectory, outgoingListReferences, outgoingListsKey,
  outgoingPhoneKey, planOutgoingNumberEdit, sharedOutgoingPhones, storeOutgoingNumberLists} from './outgoing-number-lists-data.js';
import {csvExport} from './virtual-pbx-export.js';
import './outgoing-number-lists.css';

const title = 'Списки исходящих номеров';
const empty = () => new URLSearchParams(location.search).get('empty') === '1';
const readLists = () => loadOutgoingNumberLists({empty: empty()});
export const blankList = () => ({name: '', phones: [], employeeIds: [], departmentIds: []});
const optionNames = directory => Array.from(directory, ([value, label]) => ({value, label}));
const collator = new Intl.Collator('ru', {numeric: true, sensitivity: 'base'});
const phoneDigits = outgoingPhoneKey;
const numberEditActions = {add: 'Добавить', replace: 'Заменить', exclude: 'Исключить'};

function numberOwners(directory) {
  const owners = new Map();
  for (const {number, endUser} of window.virtualPbxDirectory?.readNumbers() ?? []) {
    const owner = directory.employees.get(endUser);
    if (owner) owners.set(phoneDigits(number), owner);
  }
  for (const {phone, name} of directory.companyEmployees) {
    if (phone) owners.set(phoneDigits(phone), name);
  }
  return owners;
}

function companyPhones() {
  return [...outboundPhones, ...(window.virtualPbxDirectory?.readNumbers() ?? []).map(row => row.number)];
}

function PhoneChoice({label, value, phones, owners, multiple, width = 380, showSelectAll, error, invalid, onChange}) {
  const options = [...new Set(phones)].map(value => ({
    value, label: <NumberWithOwner number={value} owner={owners.get(phoneDigits(value))}/>,
  }));
  return <Choice label={label} showRequired multiple={multiple} search width={width} value={value} options={options}
    showSelectAll={showSelectAll} selectAllText={showSelectAll ? 'Выбрать все' : undefined}
    displayRender={multiple ? values => values?.join(', ') : value => value}
    filterOption={(input, {value}) => {
      const query = String(input ?? '').trim().toLocaleLowerCase('ru');
      return !query || (phoneDigits(query) && phoneDigits(value).includes(phoneDigits(query)))
        || owners.get(phoneDigits(value))?.toLocaleLowerCase('ru').includes(query) || false;
    }}
    error={error} invalid={invalid} onChange={onChange}/>;
}

function EditNumbersDialog({lists, directory, onCancel, onSave}) {
  const [action, setAction] = useState('add');
  const [source, setSource] = useState('');
  const [phones, setPhones] = useState([]);
  const [attempted, setAttempted] = useState(false);
  const [saveError, setSaveError] = useState('');
  const shared = sharedOutgoingPhones(lists);
  const owners = numberOwners(directory);
  const sharedKeys = new Set(shared.map(phoneDigits));
  const candidates = companyPhones().filter(phone => action === 'add'
    ? !sharedKeys.has(phoneDigits(phone)) : phoneDigits(phone) !== phoneDigits(source));
  const sourceMissing = action !== 'add' && !sharedKeys.has(phoneDigits(source));
  const destinationMissing = action !== 'exclude' && !phones.length;
  const edit = {action, source, phones};
  const plan = sourceMissing || destinationMissing ? null : planOutgoingNumberEdit(lists, edit);
  const noShared = 'В выбранных списках нет общих номеров';

  function changeAction(event) {
    setAction(event.target.value);
    setSource('');
    setPhones([]);
    setAttempted(false);
    setSaveError('');
  }

  return <Modal visible width={460} title="Изменить номера" onCancel={onCancel}
    onOk={() => {
      setAttempted(true);
      if (plan?.changed) setSaveError(onSave(edit));
    }}
    okText={numberEditActions[action]} cancelText="Отменить"
    okButtonProps={{size: 'medium', theme: action === 'exclude' ? 'error' : 'primary'}}
    cancelButtonProps={{size: 'medium'}}>
    <div className="outgoing-number-edit">
      <Alert type="default" width="100%" withIcon description={`Выбрано списков: ${lists.length}`}/>
      <RadioGroup className="outgoing-number-edit-actions" value={action} onChange={changeAction}>
        {Object.entries(numberEditActions).map(([value, label]) => {
          const disabled = value !== 'add' && !shared.length;
          const radio = <Radio key={value} value={value} disabled={disabled}>{label}</Radio>;
          return disabled ? <Hint key={value} text={noShared}>
            <span tabIndex={0} aria-label={`${label}. ${noShared}`}>{radio}</span>
          </Hint> : radio;
        })}
      </RadioGroup>
      {action !== 'add' && <PhoneChoice key={`source-${action}`}
        label={action === 'replace' ? 'Какой номер заменить' : 'Какой номер исключить'}
        width="100%" phones={shared} owners={owners} value={source} invalid={attempted && sourceMissing}
        onChange={value => {
          setSource(value);
          if (action === 'replace' && phoneDigits(phones[0]) === phoneDigits(value)) setPhones([]);
          setSaveError('');
        }}/>}
      {action !== 'exclude' && <PhoneChoice key={action}
        label={action === 'add' ? 'Номера для добавления' : 'Новый номер'}
        width="100%" multiple={action === 'add'} phones={candidates} owners={owners}
        value={action === 'add' ? phones : phones[0]} invalid={attempted && destinationMissing}
        onChange={value => {setPhones(action === 'add' ? value : value ? [value] : []); setSaveError('');}}/>}
      {(saveError || plan?.error) && <Alert type="error" width="100%" withIcon description={formatHint(saveError || plan.error)}/>}
    </div>
  </Modal>;
}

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

function DeleteListsDialog({deleting, lists, references, onCancel, onConfirm}) {
  const [replacements, setReplacements] = useState({});
  const affected = deleting.filter(list => references.has(list.id));
  const alternatives = lists.filter(list => list.phones.length && !deleting.some(row => row.id === list.id));
  const blocked = affected.some(list => !alternatives.some(option => option.id === replacements[list.id]));
  return <Modal visible title={deleting.length === 1 ? 'Удаление списка исходящих номеров' : 'Удаление списков исходящих номеров'}
    width={460} className="directory-delete-dialog" onCancel={onCancel}
    onOk={() => {if (!blocked) onConfirm(replacements);}} okText="Удалить" cancelText="Отменить"
    okButtonProps={{theme: 'error', size: 'medium', disabled: blocked}} cancelButtonProps={{size: 'medium'}}>
    <div className="department-delete-body">
      <p>{formatHint('Вы точно хотите удалить ' + deleting.map(list => '«' + list.name + '»').join(', ') + '?')}</p>
      {affected.map(list => <div className="department-delete-body" key={list.id}>
        <div>«{list.name}» используется в настройках <UsageLinks references={references.get(list.id)}/></div>
        {alternatives.length > 0 && <ListSelect label={`Замена для «${list.name}»`} placeholder="Выберите список"
          value={replacements[list.id]} options={alternatives} required
          onChange={value => setReplacements(current => ({...current, [list.id]: value}))}/>}
      </div>)}
      {!!affected.length && !alternatives.length && <p>Для замены нужен другой список исходящих номеров.</p>}
    </div>
  </Modal>;
}

export function NumberListForm({initial, directory, onCancel, onSave, modal = false, saveError}) {
  const fieldsRef = useRef(null);
  const [form, setForm] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const field = (key, value) => setForm(current => ({...current, [key]: value}));
  const cancel = () => dirty ? window.unsavedChanges.confirm(onCancel) : onCancel();
  useEffect(() => {
    if (!modal) return window.unsavedChanges.guardNavigation(() => dirty, undefined, {warnOnUnload: true});
  }, [dirty, modal]);

  const nameError = !form.name.trim() ? 'Укажите название списка' : '';
  const phonesError = !form.phones.length ? 'Выберите хотя бы один номер' : '';
  const accessError = !form.employeeIds.some(id => directory.employees.has(id)) && !form.departmentIds.some(id => directory.departments.has(id))
    ? 'Выберите хотя бы одного сотрудника или один отдел' : '';
  const owners = numberOwners(directory);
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

  const heading = form.id ? 'Редактирование списка' : 'Добавление списка';
  const fields = <section ref={fieldsRef} className={modal ? "outgoing-number-list-fields" : "card outgoing-number-list-fields"}>
    <TextField label="Название" placeholder="Введите название" required width={380} value={form.name}
      validation={attempted && nameError ? 'error' : undefined} notificationText={attempted ? nameError : undefined}
      onChange={event => field('name', event.target.value)}/>
    <PhoneChoice label="Номера" multiple showSelectAll value={form.phones} phones={[...companyPhones(), ...form.phones]} owners={owners}
      error={attempted ? phonesError : undefined} onChange={value => field('phones', value)}/>
    <Choice label="Доступна для сотрудников" required multiple withTags search width={380} value={form.employeeIds} options={employeeOptions}
      error={attempted ? accessError : undefined} onChange={value => field('employeeIds', value)}/>
    <Choice label="Доступна для отделов" required multiple withTags search width={380} value={form.departmentIds} options={departmentOptions}
      error={attempted ? accessError : undefined}
      onChange={value => field('departmentIds', value)}/>
    {saveError && <Alert type="error" withIcon width="100%" description={formatHint(saveError)}/>}
  </section>;

  if (modal) return <Modal visible width={460} title={heading} onCancel={cancel}
    onOk={() => submit()} okText="Сохранить" cancelText="Отменить"
    okButtonProps={{size: 'medium'}} cancelButtonProps={{size: 'medium'}}>{fields}</Modal>;

  return <main className="department-page outgoing-number-list-page">
    <header>
      <button className="back" type="button" aria-label="Назад к спискам исходящих номеров" onClick={cancel}>{ico('arrow-left-16')}</button>
      <h1>{heading}</h1>
    </header>
    <form onSubmit={submit} noValidate>
      {fields}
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
  const [references, setReferences] = useState(outgoingListReferences);
  const [selected, setSelected] = useState([]);
  const [editingIds, setEditingIds] = useState([]);
  const [deletingIds, setDeletingIds] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sort, setSort] = useState({key: 'name', order: 'asc'});

  useEffect(() => {
    function refresh(event) {
      if (!event.key || event.key === outgoingListsKey) setLists(readLists());
      if (!event.key || event.key === pbxStorageKey) setReferences(outgoingListReferences());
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

  function confirmDelete(replacements) {
    try {
      const next = deleteOutgoingNumberLists(deletingIds, replacements, {empty: empty()});
      if (!next) {
        setLists(readLists());
        setReferences(outgoingListReferences());
        setError('Проверьте списки для замены в связанных настройках');
        return;
      }
      setLists(next);
      setReferences(outgoingListReferences());
      setSelected(current => current.filter(id => !deletingIds.includes(id)));
      setDeletingIds([]);
      setError('');
      setNotice(deletingIds.length === 1 ? 'Список удалён' : 'Списки удалены');
    } catch {
      setError('Не удалось удалить списки');
    }
  }

  function saveEditedNumbers(edit) {
    const current = readLists();
    const targets = current.filter(row => editingIds.includes(row.id));
    if (targets.length !== editingIds.length) return 'Один или несколько списков уже удалены';
    const {changed, error} = planOutgoingNumberEdit(targets, edit);
    if (!changed) return error;
    const next = current.map(row => changed.has(row.id) ? {...row, phones: changed.get(row.id)} : row);
    if (!commit(next)) return 'Не удалось сохранить изменения';
    setEditingIds([]);
    setNotice('Номера обновлены');
    return '';
  }

  const search = query.trim().toLocaleLowerCase('ru');
  const digits = search.replace(/\D/g, '');
  const searchNumber = digits && /^[\d+()\s-]+$/.test(search);
  const visible = lists.filter(({name, phones}) => name.toLocaleLowerCase('ru').includes(search)
    || (searchNumber && phones.some(phone => phone.replace(/\D/g, '').includes(digits))));
  const employeeNames = row => row.employeeIds.map(id => directory.employees.get(id) ?? 'Сотрудник недоступен');
  const departmentNames = row => row.departmentIds.map(id => directory.departments.get(id) ?? 'Отдел недоступен');
  const usageNames = row => (references.get(row.id) ?? []).map(ref => ref.name);
  const sortValue = {
    name: row => row.name, id: row => row.displayId, phones: row => row.phones.join(', '), usage: row => usageNames(row).join(', '),
    employees: row => employeeNames(row).join(', '), departments: row => departmentNames(row).join(', '),
  };
  if (sort.order) visible.sort((a, b) => (sort.order === 'asc' ? 1 : -1) * collator.compare(sortValue[sort.key](a), sortValue[sort.key](b)));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(visible.length / pageSize)));
  const pageRows = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selectedRows = lists.filter(row => selected.includes(row.id));
  const deleting = lists.filter(row => deletingIds.includes(row.id));
  const columns = [directorySelectionColumn(pageRows, selected, setSelected), ...[
    {title: 'Название', key: 'name', dataIndex: 'name', width: '18%',
      render: (name, row) => <button type="button" className="department-name-button department-cell-ellipsis" title={name}
        onClick={() => openForm(row)}>{name}</button>},
    {title: 'ID', key: 'id', dataIndex: 'displayId', width: 72},
    {title: 'Номера', key: 'phones', dataIndex: 'phones', render: values => <ListCell values={values}/>},
    {title: 'Доступна для сотрудников', key: 'employees', dataIndex: 'employeeIds',
      render: ids => <UsageLinks references={accessLinks(ids, directory.employees,
        id => '../employees/?employee=' + encodeURIComponent(id), 'Сотрудник недоступен')}/>},
    {title: 'Доступна для отделов', key: 'departments', dataIndex: 'departmentIds',
      render: ids => <UsageLinks references={accessLinks(ids, directory.departments,
        id => '../departments/#edit/' + encodeURIComponent(id), 'Отдел недоступен')}/>},
    {title: 'Где используется', key: 'usage', render: (_, row) => <UsageLinks references={references.get(row.id) ?? []}/>},
  ].map(column => ({...column, sorter: true, sortOrder: sort.key === column.key && sort.order})),
    {key: 'actions', width: 72, fixed: 'right', onHeaderCell: () => ({'aria-label': 'Действия'}),
      render: (_, row) => <DirectoryRowActions name={row.name} onEdit={() => openForm(row)}
        onDelete={() => {setError(''); setDeletingIds([row.id]);}}/>},
  ];
  function downloadLists() {
    csvExport(visible.map(row => [row.name, row.displayId, row.phones.join(', '), employeeNames(row).join(', '),
      departmentNames(row).join(', '), usageNames(row).join(', ')]),
    {name: title, columns: ['Название', 'ID', 'Номера', 'Доступна для сотрудников', 'Доступна для отделов', 'Где используется']});
  }
  const addButton = <Button prefix={<Icon component="Add20"/>} onClick={() => openForm(blankList())}>Добавить список</Button>;

  return <>
    <prototype-rail/>
    {form ? <NumberListForm initial={form} directory={directory} onSave={saveList} onCancel={closeForm}/> :
      <main className="department-page department-list-page outgoing-number-list-page">
        <header className="department-list-title"><h1>{title}</h1>
          <Hint text="Скачать списки исходящих номеров">
            <Button round size="extrasmall" theme="secondary" className="department-download" disabled={!visible.length}
              aria-label="Скачать списки исходящих номеров" onClick={downloadLists}>
              <Icon component="Download16"/>
              <span className="department-visually-hidden">Скачать списки исходящих номеров</span>
            </Button>
          </Hint>
        </header>
        {lists.length ? <>
          <div className="department-list-toolbar">
            <div className="department-search">
              <TextField placeholder="Найти номер" width="100%" value={query} clearable prefix={<Icon component="Search20"/>}
                onChange={event => changeQuery(event.target.value)} onClear={() => changeQuery('')}/>
            </div>
            {addButton}
          </div>
          <div className="department-list-card outgoing-number-list-table" role="region" aria-label={title}>
            {!!selectedRows.length && <DirectoryBulkBar count={selectedRows.length}>
              <Button theme="secondary" type="outline" size="extrasmall"
                onClick={() => {setError(''); setEditingIds(selectedRows.map(row => row.id));}}>Изменить номера</Button>
              <Button theme="error" type="outline" size="extrasmall" prefix={<Icon component="Delete16"/>}
                onClick={() => {setError(''); setDeletingIds(selectedRows.map(row => row.id));}}>Удалить выбранные</Button>
            </DirectoryBulkBar>}
            <Table columns={columns} rowKey="id" isBgWhite isFixedRowHeight noData="Ничего не найдено"
              data={pageRows} onSortChange={(column, order) => {setSort({key: column.key, order}); setPage(1);}}
              paginationConfig={{current: currentPage, pageSize, total: visible.length}}
              onPaginationChange={(value, size) => {setPage(value); setPageSize(size);}}/>
          </div>
        </> : <div className="department-list-empty outgoing-number-list-empty">
          <img src="./assets/group-of-numbers-200.svg" alt="" width="200" height="200"/>
          <Typography>{formatHint('Объединяйте виртуальные номера в списки и используйте их в обзвонах')}</Typography>
          {addButton}
        </div>}
      </main>}
    {!!editingIds.length && <EditNumbersDialog lists={lists.filter(row => editingIds.includes(row.id))} directory={directory}
      onCancel={() => {setEditingIds([]); setError('');}} onSave={saveEditedNumbers}/>}
    {!!deleting.length && <DeleteListsDialog deleting={deleting} lists={lists} references={references}
      onCancel={() => {setDeletingIds([]); setError('');}} onConfirm={confirmDelete}/>}
    {notice && !error && <div className="department-toast" role="status">{notice}</div>}
    {error && <div className="department-toast" role="alert">{error}</div>}
  </>;
}
