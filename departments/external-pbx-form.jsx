import React, {useEffect, useState} from 'react';
import {flushSync} from 'react-dom';
import {Button, Icon, List, Radio, RadioGroup, Select, Switch, TextField, Typography} from '@comagic/ui';
import {Choice, DialLimitCounter, Hint, Notice, formatHint, ico} from './form-controls.jsx';
import {connectionMethods, outboundPhones} from './external-pbx-data.js';

const server = 'pbx.example.test';
const channelLimit = 34;
const maxPort = 65535;
const connectionHints = [
  'Зарегистрируйте SIP-логин на стороне внешней АТС с помощью данных подключения',
  'Звонки направляются напрямую по указанным IP-адресам и портам',
  'Звонки направляются по SIP-URI в формате идентификатор@домен',
];
const modeOptions = [
  ['fixed', 'Фиксированный номер', 'Выберите этот вариант, если хотите совершать все исходящие звонки с одного номера.'],
  ['automatic', 'Автоматический выбор номера', 'Система автоматически выбирает номер из вашей номерной ёмкости. Для разных звонков могут использоваться разные номера.'],
  ['trunk', 'Настройки из транка', 'Клиенту будет отображаться номер, переданный в INVITE через транк.'],
];

export function pbxIcon(name) {
  return <img src={'../assets/icons/' + name + '.svg'} alt=""/>;
}

export function IconButton({label, icon, onClick, disabled = false, size = 'medium', type = 'outline'}) {
  return <Button theme="secondary" type={type} size={size} round
    prefix={<>{icon}<span className="pbx-visually-hidden">{label}</span></>} onClick={onClick} disabled={disabled}/>;
}

function Info({text, label = 'Подробнее'}) {
  return <Hint maxWidth={340} text={text}>
    <button className="field-info" type="button" aria-label={label}>{ico('info_20')}</button>
  </Hint>;
}

function ConnectionMethodSelect({value, onChange}) {
  const [open, setOpen] = useState(false);
  return <Select label="Способ подключения" width={340} value={value} onChange={onChange}
    clearable={false} autoSorting={false} onVisibleChange={setOpen}>
    {connectionMethods.map((method, index) => (
      <List.Option key={method} value={method}>
        <Hint text={open ? connectionHints[index] : undefined} placement="right" maxWidth={360} mouseEnterDelay={0.3}>
          <span className="pbx-connection-option">{method}</span>
        </Hint>
      </List.Option>
    ))}
  </Select>;
}

function RadioOptions({options, value, onChange}) {
  return <RadioGroup value={value} onChange={event => onChange(event.target.value)}
    className="pbx-radios">
    {options.map(([key, label, hint]) => <div key={key} className="pbx-inline">
      <Radio value={key}>{label}</Radio>
      {hint && <Info text={hint} label={'О настройке «' + label + '»'}/>}
    </div>)}
  </RadioGroup>;
}

function replaceRow(rows, index, next) {
  return rows.map((row, rowIndex) => rowIndex === index ? next : row);
}

function endpointKey({host, port}) {
  return host.trim().toLowerCase() + ':' + Number(port);
}

function isIp(value) {
  const host = value.trim();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return host.split('.').every(part => Number(part) <= 255);
  if (!host.includes(':')) return false;
  try { return new URL('http://[' + host.replace(/^\[|\]$/g, '') + ']').hostname.startsWith('['); }
  catch { return false; }
}

function fieldError(message) {
  return message ? {validation: 'error', notificationText: formatHint(message)} : {};
}

function limitPort(value) {
  const digits = value.replace(/\D/g, '');
  return digits ? String(Math.min(Number(digits), maxPort)) : '';
}

function getIpErrors(rows, conflictingRows = []) {
  const keys = rows.map(endpointKey);
  const conflictingKeys = new Set(conflictingRows.map(endpointKey));

  return rows.map(({host, port}, index) => {
    const duplicate = Boolean(host.trim()) && /^\d+$/.test(port)
      && (keys.indexOf(keys[index]) !== keys.lastIndexOf(keys[index]) || conflictingKeys.has(keys[index]));
    return {
      duplicate: duplicate ? 'Этот IP-адрес и порт уже указаны' : '',
      host: !host.trim() ? 'Укажите IP-адрес' : !isIp(host) ? 'Введите корректный IP-адрес' : '',
      port: !port ? 'Укажите порт' : !/^\d+$/.test(port) || Number(port) < 1 || Number(port) > maxPort
        ? 'Введите порт от 1 до 65 535' : '',
    };
  });
}

