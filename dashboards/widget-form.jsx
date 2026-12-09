import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Counter, Icon, List, Modal, Select, Switch, Tab, Tabs } from "@comagic/ui";
import { useFormContext, useWatch } from "react-hook-form";
import { TypeControl } from "@comagic/reports/lib/components/dashboard/widget-modal/widget-form/components/TypeControl.js";
import { DateTimeDimensions } from "@comagic/reports/lib/components/dashboard/widget-modal/widget-form/components/DateTimeDimensions.js";
import { ColorControlForm } from "@comagic/reports/lib/components/dashboard/widget-modal/widget-form/components/ColorControl.js";
import { getIsBarLayoutChartType, getIsHorizontalChartType, getIsStackedChartType } from "@comagic/reports/lib/utils/widgetChartTypes.js";
import { SORT_ORDER_ICONS } from "@comagic/reports/lib/components/dashboard/widget-panel/constants.js";
import { useWidgetSortOrderTextMap } from "@comagic/reports/lib/components/dashboard/widget-panel/hooks/useWidgetSortOrderTextMap.js";
import { StackedColumnsFields } from "@comagic/reports/lib/components/dashboard/widget-modal/widget-form/components/stacked-columns-fields/index.js";
import { collapseStackedBarColumns, isStackedBarDataTypeCompatible, padStackedBarColumns, STACKED_BAR_MIN_COLUMNS, STACKED_BAR_MAX_COLUMNS } from "@comagic/reports/lib/components/dashboard/widget-modal/widget-form/components/stacked-columns-fields/stackedBarColumns.js";
import { WidgetCreateForm, WidgetEditForm } from "@comagic/reports/lib/components/dashboard/widget-modal/widget-form/index.js";
import { SimpleWidgetForm } from "@comagic/reports/lib/components/dashboard/widget-modal/widget-form/SimpleWidgetForm.js";
import { getProcessedWidget } from "@comagic/reports/lib/components/dashboard/widget-modal/utils/processWidgets.js";
import { WidgetFactory } from "@comagic/reports/lib/components/dashboard/widget-factory/index.js";
import { FormInput } from "@comagic/reports/lib/components/form/input/index.js";
import { FormSelect } from "@comagic/reports/lib/components/form/select/index.js";
import { useDashboard } from "@comagic/reports/lib/components/dashboard/useDashboard.js";
import { useGetReportTypes } from "@comagic/reports/lib/hooks/useGetReportTypes.js";
import { useGetReportColumnsTreeData } from "@comagic/reports/lib/hooks/useGetReportColumnsTreeData.js";
import { useGetReportDimensionsTree } from "@comagic/reports/lib/hooks/useGetReportDimensions.js";
import { useGetReportState } from "@comagic/reports/lib/hooks/useGetReportState/index.js";
import { useReportContext } from "@comagic/reports/lib/providers/report-core-provider/ReportContext.js";
import { useSystemContext } from "@comagic/reports/lib/providers/system-provider/SystemProvider.js";
import { DEFAULT_WIDGET_SORT_ORDER, getIsWidgetColumnAvailable } from "@comagic/reports/lib/utils/widgetPanelState.js";
import { getIsSecondColumnModeWidgetType } from "@comagic/reports/lib/components/dashboard/compare-mode.js";
import { arrayToTree } from "@comagic/reports/lib/utils/arrayToTree.js";
import { Help, HelpRow, metricOrdinals, selectTree } from "./widget-fields.jsx";
import { WidgetFilters } from "./widget-filters.jsx";

function EditableTitle({ title, onChange }) {
  const [draft, setDraft] = useState(null);
  const input = useRef(null);
  const editing = draft !== null;
  useEffect(() => { if (editing) input.current?.select(); }, [editing]);

  function finish() {
    if (draft === null) return;
    onChange(draft.trim());
    setDraft(null);
  }

  return (
    <div className={`node-settings-title-wrap is-editable widget-designer-title${draft !== null ? " is-editing" : ""}`}>
      <span className="node-settings-title-text" title={title} onClick={() => setDraft(title)}>{title}</span>
      <button className="node-settings-title-edit" type="button" aria-label="Переименовать" onClick={() => setDraft(title)}>
        <Icon component="Edit16" type="secondary" aria-hidden="true" />
      </button>
      {draft !== null && <input ref={input} autoFocus className="node-settings-title-input" aria-label="Название виджета" placeholder="Введите название" maxLength={120}
        value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={finish}
        onKeyDown={(event) => {
          if (event.key === "Enter") { event.preventDefault(); finish(); }
          if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setDraft(null); }
        }} />}
    </div>
  );
}

