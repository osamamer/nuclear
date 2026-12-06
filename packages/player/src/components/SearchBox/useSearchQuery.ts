import { useSearch } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';

export const useSearchQuery = () => {
  const [query, setQuery] = useState('');
  const liveQueryRef = useRef<string>();
  const urlQuery = useSearch({
    strict: false,
    select: (search) => search.q,
  });

  useEffect(() => {
    if (urlQuery !== undefined && urlQuery !== liveQueryRef.current) {
      setQuery(urlQuery);
    }
  }, [urlQuery]);

  return { query, setQuery, urlQuery, liveQueryRef };
};
