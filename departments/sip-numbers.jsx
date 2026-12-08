import React, {useEffect, useRef, useState} from 'react';
import {Alert, Button, Checkbox, Icon, Modal, Popup, Radio, RadioGroup, Switch, Table, TextField} from '@comagic/ui';
import {demoDepartmentDirectory, departmentStorageKey, employeeEmail} from './department-defaults.js';
import {DirectoryBulkBar, directorySelectionColumn} from './department-list.jsx';
import {outboundPhones} from './external-pbx-data.js';
import {Choice, DialLimitCounter, Hint, Notice, OverflowText, formatHint, ico} from './form-controls.jsx';
import {loadOutgoingNumberLists, normalizeOutgoingLists, outgoingListDirectory, outgoingListsKey,
  sharedOutgoingPhones, validateNumberEdit} from './outgoing-number-lists-data.js';
import OutgoingCallRules, {hasOutgoingErrors, outgoingFallbackPhone, outgoingModeLabel} from './external-pbx-outgoing.jsx';
import OutgoingNumberEdit, {companyPhones} from './outgoing-number-edit.jsx';
import {applyNumberEdit, automaticPhones, otherRegions, outgoingPhoneKey, outgoingRegions, usesAutomaticNumbers,
  uniquePhones} from './outgoing-call-rules.js';
import {editableSipTargets, editSipRegions, excludeCompanyPhone, migrateSipOutgoing, readSavedSipRows, sipDirections as directions,
  sipOutboundEnabled as outboundEnabled, sipStorageKey as storageKey} from './sip-outgoing-rules.js';
import {sipDemoEmployees, sipDemoLines} from './sip-numbers-demo.js';
import {csvExport, xlsxExport} from './virtual-pbx-export.js';
import './sip-numbers.css';

