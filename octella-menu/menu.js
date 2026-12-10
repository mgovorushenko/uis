(() => {
  const scriptUrl = new URL(document.currentScript.src);
  const base = new URL('../', scriptUrl);

  const variant = document.body.dataset.variant === '2' ? 2 : 1;
  const leaf = label => [label, label];
  const group = (label, entries) => [label, entries];
  const tabGroup = (label, tabs) => [label, {tabs}];
  const L = (...labels) => labels.map(leaf);
  const settings = variant === 1 ? [
    group('Telephony', [
      ...L('Phone Numbers', 'SIP-Lines', 'SIP-trunks'),
      tabGroup('Outgoing Caller ID', ['Caller ID Groups', 'Caller ID Rules']),
    ]),
    group('Call Handling', L('Scenario', 'Call blocking', 'Conversation Options')),
    group('Employees & Access', L('Employees', 'Group Permissions', 'Status List', 'Activity schedule')),
    group('Quality Assurance', L('Speech analytics', 'Tag Management')),
    group('Security & Access', L('Security', 'IP Whitelists', 'Authorization Management')),
    group('General Settings', L('Files', 'Websites', 'Notifications')),
  ] : [
    tabGroup('Employees & Permissions', ['Employees', 'Group Permissions']),
    group('Communication Channels', L('Phone Numbers', 'SIP-Lines', 'SIP-trunks', 'Caller ID Groups', 'Caller ID Rules')),
    group('Routing & Handling', L('Scenario', 'Call blocking', 'Activity schedule')),
    group('Call & Chat Actions', L('Conversation Options')),
    group('Quality Assurance', L('Speech analytics', 'Tag Management')),
    group('General Settings', L('Websites', 'Files', 'Status List', 'Notifications')),
    group('Security & Access', L('Security', 'IP Whitelists', 'Authorization Management')),
  ];
  const integration = L('Integrations', 'HTTP Notifications', 'Tech log');
  const railTop = [
    ['Dashboards', 'dashboard_20'],
    ['Statistics', 'analytic-report_20'],
    ['Calls', 'assets/icons/call-active_20'],
    ['Settings', 'settings_20'],
    ['Integrations', 'integrations_20'],
    ['Autodialer', 'assets/icons/robot_20'],
    ['Chats', 'message_20'],
    ['Contacts', 'contact_20'],
    ['FMC lines', 'assets/icons/call-contact-number_20'],
  ];
  const railBottom = [
    ['Balance', 'upgrade_plan_20'],
    ['Administrator', 'user_20'],
  ];
  let activeLeaf = null;
  let activeTab = 0;
  const page = document.querySelector('#section');
  const pageTitle = document.querySelector('#sectionTitle');
  const tabBar = document.querySelector('#sectionTabs');
  function showSection(label, target) {
    activeLeaf = label;
    activeTab = 0;
    if (target && typeof target === 'object' && target.tabs) {
      page.hidden = false;
      pageTitle.textContent = label;
      tabBar.replaceChildren(...target.tabs.map((name, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.setAttribute('role', 'tab');
        b.textContent = name;
        b.addEventListener('click', () => selectTab(i));
        b.addEventListener('keydown', e => {
          const next = e.key === 'ArrowRight' ? (i + 1) % target.tabs.length : e.key === 'ArrowLeft' ? (i + target.tabs.length - 1) % target.tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? target.tabs.length - 1 : null;
          if (next !== null) { e.preventDefault(); selectTab(next); tabBar.children[next].focus(); }
        });
        return b;
      }));
      function selectTab(i) {
        activeTab = i;
        [...tabBar.children].forEach((b, n) => { b.setAttribute('aria-selected', String(n === i)); b.tabIndex = n === i ? 0 : -1; });
      }
      selectTab(0);
      close();
      pageTitle.focus();
    } else {
      page.hidden = true;
      tabBar.replaceChildren();
      for (const {column, entries} of levels) {
        column.querySelectorAll('[data-menu-leaf], [data-menu-branch]').forEach(button => {
          const idx = Number(button.dataset.menuLeaf ?? button.dataset.menuBranch);
          const [name, value] = entries[idx];
          button.toggleAttribute('data-current', Array.isArray(value) ? hasCurrent(value) : name === activeLeaf);
        });
      }
    }
    document.querySelectorAll('[data-prototype-menu-toggle]').forEach(b => {
      const name = b.getAttribute('aria-label');
      b.toggleAttribute('data-current', name === 'Settings' ? hasCurrent(settings) : name === 'Integrations' ? hasCurrent(integration) : false);
    });
  }

  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('prototype-navigation.css' + scriptUrl.search, base);
  document.head.append(stylesheet);

  function hasCurrent(entries) {
    return entries.some(([label, target]) => Array.isArray(target) ? hasCurrent(target) : label === activeLeaf);
  }
  function hasAvailablePage(entries) { return entries.length > 0; }

  function icon(name, size = 20) {
    return `<img src="${new URL((name.includes('/') ? name : 'departments/assets/' + name) + '.svg', base)}" width="${size}" height="${size}" alt="">`;
  }

  function railButton([label, glyph]) {
    const state = ['Settings', 'Integrations'].includes(label)
      ? 'data-prototype-menu-toggle aria-controls="prototypeSettingsMenu" aria-expanded="false"'
      : 'disabled';
    return `<button type="button" class="prototype-rail-button" aria-label="${label}" title="${label}" ${state}>${icon(glyph)}<span>${label}</span></button>`;
  }

  class PrototypeRail extends HTMLElement {
    static get observedAttributes() { return ['brand']; }

    attributeChangedCallback() {
      const logo = this.querySelector('[data-outgoing-environment]');
      if (!logo) return;
      logo.setAttribute('aria-label', 'Octella');
      logo.title = 'Octella';
      logo.innerHTML = icon('logo-uis-rolands_32', 32) + '<span>Octella</span>';
    }

    connectedCallback() {
      if (this.firstElementChild) return;
      this.innerHTML = `
        <aside class="prototype-rail" aria-label="Main navigation">
          <div class="prototype-rail-stack">
            ${this.hasAttribute('brand')
              ? '<div class="prototype-rail-logo" data-outgoing-environment></div>'
              : `<a class="prototype-rail-logo" href="${base}" aria-label="UIS">${icon('logo-uis_32', 32)}</a>`}
            <button class="prototype-rail-search" type="button" aria-label="Search sections" title="Search is outside prototype scope" disabled>${icon('search_16', 16)}</button>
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
  panel.setAttribute('aria-label', 'Settings');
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
      ? '<button type="button" class="prototype-menu-back" data-menu-back aria-label="Back"></button>' : '';
    const rows = entries.map(([label, target], index) => {
      if (Array.isArray(target)) {
        return `<li><button type="button" data-menu-branch="${index}" aria-expanded="false"
          ${hasCurrent(target) ? 'data-current' : ''} ${hasAvailablePage(target) ? '' : 'data-no-available-pages'}>${label}</button></li>`;
      }
      return `<li><button type="button" data-menu-leaf="${index}" ${label === activeLeaf ? 'data-current' : ''}>${label}</button></li>`;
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
      const name = button.getAttribute('aria-label');
      appendLevel(name, name === 'Integrations' ? integration : settings);
      panel.setAttribute('aria-label', name);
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
      if (branch.getAttribute('aria-expanded') === 'true') {
        if (event.detail === 0) trimLevels(depth + 1);
      } else openBranch(branch, depth, true);
    } else if (event.target.closest('[data-menu-leaf]')) {
      const leaf = event.target.closest('[data-menu-leaf]');
      const [label, target] = levels[depth].entries[Number(leaf.dataset.menuLeaf)];
      showSection(label, target);
    } else if (event.target.closest('[data-menu-back]')) {
      const {parentButton} = levels[depth];
      trimLevels(depth);
      parentButton.focus();
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) close(true);
  });
  trigger = document.querySelector('[aria-label="Settings"][data-prototype-menu-toggle]');
  appendLevel('Settings', settings);
  panel.hidden = false;
  trigger.setAttribute('aria-expanded', 'true');
})();