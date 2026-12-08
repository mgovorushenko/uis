(() => {
  const scriptUrl = new URL(document.currentScript.src);
  const base = new URL('.', scriptUrl);
  const settings = [
    ['Сотрудники', 'employees/'],
    ['Отделы и группы', 'departments/'],
    ['Каналы коммуникаций', [
      ['Номера виртуальной АТС', 'virtual-pbx-numbers/'],
      ['SIP-номера', 'sip-numbers/'],
      ['SIM-карты'],
      ['Внешние АТС', 'external-pbx/'],
      ['Каналы чатов и заявок'],
      ['Виджеты на сайте'],
      ['Триггерные цепочки виджетов'],
      ['Формы на сайте'],
    ]],
    ['Обработка обращений', [
      ['Сценарии входящих звонков', '?section=incoming-calls'],
      ['Правила записи разговоров'],
      ['SMS-визитки'],
      ['SMS-извинения'],
      ['Черный список'],
      ['Блокировка показов виджетов'],
      ['Графики работы'],
      ['Автоперезвон', [['Спасение коммуникаций']]],
      ['Сценарии чатов', '?section=chats'],
      ['Сценарии обратных звонков'],
      ['Настройка заявок'],
      ['Форма сбора контактов'],
      ['Автосоздание контактов'],
    ]],
    ['Действия в звонке и чате', [
      ['Трансфер звонка'],
      ['Опции разговора'],
      ['Режим тренера'],
      ['Шаблоны сообщений в чате'],
    ]],
    ['Оценка коммуникаций', [
      ['Оценка сотрудника клиентом'],
      ['Правила анализа звонков'],
      ['Теги', 'tags/'],
      ['Условие пропущенных обращений'],
    ]],
    ['Аналитика рекламы', [
      ['Коллтрекинг', [
        ['Мониторинг коллтрекинга'],
        ['Правила коллтрекинга'],
        ['Номера коллтрекинга'],
        ['Блоки подменяемых номеров'],
        ['Блокировка роботов и IP'],
      ]],
      ['Имейлтрекинг', [
        ['Правила имейлтрекинга'],
        ['Почтовые ящики'],
        ['Блоки подменяемых почт'],
      ]],
      ['Пользовательские источники'],
      ['Офлайн источники'],
      ['Источники из CRM'],
      ['Загрузка расходов'],
    ]],
    ['Общие данные', [
      ['Сайты'],
      ['Мелодии'],
      ['Сегменты посетителей'],
      ['Статусы сотрудников'],
      ['События'],
      ['Списки входящих номеров'],
      ['Списки исходящих номеров', 'outgoing-number-lists/'],
      ['Пулы номеров'],
      ['Маска номера в виджете'],
    ]],
  ];

  const railTop = [
    ['Избранное', 'star_20'],
    ['Отчеты', 'analytic-report_20'],
    ['Дашборды', 'dashboard_20', 'dashboards/'],
    ['Рабочее место', 'message_20'],
    ['Контакты', 'contact_20'],
    ['Настройки', 'settings_20'],
    ['Интеграции', 'integrations_20'],
  ];
  const railBottom = [
    ['Уведомления', 'notification_20'],
    ['Помощь', 'info_20'],
    ['Администратор', 'user_20'],
  ];

  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('prototype-navigation.css' + scriptUrl.search, base);
  document.head.append(stylesheet);

  function isCurrent(path) {
    const target = new URL(path, base);
    const normalize = value => value.replace(/\/index\.html$/, '/').replace(/\/$/, '');
    const targetPath = normalize(target.pathname);
    const currentPath = normalize(location.pathname);
    if (path === '?section=incoming-calls' && currentPath === normalize(new URL('simple-call-scenario/', base).pathname)) return true;
    if (targetPath === normalize(base.pathname) && currentPath === targetPath) {
      const section = new URLSearchParams(location.search).get('section');
      return target.searchParams.get('section') === (section === 'incoming-calls' ? section : 'chats');
    }
    return targetPath === currentPath || (['external-pbx/', 'virtual-pbx-numbers/'].includes(path) && currentPath.startsWith(targetPath + '/'));
  }

  function hasCurrent(entries) {
    return entries.some(([, target]) => Array.isArray(target) ? hasCurrent(target) : target && isCurrent(target));
  }

  function hasAvailablePage(entries) {
    return entries.some(([, target]) => Array.isArray(target) ? hasAvailablePage(target) : Boolean(target));
  }

  function icon(name, size = 20) {
    return `<img src="${new URL('departments/assets/' + name + '.svg', base)}" width="${size}" height="${size}" alt="">`;
  }

  function railButton([label, glyph, path]) {
    const attrs = `class="prototype-rail-button" aria-label="${label}" title="${label}"`;
    if (path) return `<a ${attrs} href="${new URL(path, base)}" ${isCurrent(path) ? 'aria-current="page"' : ''}>${icon(glyph)}</a>`;
    const state = label === 'Настройки'
      ? `data-prototype-menu-toggle aria-controls="prototypeSettingsMenu" aria-expanded="false" ${hasCurrent(settings) ? 'data-current' : ''}`
      : 'disabled';
    return `<button type="button" ${attrs} ${state}>${icon(glyph)}</button>`;
  }

  class PrototypeRail extends HTMLElement {
    static get observedAttributes() { return ['brand']; }

    attributeChangedCallback() {
      const logo = this.querySelector('[data-outgoing-environment]');
      if (!logo) return;
      const octella = this.getAttribute('brand') === 'octella';
      const title = octella ? 'Octella · Switch to UIS' : 'UIS · Переключить на Octella';
      logo.setAttribute('aria-label', title);
      logo.title = title;
      logo.innerHTML = icon(octella ? 'logo-uis-rolands_32' : 'logo-uis_32', 32);
    }

    connectedCallback() {
      if (this.firstElementChild) return;
      this.innerHTML = `
        <aside class="prototype-rail" aria-label="Основная навигация">
          <div class="prototype-rail-stack">
            ${this.hasAttribute('brand')
              ? '<button class="prototype-rail-logo" type="button" data-outgoing-environment></button>'
              : `<a class="prototype-rail-logo" href="${base}" aria-label="UIS">${icon('logo-uis_32', 32)}</a>`}
            <button class="prototype-rail-search" type="button" aria-label="Поиск разделов" title="Поиск разделов"
              data-prototype-menu-toggle aria-controls="prototypeSettingsMenu" aria-expanded="false">${icon('search_16', 16)}</button>
            ${railTop.map(railButton).join('')}
          </div>
          <div class="prototype-rail-stack">${railBottom.map(railButton).join('')}</div>
        </aside>`;
      this.attributeChangedCallback();
    }
  }
  customElements.define('prototype-rail', PrototypeRail);

  const panel = document.createElement('nav');
  panel.className = 'prototypes-menu';
  panel.id = 'prototypeSettingsMenu';
  panel.setAttribute('aria-label', 'Настройки');
  panel.hidden = true;
  document.body.append(panel);

  const levels = [];
  let trigger;

  function appendLevel(title, entries, parentButton, focus = false) {
    const depth = levels.length;
    const column = document.createElement('section');
    column.className = 'prototype-menu-column';
    column.id = `prototypeSettingsLevel${depth}`;
    column.dataset.menuDepth = depth;
    column.setAttribute('aria-labelledby', `${column.id}Title`);
    const back = parentButton
      ? '<button type="button" class="prototype-menu-back" data-menu-back aria-label="Назад"></button>' : '';
    const rows = entries.map(([label, target], index) => {
      if (Array.isArray(target)) {
        return `<li><button type="button" data-menu-branch="${index}" aria-expanded="false"
          ${hasCurrent(target) ? 'data-current' : ''} ${hasAvailablePage(target) ? '' : 'data-no-available-pages'}>${label}</button></li>`;
      }
      if (!target) return `<li><span aria-disabled="true">${label}</span></li>`;
      return `<li><a href="${new URL(target, base)}" ${isCurrent(target) ? 'aria-current="page"' : ''}>${label}</a></li>`;
    });
    column.innerHTML = `<header>${back}<h2 id="${column.id}Title" tabindex="-1">${title}</h2></header><ul>${rows.join('')}</ul>`;
    levels.push({entries, column, parentButton});
    panel.append(column);
    if (parentButton) {
      parentButton.setAttribute('aria-expanded', 'true');
      parentButton.setAttribute('aria-controls', column.id);
      if (focus) column.querySelector('h2').focus({preventScroll: true});
      panel.scrollLeft = column.offsetLeft;
    }
  }

  function trimLevels(count) {
    while (levels.length > count) {
      const {column, parentButton} = levels.pop();
      parentButton?.setAttribute('aria-expanded', 'false');
      parentButton?.removeAttribute('aria-controls');
      column.remove();
    }
  }

  function close(restoreFocus = false) {
    if (panel.hidden) return;
    panel.hidden = true;
    trimLevels(0);
    trigger?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger?.focus();
    trigger = null;
  }

  function openBranch(branch, depth, focus) {
    const [title, entries] = levels[depth].entries[Number(branch.dataset.menuBranch)];
    trimLevels(depth + 1);
    appendLevel(title, entries, branch, focus);
  }

  panel.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse') return;
    const branch = event.target.closest('[data-menu-branch]');
    if (!branch || branch.getAttribute('aria-expanded') === 'true') return;
    openBranch(branch, Number(branch.closest('[data-menu-depth]').dataset.menuDepth), false);
  });

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-prototype-menu-toggle]');
    if (button) {
      const wasOpen = trigger === button;
      close();
      if (wasOpen) return;
      trigger = button;
      appendLevel('Настройки', settings);
      panel.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      panel.querySelector('button, a')?.focus();
      return;
    }
    if (!panel.contains(event.target)) {
      close();
      return;
    }
    const depth = Number(event.target.closest('[data-menu-depth]')?.dataset.menuDepth);
    const branch = event.target.closest('[data-menu-branch]');
    if (branch) {
      if (event.pointerType === 'mouse') return;
      if (branch.getAttribute('aria-expanded') === 'true') trimLevels(depth + 1);
      else openBranch(branch, depth, true);
    } else if (event.target.closest('[data-menu-back]')) {
      const {parentButton} = levels[depth];
      trimLevels(depth);
      parentButton.focus();
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) close(true);
  });
})();
