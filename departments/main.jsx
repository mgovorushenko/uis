import React, {useState, useRef, useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {ConfigProvider, Button, TextField, Checkbox, Modal, Switch, Typography} from '@comagic/ui';
import '@comagic/ui/styles.css';
import {Headphones20, Message16, Message20, VirtualPbx16, VirtualPbx20} from '@comagic/ui/lib/icons/comagic/index.js';
import DepartmentList from './department-list.jsx';
import DialingPreview from './dialing-preview.jsx';
import ExternalEmployees from './external-employees.jsx';
import ExternalPbx from './external-pbx.jsx';
import OutgoingNumberLists from './outgoing-number-lists.jsx';
import VirtualPbxNumbers from './virtual-pbx-numbers.jsx';
import SipNumbers from './sip-numbers.jsx';
import VirtualPbxConnect from './virtual-pbx-connect.jsx';
import SimpleScenarioPage from './simple-call-scenario.jsx';
import ScenarioTypeModal from './scenario-type-modal.jsx';
import IncomingScenarioList from './incoming-scenario-list.jsx';
import {externalPbxEmployees} from './external-pbx-data.js';
import {demoDepartmentDirectory, demoEmployees as seed, demoExternalPbx, departmentStorageKey as storageKey, withDemoPbxGroups} from './department-defaults.js';
import GroupForm, {blankGroup, validGroup} from './group-form.jsx';
import {Choice, DialLimitCounter, Hint as Tooltip, Notice, PercentCounter, equalShares, formatHint, ico} from './form-controls.jsx';
import {directoryReferences, replaceDirectoryReferences, seedDirectoryReferences} from './scenario-references.js';
import './styles.css';
import './list.css';
import './dialing-preview.css';

const modes=['По приоритету','Одновременно всем','По очереди','Равномерно','По процентам','Веерный обзвон'];
const employeeSources = ['Сотрудники компании', 'Внешние сотрудники'];
const demoManagerIds = new Set(['1', '2', '4', '5']);
const canReceiveCalls = employee => Boolean(employee.external) || employee.licenses.includes('ВАТС');
const availableLines = 3;
const blank=()=>({id:null,name:'',members:[],mode:modes[0],time:'15',interval:'5',max:availableLines,criterion:'Количество звонков',period:'1',unit:'ч',missed:true,manager:'',extension:'',shares:{}});
const demoDepartments = demoDepartmentDirectory.map(department=>({...blank(), ...department}));

function departmentRoute(departments) {
 const hash = location.hash;
 if (hash === '#new-group') return {view:'edit', form:blankGroup()};
 if (hash === '#new') return {view:'edit', form:blank()};
 const department = departments.find(item => hash === '#edit/' + encodeURIComponent(item.id));
 return department ? {view:'edit', form:structuredClone(department)} : {view:'list', form:blank()};
}

function initial() {
 try {
  const data = withDemoPbxGroups(JSON.parse(localStorage.getItem(storageKey)) ?? {employees:seed,departments:demoDepartments});
  const employees = data.employees.map(employee =>
   employee.external ? {
    ...employee,
    licenses:[],
    external:employee.id==='3'&&employee.external==='Внешняя АТС' ? demoExternalPbx : employee.external,
   } : employee
  );
  const departments = data.departments.map(d=>d.kind==='group' ? {...blankGroup(), time:d.numberRecipients?.find(row=>Number(row.seconds)>0)?.seconds ?? '30', ...d}
   : {...d,mode:d.mode==='По кругу'?'По очереди':d.mode==='Одновременно'?'Одновременно всем':d.mode});
  return {...data, employees, departments};
 } catch {
  return {employees:seed,departments:[]};
 }
}
function EmployeeName({employee}) {
 if (!employee) return <span/>;
 if (!employee.external) return <span title={employee.name}>{employee.name}</span>;

 return (
  <Tooltip text={`${employee.name} (${employee.external})`}>
   <span>{employee.name} <span className="muted">({employee.external})</span></span>
  </Tooltip>
 );
}
const pickerLicenseIcons = {
 'ВАТС': VirtualPbx16,
 'ОМНИ': Message16,
 'Контакт-центр': Headphones20,
};

const tableLicenseIcons = {'ВАТС': VirtualPbx20, 'ОМНИ': Message20, 'Контакт-центр': Headphones20};

function LicenseIcons({employee, compact = false}) {
 const icons = compact ? pickerLicenseIcons : tableLicenseIcons;
 if (!employee.licenses.length) return compact ? <small aria-label="Без лицензий">–</small> : null;

 return <span className={compact ? "picker-license-icons" : "table-license-icons"}>
  {employee.licenses.map(license=>{
   const LicenseIcon = icons[license];
   const label = 'Лицензия ' + license;
   return LicenseIcon ? <Tooltip text={label} key={license}>
    <span className={compact ? `picker-license-icon${LicenseIcon===Headphones20?' is-headset':''}` : 'table-license-icon'} role="img" aria-label={label}>
     <LicenseIcon aria-hidden="true"/>
    </span>
   </Tooltip> : <small key={license}>{license}</small>;
  })}
 </span>;
}

function EmployeePickerDetails({employee}) {
 return employee.external ? <small title={employee.external}>{employee.external}</small> : <LicenseIcons employee={employee} compact/>;
}

function App(){
 const [db,setDb]=useState(initial);
 const [referencesReady,setReferencesReady]=useState(false);
 useEffect(()=>{
  try {
   if (window.virtualPbxDirectory) seedDirectoryReferences(localStorage, db.departments, window.virtualPbxDirectory.readScenarios);
  } catch {}
  setReferencesReady(true);
 }, []);
 const [externalDirectory] = useState(() => externalPbxEmployees().map(employee => ({
  id:employee.id, name:employee.description, external:employee.pbx, number:employee.extension,
  pbxMethod:employee.method, pbxId:employee.pbxId, licenses:[], rule:'Одновременно', seconds:30,
 })));
 const directoryEmployees = [...db.employees.filter(employee=>employee.id!=='3'), ...externalDirectory];
 const [form,setForm]=useState(()=>departmentRoute(db.departments).form);
 const [view,setView]=useState(()=>departmentRoute(db.departments).view);
 const [listTab,setListTab]=useState(()=>location.hash==='#groups'||form.kind==='group'?1:0);
 const routeHash=useRef(location.hash);
 const [modal,setModal]=useState(''),[picked,setPicked]=useState([]),[query,setQuery]=useState(''),[searchOpen,setSearchOpen]=useState(false),[source,setSource]=useState(employeeSources[0]),[attempt,setAttempt]=useState(false),[toast,setToast]=useState(''),[newName,setNewName]=useState(''),[newVats,setNewVats]=useState(true),[storageError,setStorageError]=useState(false);
 const drag=useRef(null), pickedDrag=useRef(null);
 function movePicked(from,to){setPicked(ids=>{if(!ids.includes(from)||!ids.includes(to)||from===to)return ids;const next=[...ids];next.splice(next.indexOf(from),1);next.splice(next.indexOf(to),0,from);return next;});}
 useEffect(()=>{try{localStorage.setItem(storageKey,JSON.stringify(db));setStorageError(false);}catch{setStorageError(true);}},[db]);
 useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(''),3500);return()=>clearTimeout(t);}},[toast]);
 const update=(key,value)=>setForm(f=>({...f,[key]:value}));
 const employees=form.members.map(id=>directoryEmployees.find(e=>e.id===id)).filter(Boolean);
 const managerOptions = directoryEmployees
  .filter(employee => demoManagerIds.has(employee.id) || employee.id === form.manager)
  .map(employee => ({value:employee.id, label:employee.name, disabled:!demoManagerIds.has(employee.id)}));
 const external = form.kind==='external';
 const routingEmployees = external ? (form.numberRecipients ?? []) : employees.filter(canReceiveCalls);
 const disabledMembers = form.disabledMembers ?? [];
 const callParticipants = routingEmployees.filter(employee=>!disabledMembers.includes(employee.id));
 const others = external ? [] : employees.filter(employee=>!canReceiveCalls(employee));
 const fanMode = form.mode === 'Веерный обзвон';
 const limitsConcurrency = fanMode || form.mode === 'Одновременно всем';
 const maxConcurrentCalls = Math.min(callParticipants.length, availableLines);
 const concurrentCalls = Math.max(1, Math.min(form.max ?? availableLines, maxConcurrentCalls));
 const atLineLimit = callParticipants.length > availableLines && concurrentCalls === availableLines;
 const invalidTime = callParticipants.length > 0 && !/^0*[1-9]\d*$/.test(form.time);
 const pickerEmployees = directoryEmployees.filter(employee =>
  Boolean(employee.external) === (source === employeeSources[1]) &&
  employee.name.toLowerCase().includes(query.toLowerCase())
 );
 const ordered = limitsConcurrency || ['По приоритету','По очереди'].includes(form.mode);
 const byPercentage = form.mode==='По процентам';
 const stat = form.mode==='Равномерно' || byPercentage;
 const storedShares = form.shares ?? {};
 const shares = callParticipants.every(employee=>Object.hasOwn(storedShares,employee.id))
  ? storedShares : equalShares(callParticipants);
 const total = callParticipants.reduce((sum,employee)=>sum+Number(shares[employee.id]),0);
 const invalidShare = callParticipants.some(employee=>{
  const share = Number(shares[employee.id]);
  return !Number.isFinite(share)||share<1||share>100;
 });
 const badShares = byPercentage&&callParticipants.length>0&&(Math.abs(total-100)>.001||invalidShare);

 function setMembers(ids) {
  setForm(current=>{
   const disabled = (current.disabledMembers ?? []).filter(id=>ids.includes(id));
   const eligible = directoryEmployees.filter(employee=>ids.includes(employee.id)&&canReceiveCalls(employee));
   const active = eligible.filter(employee=>!disabled.includes(employee.id));
   const changed = active.length!==callParticipants.length||active.some(employee=>!callParticipants.some(previous=>previous.id===employee.id));
   return {
    ...current,
    members:ids,
    disabledMembers:disabled,
    shares:changed?{}:current.shares,
   };
  });
 }

 function setParticipation(employee, enabled) {
  setForm(current=>{
   const disabled = current.disabledMembers ?? [];
   return {
    ...current,
    disabledMembers:enabled?disabled.filter(id=>id!==employee.id):[...new Set([...disabled,employee.id])],
    shares:external||canReceiveCalls(employee)?{}:current.shares,
   };
  });
 }

 function reorder(from,to) {
  if (!from||from===to) return;
  const ids = external ? routingEmployees.map(row=>row.id) : [...form.members];
  ids.splice(ids.indexOf(from),1);
  ids.splice(ids.indexOf(to),0,from);
  if (external) update('numberRecipients', ids.map(id=>routingEmployees.find(row=>row.id===id)));
  else setMembers(ids);
 }
 const originalForm = db.departments.find(department=>department.id===form.id) ?? (form.kind==='group'?blankGroup():blank());
 const hasUnsavedChanges = view === 'edit' && JSON.stringify(form) !== JSON.stringify(originalForm);
 useEffect(() => window.unsavedChanges.guardNavigation(() => hasUnsavedChanges), [hasUnsavedChanges]);

 useEffect(() => {
  function onHashChange() {
   const next = departmentRoute(db.departments);
   const hash = location.hash;
   function apply() {
    routeHash.current=hash;
    setView(next.view);
    setForm(next.form);
    setAttempt(false);
    setModal('');
    setListTab(hash==='#groups'||next.form.kind==='group'?1:0);
   }
   if (!hasUnsavedChanges) {
    apply();
    return;
   }
   window.history.replaceState(null,'',routeHash.current || location.pathname+location.search);
   window.unsavedChanges.confirm(()=>{
    window.history.replaceState(null,'',hash || location.pathname+location.search);
    apply();
   });
  }
  window.addEventListener('hashchange', onHashChange);
  return () => window.removeEventListener('hashchange', onHashChange);
 }, [db.departments, hasUnsavedChanges]);

 function navigate(hash) {
  if (location.hash !== hash) window.history.pushState(null, '', hash);
  routeHash.current=hash;
  window.scrollTo(0, 0);
 }

 function changeListTab(index) {
  setListTab(index);
  navigate(['#list','#groups'][index]);
 }

 function showList() {
  setView('list');
  changeListTab(listTab);
 }

 function commitDepartments(departments, replacements = []) {
  const nextDb = {...db, departments};
  let rollback;
  try {
   rollback = replaceDirectoryReferences(localStorage, replacements, directoryEmployees);
   localStorage.setItem(storageKey, JSON.stringify(nextDb));
  } catch {
   try { rollback?.(); } catch {}
   setStorageError(true);
   return false;
  }
  setDb(nextDb);
  return true;
 }

 function saveGroup() {
  setAttempt(true);
  if (!validGroup(form)) return;
  const item = {...form, id:form.id || crypto.randomUUID(), name:form.name.trim()};
  const next = form.id ? db.departments.map(row=>row.id===item.id?item:row) : [...db.departments,item];
  if (!commitDepartments(next, renamedRecord(item))) return;
  showList();
  setAttempt(false);
  setToast('Группа сохранена');
 }

 function save() {
  setAttempt(true);
  if (!form.name.trim() || invalidTime || badShares || (stat && callParticipants.length > 0 && Number(form.period) < 1)) {
   document.querySelector(!form.name.trim() ? '#departmentName' : invalidTime ? '#departmentRingTime' : '.error')
    ?.scrollIntoView({block:'center', behavior:'smooth'});
   return;
  }
  const item = {...form, id:form.id || String(Date.now()), name:form.name.trim()};
  if (limitsConcurrency && callParticipants.length) item.max = concurrentCalls;
  if (byPercentage) item.shares = shares;
  const departments = form.id ? db.departments.map(department => department.id === item.id ? item : department)
   : [...db.departments, item];
  if (!commitDepartments(departments, renamedRecord(item))) return;
  showList();
  setAttempt(false);
  setToast('Отдел сохранён');
 }

 function renamedRecord(next) {
  const old = db.departments.find(row => row.id === next.id);
  return old && old.name !== next.name ? [{old, next}] : [];
 }

 function deleteDepartments(rows, replacementIds) {
  const ids = new Set(rows.map(row => row.id));
  const removing = db.departments.filter(row => ids.has(row.id));
  if (!removing.length) return false;
  const remaining = db.departments.filter(row => !ids.has(row.id));
  const references = directoryReferences(localStorage, removing);
  const affected = removing.filter(row => references.get(row.id).length);
  const replacements = affected.map(old => ({old, next: remaining.find(row => row.id === replacementIds[old.id] &&
   (row.kind ?? 'company') === (old.kind ?? 'company'))}));
  if (replacements.some(({next}) => !next) || !commitDepartments(remaining, replacements)) return false;
  const group = removing[0].kind === 'group';
  setToast(removing.length === 1 ? group ? 'Группа удалена' : 'Отдел удалён' : group ? 'Группы удалены' : 'Отделы удалены');
  return true;
 }

 function assignManagers(ids, manager) {
  if (!demoManagerIds.has(manager)) return false;
  const available = new Set(ids);
  const departments = db.departments.map(row => available.has(row.id) && (!row.kind || row.kind === 'company')
   ? {...row, manager} : row);
  if (!commitDepartments(departments)) return false;
  setToast('Руководитель назначен');
  return true;
 }

 function cancel() {
  if (hasUnsavedChanges) window.unsavedChanges.confirm(showList);
  else showList();
 }

 function newDepartment() {
  const group = listTab===1;
  setForm(group?blankGroup():blank());
  setAttempt(false);
  setView('edit');
  navigate(group?'#new-group':'#new');
 }

 function editDepartment(department) {
  setForm(structuredClone(department));
  setAttempt(false);
  setView('edit');
  navigate('#edit/' + encodeURIComponent(department.id));
 }
 function modeText(){
  if (external) {
   switch (form.mode) {
    case 'По приоритету': return 'Звонок сначала поступает на первый номер в списке. Если по нему не ответят за указанное время, система позвонит на следующий. Чтобы изменить порядок, перетащите номера в списке.';
    case 'Одновременно всем': return 'Звонок поступает одновременно на доступные номера в пределах лимита одновременного дозвона.';
    case 'По очереди': return 'Каждый новый звонок поступает на следующий номер в списке. После последнего номера очередь снова начинается с первого. Чтобы изменить порядок, перетащите номера в списке.';
    case 'Равномерно': return form.criterion==='Количество звонков'
     ? 'Звонок поступает на номер с наименьшим числом звонков за выбранный период'
     : 'Звонок поступает на номер с наименьшей суммарной длительностью звонков за выбранный период';
    case 'По процентам': return form.criterion==='Количество звонков'
     ? 'Звонки распределяются так, чтобы доля звонков на каждый номер соответствовала заданному проценту за выбранный период.'
     : 'Звонки распределяются так, чтобы доля суммарной длительности звонков на каждый номер соответствовала заданному проценту за выбранный период.';
    default: return 'Звонок сначала поступает на первый номер в списке. Пока никто не ответил, через заданный интервал система звонит на следующий номер и продолжает дозвон на предыдущие. Чтобы изменить порядок, перетащите номера в списке.';
   }
  }
  switch(form.mode){case 'По приоритету':return 'Звонок сначала поступает первому сотруднику. Если он не ответит за указанное время — следующему. Чтобы изменить порядок, перетащите сотрудников в списке.';case 'Одновременно всем':return 'Звонок поступает нескольким сотрудникам одновременно. Количество одновременных вызовов ограничено заданным максимумом.';case 'По очереди':return 'Каждый новый звонок поступает следующему сотруднику в списке. Когда список заканчивается, очередь снова начинается с первого. Чтобы изменить порядок, перетащите сотрудников в списке.';case 'Равномерно':return form.criterion==='Количество звонков'?'Звонок поступает сотруднику с наименьшим числом звонков за выбранный период':'Звонок поступает сотруднику с наименьшей суммарной длительностью звонков за выбранный период';case 'По процентам':return 'Звонки распределяются так, чтобы доля '+(form.criterion==='Количество звонков'?'звонков':'общей длительности звонков')+' каждого сотрудника за выбранный период соответствовала заданному проценту. Укажите проценты в таблице ниже.';default:return 'Звонок сначала поступает первому сотруднику в списке. Пока никто не ответил, через заданный интервал система начинает звонить следующему, продолжая дозвон предыдущим. Чтобы изменить порядок, перетащите сотрудников в списке.';}}
 function table(rows, head=true, call=false) {
  const leading = routingEmployees.length>0&&ordered;
  const canReorder = leading&&call;
  const percentages = routingEmployees.length>0&&byPercentage;

  return <div className="table-wrap"><table>
   <colgroup>
    {leading&&<col style={{width:80}}/>}
    <col/><col style={{width:76}}/>
    {percentages&&<col style={{width:112}}/>}
    {!external&&<col style={{width:44}}/>}
   </colgroup>
   {head&&<thead><tr>
    {leading&&<th/>}
    <th>{external?'Номер':'Сотрудник'}</th><th scope="col" aria-label="Доступность"/>
    {percentages&&<th><span className="percent-heading">Проценты
     <Tooltip text="Распределить проценты поровну">
      <button type="button" className="percent-reset" aria-label="Распределить проценты поровну"
       disabled={!callParticipants.length} onClick={()=>update('shares',equalShares(callParticipants))}>{ico('columns-20')}</button>
     </Tooltip>
    </span></th>}
    {!external&&<th/>}
   </tr></thead>}
   <tbody>{rows.map((employee,index)=>{
    const chats = !external&&employee.licenses.includes('ОМНИ');
    const available = call||chats;
    const active = available&&!disabledMembers.includes(employee.id);
    const channels = call===chats?'звонков и чатов':call?'звонков':'чатов';
    const availability = `${external?'Номер':'Сотрудник'} ${active?'доступен':'недоступен'} для приёма входящих ${channels}`;
    const owner = external ? directoryEmployees.find(item=>item.id===employee.employeeId)?.name : '';
    return <tr key={employee.id}
     onDragOver={canReorder?event=>{if(drag.current) event.preventDefault();}:undefined}
     onDrop={canReorder?event=>{event.preventDefault();reorder(drag.current,employee.id);drag.current=null;}:undefined}>
     {leading&&<td>{canReorder&&<div className="priority">
      <button type="button" className="icon-button drag" draggable
       onDragStart={event=>{drag.current=employee.id;event.dataTransfer.setData('text/plain',employee.id);}}
       onDragEnd={()=>{drag.current=null;}}
       onKeyDown={event=>{
        if(event.key==='ArrowUp'&&index>0){event.preventDefault();reorder(employee.id,rows[index-1].id);}
        if(event.key==='ArrowDown'&&index<rows.length-1){event.preventDefault();reorder(rows[index+1].id,employee.id);}
       }}
       title="Перетащите или используйте стрелки вверх и вниз" aria-label={'Приоритет: '+employee.name}>{ico('drag-and-drop_20')}</button>
      <span>{index+1}</span>
     </div>}</td>}
     <td><div className="person">{external
      ? <Tooltip text={owner?`${employee.name} (${owner})`:employee.name}>
         <span>{employee.name}{owner&&<span className="muted"> ({owner})</span>}</span>
        </Tooltip>
      : <><EmployeeName employee={employee}/><LicenseIcons employee={employee}/></>}</div></td>
     <td><Tooltip text={availability}>
      <span className="availability-switch">
       <Switch checked={active} disabled={!available}
        ref={button=>button?.setAttribute('aria-label','Доступность: '+employee.name)}
        onChange={enabled=>setParticipation(employee,enabled)}/>
      </span>
     </Tooltip></td>
     {percentages&&<td className="percent-cell">{call&&active?
      <PercentCounter name={employee.name} value={shares[employee.id]}
       onChange={value=>update('shares',{...shares,[employee.id]:value})}/>
      :<span className="percent-empty">—</span>}
     </td>}
     {!external&&<td><button type="button" className="icon-button" aria-label={'Удалить из отдела: '+employee.name} title="Удалить из отдела"
      onClick={()=>setMembers(form.members.filter(id=>id!==employee.id))}>{ico('delete_20')}</button></td>}
    </tr>;
   })}</tbody>
  </table></div>;
 }
 const managerField = <div className="manager-field">
  <Choice label="Руководитель" placeholder="Выберите руководителя" value={form.manager}
   onChange={value=>update('manager',value)} options={managerOptions}/>
  <Tooltip maxWidth={400} text={'В списке отображаются только сотрудники с ролью, которая позволяет просматривать обращения «По себе и своим подчиненным» или «По выбранным сотрудникам и отделам».'}>
   <button className="field-info" aria-label="О руководителе отдела">{ico('info_20')}</button>
  </Tooltip>
 </div>;
 const extensionField = <TextField label="Внутренний номер" placeholder="Введите внутренний номер" width={340} inputMode="numeric" value={form.extension} onChange={e=>update('extension',e.target.value.replace(/[^0-9]/g,''))}/>;
 const nameField = <TextField id="departmentName" label="Название" placeholder="Введите название" required width={340} value={form.name} onChange={e=>update('name',e.target.value)} validation={attempt&&!form.name.trim()?'error':undefined}/>;
 return <><prototype-rail/>
 <main className={view==='list'?'department-page department-list-page':'department-page'}>
 {view==='list'?(
  <DepartmentList tab={listTab} onTabChange={changeListTab} departments={db.departments} employees={directoryEmployees} references={referencesReady ? directoryReferences(localStorage, db.departments) : new Map()}
   onAdd={newDepartment} onEdit={editDepartment} onDelete={deleteDepartments}
   onAssignManager={assignManagers} managers={directoryEmployees.filter(employee => demoManagerIds.has(employee.id))}
   storageError={storageError&&<Notice error>Не удалось сохранить данные в браузере. Проверьте доступность локального хранилища.</Notice>}/>
 ):form.kind==='group'?(
  <GroupForm form={form} setForm={setForm} employees={directoryEmployees} attempt={attempt} onSave={saveGroup}
   onCancel={cancel} storageError={storageError}/>
 ):<>
 <header><button className="back" aria-label="Назад к отделам" onClick={cancel}>{ico('arrow-left-16')}</button><h1>{external?'Настройки внешнего отдела':form.id?'Редактирование отдела':'Добавление отдела'}</h1></header>
 {storageError&&<Notice error>Не удалось сохранить данные в браузере. Проверьте доступность локального хранилища.</Notice>}
 <section className="card additional"><h2>Основные параметры</h2>{nameField}{managerField}{extensionField}</section>
 <section className="card"><h2>{external?'Список номеров':'Список сотрудников'}</h2>
 {routingEmployees.length>0&&<><div className="controls department-routing"><Choice width={200} label="Порядок дозвона" value={form.mode} onChange={v=>update('mode',v)} options={modes} required/><TextField id="departmentRingTime" label="Дозвон, сек" placeholder="Например, 15" inputMode="numeric" required width={132} value={form.time} onChange={e=>update('time',e.target.value.replace(/[^0-9]/g,''))} validation={attempt&&invalidTime?'error':undefined}/><DialingPreview mode={form.mode}/></div><Notice>{modeText()}</Notice>
 {stat&&<><div className="controls statistics"><Choice label="Учитывать" value={form.criterion} onChange={v=>update('criterion',v)} options={['Количество звонков','Длительность звонков']} width={340} required/><div className="statistics-period"><span>За период</span><TextField type="number" placeholder="—" min={1} max={999} width={64} value={form.period} onChange={e=>update('period',e.target.value)} validation={Number(form.period)<1?'error':undefined}/><Choice value={form.unit} onChange={v=>update('unit',v)} options={[{value:'ч',label:'Часы'},{value:'дн.',label:'Дни'},{value:'мес.',label:'Месяцы'}]} width={120} required/></div></div>{form.criterion==='Количество звонков'&&<div className="statistics-checkbox"><Checkbox label="Учитывать пропущенные звонки" checked={form.missed} onChange={()=>update('missed',!form.missed)}/></div>}</>}
 {limitsConcurrency&&callParticipants.length>0&&(
  <div className="controls capacity">
   {fanMode&&<Choice label="Звонить следующему через" value={form.interval} onChange={v=>update('interval',v)}
    options={['5','10','15','20','30'].map(v=>({value:v,label:v+' сек'}))} width={240} required/>}
   <div className="capacity-limit">
    <span className="capacity-label">
     Лимит одновременного дозвона
     <Tooltip maxWidth={360} text={external?'Максимальное число номеров, на которые может одновременно поступать звонок. Предел зависит от количества доступных линий':'Максимальное число сотрудников отдела, которым может одновременно поступать звонок. Предел зависит от количества доступных линий'}>
      <button className="field-info" aria-label="О лимите одновременного дозвона">{ico('info_20')}</button>
     </Tooltip>
    </span>
    <div className="counter-wrap">
     <DialLimitCounter value={concurrentCalls} max={maxConcurrentCalls} onChange={value=>update('max',value)}
       increaseTitle={atLineLimit?'Достигнут лимит доступных линий':undefined}/>
     {atLineLimit&&(
      <Tooltip maxWidth={332} text={external?'Достигнут лимит доступных линий. Увеличьте его, чтобы одновременно звонить на большее число номеров.':'Достигнут лимит доступных линий. Увеличьте лимит, чтобы одновременно звонить большему числу сотрудников.'}
       footer={<button className="text-link" onClick={()=>setToast('Окно с увеличением лимита линий')}>Увеличить лимит</button>}>
       <button className="upgrade-limit" aria-label="Увеличить лимит линий">{ico('upgrade_plan_20')}</button>
      </Tooltip>
     )}
    </div>
   </div>
   {concurrentCalls<callParticipants.length&&(fanMode
    ? <span className="capacity-warning">{formatHint(`Одновременный дозвон до ${concurrentCalls} из ${callParticipants.length} ${external?'номеров':'сотрудников'}`)}</span>
    : <Tooltip text={external?'Для каждого звонка номера выбираются случайным образом в пределах заданного лимита.':'Для каждого звонка сотрудники выбираются случайным образом в пределах заданного максимума.'}>
       <span className="capacity-warning" tabIndex={0}>{formatHint(`Звонок поступит ${external?'на ':''}${concurrentCalls} из ${callParticipants.length} ${external?'номеров':'сотрудников'}`)}</span>
      </Tooltip>
   )}
  </div>
 )}
 {table(routingEmployees,true,true)}{badShares&&<Notice error>{invalidShare?(external?'Укажите для каждого номера значение от 1 до 100%.':'Укажите для каждого сотрудника значение от 1 до 100%.'):<>Общая сумма процентов должна равняться 100%. Сейчас — {Number(total.toFixed(2))}%.</>}</Notice>}</>}
 {others.length>0&&<>{routingEmployees.length>0&&<p className="group-label">{others.length===1?'Не может':'Не могут'} принимать входящие звонки:</p>}{table(others,!routingEmployees.length)}</>}
 {!external&&<div className="add-row"><Button theme="secondary" type="outline" prefix={ico('add_20')} onClick={()=>{setPicked([...form.members]);setQuery('');setSearchOpen(false);setSource(employeeSources[0]);setModal('employees');}}>Добавить сотрудника</Button></div>}
 {external&&!routingEmployees.length&&<p className="muted">Нет номеров</p>}
 {!external&&callParticipants.length>0&&<Notice blue>Дозвон на номера каждого сотрудника выполняется по его личным настройкам.<br/><button className="text-link" onClick={()=>setModal('numbers')}>Посмотреть номера и правила дозвона</button></Notice>}
 </section><footer><Button onClick={save}>Сохранить</Button><Button theme="secondary" type="outline" onClick={cancel}>Отменить</Button></footer></>}
 </main>
 <Modal visible={modal==='employees'} title="Добавление сотрудника в отдел" width={800} onCancel={()=>setModal('')} onOk={()=>{setMembers(picked);setModal('');}} okText="Добавить" cancelText="Отменить"><div className="picker"><div className="picker-source"><div className="picker-toolbar">{searchOpen?<TextField placeholder="Поиск сотрудника" value={query} onChange={e=>setQuery(e.target.value)} width="100%"/>:<Choice value={source} onChange={setSource} options={employeeSources} width="100%" required/>}<button className="icon-button" aria-label={searchOpen?"Закрыть поиск":"Поиск сотрудника"} onClick={()=>{setSearchOpen(!searchOpen);setQuery('');}}>{searchOpen?ico('cancel_20'):ico('search_16')}</button></div><div className="picker-list">{searchOpen&&query.trim()&&pickerEmployees.length===0&&<Typography className="picker-no-results" variant="body" type="secondary" role="status">Ничего не найдено</Typography>}{pickerEmployees.map(e=><div className="picker-person" key={e.id}><Checkbox checked={picked.includes(e.id)} onChange={()=>setPicked(p=>p.includes(e.id)?p.filter(id=>id!==e.id):[...p,e.id])} label={<span className="picker-person-text"><span>{e.name}</span><EmployeePickerDetails employee={e}/></span>}/><button className="icon-button employee-edit" aria-label={"Редактировать сотрудника: "+e.name} onClick={()=>setToast('Окно с редактированием сотрудника')}>{ico('settings_20')}</button></div>)}</div>{source===employeeSources[0]&&<Button className="picker-create" theme="secondary" type="ghost" prefix={ico('add_20')} onClick={()=>setToast('Окно с добавлением нового сотрудника')}>Добавить нового сотрудника</Button>}</div><div className={`picker-selection${picked.length ? '' : ' is-empty'}`}>{!picked.length ? <p className="picker-empty">Выберите сотрудников в списке слева, чтобы добавить их в отдел</p> : <><div className="selection-heading">Выбранные сотрудники <span className="muted">Всего: {picked.length}</span></div>{picked.map((id,i)=><div className="selected-person" key={id} onDragOver={ev=>{if(pickedDrag.current)ev.preventDefault();}} onDrop={ev=>{ev.preventDefault();movePicked(pickedDrag.current,id);pickedDrag.current=null;}}><div className="selected-priority"><button className="icon-button drag" draggable aria-label={'Переместить: '+directoryEmployees.find(e=>e.id===id)?.name} title="Перетащите или используйте стрелки вверх и вниз" onDragStart={ev=>{pickedDrag.current=id;ev.dataTransfer.effectAllowed='move';ev.dataTransfer.setData('text/plain',id);}} onDragEnd={()=>{pickedDrag.current=null;}} onKeyDown={ev=>{if(ev.key==='ArrowUp'&&i>0){ev.preventDefault();movePicked(id,picked[i-1]);}if(ev.key==='ArrowDown'&&i<picked.length-1){ev.preventDefault();movePicked(picked[i+1],id);}}}>{ico('drag-and-drop_20')}</button><span className="badge">{i+1}</span></div><EmployeeName employee={directoryEmployees.find(e=>e.id===id)}/><button className="icon-button" aria-label={"Убрать из выбранных: "+directoryEmployees.find(e=>e.id===id)?.name} onClick={()=>setPicked(p=>p.filter(x=>x!==id))}>{ico('cancel_16')}</button></div>)}</>}</div></div></Modal>
 <Modal visible={modal==='numbers'} title="Номера и порядок дозвона" width={1020} onCancel={()=>setModal('')} onOk={()=>setModal('')} okText="Закрыть" showCancelButton={false}>
  <div className="table-wrap numbers"><table><thead><tr><th>Сотрудник</th><th>Порядок дозвона</th><th>Номера и время дозвона</th><th>Внутренний номер</th></tr></thead>
   <tbody>{callParticipants.map(employee=><tr key={employee.id}>
    <td>{employee.name}</td><td>{employee.external ? '—' : employee.rule}</td>
    <td>{employee.external ? '—' : <>
      {employee.id==='7' ? <Tooltip text="Номер не доступен"><span className="unavailable-dial-number" tabIndex={0}>{employee.phone}</span></Tooltip> : employee.phone}
      <span className="muted"> ({employee.seconds} с)</span>
    </>}</td>
    <td>{employee.number || '—'}</td>
   </tr>)}</tbody>
  </table></div>
 </Modal>
 <Modal visible={modal==='newEmployee'} title="Новый сотрудник" width={440} onCancel={()=>setModal('employees')} onOk={()=>{if(!newName.trim())return;const e={id:String(Date.now()),name:newName.trim(),licenses:newVats?['ВАТС']:[],number:'',phone:'Не указан',rule:'Одновременно',seconds:30};setDb(d=>({...d,employees:[...d.employees,e]}));setPicked(p=>[...p,e.id]);setModal('employees');}} okText="Добавить" cancelText="Отменить" okButtonProps={{disabled:!newName.trim()}}><div className="new-employee"><TextField label="Имя сотрудника" placeholder="Введите имя сотрудника" required value={newName} onChange={e=>setNewName(e.target.value)} width="100%"/><Checkbox label="Лицензия ВАТС" checked={newVats} onChange={()=>setNewVats(!newVats)}/></div></Modal>
 {toast&&<div className="department-toast" role="status">{toast}</div>}
 </>;
}
export function mountScenarioTypeModal(container, props) {
 const root = createRoot(container);
 root.render(<ConfigProvider locale="ru" theme="comagic"><ScenarioTypeModal {...props}/></ConfigProvider>);
 return () => root.unmount();
}

export function mountIncomingScenarioList(container) {
 const root = createRoot(container);
 return props => root.render(<ConfigProvider locale="ru" theme="comagic"><IncomingScenarioList {...props}/></ConfigProvider>);
}

const root = document.getElementById('root');
if (root) {
 const Page = {employees: ExternalEmployees, 'external-pbx': ExternalPbx, 'outgoing-number-lists': OutgoingNumberLists, 'virtual-pbx-numbers': VirtualPbxNumbers, 'sip-numbers': SipNumbers, 'virtual-pbx-connect': VirtualPbxConnect, 'simple-call-scenario': SimpleScenarioPage}[root.dataset.prototypePage] ?? App;
 createRoot(root).render(Page === OutgoingNumberLists ? <Page/> : <ConfigProvider locale="ru" theme="comagic">
  <Page/>
 </ConfigProvider>);
}
