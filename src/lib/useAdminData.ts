import { useCallback, useEffect, useRef, useState } from 'react';
import type { AdminData } from '../types/admin';
import { fetchAdminData } from './adminStore';

// Every account's data for the admin console, loaded on open and again on refresh()
export function useAdminData() {
  const [data, setData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const next = await fetchAdminData();
      if (request === requestRef.current) setData(next);
    } catch (err: any) {
      console.error('Failed to load admin data:', err);
      if (request === requestRef.current) setError(err?.message || 'Could not load the data.');
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { data, loading, error, refresh };
}
