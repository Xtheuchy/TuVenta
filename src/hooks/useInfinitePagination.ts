import { useState, useCallback, useEffect } from 'react';

interface PaginationResult<T> {
  readonly data: readonly T[];
  readonly isLoading: boolean;
  readonly isLoadingMore: boolean;
  readonly hasMore: boolean;
  readonly error: string | null;
  readonly refetch: () => Promise<void>;
  readonly loadMore: () => Promise<void>;
  readonly updateLocal: (updater: (prev: readonly T[]) => readonly T[]) => void;
}

/**
 * Custom Hook para paginación infinita basada en Cursor (ID único y secuencial).
 * Evita problemas de duplicación o saltos en bases de datos locales Offline-First.
 *
 * @param fetchPage Función asíncrona para obtener una página: (limit, lastId) => Promise<T[]>
 * @param pageSize Tamaño de página (por defecto 10)
 */
export function useInfinitePagination<T extends { readonly id: number }>(
  fetchPage: (limit: number, lastId?: number) => Promise<T[]>,
  pageSize = 10
): PaginationResult<T> {
  const [data, setData] = useState<readonly T[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchInitial = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const page = await fetchPage(pageSize, undefined);
      setData(page);
      setHasMore(page.length === pageSize);
    } catch (err: any) {
      setError(err.message || 'Error al cargar los datos iniciales.');
    } finally {
      setIsLoading(false);
    }
  }, [fetchPage, pageSize]);

  const loadMore = useCallback(async () => {
    if (isLoadingMore || !hasMore || data.length === 0) return;
    setIsLoadingMore(true);
    try {
      const lastItem = data[data.length - 1];
      const cursor = lastItem.id;
      const page = await fetchPage(pageSize, cursor);
      setData((prev) => [...prev, ...page]);
      setHasMore(page.length === pageSize);
    } catch (err: any) {
      console.warn('Error al cargar más elementos por cursor:', err);
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, hasMore, data, fetchPage, pageSize]);

  useEffect(() => {
    fetchInitial();
  }, [fetchInitial]);

  const updateLocal = useCallback((updater: (prev: readonly T[]) => readonly T[]) => {
    setData(updater);
  }, []);

  return {
    data,
    isLoading,
    isLoadingMore,
    hasMore,
    error,
    refetch: fetchInitial,
    loadMore,
    updateLocal,
  };
}
