import { useId, useState } from "react";
import { Select, Tooltip } from "@comagic/ui";
import { useController, useWatch } from "react-hook-form";
import { FormSelect } from "@comagic/reports/lib/components/form/select/index.js";
import { FormTextArea } from "@comagic/reports/lib/components/form/text-area/index.js";

const help = {
  type: "Выберите, как показать данные на дашборде, например, линейный график или столбчатая диаграмма",
  source: "Отчет, из которого виджет берет данные. От источника зависят доступные показатели",
  metric: "Выберите, что будет измерять виджет. Например, количество звонков или долю пропущенных.",
  group: "Разделите данные на группы, например по сайту. Для каждой группы на графике появится своя линия.",
  limit: "Сколько групп можно показать на графике одновременно",
  chartGroup: "Разделите данные на группы, например по сайту",
  heatmapColumns: "Выберите, по чему сгруппировать данные в столбцах",
  heatmapRows: "Выберите, по чему сгруппировать данные в строках",
  tableGroup: "Выберите, по чему объединить строки таблицы",
  tableColumns: "Выберите данные для столбцов. Чтобы изменить порядок, перетащите столбцы.",
  reportConfig: "Сводный отчёт группирует данные, детальный показывает отдельные записи",
  chartSecond: "Сравните два показателя в одном виджете",
  funnelStage: "Выберите показатель для каждого этапа. Расположите этапы в порядке прохождения воронки.",
  tileSize: "Значение определяет размер каждой секции карты",
  tileColor: "Значение определяет цвет каждой секции карты",
  second: "Сравните два показателя на одном графике. У второго показателя будет своя шкала.",
};

export function Help({ field, label }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <Tooltip text={<span id={id} role="tooltip">{help[field]}</span>} innerClassname="widget-help-tooltip"
      visible={visible} onVisibleChange={setVisible} placement="right" mouseEnterDelay={0.3}
      maxWidth="min(260px, calc(100vw - 32px))">
      <button className="widget-help" type="button" aria-label={`Подсказка: ${label}`} aria-describedby={visible ? id : undefined}
        onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) setVisible(true); }}
        onBlur={() => setVisible(false)} onClick={() => setVisible(true)}
        onKeyDown={(event) => { if (event.key === "Escape" && visible) { event.stopPropagation(); setVisible(false); } }}>
        <img src="../assets/icons/info_20.svg" alt="" />
      </button>
    </Tooltip>
  );
}

export function HelpRow({ field, label, children }) {
  return <div className="widget-help-row">{children}<Help field={field} label={label} /></div>;
}

export function selectTree(nodes, excluded, flat = false) {
  return nodes.flatMap(({ id, name, children, isLeaf }) => {
    if (isLeaf) return id === excluded ? [] : [{ key: String(id), value: name, title: name }];
    const nested = selectTree(children ?? [], excluded, flat);
    if (flat) return nested;
    return nested.length ? [{ key: `group-${id}`, title: name, children: nested }] : [];
  });
}

const reportHelp = {
  reportConfig: ["Тип отчёта", "Выберите тип отчёта"],
  report_type: ["Источник данных", "Выберите источник данных", "source"],
};

export function WidgetFormSelect({ name, ...props }) {
  const [label, placeholder, field = name] = reportHelp[name];
  return (
    <HelpRow field={field} label={label}>
      <FormSelect {...props} name={name} label={label} placeholder={placeholder} />
    </HelpRow>
  );
}

const heatmapGrouping = {
  columns: { helpField: "heatmapColumns", placeholder: "Выберите поле для столбцов" },
  rows: { helpField: "heatmapRows", placeholder: "Выберите поле для строк" },
};

export function WidgetGroupingSelect({ name, label, isTable, axis, options, excluded, placeholder, ...props }) {
  const { field, fieldState, formState: { isSubmitted } } = useController({ name });
  const heatmapField = heatmapGrouping[axis];
  return (
    <HelpRow field={heatmapField?.helpField ?? (isTable ? "tableGroup" : "chartGroup")} label={label}>
      <Select {...props} unstable_popupFloating label={label} placeholder={heatmapField?.placeholder ?? placeholder}
        value={field.value ? [field.value] : []}
        onChange={(selection) => field.onChange(selection?.[0] ?? "")}
        onBlur={field.onBlur} validation={fieldState.error && (fieldState.isTouched || isSubmitted) ? "error" : undefined}
        treeProps={{ checkable: false, treeData: selectTree(options, excluded, true) }} />
    </HelpRow>
  );
}

export const metricOrdinals = ["Первый", "Второй", "Третий", "Четвёртый", "Пятый"];

export function WidgetMetricSelect({ fieldIndex, ...props }) {
  const type = useWatch({ name: "chartType" });
  if (type === "table") {
    return <Select {...props} unstable_popupFloating label="Столбец" placeholder="Выберите столбец" />;
  }
  if (type === "funnel") {
    return <Select {...props} unstable_popupFloating label={`Этап ${fieldIndex + 1}`} placeholder="Выберите показатель для этапа" />;
  }
  const isStackedBar = type === "stackedBar" || type === "horizontalStackedBar";
  if (isStackedBar) {
    const ordinal = metricOrdinals[fieldIndex];
    const label = fieldIndex === 0 ? "Показатель" : `${ordinal} показатель`;
    const placeholder = fieldIndex === 0 ? "Выберите показатель" : `Выберите ${ordinal.toLocaleLowerCase("ru")} показатель`;
    const select = <Select {...props} unstable_popupFloating label={label} placeholder={placeholder} />;
    if (type === "horizontalStackedBar") return select;
    return fieldIndex === 0
      ? <HelpRow field="metric" label={label}>{select}</HelpRow>
      : <div className="widget-help-row">{select}</div>;
  }
  const [label, placeholder, helpField] = type === "treemap"
    ? (fieldIndex === 0
      ? ["Размер секций", "Выберите показатель для размера", "tileSize"]
      : ["Цвет секций", "Выберите показатель для цвета", "tileColor"])
    : [props.label, props.placeholder, "metric"];
  return (
    <HelpRow field={helpField} label={label}>
      <Select {...props} unstable_popupFloating label={label} placeholder={placeholder} />
    </HelpRow>
  );
}

export function WidgetTextField(props) {
  return <div className="widget-help-row widget-designer-text-field"><FormTextArea {...props} /></div>;
}
