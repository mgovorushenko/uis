(() => {
  const numberKey = 'uis-virtual-pbx-numbers-v1';
  const scenarioKey = 'incoming-call-scenarios-app-v1';
  const callbackMessage = 'Извините, сейчас мы не можем ответить. Пожалуйста, перезвоните позднее.';
  const transferMessage = {label: 'Сообщение клиенту, если никто не ответит', text: callbackMessage};
  const unansweredMessages = {
    apology: {
      label: 'Сообщение для клиента',
      text: callbackMessage,
    },
    voicemail: {
      label: 'Сообщение перед записью голосового сообщения',
      text: 'Пожалуйста, оставьте сообщение после сигнала.',
    },
    employee: transferMessage,
    department: transferMessage,
    pbx: transferMessage,
    number: transferMessage,
  };
  const demoScenarios = [
    ['Входящий сценарий для IVR', '+7 (925) 320-37-96', 7],
    ['ТЕСТ Входящий сценарий для IVR', '+7 (925) 233-10-19, +7 (925) 023-21-56', 10],
    ['Тестовый Служба поддержки', '+7 (925) 252-14-78', 5],
    ['Служба поддержки рабочее время', '+7 (925) 152-05-29, +7 (925) 152-77-58', 9],
    ['Голосовая почта на админов', '—', 0],
    ['Отдел продаж акции дополнительный сценарий', '+7 (925) 252-14-78, +7 (925) 023-19-57, +7 (925) 023-21-89', 5],
    ['Отдел продаж основный сценарий', '74953205723', 0],
    ['Выходные праздничные дни 31 дек - 9 янв', '—', 0],
  ];
  const demoNumbers = [
    ['+7 (495) 767-76-76', 1, 'номер 1'],
    ['+7 (495) 767-76-77', 4, 'номер 2'],
    ['+7 (911) 767-76-76', 0, 'номер кт', true],
    ['+7 (495) 767-76-78', 0, ''],
    ['+7 (495) 767-76-79', 0, ''],
    ['+7 (495) 767-76-80', 0, 'любимый номер шефа'],
  ].map(([number, scenario, comment, sim], index) => ({
    id: 'virtual-number-' + (index + 1), number, comment, sim: Boolean(sim), purchased: '2025-03-12',
    scenarioId: scenario ? 'incoming-call-scenario-' + scenario : '',
  }));

  function demoScenarioState(makeBoard = startBoard) {
    const now = Date.now();
    return {
      scenarios: demoScenarios.map(([name, assignedNumbers, processed], index) => ({
        id: 'incoming-call-scenario-' + (index + 1), name, assignedNumbers, processed, channels: [], settings: {},
        board: makeBoard(), createdAt: now - index * 1000, updatedAt: now - index * 1000,
      })),
      currentScenarioId: null,
      demoSeeded: true,
    };
  }

  function startBoard() {
    return {nodes: [{id: 'incoming', kind: 'start', x: 40, y: 348}], edges: [], viewport: {x: 0, y: 0, k: 1}};
  }

  function readNumbers() {
    try {
      const stored = JSON.parse(localStorage.getItem(numberKey));
      if (Array.isArray(stored)) return stored;
    } catch {}
    return structuredClone(demoNumbers);
  }

  function writeNumbers(numbers) {
    localStorage.setItem(numberKey, JSON.stringify(numbers));
  }

  function readScenarios() {
    const raw = localStorage.getItem(scenarioKey);
    if (raw === null) return demoScenarioState();
    const state = JSON.parse(raw);
    return Array.isArray(state?.scenarios) && (state.scenarios.length || state.demoSeeded) ? state : demoScenarioState();
  }

  function numbersForScenario(scenario) {
    const numbers = readNumbers();
    const managed = new Set([...demoNumbers, ...numbers].map(row => row.number));
    const legacy = (scenario.assignedNumbers || '').split(',').map(number => number.trim())
      .filter(number => number && number !== '—' && !managed.has(number));
    const assigned = numbers.filter(row => row.scenarioId === scenario.id).map(row => row.number);
    return [...new Set([...legacy, ...assigned])];
  }

  function assignScenario(numberId, scenarioId) {
    const numbers = readNumbers();
    if (!numbers.some(number => number.id === numberId)) throw new Error('Номер не найден');
    writeNumbers(numbers.map(number => number.id === numberId ? {...number, scenarioId} : number));
  }

  function saveScenarioForNumber(state, numberId, scenarioId) {
    const raw = localStorage.getItem(scenarioKey);
    localStorage.setItem(scenarioKey, JSON.stringify(state));
    try {
      assignScenario(numberId, scenarioId);
    } catch (error) {
      if (raw === null) localStorage.removeItem(scenarioKey);
      else localStorage.setItem(scenarioKey, raw);
      throw error;
    }
  }

  function simpleScenarioBoard(form) {
    const board = startBoard();
    function add(operation, from, outputKey = 'main', label = '', y = 348) {
      const id = 'operation-' + board.nodes.length;
      board.nodes.push({id, x: from.x + 420, y, ...operation});
      board.edges.push({id: from.id + '-' + id, source: from.id, target: id, outputKey, label, tone: 'plain'});
      return board.nodes.at(-1);
    }

    function transfer(type, name, callerNumberMode, timeout = 15) {
      if (type === 'department') return {
        kind: 'callTransferDepartment', title: 'На отдел: ' + name,
        settings: {callDepartment: {departmentName: name, callerNumberMode, employeeTimeout: Number(timeout)}},
      };
      if (type === 'employee') return {
        kind: 'callTransferEmployee', operationType: 'employee-transfer', title: 'На сотрудника: ' + name,
        settings: {simpleTransfer: {employeeName: name, responseTimeout: Number(timeout), callerNumberMode}},
      };
      if (type === 'group') return {
        kind: 'transfer', operationType: 'group-transfer', title: 'На группу: ' + name,
        settings: {groupTransfer: {groupName: name, callerNumberMode}},
      };
      if (type === 'manager') return {kind: 'callTransferPersonalManager', title: 'На персонального менеджера'};
      return type === 'pbx' ? {kind: 'callTransferPbx', title: 'На внешнюю АТС: ' + name, settings: {pbxName: name}}
        : {kind: 'callTransferExtension', title: 'На внешний номер: ' + name, settings: {number: name}};
    }

    function message(clip, text, title) {
      const messageText = clip.type === 'speech' ? clip.text : clip.type === 'melody' ? clip.file?.name : text;
      return {kind: 'callInfoMessage', operationType: 'info-message', title,
        settings: {infoMessage: {messageText: messageText || text, clip}}};
    }

    function addRoute(route, parent, outputKey, label, y) {
      if (route.greetingEnabled) {
        parent = add(message(route.greeting, 'Здравствуйте!', 'Приветствие'), parent, outputKey, label, y);
        outputKey = 'delivered';
        label = '';
      }
      const destination = add(transfer(route.type, route.targetName, form.callerId), parent, outputKey, label, y);
      const audio = unansweredMessages[route.outcome];
      if (!audio) return;
      const failedLabel = type => ({employee: 'Сотрудник не ответил', pbx: 'Внешняя АТС не ответила',
        number: 'На номер не ответили'}[type] ?? 'Никто не ответил');
      const clip = message(route.message, audio.text, audio.label);
      if (['employee', 'department', 'pbx', 'number'].includes(route.outcome)) {
        const fallback = add(transfer(route.outcome, route.fallbackName, route.fallbackCallerId, route.waiting),
          destination, 'failed', failedLabel(route.type), y);
        if (route.message.type !== 'none') add(clip, fallback, 'failed', failedLabel(route.outcome), y);
        return;
      }
      const missed = add(clip, destination, 'failed', failedLabel(route.type), y);
      if (route.outcome === 'voicemail') {
        add({
          kind: 'callVoicemail', title: 'Перевести на голосовую почту',
          settings: {voicemail: {recipientIds: route.recipientIds ?? [], recipientEmails: route.recipientEmails ?? []}},
        }, missed, 'delivered', '', y);
      }
    }

    if (form.mode === 'schedule') {
      const schedule = add({kind: 'schedule', operationType: 'schedule-distribution', title: 'Распределение по графику',
        settings: {schedule: {schedules: [{id: 'working-time', name: form.schedule}]}}}, board.nodes[0]);
      addRoute(form.work, schedule, 'working-time', form.schedule, 236);
      addRoute(form.off, schedule, 'out-of-schedule', 'Вне графика', 460);
    } else {
      addRoute(form.work, board.nodes[0], 'main', '', 348);
    }
    return board;
  }

  function saveSimpleScenario(form, {numberId, scenarioId} = {}) {
    const state = readScenarios();
    const previous = state.scenarios.find(item => item.id === scenarioId);
    if (scenarioId && !previous) throw new Error('Сценарий не найден');
    const now = Date.now();
    const scenario = {
      ...previous, id: previous?.id ?? crypto.randomUUID(), name: form.name, channels: [],
      settings: previous?.settings ?? {}, simpleSettings: form, board: simpleScenarioBoard(form),
      createdAt: previous?.createdAt ?? now, updatedAt: now,
    };
    const scenarios = previous ? state.scenarios.map(item => item.id === scenario.id ? scenario : item) : [scenario, ...state.scenarios];
    const next = {...state, scenarios};
    if (numberId) saveScenarioForNumber(next, numberId, scenario.id);
    else localStorage.setItem(scenarioKey, JSON.stringify(next));
    return scenario;
  }

  window.virtualPbxDirectory = {
    demoScenarioState, readNumbers, writeNumbers, readScenarios, numbersForScenario, saveScenarioForNumber, saveSimpleScenario,
    unansweredMessages,
  };
})();