const title = 'SIP-номера';
const server = 'pbx.uiscom.ru';
const port = '5060';
const automaticRules = [
  'Фиксированный для абонента', 'Региональный фиксированный для абонента', 'Региональный случайный', 'Случайный',
];
const dash = '—';
const collator = new Intl.Collator('ru', {numeric: true, sensitivity: 'base'});
const shortDate = new Intl.DateTimeFormat('ru', {dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Moscow'});
const demoRegistration = [{id: 'demo', agent: 'UIS Softphone (демо)', ip: '192.0.2.21',
  date: shortDate.format(new Date('2026-12-04T08:10:00Z'))}];
const directoryOptions = entries => entries.map(({id, name}) => ({value: id, label: name}));
const demoPassword = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16);
const ruleLabel = row => outboundEnabled(row) ? outgoingModeLabel(row.outgoing.mode) : dash;
const outgoingNumber = row => outboundEnabled(row) ? outgoingFallbackPhone(row.outgoing) || dash : dash;
const managesSoftphone = row => outboundEnabled(row) && row.outgoing.mode === 'fixed' && row.softphone;
const softphoneNumbers = row => managesSoftphone(row) ? row.softphonePhones.join(', ') || dash : dash;
const hasSubstitution = row => outboundEnabled(row) && usesAutomaticNumbers(row.outgoing);
const substitution = row => hasSubstitution(row) ? 'Включена' : dash;
const substitutionSelectionHint = 'Выберите только номера с включённой автоподменой номеров';
const canOwnLine = (employeeId, lineId, rows) =>
  rows.filter(row => row.id !== lineId && row.employeeId === employeeId).length < 3;
const statusText = row => row.registered ? 'Зарегистрирован' : 'Не зарегистрирован';
const sipAddress = row => '?sip=' + encodeURIComponent(row.id);

function readRows(employees) {
  const saved = readSavedSipRows();
  const demoEmployeeIds = new Set(sipDemoEmployees.map(employee => employee.id));
  const rows = saved ?? employees.filter(employee => !demoEmployeeIds.has(employee.id)).map((employee, index) => ({
    id: employee.id, employeeId: employee.id, number: String(4900000 + index).padStart(8, '0'),
    registered: index % 3 === 0 && index % 5 !== 4,
    registrations: index % 3 === 0 && index % 5 !== 4 ? demoRegistration : [],
    active: index % 5 !== 4, multi: index % 4 !== 3, channels: index % 2 + 1,
    password: 'Demo-SIP-' + (index + 1), direction: directions[index % 5 === 4 ? 1 : 0],
    mode: index % 3 === 1 ? 'automatic' : 'fixed', rule: automaticRules[index % automaticRules.length],
    outgoingPhone: outboundPhones[index % outboundPhones.length],
    softphone: index % 3 === 0,
    softphonePhones: [outboundPhones[index % outboundPhones.length]],
  }));
  const knownIds = new Set(rows.map(row => row.id));
  const fixtures = sipDemoLines(loadOutgoingNumberLists()).filter(row => !knownIds.has(row.id));
  return [...rows, ...fixtures].filter(row => !row.deleted).map(({mode, rule, outgoingPhone, substitution, regionRules, ...row}) => ({
    ...row, registrations: row.registrations ?? (row.registered ? demoRegistration : []),
    outgoing: normalizeOutgoingLists(migrateSipOutgoing({...row, mode, rule, outgoingPhone, substitution, regionRules})),
  }));
}

function loadSipDirectory() {
  const employees = outgoingListDirectory().companyEmployees.filter(employee => employee.licenses?.includes('ВАТС'));
  let departments = demoDepartmentDirectory;
  try { departments = JSON.parse(localStorage.getItem(departmentStorageKey))?.departments ?? departments; } catch {}
  return {employees: [...employees, ...sipDemoEmployees], departments: departments.filter(row => !row.kind || row.kind === 'company')};
}

function Info({label, text}) {
  return <Hint maxWidth={320} text={text}>
    <button type="button" className="field-info" aria-label={label}>{ico('info_20')}</button>
  </Hint>;
}

function IconAction({label, icon, onClick}) {
  return <button type="button" className="department-table-action" title={label} aria-label={label} onClick={onClick}>
    <Icon component={icon}/>
  </button>;
}

function SipTableChannels({number, value, onStep}) {
  return <div className="sip-table-channels">
    <span>{value}</span>
    <div className="sip-table-channel-arrows">
      <button type="button" disabled={value >= 2} onClick={() => onStep(1)}
        aria-label={`Увеличить канальность SIP ${number}`}>{ico('arrow-up-20')}</button>
      <button type="button" disabled={value <= 1} onClick={() => onStep(-1)}
        aria-label={`Уменьшить канальность SIP ${number}`}>{ico('arrow-down-20')}</button>
    </div>
  </div>;
}

function SipSwitch({label, visibleLabel = true, ...props}) {
  return <Switch {...props} ref={button => button?.setAttribute('aria-label', label)}>
    {visibleLabel ? label : undefined}
  </Switch>;
}

const multiHint = 'Один SIP-номер можно использовать на нескольких устройствах одновременно.';
const channelHint = 'Сколько звонков одновременно может принимать SIP-номер.';
const invalidCallSettings = (row, lists) => outboundEnabled(row) &&
  (hasOutgoingErrors(row.outgoing, lists) || (managesSoftphone(row) && !row.softphonePhones.length));

function SipCallSettings({form, field, onCopy, rows, numberLists, onListsChange, attempted}) {
  const [copyOpen, setCopyOpen] = useState(false);
  const [source, setSource] = useState('');
  const phones = uniquePhones([...form.softphonePhones, ...companyPhones()]);
  const lineOptions = rows.filter(row => row.id !== form.id).map(row => ({value: row.id, label: row.number}));

  function copySettings() {
    const row = rows.find(row => row.id === source);
    if (!row) return;
    const {direction, outgoing, softphone, softphonePhones} = row;
    onCopy({direction, outgoing, softphone, softphonePhones});
    setCopyOpen(false);
  }

  return <>
    <div className="sip-numbers-section-heading">
      <h2>Основные параметры</h2>
      <button type="button" className="text-link sip-copy-settings" disabled={!lineOptions.length}
        onClick={() => {setSource(''); setCopyOpen(true);}}>Скопировать настройки другого SIP-номера</button>
    </div>
    <Choice label="Направление связи" value={form.direction} onChange={value => field('direction', value)} options={directions} required/>
    {outboundEnabled(form) && <OutgoingCallRules rules={form.outgoing} attempted={attempted}
      onChange={value => field('outgoing', value)} numberLists={numberLists} onListsChange={onListsChange}/>}
    {outboundEnabled(form) && form.outgoing.mode === 'fixed' && <>
      <SipSwitch label="Управление АОН в софтфоне" checked={form.softphone} onChange={value => field('softphone', value)}/>
      {form.softphone && <>
        <Choice label="Номера" value={form.softphonePhones} onChange={value => field('softphonePhones', value)} options={phones}
          multiple search showRequired error={attempted && !form.softphonePhones.length ? 'Выберите хотя бы один номер' : undefined}/>
        <Notice>Сотрудник сможет выбрать один из этих номеров для исходящего звонка в софтфоне UIS.</Notice>
      </>}
    </>}
    {copyOpen && <Modal visible title="Скопировать настройки SIP-номера" width={420}
      onCancel={() => setCopyOpen(false)} onOk={copySettings} okText="Скопировать" cancelText="Отменить"
      okButtonProps={{disabled: !source}}>
      <Choice label="SIP-номер" value={source} options={lineOptions} onChange={setSource} showRequired search/>
    </Modal>}
  </>;
}

const massActions = {
  aon: {label: 'Изменить АОН', title: 'Редактирование АОН SIP-номеров', message: 'АОН выбранных SIP-номеров обновлён'},
  channels: {label: 'Настроить канальность', title: 'Настройка канальности', message: 'Канальность выбранных SIP-номеров обновлена'},
  multi: {label: 'Настроить мультитерминальность', title: 'Настройка мультитерминальности',
    message: 'Мультитерминальность выбранных SIP-номеров обновлена'},
};

function SipBulkSettings({type, selected, rows, ownerName, numberLists, onListsChange, onCancel, onSave}) {
  const [form, setForm] = useState(() => ({
    channels: 2, multi: true, direction: directions[0], softphone: false, softphonePhones: [],
    outgoing: normalizeOutgoingLists({mode: 'fixed', scope: 'all', fixedPhone: '', defaultPhone: ''}),
  }));
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState('');
  const body = useRef(null);
  const field = (key, value) => setForm(current => ({...current, [key]: value}));

  function submit() {
    setAttempted(true);
    if (type === 'aon' && invalidCallSettings(form, numberLists)) {
      requestAnimationFrame(() => body.current?.querySelector('.cmgui-select-error')?.scrollIntoView({block: 'center'}));
      return;
    }
    const {direction, outgoing, softphone, softphonePhones} = form;
    const patch = type !== 'aon' ? {[type]: form[type]}
      : outboundEnabled(form) ? {direction, outgoing, softphone, softphonePhones} : {direction};
    onSave(patch, setError);
  }

  return <Modal visible title={massActions[type].title} width={type === 'aon' ? 720 : 460}
    onCancel={onCancel} onOk={submit} okText="Сохранить" cancelText={type === 'aon' ? 'Отменить' : 'Отмена'}>
    <div className="pbx-stack sip-bulk-settings" ref={body}>
      {type === 'channels' && <>
        <span>Для всех выбранных SIP-номеров будет применена одна канальность.</span>
        <div className="pbx-inline">
          <span>Канальность</span><Info label="О канальности" text={channelHint}/>
          <DialLimitCounter value={form.channels} max={2} onChange={value => field('channels', value)}
            decreaseLabel="Уменьшить канальность" increaseLabel="Увеличить канальность"/>
        </div>
      </>}
      {type === 'multi' && <>
        <span>Для всех выбранных SIP-номеров:</span>
        <RadioGroup className="sip-bulk-radio" value={form.multi ? 'on' : 'off'}
          onChange={event => field('multi', event.target.value === 'on')}>
          <Radio value="on">Включить мультитерминальность</Radio>
          <Radio value="off">Выключить мультитерминальность</Radio>
        </RadioGroup>
        <Notice>{multiHint}</Notice>
      </>}
      {type === 'aon' && <>
        <Notice>{`Выбраны: ${selected.map(ownerName).join(', ')}. Настройки исходящих звонков выбранных SIP-номеров будут обновлены.`}</Notice>
        <SipCallSettings form={form} field={field} onCopy={copy => setForm(current => ({...current, ...copy}))}
          rows={rows} numberLists={numberLists} onListsChange={onListsChange} attempted={attempted}/>
      </>}
      {error && <Notice error>{error}</Notice>}
    </div>
  </Modal>;
}

function SettingsForm({initial, employees, rows, update, navigate, numberLists, onListsChange}) {
  const [form, setForm] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [mailPassword, setMailPassword] = useState(false);
  const saved = useRef(false);
  const formRef = useRef(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  useEffect(() => window.unsavedChanges.guardNavigation(() => dirty && !saved.current, undefined, {warnOnUnload: true}), [dirty]);

  function field(key, value) {
    setForm(current => ({...current, [key]: value}));
  }

  function leave() {
    const close = () => {
      saved.current = true;
      navigate();
    };
    if (dirty) window.unsavedChanges.confirm(close);
    else close();
  }

  function submit(event) {
    event.preventDefault();
    if (!owner || !canOwnLine(form.employeeId, form.id, rows) || !form.password.trim() ||
      invalidCallSettings(form, numberLists)) {
      setAttempted(true);
      requestAnimationFrame(() => formRef.current?.querySelector('[data-sip-error], .cmgui-text-field-error, .cmgui-select-error')?.scrollIntoView({block: 'center'}));
      return;
    }
    if (update(current => {
      const line = current.find(row => row.id === form.id);
      if (!line) return 'Этот SIP-номер уже удалён';
      if (!loadSipDirectory().employees.some(employee => employee.id === form.employeeId)) return 'У сотрудника нет лицензии ВАТС';
      if (!canOwnLine(form.employeeId, form.id, current)) return 'У сотрудника уже три SIP-номера';
      if (invalidCallSettings(form, loadOutgoingNumberLists())) return 'Проверьте настройки исходящих звонков';
      return current.map(row => row.id === form.id
        ? {...form, registrations: line.registrations, registered: form.active && line.registered}
        : row);
    }, mailPassword ? 'Настройки сохранены. Отправка пароля показана в прототипе' : 'Настройки SIP-номера сохранены')) {
      saved.current = true;
      navigate();
    }
  }

  const employeesForLine = employees.filter(employee => employee.id === form.employeeId ||
    canOwnLine(employee.id, form.id, rows));
  const owner = employees.find(employee => employee.id === form.employeeId);

  return <main className="department-page sip-numbers-form">
    <header>
      <button type="button" className="back" aria-label="Назад к SIP-номерам" onClick={leave}>{ico('arrow-left-16')}</button>
      <h1>Редактирование SIP-номера</h1>
    </header>
    <form ref={formRef} onSubmit={submit} noValidate>
      <section className="card pbx-stack">
        <h2>Основные параметры</h2>
        <SipSwitch label="SIP-номер активен" checked={form.active} onChange={value => field('active', value)}/>
        <div className="pbx-inline">
          <SipSwitch label="Мультитерминальность" checked={form.multi} onChange={value => field('multi', value)}/>
          <Info label="О мультитерминальности" text={multiHint}/>
        </div>
        <div className="pbx-inline">
          <span>Канальность</span><Info label="О канальности" text={channelHint}/>
          <DialLimitCounter value={form.channels} max={2} onChange={value => field('channels', value)}
            decreaseLabel="Уменьшить канальность" increaseLabel="Увеличить канальность"/>
        </div>
        <Choice label="Сотрудник" value={form.employeeId} onChange={value => {field('employeeId', value); setMailPassword(false);}}
          options={directoryOptions(employeesForLine)} required search
          error={attempted && (!owner ? 'Выберите сотрудника' : !canOwnLine(form.employeeId, form.id, rows)
            ? 'У сотрудника уже три SIP-номера' : undefined)}/>
      </section>

      <section className="card pbx-stack">
        <h2>Учётные данные</h2>
        <dl className="sip-credentials">
          <dt>SIP-номер</dt><dd>{form.number}</dd>
          <dt>Сервер</dt><dd>{server}</dd>
          <dt>Порт</dt><dd>{port}</dd>
        </dl>
        <div className="pbx-inline">
          <TextField label="Пароль" required width={340} type={passwordVisible ? 'text' : 'password'} value={form.password}
            validation={attempted && !form.password.trim() ? 'error' : undefined}
            notificationText={attempted && !form.password.trim() ? 'Введите пароль' : undefined}
            onChange={event => field('password', event.target.value)}
            suffix={<button type="button" className="department-table-action"
              aria-label={passwordVisible ? 'Скрыть пароль' : 'Показать пароль'}
              onClick={() => setPasswordVisible(!passwordVisible)}>
              <img src={`../assets/icons/${passwordVisible ? 'hide' : 'show'}_20.svg`} alt=""/>
            </button>}/>
          <IconAction label="Сгенерировать пароль" icon="Restore20"
            onClick={() => {field('password', demoPassword()); setGenerated(true); setPasswordVisible(true);}}/>
        </div>
        {generated && <Checkbox checked={mailPassword} disabled={!owner || !employeeEmail(owner)}
          label="После сохранения отправить пароль на почту сотрудника" onChange={event => setMailPassword(event.target.checked)}/>}
      </section>

      <section className="card pbx-stack">
        <SipCallSettings form={form} field={field} onCopy={copy => setForm(current => ({...current, ...copy}))}
          rows={rows} numberLists={numberLists} onListsChange={onListsChange} attempted={attempted}/>
      </section>

      <section className="card pbx-stack">
        <h2>Последние регистрации</h2>
        <Table data={initial.registrations} rowKey="id"
          noData="Нет регистраций" isBgWhite paginationConfig={{pageSize: 10, total: initial.registrations.length, showGoToPage: true}} columns={[
            {title: 'User Agent', key: 'agent', dataIndex: 'agent'},
            {title: 'IP', key: 'ip', dataIndex: 'ip', width: 132},
            {title: 'Дата/Время', key: 'date', dataIndex: 'date', width: 168},
          ]}/>
      </section>
      <footer className="pbx-inline">
        <Button htmlType="submit">Сохранить</Button>
        <Button theme="secondary" type="outline" onClick={leave}>Отменить</Button>
      </footer>
    </form>
  </main>;
}

export default function SipNumbers() {
  const [{employees, departments}] = useState(loadSipDirectory);
  const [rows, setRows] = useState(() => readRows(employees));
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [selected, setSelected] = useState([]);
  const [outgoingFilter, setOutgoingFilter] = useState([]);
  const [numberLists, setNumberLists] = useState(() => loadOutgoingNumberLists());
  const [bulkEditing, setBulkEditing] = useState(false);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const [sort, setSort] = useState({key: 'number', order: 'asc'});
  const [exportOpen, setExportOpen] = useState(false);
  const [action, setAction] = useState(null);
  const [deletingSip, setDeletingSip] = useState(null);
  const [notice, setNotice] = useState(() => {
    try {
      const message = sessionStorage.getItem(storageKey + '-message');
      sessionStorage.removeItem(storageKey + '-message');
      return message ?? '';
    } catch {
      return '';
    }
  });
  const ownerById = new Map(employees.map(employee => [employee.id, employee]));
  const editingId = new URLSearchParams(location.search).get('sip');
  const editing = rows.find(row => row.id === editingId);
  const ownerName = row => ownerById.get(row.employeeId)?.name || dash;
  const extension = row => ownerById.get(row.employeeId)?.number || dash;
  const display = {
    registered: statusText, number: row => row.number, employee: ownerName, extension, rule: ruleLabel,
    outgoing: outgoingNumber, softphone: softphoneNumbers, substitution,
    channels: row => row.channels, multi: row => row.multi ? 'Включена' : 'Выключена',
    direction: row => row.direction, active: row => row.active ? 'Активен' : 'Отключён',
  };

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    function refresh(event) {
      if (event.key === outgoingListsKey || event.key === null) setNumberLists(loadOutgoingNumberLists());
      if (!editingId && (event.key === storageKey || event.key === null)) setRows(readRows(employees));
    }
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [editingId, employees]);

  function update(transform, message, onError = setNotice) {
    try {
      const next = transform(readRows(employees));
      if (typeof next === 'string') {
        onError(next);
        return false;
      }
      const deleted = (readSavedSipRows() ?? []).filter(row => row.deleted);
      localStorage.setItem(storageKey, JSON.stringify([...next, ...deleted]));
      setRows(next.filter(row => !row.deleted));
      if (message) {
        setNotice(message);
        if (editing) {
          try { sessionStorage.setItem(storageKey + '-message', message); } catch {}
        }
      }
      return true;
    } catch {
      onError('Не удалось сохранить изменения');
      return false;
    }
  }

  const needle = query.trim().toLocaleLowerCase('ru');
  const digits = /^[+\d()\s.-]+$/.test(needle) ? needle.replace(/\D/g, '') : '';
  const members = departments.find(row => row.id === department)?.members;
  const outgoingPhones = companyPhones();
  const filterKeys = new Set(outgoingFilter.map(outgoingPhoneKey));
  const filtered = rows.filter(row => {
    if (filterKeys.size && (!outboundEnabled(row) ||
      !automaticPhones(row.outgoing, numberLists, outgoingPhones).some(phone => filterKeys.has(outgoingPhoneKey(phone))))) return false;
    if (members && !members.includes(row.employeeId)) return false;
    return !needle || ownerName(row).toLocaleLowerCase('ru').includes(needle) ||
      (digits && [row.number, extension(row), outgoingNumber(row)].some(value => String(value).replace(/\D/g, '').includes(digits)));
  });
  if (sort.order) filtered.sort((a, b) => (sort.order === 'desc' ? -1 : 1) * collator.compare(display[sort.key](a), display[sort.key](b)));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / size)));
  const visible = filtered.slice((currentPage - 1) * size, currentPage * size);
  const selectedRows = rows.filter(row => selected.includes(row.id));
  const selectedIds = selectedRows.map(row => row.id);
  const bulkTargets = editableSipTargets(selectedRows);
  const excludeTargets = editableSipTargets(selectedRows, outgoingPhones);
  const regionalTargets = bulkTargets.some(row => row.outgoing.scope === 'regions');
  const containsWithoutSubstitution = selectedRows.some(row => !hasSubstitution(row));
  const containsListTargets = selectedRows.some(row => hasSubstitution(row) &&
    (row.outgoing.scope === 'list' || (row.outgoing.scope === 'regions' && row.outgoing.regionSource === 'lists')));

  function replacementDefaults(targets, source) {
    const sourceKey = outgoingPhoneKey(source);
    const affected = targets.filter(row => row.outgoing.scope === 'all' &&
      outgoingPhoneKey(outgoingFallbackPhone(row.outgoing)) === sourceKey);
    if (affected.length) return sharedOutgoingPhones(affected).filter(phone => outgoingPhoneKey(phone) !== sourceKey);
  }

  function saveBulkNumbers(edit) {
    let error = '';
    const ok = update(current => {
      const selected = current.filter(row => selectedIds.includes(row.id));
      if (selected.some(row => !hasSubstitution(row))) return substitutionSelectionHint;
      const excluding = edit.action === 'exclude';
      const available = companyPhones();
      const targets = editableSipTargets(selected, excluding ? available : []);
      const previous = excluding ? excludeTargets : bulkTargets;
      if (selected.length !== selectedIds.length || targets.length !== previous.length ||
          targets.some(row => !previous.some(target => target.id === row.id))) return 'Выбранные SIP-номера изменились. Откройте окно заново';
      const invalid = validateNumberEdit(sharedOutgoingPhones(targets), edit, available);
      if (invalid) return invalid;
      if (edit.action === 'add' && targets.some(row => row.outgoing.scope === 'regions') && !edit.regions.length) {
        return 'Выберите хотя бы один регион';
      }
      const defaults = excluding ? replacementDefaults(targets, edit.source) : undefined;
      if (defaults && !defaults.includes(edit.replacementDefault)) return 'Выберите новый номер по умолчанию';
      const changed = new Map();
      for (const row of targets) {
        if (row.outgoing.scope === 'all') {
          if (row.phones.length <= 1) return 'Оставьте хотя бы один номер для автоподмены';
          const outgoing = excludeCompanyPhone(row.outgoing, edit.source, edit.replacementDefault);
          if (hasOutgoingErrors(outgoing, [])) return 'Проверьте номер по умолчанию в настройках SIP-номера ' + row.number;
          changed.set(row.id, outgoing);
          continue;
        }
        const outgoing = row.outgoing.scope === 'regions' ? editSipRegions(row.outgoing, edit)
          : {...row.outgoing, allowedPhones: applyNumberEdit(row.outgoing.allowedPhones, edit)};
        if (hasOutgoingErrors(outgoing, [])) return 'После изменения у SIP-номера ' + row.number + ' останется правило без номеров';
        if (JSON.stringify(outgoing) !== JSON.stringify(row.outgoing)) changed.set(row.id, outgoing);
      }
      return changed.size ? current.map(row => changed.has(row.id) ? {...row, outgoing: changed.get(row.id)} : row)
        : 'Номера для автоподмены не изменились';
    }, 'Номера для автоподмены обновлены', value => {error = value;});
    if (ok) setBulkEditing(false);
    return error;
  }
  function saveBulkSettings(values, onError) {
    const ids = new Set(action.ids);
    if (update(current => {
      if (current.filter(row => ids.has(row.id)).length !== ids.size) return 'Выбранные SIP-номера изменились. Откройте окно заново';
      if (action.type === 'aon' && values.outgoing && invalidCallSettings(values, loadOutgoingNumberLists())) {
        return 'Проверьте настройки исходящих звонков';
      }
      return current.map(row => ids.has(row.id) ? {...row, ...values} : row);
    }, massActions[action.type].message, onError)) setAction(null);
  }

  function confirmDeleteSip() {
    const {id, number} = deletingSip;
    if (update(current => current.map(row => row.id === id ? {id, deleted: true} : row),
      'SIP-номер ' + number + ' удалён')) {
      setSelected(current => current.filter(item => item !== id));
      setDeletingSip(null);
    }
  }

  function patch(id, changes) {
    update(current => current.map(row => row.id === id ? {...row, ...changes(row)} : row));
  }

  const definitions = [
    {key: 'registered', title: 'Статус регистрации', width: 48, align: 'center', render: row =>
      <Hint text={statusText(row)}><span role="img" tabIndex={0} aria-label={statusText(row)}
        className={row.registered ? 'sip-status is-registered' : 'sip-status'}/></Hint>},
    {key: 'number', title: 'SIP-номер', width: 115, render: row =>
      <a className="virtual-cell-link sip-number-link" href={sipAddress(row)}>{row.number}</a>},
    {key: 'employee', title: 'Сотрудник', width: 200, render: row => ownerById.has(row.employeeId)
      ? <a className="virtual-cell-link" href={'../employees/?employee=' + encodeURIComponent(row.employeeId)}
        target="_blank" rel="noopener">{ownerName(row)}</a> : dash},
    {key: 'extension', title: 'Внутренний номер', width: 112},
    {key: 'rule', title: 'Правило исходящих звонков', width: 164},
    {key: 'outgoing', title: 'Номер при исходящем звонке', width: 158},
    {key: 'softphone', title: 'Управление номером для исходящего вызова в софтфоне', width: 220},
    {key: 'substitution', title: 'Автоматическая подстановка номеров', width: 198},
    {key: 'channels', title: 'Канальность', width: 112, render: row =>
      <SipTableChannels number={row.number} value={row.channels}
        onStep={step => patch(row.id, current => ({channels: Math.min(2, Math.max(1, current.channels + step))}))}/>},
    {key: 'multi', title: 'Мультитерминальность', width: 174, render: row => <div className="sip-cell-control">
      {display.multi(row)}<IconAction label={'Изменить мультитерминальность SIP ' + row.number}
        icon="Edit20" onClick={() => patch(row.id, current => ({multi: !current.multi}))}/></div>},
    {key: 'direction', title: 'Разрешённые направления связи', width: 200},
    {key: 'active', title: 'SIP-номер активен'},
  ];
  const columns = [
    {...directorySelectionColumn(visible, selected, setSelected, row => row.number), fixed: 'left'},
    ...definitions.filter(column => column.key !== 'active').map(({key, title, render, ...column}) => ({...column, key,
      title: key === 'registered' ? <span className="department-visually-hidden">{title}</span> : title,
      sorter: key !== 'direction', sortOrder: sort.key === key && sort.order,
      render: (_, row) => render ? render(row) : <OverflowText text={String(display[key](row))}/> })),
    {key: 'actions', width: 128, fixed: 'right', onHeaderCell: () => ({'aria-label': 'Действия'}),
      render: (_, row) => <div className="department-row-actions sip-row-actions">
        <SipSwitch label={'Активность SIP ' + row.number} visibleLabel={false} checked={row.active}
          onChange={active => patch(row.id, current => ({active, registered: active && current.registered}))}/>
        <a className="department-table-action" href={sipAddress(row)} aria-label={'Настроить SIP ' + row.number}
          title="Настроить"><Icon component="Settings20"/></a>
        <IconAction icon="Delete20" label={'Удалить SIP ' + row.number} onClick={() => setDeletingSip(row)}/>
      </div>},
  ];

  async function download(format) {
    setExportOpen(false);
    const columns = definitions.map(column => column.title);
    const data = (selectedIds.length ? selectedRows : filtered).map(row => definitions.map(({key}) => display[key](row)));
    try {
      if (format === 'csv') csvExport(data, {name: title, columns});
      else await xlsxExport(data, {name: title, columns, sheetName: title});
    } catch {
      setNotice('Не удалось выгрузить SIP-номера');
    }
  }

  return <>
    <prototype-rail/>
    {editing ? <SettingsForm initial={editing} employees={employees} rows={rows} update={update}
      numberLists={numberLists} onListsChange={setNumberLists} navigate={() => location.assign('./')}/> :
      <main className="department-page department-list-page sip-numbers-page">
        <header className="department-list-title">
          <h1>{title}</h1>
          <Popup trigger="click" placement="bottomRight" visible={exportOpen} onVisibleChange={setExportOpen}
            className="virtual-export-popup" content={<div className="virtual-export-menu">
              <button type="button" onClick={() => download('xlsx')}>Скачать в XLSX</button>
              <button type="button" onClick={() => download('csv')}>Скачать в CSV</button>
            </div>}>
            <button type="button" className="virtual-number-icon virtual-download-button" aria-label="Скачать SIP-номера" disabled={!filtered.length}>
              <Icon component="Download16"/>
            </button>
          </Popup>
        </header>
        <div className="sip-numbers-filters">
          <TextField aria-label="Найти SIP" placeholder="Найти SIP" width={260} clearable prefix={<Icon component="Search20"/>}
            value={query} onChange={event => {setQuery(event.target.value); setPage(1);}} onClear={() => {setQuery(''); setPage(1);}}/>
          <Choice label="Отдел" width={260} value={department} options={directoryOptions(departments)}
            onChange={value => {setDepartment(value); setPage(1);}} search/>
          <Choice label="Номера для автоподмены" width={260} value={outgoingFilter}
            options={uniquePhones([...outgoingPhones, ...rows.filter(outboundEnabled)
              .flatMap(row => automaticPhones(row.outgoing, numberLists, outgoingPhones))])}
            multiple search onChange={value => {setOutgoingFilter(value); setPage(1);}}/>
        </div>
        <div className="department-list-card sip-numbers-table" role="region" aria-label={title}>
          {!!selectedIds.length && <DirectoryBulkBar count={selectedIds.length} fixedHeader>
            {Object.entries(massActions).map(([type, {label}]) =>
              <Button key={type} theme="secondary" type="outline" size="extrasmall"
                onClick={() => setAction({type, ids: selectedIds})}>{label}</Button>)}
            <Hint text={containsWithoutSubstitution ? substitutionSelectionHint : undefined}
              visible={containsWithoutSubstitution ? undefined : false}>
              <span className="sip-bulk-action" tabIndex={containsWithoutSubstitution ? 0 : undefined}
                aria-label={containsWithoutSubstitution ? substitutionSelectionHint : undefined}>
                <Button theme="secondary" type="outline" size="extrasmall" disabled={containsWithoutSubstitution}
                  onClick={() => setBulkEditing(true)}>Изменить номера для автоподмены</Button>
              </span>
            </Hint>
          </DirectoryBulkBar>}
          <Table data={visible} columns={columns} rowKey="id" isBgWhite isFixedRowHeight noData={rows.length ? 'Ничего не найдено' : 'Нет SIP-номеров'}
            onSortChange={(column, order) => {setSort({key: column.key, order}); setPage(1);}}
            paginationConfig={{current: currentPage, pageSize: size, total: filtered.length, showGoToPage: true}}
            onPaginationChange={(value, pageSize) => {setPage(value); setSize(pageSize);}}/>
        </div>
      </main>}
    {bulkEditing && <OutgoingNumberEdit title="Изменить номера для автоподмены" countText={`Выбрано SIP-номеров: ${selectedRows.length}`}
      targets={bulkTargets} excludeTargets={excludeTargets}
      defaultChoices={source => replacementDefaults(excludeTargets, source)} directory={outgoingListDirectory()} noShared="В доступных для изменения SIP-номерах нет общих номеров"
      regionOptions={regionalTargets ? [...outgoingRegions, otherRegions] : undefined}
      onCancel={() => setBulkEditing(false)} onSave={saveBulkNumbers}
      footer={containsListTargets && <Alert type="warning" width="100%" withIcon
        description={formatHint('Среди выбранных есть SIP-номера, для которых автоподмена берёт номера из списков. Состав этих списков редактируется отдельно.')}
        footer={<Button theme="secondary" type="ghost" size="extrasmall" noPadding suffix={<Icon component="ArrowRight16"/>}
          onClick={() => window.open('../outgoing-number-lists/', '_blank', 'noopener')}>
          Перейти в списки исходящих номеров
        </Button>}/>}/>}
    {action && <SipBulkSettings type={action.type} selected={rows.filter(row => action.ids.includes(row.id))}
      rows={rows} ownerName={ownerName} numberLists={numberLists} onListsChange={setNumberLists}
      onCancel={() => setAction(null)} onSave={saveBulkSettings}/>}
    {deletingSip && <Modal visible width={420} title="Удаление SIP-номера" onCancel={() => setDeletingSip(null)}
      onOk={confirmDeleteSip} okText="Удалить" cancelText="Отменить" okButtonProps={{theme: 'error'}}>
      <p>Удалить SIP-номер {deletingSip.number}?</p>
    </Modal>}
    {notice && <div className="department-toast" role="status">{notice}</div>}
  </>;
}
