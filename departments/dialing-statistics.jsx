import React from 'react';
import {Checkbox, Radio, RadioGroup, TextField} from '@comagic/ui';
import {Choice, Notice} from './form-controls.jsx';
import {countMode, dialingStatisticsHint, usesDialingPercentages} from './dialing-modes.js';

const units = [{value:'ч',label:'Часы'}, {value:'дн.',label:'Дни'}, {value:'мес.',label:'Месяцы'}];

export default function DialingStatistics({form, update, numbers = false}) {
  return <>
    <div className="controls statistics">
      <div className="statistics-period">
        <span>За период</span>
        <TextField type="number" aria-label="Период статистики" placeholder="—" min={1} max={999} width={64}
          value={form.period} validation={Number(form.period)<1?'error':undefined}
          onChange={event=>update('period',event.target.value)}/>
        <Choice value={form.unit} onChange={value=>update('unit',value)} width={120} required options={units}/>
      </div>
      <RadioGroup aria-label="Распределение звонков" value={usesDialingPercentages(form) ? 'percent' : 'even'}
        onChange={event=>update('percentageModes', {...form.percentageModes, [form.mode]: event.target.value === 'percent'})}>
        <Radio value="even">Равномерно</Radio>
        <Radio value="percent">По процентам</Radio>
      </RadioGroup>
    </div>
    <Notice>{dialingStatisticsHint(form, numbers)}</Notice>
    {form.mode===countMode&&<div className="statistics-checkbox">
      <Checkbox label="Учитывать пропущенные звонки" checked={form.missed}
        onChange={()=>update('missed',!form.missed)}/>
    </div>}
  </>;
}
