import React, {useState} from 'react';
import {Alert, Button, Icon, Modal, Radio, RadioGroup} from '@comagic/ui';
import {Choice, Hint, NumberWithOwner, formatHint, ico} from './form-controls.jsx';
import {outboundPhones} from './external-pbx-data.js';
import {companyOutgoingPhones, outgoingPhoneKey, uniquePhones} from './outgoing-call-rules.js';
import {sharedOutgoingPhones} from './outgoing-number-lists-data.js';
import './outgoing-number-lists.css';

const fieldWidth = 'min(100%, 340px)';
const actions = {add: 'Добавить', replace: 'Заменить', exclude: 'Исключить'};
const newReplacement = () => ({id: crypto.randomUUID(), source: '', phone: ''});
export const companyPhones = () => companyOutgoingPhones(outboundPhones);

export function numberOwners(directory) {
  const owners = new Map();
  for (const {number, endUser} of window.virtualPbxDirectory?.readNumbers() ?? []) {
    const owner = directory.employees.get(endUser);
    if (owner) owners.set(outgoingPhoneKey(number), owner);
  }
  for (const {phone, name} of directory.companyEmployees) {
    if (phone) owners.set(outgoingPhoneKey(phone), name);
  }
  return owners;
}

export function PhoneChoice({label, placeholder, value, phones, owners, multiple, width = 380, showSelectAll, error, invalid, onChange, t = String}) {
  const options = uniquePhones(phones).map(value => ({
    value, label: <NumberWithOwner number={value} owner={owners.get(outgoingPhoneKey(value))}/>,
  }));
  return <Choice label={label} placeholder={placeholder} showRequired multiple={multiple} search width={width} value={value} options={options}
    showSelectAll={showSelectAll} selectAllText={showSelectAll ? t('Выбрать все') : undefined}
    displayRender={multiple ? values => values?.join(', ') : value => value}
    filterOption={(input, {value}) => {
      const query = String(input ?? '').trim().toLocaleLowerCase('ru');
      const digits = /^[\d+()\s.-]+$/.test(query) ? outgoingPhoneKey(query) : '';
      return !query || (digits && outgoingPhoneKey(value).includes(digits))
        || owners.get(outgoingPhoneKey(value))?.toLocaleLowerCase('ru').includes(query) || false;
    }}
    error={error} invalid={invalid} onChange={onChange}/>;
}