function IpRows({rows, onChange, label, attempted, errors}) {
  const canRemove = rows.length > 1;
  return <div className="pbx-stack">
    {rows.map((row, index) => {
      const {host, port, duplicate} = errors[index];
      return <div className="pbx-ip-fields" key={index}>
        <TextField label={label} required width="100%" value={row.host}
          {...fieldError((attempted && host) || duplicate)}
          onChange={event => onChange(replaceRow(rows, index, {...row, host: event.target.value}))}/>
        <TextField label="Порт" required width="100%" value={row.port} inputMode="numeric"
          {...fieldError(attempted && port)}
          onChange={event => onChange(replaceRow(rows, index, {...row, port: limitPort(event.target.value)}))}/>
        <IconButton label="Удалить IP-адрес" icon={<Icon component="Cancel20" disabled={!canRemove}/>} disabled={!canRemove}
          onClick={() => onChange(rows.filter((_, i) => i !== index))}/>
      </div>;
    })}
    <Button theme="secondary" type="outline" prefix={ico('add_20')}
      onClick={() => onChange([...rows, {host: '', port: '5060'}])}>Добавить IP-адрес</Button>
  </div>;
}

const validRange = value => /^[\dX]+$/.test(value) && /\d/.test(value);
const rangesOverlap = (a, b) => a.length === b.length && [...a].every((char, index) => char === 'X' || b[index] === 'X' || char === b[index]);

function normalizeRange(value) {
  return value.toUpperCase().replace(/Х/g, 'X').replace(/[^0-9X]/g, '');
}

function getEmployeeErrors(rows, extension) {
  return rows.map(row => {
    const overlap = [extension, ...rows.filter(item => item.id !== row.id).map(item => item.number)]
      .filter(number => number && rangesOverlap(number, row.number));
    return {
      overlap: overlap.length ? 'Пересекается с ' + [...new Set(overlap)].join(', ') : '',
      number: !row.number ? 'Укажите номер' : !validRange(row.number) ? 'Введите номер или диапазон, например 4XX' : '',
      description: !row.description.trim() ? 'Укажите имя внешнего сотрудника' : '',
    };
  });
}

function EmployeeRows({rows, onChange, attempted, errors}) {
  return <div className="pbx-stack">
    {rows.map((row, index) => {
      const {number, description, overlap} = errors[index];
      return <div className="pbx-employee-fields" key={row.id}>
        <TextField label="Номер" required value={row.number} width="100%"
          {...fieldError((attempted && number) || overlap)}
          onChange={event => onChange(replaceRow(rows, index, {...row, number: normalizeRange(event.target.value)}))}/>
        <TextField label="Внешний сотрудник" required width="100%" value={row.description} clearable
          {...fieldError(attempted && description)}
          onClear={() => onChange(replaceRow(rows, index, {...row, description: ''}))}
          onChange={event => onChange(replaceRow(rows, index, {...row, description: event.target.value}))}/>
        <IconButton label="Удалить внешнего сотрудника" icon={<Icon component="Cancel20"/>}
          onClick={() => onChange(rows.filter(item => item.id !== row.id))}/>
      </div>;
    })}
    <Button theme="secondary" type="outline" prefix={ico('add_20')}
      onClick={() => onChange([...rows, {number: '', description: '', id: crypto.randomUUID()}])}>Добавить внешнего сотрудника</Button>
  </div>;
}

