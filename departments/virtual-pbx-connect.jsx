import React, {useEffect, useRef, useState} from 'react';
import {Alert, Button, Icon, Radio, RadioGroup, Tab, Tabs, TextField} from '@comagic/ui';
import {Choice, Hint, formatHint} from './form-controls.jsx';
import {outgoingListDirectory} from './outgoing-number-lists-data.js';
import './virtual-pbx-connect.css';

const products = ['Коллтрекинг 3.0', 'Виртуальная АТС'];
const categories = [
  {id: 'ordinary', label: 'Обычный', price: 310, blocks: ['000-01', '000-02']},
  {id: 'silver', label: 'Серебряный', price: 520, blocks: ['000-11', '000-22']},
  {id: 'gold', label: 'Золотой', price: 830, blocks: ['000-33', '000-44']},
];
const prefixes = [
  ['495', '7495 — Москва'], ['812', '7812 — Санкт-Петербург'], ['843', '7843 — Казань'],
  ['845', '7845 — Саратов'], ['846', '7846 — Самара'], ['383', '7383 — Новосибирск'],
  ['800', '7800 — Бесплатный вызов'], ['900', '79 — Мобильные номера'], ['958', '7958 — Мобильные номера'],
].map(([value, label]) => ({value, label}));
const listUrl = '../';
const money = value => new Intl.NumberFormat('ru-RU', {style: 'currency', currency: 'RUB', maximumFractionDigits: 0}).format(value);
const phoneDigits = value => value.replace(/\D/g, '');

