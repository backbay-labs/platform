'use client';

import { useState, useMemo, type ReactNode } from 'react';
import styled from 'styled-components';

const Table = styled.div`
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  overflow: hidden;
`;

const Header = styled.div<{ $columns: string }>`
  display: grid;
  grid-template-columns: ${({ $columns }) => $columns};
  gap: 16px;
  padding: 12px 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const HeaderCell = styled.button<{ $sortable: boolean; $sorted?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme, $sorted }) =>
    $sorted ? theme.colors.gold : theme.colors.textMuted};
  background: transparent;
  border: none;
  padding: 0;
  text-align: left;
  cursor: ${({ $sortable }) => ($sortable ? 'pointer' : 'default')};
  display: flex;
  align-items: center;
  gap: 4px;
  transition: color 0.15s ease;

  &:hover {
    color: ${({ theme, $sortable }) =>
      $sortable ? theme.colors.textBase : theme.colors.textMuted};
  }
`;

const SortIndicator = styled.span<{ $direction: 'asc' | 'desc' }>`
  font-size: 8px;
  opacity: 0.8;
`;

const Row = styled.div<{ $columns: string; $clickable: boolean }>`
  display: grid;
  grid-template-columns: ${({ $columns }) => $columns};
  gap: 16px;
  padding: 14px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  transition: background 0.15s ease;
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const Cell = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  display: flex;
  align-items: center;
  gap: 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const EmptyState = styled.div`
  padding: 32px;
  text-align: center;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
`;

export interface Column<T> {
  key: string;
  header: string;
  width?: string;
  sortable?: boolean;
  render?: (item: T) => ReactNode;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyField?: keyof T;
  sortable?: boolean;
  onRowClick?: (item: T) => void;
  emptyMessage?: string;
  className?: string;
}

export function DataTable<T extends Record<string, unknown>>({
  columns,
  data,
  keyField = 'id' as keyof T,
  sortable = false,
  onRowClick,
  emptyMessage = 'No data available',
  className,
}: DataTableProps<T>) {
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const gridColumns = columns
    .map((col) => col.width ?? '1fr')
    .join(' ');

  const sortedData = useMemo(() => {
    if (!sortColumn) return data;

    return [...data].sort((a, b) => {
      const aVal = a[sortColumn as keyof T];
      const bVal = b[sortColumn as keyof T];

      if (aVal === bVal) return 0;
      if (aVal === null || aVal === undefined) return 1;
      if (bVal === null || bVal === undefined) return -1;

      const comparison = aVal < bVal ? -1 : 1;
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [data, sortColumn, sortDirection]);

  const handleSort = (columnKey: string) => {
    if (!sortable) return;
    const column = columns.find((c) => c.key === columnKey);
    if (!column?.sortable) return;

    if (sortColumn === columnKey) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(columnKey);
      setSortDirection('asc');
    }
  };

  if (data.length === 0) {
    return (
      <Table className={className}>
        <EmptyState>{emptyMessage}</EmptyState>
      </Table>
    );
  }

  return (
    <Table className={className}>
      <Header $columns={gridColumns}>
        {columns.map((col) => (
          <HeaderCell
            key={col.key}
            $sortable={sortable && !!col.sortable}
            $sorted={sortColumn === col.key}
            onClick={() => handleSort(col.key)}
          >
            {col.header}
            {sortColumn === col.key && (
              <SortIndicator $direction={sortDirection}>
                {sortDirection === 'asc' ? '▲' : '▼'}
              </SortIndicator>
            )}
          </HeaderCell>
        ))}
      </Header>

      {sortedData.map((item) => (
        <Row
          key={String(item[keyField])}
          $columns={gridColumns}
          $clickable={!!onRowClick}
          onClick={() => onRowClick?.(item)}
        >
          {columns.map((col) => (
            <Cell key={col.key}>
              {col.render
                ? col.render(item)
                : String(item[col.key as keyof T] ?? '')}
            </Cell>
          ))}
        </Row>
      ))}
    </Table>
  );
}
