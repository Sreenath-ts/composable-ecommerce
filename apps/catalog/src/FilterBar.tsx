import { useState, type FormEvent } from 'react';
import { PRODUCT_CATEGORIES } from '@composable/shared-types';
import { Button, Card, Input, Select } from '@composable/ui';
import type { CatalogFilters } from './catalog-params';

const CATEGORY_OPTIONS = [
  { value: '', label: 'All categories' },
  ...PRODUCT_CATEGORIES.map((category) => ({
    value: category,
    label: category.charAt(0).toUpperCase() + category.slice(1),
  })),
];

interface FilterBarProps {
  filters: CatalogFilters;
  onApply: (next: CatalogFilters) => void;
}

// Local draft state: the URL changes only on Apply, so typing never refetches.
export function FilterBar({ filters, onApply }: FilterBarProps) {
  const [draft, setDraft] = useState(filters);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onApply(draft);
  }

  function update<K extends keyof CatalogFilters>(key: K, value: CatalogFilters[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  return (
    <Card>
      <form
        onSubmit={handleSubmit}
        aria-label="Filter products"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-end"
      >
        <Input
          label="Keyword"
          type="search"
          placeholder="Search by name"
          value={draft.q}
          onChange={(event) => update('q', event.target.value)}
        />
        <Select
          label="Category"
          options={CATEGORY_OPTIONS}
          value={draft.category}
          onChange={(event) => update('category', event.target.value)}
        />
        <Input
          label="Min price (INR)"
          type="number"
          inputMode="numeric"
          min={0}
          value={draft.minRupees}
          onChange={(event) => update('minRupees', event.target.value)}
        />
        <Input
          label="Max price (INR)"
          type="number"
          inputMode="numeric"
          min={0}
          value={draft.maxRupees}
          onChange={(event) => update('maxRupees', event.target.value)}
        />
        <Button type="submit">Apply</Button>
      </form>
    </Card>
  );
}
