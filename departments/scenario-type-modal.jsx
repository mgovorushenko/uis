import React, {useState} from 'react';
import {Icon, Modal} from '@comagic/ui';
import {formatHint} from './form-controls.jsx';
import './scenario-type-modal.css';

const selectionModes = [
  {id: 'quick', title: 'Простая настройка', icon: 'Lightning20', image: 'quick-setup', crop: true,
    description: 'Простая переадресация входящих звонков, например, на сотрудника или отдел'},
  {id: 'builder', title: 'Конструктор сценария', icon: 'Distribution20', image: 'scenario-builder',
    description: 'Гибкая настройка приема входящих звонков с учётом различных условий'},
];

export default function ScenarioTypeModal({onCancel, onQuick, onBuilder}) {
  const [mode, setMode] = useState('quick');
  return <Modal visible title="Создание сценария" width={576}
    onCancel={onCancel} onOk={mode === 'quick' ? onQuick : onBuilder}
    okText="Продолжить" cancelText="Отменить" okButtonProps={{size: 'medium'}} cancelButtonProps={{size: 'medium'}}>
    <div className="virtual-scenario-modes" role="radiogroup" aria-label="Способ создания сценария">
      {selectionModes.map(item => <label className={'virtual-scenario-mode' + (mode === item.id ? ' is-selected' : '')} key={item.id}>
        <span className="virtual-mode-header">{<Icon component={item.icon}/>}<span>{item.title}</span>
          <span className={'cmgui-radio virtual-mode-radio' + (mode === item.id ? ' cmgui-radio-checked' : '')}>
            <input className="cmgui-radio-input" type="radio" name="scenario-mode" value={item.id}
              checked={mode === item.id} onChange={() => setMode(item.id)}/>
            <span className="cmgui-radio-inner" aria-hidden="true"/>
          </span>
        </span>
        <span className={'virtual-mode-preview' + (item.crop ? ' is-cropped' : '')}>
          <img src={new URL('../../virtual-pbx-numbers/assets/' + item.image + '.png', import.meta.url).href} alt=""/>
        </span>
        <span>{formatHint(item.description)}</span>
      </label>)}
    </div>
  </Modal>;
}
