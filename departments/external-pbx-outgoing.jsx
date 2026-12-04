import React from 'react';
import {Button, Icon, List, Select, TextField, Typography} from '@comagic/ui';
import {Notice, formatHint} from './form-controls.jsx';
import {outboundPhones} from './external-pbx-data.js';

const familiarHint = 'При звонке клиент увидит знакомый номер, на который он звонил сам или с которого компания звонила ему ранее.';
const regionalFamiliarHint = 'Клиент увидит знакомый номер, если он разрешён для его региона. Иначе клиент увидит другой номер, разрешённый для этого региона.';
const modes = {
  fixed: {label: 'Фиксированный номер'},
  familiar: {
    label: 'Знакомый клиенту номер',
    hint: familiarHint,
    fallback: 'Если знакомого номера нет, отображать номер по умолчанию:',
    selectedLabel: 'Разрешенные номера',
    selectedHint: 'Если среди разрешённых номеров нет знакомого, клиент увидит один из них.',
    regionalHint: regionalFamiliarHint,
  },
  familiarRegional: {
    label: 'Знакомый или региональный номер',
    hint: familiarHint + ' Если такого нет, он увидит номер в коде своего региона.',
    fallback: 'Если ни знакомого, ни регионального номера нет, отображать номер по умолчанию:',
    selectedHint: 'Если среди разрешённых номеров нет знакомого, клиент увидит номер с кодом своего региона. Если такого номера тоже нет, то любой из разрешённых номеров.',
    regionalHint: regionalFamiliarHint,
  },
  random: {
    label: 'Случайный номер',
    hint: 'При звонке клиент увидит случайный из разрешённых номеров',
  },
  randomRegional: {
    label: 'Случайный региональный номер',
    hint: 'При звонке клиент увидит случайный номер из разрешённых с кодом своего региона',
    fallback: 'Если разрешенного номера в коде региона клиента нет, отображать номер по умолчанию:',
    fallbackLabel: 'Отображаемый номер',
  },
  trunk: {
    label: 'Настройки из транка',
    hint: 'При звонке клиент увидит номер, который сторонняя АТС передаст в INVITE',
    fallback: 'Если в INVITE будет передан номер не из вашей номерной емкости или другое недопустимое значение, отображать номер по умолчанию:',
  },
};
const scopes = [
  ['all', 'Все номера компании'],
  ['selected', 'Только выбранные номера'],
  ['regions', 'Выбранные номера по регионам'],
  ['list', 'Список исходящих номеров'],
];
const scopeLabels = {
  'familiar:all': 'Из каких номеров выбирать',
  'random:regions': 'Какие номера можно показывать клиенту при звонке с SIP-номера',
};
const regions = ['г. Москва', 'г. Санкт-Петербург', 'Московская область', 'Ленинградская область',
  'Краснодарский край', 'Республика Татарстан', 'Свердловская область', 'Новосибирская область'];

export function hasOutgoingErrors(rules, numberLists) {
  if (rules.mode === 'fixed') return !rules.fixedPhone;
  if (rules.mode === 'trunk' || rules.scope === 'all') {
    return Boolean(modes[rules.mode]?.fallback && !rules.defaultPhone);
  }
  if (rules.scope === 'selected') return !rules.allowedPhones.length;
  if (rules.scope === 'list') return !numberLists.some(list => list.id === rules.numberListId && list.phones.length);
  return !rules.otherRegionPhones.length || rules.regionRules.some(row => !row.region || !row.phones.length);
}

function RuleSelect({label, placeholder = label, value, options, onChange, multiple, width = 340, error, required = false}) {
  return <Select label={label} placeholder={placeholder} value={value || undefined} width={width}
    mode={multiple ? 'multiple' : undefined} autoSorting={false} clearable={false} required={required}
    validation={error ? 'error' : undefined} notificationText={error ? formatHint(error) : undefined}
    onChange={onChange}>
    {options.map(option => {
      const {value, label, disabled} = typeof option === 'string' ? {value: option, label: option} : option;
      return <List.Option key={value} value={value} disabled={disabled}>{label}</List.Option>;
    })}
  </Select>;
}

