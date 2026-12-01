import React, {useEffect, useState} from 'react';
import {Button, Icon, Radio, RadioGroup, Switch, TextField, Typography} from '@comagic/ui';
import {Choice, DialLimitCounter, Hint, Notice, formatHint, ico} from './form-controls.jsx';
import {connectionMethods, outboundPhones} from './external-pbx-data.js';

const server = 'app121987.pbx.uiscom.ru';
const channelLimit = 34;
const connectionHints = [
  'Зарегистрируйте SIP-логин на стороне внешней АТС с помощью данных подключения.',
  'Звонки направляются напрямую по указанным IP-адресам и портам.',
  'Звонки направляются по SIP-URI в формате идентификатор@домен.',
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

function RadioOptions({options, value, onChange, horizontal = false}) {
  return <RadioGroup value={value} onChange={event => onChange(event.target.value)}
    className={horizontal ? 'pbx-radios pbx-radios-horizontal' : 'pbx-radios'}>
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

function IpRows({rows, onChange, label, invalid, conflictingKeys}) {
  const canRemove = rows.length > 1;
  return <div className="pbx-stack">
    {rows.map((row, index) => {
      const key = endpointKey(row);
      const duplicate = Boolean(row.host.trim()) && (rows.some((item, i) => i !== index && endpointKey(item) === key)
        || conflictingKeys?.includes(key));
      return <div className="pbx-stack pbx-ip-row" key={index}>
        <div className="pbx-ip-fields">
          <TextField label={label} required width="100%" value={row.host} validation={duplicate || invalid && !isIp(row.host) ? 'error' : undefined}
            onChange={event => onChange(replaceRow(rows, index, {...row, host: event.target.value}))}/>
          <TextField label="Порт" required width="100%" value={row.port} inputMode="numeric"
            validation={duplicate || invalid && !validPort(row.port) ? 'error' : undefined}
            onChange={event => onChange(replaceRow(rows, index, {...row, port: event.target.value.replace(/\D/g, '').slice(0, 5)}))}/>
          <IconButton label="Удалить IP-адрес" icon={<Icon component="Cancel20" disabled={!canRemove}/>} disabled={!canRemove}
            onClick={() => onChange(rows.filter((_, i) => i !== index))}/>
        </div>
        {duplicate && <Typography variant="caption" type="error">Данный IP-адрес и порт уже используются</Typography>}
      </div>;
    })}
    <Button theme="secondary" type="outline" prefix={ico('add_20')}
      onClick={() => onChange([...rows, {host: '', port: '5060'}])}>Добавить IP-адрес</Button>
  </div>;
}

const validPort = value => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 65535;
const validRange = value => /^[\dX]+$/.test(value) && /\d/.test(value);
const rangesOverlap = (a, b) => a.length === b.length && [...a].every((char, index) => char === 'X' || b[index] === 'X' || char === b[index]);

function normalizeRange(value) {
  return value.toUpperCase().replace(/Х/g, 'X').replace(/[^0-9X]/g, '');
}

function EmployeeRows({rows, extension, onChange, invalid}) {
  return <div className="pbx-stack">
    {rows.map((row, index) => {
      const overlap = [extension, ...rows.filter(item => item.id !== row.id).map(item => item.number)]
        .filter(number => number && rangesOverlap(number, row.number));
      return <div className="pbx-stack pbx-ip-row" key={row.id}>
        <div className="pbx-employee-fields">
          <TextField label="Номер" required value={row.number} width="100%"
            validation={invalid && (!validRange(row.number) || overlap.length) ? 'error' : undefined}
            onChange={event => onChange(replaceRow(rows, index, {...row, number: normalizeRange(event.target.value)}))}/>
          <TextField placeholder="Внешний сотрудник" width="100%" value={row.description} clearable
            onClear={() => onChange(replaceRow(rows, index, {...row, description: ''}))}
            onChange={event => onChange(replaceRow(rows, index, {...row, description: event.target.value}))}/>
          <IconButton label="Удалить внешнего сотрудника" icon={<Icon component="Cancel20"/>}
            onClick={() => onChange(rows.filter(item => item.id !== row.id))}/>
        </div>
        {overlap.length > 0 && <Typography variant="caption" type="secondary">{formatHint('Пересекается с ' + overlap.join(', '))}</Typography>}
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
  const endpointGroups = form.splitIp ? [form.inbound, form.outbound] : [form.endpoints];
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

  const validUri = /^(?:sips?:)?[^\s@]+@[^\s@]+$/i.test(form.uri.trim());
  const duplicateEndpoint = form.splitIp && form.inbound.some(row => form.outbound.some(item => endpointKey(row) === endpointKey(item)));
  const validEndpoints = !duplicateEndpoint && endpointGroups.every(rows => rows.every(row => isIp(row.host) && validPort(row.port))
    && new Set(rows.map(endpointKey)).size === rows.length);
  const validEmployees = form.employees.every((row, index) => validRange(row.number)
    && ![form.extension, ...form.employees.slice(0, index).map(item => item.number)].some(number => rangesOverlap(number, row.number)));
  const validExtension = !form.extension || /^\d+$/.test(form.extension);
  const valid = form.name.trim() && (!uri || validUri) && (!trunk || validEndpoints) && validExtension && (uri || validEmployees);

  function submit(event) {
    event.preventDefault();
    setAttempted(true);
    if (!valid) return;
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
        <TextField label="Название сторонней АТС" required width={340} value={form.name}
          validation={attempted && !form.name.trim() ? 'error' : undefined} onChange={event => field('name', event.target.value)}/>
        <div className="pbx-stack pbx-connection-method">
          <Typography>Способ подключения:</Typography>
          <RadioOptions horizontal options={connectionMethods.map((method, index) => [method, method, connectionHints[index]])}
            value={form.method} onChange={changeMethod}/>
        </div>
        {!uri && <table className="pbx-connection-details" aria-label="Данные подключения">
          <tbody>
            <tr><th scope="row">Сервер</th><td>{server}</td></tr>
            {login && <tr><th scope="row">Логин</th><td>{form.login}</td></tr>}
          </tbody>
        </table>}
        {login && <>
          <div className="pbx-inline">
            <TextField label="Пароль" value={form.password} type={showPassword ? 'text' : 'password'} width={340} readOnly
              suffix={<IconButton label={showPassword ? 'Скрыть пароль' : 'Показать пароль'} type="ghost" size="extrasmall"
                icon={pbxIcon(showPassword ? 'hide_20' : 'show_20')} onClick={() => setShowPassword(!showPassword)}/>}/>
            <IconButton label="Сгенерировать пароль" type="ghost"
              icon={<img src="./assets/refresh_20.svg" alt=""/>}
              onClick={() => {
                field('password', crypto.randomUUID().replace(/-/g, '').slice(0, 12));
                setShowPassword(true);
              }}/>
          </div>
          <Button theme="secondary" type="outline" prefix={pbxIcon('copy_20')}
            onClick={() => copy(['Сервер: ' + server, 'Логин: ' + form.login, 'Пароль: ' + form.password].join('\n'))}>Скопировать данные</Button>
          <Notice blue>Скопируйте данные подключения и передайте их администратору сторонней АТС для регистрации SIP-логина и настройки связи между вашими АТС.</Notice>
        </>}
        {trunk && <>
          <Switch checked={form.splitIp} onChange={changeSplit}>Разделить IP для входящих и исходящих звонков</Switch>
          {form.splitIp ? <>
            <Typography>Для входящих звонков:</Typography>
            <IpRows rows={form.inbound} onChange={value => field('inbound', value)} invalid={attempted}
              label="IP-адрес для входящих звонков" conflictingKeys={form.outbound.map(endpointKey)}/>
            <Typography>Для исходящих звонков:</Typography>
            <IpRows rows={form.outbound} onChange={value => field('outbound', value)} invalid={attempted} label="IP-адрес для исходящих звонков"/>
          </> : <IpRows rows={form.endpoints} onChange={value => field('endpoints', value)} invalid={attempted} label="IP-адрес внешней АТС"/>}
          <Notice blue>Регистрировать SIP на стороне внешней АТС не нужно — звонки будут отправляться напрямую по указанным выше IP-адресам и порту.</Notice>
        </>}
        {uri && <>
          <div className="pbx-inline">
            <TextField label="SIP-URI" required placeholder="93040393@example.ru" width={340} value={form.uri}
              validation={attempted && !validUri ? 'error' : undefined} onChange={event => field('uri', event.target.value)}/>
            <IconButton label="Скопировать SIP-URI" type="ghost" icon={pbxIcon('copy_20')} disabled={!form.uri.trim()}
              onClick={() => copy(form.uri.trim())}/>
          </div>
          <Notice blue>Регистрировать SIP на стороне внешней АТС не нужно — звонки будут отправляться напрямую по указанному SIP-URI в формате идентификатор@домен. Канальность подключения — 30 линий.</Notice>
        </>}
      </section>

      <section className="card pbx-stack">
        <h2>Обработка звонков</h2>
        {!uri && <div className="pbx-inline pbx-capacity">
          <span className="pbx-inline">Канальность <Info label="О канальности"
            text="Канальность определяет, сколько звонков одновременно может принимать и совершать сторонняя АТС."/></span>
          <div className="counter-wrap">
            <DialLimitCounter value={form.channels} max={channelLimit} onChange={value => field('channels', value)}
              decreaseLabel="Уменьшить канальность" increaseLabel="Увеличить канальность"/>
            <Hint text="Доступное количество линий можно увеличить в тарифе.">
              <button type="button" className="upgrade-limit" aria-label="О доступных линиях">{ico('upgrade_plan_20')}</button>
            </Hint>
          </div>
          <Typography variant="caption" type="secondary">Доступно {Math.min(12, channelLimit - form.channels)} из 12</Typography>
        </div>}
        <div className="pbx-inline">
          <TextField label="Внутренний номер для звонков в АТС" value={form.extension} width={340} inputMode="numeric"
            validation={attempted && !validExtension ? 'error' : undefined}
            onChange={event => field('extension', event.target.value.replace(/\D/g, ''))}/>
          <Info label="О внутреннем номере АТС" text="По этому внутреннему номеру можно позвонить в стороннюю АТС."/>
        </div>
        {!uri && <>
          <Notice>{'Чтобы позвонить конкретному сотруднику' + (trunk ? ' или отделу' : '') + ', укажите его внутренний номер или диапазон номеров. Диапазоны задаются подстановкой X вместо любой цифры. Например, 4XX для номеров от 400 до 499.'}</Notice>
          <EmployeeRows rows={form.employees} extension={form.extension} invalid={attempted} onChange={value => field('employees', value)}/>
          {form.employees.length > 0 && <Notice blue>{'После подключения АТС сотрудники будут добавлены в\u00a0'}<a className="text-link" href="../employees/">список внешних сотрудников</a></Notice>}
        </>}
      </section>

      {!uri && <>
        <section className="card pbx-stack">
          <h2>Настройки исходящих вызовов</h2>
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
        </section>
        {(login || form.numberMode === 'automatic') && <section className="card pbx-inline">
          <Switch checked={form.autoReplace} onChange={value => field('autoReplace', value)}>Автоматическая подстановка номеров</Switch>
          <Info text="При исходящих вызовах система может подставить номер из вашей номерной ёмкости."/>
        </section>}
      </>}
      {attempted && !valid && <Notice error>Проверьте обязательные поля и устраните совпадения в номерах и адресах.</Notice>}
      <footer className="pbx-inline">
        <Button htmlType="submit">{form.id ? 'Сохранить' : 'Подключить'}</Button>
        <Button theme="secondary" type="outline" onClick={close}>Отменить</Button>
      </footer>
    </form>
  </main>;
}
