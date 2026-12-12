import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Button, DatePicker, Icon, List, Modal, Popup, Select, Table, Tag, TextField} from '@comagic/ui';
import dayjs from 'dayjs';
import {Choice, Hint, formatHint} from './form-controls.jsx';
import {DirectoryBulkBar, DirectoryOptionCreate, DirectoryOptionSettings, notifyBulkSuccess} from './department-list.jsx';
import {SimpleScenarioForm} from './simple-call-scenario.jsx';
import ScenarioTypeModal from './scenario-type-modal.jsx';
import {csvExport, sheetsContent, xlsxExport} from './virtual-pbx-export.js';
import './virtual-pbx-numbers.css';

const title = 'Номера виртуальной АТС';
const scenarioLabel = 'Сценарий входящей связи';
const changeScenarioLabel = 'Изменить сценарий входящей связи';
const noScenario = 'without-scenario';
const emptyRange = {from: '', to: ''};
const dateFormat = new Intl.DateTimeFormat('ru-RU', {timeZone: 'UTC'});
const formatDate = value => value ? dateFormat.format(new Date(value)) : '—';
const digits = value => value.replace(/\D/g, '');
const icon = component => <Icon component={component}/>;
const numberDirectory = () => window.virtualPbxDirectory;
function scenarioUrl(numberId, scenarioId) {
  const query = new URLSearchParams({section: 'incoming-calls', virtualNumber: numberId});
  if (scenarioId) query.set('scenario', scenarioId);
  else query.set('create', '1');
  return '../?' + query;
}

function IconAction({glyph, label, onClick, ref, className = ''}) {
  return <button ref={ref} type="button" className={'virtual-number-icon ' + className} aria-label={label} title={label} onClick={onClick}>
    {icon(glyph)}
  </button>;
}

function ScenarioEditor({number, scenarios, active, onVisibleChange, onSave, onCreate, onEditSimple}) {
  const selected = scenarios.find(item => item.id === number.scenarioId);
  const [choice, setChoice] = useState(number.scenarioId && selected ? number.scenarioId : '');
  const [choicesOpen, setChoicesOpen] = useState(false);
  const label = (selected ? 'Изменить сценарий для ' : 'Назначить сценарий для ') + number.number;

  const openSimple = (event, scenario) => {
    event.preventDefault();
    onEditSimple(scenario);
  };
  const dropdown = <div className="virtual-scenario-options">
    {scenarios.map(item => <div className="virtual-scenario-option" key={item.id}>
      <button type="button" className={choice === item.id ? 'is-selected' : ''} onClick={() => {setChoice(item.id); setChoicesOpen(false);}}>
        {item.name}
      </button>
      <DirectoryOptionSettings href={scenarioUrl(number.id, item.id)} label={'Настроить ' + item.name}
        onClick={item.simpleSettings ? event => openSimple(event, item) : undefined}/>
    </div>)}
    <DirectoryOptionCreate onClick={onCreate}>Создать новый сценарий</DirectoryOptionCreate>
  </div>;
  const content = <div className="virtual-scenario-popover">
    <div className="virtual-inline-form">
      <button type="button" className="virtual-scenario-select" aria-label={scenarioLabel} aria-expanded={choicesOpen}
        onClick={() => setChoicesOpen(open => !open)}>
        <span>{scenarios.find(item => item.id === choice)?.name || scenarioLabel}</span>{icon('ArrowDown16')}
      </button>
      <div className="virtual-actions">
        <Button disabled={!choice} onClick={() => onSave(choice)}>Сохранить</Button>
        <Button theme="secondary" type="outline" onClick={() => onVisibleChange(false)}>Отменить</Button>
      </div>
    </div>
    {choicesOpen && dropdown}
  </div>;
  return <div className="virtual-table-cell">
    {selected && <a className="virtual-cell-link" href={scenarioUrl(number.id, selected.id)} onClick={selected.simpleSettings ? event => openSimple(event, selected) : undefined} title={selected.name}>{selected.name}</a>}
    <Popup trigger="click" placement="bottomLeft" content={content} visible={active}
      onVisibleChange={open => {setChoice(selected?.id ?? ''); setChoicesOpen(false); onVisibleChange(open);}}
      className="virtual-editor-popup" zIndex={1010} documentCapture>
      <IconAction glyph={selected ? 'Edit20' : 'Add16'} label={label}
        className={selected ? 'virtual-reveal-action' : 'virtual-circle'}/>
    </Popup>
  </div>;
}

