import React from 'react';
import {Button, Icon, Switch, TextField} from '@comagic/ui';
import {Choice, Hint, ico} from './form-controls.jsx';
import './call-availability.css';

const defaultDuration = {value: '30', unit: 'seconds'};
const defaultRule = {id: 'remaining', targets: null, duration: defaultDuration};

function getRules(value, ids) {
  if (value?.rules && !value.duration) return value.rules;
  if (!value?.duration) return [defaultRule];

  // Preserve the equivalent settings saved by the previous form.
  const targets = value.scope === 'selected' ? value.selectedIds : ids;
  const rules = (value.individual ? value.rules : []).map(rule => ({
    ...rule, targets: rule.targets.filter(id => targets.includes(id)),
  })).filter(rule => rule.targets.length);
  const remaining = targets.filter(id => !rules.some(rule => rule.targets.includes(id)));
  if (value.scope === 'all') rules.push({...defaultRule, duration: value.duration});
  else if (remaining.length) rules.push({id: 'default', targets: remaining, duration: value.duration});
  return rules;
}

function getAvailability(value, options) {
  const ids = options.map(option => option.value);
  const storedRules = getRules(value, ids);
  const exceptions = storedRules.flatMap(rule => {
    if (rule.targets === null) return [];
    const targets = rule.targets.filter(id => ids.includes(id));
    return targets.length || !rule.targets.length ? [{...rule, targets}] : [];
  });
  const fallback = storedRules.find(rule => rule.targets === null) ?? defaultRule;
  return {skipBusy: value?.skipBusy ?? false, pauseEnabled: value?.pauseEnabled ?? false, rules: [...exceptions, fallback]};
}

const validDuration = ({value}) => /^[1-9]\d{0,2}$/.test(value);

export function prepareCallAvailability(value, options) {
  if (!value) return undefined;
  const settings = getAvailability(value, options);
  const validRules = settings.rules.filter(rule => rule.targets?.length !== 0 && validDuration(rule.duration));
  if (settings.pauseEnabled && validRules.length !== settings.rules.length) return null;
  if (!validRules.some(rule => rule.targets === null)) validRules.push(defaultRule);
  return {...settings, rules: validRules};
}

function SettingSwitch({label, checked, onChange, hint}) {
  return <div className="availability-switch-row">
    <label>
      <Switch checked={checked} onChange={onChange}
        ref={button => button?.setAttribute('aria-label', label)}/>
      <span>{label}</span>
    </label>
    {hint && <Hint text={hint} maxWidth={360}>
      <button type="button" className="field-info" aria-label={'О настройке «' + label + '»'}>{ico('info_20')}</button>
    </Hint>}
  </div>;
}

function Duration({duration, onChange, attempt}) {
  return <div className="availability-duration">
    <TextField aria-label="Время паузы" placeholder="30" inputMode="numeric" required width="100%"
      value={duration.value} validation={attempt && !validDuration(duration) ? 'error' : undefined}
      onChange={event => {
        const digits = event.target.value.replace(/\D/g, '');
        onChange({...duration, value: digits ? String(Math.min(999, Math.max(1, Number(digits)))) : ''});
      }}/>
    <div className="availability-units">
      <Choice placeholder="Единица времени" width={144} required value={duration.unit}
        options={[{value: 'seconds', label: 'Секунды'}, {value: 'minutes', label: 'Минуты'}]}
        onChange={unit => onChange({...duration, unit})}/>
    </div>
  </div>;
}

export default function CallAvailability({value, onChange, options, numbers = false, attempt}) {
  const settings = getAvailability(value, options);
  const {skipBusy, pauseEnabled, rules} = settings;
  const update = patch => onChange({...settings, ...patch});
  const ids = options.map(option => option.value);
  const fallback = rules.at(-1);
  const exceptions = rules.slice(0, -1);
  const assigned = new Set(exceptions.flatMap(rule => rule.targets));
  const hasUnassigned = ids.some(id => !assigned.has(id));
  const canAddRule = hasUnassigned;
  const addHint = ids.length && !hasUnassigned
    ? numbers ? 'Все номера уже выбраны в правилах' : 'Все сотрудники уже выбраны в правилах'
    : undefined;
  const recipientPlaceholder = numbers ? 'Номера' : 'Сотрудники';
  const requiredRecipients = numbers ? 'Выберите хотя бы один номер' : 'Выберите хотя бы одного сотрудника';
  const fallbackLabel = assigned.size
    ? numbers ? 'Остальные номера' : 'Остальные сотрудники'
    : numbers ? 'Все номера' : 'Все сотрудники';

  function changeRule(id, patch) {
    update({rules: rules.map(rule => rule.id === id ? {...rule, ...patch} : rule)});
  }

  return <section className="card call-availability" id="call-availability">
    <h2>Дополнительно</h2>
    <SettingSwitch label={numbers ? 'Не звонить на занятые номера' : 'Не звонить занятым сотрудникам'}
      checked={skipBusy} onChange={checked => update({skipBusy: checked})}
      hint={numbers ? 'Если по номеру уже идёт разговор, новый звонок на него не поступит'
        : 'Если сотрудник уже разговаривает, новый звонок ему не поступит'}/>
    <SettingSwitch label="Пауза после разговора" checked={pauseEnabled}
      onChange={checked => update({pauseEnabled: checked})}
      hint={numbers ? 'После разговора новые звонки не будут поступать на номер, пока действует пауза'
        : 'После разговора у сотрудника включится статус «Не беспокоить». Пока действует пауза, ему не будут поступать новые звонки'}/>
    {pauseEnabled && <div className="availability-fields">
      {exceptions.map((rule, index) => {
        const choices = options.map(option => ({
          ...option, disabled: assigned.has(option.value) && !rule.targets.includes(option.value),
        }));
        return <div className="availability-rule" key={rule.id}>
          <Choice placeholder={recipientPlaceholder} width="100%" options={choices} value={rule.targets}
            onChange={targets => changeRule(rule.id, {targets})}
            multiple search={{optionsLengthForShowSearch: 0}} showSelectAll selectAllText="Выбрать все" showRequired
            error={attempt && !rule.targets.length ? requiredRecipients : undefined}/>
          <span className="availability-arrow" aria-hidden="true"><Icon component="TransferToRight20"/></span>
          <Duration duration={rule.duration} attempt={attempt} onChange={next => changeRule(rule.id, {duration: next})}/>
          <Button round theme="secondary" type="outline" prefix={<Icon component="Cancel20"/>}
            onClick={() => update({rules: rules.filter(item => item.id !== rule.id)})}>
            <span className="department-visually-hidden">Удалить правило {index + 1}</span>
          </Button>
        </div>;
      })}
      <div className="availability-rule">
        <TextField value={fallbackLabel} aria-label={fallbackLabel} width="100%" disabled/>
        <span className="availability-arrow" aria-hidden="true"><Icon component="TransferToRight20"/></span>
        <Duration duration={fallback.duration} attempt={attempt} onChange={duration => changeRule(fallback.id, {duration})}/>
      </div>
      <Hint text={addHint} visible={addHint ? undefined : false}>
        <span className="availability-add" tabIndex={addHint ? 0 : undefined} aria-label={addHint}>
          <Button theme="secondary" type="outline" prefix={<Icon component="Add20"/>}
            disabled={!canAddRule}
            onClick={() => update({rules: [...exceptions, {id: crypto.randomUUID(), targets: [], duration: defaultDuration}, fallback]})}>
            Добавить правило
          </Button>
        </span>
      </Hint>
    </div>}
  </section>;
}
