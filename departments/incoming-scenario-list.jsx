import React, {useState} from 'react';
import {Icon, Table} from '@comagic/ui';
import {OverflowText} from './form-controls.jsx';

const collator = new Intl.Collator('ru', {numeric: true, sensitivity: 'base'});
const actions = [
  ['open', 'Настроить', 'Settings20'],
  ['copy', 'Копировать', 'Copy20'],
  ['delete', 'Удалить', 'Delete20'],
];

export default function IncomingScenarioList({rows, query, onAction}) {
  const [sort, setSort] = useState({key: 'name', order: 'asc'});
  const [pagination, setPagination] = useState({query, page: 1, size: 25});
  const {size} = pagination;
  if (pagination.query !== query) setPagination({query, page: 1, size});
  const sorted = rows.slice();
  if (sort.order) {
    const direction = sort.order === 'asc' ? 1 : -1;
    sorted.sort((first, second) => direction * (sort.key === 'processed'
      ? first.processed - second.processed
      : collator.compare(first[sort.key], second[sort.key])));
  }
  const page = pagination.query === query
    ? Math.min(pagination.page, Math.max(1, Math.ceil(sorted.length / size)))
    : 1;
  const columns = [
    {title: 'Название', key: 'name', dataIndex: 'name', minWidth: 180,
      render: (name, row) => <OverflowText text={name}>
        <button type="button" className="scenario-cell-title scenario-cell-title-button"
          onClick={() => onAction('open', row.id)}>{name}</button>
      </OverflowText>},
    {title: 'Номера, работающие по сценарию', key: 'numbers', dataIndex: 'numbers', minWidth: 244,
      render: numbers => <OverflowText text={numbers || '—'}/>},
    {title: 'Обработано', key: 'processed', dataIndex: 'processed', width: 132,
      render: processed => String(processed)},
  ].map(column => ({...column, sorter: true, sortOrder: sort.key === column.key && sort.order}));
  columns.push({
    key: 'actions', width: 104, fixed: 'right', onHeaderCell: () => ({'aria-label': 'Действия'}),
    render: (_, row) => <div className="department-row-actions">
      {actions.map(([action, label, icon]) => <button key={action} type="button" className="department-table-action"
        aria-label={`${label} «${row.name}»`} data-tooltip={label} onClick={() => onAction(action, row.id)}>
        <Icon component={icon}/>
      </button>)}
    </div>,
  });

  return <Table columns={columns} data={sorted.slice((page - 1) * size, page * size)}
    rowKey="id" isBgWhite isFixedRowHeight noData="Ничего не найдено"
    onSortChange={(column, order) => {setSort({key: column.key, order}); setPagination({query, page: 1, size});}}
    paginationConfig={{current: page, pageSize: size, total: sorted.length}}
    onPaginationChange={(nextPage, nextSize) => setPagination({query, page: nextPage, size: nextSize})}/>;
}