const blankMetric = () => ({ id: "", name: "" });
const fieldChange = { shouldDirty: true, shouldValidate: true };

function SortTabs({ order, disabled, onChange }) {
  const labels = useWidgetSortOrderTextMap();
  const options = [DEFAULT_WIDGET_SORT_ORDER, "asc", "none"];
  const current = Math.max(0, options.indexOf(order));
  return (
    <div className="widget-designer-sort" role="group" aria-label="Сортировка показателя">
      <Tabs current={current} disabled={disabled} onChange={(index) => onChange(options[index])}
        autoWidth contentPadding={false} testId="reports-dashboard-widget-sort-order">
        {options.map((key) => (
          <Tab key={key} ariaLabel={labels.get(key)} showTooltip icon={<Icon component={SORT_ORDER_ICONS[key]} />} />
        ))}
      </Tabs>
    </div>
  );
}

const funnelOrientations = [
  { mode: "vertical", title: "Вертикальная" },
  { mode: "horizontal", title: "Горизонтальная" },
];

function FunnelOrientationTabs({ mode, onChange }) {
  return (
    <div className="widget-designer-funnel-orientation" role="group" aria-label="Ориентация воронки">
      <Tabs current={mode === "horizontal" ? 1 : 0} onChange={(index) => onChange(funnelOrientations[index].mode)}
        autoWidth contentPadding={false} testId="reports-dashboard-funnel-orientation">
        {funnelOrientations.map(({ mode, title }) => <Tab key={mode} title={title} ariaLabel={title} />)}
      </Tabs>
    </div>
  );
}

const legendTypes = new Set(["line", "bar", "stackedBar", "horizontalBar", "horizontalStackedBar", "pie"]);
const titles = {
  line: "Новый график",
  label: "Новая карточка",
  bar: "Новая столбчатая диаграмма",
  stackedBar: "Новая столбчатая диаграмма",
  horizontalBar: "Новая линейчатая диаграмма",
  horizontalStackedBar: "Новая линейчатая диаграмма",
  pie: "Новая круговая диаграмма",
  funnel: "Новая воронка",
  heatmap: "Новая тепловая карта",
  table: "Новая таблица",
  divider: "Разделитель",
  textArea: "Текстовый блок",
  treemap: "Новая древовидная карта",
};

const previewFieldList = new Intl.ListFormat("ru");

function getPreviewPrompt(values, isSimple, needsBothMetrics) {
  const { chartType, report_type, reportConfig, description, dimension, secondDimension, columns } = values;
  if (isSimple) return chartType === "textArea" && !description?.trim() ? "Введите текст" : "Заполните обязательные поля";
  const missing = [];
  if (chartType === "table" && !reportConfig) missing.push("тип отчёта");
  if (!report_type) missing.push("источник данных");
  if (needsBothMetrics) {
    const hasFirst = Boolean(columns?.[0]?.id);
    const hasSecond = Boolean(columns?.[1]?.id);
    if (!hasFirst && !hasSecond) missing.push("оба показателя");
    else if (chartType === "treemap") missing.push(hasFirst ? "показатель для цвета секций" : "показатель для размера секций");
    else missing.push(hasFirst ? "второй показатель" : "показатель");
  } else if (!columns?.length || columns.some(({ id }) => !id)) {
    const missingIndexes = (columns ?? [blankMetric()]).flatMap(({ id }, index) => id ? [] : [index]);
    const onlyMissing = missingIndexes.length === 1 ? missingIndexes[0] : undefined;
    missing.push(chartType === "table" ? "столбцы"
      : chartType === "funnel" ? (onlyMissing === undefined ? "показатели для этапов" : `показатель для этапа ${onlyMissing + 1}`)
      : onlyMissing === undefined && columns?.length > 1 ? "показатели"
      : onlyMissing > 0 && metricOrdinals[onlyMissing] ? `${metricOrdinals[onlyMissing].toLocaleLowerCase("ru")} показатель`
      : "показатель");
  }
  if (chartType === "heatmap") {
    if (!dimension && !secondDimension) missing.push("поля для столбцов и строк");
    else if (!dimension) missing.push("поле для столбцов");
    else if (!secondDimension) missing.push("поле для строк");
  } else if (!dimension && !["line", "label", "funnel"].includes(chartType) && !(chartType === "table" && reportConfig === "flat")) {
    missing.push("группировку");
  }
  if (chartType === "line" && !values.datetime_dimension) missing.push("детализацию");
  return missing.length ? `Выберите ${previewFieldList.format(missing)}` : "Заполните обязательные поля";
}

