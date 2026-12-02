import React from 'react';
import {Alert, Modal} from '@comagic/ui';
import {Hint, formatHint} from './form-controls.jsx';

const registrationLabels = {
  registered: 'Зарегистрирована', unregistered: 'Не зарегистрирована', unknown: 'Статус неизвестен',
};
const connectionLabels = {
  registered: name => `${name} подключена`,
  unregistered: name => `${name} не подключена`,
  unknown: name => `Статус подключения «${name}» неизвестен`,
};

export function PbxStatus({status, employee = false, uisPbxName}) {
  const state = Object.hasOwn(registrationLabels, status) ? status : 'unknown';
  const label = uisPbxName ? connectionLabels[state](uisPbxName)
    : employee ? `Статус сторонней АТС: ${registrationLabels[state].toLocaleLowerCase('ru')}`
    : registrationLabels[state];
  return <Hint text={label}>
    <span className="pbx-status" role="img" aria-label={label} tabIndex={0}>
      <img width="20" height="20" src={`../external-pbx/assets/${state}_20.svg`} alt=""/>
    </span>
  </Hint>;
}

export function ExternalDeleteDialog({title, confirmation, affected, warning, instruction, onCancel, onConfirm}) {
  const blocked = affected.length > 0;
  return <Modal visible className="external-delete-dialog" title={title} width={420} onCancel={onCancel}
    onOk={() => {if (!blocked) onConfirm();}} okText="Удалить" cancelText="Отменить"
    okButtonProps={{theme: 'error', size: 'medium', disabled: blocked}} cancelButtonProps={{size: 'medium'}}>
    {blocked ? <div className="department-delete-body">
      <Alert type="error" withIcon width="100%" description={formatHint(warning + ': ' + affected.map(item => item.name).join(', '))}/>
      <p>{formatHint(instruction)}</p>
    </div> : <p className="department-delete-copy">{formatHint(confirmation)}</p>}
  </Modal>;
}
