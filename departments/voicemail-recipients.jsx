import React, {useId, useRef, useState} from 'react';
import {Checkbox, Icon, Popup} from '@comagic/ui';
import {Hint} from './form-controls.jsx';

export default function VoicemailRecipients({groups, recipients, value, onChange}) {
  const label = 'Получатели сообщений';
  const popupId = useId();
  const trigger = useRef(null);
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState([]);
  const selected = new Set(value);
  const names = value.map(id => recipients.get(id)?.name).join(', ');

  function toggleRecipients(ids, checked) {
    const next = new Set(value);
    ids.forEach(id => checked ? next.add(id) : next.delete(id));
    onChange([...next]);
  }

  function closeOnEscape(event) {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    setOpen(false);
    trigger.current?.focus();
  }

  return <div className="simple-voicemail-field cmgui-select" onKeyDown={closeOnEscape}>
    <Popup trigger="click" placement="bottomLeft" visible={open} onVisibleChange={setOpen}
      documentCapture stopClickPropagation offsetY={4} showClassicMobilePopup
      className="simple-voicemail-popup" content={
        <div id={popupId} role="group" aria-label={label} className="simple-voicemail-options">
          {!groups.length && <div className="simple-voicemail-empty">Нет сотрудников</div>}
          {groups.map(({id, name, members}) => {
            const shown = expanded.includes(id);
            const ids = members.filter(employee => employee.email).map(employee => employee.id);
            const count = ids.filter(employeeId => selected.has(employeeId)).length;
            const listId = `${popupId}-${id}`;
            return <div key={id}>
              <div className="simple-voicemail-row simple-voicemail-department">
                <button type="button" aria-label={`${shown ? 'Свернуть' : 'Раскрыть'} «${name}»`}
                  aria-expanded={shown} aria-controls={listId}
                  onClick={() => setExpanded(current => shown ? current.filter(item => item !== id) : [...current, id])}>
                  <Icon component={shown ? 'ArrowDown16' : 'ArrowRight16'}/>
                </button>
                <Checkbox label={name} disabled={!ids.length} checked={ids.length > 0 && count === ids.length}
                  indeterminate={count > 0 && count < ids.length}
                  onChange={event => toggleRecipients(ids, event.target.checked)}/>
              </div>
              <div id={listId} hidden={!shown} className="simple-voicemail-members">
                {members.map(employee => {
                  if (!employee.email) return <Hint key={employee.id} text="У сотрудника не указан Email">
                    <div className="simple-voicemail-row simple-voicemail-unavailable" aria-disabled="true">
                      <Checkbox disabled label={employee.name}/>
                    </div>
                  </Hint>;
                  return <div className="simple-voicemail-row" key={employee.id}>
                    <Checkbox checked={selected.has(employee.id)}
                      onChange={event => toggleRecipients([employee.id], event.target.checked)}
                      label={<span className="picker-person-text"><span>{employee.name}</span><small>{employee.email}</small></span>}/>
                  </div>;
                })}
              </div>
            </div>;
          })}
        </div>
      }>
      <button ref={trigger} type="button" tabIndex={0} className="cmgui-select-field simple-voicemail-trigger"
        aria-label={label + ' *'} aria-expanded={open} aria-controls={open ? popupId : undefined}>
        {(open || names) && <span className="simple-voicemail-label" aria-hidden="true">{label}*</span>}
        <span className="cmgui-select-field-output" data-placeholder={!names || undefined}>{names || (open ? label : label + '*')}</span>
        <span className="cmgui-select-field-suffix"><Icon component={open ? 'ArrowUp16' : 'ArrowDown16'}/></span>
      </button>
    </Popup>
  </div>;
}
