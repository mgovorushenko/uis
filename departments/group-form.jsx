import React, {useRef, useState} from 'react';
import {Button, Checkbox, Icon, Modal, Popup, Switch, TextField, Typography} from '@comagic/ui';
import {Choice, DialLimitCounter, Hint as Tooltip, Notice, NumberWithOwner, OverflowText, PercentCounter, equalShares, formatHint, ico} from './form-controls.jsx';
import DialingPreview from './dialing-preview.jsx';
import {groupNumberOwner, loadPbx, pbxDialTargets, pbxNumberOwners} from './external-pbx-data.js';
import './group-form.css';

const modes = [
  'По приоритету', 'Одновременно на все', 'По очереди', 'Равномерно', 'По процентам', 'Веерный обзвон',
];
const sources = [
  'Все номера сотрудников', 'SIP-номера сотрудников', 'SIM-карты сотрудников', 'Доп. номера сотрудников',
  'Все сторонние АТС', 'SIP-логины', 'SIP-транки', 'SIP-URI',
];
const defaultSeconds = '30';
const sourceGroups = [
  {name: 'Номера сотрудников', options: sources.slice(0, 4)},
  {name: 'Сторонние АТС', options: sources.slice(4)},
];
const availableNumberLines = 8;
const demoExternalNumbers = [
  {id:'demo-login-2101', type:5, pbx:'SIP-логины — отдел продаж', number:'2101', owner:'Волкова Елена'},
  {id:'demo-login-2102', type:5, pbx:'SIP-логины — отдел продаж', number:'2102', owner:'Фёдоров Максим'},
  {id:'demo-trunk-3101', type:6, pbx:'SIP-транк — служба поддержки', number:'3101', owner:'Соколова Мария'},
  {id:'demo-trunk-3102', type:6, pbx:'SIP-транк — служба поддержки', number:'3102', owner:'Морозов Илья'},
  {id:'demo-uri-4101', type:7, pbx:'SIP-URI — сервисный центр', number:'sip:4101@example.com', owner:'Павлова Ольга'},
  {id:'demo-uri-4102', type:7, pbx:'SIP-URI — сервисный центр', number:'sip:4102@example.com', owner:'Орлов Сергей'},
];

function isExternalSource(source) {
  return sources.indexOf(source)>=4;
}

export function blankGroup() {
  return {
    id:null, kind:'group', name:'', extension:'', members:[], numberRecipients:[],
    mode:'Одновременно на все', time:defaultSeconds, disabledNumbers:[], interval:'5', numberDialLimit:availableNumberLines, criterion:'Количество звонков', period:'1', unit:'ч', missed:true, shares:{},
  };
}

function usesStatistics(form) {
  return form.mode==='Равномерно' || form.mode==='По процентам';
}

function enabledNumbers(form) {
  return form.numberRecipients.filter(row => !form.disabledNumbers?.includes(row.id));
}

function percentageError(form, active = enabledNumbers(form)) {
  if (form.mode!=='По процентам' || !active.length) return '';
  const percentages = active.map(row=>Number(form.shares[row.id]));
  if (percentages.some(value=>!Number.isInteger(value)||value<1||value>100)) {
    return 'Укажите для каждого номера значение от 1 до 100%.';
  }
  const total = percentages.reduce((sum,value)=>sum+value,0);
  return total===100?'':`Сумма процентов должна равняться 100%. Сейчас — ${total}%.`;
}

export function validGroup(form) {
  return Boolean(form.name.trim()) && (!form.numberRecipients.length ||
    (/^0*[1-9]\d*$/.test(form.time) && !percentageError(form) && (!usesStatistics(form) || Number(form.period)>=1)));
}

