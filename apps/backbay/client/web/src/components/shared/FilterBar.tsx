'use client';

import styled from 'styled-components';

const Container = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
`;

const Label = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const FilterButton = styled.button<{ $active: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: 600;
  padding: 6px 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ $active, theme }) =>
    $active
      ? `
        background: ${theme.colors.goldGlow};
        border: 1px solid ${theme.colors.gold};
        color: ${theme.colors.gold};
      `
      : `
        background: transparent;
        border: 1px solid ${theme.colors.borderMid};
        color: ${theme.colors.textDim};

        &:hover {
          border-color: ${theme.colors.textMuted};
          color: ${theme.colors.textBase};
        }
      `}
`;

interface FilterOption {
  id: string;
  label: string;
}

interface FilterBarProps {
  label?: string;
  filters: FilterOption[];
  selected: string[];
  onChange: (selected: string[]) => void;
  multi?: boolean;
  className?: string;
}

export function FilterBar({
  label,
  filters,
  selected,
  onChange,
  multi = true,
  className,
}: FilterBarProps) {
  const handleClick = (id: string) => {
    if (multi) {
      const isActive = selected.includes(id);
      onChange(
        isActive
          ? selected.filter((s) => s !== id)
          : [...selected, id]
      );
    } else {
      onChange(selected.includes(id) ? [] : [id]);
    }
  };

  return (
    <Container className={className}>
      {label && <Label>{label}:</Label>}
      {filters.map((filter) => (
        <FilterButton
          key={filter.id}
          $active={selected.includes(filter.id)}
          onClick={() => handleClick(filter.id)}
        >
          {filter.label}
        </FilterButton>
      ))}
    </Container>
  );
}
