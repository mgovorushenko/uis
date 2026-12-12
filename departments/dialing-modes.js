export const freeMode = 'Самому свободному';
export const timeMode = 'По времени звонков';
const previousTimeMode = 'По времени разговоров';
export const countMode = 'По количеству звонков';

export function dialingModes(simultaneous) {
  return ['По приоритету', simultaneous, 'По очереди', freeMode, timeMode, countMode, 'Веерный обзвон'];
}

export function usesDialingStatistics(mode) {
  return mode === timeMode || mode === countMode;
}

export function usesDialingPercentages(form) {
  return usesDialingStatistics(form.mode) && Boolean(form.percentageModes?.[form.mode]);
}

export function migrateDialingMode(form) {
  if (form.mode === previousTimeMode || Object.hasOwn(form.percentageModes ?? {}, previousTimeMode)) {
    const {[previousTimeMode]: previous, ...percentageModes} = form.percentageModes ?? {};
    if (previous !== undefined && !Object.hasOwn(percentageModes, timeMode)) percentageModes[timeMode] = previous;
    form = {...form, mode: form.mode === previousTimeMode ? timeMode : form.mode, percentageModes};
  }
  if (form.mode !== 'Равномерно' && form.mode !== 'По процентам') return form;
  const {criterion, mode: previousMode, ...settings} = form;
  const mode = criterion === 'Длительность звонков' ? timeMode : countMode;
  return {
    ...settings,
    mode,
    percentageModes: {...settings.percentageModes, [mode]: previousMode === 'По процентам'},
  };
}

export function dialingStatisticsHint(form, numbers = false) {
  const {mode} = form;
  if (mode === freeMode) {
    return numbers
      ? 'Звонок поступит на номер, по которому дольше всего не было разговоров.'
      : 'Звонок поступит сотруднику, который дольше всех не разговаривал.';
  }
  if (!usesDialingStatistics(mode)) return undefined;
  if (usesDialingPercentages(form)) {
    const measure = mode === countMode ? 'в общем количестве звонков' : 'в общем времени разговоров';
    return 'Звонки распределяются так, чтобы доля ' + (numbers ? 'каждого номера' : 'каждого сотрудника') +
      ' ' + measure + ' за выбранный период соответствовала заданному проценту.';
  }
  const measure = mode === countMode ? 'наименьшее количество звонков' : 'наименьшее суммарное время разговоров';
  return 'Звонок поступит ' + (numbers ? 'на номер, по которому' : 'сотруднику, у которого') +
    ' ' + measure + ' за выбранный период.';
}