function CommentEditor({number, active, onVisibleChange, onSave}) {
  const [draft, setDraft] = useState(number.comment);
  const content = <form className="virtual-inline-form" onSubmit={event => {event.preventDefault(); onSave(draft.trim());}}>
    <TextField label="Комментарий" placeholder="Введите комментарий" width="100%" value={draft} autoFocus maxLength={250} onChange={event => setDraft(event.target.value)}/>
    <div className="virtual-actions">
      <Button htmlType="submit">Сохранить</Button>
      <Button theme="secondary" type="outline" onClick={() => onVisibleChange(false)}>Отменить</Button>
    </div>
  </form>;
  return <div className="virtual-table-cell">
    {number.comment && <span className="department-cell-ellipsis" title={number.comment}>{number.comment}</span>}
    <Popup trigger="click" placement="bottomLeft" content={content} visible={active}
      onVisibleChange={open => {setDraft(number.comment); onVisibleChange(open);}} className="virtual-editor-popup" zIndex={1010}>
      <IconAction glyph={number.comment ? 'Edit20' : 'Add16'}
        label={(number.comment ? 'Изменить комментарий для ' : 'Добавить комментарий для ') + number.number}
        className={number.comment ? 'virtual-reveal-action' : 'virtual-circle'}/>
    </Popup>
  </div>;
}

function readScenarios() {
  try {return numberDirectory().readScenarios().scenarios;} catch {return [];}
}

function ColumnFilter({label, initial, empty, summary, onApply, renderField}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(initial);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const button = useRef(null);
  const popup = useRef(null);

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event) {
      if (button.current?.contains(event.target) || popup.current?.contains(event.target)) return;
      if (optionsOpen || document.querySelector('.virtual-filter-calendar .cmgui-date-picker-popover')) return;
      setOpen(false);
    }
    document.addEventListener('pointerdown', dismissOutside, true);
    return () => document.removeEventListener('pointerdown', dismissOutside, true);
  }, [open, optionsOpen]);

  function openChanged(visible) {
    if (visible) setValue(initial);
    setOptionsOpen(false);
    setOpen(visible);
  }

  function apply(next) {
    onApply(next);
    openChanged(false);
  }

  const canApply = Boolean(summary(value));
  const content = <form className="virtual-column-filter" onSubmit={event => {event.preventDefault(); if (canApply) apply(value);}}>
    {renderField(value, setValue, setOptionsOpen)}
    <div className="virtual-actions">
      <Button htmlType="submit" disabled={!canApply}>Применить</Button>
      <Button theme="secondary" type="outline" onClick={() => apply(empty)}>Сбросить</Button>
    </div>
  </form>;
  return <Popup ref={button} trigger="click" placement="bottomRight" visible={open} onVisibleChange={openChanged} content={content}
    popupRef={popup} closeOnOutsideClick={false} portalClassName="virtual-column-filter-portal"
    className="virtual-column-filter-popup" maxHeight={null} maxWidth={null}>
    <button type="button" className="virtual-column-filter-trigger" aria-expanded={open}
      data-active={Boolean(summary(initial)) || undefined} aria-label={`Фильтрация по значению столбца «${label}»`}
      title="Фильтрация по значению столбца">{icon('ColumnFilter20')}</button>
  </Popup>;
}

function PurchaseDateFields({range, onChange}) {
  const from = range.from ? dayjs(range.from) : undefined;
  const to = range.to ? dayjs(range.to) : undefined;
  const setDate = key => date => onChange({...range, [key]: date?.format('YYYY-MM-DD') ?? ''});
  return <div className="virtual-filter-date-fields">
    <DatePicker label="От" placeholder="ДД.ММ.ГГГГ" value={from} maxValue={to} onChange={setDate('from')}
      portalClassName="virtual-filter-calendar" width="100%" clearable documentCapture/>
    <DatePicker label="До" placeholder="ДД.ММ.ГГГГ" value={to} minValue={from} onChange={setDate('to')}
      portalClassName="virtual-filter-calendar" width="100%" clearable documentCapture/>
  </div>;
}

function BulkScenarioDialog({scenarios, onCancel, onSave}) {
  const [scenarioId, setScenarioId] = useState('');
  return <Modal visible title="Изменение сценария входящей связи" width={480} onCancel={onCancel}
    onOk={() => {if (scenarioId) onSave(scenarioId);}} okText="Сохранить" cancelText="Отменить"
    okButtonProps={{size: 'medium', disabled: !scenarioId}} cancelButtonProps={{size: 'medium'}}>
    <Choice label={scenarioLabel} placeholder="Выберите сценарий" showRequired search width="100%"
      options={scenarios.map(({id, name}) => ({value: id, label: name}))} value={scenarioId} onChange={setScenarioId}/>
  </Modal>;
}

