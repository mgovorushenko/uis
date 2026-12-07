import React, {useState} from 'react';
import {Button, Icon, List, Select, TextField, Typography} from '@comagic/ui';
import {Notice, formatHint} from './form-controls.jsx';
import {outboundPhones} from './external-pbx-data.js';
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
const scopes = [
  ['all', 'Все номера компании'],
  ['list', 'Список исходящих номеров'],
  ['regions', 'Выбранные списки по регионам'],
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
  const validIds = new Set(numberLists.filter(list => list.phones.length).map(list => list.id));
  if (rules.scope === 'list') return !validIds.has(rules.numberListId);
  return !hasValidLists(rules.otherRegionListIds, validIds) ||
    rules.regionRules.some(row => !row.region || !hasValidLists(row.listIds, validIds));
}

function hasValidLists(ids, validIds) {
  return Boolean(ids?.length && ids.every(id => validIds.has(id)));
}

function RuleSelect({label, placeholder = label, value, options, onChange, multiple, width = 340, error, required = false, ...props}) {
  return <Select label={label} placeholder={placeholder} value={value || undefined} width={width}
    mode={multiple ? 'multiple' : undefined} search={multiple} autoSorting={false} clearable={false} required={required}
    validation={error ? 'error' : undefined} notificationText={error ? formatHint(error) : undefined}
    onChange={onChange} {...props}>
    {options.map(option => {
      const {value, label, disabled} = typeof option === 'string' ? {value: option, label: option} : option;
      return <List.Option key={value} value={value} disabled={disabled}>{label}</List.Option>;
    })}
  </Select>;
}

function OutgoingListPicker({options, onEditList, multiple, value, onChange, ...props}) {
  const [open, setOpen] = useState(false);
  function settings(option) {
    return <DirectoryOptionSettings label={`Настроить «${option.label}»`} onClick={event => {
      event.stopPropagation();
      setOpen(false);
      onEditList(option.value);
    }}/>;
  }
  return <RuleSelect {...props} multiple={multiple} value={value} onChange={onChange}
    options={multiple ? options : options.map(option => ({...option,
      label: <span className="pbx-list-option"><span>{option.label}</span>{settings(option)}</span>,
    }))}
    displayRender={multiple ? undefined : id => options.find(option => option.value === id)?.label}
    optionSuffix={multiple ? record => {
      const option = options.find(option => option.value === record.value);
      return option && settings(option);
    } : undefined}
    popupVisible={open} onVisibleChange={setOpen}
    popupFooter={<DirectoryOptionCreate onClick={() => {
      setOpen(false);
      onEditList(null, id => onChange(multiple ? [...value, id] : id));
    }}>Создать новый список</DirectoryOptionCreate>}/>;
}

function RegionRows({rows, otherListIds, listOptions, attempted, onEditList, onRowsChange, onOtherListsChange}) {
  const validIds = new Set(listOptions.map(option => option.value));

  function listField(ids, onChange) {
    return <OutgoingListPicker placeholder="Выберите списки" multiple width="100%" value={ids.filter(id => validIds.has(id))}
      options={listOptions} onEditList={onEditList} onChange={onChange}
      error={attempted && !hasValidLists(ids, validIds) ? 'Выберите хотя бы один список' : undefined}/>;
  }
  const selectedRegions = new Set(rows.map(row => row.region));
  const hasMoreRegions = rows.length < regions.length;

  function changeRow(id, patch) {
    onRowsChange(rows.map(row => row.id === id ? {...row, ...patch} : row));
  }

  return <div className="pbx-stack pbx-region-rules">
    {rows.map((row, index) => <div className="pbx-region-rule" key={row.id}>
      {listField(row.listIds, listIds => changeRow(row.id, {listIds}))}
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
      {listField(otherListIds, onOtherListsChange)}
      <Icon className="pbx-region-arrow" component="TransferToRight20" aria-hidden="true"/>
      <TextField disabled value={rows.length ? 'Остальные регионы' : 'Все регионы'} width="100%"/>
      <Button theme="secondary" type="outline" round disabled prefix={<Icon component="Cancel20" disabled/>}>
        <span className="pbx-visually-hidden">Удалить правило по умолчанию</span>
      </Button>
    </div>
    <Button theme="secondary" type="outline" prefix={<Icon component="Add20"/>} disabled={!hasMoreRegions}
      onClick={() => onRowsChange([...rows, {id: crypto.randomUUID(), region: '', listIds: []}])}>
      Добавить регион
    </Button>
  </div>;
}

export default function OutgoingCallRules({rules, onChange, attempted, allowTrunk, numberLists, onListsChange}) {
  const [editor, setEditor] = useState(null);
  const [saveError, setSaveError] = useState('');
  const {mode, scope, fixedPhone, defaultPhone, regionRules, otherRegionListIds} = rules;
  const choices = Object.entries(modes).filter(([value]) => allowTrunk || value !== 'trunk');
  const rule = modes[mode];
  const listOptions = numberLists.filter(list => list.phones.length).map(list => ({value: list.id, label: list.name}));
  const selectedList = listOptions.find(list => list.value === rules.numberListId);
  const showScopes = mode !== 'fixed' && mode !== 'trunk';
  const showFallback = Boolean(rule.fallback && (scope === 'all' || mode === 'trunk'));
  const phones = [...new Set([...outboundPhones, fixedPhone, defaultPhone].filter(Boolean))];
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
      storeOutgoingNumberLists(next);
    } catch {
      setSaveError('Не удалось сохранить список');
      return;
    }
    onListsChange(next);
    editor.onCreated?.(list.id);
    setEditor(null);
  }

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
        <OutgoingListPicker label="Список исходящих номеров" placeholder="Выберите список" required value={selectedList?.value}
          options={listOptions} onEditList={openListEditor}
          error={attempted && !selectedList ? 'Выберите список исходящих номеров' : undefined}
          onChange={value => field('numberListId', value)}/>
        {!!listOptions.length && rule.listHint && <Notice>{rule.listHint}</Notice>}
      </>}
      {scope === 'regions' && <>
        <RegionRows rows={regionRules} otherListIds={otherRegionListIds} listOptions={listOptions} attempted={attempted} onEditList={openListEditor}
          onRowsChange={value => field('regionRules', value)} onOtherListsChange={value => field('otherRegionListIds', value)}/>
        {!!listOptions.length && rule.regionalHint && <Notice>{rule.regionalHint}</Notice>}
      </>}
    </>}
    {showFallback && <>
      <Typography>{formatHint(rule.fallback)}</Typography>
      <RuleSelect label={rule.fallbackLabel ?? 'Номер по умолчанию'} value={defaultPhone} options={phones}
        error={attempted && !defaultPhone ? 'Выберите номер' : undefined} onChange={value => field('defaultPhone', value)}/>
    </>}
    {editor && <NumberListForm modal initial={editor.initial} directory={editor.directory}
      onCancel={() => setEditor(null)} onSave={saveList} saveError={saveError}/>}
  </div>;
}