function modeDescription(form) {
  const count = form.criterion==='Количество звонков';
  switch (form.mode) {
    case 'По приоритету':
      return 'Звонок сначала поступает на первый номер в списке. Если по нему не ответят за указанное для него время, система позвонит на следующий. Чтобы изменить порядок, перетащите номера в списке.';
    case 'Одновременно на все':
      return 'Звонок поступает одновременно на номера с начала списка. Чтобы изменить порядок, перетащите номера.';
    case 'По очереди':
      return 'Каждый новый звонок поступает на следующий номер в списке. После последнего номера очередь начинается с первого. Чтобы изменить порядок, перетащите номера в списке.';
    case 'Равномерно':
      return count
        ? 'Звонок поступает на номер с наименьшим числом звонков за выбранный период'
        : 'Звонок поступает на номер с наименьшей суммарной длительностью звонков за выбранный период';
    case 'По процентам':
      return count
        ? 'Звонки распределяются так, чтобы доля звонков на каждый номер за выбранный период соответствовала заданному проценту.'
        : 'Звонки распределяются так, чтобы доля суммарной длительности звонков на каждый номер за выбранный период соответствовала заданному проценту.';
    case 'Веерный обзвон':
      return 'Звонок сначала поступает на первый номер. Пока никто не ответил, через заданный интервал система начинает звонить на следующий номер и продолжает дозвон на предыдущие в пределах их времени дозвона. Чтобы изменить порядок, перетащите номера в списке.';
  }
}

function moveNumber(rows, from, to) {
  const start = rows.findIndex(row=>row.id===from);
  const end = rows.findIndex(row=>row.id===to);
  if (start<0 || end<0 || start===end) return rows;
  const moved = [...rows];
  moved.splice(end,0,moved.splice(start,1)[0]);
  return moved;
}

function describeNumber(row) {
  return row.owner ? `${row.number} (${row.owner})` : row.number;
}

function dragTarget(target, drag, onMove) {
  return {
    onDragOver:event=>{if(drag.current) event.preventDefault();},
    onDrop:event=>{
      event.preventDefault();
      if (drag.current) onMove(drag.current,target);
      drag.current=null;
    },
  };
}

function NumberOrder({rows, index, drag, onMove}) {
  const row=rows[index];
  return <div className="priority">
    <button type="button" className="icon-button drag" draggable
      aria-label={`Переместить номер ${describeNumber(row)}`}
      title="Перетащите или используйте стрелки вверх и вниз"
      onDragStart={event=>{
        drag.current=row.id;
        event.dataTransfer.effectAllowed='move';
        event.dataTransfer.setData('text/plain',row.id);
      }}
      onDragEnd={()=>{drag.current=null;}}
      onKeyDown={event=>{
        if (event.key!=='ArrowUp' && event.key!=='ArrowDown') return;
        event.preventDefault();
        const target=rows[index+(event.key==='ArrowUp'?-1:1)];
        if (target) onMove(row.id,target.id);
      }}>{ico('drag-and-drop_20')}</button>
    <span>{index+1}</span>
  </div>;
}

function directoryEntries(employees, source, query) {
  const search=query.trim().toLocaleLowerCase('ru');
  const digits=/^[+\d\s()-]+$/.test(search)?search.replace(/\D/g,''):'';
  const sourceIndex=sources.indexOf(source);
  const externalDirectory=isExternalSource(source);
  const allExternal=source===sources[4];
  const groups=new Map();
  const entries=employees.flatMap(employee=>{
    const {id, name, external, number, phone, sim, sipLogin, sipTrunk, sipUri, licenses, pbxMethod, pbxId}=employee;
    const numberType = pbxMethod==='SIP-логин' ? 5 : pbxMethod==='SIP-транк' ? 6 : external ? 4 : 1;
    return [
      [number,numberType],
      [external?null:phone,3],
      [sim,2], [sipLogin,5], [sipTrunk,6], [sipUri,7],
    ].filter(([value])=>value && value!=='Не указан').map(([value,type])=>({
      id:`${id}-${type}-${value}`, number:value, owner:name, employeeId:id, type,
      pbx:external||sources[type], pbxId, hasVats:licenses.includes('ВАТС'),
    }));
  });
  if (externalDirectory) {
    entries.unshift(...loadPbx({empty:false}).flatMap(pbxDialTargets));
    entries.push(...demoExternalNumbers);
  }
  for (const {type,pbx,pbxId,detail,hasVats,employeeId,id,number,owner} of entries) {
    const matchesSource=externalDirectory
      ? type>=4 && (allExternal || type===sourceIndex)
      : sourceIndex===0 ? type<4 && hasVats : type===sourceIndex;
    if (!matchesSource) continue;
    const row={id,number,owner, ...(employeeId && {employeeId}),
      ...(detail && {detail}), ...(externalDirectory && !detail && {ownerKind:'externalEmployee'})};
    const name=externalDirectory?pbx:owner;
    const matchesSearch=describeNumber(row).toLocaleLowerCase('ru').includes(search) ||
      (externalDirectory && name.toLocaleLowerCase('ru').includes(search)) ||
      (digits && number.replace(/\D/g,'').includes(digits));
    if (!matchesSearch) continue;
    const groupId=externalDirectory?`pbx:${pbxId ?? `${type}:${pbx}`}`:`employee:${employeeId}`;
    if (!groups.has(groupId)) groups.set(groupId,{id:groupId,name,rows:[]});
    groups.get(groupId).rows.push(row);
  }
  return [...groups.values()];
}

