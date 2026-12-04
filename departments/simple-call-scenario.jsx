import React, {useEffect, useRef, useState} from 'react';
import {Button, Icon, Modal, Radio, RadioGroup, Switch, Textarea, TextField} from '@comagic/ui';
import {demoDepartmentDirectory, departmentStorageKey, employeeEmail, withDemoPbxGroups} from './department-defaults.js';
import {loadPbx} from './external-pbx-data.js';
import {outgoingListDirectory} from './outgoing-number-lists-data.js';
import {Choice, Hint, formatHint} from './form-controls.jsx';
import VoicemailRecipients from './voicemail-recipients.jsx';
import './simple-call-scenario.css';

const width = 340;
const destinations = [
  ['employee', 'Сотрудник'], ['manager', 'Персональный менеджер'], ['department', 'Отдел'],
  ['group', 'Группа номеров'], ['pbx', 'Внешняя АТС'],
];
const outcomes = [
  ['finish', 'Завершить звонок'], ['apology', 'Извиниться и попросить перезвонить'], ['voicemail', 'Перевести на голосовую почту'],
  ['employee', 'Перевести на сотрудника'], ['department', 'Перевести на отдел'], ['pbx', 'Перевести на внешнюю АТС'],
];
const callerIds = [{value: 'client', label: 'Номер звонящего'}, {value: 'company', label: 'Номер компании'}];
const schedules = ['Будние дни', 'Рабочее время', 'Выходные дни', 'Праздники', 'Ночная смена'];
const soundTypes = [['default', 'По умолчанию'], ['melody', 'Моя мелодия'], ['speech', 'Синтез речи']];
const optionalSoundTypes = [...soundTypes, ['none', 'Без сообщения']];
const defaultGreeting = 'Здравствуйте!';
const unavailableDepartmentHint = 'В отделе нет сотрудников с лицензией ВАТС. Звонки принимать некому.';

const blankSound = () => ({type: 'default', text: '', file: null});
const blankRoute = () => ({
  type: 'department', target: '', greetingEnabled: false, greeting: blankSound(),
  outcome: 'finish', fallback: '', waiting: '15', message: blankSound(), recipientIds: [],
});

function loadDirectory() {
  const list = outgoingListDirectory();
  let records;
  try {records = JSON.parse(localStorage.getItem(departmentStorageKey));} catch {}
  const departments = withDemoPbxGroups(records ?? {departments: demoDepartmentDirectory}).departments;
  const vatsEmployees = new Set(list.companyEmployees
    .filter(employee => employee.licenses?.includes('ВАТС'))
    .map(employee => employee.id));
  const departmentsWithVats = new Set(departments
    .filter(department => department.members?.some(id => vatsEmployees.has(id)))
    .map(department => department.id));
  const emails = new Map(list.companyEmployees.map(employee => [employee.id, employeeEmail(employee)]));
  const recipients = new Map(Array.from(list.employees, ([id, name]) => [id, {id, name, email: emails.get(id) ?? ''}]));
  const recipientGroups = departments.filter(department => !department.kind || department.kind === 'company')
    .map(({id, name, members}) => ({
      id, name, members: [...new Set(members)].map(member => recipients.get(member)).filter(Boolean),
    })).filter(group => group.members.length);
  const groupedIds = new Set(recipientGroups.flatMap(group => group.members.map(({id}) => id)));
  const unassigned = [...recipients.values()].filter(({id}) => !groupedIds.has(id));
  if (unassigned.length) recipientGroups.push({id: 'without-department', name: 'Без отдела', members: unassigned});
  return {
    employee: list.employees, department: list.departments, departmentsWithVats,
    recipients, recipientGroups,
    companyEmployeeIds: new Set(list.companyEmployees.map(employee => employee.id)),
    group: new Map(departments.filter(item => item.kind === 'group').map(item => [item.id, item.name])),
    pbx: new Map(loadPbx({empty: false}).map(item => [item.id, item.name])),
  };
}

const icon = component => <Icon component={component}/>;

function RequiredField({invalid, children}) {
  return <div className="simple-scenario-field" data-invalid={invalid || undefined}>{children}</div>;
}

function RequiredChoice({invalid, ...props}) {
  return <RequiredField invalid={invalid ?? !props.value}>
    <Choice {...props} width={width} showRequired/>
  </RequiredField>;
}

function Radios({label, items, value, onChange}) {
  return <div className="simple-radio-field">
    {label && <div>{label}</div>}
    <RadioGroup value={value} onChange={event => onChange(event.target.value)} className="simple-radio-options">
      {items.map(([key, text]) => <Radio key={key} value={key}>{text}</Radio>)}
    </RadioGroup>
  </div>;
}