export default function ExternalPbxForm({initial, onSave, onClose, notify}) {
  const [form, setForm] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [login, trunk, uri] = connectionMethods.map(method => form.method === method);
  const dirty = JSON.stringify(initial) !== JSON.stringify(form);
  const field = (key, value) => setForm(current => ({...current, [key]: value}));
  const close = () => dirty ? window.unsavedChanges.confirm(onClose) : onClose();

  useEffect(() => window.unsavedChanges.guardNavigation(() => dirty), [dirty]);

  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      notify('Данные скопированы');
    } catch {
      notify('Не удалось скопировать данные');
    }
  }

  function changeMethod(method) {
    setForm(current => ({...current, method, numberMode: method !== 'SIP-транк' && current.numberMode === 'trunk' ? 'fixed' : current.numberMode}));
  }

  function changeSplit(checked) {
    setForm(current => ({
      ...current, splitIp: checked,
      ...(!current.inbound.some(row => row.host) && checked ? {inbound: current.endpoints} : {}),
    }));
  }

  const nameError = !form.name.trim() ? 'Укажите название сторонней АТС' : '';
  const uriError = !form.uri.trim() ? 'Укажите SIP-URI'
    : !/^(?:sips?:)?[^\s@]+@[^\s@]+$/i.test(form.uri.trim()) ? 'Введите SIP-URI в формате идентификатор@домен' : '';
  const passwordError = login && !form.password ? 'Сгенерируйте пароль' : '';
  const extensionError = form.extension && !/^\d+$/.test(form.extension) ? 'Введите внутренний номер цифрами' : '';
  const inboundErrors = trunk && form.splitIp ? getIpErrors(form.inbound, form.outbound) : [];
  const endpointErrors = trunk ? getIpErrors(form.splitIp ? form.outbound : form.endpoints) : [];
  const employeeErrors = uri ? [] : getEmployeeErrors(form.employees, form.extension);
  const valid = ![nameError, uri && uriError, passwordError, extensionError].some(Boolean)
    && ![...inboundErrors, ...endpointErrors, ...employeeErrors].some(errors => Object.values(errors).some(Boolean));

  function submit(event) {
    event.preventDefault();
    if (!valid) {
      const formElement = event.currentTarget;
      flushSync(() => setAttempted(true));
      const firstError = formElement.querySelector('.cmgui-text-field-error');
      firstError?.querySelector('input')?.focus({preventScroll: true});
      firstError?.scrollIntoView({block: 'center', behavior: 'smooth'});
      return;
    }
    onSave({
      ...form, name: form.name.trim(), uri: form.uri.trim(), id: form.id || crypto.randomUUID(),
      status: form.method === initial.method ? form.status : 'unknown',
    });
  }

  return <main className="department-page pbx-page">
    <header>
      <button className="back" type="button" aria-label="Назад к внешним АТС" onClick={close}>{ico('arrow-left-16')}</button>
      <h1>{form.id ? 'Настройки сторонней АТС' : 'Подключение сторонней АТС'}</h1>
    </header>
    <form onSubmit={submit} noValidate>
      <section className="card pbx-stack">
        <h2>Основные параметры</h2>
        <TextField label="Название" required width={340} value={form.name}
          {...fieldError(attempted && nameError)} onChange={event => field('name', event.target.value)}/>
        <ConnectionMethodSelect value={form.method} onChange={changeMethod}/>
        {!uri && <table className="pbx-connection-details" aria-label="Данные подключения">
          <tbody>
            <tr><th scope="row">Сервер</th><td>{server}</td></tr>
            {login && <tr><th scope="row">Логин</th><td>{form.login}</td></tr>}
          </tbody>
        </table>}
        {login && <>
          <div className="pbx-inline">
            <TextField label="Пароль" required value={form.password} type={showPassword ? 'text' : 'password'} width={340} readOnly
              {...fieldError(attempted && passwordError)}
              suffix={<IconButton label={showPassword ? 'Скрыть пароль' : 'Показать пароль'} type="ghost" size="extrasmall"
                icon={pbxIcon(showPassword ? 'hide_20' : 'show_20')} onClick={() => setShowPassword(!showPassword)}/>}/>
            <Button theme="secondary" type="ghost" className="pbx-generate-password"
              prefix={<img src="./assets/dice_20.svg" alt="" width="20" height="20"/>}
              onClick={() => {
                field('password', crypto.randomUUID().replace(/-/g, '').slice(0, 12));
                setShowPassword(true);
              }}>Сгенерировать пароль</Button>
          </div>
          <Button theme="secondary" type="outline" prefix={pbxIcon('copy_20')}
            onClick={() => copy(['Сервер: ' + server, 'Логин: ' + form.login, 'Пароль: ' + form.password].join('\n'))}>Скопировать данные</Button>
          <Notice blue>Скопируйте данные подключения и передайте их администратору сторонней АТС для регистрации SIP-логина и настройки связи между вашими АТС.</Notice>
        </>}
        {trunk && <>
          <Switch checked={form.splitIp} onChange={changeSplit}>Разделить IP-адрес для входящих и исходящих звонков</Switch>
          {form.splitIp ? <>
            <Typography>Для входящих звонков:</Typography>
            <IpRows rows={form.inbound} onChange={value => field('inbound', value)} attempted={attempted}
              label="IP-адрес для входящих звонков" errors={inboundErrors}/>
            <Typography>Для исходящих звонков:</Typography>
            <IpRows rows={form.outbound} onChange={value => field('outbound', value)} attempted={attempted} label="IP-адрес для исходящих звонков" errors={endpointErrors}/>
          </> : <IpRows rows={form.endpoints} onChange={value => field('endpoints', value)} attempted={attempted} label="IP-адрес внешней АТС" errors={endpointErrors}/>}
          <Notice blue>Звонки будут отправляться напрямую по указанным выше IP-адресам. Регистрировать SIP на стороне внешней АТС не нужно.</Notice>
        </>}
        {uri && <>
          <TextField label="SIP-URI" required placeholder="demo-line@sip.example.test" width={340} value={form.uri}
            {...fieldError(attempted && uriError)} onChange={event => field('uri', event.target.value)}/>
          <Notice blue>Звонки будут отправляться напрямую по указанному SIP-URI в формате идентификатор@домен. Канальность подключения — 30 линий. Регистрировать SIP на стороне внешней АТС не нужно.</Notice>
        </>}
      </section>

      <section className="card pbx-stack">
        <h2>Обработка звонков</h2>
        {!uri && <div className="pbx-inline pbx-capacity">
          <span className="pbx-inline pbx-capacity-label">Канальность АТС <Info label="О канальности АТС"
            text="Сколько звонков одновременно может принимать и совершать сторонняя АТС"/></span>
          <div className="counter-wrap">
            <DialLimitCounter value={form.channels} max={channelLimit} onChange={value => field('channels', value)}
              decreaseLabel="Уменьшить канальность" increaseLabel="Увеличить канальность"/>
            {form.channels >= channelLimit && <Hint text="Достигнут лимит доступных линий"
              footer={<button type="button" className="text-link" onClick={() => notify('Окно с увеличением лимита линий')}>Увеличить лимит</button>}>
              <button type="button" className="upgrade-limit" aria-label="Достигнут лимит доступных линий">{ico('upgrade_plan_20')}</button>
            </Hint>}
          </div>
        </div>}
        <div className="pbx-inline">
          <TextField label="Внутренний номер для звонков в АТС" value={form.extension} width={340} inputMode="numeric"
            {...fieldError(attempted && extensionError)}
            onChange={event => field('extension', event.target.value.replace(/\D/g, ''))}/>
          <Info label="О внутреннем номере АТС" text="По этому внутреннему номеру можно позвонить в стороннюю АТС."/>
        </div>
        {!uri && <>
          <Typography>При исходящем вызове со сторонней АТС отображать на экране телефона клиента:</Typography>
          <RadioOptions options={trunk ? modeOptions : modeOptions.slice(0, 2)} value={form.numberMode} onChange={value => field('numberMode', value)}/>
          {form.numberMode === 'automatic' && <Choice label="Правило для исходящих звонков" value={form.outboundRule}
            options={['Фиксированный для абонента', 'По региону клиента']} onChange={value => field('outboundRule', value)} required/>}
          {form.numberMode === 'trunk' && <Typography>{formatHint('Если в INVITE будет передан номер не из вашей номерной ёмкости или другое недопустимое значение, отображать номер по умолчанию:')}</Typography>}
          <div className="pbx-inline">
            <Choice label={form.numberMode === 'trunk' ? 'Номер по умолчанию' : 'Номер при исходящем звонке*'}
              value={form.phone} options={outboundPhones} onChange={value => field('phone', value)} required/>
            {trunk && form.numberMode === 'fixed' && <Info text="Для исходящих звонков будет использоваться указанный номер независимо от номера, переданного в INVITE."/>}
          </div>
        </>}
      </section>

      {!uri && <section className="card pbx-stack">
        <h2>Внешние сотрудники</h2>
        <Notice>Чтобы получить возможность звонить конкретному сотруднику, укажите его внутренний номер или диапазон номеров. Диапазоны задаются подстановкой X вместо любой цифры. Например, 4XX для номеров от 400 до 499.</Notice>
        <EmployeeRows rows={form.employees} attempted={attempted} errors={employeeErrors} onChange={value => field('employees', value)}/>
        {form.employees.length > 0 && <Notice blue>{'После подключения АТС сотрудники будут добавлены в\u00a0'}<a className="text-link" href="../employees/">список внешних сотрудников</a></Notice>}
      </section>}
      <footer className="pbx-inline">
        <Button htmlType="submit">{form.id ? 'Сохранить' : 'Подключить'}</Button>
        <Button theme="secondary" type="outline" onClick={close}>Отменить</Button>
      </footer>
    </form>
  </main>;
}
