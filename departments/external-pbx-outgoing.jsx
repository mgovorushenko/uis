import React, {useId, useState} from 'react';
import {Button, Icon, List, Radio, RadioGroup, Select, TextField, Typography} from '@comagic/ui';
import {Hint, Notice, formatHint} from './form-controls.jsx';
import {outboundPhones} from './external-pbx-data.js';
import {companyOutgoingPhones, outgoingRegions, uniquePhones, withoutExcludedPhones} from './outgoing-call-rules.js';
import {DirectoryOptionCreate, DirectoryOptionSettings} from './department-list.jsx';
import {blankList, NumberListForm} from './outgoing-number-lists.jsx';
import {loadOutgoingNumberLists, outgoingListDirectory, storeOutgoingNumberLists} from './outgoing-number-lists-data.js';

const familiarHint = 'При звонке клиент увидит знакомый номер, на который он звонил сам или с которого компания звонила ему ранее.';
const regionalFamiliarHint = 'Клиент увидит знакомый номер, если он разрешён для его региона. Иначе клиент увидит другой номер, разрешённый для этого региона.';
const modes = {
  fixed: {label: 'Фиксированный номер'},
  familiar: {
    label: 'Знакомый клиенту номер',
    hint: familiarHint,
    fallback: 'Если знакомого номера нет, отображать номер по умолчанию:',
    listHint: 'Если среди разрешённых номеров нет знакомого, клиент увидит один из них.',
    regionalHint: regionalFamiliarHint,
  },
  familiarRegional: {
    label: 'Знакомый или региональный номер',
    hint: familiarHint + ' Если такого нет, он увидит номер в коде своего региона.',
    fallback: 'Если ни знакомого, ни регионального номера нет, отображать номер по умолчанию:',
    listHint: 'Если среди разрешённых номеров нет знакомого, клиент увидит номер с кодом своего региона. Если такого номера тоже нет, то любой из разрешённых номеров.',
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
export const outgoingModeLabel = mode => modes[mode]?.label ?? '';
export const outgoingFallbackPhone = rules =>
  rules.mode === 'fixed' ? rules.fixedPhone : rules.scope === 'all' && modes[rules.mode]?.fallback ? rules.defaultPhone : '';
const scopes = [
  ['all', 'Все номера компании'],
  ['selected', 'Выбранные номера'],
  ['list', 'Списки исходящих номеров'],
  ['regions', 'Номера по региону клиента'],
];
const scopeLabels = {
  'familiar:all': 'Из каких номеров выбирать',
};

export function hasOutgoingErrors(rules, numberLists) {
  if (rules.mode === 'fixed') return !rules.fixedPhone;
  if (rules.mode === 'trunk' || rules.scope === 'all') {
    if (rules.mode !== 'trunk' && rules.excludedPhones?.length &&
        !withoutExcludedPhones(companyOutgoingPhones(outboundPhones), rules.excludedPhones).length) return true;
    const fallback = modes[rules.mode]?.fallback;
    return Boolean(fallback && !withoutExcludedPhones([rules.defaultPhone],
      rules.mode === 'trunk' ? [] : rules.excludedPhones).length);
  }
  const validIds = new Set(numberLists.filter(list => list.phones.length).map(list => list.id));
  if (rules.scope === 'list') return !hasValidLists(rules.numberListIds, validIds);
  if (rules.scope === 'selected') return !rules.allowedPhones.length;
  const byPhones = rules.regionSource === 'phones';
  return (byPhones ? !rules.otherRegionPhones.length : !hasValidLists(rules.otherRegionListIds, validIds)) ||
    rules.regionRules.some(row => !row.regions.length || (byPhones ? !row.phones.length : !hasValidLists(row.listIds, validIds)));
}

function hasValidLists(ids, validIds) {
  return Boolean(ids?.length && ids.every(id => validIds.has(id)));
}

export function RuleSelect({label, placeholder = label, value, options, onChange, multiple, width = 340, error, invalid = false, required = false, ...props}) {
  return <Select label={label} placeholder={placeholder} value={value || undefined} width={width}
    mode={multiple ? 'multiple' : undefined} search={multiple} autoSorting={false} clearable={false} required={required}
    validation={invalid || error ? 'error' : undefined} notificationText={error ? formatHint(error) : undefined}
    onChange={value => onChange(value ?? (multiple ? [] : ''))} {...props}>
    {options.map(option => {
      const {value, label, disabled} = typeof option === 'string' ? {value: option, label: option} : option;
      return <List.Option key={value} value={value} disabled={disabled}>{label}</List.Option>;
    })}
  </Select>;
}

function OutgoingListPicker({options, onEditList, value, onChange, ...props}) {
  const [open, setOpen] = useState(false);
  function settings(option) {
    return <DirectoryOptionSettings label={`Настроить «${option.label}»`} onClick={event => {
      event.stopPropagation();
      setOpen(false);
      onEditList(option.value);
    }}/>;
  }
  return <RuleSelect {...props} multiple value={value} onChange={onChange} options={options}
    optionSuffix={record => {
      const option = options.find(option => option.value === record.value);
      return option && settings(option);
    }}
    popupVisible={open} onVisibleChange={setOpen}
    popupFooter={<DirectoryOptionCreate onClick={() => {
      setOpen(false);
      onEditList(null, id => onChange([...value, id]));
    }}>Создать новый список</DirectoryOptionCreate>}/>;
}

function RegionRows({rules, phones, listOptions, attempted, onEditList, onChange}) {
  const sourceLabelId = useId();
  const {regionRules: rows, regionSource} = rules;
  const byPhones = regionSource === 'phones';
  const validIds = new Set(listOptions.map(option => option.value));

  function targetField(values, onChange) {
    if (byPhones) return <RuleSelect placeholder="Номера" width="100%" required multiple value={values}
      options={phones} onChange={onChange}
      error={attempted && !values.length ? 'Выберите хотя бы один номер' : undefined}/>;
    return <OutgoingListPicker placeholder="Выберите списки" width="100%" value={values.filter(id => validIds.has(id))}
      options={listOptions} onEditList={onEditList} onChange={onChange}
      error={attempted && !hasValidLists(values, validIds) ? 'Выберите хотя бы один список' : undefined}/>;
  }
  const selectedRegions = new Set(rows.flatMap(row => row.regions));
  const hasMoreRegions = selectedRegions.size < outgoingRegions.length;
  const targetKey = byPhones ? 'phones' : 'listIds';
  const fallbackKey = byPhones ? 'otherRegionPhones' : 'otherRegionListIds';
  const setRows = regionRules => onChange({...rules, regionRules});

  function changeRow(id, patch) {
    setRows(rows.map(row => row.id === id ? {...row, ...patch} : row));
  }

  return <div className="pbx-stack pbx-region-rules">
    <div className="pbx-region-source">
      <Typography id={sourceLabelId}>Использовать:</Typography>
      <RadioGroup aria-labelledby={sourceLabelId} value={regionSource}
        onChange={event => onChange({...rules, regionSource: event.target.value})}>
        <Radio value="phones">Номера</Radio>
        <Radio value="lists">Списки исходящих номеров</Radio>
      </RadioGroup>
    </div>
    {rows.map((row, index) => <div className="pbx-region-rule" key={row.id}>
      {targetField(row[targetKey], value => changeRow(row.id, {[targetKey]: value}))}
      <Icon className="pbx-region-arrow" component="TransferToRight20" aria-hidden="true"/>
      <RuleSelect placeholder="Регионы" width="100%" value={row.regions} required multiple
        options={outgoingRegions.map(region => ({value: region, label: region,
          disabled: !row.regions.includes(region) && selectedRegions.has(region)}))}
        error={attempted && !row.regions.length ? 'Выберите хотя бы один регион' : undefined}
        onChange={regions => changeRow(row.id, {regions})}/>
      <Button theme="secondary" type="outline" round prefix={<Icon component="Cancel20"/>}
        onClick={() => setRows(rows.filter(item => item.id !== row.id))}>
        <span className="pbx-visually-hidden">{'Удалить правило ' + (index + 1)}</span>
      </Button>
    </div>)}
    <div className="pbx-region-rule">
      {targetField(rules[fallbackKey], value => onChange({...rules, [fallbackKey]: value}))}
      <Icon className="pbx-region-arrow" component="TransferToRight20" aria-hidden="true"/>
      <TextField disabled value={rows.some(row => row.regions.length) ? 'Остальные регионы' : 'Все регионы'} width="100%"/>
    </div>
    <Hint text="Все регионы уже выбраны в правилах" visible={hasMoreRegions ? false : undefined}>
      <span tabIndex={hasMoreRegions ? undefined : 0}
        aria-label={hasMoreRegions ? undefined : 'Все регионы уже выбраны в правилах'}>
        <Button theme="secondary" type="outline" prefix={<Icon component="Add20"/>} disabled={!hasMoreRegions}
          onClick={() => setRows([...rows, {id: crypto.randomUUID(), regions: [], phones: [], listIds: []}])}>
          Добавить регион
        </Button>
      </span>
    </Hint>
  </div>;
}

export default function OutgoingCallRules({rules, onChange, attempted, allowTrunk, numberLists, onListsChange}) {
  const [editor, setEditor] = useState(null);
  const [saveError, setSaveError] = useState('');
  const {mode, scope, fixedPhone, defaultPhone} = rules;
  const choices = Object.entries(modes).filter(([value]) => allowTrunk || value !== 'trunk');
  const rule = modes[mode];
  const listOptions = numberLists.filter(list => list.phones.length).map(list => ({value: list.id, label: list.name}));
  const validListIds = new Set(listOptions.map(option => option.value));
  const selectedLists = rules.numberListIds.filter(id => validListIds.has(id));
  const showScopes = mode !== 'fixed' && mode !== 'trunk';
  const showFallback = Boolean(rule.fallback && (scope === 'all' || mode === 'trunk'));
  const companyPhones = companyOutgoingPhones(outboundPhones);
  const excludedPhones = rules.excludedPhones ?? [];
  const phones = uniquePhones([...companyPhones, fixedPhone, defaultPhone,
    ...rules.allowedPhones, ...rules.otherRegionPhones, ...rules.regionRules.flatMap(row => row.phones)]);
  const fallbackPhones = withoutExcludedPhones(phones, mode === 'trunk' ? [] : excludedPhones);
  const hasValidFallback = withoutExcludedPhones([defaultPhone], mode === 'trunk' ? [] : excludedPhones).length > 0;
  const field = (key, value) => onChange({...rules, [key]: value});

  function openListEditor(id, onCreated) {
    const initial = id ? numberLists.find(list => list.id === id) : blankList();
    if (!initial) return;
    setSaveError('');
    setEditor({initial, onCreated, directory: outgoingListDirectory()});
  }

  function saveList(list) {
    const current = loadOutgoingNumberLists();
    const editing = Boolean(editor.initial.id);
    if (editing && !current.some(item => item.id === list.id)) {
      setSaveError('Этот список уже удалён');
      return;
    }
    const next = editing ? current.map(item => item.id === list.id ? list : item) : [...current, list];
    try {
      onListsChange(storeOutgoingNumberLists(next));
    } catch {
      setSaveError('Не удалось сохранить список');
      return;
    }
    editor.onCreated?.(list.id);
    setEditor(null);
  }

  return <div className="pbx-stack pbx-outgoing">
    <Typography>При исходящем вызове отображать на экране телефона клиента:</Typography>
    <RuleSelect label="Какой номер увидит клиент" value={mode}
      options={choices.map(([value, item]) => ({value, label: item.label}))}
      onChange={value => field('mode', value)}/>
    {mode === 'fixed' && <RuleSelect label="Фиксированный номер" value={fixedPhone} options={phones}
      invalid={attempted && !fixedPhone} onChange={value => field('fixedPhone', value)}/>}
    {rule.hint && <Notice blue>{rule.hint}</Notice>}
    {showScopes && <>
      <RuleSelect label={scopeLabels[`${mode}:${scope}`] ?? 'Какие номера можно показывать клиенту'}
        value={scope} options={scopes.map(([value, label]) => ({value, label}))}
        onChange={value => field('scope', value)}/>
      {scope === 'all' && !!excludedPhones.length && <RuleSelect label="Исключённые номера" multiple
        value={excludedPhones} options={uniquePhones([...companyPhones, ...excludedPhones])}
        error={attempted && !withoutExcludedPhones(companyPhones, excludedPhones).length ? 'Оставьте хотя бы один номер' : undefined}
        onChange={value => field('excludedPhones', value)}/>}
      {scope === 'selected' && <>
        <RuleSelect label="Выбранные номера" placeholder="Выберите номера" required multiple value={rules.allowedPhones}
          options={phones} onChange={value => field('allowedPhones', value)}
          error={attempted && !rules.allowedPhones.length ? 'Выберите хотя бы один номер' : undefined}/>
        {rule.listHint && <Notice>{rule.listHint}</Notice>}
      </>}
      {scope === 'list' && <>
        <OutgoingListPicker label="Списки исходящих номеров" placeholder="Выберите списки" required value={selectedLists}
          options={listOptions} onEditList={openListEditor}
          error={attempted && !hasValidLists(rules.numberListIds, validListIds) ? 'Выберите хотя бы один список' : undefined}
          onChange={value => field('numberListIds', value)}/>
        {!!listOptions.length && rule.listHint && <Notice>{rule.listHint}</Notice>}
      </>}
      {scope === 'regions' && <>
        <RegionRows rules={rules} phones={phones} listOptions={listOptions} attempted={attempted}
          onEditList={openListEditor} onChange={onChange}/>
        {rule.regionalHint && <Notice>{rule.regionalHint}</Notice>}
      </>}
    </>}
    {showFallback && <>
      <Typography>{formatHint(rule.fallback)}</Typography>
      <RuleSelect label={rule.fallbackLabel ?? 'Номер по умолчанию'} value={hasValidFallback ? defaultPhone : ''} options={fallbackPhones}
        error={attempted && !hasValidFallback ? 'Выберите номер' : undefined} onChange={value => field('defaultPhone', value)}/>
    </>}
    {editor && <NumberListForm modal initial={editor.initial} directory={editor.directory}
      onCancel={() => setEditor(null)} onSave={saveList} saveError={saveError}/>}
  </div>;
}
