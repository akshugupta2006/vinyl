import { useState, useEffect } from 'react';

/**
 * Debounces a value — only updates the returned value after `delay` ms of
 * inactivity. Used to throttle search/suggest API calls.
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}