function MetricSelect({ label, index, columns, tree, loading, onChange }) {
  const { formState: { errors, isSubmitted } } = useFormContext();
  return <Select label={label} placeholder={index === 0 ? "Выберите показатель" : "Выберите второй показатель"}
    required value={columns[index]?.id ? [columns[index].id] : []}
    validation={isSubmitted && errors.columns?.[index] ? "error" : undefined}
    onChange={(selection) => onChange(index, Array.isArray(selection) ? selection[0] : selection)}
    isLoading={loading} searchPopup={{ label: "" }} treeProps={{ checkable: false, treeData: tree }}
    testId={`reports-dashboard-widget-column-${index}`} />;
}

function SeriesFields({ values, columnData, currentWidget }) {
  const { getValues, setValue, trigger, formState: { errors, isSubmitted } } = useFormContext();
  const { aggregated } = useGetReportTypes();
  const { dimensionsTree, dimensionsGroups, isLoading } = useGetReportDimensionsTree(values.report_type);
  const columns = values.columns ?? [];
  const isLine = values.chartType === "line";
  const isBarChart = getIsBarLayoutChartType(values.chartType);
  const isStacked = getIsStackedChartType(values.chartType);
  const isHorizontal = getIsHorizontalChartType(values.chartType);
  const secondLabel = isBarChart ? "Второй столбец" : "Второй показатель";
  const available = (columnData.columns ?? []).filter((column) => getIsWidgetColumnAvailable(values.chartType, column));
  const tree = arrayToTree(columnData.columns_groups ?? [], available, "id", "parent_group_id", "group_id");
  const dataType = (id) => columnData.columnsTreeDataHash[id]?.data_type;
  const dimensionOptions = arrayToTree(dimensionsGroups, dimensionsTree, "id", "parent_group_id", "group_id");

  function updateFields(changes) {
    for (const [name, value] of Object.entries(changes)) {
      setValue(name, value, { shouldDirty: true });
    }
    void trigger();
  }

  function updateMetric(index, id) {
    const next = [...getValues("columns")];
    next[index] = id ? { id, name: id } : blankMetric();
    updateFields({ columns: next });
  }

  function changeSource() {
    const count = isStacked ? columns.length : values.secondColumnControl ? 2 : 1;
    updateFields({ columns: Array.from({ length: count }, blankMetric), dimension: "", filters: [] });
  }

  function toggleSecond(checked) {
    const primary = columns[0] ?? blankMetric();
    updateFields({
      secondColumnControl: checked,
      columns: checked ? [primary, blankMetric()] : [primary],
      ...(checked && !isLine ? { sortOrder: DEFAULT_WIDGET_SORT_ORDER } : {}),
    });
  }

  function toggleStacking(checked) {
    const selected = getValues("columns");
    const compatible = selected.filter((column, index) =>
      index === 0 || (column.id && isStackedBarDataTypeCompatible(dataType(column.id), dataType(selected[0]?.id))));
    const nextType = isHorizontal
      ? (checked ? "horizontalStackedBar" : "horizontalBar")
      : (checked ? "stackedBar" : "bar");
    updateFields({
      secondColumnControl: false,
      chartType: nextType,
      columns: checked ? padStackedBarColumns(compatible) : collapseStackedBarColumns(selected),
    });
  }

  function changeMetricCount(count) {
    const selected = getValues("columns");
    const next = Array.from({ length: count }, (_, index) => selected[index] ?? blankMetric());
    updateFields({ columns: next });
  }

  return (
    <>
      {isBarChart && (
        <div className="widget-designer-second">
          <Switch checked={isStacked} onChange={toggleStacking}>Диаграмма с накоплением</Switch>
        </div>
      )}
      {isStacked && !isHorizontal && (
        <div className="widget-designer-limit" role="group" aria-label="Количество показателей">
          <span>Количество показателей</span>
          <Counter value={columns.length} min={STACKED_BAR_MIN_COLUMNS} max={STACKED_BAR_MAX_COLUMNS}
            onChange={changeMetricCount} testId="reports-dashboard-widget-metric-count" />
        </div>
      )}
      <HelpRow field="source" label="Источник данных">
        <FormSelect name="report_type" label="Источник данных" placeholder="Выберите источник данных" required onChange={changeSource}>
          {aggregated.map(({ id, name }) => <List.Option key={id} value={id}>{name}</List.Option>)}
        </FormSelect>
      </HelpRow>
      {isStacked ? (
        <StackedColumnsFields columnsTreeView={tree} isLoading={columnData.isLoading} counterManaged={!isHorizontal} />
      ) : (
        <HelpRow field="metric" label="Показатель">
          <MetricSelect label="Показатель" index={0} columns={columns} tree={selectTree(tree, columns[1]?.id)} loading={columnData.isLoading} onChange={updateMetric} />
        </HelpRow>
      )}
      <HelpRow field={isLine ? "group" : "chartGroup"} label="Группировать по">
        <Select label="Группировать по" placeholder="Выберите группировку"
          required={!isLine} unstable_popupFloating={!isLine}
          validation={isSubmitted && errors.dimension ? "error" : undefined}
          value={values.dimension ? [values.dimension] : []}
          onChange={(selection) => updateFields({ dimension: selection?.[0] ?? "" })}
          isLoading={isLoading} clearable searchPopup={{ label: "" }}
          treeProps={{ checkable: false, treeData: selectTree(dimensionOptions, undefined, true) }}
          testId="reports-dashboard-widget-dimension" />
      </HelpRow>
      {values.dimension && (
        <div className="widget-designer-limit">
          <span>Максимум групп</span><Help field="limit" label="Максимум групп" />
          <Counter value={values.limit} min={1} max={50} onChange={(limit) => updateFields({ limit })}
            testId="reports-dashboard-widget-limit" />
        </div>
      )}
      {!isStacked && (
        <div className="widget-designer-second">
          <Switch name="secondColumnControl" checked={Boolean(values.secondColumnControl)}
            disabled={Boolean(currentWidget?.displayParams?.compareModeEnabled)} onChange={toggleSecond}>
            {secondLabel}
          </Switch>
          <Help field={isLine ? "second" : "chartSecond"} label={secondLabel} />
        </div>
      )}
      {!isStacked && values.secondColumnControl && (
        <div className="widget-help-row">
          <MetricSelect label="Второй показатель" index={1} columns={columns} tree={selectTree(tree, columns[0]?.id)} loading={columnData.isLoading} onChange={updateMetric} />
        </div>
      )}
    </>
  );
}