function NumberSourceSelect({value, onChange}) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState([]);
  return <Popup trigger="click" placement="bottomLeft" visible={open} onVisibleChange={setOpen}
    className="group-source-popup" minWidth={246} content={
      <ul className="group-source-tree" aria-label="Источники номеров">
        {sourceGroups.map(({name, options}, index) => {
          const shown = expanded.includes(name);
          const id = `group-number-source-${index}`;
          return <li key={name}>
            <button className="group-source-branch" type="button" aria-expanded={shown} aria-controls={id}
              onClick={() => setExpanded(current => shown ? current.filter(item => item !== name) : [...current, name])}>
              <span className="group-number-expand" aria-hidden="true">{ico(shown?'math_minus_20':'math_plus_20')}</span>
              {name}
            </button>
            <ul id={id} hidden={!shown}>
              {options.map(option => <li key={option}>
                <button className="group-source-option" type="button" aria-current={option === value ? 'true' : undefined}
                  onClick={() => {onChange(option);setOpen(false);}}>{option}</button>
              </li>)}
            </ul>
          </li>;
        })}
      </ul>
    }>
    <button className="group-source-trigger" type="button" aria-label={`Источник номеров: ${value}`} aria-expanded={open}>
      <span>{value}</span><Icon component="ArrowListDown20"/>
    </button>
  </Popup>;
}