function normalizePhone(value) {
  const match = /^(?:7|8)?(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(phoneDigits(value));
  return match ? `+7 (${match[1]}) ${match[2]}-${match[3]}-${match[4]}` : '';
}

function optionsFor(prefix, category, existing) {
  if (!prefix) return [];
  return category.blocks.flatMap(block => Array.from({length: 9}, (_, index) => {
    const number = `+7 (${prefix}) ${block}-${String(index + 1).padStart(2, '0')}`;
    return {number, prefix, category: category.id, price: category.price};
  })).filter(record => !existing.has(phoneDigits(record.number)));
}

function Help({text}) {
  return <Hint text={text}><span className="connect-help" tabIndex={0} role="img" aria-label={text}><Icon component="Info20"/></span></Hint>;
}

export default function VirtualPbxConnect() {
  const [tab, setTab] = useState(0);
  const [productsByTab, setProductsByTab] = useState(['', '']);
  const [prefix, setPrefix] = useState('');
  const [category, setCategory] = useState(categories[0].id);
  const [selected, setSelected] = useState([]);
  const [verification, setVerification] = useState('person');
  const [endUser, setEndUser] = useState('');
  const [external, setExternal] = useState({phone: '', login: '', server: '', port: '5060', password: ''});
  const [storageError, setStorageError] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [existing] = useState(() => window.virtualPbxDirectory.readNumbers());
  const [employees] = useState(() => Array.from(outgoingListDirectory().employees, ([value, label]) => ({value, label})));
  const saved = useRef(false);
  const product = productsByTab[tab];
  const purchase = tab === 0;
  const dirty = productsByTab.some(Boolean) || prefix || selected.length || endUser ||
    external.phone || external.login || external.server || external.password || external.port !== '5060';
  useEffect(() => window.unsavedChanges.guardNavigation(() => Boolean(dirty) && !saved.current), [dirty]);

  const connectedPhones = new Set(existing.map(row => phoneDigits(row.number)));
  const available = optionsFor(prefix, categories.find(item => item.id === category), connectedPhones);
  const currentNumbers = selected.filter(item => item.prefix === prefix && item.category === category).map(item => item.number);
  const needsVerification = selected.some(item => ['900', '958'].includes(item.prefix));
  const purchaseTotal = selected.reduce((sum, item) => sum + item.price, 0);
  const externalLimitReached = existing.some(row => row.source === 'external');
  const normalized = normalizePhone(external.phone);
  const externalErrors = {
    phone: !normalized ? 'Введите номер в формате +7 (XXX) XXX-XX-XX'
      : connectedPhones.has(phoneDigits(normalized)) ? 'Этот номер уже подключён' : '',
    login: !external.login.trim() || /[\s@]/.test(external.login.trim()) ? 'Укажите SIP-логин' : '',
    server: !/^[\w.-]+$/.test(external.server.trim()) ? 'Укажите имя или IP-адрес сервера' : '',
    port: !/^\d{1,5}$/.test(external.port) || Number(external.port) < 1 || Number(external.port) > 65535
      ? 'Укажите порт от 1 до 65535' : '',
    password: !external.password.trim() ? 'Укажите пароль SIP-линии' : '',
  };

  function cancel() {
    const leave = () => location.assign(listUrl);
    if (dirty) window.unsavedChanges.confirm(leave);
    else leave();
  }

  function setExternalField(field, value) {
    setExternal(draft => ({...draft, [field]: value}));
  }

  function setCurrentNumbers(numbers) {
    setSelected(current => [
      ...current.filter(item => item.prefix !== prefix || item.category !== category),
      ...available.filter(item => numbers.includes(item.number)),
    ]);
  }

  function submit(event) {
    event.preventDefault();
    setAttempted(true);
    setStorageError('');
    if (!product) return;
    if (purchase ? !selected.length || (needsVerification && verification === 'person' && !endUser)
      : Object.values(externalErrors).some(Boolean)) return;
    const values = purchase ? selected.map(item => item.number) : [normalized];
    try {
      const directory = window.virtualPbxDirectory;
      const rows = directory.readNumbers();
      const existingDigits = new Set(rows.map(row => phoneDigits(row.number)));
      if (values.some(number => existingDigits.has(phoneDigits(number)))) {
        setStorageError('Один из номеров уже есть в списке. Вернитесь к списку номеров и повторите выбор.');
        return;
      }
      const newRows = values.map(number => ({
        id: crypto.randomUUID(), number, comment: '', scenarioId: '',
        purchased: purchase ? null : new Date().toISOString().slice(0, 10),
        source: purchase ? 'reservation' : 'external', product,
        ...(purchase && needsVerification && {verification, ...(verification === 'person' && {endUser})}),
      }));
      directory.writeNumbers([...rows, ...newRows]);
      saved.current = true;
      location.assign(listUrl + '?connection=' + (purchase ? 'reserved' : 'external'));
    } catch {
      setStorageError('Не удалось сохранить номера в прототипе.');
    }
  }

  function field(label, key, props = {}) {
    const message = attempted ? externalErrors[key] : '';
    return <TextField label={label} required width="100%" value={external[key]} validation={message ? 'error' : undefined}
      notificationText={message} onChange={event => setExternalField(key, event.target.value)} {...props}/>;
  }

  return <>
    <prototype-rail/>
    <main className="department-page virtual-connect-page">
      <header>
        <button className="back" type="button" onClick={cancel} aria-label="Назад к номерам"><Icon component="ArrowLeft16"/></button>
        <h1>Подключение номера</h1>
      </header>
      <Tabs className="department-tabs virtual-connect-tabs" current={tab} contentPadding={false}
        onChange={value => {setTab(value); setAttempted(false); setStorageError('');}}>
        <Tab title="Купить номер"/>
        <Tab title="Подключить сторонний номер"/>
      </Tabs>
      <form className="virtual-connect-form" onSubmit={submit} noValidate>
        <section className="card virtual-connect-card">
          <h2>Тип номера</h2>
          <div className="virtual-connect-field">
            <Choice label="Тип номера" placeholder="Выберите тип номера" value={product} options={products} width="100%"
              showRequired error={attempted && !product ? 'Выберите тип номера' : undefined}
              onChange={value => setProductsByTab(current => current.map((item, index) => index === tab ? value : item))}/>
          </div>
        </section>
        {purchase ? <>
          <section className="card virtual-connect-card">
            <h2>Номера для подключения</h2>
            <div className="virtual-connect-field-with-help">
              <Choice label="Префикс" placeholder="Выберите префикс" options={prefixes} search width="100%" value={prefix}
                showRequired onChange={setPrefix} error={attempted && !prefix && !selected.length ? 'Выберите префикс' : undefined}/>
              <Help text="Префикс определяет регион или тип номера."/>
            </div>
            <div className="virtual-connect-field-with-help">
              <Choice label="Категория номера" options={categories.map(({id, label}) => ({value: id, label}))}
                width="100%" value={category} showRequired onChange={setCategory}/>
              <Help text="Категория зависит от сочетания цифр. От неё зависит стоимость номера."/>
            </div>
            <div className="virtual-connect-selection">
              <Choice label="Номер" value={currentNumbers} options={available.map(item => item.number)}
                width="100%" multiple withTags search showRequired disabled={!prefix || !available.length}
                error={attempted && prefix && !selected.length ? 'Выберите хотя бы один номер' : undefined} onChange={setCurrentNumbers}/>
              {prefix && !available.length && <p>Свободных номеров в этой категории нет.</p>}
              {!!selected.length && <>
                <table>
                  <thead><tr><th>Номер</th><th>Подключение</th><th>Абонплата</th><th aria-label="Действия"/></tr></thead>
                  <tbody>{selected.map(({number, price}) => <tr key={number}>
                    <td>{number}</td><td>{money(price)}</td><td>{money(price)}/мес</td>
                    <td><button type="button" className="icon-button" aria-label={'Убрать из выбора ' + number}
                      onClick={() => setSelected(rows => rows.filter(item => item.number !== number))}><Icon component="Cancel20"/></button></td>
                  </tr>)}</tbody>
                </table>
                <div className="virtual-connect-total">
                  <span>Подключение: <strong>{money(purchaseTotal)}</strong></span>
                  <span>Абонплата: <strong>{money(purchaseTotal)}/мес</strong></span>
                </div>
              </>}
            </div>
          </section>
          {needsVerification && <section className="card virtual-connect-card">
            <h2>Подтверждение номера</h2>
            <RadioGroup value={verification} onChange={event => setVerification(event.target.value)}>
              <Radio value="person">Конечный пользователь</Radio>
              <Radio value="m2m">Привязка к оборудованию (M2M)</Radio>
            </RadioGroup>
            {verification === 'person' && <div className="virtual-connect-field-with-help">
              <Choice label="Конечный пользователь" value={endUser} options={employees} width="100%" search showRequired
                onChange={setEndUser} error={attempted && !endUser ? 'Выберите конечного пользователя' : undefined}/>
              <Help text="Выберите сотрудника, который будет пользоваться мобильным номером."/>
            </div>}
          </section>}
        </> : <>
          <section className="card virtual-connect-card">
            <h2>Номер для подключения</h2>
            <div className="virtual-connect-field">{field('Номер', 'phone', {type: 'tel', placeholder: '+7 (___) ___-__-__'})}</div>
            {externalLimitReached && <Alert width="100%" type="success" withIcon title={formatHint('Расширение лимита: 200 ₽/мес')}
              description={formatHint('Демонстрационный лимит сторонних номеров исчерпан. В кабинете при добавлении номера лимит увеличивается.')}/>}
          </section>
          <section className="card virtual-connect-card">
            <h2>Настройка подключения</h2>
            <div className="virtual-connect-sip">
              {field('Логин', 'login', {placeholder: 'Введите логин', autoComplete: 'off'})}<span aria-hidden="true">@</span>
              {field('Имя сервера', 'server', {placeholder: 'Введите имя сервера', autoComplete: 'off'})}<span aria-hidden="true">:</span>
              {field('Порт', 'port', {placeholder: '5060', inputMode: 'numeric', maxLength: 5})}
            </div>
            <div className="virtual-connect-password">{field('Пароль', 'password', {placeholder: 'Введите пароль', type: 'password', autoComplete: 'new-password'})}</div>
            <Alert width="100%" type="default" withIcon description={formatHint('Данные SIP-линии можно узнать у стороннего оператора. Он тарифицирует исходящие звонки. Доступно до пяти одновременных вызовов.')}/>
          </section>
        </>}
        {storageError && <Alert type="error" width="100%" withIcon description={formatHint(storageError)}/>}
        <footer>
          <Button htmlType="submit">{purchase ? 'Зарезервировать' : 'Подключить'}</Button>
          <Button theme="secondary" type="outline" onClick={cancel}>Отменить</Button>
        </footer>
      </form>
    </main>
  </>;
}