export default function VirtualPbxNumbers() {
  const [numbers, setNumbers] = useState(() => numberDirectory().readNumbers());
  const [scenarios, setScenarios] = useState(readScenarios);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState({});
  const [selected, setSelected] = useState([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [editor, setEditor] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [notice, setNotice] = useState(() => {
    const result = new URLSearchParams(location.search).get('connection');
    return {reserved: 'Номера зарезервированы в прототипе', external: 'Номер подключён в прототипе'}[result] ?? '';
  });
  const byId = useMemo(() => new Map(scenarios.map(item => [item.id, item])), [scenarios]);
  const unassigned = numbers.filter(row => !byId.has(row.scenarioId)).length;
  const search = digits(query);
  const hasQuery = Boolean(query.trim());
  const filtered = useMemo(() => {
    const commentQuery = filters.comment?.trim().toLocaleLowerCase('ru');
    const {from, to} = filters.purchased ?? emptyRange;
    return numbers.filter(row => {
      const scenarioId = byId.has(row.scenarioId) ? row.scenarioId : noScenario;
      const date = row.purchased?.slice(0, 10);
      return (!hasQuery || search && digits(row.number).includes(search))
        && (!filters.scenario?.length || filters.scenario.includes(scenarioId))
        && (!commentQuery || (row.comment ?? '').toLocaleLowerCase('ru').includes(commentQuery))
        && (!from || date >= from) && (!to || date <= to);
    });
  }, [numbers, filters, byId, hasQuery, search]);
  const shownPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const pageRows = useMemo(() => filtered.slice((shownPage - 1) * pageSize, shownPage * pageSize), [filtered, shownPage, pageSize]);

  function applyFilter(key, values) {
    setFilters(current => ({...current, [key]: values}));
    setPage(1);
    setSelected([]);
  }

  function filterColumn(key, label, empty, summary, renderField) {
    const value = filters[key] ?? empty;
    const applied = summary(value);
    return {
      prefix: applied && <Tag color="color2" className="virtual-column-filter-tag" closable
        tooltipProps={{text: applied}} onClose={() => applyFilter(key, empty)}>{applied}</Tag>,
      suffix: <ColumnFilter label={label} initial={value} empty={empty} summary={summary} renderField={renderField}
        onApply={next => applyFilter(key, next)}/>,
    };
  }

  function updateRows(change, message) {
    try {
      const next = change(numberDirectory().readNumbers());
      numberDirectory().writeNumbers(next);
      setNumbers(next);
      setEditor(null);
      setDialog(null);
      setNotice(message || '');
      return true;
    } catch {
      setNotice('Не удалось сохранить изменения');
      return false;
    }
  }

  function updateSelectedRows(change, message) {
    const ids = new Set(dialog.ids);
    if (!updateRows(rows => change(rows, ids), dialog.bulk ? undefined : message)) return;
    setSelected(current => dialog.bulk ? [] : current.filter(id => !ids.has(id)));
    if (dialog.bulk) notifyBulkSuccess(message);
  }

  function openEditor(type, row, open) {
    setEditor(current => open ? {type, id: row.id} : current?.id === row.id && current?.type === type ? null : current);
  }

  function simpleSaved() {
    setScenarios(readScenarios());
    setNumbers(numberDirectory().readNumbers());
    setNotice(dialog.scenario ? 'Сценарий сохранён' : 'Сценарий создан и назначен номеру');
    setDialog(null);
  }

  async function exportNumbers(kind) {
    setExportOpen(false);
    const chosen = selected.length ? filtered.filter(row => selected.includes(row.id)) : filtered;
    const rows = chosen.map(row => [row.number, byId.get(row.scenarioId)?.name ?? '', row.comment, formatDate(row.purchased)]);
    try {
      if (kind === 'xlsx') await xlsxExport(rows);
      if (kind === 'csv') csvExport(rows);
      if (kind === 'sheets') {
        setDialog({type: 'sheets', text: sheetsContent(rows), bulk: Boolean(selected.length)});
      } else if (selected.length) {
        setSelected([]);
        setNotice('');
        notifyBulkSuccess('Номера выгружены');
      }
    } catch {
      setNotice('Не удалось выгрузить номера');
    }
  }

  const scenarioOptions = [{value: noScenario, label: 'Без сценария'},
    ...scenarios.map(({id, name}) => ({value: id, label: name}))];
  const columns = [
    {title: 'Номер', key: 'number', dataIndex: 'number', width: 200, render: (number, row) =>
      <div className="virtual-number-cell">{number}{row.sim && <Hint text="SIM-карта"><span role="img" aria-label="SIM-карта">{icon('SimCard20')}</span></Hint>}</div>},
    {title: scenarioLabel, key: 'scenario', width: '30.5%',
      ...filterColumn('scenario', scenarioLabel, [], values => scenarioOptions.filter(option => values.includes(option.value))
        .map(option => option.label).join(', '), (value, onChange, onVisibleChange) =>
        <Select label={scenarioLabel} placeholder="Выберите сценарий" value={value} onChange={value => onChange(value ?? [])} width="100%"
          mode="multiple" search clearable autoSorting={false} onVisibleChange={onVisibleChange}
          portalClassName="virtual-filter-scenario-list" documentCapture>
          {scenarioOptions.map(option => <List.Option key={option.value} value={option.value}>{option.label}</List.Option>)}
        </Select>), render: (_, row) =>
      <ScenarioEditor number={row} scenarios={scenarios} active={editor?.type === 'scenario' && editor.id === row.id}
        onVisibleChange={open => openEditor('scenario', row, open)}
        onCreate={() => {setEditor(null); setDialog({type: 'scenarioType', number: row});}}
        onEditSimple={scenario => {setEditor(null); setDialog({type: 'quick', number: row, scenario});}}
        onSave={scenarioId => updateRows(rows => rows.map(number => number.id === row.id ? {...number, scenarioId} : number))}/>},
    {title: 'Комментарий', key: 'comment', minWidth: 160,
      ...filterColumn('comment', 'Комментарий', '', value => value.trim(), (value, onChange) =>
        <TextField label="Комментарий" placeholder="Найти" value={value} onChange={event => onChange(event.target.value)}
          width="100%" clearable autoFocus/>), render: (_, row) =>
      <CommentEditor number={row} active={editor?.type === 'comment' && editor.id === row.id}
        onVisibleChange={open => openEditor('comment', row, open)}
        onSave={comment => updateRows(rows => rows.map(number => number.id === row.id ? {...number, comment} : number))}/>},
    {title: 'Дата покупки', key: 'purchased', dataIndex: 'purchased', width: 120,
      ...filterColumn('purchased', 'Дата покупки', emptyRange, ({from, to}) =>
        [from && `От ${formatDate(from)}`, to && `До ${formatDate(to)}`].filter(Boolean).join(' '),
      (value, onChange) => <PurchaseDateFields range={value} onChange={onChange}/>), render: formatDate},
    {key: 'actions', width: 36, minWidth: 36, align: 'center', className: 'virtual-number-action-cell',
      onHeaderCell: () => ({'aria-label': 'Действия'}), render: (_, row) =>
        <IconAction glyph="Delete20" label={'Отключить номер ' + row.number} onClick={() => openNumberDialog('disconnect', [row.id])}/>},
  ];
  const numberWord = new Intl.PluralRules('ru').select(unassigned) === 'one' ? 'номера' : 'номеров';
  const disconnectNumber = dialog?.type === 'disconnect' && dialog.ids.length === 1
    ? numbers.find(row => row.id === dialog.ids[0]) : null;

  function openNumberDialog(type, ids, bulk = false) {
    setEditor(null);
    setDialog({type, ids, bulk});
  }

  return <>
    <prototype-rail/>
    <main className="department-page department-list-page virtual-numbers-page">
      <header className="virtual-numbers-header">
        <h1>{title}</h1>
        <Popup trigger="click" placement="bottomRight" visible={exportOpen} onVisibleChange={setExportOpen}
          className="virtual-export-popup" content={<div className="virtual-export-menu">
            <button type="button" onClick={() => exportNumbers('xlsx')}>Скачать в XLSX</button>
            <button type="button" onClick={() => exportNumbers('csv')}>Скачать в CSV</button>
            <button type="button" onClick={() => exportNumbers('sheets')}>Скачать в Google Таблицы</button>
          </div>}>
          <IconAction glyph="Download16" label="Скачать список номеров" className="virtual-download-button"/>
        </Popup>
      </header>
      <div className="virtual-numbers-toolbar">
        <TextField id="virtual-number-search" placeholder="Найти номер" width={340} clearable
          prefix={icon('Search20')} value={query} onChange={event => {setQuery(event.target.value); setPage(1); setSelected([]);}}
          onClear={() => {setQuery(''); setPage(1); setSelected([]);}}/>
        <div className="virtual-numbers-toolbar-end">
          {unassigned > 0 && <div className="virtual-numbers-warning">
            {icon('AttentionFilled20')}
            <span>{'Сценарий входящей связи не настроен у\u00a0'}
              <button type="button" className="virtual-cell-link"
                onClick={() => applyFilter('scenario', [noScenario])}>{unassigned} {numberWord}</button>
            </span>
          </div>}
          <Button prefix={icon('Add20')} onClick={() => location.assign('./create/')}>Подключить номер</Button>
        </div>
      </div>
      <div className="virtual-numbers-table" role="region" aria-label={title}>
        {!!selected.length && <DirectoryBulkBar count={selected.length}>
          <Button theme="secondary" type="outline" size="extrasmall" onClick={() => openNumberDialog('bulkScenario', selected, true)}>
            {changeScenarioLabel}
          </Button>
          <Button theme="error" type="outline" size="extrasmall" prefix={icon('Delete16')}
            onClick={() => openNumberDialog('disconnect', selected, true)}>Отключить</Button>
        </DirectoryBulkBar>}
        <Table data={pageRows} columns={columns} rowKey="id"
          isBgWhite isFixedRowHeight showSelectAll noData="Номера не найдены"
          rowSelection={{selectedRowKeys: selected, onChange: setSelected}}
          paginationConfig={{current: shownPage, pageSize, total: filtered.length, showGoToPage: true}}
          onPaginationChange={(next, size) => {setPage(next); setPageSize(size); setSelected([]);}}/>
      </div>
    </main>
    {dialog?.type === 'scenarioType' && <ScenarioTypeModal onCancel={() => setDialog(null)} onBuilder={() => location.assign(scenarioUrl(dialog.number.id))}
      onQuick={() => setDialog({...dialog, type: 'quick'})}/>}
    {dialog?.type === 'quick' && <SimpleScenarioForm number={dialog.number} scenario={dialog.scenario}
      onCancel={() => setDialog(null)} onBack={dialog.scenario ? undefined : () => setDialog({...dialog, type: 'scenarioType'})}
      onSaved={simpleSaved}/>}
    {dialog?.type === 'bulkScenario' && <BulkScenarioDialog scenarios={scenarios} onCancel={() => setDialog(null)}
      onSave={scenarioId => updateSelectedRows((rows, ids) => rows.map(row => ids.has(row.id) ? {...row, scenarioId} : row),
        'Сценарий входящей связи изменён')}/>}
    {dialog?.type === 'disconnect' && <Modal visible title={disconnectNumber ? 'Отключение номера' : 'Отключение номеров'}
      width={disconnectNumber ? 420 : 480} onCancel={() => setDialog(null)}
      onOk={() => updateSelectedRows((rows, ids) => rows.filter(row => !ids.has(row.id)),
        dialog.ids.length === 1 ? 'Номер отключён' : 'Номера отключены')}
      okText="Отключить" cancelText="Отменить" okButtonProps={{theme: 'error', size: 'medium'}} cancelButtonProps={{size: 'medium'}}>
      <p className="department-delete-copy">{formatHint(disconnectNumber
        ? `Вы точно уверены, что хотите отключить номер ${disconnectNumber.number}?`
        : 'После отключения по этим номерам нельзя будет принимать и совершать звонки. Вы точно хотите отключить их?')}</p>
    </Modal>}
    {dialog?.type === 'sheets' && <Modal visible title="Выгрузка в Google Таблицы" width={420} onCancel={() => setDialog(null)}
      onOk={async () => {
        try {
          await navigator.clipboard.writeText(dialog.text);
          if (dialog.bulk) {
            setDialog(null);
            setSelected([]);
            setNotice('');
            notifyBulkSuccess('Данные скопированы');
          } else setNotice('Данные скопированы');
        } catch {
          setNotice('Не удалось скопировать данные');
        }
      }}
      okText="Скопировать данные" cancelText="Закрыть" okButtonProps={{size: 'medium'}} cancelButtonProps={{size: 'medium'}}>
      <p className="department-delete-copy">Скопируйте данные и вставьте их в новую таблицу. <a className="virtual-cell-link" href="https://sheets.google.com/new"
        rel="noopener noreferrer" target="_blank">Открыть Google Таблицы</a></p>
    </Modal>}
    {notice && <div className="department-toast" role="status">{notice}
      <IconAction glyph="Cancel20" label="Закрыть уведомление" onClick={() => setNotice('')}/></div>}
  </>;
}