function NumberPicker({employees, existing, onAdd, onClose}) {
  const [source,setSource]=useState(sources[0]);
  const [searching,setSearching]=useState(false);
  const [query,setQuery]=useState('');
  const [expanded,setExpanded]=useState([]);
  const [picked,setPicked]=useState(()=>existing);
  const drag=useRef(null);
  const selected=new Set(picked.map(row=>row.id));
  const directory=directoryEntries(employees,source,query);
  const flat=source===sources[1]||source===sources[3];
  const externalDirectory=isExternalSource(source);
  const move=(from,to)=>setPicked(rows=>moveNumber(rows,from,to));

  function toggle(rows, checked) {
    const ids=new Set(rows.map(row=>row.id));
    setPicked(current=>{
      if (!checked) return current.filter(row=>!ids.has(row.id));
      const currentIds=new Set(current.map(row=>row.id));
      return [...current,...rows.filter(row=>!currentIds.has(row.id))];
    });
  }

  function cancel() {
    if (JSON.stringify(picked)!==JSON.stringify(existing)) window.unsavedChanges.confirm(onClose);
    else onClose();
  }

  function renderNumber(row, showOwner) {
    const label=showOwner
      ? <NumberWithOwner number={row.number} owner={row.detail || row.owner}/>
      : row.number;
    return <div className={`group-number-option${flat?' is-flat':''}${showOwner?' picker-person':''}`} key={row.id}>
      <Checkbox label={label} checked={selected.has(row.id)} onChange={()=>toggle([row],!selected.has(row.id))}/>
    </div>;
  }

  return <Modal visible title="Добавление номеров в группу" width={800}
    onCancel={cancel} onOk={()=>onAdd(picked)} okText="Добавить" cancelText="Отменить">
    <div className="picker group-number-picker">
      <div className="picker-source">
        <div className="picker-toolbar">
          {searching
            ? <TextField placeholder="Поиск по номеру или имени" value={query}
                onChange={event=>setQuery(event.target.value)} width="100%"/>
            : <NumberSourceSelect value={source} onChange={setSource}/>}
          <button type="button" className="icon-button" aria-label={searching?'Закрыть поиск':'Поиск номера'}
            onClick={()=>{setSearching(!searching);setQuery('');}}>
            {ico(searching?'cancel_20':'search_16')}
          </button>
        </div>
        <div className="picker-list">
          {!directory.length && <Typography className="group-picker-empty" variant="body" type="secondary" role="status">
            {query.trim()?'Ничего не найдено':'Нет номеров'}
          </Typography>}
          {flat?directory.flatMap(({rows})=>rows.map(row=>renderNumber(row,true))):directory.map(({id,name,rows})=>{
            const open=expanded.includes(id)||Boolean(query.trim());
            const checked=rows.every(row=>selected.has(row.id));
            const some=rows.some(row=>selected.has(row.id));
            return <div key={id}>
              <div className="group-number-owner">
                <button type="button" className="group-number-expand" aria-expanded={open}
                  aria-label={`Номера: ${name}`}
                  onClick={()=>setExpanded(current=>current.includes(id)
                    ?current.filter(key=>key!==id):[...current,id])}>
                  {ico(open?'math_minus_20':'math_plus_20')}
                </button>
                <Checkbox label={name} checked={checked} indeterminate={some&&!checked}
                  onChange={()=>toggle(rows,!checked)}/>
              </div>
              {open&&rows.map(row=>renderNumber(row,externalDirectory))}
            </div>;
          })}
        </div>
      </div>
      <div className={`picker-selection${picked.length?'':' is-empty'}`}>
        {!picked.length?<p className="picker-empty">{formatHint('Выберите номера в списке слева,')}<br/>{formatHint('чтобы добавить их в группу')}</p>:<>
          <div className="selection-heading">Выбранные номера <span className="muted">Всего: {picked.length}</span></div>
          {picked.map((row,index)=><div className="selected-person" key={row.id} {...dragTarget(row.id,drag,move)}>
            <NumberOrder rows={picked} index={index} drag={drag} onMove={move}/>
            <span className="group-number-selected" title={describeNumber(row)}>
              {row.number}{row.owner&&<small className="muted">{row.owner}</small>}
            </span>
            <button type="button" className="icon-button" aria-label={`Убрать из выбранных ${row.number}`}
              onClick={()=>toggle([row],false)}>{ico('cancel_16')}</button>
          </div>)}
        </>}
      </div>
    </div>
  </Modal>;
}

