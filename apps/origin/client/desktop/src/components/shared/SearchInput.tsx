/**
 * SearchInput - Consistent search input component
 *
 * Features:
 * - Clear button
 * - Filter indicators
 * - Keyboard shortcut hint
 */

import React, { type RefObject, forwardRef } from "react";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hasActiveFilters?: boolean;
  onClear?: () => void;
  shortcutHint?: string;
  className?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
}

export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(
  function SearchInput(
    {
      value,
      onChange,
      placeholder = "Search...",
      hasActiveFilters = false,
      onClear,
      shortcutHint,
      className = "",
      inputRef,
    },
    ref
  ) {
    const handleClear = () => {
      onChange("");
      onClear?.();
    };

    return (
      <div className={`search-input-wrapper ${className}`}>
        <span className="search-input-icon">
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <circle cx="7" cy="7" r="5" />
            <path d="M11 11L14 14" />
          </svg>
        </span>

        <input
          ref={inputRef ?? ref}
          type="text"
          className="search-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />

        {hasActiveFilters && (
          <span className="search-filter-indicator" title="Filters active" />
        )}

        {value && (
          <button
            type="button"
            className="search-clear-button"
            onClick={handleClear}
            title="Clear search"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
              <path d="M4.5 4.5L9.5 9.5M9.5 4.5L4.5 9.5" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
        )}

        {shortcutHint && !value && (
          <span className="search-shortcut-hint">{shortcutHint}</span>
        )}
      </div>
    );
  }
);

/**
 * Filter chips for displaying active filters
 */
interface FilterChipProps {
  label: string;
  value: string;
  onRemove: () => void;
}

export function FilterChip({ label, value, onRemove }: FilterChipProps) {
  return (
    <button type="button" className="filter-chip" onClick={onRemove}>
      <span className="filter-chip-label">{label}:</span>
      <span className="filter-chip-value">{value}</span>
      <span className="filter-chip-remove">×</span>
    </button>
  );
}

/**
 * Filter bar with chips
 */
interface FilterBarProps {
  filters: Record<string, string[]>;
  onRemove: (key: string, value: string) => void;
  onClearAll: () => void;
}

export function FilterBar({ filters, onRemove, onClearAll }: FilterBarProps) {
  const hasFilters = Object.values(filters).some((v) => v.length > 0);

  if (!hasFilters) return null;

  return (
    <div className="filter-bar">
      {Object.entries(filters).map(([key, values]) =>
        values.map((value) => (
          <FilterChip
            key={`${key}-${value}`}
            label={key}
            value={value}
            onRemove={() => onRemove(key, value)}
          />
        ))
      )}
      <button type="button" className="filter-clear-all" onClick={onClearAll}>
        Clear all
      </button>
    </div>
  );
}