export default function OutgoingNumberEdit({title, countText, targets, directory, onCancel, onSave,
  regionOptions, footer, noShared, excludeTargets = targets, defaultChoices, t = String}) {
  const [action, setAction] = useState(() => !targets.length && excludeTargets.length ? 'exclude' : 'add');
  const [source, setSource] = useState('');
  const [replacementDefault, setReplacementDefault] = useState('');
  const [phones, setPhones] = useState([]);
  const [regions, setRegions] = useState([]);
  const [replacements, setReplacements] = useState(() => [newReplacement()]);
  const [attempted, setAttempted] = useState(false);
  const [saveError, setSaveError] = useState('');
  const replaceSources = sharedOutgoingPhones(targets);
  const excludeSources = excludeTargets === targets ? replaceSources : sharedOutgoingPhones(excludeTargets);
  const shared = action === 'exclude' ? excludeSources : replaceSources;
  const hasTargets = Boolean(targets.length || excludeTargets.length);
  const owners = numberOwners(directory);
  const available = companyPhones();
  const sharedKeys = new Set(shared.map(outgoingPhoneKey));
  const regionMissing = Boolean(regionOptions && action === 'add' && !regions.length);
  const defaults = action === 'exclude' && source ? defaultChoices?.(source) : undefined;
  const defaultMissing = defaults && !defaults.includes(replacementDefault);
  const valid = (action === 'add' && phones.length && !regionMissing)
    || (action === 'exclude' && sharedKeys.has(outgoingPhoneKey(source)) && !defaultMissing)
    || (action === 'replace' && replacements.every(row => sharedKeys.has(outgoingPhoneKey(row.source)) && row.phone));

  function reset(event) {
    setAction(event.target.value);
    setSource('');
    setReplacementDefault('');
    setPhones([]);
    setRegions([]);
    setReplacements([newReplacement()]);
    setAttempted(false);
    setSaveError('');
  }

  function patchReplacement(id, patch) {
    setReplacements(rows => rows.map(row => row.id === id ? {...row, ...patch} : row));
    setSaveError('');
  }

  return <Modal visible width={500} title={title} onCancel={onCancel}
    onOk={() => {
      setAttempted(true);
      if (valid) setSaveError(onSave({action, source, phones, regions, replacements, replacementDefault}));
    }}
    okText={t(actions[action])} cancelText={t('Отменить')}
    okButtonProps={{size: 'medium', theme: action === 'exclude' ? 'error' : 'primary', disabled: !hasTargets}}
    cancelButtonProps={{size: 'medium'}}>
    <div className="outgoing-number-edit">
      <Alert type="default" width="100%" withIcon description={countText}/>
      {hasTargets && <>
        <RadioGroup className="outgoing-number-edit-actions" value={action} onChange={reset}>
          {Object.entries(actions).map(([value, label]) => {
            const disabled = value === 'add' ? !targets.length
              : !(value === 'replace' ? replaceSources : excludeSources).length;
            const hint = !targets.length && value !== 'exclude'
              ? 'Для показа уже разрешены все номера' : noShared;
            const radio = <Radio key={value} value={value} disabled={disabled}>{t(label)}</Radio>;
            return disabled ? <Hint key={value} text={hint}>
              <span tabIndex={0}>{radio}</span>
            </Hint> : radio;
          })}
        </RadioGroup>
        {action === 'add' && <div className={regionOptions ? 'outgoing-edit-region' : undefined}>
          <PhoneChoice key="add" label={t('Номера для добавления')} multiple width={regionOptions ? "100%" : fieldWidth}
            phones={available} owners={owners} value={phones} invalid={attempted && !phones.length}
            onChange={value => {setPhones(value); setSaveError('');}}/>
          {regionOptions && <>
            <Choice label="В какие регионы добавить номера" showRequired multiple search width="100%"
              value={regions} options={regionOptions} invalid={attempted && regionMissing}
              onChange={value => {setRegions(value); setSaveError('');}}/>
            <Hint maxWidth={320} text="Укажите, в каких регионах показывать добавляемые номера. Этот выбор применяется только к SIP-номерам с настройкой «Номера по региону клиента».">
              <button type="button" className="field-info" aria-label="О выборе регионов">{ico('info_20')}</button>
            </Hint>
          </>}
        </div>}
        {action === 'exclude' && <>
          <PhoneChoice key="exclude" label={t('Какой номер исключить')}
            width="100%" phones={shared} owners={owners} value={source} invalid={attempted && !sharedKeys.has(outgoingPhoneKey(source))}
            onChange={value => {setSource(value); setReplacementDefault(''); setSaveError('');}}/>
          {defaults && <PhoneChoice label="Новый номер по умолчанию" width="100%" phones={defaults}
            owners={owners} value={replacementDefault} invalid={attempted && defaultMissing}
            error={attempted && !defaults.length ? 'Нет общего номера для всех выбранных SIP-номеров' : undefined}
            onChange={value => {setReplacementDefault(value); setSaveError('');}}/>}
        </>}
        {action === 'replace' && <>
          {replacements.map(({id, source, phone}, index) => <div key={id} className="outgoing-replacement-row">
            <PhoneChoice label={t('Номер для замены')} placeholder={t('Выберите номер')} width="100%" owners={owners}
              phones={shared.filter(value => value === source || !replacements.some(row => outgoingPhoneKey(row.source) === outgoingPhoneKey(value)))}
              value={source} invalid={attempted && !sharedKeys.has(outgoingPhoneKey(source))}
              onChange={value => patchReplacement(id, {source: value, phone: outgoingPhoneKey(phone) === outgoingPhoneKey(value) ? '' : phone})}/>
            <Icon className="pbx-region-arrow" component="TransferToRight20" aria-hidden="true"/>
            <PhoneChoice label={t('Новый номер')} placeholder={t('Выберите номер')} width="100%" owners={owners}
              phones={available.filter(value => outgoingPhoneKey(value) !== outgoingPhoneKey(source))}
              value={phone} invalid={attempted && !phone} onChange={value => patchReplacement(id, {phone: value})}/>
            <Button theme="secondary" type="outline" round disabled={replacements.length === 1}
              prefix={<Icon component="Cancel20" disabled={replacements.length === 1}/>}
              onClick={() => {setReplacements(rows => rows.filter(row => row.id !== id)); setSaveError('');}}>
              <span className="pbx-visually-hidden">{t('Удалить замену')} {index + 1}</span>
            </Button>
          </div>)}
          <Button className="outgoing-replacement-add" type="outline" theme="secondary" prefix={<Icon component="Add20"/>}
            disabled={replacements.length >= shared.length}
            onClick={() => setReplacements(rows => [...rows, newReplacement()])}>{t('Добавить номер')}</Button>
        </>}
      </>}
      {saveError && <Alert type="error" width="100%" withIcon description={formatHint(saveError)}/>}
      {footer}
    </div>
  </Modal>;
}