function AudioSettings({label, value, onChange, defaultText, allowSilence = false}) {
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const player = useRef(null);
  const type = value.type === 'none' && !allowSilence ? 'default' : value.type;
  const spoken = type === 'speech' ? value.text.trim() : defaultText;
  function stop() {
    if (player.current) {
      player.current.pause();
      player.current = null;
    }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  }
  useEffect(() => () => stop(), []);
  function preview() {
    if (playing) {
      stop();
      setPlaying(false);
      return;
    }
    setError('');
    const finish = () => setPlaying(false);
    try {
      if (type === 'melody' && value.file) {
        const audio = new Audio(value.file.data);
        player.current = audio;
        audio.onended = finish;
        audio.play().catch(() => {finish(); setError('Не удалось воспроизвести файл');});
      } else {
        const part = new SpeechSynthesisUtterance(spoken);
        part.lang = 'ru-RU';
        part.onend = finish;
        part.onerror = finish;
        speechSynthesis.speak(part);
      }
      setPlaying(true);
    } catch {
      finish();
      setError('Не удалось воспроизвести сообщение');
    }
  }
  async function chooseFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    if (file.size > 2_000_000) {
      setError('Выберите файл до 2 МБ для хранения в прототипе');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onChange({...value, file: {name: file.name, data: reader.result}});
    reader.onerror = () => setError('Не удалось прочитать файл');
    reader.readAsDataURL(file);
  }
  const title = type === 'melody' ? value.file?.name : spoken;
  return <div className="simple-audio-field">
    <Radios label={label} items={allowSilence ? optionalSoundTypes : soundTypes} value={type}
      onChange={type => {stop(); setPlaying(false); onChange({...value, type});}}/>
    {type === 'speech' && <RequiredField invalid={!value.text.trim()}>
      <Textarea label="Текст сообщения" placeholder="Введите текст сообщения" value={value.text} maxLength={500} width={width} required
        onChange={event => onChange({...value, text: event.target.value})}/>
    </RequiredField>}
    {type === 'melody' && <RequiredField invalid={!value.file}>
      <label className="simple-audio-upload">
        {value.file ? 'Заменить мелодию' : 'Загрузить мелодию*'}
        <input type="file" accept="audio/*" required={!value.file} onChange={chooseFile}/>
      </label>
    </RequiredField>}
    {type !== 'none' && title && <div className="simple-audio-preview">
      <span className="simple-audio-image">{icon('Music32')}</span>
      <div><span title={title}>{title}</span>
        <small>{type === 'default' ? 'Мелодия по умолчанию' : type === 'speech' ? 'Синтез речи' : 'Моя мелодия'}</small>
      </div>
      <button type="button" aria-label={playing ? 'Остановить' : 'Прослушать'} onClick={preview}>{icon(playing ? 'Pause20' : 'Play20')}</button>
    </div>}
    {error && <div role="alert">{error}</div>}
  </div>;
}

function TargetField({type, value, update, directory}) {
  if (type === 'manager') return null;
  const label = destinations.find(([id]) => id === type)?.[1];
  const targets = directory[type];
  const unavailable = id => type === 'department' && !directory.departmentsWithVats.has(id);
  const options = Array.from(targets ?? [], ([id, name]) => {
    const disabled = unavailable(id);
    let optionLabel = name;
    if (disabled) {
      optionLabel = <Hint text={unavailableDepartmentHint} maxWidth={300}>
        <span className="simple-unavailable-department" tabIndex={0}
          aria-label={name + '. ' + unavailableDepartmentHint}>{name}</span>
      </Hint>;
    } else if (type === 'employee' && !directory.companyEmployeeIds.has(id)) {
      optionLabel = <span className="simple-external-employee-option">
        <span>{name}</span>
        <Hint text="Внешний сотрудник">
          <span className="simple-external-employee-icon" aria-label="Внешний сотрудник" tabIndex={0}>{icon('Website20')}</span>
        </Hint>
      </span>;
    }
    return {value: id, title: name, label: optionLabel, disabled};
  });
  const blockedSelection = targets?.has(value) && unavailable(value);
  return <RequiredChoice label={label} placeholder={type === 'pbx' ? 'Выберите внешнюю АТС' : undefined}
    value={value} options={options} displayRender={id => targets?.get(id)}
    onChange={update} invalid={!targets?.has(value) || blockedSelection}
    error={blockedSelection ? unavailableDepartmentHint : undefined} search/>;
}

function RouteFields({route, change, directory, label}) {
  return <>
    <RequiredChoice label={label} value={route.type} options={destinations.map(([value, label]) => ({value, label}))}
      onChange={type => change({...route, type, target: ''})}/>
    <TargetField type={route.type} value={route.target} update={target => change({...route, target})} directory={directory}/>
    <Switch checked={route.greetingEnabled} onChange={greetingEnabled => change({...route, greetingEnabled})}>Приветствие для клиента</Switch>
    {route.greetingEnabled && <AudioSettings value={route.greeting} defaultText={defaultGreeting}
      onChange={greeting => change({...route, greeting})}/>}
  </>;
}