export function WidgetModalContent({ currentWidget, isCreateMode }) {
  const { control, getValues, setValue, trigger, handleSubmit, formState: { isValid } } = useFormContext();
  const values = useWatch({ control });
  const { reportId } = useReportContext();
  const { setWidgetModalParams } = useSystemContext();
  const { handleAddWidget, handleUpdateWidget } = useDashboard();
  const { shadowReportState } = useGetReportState(reportId);
  const columnData = useGetReportColumnsTreeData(values.report_type);
  const [customTitle, setCustomTitle] = useState(() => currentWidget?.chartType === "divider" ? ""
    : currentWidget?.displayParams?.customTitle
      ?? (currentWidget && currentWidget.displayParams.autoTitle !== true ? currentWidget.displayParams.widgetName : ""));
  const [showLegend, setShowLegend] = useState(() => currentWidget?.displayParams?.showLegend !== false);
  const metricId = values.columns?.[0]?.id;
  const metricName = columnData.columnsTreeDataHash[metricId]?.name;
  const chartType = values.chartType;
  const isLine = chartType === "line";
  const isFunnel = chartType === "funnel";
  const isBarChart = getIsBarLayoutChartType(chartType);
  const usesSeriesFields = isLine || isBarChart || chartType === "pie";
  const showSort = chartType === "bar";
  const isDivider = chartType === "divider";
  const isSimple = isDivider || chartType === "textArea";
  const hasBarColor = isBarChart && !getIsStackedChartType(chartType);
  const showPreviewColor = hasBarColor || isSimple || ["heatmap", "treemap"].includes(chartType);
  const hasLegend = legendTypes.has(chartType) || (isFunnel && values.mode === "vertical");
  const automaticTitle = (!isSimple && metricName) || titles[chartType] || "Новый виджет";
  const title = isDivider ? automaticTitle : customTitle || automaticTitle;
  const hasTwoMetricFields = chartType === "treemap" || (getIsSecondColumnModeWidgetType(chartType) && values.secondColumnControl);
  const needsBothMetrics = hasTwoMetricFields && (!metricId || !values.columns?.[1]?.id);
  const canPreview = isValid && (isSimple || (Boolean(metricId) && !needsBothMetrics));
  const close = () => setWidgetModalParams({ visible: false });
  function snapshot() {
    const { widgetName, ...fields } = getValues();
    return JSON.stringify([fields, customTitle, showLegend]);
  }
  const initial = useRef(null);
  useEffect(() => {
    if (values.id && initial.current === null) initial.current = snapshot();
  }, [values.id]);
  const dirty = () => initial.current !== null && snapshot() !== initial.current;
  const requestClose = () => {
    if (dirty()) window.unsavedChanges.confirm(close);
    else close();
  };

  useEffect(() => window.unsavedChanges.guardNavigation(dirty));

  useEffect(() => {
    if (getValues("widgetName") === title) return;
    setValue("widgetName", title);
    void trigger();
  }, [getValues, setValue, title, trigger]);

  function process(formValues) {
    const dividerText = formValues.dividerText?.trim() ?? "";
    const widget = getProcessedWidget({
      formValues: isDivider
        ? { ...formValues, widgetName: dividerText, mode: dividerText ? "title" : "divider" }
        : { ...formValues, widgetName: title },
      currentWidget,
      dataType: columnData.columnsTreeDataHash[formValues.columns?.[0]?.id]?.data_type,
    });
    if (!isDivider) Object.assign(widget.displayParams, { customTitle, autoTitle: !customTitle });
    if (hasLegend) widget.displayParams.showLegend = showLegend;
    return widget;
  }

  const submit = handleSubmit((formValues) => {
    const widget = process(formValues);
    if (isCreateMode) handleAddWidget(widget);
    else handleUpdateWidget(widget, currentWidget.id);
    close();
  });

  const OtherForm = isCreateMode ? WidgetCreateForm : WidgetEditForm;
  return (
    <Modal visible width={974} className="widget-designer-modal" mainClassname="widget-designer-modal-main"
      maskClosable={false} onCancel={requestClose} footer={null}
      title={isDivider ? title : <EditableTitle title={title} onChange={setCustomTitle} />}>
      <div className="widget-designer-body">
        <div className="widget-designer-fields">
          <HelpRow field="type" label="Тип виджета"><TypeControl /></HelpRow>
          {usesSeriesFields ? <SeriesFields values={values} columnData={columnData} currentWidget={currentWidget} /> : (
            <div className="widget-designer-original-fields">
              {isDivider ? <div className="widget-help-row">
                <FormInput name="dividerText" label="Текст" placeholder="Введите текст" maxLength={120} />
              </div>
                : isSimple ? <SimpleWidgetForm /> : <OtherForm isCompareModeEnabled={currentWidget?.displayParams?.compareModeEnabled} />}
            </div>
          )}
          {!isSimple && <WidgetFilters key={values.report_type} reportType={values.report_type} />}
        </div>
        <section className={`widget-designer-preview${canPreview ? " has-widget" : ""}${isSimple ? " widget-designer-text-preview" : ""}`} aria-label="Предпросмотр">
          {canPreview && (isFunnel || hasLegend || showPreviewColor) && (
            <div className="widget-designer-preview-toolbar">
              {hasLegend && (
                <div className="widget-designer-visibility">
                  <Checkbox checked={showLegend} label="Легенда" onChange={() => setShowLegend((current) => !current)} />
                </div>
              )}
              {isFunnel && <FunnelOrientationTabs mode={values.mode} onChange={(mode) => setValue("mode", mode, fieldChange)} />}
              {isLine && <div className="widget-designer-detail"><DateTimeDimensions /></div>}
              {(showSort || showPreviewColor) && (
                <div className="widget-designer-preview-actions">
                  {showSort && (
                    <SortTabs order={values.sortOrder} disabled={values.secondColumnControl}
                      onChange={(order) => setValue("sortOrder", order, fieldChange)} />
                  )}
                  {showPreviewColor && (
                    <div className="widget-designer-visibility widget-designer-preview-color">
                      <ColorControlForm name="color" label={hasBarColor ? "Цвет" : undefined}
                        allowMulticolor={hasBarColor} placement="bottomRight" />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {canPreview ? (
              <div className="widget-designer-chart" data-chart-type={chartType}
                data-mode={isDivider ? (values.dividerText?.trim() ? "title" : "divider") : values.mode}>
                <WidgetFactory key={values.chartType} id={`widget-show-panel-${values.id}`} widget={process(values)}
                  dateFrom={shadowReportState.date_from} dateTill={shadowReportState.date_till} goal_ids={shadowReportState.goal_ids}
                  draggable={false} isForm />
              </div>
          ) : (
            <p role="status">{getPreviewPrompt(values, isSimple, needsBothMetrics)}</p>
          )}
        </section>
      </div>
      <div className="widget-designer-footer">
        <Button size="small" onClick={submit} disabled={!isCreateMode && !canPreview}>{isCreateMode ? "Создать" : "Сохранить"}</Button>
        <Button size="small" theme="secondary" type="outline" onClick={requestClose}>Отменить</Button>
      </div>
    </Modal>
  );
}
