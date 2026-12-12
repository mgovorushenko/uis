import React, {useEffect, useRef, useState} from 'react';
import {Select, List, Tooltip} from '@comagic/ui';

export const ico=(name)=> <img alt="" src={'../departments/assets/'+name+'.svg'}/>;
export function Choice({label,value,onChange,options,width=340,disabled=false,placeholder,required=false,
 multiple=false,withTags=false,showRequired=false,search=false,showSelectAll,selectAllText,error,invalid=false,filterOption,displayRender}) {
 return <Select label={label} placeholder={placeholder||label} value={value||undefined}
  onChange={v=>onChange(v??(multiple?[]:''))} width={width} disabled={disabled}
  clearable={!required && !showRequired} autoSorting={false} required={showRequired}
  mode={multiple?'multiple':undefined} withTags={withTags} search={search}
  showSelectAll={showSelectAll} selectAllText={selectAllText}
  filterOption={filterOption} displayRender={displayRender}
  validation={invalid||error?'error':undefined} notificationText={formatHint(error)}>
  {options.map(choiceOption)}
 </Select>;
}
function choiceOption(option) {
 const {value, label, title, disabled} = typeof option === 'string' ? {value:option, label:option} : option;
 return <List.Option key={value} value={value} title={title} disabled={disabled}>{label}</List.Option>;
}

export function NumberWithOwner({number, owner}) {
 return <span className="picker-person-text"><span>{number}</span>{owner && <small>{owner}</small>}</span>;
}

export function OverflowText({text, children}) {
 const ref = useRef(null);
 const [clipped, setClipped] = useState(false);
 useEffect(() => {
  const element = ref.current;
  const measure = () => setClipped(element.scrollWidth > element.clientWidth);
  const observer = new ResizeObserver(measure);
  observer.observe(element);
  measure();
  return () => observer.disconnect();
 }, [text]);
 return <Hint text={clipped ? text : undefined} visible={clipped ? undefined : false}>
  <div tabIndex={clipped ? 0 : undefined}><div className="department-cell-ellipsis" ref={ref}>{children ?? text}</div></div>
 </Hint>;
}

export function formatHint(text) {
 return typeof text==='string'
  ? text.replace(/(?<![\p{L}\p{N}_-])(из-за|из-под|без|в|во|для|до|за|из|к|ко|между|на|над|о|об|обо|от|перед|по|под|при|про|с|со|у|через|а|и|или|но|не|ни)[ \t]+(?=\S)/giu,'$1\u00a0')
  : text;
}

export function Hint({text,...props}) {
 return <Tooltip {...props} text={formatHint(text)}/>;
}

export function Notice({children,error=false,blue=false}){return <div className={'notice '+(error?'error':blue?'blue':'')}>{ico('info_20')}<div>{formatHint(children)}</div></div>;}
export function equalShares(employees) {
 if (!employees.length) return {};
 const base = Math.floor(100 / employees.length);
 const remainder = 100 % employees.length;
 return Object.fromEntries(employees.map((employee, index) => [
  employee.id, base + Number(index < remainder),
 ]));
}

export function recipientShares(recipients, shares) {
 const stored = shares ?? {};
 return recipients.every(({id})=>Object.hasOwn(stored,id)) ? stored : equalShares(recipients);
}

export function PercentCounter({name,value,onChange}) {
 return <NumberCounter label={'Процент: '+name} value={value} onChange={onChange} max={100} stepSize={5}/>;
}

export function DialLimitCounter({value,max,onChange,decreaseLabel='Уменьшить максимум',increaseLabel='Увеличить максимум',increaseTitle}) {
 return <div className="counter">
  <button type="button" disabled={value<=1} onClick={()=>onChange(value-1)} aria-label={decreaseLabel}>{ico('math_minus_20')}</button>
  <output>{value}</output>
  <button type="button" disabled={value>=max} onClick={()=>onChange(value+1)} aria-label={increaseLabel} title={increaseTitle}>{ico('math_plus_20')}</button>
 </div>;
}

export function NumberCounter({label,value,onChange,max,stepSize=1}) {
 const number = Number(value || 1);
 const change = next => onChange(String(Math.min(max, Math.max(1, Math.trunc(next)))));
 const step = direction => change(number + direction * stepSize);

 return (
  <div className="percent-counter">
   <input aria-label={label} type="number" placeholder="—" inputMode="numeric" min={1} max={max} step={stepSize} value={value}
    onChange={event=>{
     const raw = event.target.value;
     if (raw==='') onChange('');
     else if (Number.isFinite(Number(raw))) change(Number(raw));
    }}
    onBlur={()=>{if(value==='') onChange('1');}}
    onKeyDown={event=>{
     if (event.key!=='ArrowUp' && event.key!=='ArrowDown') return;
     event.preventDefault();
     step(event.key==='ArrowUp' ? 1 : -1);
    }}/>
   <div className="percent-arrows">
    <button type="button" aria-label={'Увеличить: '+label} disabled={number>=max} onClick={()=>step(1)}>{ico('arrow-up-20')}</button>
    <button type="button" aria-label={'Уменьшить: '+label} disabled={number<=1} onClick={()=>step(-1)}>{ico('arrow-down-20')}</button>
   </div>
  </div>
 );
}
