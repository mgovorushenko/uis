import React from 'react';

const menu = [
  ['Избранное', 'star_20'],
  ['Отчеты', 'analytic-report_20'],
  ['Дашборды', 'dashboard_20', '../dashboards/'],
  ['Рабочее место', 'message_20', '../'],
  ['Контакты', 'contact_20'],
  ['Настройки', 'settings_20'],
  ['Интеграции', 'integrations_20'],
];

const bottomMenu = [
  ['Уведомления', 'notification_20'],
  ['Помощь', 'info_20'],
  ['Куренкова Елена', 'user_20'],
];

function icon(name) {
  return <img src={`../departments/assets/${name}.svg`} alt=""/>;
}

export default function PrototypeSidebar({ highlightContacts }) {
  return <aside className="departments-nav" aria-label="Навигация">
    <div>
      <div className="nav-brand">
        <img src="../departments/assets/logo-uis_32.svg" alt="UIS"/>
        <button type="button" className="icon-button" aria-label="Поиск разделов" title="Поиск разделов"
          data-prototypes-toggle="" aria-expanded="false">
          {icon('search_16')}
        </button>
      </div>
      {menu.map(([label, glyph, href]) => {
        if (href) return <a key={label} href={href} aria-label={label} title={label}>{icon(glyph)}</a>;
        if (label === 'Настройки') {
          return <button key={label} type="button" className="active" aria-label={label} title={label}
            data-prototypes-toggle="" aria-expanded="false">
            {icon(glyph)}
          </button>;
        }
        return <button key={label} type="button" aria-label={label} title={label} disabled
          className={highlightContacts && label === 'Контакты' ? 'active' : undefined}>
          {icon(glyph)}
        </button>;
      })}
    </div>
    <div>{bottomMenu.map(([label, glyph]) => <button key={label} type="button" aria-label={label} title={label} disabled>{icon(glyph)}</button>)}</div>
  </aside>;
}
