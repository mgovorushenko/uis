import { readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

function replaceOnce(source, before, after) {
  if (source.split(before).length !== 2) {
    throw new Error(`The UIS widget package changed at: ${before}`);
  }
  return source.replace(before, after);
}

export function widgetOverrides() {
  return {
    name: "uis-widget-prototype",
    setup(build) {
      build.onLoad({ filter: /\/dashboard\/grid\/utils\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/reports/lib/")) return;
        let contents = await readFile(path, "utf8");
        contents = replaceOnce(contents, "const gridItemsDimensions = {",
          'const COMPACT_CHART_MIN_HEIGHT = 3;\nconst compactChartTypes = new Set(["line", "bar", "stackedBar", "horizontalBar", "horizontalStackedBar", "pie", "funnel"]);\nconst gridItemsDimensions = {');
        contents = replaceOnce(contents, "const clonedDimensions = { ...dimensions };",
          "const clonedDimensions = { ...dimensions };\n\tif (compactChartTypes.has(chartType)) clonedDimensions.minH = COMPACT_CHART_MIN_HEIGHT;");
        contents = replaceOnce(contents, "const minH = Math.max(layout.minH ?? 0, dimensions.minH ?? 0) || undefined;",
          "const minH = dimensions.minH === COMPACT_CHART_MIN_HEIGHT ? dimensions.minH : Math.max(layout.minH ?? 0, dimensions.minH ?? 0) || undefined;");
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/report-title\/components\/ReportTitleEditor\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/reports/lib/")) return;
        const source = await readFile(path, "utf8");
        const contents = replaceOnce(source, 'value: title,\n\t\tonChange: handleSaveNewTitle,',
          'value: title,\n\t\tplaceholder: "Введите название",\n\t\tonChange: handleSaveNewTitle,');
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/widget-modal\/(index|WidgetModal)\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/reports/lib/")) return;
        let contents = await readFile(path, "utf8");
        if (path.endsWith("/widget-modal/index.js")) {
          const start = contents.indexOf("return visible &&");
          const end = contents.indexOf("\n};", start);
          if (start < 0 || end < 0) throw new Error("The UIS widget modal entry changed");
          contents = contents.slice(0, start) + 'return visible && jsx(Suspense, { fallback: null, children: jsx(WidgetModalForm, {}) });' + contents.slice(end);
        } else {
          contents = replaceOnce(contents, "import { WidgetModalContent } from './widget-form/Widget.js';", 'import { WidgetModalContent } from "uis-local-widget-form";');
          contents = replaceOnce(contents, "report_type: widgetReportType\n\t\t\t};",
            'report_type: aggregated.some(({ id }) => id === "communications") ? "communications" : widgetReportType,\n\t\t\t\tchartType: "line",\n\t\t\t\tdatetime_dimension: "day"\n\t\t\t};');
          contents = replaceOnce(contents, 'const formColumns = columns.map((column) => ({',
            'const formColumns = (chartType === "heatmap" ? [columns[0] ?? ""] : columns).map((column) => ({');
          contents = replaceOnce(contents, "secondColumnControl: !isStackedBar && columns?.length > 1,",
            "secondColumnControl: !isStackedBar && formColumns.length > 1,");
          contents = replaceOnce(contents, 'const { color = "color-special-1",',
            'const { color = chartType === "bar" ? "multicolor" : "color-special-1",');
          contents = replaceOnce(contents, "...defaultFormValues,",
            '...defaultFormValues,\n\t\t\t\tdividerText: "",');
          contents = replaceOnce(contents, "\n\t\t\t\twidgetName,\n",
            '\n\t\t\t\twidgetName,\n\t\t\t\tdividerText: chartType === "divider" && mode !== "divider" ? widgetName ?? "" : "",\n');
        }
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onResolve({ filter: /^uis-local-widget-form$/ }, () => ({
        path: fileURLToPath(new URL("./widget-form.jsx", import.meta.url)),
      }));

      build.onLoad({ filter: /\/widget-form\/components\/TypeControl\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/reports/lib/")) return;
        let contents = await readFile(path, "utf8");
        contents = 'import { useGetReportTypes } from "../../../../../hooks/useGetReportTypes.js";\n' + contents;
        contents = replaceOnce(contents, 'const { widgetTypeControlMap } = useWidgetFormTextMaps();',
          'const { widgetTypeControlMap } = useWidgetFormTextMaps();\n\tconst { flat, aggregated } = useGetReportTypes();');
        contents = replaceOnce(contents, "const widgetTypeControlArray = Array.from(widgetTypeControlMap);",
          'const widgetTypeOrder = ["label", "line", "bar", "horizontalBar", "table", "pie", "funnel", "heatmap", "treemap", "textArea", "divider"];\n\tconst sortedOptions = widgetTypeOrder.map((type) => [type, widgetTypeControlMap.get(type)]);');
        const selectedFirst = contents.slice(contents.indexOf("\tconst sortedOptions = useMemo"), contents.indexOf("\n\treturn /* @__PURE__ */ jsx(FormSelect"));
        contents = replaceOnce(contents, selectedFirst, "");
        contents = replaceOnce(contents, 'name: "chartType",\n\t\trequired:',
          'name: "chartType",\n\t\tlabel: "Тип виджета",\n\t\tplaceholder: "Выберите тип виджета",\n\t\trequired:');
        contents = replaceOnce(contents, 'children: tooltipTitle\n', 'children: value === "line" ? "Линейный график" : tooltipTitle\n');
        contents = replaceOnce(contents, 'switch (nextChartType) {', `setValue("secondColumnControl", false);
          if (chartType === "table" && getValues("reportConfig") === "flat") {
            setValue("reportConfig", "aggregated");
            setValue("report_type", "");
          }
          if (nextChartType === "table") {
            const tableReports = getValues("reportConfig") === "flat" ? flat : aggregated;
            if (getValues("report_type") !== tableReports[0]?.id) setValue("report_type", "");
          }
          switch (nextChartType) {`);
        contents = replaceOnce(contents, "const { control, getValues, setValue }", "const { control, getValues, setValue, trigger }");
        contents = replaceOnce(contents, 'const nextColor = nextChartType === "textArea" && chartColor?.includes("00") ? "color-special-0" : chartColor;',
          'const nextColor = chartColor === "multicolor" || (nextChartType === "textArea" && chartColor?.includes("00")) ? "color-special-0" : chartColor;');
        contents = replaceOnce(contents, 'if (nextChartType === "horizontalBar") {\n\t\t\t\t\tsetValue("color", "color-special-1");\n\t\t\t\t}',
          `if (nextChartType === "bar" || nextChartType === "horizontalBar") {
            const isSwitchingBarDirection = chartType === "bar" || chartType === "horizontalBar";
            if (!isSwitchingBarDirection) setValue("color", nextChartType === "bar" ? "multicolor" : "color-special-1");
          }`);
        contents = replaceOnce(contents, 'case "textArea":\n\t\t\tcase "divider": {',
          'case "textArea":\n\t\t\t\tif (!getValues("description")?.trim()) setValue("description", "Здесь можно добавить пояснение к данным на дашборде");\n\t\t\tcase "divider": {');
        contents = replaceOnce(contents, 'case "heatmap": {\n\t\t\t\tsetValue("color", "color-special-1");',
          'case "heatmap": {\n\t\t\t\tsetValue("columns", [getValues("columns")?.[0] ?? DEFAULT_COLUMN]);\n\t\t\t\tsetValue("color", "color-special-1");');
        contents = replaceOnce(contents, '\n\t}, [\n\t\tsetValue,\n\t\tgetValues,',
          '\n\t\tif (nextChartType === "bar" || nextChartType === "horizontalBar") void trigger();\n\t}, [\n\t\ttrigger,\n\t\tflat,\n\t\taggregated,\n\t\tsetValue,\n\t\tgetValues,');
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onResolve({ filter: /^uis-local-widget-fields$/ }, () => ({
        path: fileURLToPath(new URL("./widget-fields.jsx", import.meta.url)),
      }));

      build.onLoad({ filter: /\/widget-modal\/widget-form\/(index|components\/(SecondColumnControl|ColorControl)|components\/(stacked-)?columns-fields\/index)\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/reports/lib/")) return;
        let contents = await readFile(path, "utf8");
        const fieldsImport = (names) => `import { ${names} } from "uis-local-widget-fields";\n`;
        if (path.endsWith("/widget-form/index.js")) {
          contents = fieldsImport("Help, WidgetFormSelect, WidgetGroupingSelect") + contents;
          for (const name of ["reportConfig", "report_type"]) {
            const anchor = `jsx(FormSelect, {\n\t\t\tname: "${name}",`;
            contents = replaceOnce(contents, anchor, anchor.replace("FormSelect", "WidgetFormSelect"));
          }
          const groupFields = [
            ["dimensionsLabelText", "dimensionOptions", "secondDimensionId", true, "undefined"],
            ["firstDimensionsLabelText", "dimensionOptions", "secondDimensionId", false, 'isHeatmap ? "columns" : undefined'],
            ["secondDimensionsLabelText", "secondDimensionOptions", "firstDimensionId", false, '"rows"'],
          ];
          for (const [label, options, excluded, isTable, axis] of groupFields) {
            const start = contents.lastIndexOf("jsx(FormSelect, {", contents.indexOf("label: " + label));
            const end = contents.indexOf("children: " + options, start) + ("children: " + options).length;
            const component = contents.slice(start, end);
            contents = replaceOnce(contents, component, component
              .replace("jsx(FormSelect, {", "jsx(WidgetGroupingSelect, {")
              .replace("children: " + options, `options: dimensionsTreeView, excluded: ${excluded}, isTable: ${isTable}, axis: ${axis}, placeholder: "Выберите группировку"`));
          }
          contents = replaceOnce(contents, '\t\t\t\tdisabled: !firstDimensionId,\n\t\t\t\ttestId: getTestId("widget-second-dimension"),',
            '\t\t\t\ttestId: getTestId("widget-second-dimension"),');
          const oldMenu = contents.slice(contents.indexOf("const renderRecursiveList ="), contents.indexOf("const WidgetFormFields ="));
          contents = replaceOnce(contents, oldMenu, "");
          const oldOptions = contents.slice(contents.indexOf("\tconst dimensionOptions ="), contents.indexOf("\treturn /* @__PURE__ */ jsxs(Fragment"));
          contents = replaceOnce(contents, oldOptions, "");
          contents = replaceOnce(contents, 'const { Option, SubList } = List;', 'const { Option } = List;');
          contents = replaceOnce(contents, '\tconst dimensionField = useWatch({ name: "dimension" });\n\tconst secondDimension = useWatch({ name: "secondDimension" });\n', '');
          const groupingLabels = contents.slice(contents.indexOf("\tconst firstDimensionsLabelText"),
            contents.indexOf("\n\tconst { dimensionsGroups"));
          contents = replaceOnce(contents, groupingLabels,
            '\tconst firstDimensionsLabelText = isHeatmap ? "Столбцы" : "Группировать по";\n\tconst secondDimensionsLabelText = "Строки";');
          const tableGroupingLabel = contents.slice(contents.indexOf("\tconst dimensionsLabelText"), contents.indexOf("\n\tconst firstDimensionsLabelText"));
          contents = replaceOnce(contents, tableGroupingLabel, '\tconst dimensionsLabelText = "Группировать по";');
          const legacyName = contents.slice(contents.indexOf("\t\t/* @__PURE__ */ jsx(FormInput, {"),
            contents.indexOf("\t\tlayoutControls,"));
          contents = replaceOnce(contents, legacyName, "");
          const legacyFilter = contents.slice(contents.lastIndexOf(",\n\t\t/* @__PURE__ */ jsx(Switch, {"),
            contents.indexOf("\n\t] });"));
          contents = replaceOnce(contents, legacyFilter, "");
          contents = replaceOnce(contents, '(isTreeMap || isHeatmap || isSingleMetricHorizontalBar) &&',
            'isSingleMetricHorizontalBar &&');
          contents = replaceOnce(contents, '!isHeatmap && !isTable && !isTreeMap && /* @__PURE__ */ jsxs(Box, {',
            'Boolean(firstDimensionId) && !isHeatmap && !isTable && !isTreeMap && /* @__PURE__ */ jsxs(Box, {');
          const oldLimitLabel = /formatMessage\(\{\s*id: "reports-HcWW3btYnVCSLzOA",\s*defaultMessage: "Число групп"\s*\}\)/;
          contents = replaceOnce(contents, contents.match(oldLimitLabel)?.[0] ?? "missing group limit label", '"Максимум групп"');
          contents = replaceOnce(contents, '\tconst { funnelModeControlMap, widgetReportConfigsMap } = useWidgetFormTextMaps();\n', "");
          contents = replaceOnce(contents, 'Array.from(widgetReportConfigsMap).map(([config, title])',
            '[["flat", "Детальный"], ["aggregated", "Сводный"]].map(([config, title])');
          const funnelMode = contents.slice(contents.indexOf("\t\tisFunnel && /* @__PURE__ */ jsx(FormRadioGroup, {"),
            contents.indexOf("\t\tisTable && isAggregated"));
          contents = replaceOnce(contents, funnelMode, "");
          contents = replaceOnce(contents, '}), /* @__PURE__ */ jsx(FormCounter, {',
            '}), /* @__PURE__ */ jsx(Help, { field: "limit", label: "Максимум групп" }), /* @__PURE__ */ jsx(FormCounter, {');
          contents = replaceOnce(contents, "const WidgetEditForm = ({ filterVisible, onToggleFilters })",
            "const WidgetEditForm = ({ filterVisible, isCompareModeEnabled, onToggleFilters })");
          contents = replaceOnce(contents, "layoutControls: /* @__PURE__ */ jsx(BarLayoutControl, {})",
            "layoutControls: /* @__PURE__ */ jsxs(Fragment, { children: [jsx(BarLayoutControl, {}), jsx(SecondColumnControl, { isCompareModeEnabled })] })");
          contents = replaceOnce(contents, 'const { isLoading: isReportTypesLoading, [isTable ? reportConfig : "aggregated"]: reportTypes } = useGetReportTypes();',
            'const { isLoading: isReportTypesLoading, flat, aggregated } = useGetReportTypes();\n\tconst reportTypes = isTable && reportConfig === "flat" ? flat : aggregated;');
          contents = replaceOnce(contents, 'const handleReportTypeChange = useCallback(() => {',
            'const handleReportTypeChange = useCallback((reportType) => {');
          contents = replaceOnce(contents, '\t\t\t...prev,\n\t\t\tcolumns:',
            '\t\t\t...prev,\n\t\t\treport_type: reportType ?? prev.report_type,\n\t\t\tcolumns:');
          contents = replaceOnce(contents, '}, [reset]);\n\tuseEffect(() => {',
            `}, [reset]);
\tuseEffect(() => {
\t\tif (isTable && !isReportTypesLoading && reportTypes[0] && !reportTypes.some(({ id }) => id === reportTypeField)) {
\t\t\thandleReportTypeChange(reportTypes[0].id);
\t\t}
\t}, [isTable, isReportTypesLoading, reportTypes, reportTypeField, handleReportTypeChange]);
\tuseEffect(() => {`);
          contents = replaceOnce(contents, 'onChange: handleReportTypeChange,\n\t\t\tisLoading: isReportTypesLoading,\n\t\t\ttestId: getTestId("widget-report-config")',
            'onChange: (config) => handleReportTypeChange((config === "flat" ? flat : aggregated)[0]?.id ?? ""),\n\t\t\tisLoading: isReportTypesLoading,\n\t\t\ttestId: getTestId("widget-report-config")');
        } else if (path.endsWith("/ColorControl.js")) {
          contents = replaceOnce(contents, "const { name } = props;", 'const { name, label, allowMulticolor = false, placement = "bottomLeft" } = props;');
          contents = replaceOnce(contents, "children: formatMessage({", "children: label ?? formatMessage({");
          contents = replaceOnce(contents, 'placement: "bottomLeft",', "placement,");
          contents = replaceOnce(contents, 'gap: 3,\n\t\t\t\ttestId: getTestId("widget-color-list"),\n\t\t\t\tchildren: COLORS.slice(isTreeMap || isHeatmap || isHorizontalBar ? 2 : 0)',
            'gap: 3,\n\t\t\t\ttestId: getTestId("widget-color-list"),\n\t\t\t\tchildren: [allowMulticolor && jsx("button", { type: "button", className: "custom-badge custom-badge-multicolor widget-multicolor-option", "aria-label": "Разноцветные", "aria-pressed": field.value === "multicolor", onClick: () => handleChange("multicolor") }), ...COLORS.slice(isTreeMap || isHeatmap || isHorizontalBar || allowMulticolor ? 2 : 0)');
          contents = replaceOnce(contents, '}, color))\n', '}, color))]\n');
        } else if (path.endsWith("/SecondColumnControl.js")) {
          contents = fieldsImport("Help") + contents;
          contents = replaceOnce(contents, "import { jsx }", "import { jsx, jsxs }");
          const legacyLabel = contents.slice(contents.indexOf("children: formatMessage({"), contents.lastIndexOf("\n\t\t\t\t})"));
          contents = replaceOnce(contents, legacyLabel, 'children: "Второй показатель"');
          contents = replaceOnce(contents, 'children: /* @__PURE__ */ jsx("div", {', 'children: /* @__PURE__ */ jsxs("div", { className: "widget-designer-second",');
          contents = replaceOnce(contents, 'children: /* @__PURE__ */ jsx(FormSwitch, {', 'children: [/* @__PURE__ */ jsx(FormSwitch, {');
          contents = replaceOnce(contents, '\n\t\t\t})\n\t\t})', '\n\t\t\t}), jsx(Help, { field: "chartSecond", label: "Второй показатель" })]\n\t\t})');
          contents = replaceOnce(contents, 'name: "columns"\n\t})?.length;', 'name: "secondColumnControl"\n\t});');
          contents = replaceOnce(contents, 'const columnsCount =', 'const enabled =');
          contents = replaceOnce(contents, 'checked: columnsCount === 2,', 'checked: Boolean(enabled),');
        } else {
          contents = fieldsImport("Help, WidgetMetricSelect") + replaceOnce(contents, "jsx(Select, {", "jsx(WidgetMetricSelect, { fieldIndex: index,");
          if (path.endsWith("/components/columns-fields/index.js")) {
            const sectionTitle = contents.slice(contents.indexOf("\tlet titleText ="), contents.indexOf("\tconst addColumnText"));
            contents = replaceOnce(contents, sectionTitle, "");
            const sectionHeading = contents.slice(contents.indexOf("\t\t\t(isMultipleColumns || isTreeMap) &&"),
              contents.indexOf("\t\t\t/* @__PURE__ */ jsx(SortableList,"));
            contents = replaceOnce(contents, sectionHeading, "");
            contents = replaceOnce(contents, '\tconst isTreeMap = widgetType === "treemap";\n', "");
            contents = replaceOnce(contents, "\tconst canAddItem = controlledFields.every((field) => Boolean(field.id));\n", "");
            contents = replaceOnce(contents, "onClick: canAddItem ? handleAddItem : undefined,\n\t\t\t\tdisabled: !canAddItem,",
              "onClick: handleAddItem,");
            contents = replaceOnce(contents, "[styles.notDraggable]: !canDrag",
              '[styles.notDraggable]: !canDrag, "widget-funnel-stage-row": widgetType === "funnel", "widget-table-column-row": widgetType === "table", "widget-metric-removable-row": widgetType === "funnel" || widgetType === "table"');
            contents = replaceOnce(contents, 'testId: getTestId(`widget-column-remove-${index}`)\n\t\t\t\t})',
              'testId: getTestId(`widget-column-remove-${index}`)\n\t\t\t\t}),\n\t\t\t\twidgetType === "funnel" && index === 0 && jsx(Help, { field: "funnelStage", label: "Первый этап" }),\n\t\t\t\twidgetType === "table" && index === 0 && jsx(Help, { field: "tableColumns", label: "Столбец" })');
            contents = replaceOnce(contents, 'name: isFunnel ? formatMessage({',
              'name: isTable ? `Столбец ${index + 1}` : isFunnel ? formatMessage({');
            contents = replaceOnce(contents, '\t\tisFunnel\n\t]);', '\t\tisFunnel,\n\t\tisTable\n\t]);');
          } else {
            contents = replaceOnce(contents, "const StackedColumnsFields = ({ columnsTreeView, isLoading })",
              "const StackedColumnsFields = ({ columnsTreeView, isLoading, counterManaged = false })");
            contents = replaceOnce(contents, "referenceDataType, selectedColumnIds }) => {",
              "referenceDataType, selectedColumnIds, showDelete }) => {");
            contents = replaceOnce(contents, 'isLoading,\n\t\t\tcanDelete: fields.length',
              'isLoading,\n\t\t\tshowDelete: !counterManaged,\n\t\t\tcanDelete: fields.length');
            contents = replaceOnce(contents, '}), /* @__PURE__ */ jsx(Button, {\n\t\t\tonClick: () => onDelete(index),',
              '}), showDelete && /* @__PURE__ */ jsx(Button, {\n\t\t\tonClick: () => onDelete(index),');
            contents = replaceOnce(contents, 'width: "100%",\n\t\tchildren: [',
              'width: "100%",\n\t\tclassName: showDelete ? "widget-metric-removable-row widget-stacked-removable-row" : undefined,\n\t\tchildren: [');
            contents = replaceOnce(contents, 'testId: getTestId(`widget-stacked-column-remove-${index}`)\n\t\t})]',
              'testId: getTestId(`widget-stacked-column-remove-${index}`)\n\t\t}), showDelete && index === 0 && jsx(Help, { field: "metric", label: "Показатель" })]');
            contents = replaceOnce(contents, '}, field.id)), /* @__PURE__ */ jsxs(Box, {',
              '}, field.id)), !counterManaged && /* @__PURE__ */ jsxs(Box, {');
            contents = replaceOnce(contents, 'disabled: !canAdd,', 'disabled: !canAdd && columns.every(({ id }) => Boolean(id)),');
            const resetButton = contents.slice(contents.indexOf(', /* @__PURE__ */ jsx(Button, {\n\t\t\t\tonClick: handleReset,'),
              contents.indexOf('})]\n\t\t})]') + 2);
            contents = replaceOnce(contents, resetButton, "");
            contents = replaceOnce(contents, "const { append, fields, remove, replace, update }", "const { append, fields, remove, update }");
            contents = replaceOnce(contents, "\tconst canReset = columns.some((column) => Boolean(column.id));\n", "");
            contents = replaceOnce(contents, "\tconst handleReset = () => {\n\t\treplace(getStackedBarDefaultColumns());\n\t\tclearErrors();\n\t};\n", "");
          }
        }
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/dimensions-modal\/CustomDimensionCreateButton\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/reports/lib/")) return;
        const source = await readFile(path, "utf8");
        const legacyLabel = /formatMessage\(\{\s*id: "reports-gKJaw9lrJKOdT\/6M",\s*defaultMessage: "Создать новую вложенность"\s*\}\)/;
        const contents = replaceOnce(source, source.match(legacyLabel)?.[0] ?? "missing custom grouping label", '"Создать новую группировку"');
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/components\/tabs\/tab\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/ui/lib/")) return;
        let contents = await readFile(path, "utf8");
        contents = replaceOnce(contents, "import { useCallback, useMemo }", "import { useCallback, useMemo, useState }");
        contents = replaceOnce(contents, "import '../tooltip/tooltip.js';", "import Tooltip from '../tooltip/tooltip.js';");
        contents = replaceOnce(contents, "  testId,\n  tabIndex,", "  testId,\n  ariaLabel,\n  showTooltip,\n  tabIndex,");
        contents = replaceOnce(contents, "  const onClick = useCallback", "  const [tooltipVisible, setTooltipVisible] = useState(false);\n  const onClick = useCallback");
        contents = replaceOnce(contents, '    if (onTabClick && !disabled) {',
          '    if (ariaLabel && onTabClick) {\n'
          + '      return {\n'
          + '        role: "button", "aria-label": ariaLabel, "aria-pressed": active, "aria-disabled": disabled,\n'
          + '        tabIndex: disabled ? -1 : 0,\n'
          + '        onClick: disabled ? undefined : onClick,\n'
          + '        onFocus: showTooltip ? (event) => { if (event.currentTarget.matches(":focus-visible")) setTooltipVisible(true); } : undefined,\n'
          + '        onBlur: showTooltip ? () => setTooltipVisible(false) : undefined,\n'
          + '        onKeyDown: disabled ? undefined : (event) => {\n'
          + '          if (event.key === "Escape" && tooltipVisible) {\n'
          + '            event.stopPropagation();\n'
          + '            setTooltipVisible(false);\n'
          + '          }\n'
          + '          if (event.key === "Enter" || event.key === " ") {\n'
          + '            event.preventDefault();\n'
          + '            onClick();\n'
          + '          }\n'
          + '        }\n'
          + '      };\n'
          + '    }\n'
          + '    if (onTabClick && !disabled) {');
        contents = replaceOnce(contents, '}, [disabled, onClick, onTabClick]);',
          '}, [active, ariaLabel, disabled, onClick, onTabClick, showTooltip, tooltipVisible]);');
        contents = replaceOnce(contents, '  return /* @__PURE__ */ jsx(Fragment, { children: /* @__PURE__ */ jsxs("div",',
          '  const tab = /* @__PURE__ */ jsxs("div",');
        contents = replaceOnce(contents, '  ] })) });\n}', `  ] }));
  return showTooltip && ariaLabel ? jsx(Tooltip, {
    text: jsx("span", { role: "tooltip", children: ariaLabel }),
    innerClassname: "widget-help-tooltip",
    trigger: "hover",
    mouseEnterDelay: 0.3,
    visible: tooltipVisible,
    onVisibleChange: setTooltipVisible,
    children: tab
  }) : tab;
}`);
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/widget-form\/SimpleWidgetForm\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/reports/lib/")) return;
        const source = await readFile(path, "utf8");
        const oldTitle = source.slice(source.indexOf("\t\twithName && "), source.indexOf("\t\tisTextArea && "));
        let contents = replaceOnce(source, oldTitle, "");
        contents = 'import { WidgetTextField } from "uis-local-widget-fields";\n' + replaceOnce(contents, "jsx(FormTextArea, {", "jsx(WidgetTextField, {");
        contents = replaceOnce(contents, ',\n\t\t/* @__PURE__ */ jsx(ColorControlForm, { name: "color" })', "");
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/widget-modal\/validation-schema\/index\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/reports/lib/")) return;
        const source = await readFile(path, "utf8");
        const contents = replaceOnce(source, "then: (schema) => schema.defined().min(1).max(800),",
          'then: (schema) => schema.defined().max(800).test("has-text", (value) => Boolean(value?.trim())),');
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/charts\/pie\/PieChartSection\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/charts/lib/")) return;
        let contents = await readFile(path, "utf8");
        contents = replaceOnce(contents, "import { useEffect, useMemo }", "import { useEffect, useMemo, useState }");
        contents = replaceOnce(contents, "const { data, dataKey, opacity, pattern } = item;",
          `const { data, dataKey, opacity, pattern } = item;
\tconst [outerRadius, setOuterRadius] = useState(95);
\tconst fitRadius = (width, height) => {
\t\tsetOuterRadius(Math.max(0, Math.min(95, Math.floor(Math.min(width, height) / 2) - 5)));
\t};`);
        contents = replaceOnce(contents, "children: /* @__PURE__ */ jsx(ResponsiveContainer, {",
          "children: /* @__PURE__ */ jsx(ResponsiveContainer, {\n\t\t\tonResize: fitRadius,");
        contents = replaceOnce(contents, "innerRadius: 85,", "innerRadius: Math.max(0, outerRadius - 10),");
        contents = replaceOnce(contents, "outerRadius: 95,", "outerRadius,");
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/charts\/lib\/container\/index\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/charts/lib/")) return;
        const source = await readFile(path, "utf8");
        const caption = source.match(/jsx\(Typography, \{\s*variant: "sub-title",\s*type: "secondary",\s*children: \`\$\{firstColumn\}; \$\{secondColumn\}\`\s*\}\)/)?.[0];
        const contents = replaceOnce(source, caption ?? "missing metric caption",
          'jsxs("div", { className: "widget-line-totals", children: [firstColumn, jsx("span", { className: "widget-line-total-separator", children: "•" }), secondColumn] })');
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/widget-factory\/TextWidget\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/reports/lib/")) return;
        const source = await readFile(path, "utf8");
        const contents = replaceOnce(source, '[styles.containerDraggable]: draggable,',
          '[styles.containerDraggable]: draggable,\n\t\t"widget-divider-no-color": chartType === "divider" && color === "color-special-00",');
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/widget-modal\/utils\/isWidgetsEqual\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/reports/lib/")) return;
        let contents = await readFile(path, "utf8");
        for (const widget of ["prevWidget", "nextWidget"]) {
          const label = `showLabels: ${widget}?.displayParams?.showLabels,`;
          contents = replaceOnce(contents, label,
            `${label}\n\t\tshowLegend: ${widget}?.displayParams?.showLegend,`);
        }
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/widget-modal\/utils\/processWidgets\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/reports/lib/")) return;
        const source = await readFile(path, "utf8");
        const contents = replaceOnce(source, '"textArea",\n\t\t"horizontalBar"',
          '"textArea",\n\t\t"bar",\n\t\t"horizontalBar"');
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onResolve({ filter: /^uis-local-line-widget-totals$/ }, () => ({
        path: fileURLToPath(new URL("./line-widget-totals.jsx", import.meta.url)),
      }));

      build.onLoad({ filter: /\/widget-factory\/LineWidget\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/reports/lib/")) return;
        let contents = await readFile(path, "utf8");
        contents = replaceOnce(contents, "import { getSecondaryYAxisSide } from '../../../utils/getSecondaryYAxisSide.js';",
          'import { LineWidgetTotals } from "uis-local-line-widget-totals";');
        contents = replaceOnce(contents, "\tconst secondaryYAxisSide = getSecondaryYAxisSide(firstColumnDataType, secondColumnDataType);\n", "");
        contents = replaceOnce(contents, "ySide: secondaryYAxisSide,", 'ySide: "right",\n\t\t\thideFromLegend: true,');
        contents = replaceOnce(contents, "SeriesRole, joinInterval, DEFAULT_OPACITY", "SeriesRole, joinInterval");
        contents = replaceOnce(contents, "opacity: DEFAULT_OPACITY,", "opacity: 0.5,");
        contents = replaceOnce(contents, "const { colors } = useThemeColors();", "const { colors, colorsObj } = useThemeColors();");
        contents = replaceOnce(contents, "const widgetColumns = useWidgetColumns(columns, report_type);",
          'const ungroupedColor = data_dimensions?.length ? undefined : colors.find((color) => colorsObj[color] === "color7");\n\tconst widgetColumns = useWidgetColumns(columns, report_type);');
        contents = replaceOnce(contents, "secondColumnId, secondColumnName }) => {",
          "secondColumnId, secondColumnName, ungroupedColor }) => {");
        contents = replaceOnce(contents, "nextColorByGroupKey[key] ?? values[0]?.color ?? colors[colorsCount]",
          "ungroupedColor ?? nextColorByGroupKey[key] ?? values[0]?.color ?? colors[colorsCount]");
        contents = replaceOnce(contents, "getLineChartSeriesData({\n\t\t\tcolors,",
          "getLineChartSeriesData({\n\t\t\tcolors,\n\t\t\tungroupedColor,");
        contents = replaceOnce(contents, "colorByGroupKey: currentSeries.colorByGroupKey,\n\t\t\tcolors,",
          "colorByGroupKey: currentSeries.colorByGroupKey,\n\t\t\tcolors,\n\t\t\tungroupedColor,");
        contents = replaceOnce(contents, "\t\tisWidgetCompareMode,\n\t\tqueryData\n",
          "\t\tisWidgetCompareMode,\n\t\tqueryData,\n\t\tungroupedColor\n");
        contents = replaceOnce(contents, "return /* @__PURE__ */ jsx(GridItem, {\n\t\twidgetName,",
          `return /* @__PURE__ */ jsx(GridItem, {
            widgetName,
            caption: isDataExist ? jsx(LineWidgetTotals, {
              params: { date_from: dateFrom, date_till: dateTill, report_type, columns, filter, goal_ids, perspective_window: 60 },
              columnNames,
              columnDataTypes,
              currency
            }) : null,`);
        contents = replaceOnce(contents, "data: newLineChartData,\n\t\t\trenderTooltip,", "data: newLineChartData,\n\t\t\thideLegend: widget.displayParams.showLegend === false,\n\t\t\trenderTooltip,");
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/widget-factory\/(BarWidget|PieWidget|FunnelWidget|stacked-bar\/StackedBarWidget|horizontal-bar\/HorizontalBarWidget)\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/reports/lib/")) return;
        let contents = await readFile(path, "utf8");
        const component = path.split("/").at(-1);
        const chart = {
          "BarWidget.js": "BaseBarChart",
          "PieWidget.js": "BasePieChart",
          "FunnelWidget.js": "BaseFunnelChart",
          "StackedBarWidget.js": "BaseStackedBarChart",
          "HorizontalBarWidget.js": "BaseHorizontalStackedBarChart",
        }[component];
        const chartStart = `jsx(${chart}, {`;
        contents = replaceOnce(contents, chartStart,
          chartStart + "\n\t\t\thideLegend: widget.displayParams.showLegend === false,");
        if (component === "HorizontalBarWidget.js") {
          contents = replaceOnce(contents, "TooltipContainer, BaseHorizontalStackedBarChart",
            "TooltipContainer, BaseHorizontalStackedBarChart, useThemeColors");
          contents = replaceOnce(contents, "const backgroundColor = widget.displayParams.color;",
            `const backgroundColor = widget.displayParams.color;
            const { colors } = useThemeColors();
            const isMulticolor = !isStacked && backgroundColor === "multicolor";`);
          contents = replaceOnce(contents, "isStacked || model.series.length !== 1 || !backgroundColor",
            "isStacked || isMulticolor || !backgroundColor");
          contents = replaceOnce(contents, 'return `var(--cmgui-${backgroundColor})`;',
            'return getComputedStyle(document.documentElement).getPropertyValue(`--cmgui-${backgroundColor}`).trim() || undefined;');
          contents = replaceOnce(contents, "backgroundColor,\n\t\tisStacked,\n\t\tmodel.series.length", "backgroundColor,\n\t\tisStacked,\n\t\tisMulticolor");
          contents = replaceOnce(contents, `const chartModel = useMemo(() => getHorizontalBarWidgetModel({
		color: metricColor,
		isStacked,
		model
	}), [
		isStacked,
		metricColor,
		model
	]);`, `const chartModel = useMemo(() => {
            const chart = getHorizontalBarWidgetModel({ color: metricColor, isStacked, model });
            if (!isMulticolor || !colors.length) return chart;
            return {
              ...chart,
              series: chart.series.map((series) => ({ ...series, color: undefined })),
              rows: chart.rows.map((row, index) => ({ ...row, color: colors[index % colors.length] }))
            };
          }, [colors, isMulticolor, isStacked, metricColor, model]);`);
          contents = replaceOnce(contents, "chartModel.series.flatMap((item) => item.color ? [{",
            "chartModel.series.flatMap((item) => (row.color ?? item.color) ? [{");
          contents = replaceOnce(contents, "color: item.color\n", "color: row.color ?? item.color\n");
        }
        if (["BarWidget.js", "StackedBarWidget.js", "HorizontalBarWidget.js"].includes(component)) {
          contents = 'import { GroupedWidgetTotals } from "uis-local-line-widget-totals";\n' + contents;
          const totals = "jsx(GroupedWidgetTotals, { widget, dateFrom, dateTill, goal_ids })";
          if (component === "BarWidget.js") {
            contents = replaceOnce(contents, "caption: totalCaption,", `caption: isWidgetCompareMode ? totalCaption : isDataExist ? ${totals} : null,`);
            contents = replaceOnce(contents, "getBarData = (data, colors,",
              "getBarData = (data, colors, singleColor,");
            contents = replaceOnce(contents, "const color = colors[index];",
              "const color = singleColor || colors[index % colors.length];");
            contents = replaceOnce(contents, "const widgetColumns = useWidgetColumns(columns, report_type);",
              `const selectedColor = widget.displayParams.color;
              const singleColor = selectedColor && selectedColor !== "multicolor"
                ? getComputedStyle(document.documentElement).getPropertyValue(\`--cmgui-\${selectedColor}\`).trim()
                : undefined;
              const widgetColumns = useWidgetColumns(columns, report_type);`);
            contents = replaceOnce(contents, "getBarData(data, colors,", "getBarData(data, colors, singleColor,");
            contents = replaceOnce(contents, "isWidgetCompareMode,\n\t\tqueryData\n", "isWidgetCompareMode,\n\t\tqueryData,\n\t\tsingleColor\n");
          } else {
            contents = replaceOnce(contents, "isDataExists: model.groups.length > 0,",
              `isDataExists: model.groups.length > 0,\n\t\tcaption: model.groups.length ? ${totals} : null,`);
          }
        }
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/charts\/heatmap\/HeatmapTable\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/charts/lib/")) return;
        const source = await readFile(path, "utf8");
        const header = 'className: styles.headerCell,\n\t\t\t\t\tchildren: /* @__PURE__ */ jsx(Typography, {\n\t\t\t\t\t\tvariant: "sub-title-card",';
        const contents = replaceOnce(source, header, header.replace('"sub-title-card"', '"body"'));
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/charts\/funnel\/FunnelVertical\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/charts/lib/")) return;
        let contents = await readFile(path, "utf8");
        contents = replaceOnce(contents, "\t\tpadding: { bottom: 4 },\n", "");
        contents = replaceOnce(contents, "({ data: defaultData, interactiveTooltip,",
          "({ data: defaultData, hideLegend, interactiveTooltip,");
        contents = replaceOnce(contents, '/* @__PURE__ */ jsx("div", {\n\t\t\t\t\tclassName: styles.compareVerticalLegend,',
          '!hideLegend && /* @__PURE__ */ jsx("div", {\n\t\t\t\t\tclassName: styles.compareVerticalLegend,');
        contents = replaceOnce(contents, '}) }), /* @__PURE__ */ jsx(Legend, {',
          '}) }), !hideLegend && /* @__PURE__ */ jsx(Legend, {');
        return { contents, loader: "js", resolveDir: dirname(path) };
      });

      build.onLoad({ filter: /\/charts\/line\/useLineChartSeries\.js$/ }, async ({ path }) => {
        if (!path.includes("/@comagic/charts/lib/")) return;
        const source = await readFile(path, "utf8");
        const contents = replaceOnce(source, "uniqBy(series, (item) => item.id)",
          "uniqBy(series.filter((item) => !item.hideFromLegend), (item) => item.id)");
        return { contents, loader: "js", resolveDir: dirname(path) };
      });
    },
  };
}
