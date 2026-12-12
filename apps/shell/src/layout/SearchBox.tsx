import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Input } from '@composable/ui';

// The search is a catalog filter: submitting moves the user to the catalog with ?q=.
export function SearchBox() {
  const navigate = useNavigate();
  const [term, setTerm] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = term.trim();
    navigate(query === '' ? '/catalog' : `/catalog?q=${encodeURIComponent(query)}`);
  }

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className="order-last flex min-w-0 basis-full items-end gap-2 md:order-none md:flex-1 md:basis-auto"
    >
      <Input
        label="Search products"
        hideLabel
        type="search"
        placeholder="Search products"
        value={term}
        onChange={(event) => setTerm(event.target.value)}
        wrapperClassName="min-w-0 flex-1"
        className="w-full"
      />
      <Button type="submit" variant="secondary">
        Search
      </Button>
    </form>
  );
}