function UnansweredFields({route, change, directory, separate}) {
  const label = {
    department: 'Если отдел не отвечает', employee: 'Если сотрудник не отвечает', manager: 'Если менеджер не отвечает',
    group: 'Если никто из группы не отвечает', pbx: 'Если внешняя АТС не отвечает',
  }[route.type];
  const transfers = ['employee', 'department', 'pbx'].includes(route.outcome);
  const audio = window.virtualPbxDirectory.unansweredMessages[route.outcome];
  const recipientIds = validRecipientIds(route, directory);
  return <>
    {separate && <h2>{label}</h2>}
    <RequiredChoice label={label} value={route.outcome} options={outcomes.map(([value, label]) => ({value, label}))}
      onChange={outcome => change({...route, outcome, fallback: ''})}/>
    {route.outcome === 'voicemail' && <RequiredField invalid={!recipientIds.length}>
      <VoicemailRecipients value={recipientIds} recipients={directory.recipients} groups={directory.recipientGroups}
        onChange={nextIds => change({...route, recipientIds: nextIds})}/>
    </RequiredField>}
    {transfers && <>
      <TargetField type={route.outcome} value={route.fallback} update={fallback => change({...route, fallback})} directory={directory}/>
      <RequiredChoice label="Время ожидания ответа" value={route.waiting}
        options={['10','15','20','30','45','60'].map(value => ({value, label: value + ' сек'}))}
        onChange={waiting => change({...route, waiting})}/>
    </>}
    {audio && <AudioSettings key={route.outcome} label={audio.label} value={route.message}
      defaultText={audio.text} allowSilence={transfers} onChange={message => change({...route, message})}/>}
  </>;
}

function validRecipientIds(route, directory) {
  return (route.recipientIds ?? []).filter(id => directory.recipients.get(id)?.email);
}

function namedRoute(route, directory) {
  const recipientIds = validRecipientIds(route, directory);
  return {...route, targetName: directory[route.type]?.get(route.target) ?? '',
    fallbackName: directory[route.outcome]?.get(route.fallback) ?? route.fallback,
    recipientIds,
    recipientEmails: route.outcome === 'voicemail'
      ? [...new Set(recipientIds.map(id => directory.recipients.get(id).email))]
      : [],
  };
}

function restoreRoute(route) {
  return route.outcome === 'number' ? {...route, outcome: 'pbx', fallback: ''} : route;
}