export default function GroupForm({form,setForm,employees,attempt,onSave,onCancel,storageError}) {
  const [picker,setPicker]=useState(false);
  const drag=useRef(null);
  const rows=form.numberRecipients;
  const active = enabledNumbers(form);
  const ownerById = pbxNumberOwners();
  const employeeById = new Map(employees.map(employee => [employee.id, employee]));
  const percentages=form.mode==='По процентам';
  const fan=form.mode==='Веерный обзвон';
  const simultaneous=form.mode==='Одновременно на все';
  const limitsConcurrency=fan||simultaneous;
  const ordered=limitsConcurrency || ['По приоритету','По очереди'].includes(form.mode);
  const maxNumberDialLimit=Math.min(active.length,availableNumberLines);
  const numberDialLimit=Math.max(1, Math.min(maxNumberDialLimit,form.numberDialLimit??availableNumberLines));
  const atNumberLineLimit=numberDialLimit===availableNumberLines&&active.length>availableNumberLines;
  const showNumberWarning=simultaneous&&numberDialLimit<active.length;
  const shareError=percentageError(form, active);
  const update=(field,value)=>setForm(current=>({...current,[field]:value}));
  const move=(from,to)=>setForm(current=>({...current,numberRecipients:moveNumber(current.numberRecipients,from,to)}));

  function setNumbers(numbers) {
    const membershipChanged=numbers.length!==rows.length || numbers.some(row=>!rows.some(old=>old.id===row.id));
    setForm(current=>{
      const next = {...current, numberRecipients:numbers,
        disabledNumbers:(current.disabledNumbers??[]).filter(id=>numbers.some(row=>row.id===id))};
      if (membershipChanged) next.shares = equalShares(enabledNumbers(next));
      return next;
    });
  }

  function setParticipation(id, enabled) {
    setForm(current=>{
      const disabled = current.disabledNumbers ?? [];
      const next = {...current, disabledNumbers:enabled ? disabled.filter(item=>item!==id) : [...disabled,id]};
      return {...next, shares:equalShares(enabledNumbers(next))};
    });
  }

  return <>
    <header>
      <button type="button" className="back" aria-label="Назад к группам" onClick={onCancel}>{ico('arrow-left-16')}</button>
      <h1>{form.id?'Редактирование группы':'Добавление группы'}</h1>
    </header>
    {storageError&&<Notice error>Не удалось сохранить данные в браузере. Проверьте доступность локального хранилища.</Notice>}
    <section className="card additional group-main-fields">
      <h2>Основные параметры</h2>
      <TextField label="Название" placeholder="Введите название" required width={340} maxLength={255} value={form.name}
        validation={attempt&&!form.name.trim()?'error':undefined} onChange={event=>update('name',event.target.value)}/>
      <TextField label="Внутренний номер" placeholder="Введите внутренний номер" width={340} inputMode="numeric" value={form.extension}
        onChange={event=>update('extension',event.target.value.replace(/\D/g,''))}/>
    </section>
    <section className="card group-number-card">
      <h2>Список номеров</h2>
      {!!rows.length&&<>
        <div className="controls department-routing">
          <Choice width={200} label="Порядок дозвона" value={form.mode} onChange={value=>update('mode',value)} options={modes} required/>
          <TextField label="Дозвон, сек" placeholder="Например, 30" inputMode="numeric" width={132} required
            value={form.time} validation={attempt&&!/^0*[1-9]\d*$/.test(form.time)?'error':undefined}
            onChange={event=>update('time',event.target.value.replace(/\D/g,''))}/>
          <DialingPreview mode={form.mode}/>
        </div>
        <Notice>{modeDescription(form)}</Notice>
        {limitsConcurrency&&active.length>0&&<div className={`controls capacity group-dial-capacity ${fan?'has-interval':'is-simultaneous'}`}>
          {fan&&<Choice label="Звонить следующему через" value={form.interval} onChange={value=>update('interval',value)}
            options={['5','10','15','20','30'].map(value=>({value,label:value+' сек'}))} width="100%" required/>}
          <div className="capacity-limit">
            <span className="capacity-label">
              <span>Лимит одновременного дозвона по номерам</span>
              <Tooltip maxWidth={360} text="На сколько номеров система может звонить одновременно. Если у сотрудника два номера, каждый учитывается отдельно.">
                <button type="button" className="field-info" aria-label="О лимите дозвона по номерам">{ico('info_20')}</button>
              </Tooltip>
            </span>
            <div className="counter-wrap">
              <DialLimitCounter value={numberDialLimit} max={maxNumberDialLimit}
                onChange={value=>update('numberDialLimit',value)}
                increaseTitle={atNumberLineLimit?'Достигнут лимит доступных линий':undefined}
                decreaseLabel="Уменьшить лимит по номерам" increaseLabel="Увеличить лимит по номерам"/>
              {atNumberLineLimit&&<Tooltip maxWidth={332} text="Достигнут лимит доступных линий. Увеличьте его, чтобы одновременно звонить на большее число номеров.">
                <span className="upgrade-limit" tabIndex={0} role="img" aria-label="Достигнут лимит доступных линий">{ico('upgrade_plan_20')}</span>
              </Tooltip>}
            </div>
          </div>
          {showNumberWarning&&<span className="capacity-warning" role="status">
            {formatHint(`Звонок поступит только на ${numberDialLimit===1?'первый номер':`первые ${numberDialLimit}`} из ${active.length} номеров`)}
          </span>}
        </div>}
        {usesStatistics(form)&&<>
          <div className="controls statistics">
            <Choice label="Учитывать" value={form.criterion} onChange={value=>update('criterion',value)}
              options={['Количество звонков','Длительность звонков']} required/>
            <div className="statistics-period">
              <span>За период</span>
              <TextField type="number" placeholder="—" width={64} min={1} value={form.period}
                validation={Number(form.period)<1?'error':undefined} onChange={event=>update('period',event.target.value)}/>
              <Choice value={form.unit} onChange={value=>update('unit',value)} width={120} required
                options={[{value:'ч',label:'Часы'},{value:'дн.',label:'Дни'},{value:'мес.',label:'Месяцы'}]}/>
            </div>
          </div>
          {form.criterion==='Количество звонков'&&<div className="statistics-checkbox">
            <Checkbox label="Учитывать пропущенные звонки" checked={form.missed} onChange={()=>update('missed',!form.missed)}/>
          </div>}
        </>}
        <div className="table-wrap group-numbers-table">
          <table>
            <colgroup>
              {ordered&&<col style={{width:80}}/>}
              <col/><col/><col style={{width:76}}/>
              {percentages&&<col style={{width:112}}/>}
              <col style={{width:44}}/>
            </colgroup>
            <thead><tr>
              {ordered&&<th aria-label="Порядок"/>}
              <th scope="col">Номер</th>
              <th scope="col">Кому принадлежит</th>
              <th scope="col" aria-label="Доступность"/>
              {percentages&&<th scope="col"><span className="percent-heading">Проценты
                <Tooltip text="Распределить проценты поровну">
                  <button type="button" className="percent-reset" aria-label="Распределить проценты поровну"
                    onClick={()=>update('shares',equalShares(active))}>{ico('columns-20')}</button>
                </Tooltip>
              </span></th>}
              <th aria-label="Действия"/>
            </tr></thead>
            <tbody>{rows.map((row,index)=><tr key={row.id} {...(ordered?dragTarget(row.id,drag,move):{})}>
              {ordered&&<td><NumberOrder rows={rows} index={index} drag={drag} onMove={move}/></td>}
              <td><OverflowText text={row.number}/></td>
              <td><OverflowText text={groupNumberOwner(row, employeeById, ownerById) || '—'}/></td>
              <td><Tooltip text={form.disabledNumbers?.includes(row.id) ? 'Номер недоступен для приёма входящих звонков' : 'Номер доступен для приёма входящих звонков'}>
                <span className="availability-switch"><Switch checked={!form.disabledNumbers?.includes(row.id)}
                  ref={button=>button?.setAttribute('aria-label', 'Доступность: ' + row.number)}
                  onChange={enabled=>setParticipation(row.id,enabled)}/></span>
              </Tooltip></td>
              {percentages&&<td className="percent-cell">
                {!form.disabledNumbers?.includes(row.id) ? <PercentCounter name={row.number} value={form.shares[row.id]??''}
                  onChange={value=>update('shares',{...form.shares,[row.id]:value})}/> : '—'}
              </td>}
              <td><button type="button" className="icon-button" aria-label={`Удалить номер ${row.number}`}
                onClick={()=>setNumbers(rows.filter(item=>item.id!==row.id))}>{ico('delete_20')}</button></td>
            </tr>)}</tbody>
          </table>
        </div>
        {shareError&&<Notice error>{shareError}</Notice>}
      </>}
      <div className={rows.length?'add-row':undefined}>
        <Button theme="secondary" type="outline" prefix={ico('add_20')} onClick={()=>setPicker(true)}>Добавить номер</Button>
      </div>
    </section>
    <footer><Button onClick={onSave}>Сохранить</Button><Button theme="secondary" type="outline" onClick={onCancel}>Отменить</Button></footer>
    {picker&&<NumberPicker employees={employees} existing={rows} onClose={()=>setPicker(false)}
      onAdd={numbers=>{setNumbers(numbers);setPicker(false);}}/>}
  </>;
}