function RegionRows({rows, otherPhones, phones, attempted, onRowsChange, onOtherPhonesChange}) {
  const selectedRegions = new Set(rows.map(row => row.region));
  const hasMoreRegions = rows.length < regions.length;

  function changeRow(id, patch) {
    onRowsChange(rows.map(row => row.id === id ? {...row, ...patch} : row));
  }

  return <div className="pbx-stack pbx-region-rules">
    {rows.map((row, index) => <div className="pbx-region-rule" key={row.id}>
      <RuleSelect placeholder="Выберите номера" multiple width="100%" value={row.phones} options={phones}
        error={attempted && !row.phones.length ? 'Выберите хотя бы один номер' : undefined}
        onChange={phones => changeRow(row.id, {phones})}/>
      <Icon className="pbx-region-arrow" component="TransferToRight20" aria-hidden="true"/>
      <RuleSelect placeholder="Выберите регион" width="100%" value={row.region}
        options={regions.map(region => ({value: region, label: region, disabled: region !== row.region && selectedRegions.has(region)}))}
        error={attempted && !row.region ? 'Выберите регион' : undefined}
        onChange={region => changeRow(row.id, {region})}/>
      <Button theme="secondary" type="outline" round prefix={<Icon component="Cancel20"/>}
        onClick={() => onRowsChange(rows.filter(item => item.id !== row.id))}>
        <span className="pbx-visually-hidden">{row.region ? 'Удалить правило для ' + row.region : 'Удалить правило ' + (index + 1)}</span>
      </Button>
    </div>)}
    <div className="pbx-region-rule">
      <RuleSelect placeholder="Выберите номера" multiple width="100%" value={otherPhones} options={phones}
        error={attempted && !otherPhones.length ? 'Выберите хотя бы один номер' : undefined} onChange={onOtherPhonesChange}/>
      <Icon className="pbx-region-arrow" component="TransferToRight20" aria-hidden="true"/>
      <TextField disabled value={rows.length ? 'Остальные регионы' : 'Все регионы'} width="100%"/>
      <Button theme="secondary" type="outline" round disabled prefix={<Icon component="Cancel20" disabled/>}>
        <span className="pbx-visually-hidden">Удалить правило по умолчанию</span>
      </Button>
    </div>
    <Button theme="secondary" type="outline" prefix={<Icon component="Add20"/>} disabled={!hasMoreRegions}
      onClick={() => onRowsChange([...rows, {id: crypto.randomUUID(), region: '', phones: []}])}>
      Добавить регион
    </Button>
  </div>;
}

export default function OutgoingCallRules({rules, onChange, attempted, allowTrunk, numberLists}) {
  const {mode, scope, fixedPhone, defaultPhone, allowedPhones, regionRules, otherRegionPhones} = rules;
  const choices = Object.entries(modes).filter(([value]) => allowTrunk || value !== 'trunk');
  const rule = modes[mode];
  const listOptions = numberLists.filter(list => list.phones.length).map(list => ({value: list.id, label: list.name}));
  const selectedList = listOptions.find(list => list.value === rules.numberListId);
  const showScopes = mode !== 'fixed' && mode !== 'trunk';
  const showFallback = Boolean(rule.fallback && (scope === 'all' || mode === 'trunk'));
  const phones = [...new Set([
    ...outboundPhones, fixedPhone, defaultPhone, ...allowedPhones, ...otherRegionPhones,
    ...regionRules.flatMap(row => row.phones),
  ].filter(Boolean))];
  const field = (key, value) => onChange({...rules, [key]: value});

  return <div className="pbx-stack pbx-outgoing">
    <Typography>При исходящем вызове отображать на экране телефона клиента:</Typography>
    <RuleSelect label="Какой номер увидит клиент" value={mode}
      options={choices.map(([value, item]) => ({value, label: item.label}))}
      onChange={value => field('mode', value)}/>
    {mode === 'fixed' && <RuleSelect label="Фиксированный номер" value={fixedPhone} options={phones}
      error={attempted && !fixedPhone ? 'Выберите номер' : undefined} onChange={value => field('fixedPhone', value)}/>}
    {rule.hint && <Notice blue>{rule.hint}</Notice>}
    {showScopes && <>
      <RuleSelect label={scopeLabels[`${mode}:${scope}`] ?? 'Какие номера можно показывать клиенту'}
        value={scope} options={scopes.map(([value, label]) => ({value, label}))}
        onChange={value => field('scope', value)}/>
      {scope === 'list' && <>
        <RuleSelect label="Список исходящих номеров" placeholder="Выберите список" required value={selectedList?.value} options={listOptions}
          error={attempted && !selectedList ? 'Выберите список исходящих номеров' : undefined}
          onChange={value => field('numberListId', value)}/>
        {listOptions.length === 0
          ? <Notice>{'Добавьте список в разделе «'}<a className="text-link" href="../outgoing-number-lists/">Списки исходящих номеров</a>».</Notice>
          : rule.selectedHint && <Notice>{rule.selectedHint}</Notice>}
      </>}
      {scope === 'selected' && <>
        <RuleSelect label={rule.selectedLabel ?? 'Разрешенные для отображения номера'} value={allowedPhones} options={phones} multiple
          error={attempted && !allowedPhones.length ? 'Выберите хотя бы один номер' : undefined}
          onChange={value => field('allowedPhones', value)}/>
        {rule.selectedHint && <Notice>{rule.selectedHint}</Notice>}
      </>}
      {scope === 'regions' && <>
        <RegionRows rows={regionRules} otherPhones={otherRegionPhones} phones={phones} attempted={attempted}
          onRowsChange={value => field('regionRules', value)} onOtherPhonesChange={value => field('otherRegionPhones', value)}/>
        {rule.regionalHint && <Notice>{rule.regionalHint}</Notice>}
      </>}
    </>}
    {showFallback && <>
      <Typography>{formatHint(rule.fallback)}</Typography>
      <RuleSelect label={rule.fallbackLabel ?? 'Номер по умолчанию'} value={defaultPhone} options={phones}
        error={attempted && !defaultPhone ? 'Выберите номер' : undefined} onChange={value => field('defaultPhone', value)}/>
    </>}
  </div>;
}
