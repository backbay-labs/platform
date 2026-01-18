'use client';

import styled from 'styled-components';
import { SERVICE_TYPES, SORT_OPTIONS, COMMON_TAGS, type ListingFilters } from './types';

// Providence color palette
const PROVIDENCE = {
  navy: '#0A1628',
  navyLight: '#142440',
  navyMid: '#1A2D4A',
  gold: '#C9A227',
  goldDim: '#9E7D1E',
  goldGlow: '#C9A22733',
  parchment: '#F5F0E6',
  parchmentDim: '#E8E0D0',
  parchmentMuted: '#C5BBA8',
  emerald: '#2ecc71',
} as const;

const FiltersContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;
  background: ${PROVIDENCE.navyLight};
  border: 1px solid ${PROVIDENCE.gold}22;
  border-radius: 4px;
  margin-bottom: 24px;
`;

const FiltersRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
`;

const SearchInputWrapper = styled.div`
  position: relative;
  flex: 1;
  min-width: 250px;
`;

const SearchIcon = styled.span`
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: ${PROVIDENCE.parchmentMuted};
  font-size: 14px;
  pointer-events: none;
`;

const SearchInput = styled.input`
  width: 100%;
  padding: 10px 12px 10px 36px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  background: ${PROVIDENCE.navy};
  border: 1px solid ${PROVIDENCE.gold}33;
  border-radius: 3px;
  color: ${PROVIDENCE.parchment};
  outline: none;
  transition: all 0.15s ease;

  &::placeholder {
    color: ${PROVIDENCE.parchmentMuted};
  }

  &:focus {
    border-color: ${PROVIDENCE.gold};
    box-shadow: 0 0 0 2px ${PROVIDENCE.goldGlow};
  }
`;

const SelectWrapper = styled.div`
  position: relative;
  min-width: 160px;
`;

const SelectLabel = styled.label`
  position: absolute;
  top: -8px;
  left: 8px;
  padding: 0 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${PROVIDENCE.parchmentMuted};
  background: ${PROVIDENCE.navyLight};
  z-index: 1;
`;

const Select = styled.select`
  width: 100%;
  padding: 10px 32px 10px 12px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  background: ${PROVIDENCE.navy};
  border: 1px solid ${PROVIDENCE.gold}33;
  border-radius: 3px;
  color: ${PROVIDENCE.parchment};
  outline: none;
  cursor: pointer;
  appearance: none;
  transition: all 0.15s ease;

  &:focus {
    border-color: ${PROVIDENCE.gold};
    box-shadow: 0 0 0 2px ${PROVIDENCE.goldGlow};
  }

  option {
    background: ${PROVIDENCE.navy};
    color: ${PROVIDENCE.parchment};
  }
`;

const SelectArrow = styled.span`
  position: absolute;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: ${PROVIDENCE.parchmentMuted};
  font-size: 10px;
  pointer-events: none;
`;

const CheckboxWrapper = styled.label`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  background: ${PROVIDENCE.navy};
  border: 1px solid ${PROVIDENCE.gold}33;
  border-radius: 3px;
  cursor: pointer;
  transition: all 0.15s ease;
  user-select: none;

  &:hover {
    border-color: ${PROVIDENCE.gold}66;
  }
`;

const Checkbox = styled.input`
  appearance: none;
  width: 16px;
  height: 16px;
  background: ${PROVIDENCE.navyMid};
  border: 1px solid ${PROVIDENCE.gold}55;
  border-radius: 2px;
  cursor: pointer;
  position: relative;
  transition: all 0.15s ease;

  &:checked {
    background: ${PROVIDENCE.emerald};
    border-color: ${PROVIDENCE.emerald};
  }

  &:checked::after {
    content: '✓';
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    color: white;
    font-size: 10px;
    font-weight: bold;
  }

  &:focus {
    box-shadow: 0 0 0 2px ${PROVIDENCE.goldGlow};
  }
`;

const CheckboxLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${PROVIDENCE.parchmentDim};
  display: flex;
  align-items: center;
  gap: 6px;
`;

const VerifiedIcon = styled.span`
  color: ${PROVIDENCE.emerald};
  font-size: 12px;
`;

const TagsSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const TagsLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${PROVIDENCE.parchmentMuted};
`;

const TagsRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const TagChip = styled.button<{ $active: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  padding: 6px 12px;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;
  text-transform: lowercase;
  letter-spacing: 0.02em;

  ${({ $active }) =>
    $active
      ? `
        background: ${PROVIDENCE.goldGlow};
        border: 1px solid ${PROVIDENCE.gold};
        color: ${PROVIDENCE.gold};
      `
      : `
        background: ${PROVIDENCE.navy};
        border: 1px solid ${PROVIDENCE.gold}33;
        color: ${PROVIDENCE.parchmentMuted};

        &:hover {
          border-color: ${PROVIDENCE.gold}66;
          color: ${PROVIDENCE.parchmentDim};
        }
      `}
`;

const ClearFiltersButton = styled.button`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  padding: 6px 12px;
  background: transparent;
  border: 1px solid ${PROVIDENCE.gold}33;
  border-radius: 2px;
  color: ${PROVIDENCE.parchmentMuted};
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  transition: all 0.15s ease;
  margin-left: auto;

  &:hover {
    border-color: ${PROVIDENCE.gold};
    color: ${PROVIDENCE.gold};
  }
`;

interface SearchFiltersProps {
  filters: ListingFilters;
  onFiltersChange: (filters: ListingFilters) => void;
}

export function SearchFilters({ filters, onFiltersChange }: SearchFiltersProps) {
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onFiltersChange({ ...filters, search: e.target.value });
  };

  const handleServiceTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onFiltersChange({
      ...filters,
      serviceType: e.target.value || null,
    });
  };

  const handleSortChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onFiltersChange({
      ...filters,
      sortBy: e.target.value as ListingFilters['sortBy'],
    });
  };

  const handleVerifiedChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onFiltersChange({ ...filters, verifiedOnly: e.target.checked });
  };

  const handleTagToggle = (tag: string) => {
    const newTags = filters.tags.includes(tag)
      ? filters.tags.filter((t) => t !== tag)
      : [...filters.tags, tag];
    onFiltersChange({ ...filters, tags: newTags });
  };

  const handleClearFilters = () => {
    onFiltersChange({
      search: '',
      serviceType: null,
      sortBy: 'newest',
      verifiedOnly: false,
      tags: [],
    });
  };

  const hasActiveFilters =
    filters.search ||
    filters.serviceType ||
    filters.sortBy !== 'newest' ||
    filters.verifiedOnly ||
    filters.tags.length > 0;

  return (
    <FiltersContainer>
      <FiltersRow>
        <SearchInputWrapper>
          <SearchIcon>⌕</SearchIcon>
          <SearchInput
            type="text"
            placeholder="Search listings..."
            value={filters.search}
            onChange={handleSearchChange}
          />
        </SearchInputWrapper>

        <SelectWrapper>
          <SelectLabel>Service Type</SelectLabel>
          <Select
            value={filters.serviceType || ''}
            onChange={handleServiceTypeChange}
          >
            <option value="">All Types</option>
            {SERVICE_TYPES.map((type) => (
              <option key={type.id} value={type.id}>
                {type.label}
              </option>
            ))}
          </Select>
          <SelectArrow>▼</SelectArrow>
        </SelectWrapper>

        <SelectWrapper>
          <SelectLabel>Sort By</SelectLabel>
          <Select value={filters.sortBy} onChange={handleSortChange}>
            {SORT_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </Select>
          <SelectArrow>▼</SelectArrow>
        </SelectWrapper>

        <CheckboxWrapper>
          <Checkbox
            type="checkbox"
            checked={filters.verifiedOnly}
            onChange={handleVerifiedChange}
          />
          <CheckboxLabel>
            <VerifiedIcon>✓</VerifiedIcon>
            Verified Only
          </CheckboxLabel>
        </CheckboxWrapper>

        {hasActiveFilters && (
          <ClearFiltersButton onClick={handleClearFilters}>
            Clear Filters
          </ClearFiltersButton>
        )}
      </FiltersRow>

      <TagsSection>
        <TagsLabel>Filter by Tags</TagsLabel>
        <TagsRow>
          {COMMON_TAGS.map((tag) => (
            <TagChip
              key={tag}
              $active={filters.tags.includes(tag)}
              onClick={() => handleTagToggle(tag)}
            >
              {tag}
            </TagChip>
          ))}
        </TagsRow>
      </TagsSection>
    </FiltersContainer>
  );
}