function SimpleScenarioForm({number, scenario, onCancel, onBack, onSaved}) {
  const [directory, setDirectory] = useState(loadDirectory);
  useEffect(() => {
    function refreshDirectory(event) {
      if (event.key === departmentStorageKey || event.key === null) setDirectory(loadDirectory());
    }
    window.addEventListener('storage', refreshDirectory);
    return () => window.removeEventListener('storage', refreshDirectory);
  }, []);
  const [initial] = useState(() => scenario?.simpleSettings ? {
    ...scenario.simpleSettings, work: restoreRoute(scenario.simpleSettings.work), off: restoreRoute(scenario.simpleSettings.off),
  } : {
    name: number ? 'Сценарий для ' + number.number : '', mode: 'always', schedule: 'Будние дни',
    work: blankRoute(), off: blankRoute(), callerId: 'client',
  });
  const [form, setForm] = useState(initial);
  const [showInvalidFields, setShowInvalidFields] = useState(false);
  const [saveError, setSaveError] = useState('');
  const modal = Boolean(number);
  const scheduled = form.mode === 'schedule';
  const dirty = JSON.stringify(initial) !== JSON.stringify(form);
  const saved = useRef(false);
  const fieldsRef = useRef(null);
  useEffect(() => window.unsavedChanges?.guardNavigation(() => dirty && !saved.current), [dirty]);
  useEffect(() => {
    if (!saveError) return;
    const timeout = setTimeout(() => setSaveError(''), 3500);
    return () => clearTimeout(timeout);
  }, [saveError]);
  const patch = (field, value) => setForm(current => ({...current, [field]: value}));
  const leave = callback => dirty && window.unsavedChanges ? window.unsavedChanges.confirm(callback) : callback();

  function save({toBuilder = false} = {}) {
    setSaveError('');
    const firstInvalid = fieldsRef.current?.querySelector('[data-invalid="true"]');
    if (firstInvalid) {
      setShowInvalidFields(true);
      firstInvalid.querySelector('input, textarea, [tabindex="0"]')?.focus({preventScroll: true});
      firstInvalid.scrollIntoView({block: 'center', behavior: 'smooth'});
      return;
    }
    try {
      const next = window.virtualPbxDirectory.saveSimpleScenario({
        ...form, name: form.name.trim(), work: namedRoute(form.work, directory), off: namedRoute(form.off, directory),
      }, {numberId: scenario ? undefined : number?.id, scenarioId: scenario?.id});
      saved.current = true;
      if (toBuilder) location.assign('../?' + new URLSearchParams({section: 'incoming-calls', scenario: next.id, builder: '1'}));
      else onSaved(next);
    } catch {
      setSaveError('Не удалось сохранить сценарий. Проверьте размер загруженных мелодий.');
    }
  }

  const title = modal && !scenario ? 'Создание сценария' : 'Настройка сценария';
  const toast = saveError && <div className="department-toast" role="status">{saveError}</div>;
  const fields = <div ref={fieldsRef} className={'simple-scenario-fields' + (modal ? ' is-modal' : '')}
    data-show-invalid={showInvalidFields || undefined}>
    <section className="simple-scenario-card">
      <h2>Основные параметры</h2>
      {!modal && <RequiredField invalid={!form.name.trim()}>
        <TextField label="Название" placeholder="Введите название" required width={width} value={form.name} onChange={event => patch('name', event.target.value)}/>
      </RequiredField>}
      <Radios label="Режим работы сценария:" items={[[ 'always', 'Круглосуточно' ], [ 'schedule', 'По графику работы' ]]}
        value={form.mode} onChange={value => patch('mode', value)}/>
      {scheduled
        ? <RequiredChoice label="График работы" value={form.schedule} options={schedules}
          onChange={value => patch('schedule', value)}/>
        : <RouteFields route={form.work} change={value => patch('work', value)} directory={directory}
          label="Входящий звонок принимает"/>}
    </section>
    {scheduled ? [['work', 'Рабочее время'], ['off', 'Нерабочее время']].map(([key, heading]) =>
      <section className="simple-scenario-card" key={key}>
        <h2>{heading}</h2>
        <RouteFields route={form[key]} change={value => patch(key, value)} directory={directory} label="Переадресация на"/>
        <UnansweredFields route={form[key]} change={value => patch(key, value)} directory={directory}/>
      </section>) : <section className="simple-scenario-card">
      <UnansweredFields route={form.work} change={value => patch('work', value)} directory={directory} separate/>
    </section>}
    <section className="simple-scenario-card">
      <h2>Дополнительно</h2>
      <RequiredChoice label="При звонке показывать сотруднику номер" value={form.callerId}
        options={callerIds} onChange={value => patch('callerId', value)}/>
    </section>
  </div>;

  if (modal) return <><Modal visible className="simple-scenario-modal" width={680}
    title={<span className="simple-scenario-modal-title">{onBack && <button type="button" className="back" aria-label="Назад"
      onClick={() => leave(onBack)}>{icon('ArrowLeft16')}</button>}{title}</span>}
    onCancel={() => leave(onCancel)} onOk={() => save()} okText="Сохранить" cancelText="Отменить"
    okButtonProps={{size: 'medium'}} cancelButtonProps={{size: 'medium'}}>{fields}</Modal>{toast}</>;

  return <><prototype-rail/><main className="department-page simple-scenario-page">
    <header className="simple-scenario-header">
      <button type="button" className="back" aria-label="Назад к сценариям" onClick={() => leave(onCancel)}>{icon('ArrowLeft16')}</button>
      <h1>{title}</h1>
      <Button size="extrasmall" theme="secondary" type="fill" prefix={icon('SettingsSlider16')}
        onClick={() => {
          if (scenario && !dirty) location.assign('../?' + new URLSearchParams({section: 'incoming-calls', scenario: scenario.id, builder: '1'}));
          else if (!scenario && !dirty) location.assign('../?section=incoming-calls&create=1');
          else save({toBuilder: true});
        }}>Конструктор сценариев</Button>
    </header>
    <form onSubmit={event => {event.preventDefault(); save();}} noValidate>
      {fields}
      <footer className="simple-scenario-actions">
        <Button htmlType="submit">{scenario ? 'Сохранить' : 'Создать'}</Button>
        <Button theme="secondary" type="outline" onClick={() => leave(onCancel)}>Отменить</Button>
      </footer>
    </form>
  </main>{toast}</>;
}

export {SimpleScenarioForm};

export default function SimpleScenarioPage() {
  const id = new URLSearchParams(location.search).get('scenario');
  const [scenario] = useState(() => {
    try {return window.virtualPbxDirectory.readScenarios().scenarios.find(item => item.id === id && item.simpleSettings);} catch {}
  });
  const exit = () => location.assign('../?section=incoming-calls&list=1');
  return <SimpleScenarioForm scenario={scenario} onCancel={exit} onSaved={exit}/>;
}
