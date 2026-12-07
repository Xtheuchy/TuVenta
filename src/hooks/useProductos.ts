import { useState, useCallback, useEffect } from 'react';
import { productoRepository } from '../database/repositories/productoRepository';
import { productoService } from '../services/productoService';
import type { Producto, CreateProductoDTO, UpdateProductoDTO, TipoMedida } from '../types/models';

const PAGE_SIZE = 10;

interface UseProductosReturn {
  productos: Producto[];
  totalCount: number;
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  buscar: (query: string) => Promise<void>;
  cargarMas: () => Promise<void>;
  crear: (data: Omit<CreateProductoDTO, 'codigo' | 'tipo_medida'> & { codigo?: string; tipo_medida?: TipoMedida }) => Promise<Producto>;
  actualizar: (id: number, data: UpdateProductoDTO) => Promise<Producto>;
  eliminar: (id: number) => Promise<void>;
  getBajoStock: () => Promise<Producto[]>;
}

export function useProductos(soloActivos = false): UseProductosReturn {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [lastId, setLastId] = useState<number | undefined>(undefined);

  /** Carga inicial (o reset) */
  const cargar = useCallback(async (q = '') => {
    setIsLoading(true);
    setError(null);
    setQuery(q);
    try {
      const data = q
        ? await productoRepository.search(q, PAGE_SIZE, undefined, soloActivos)
        : await productoRepository.findAll(soloActivos, PAGE_SIZE, undefined);
      setProductos(data);
      setHasMore(data.length === PAGE_SIZE);
      if (data.length > 0) {
        setLastId(data[data.length - 1].id);
      } else {
        setLastId(undefined);
      }

      // Obtener el conteo total real de productos en la BD
      const total = await productoRepository.count(soloActivos, q);
      setTotalCount(total);
    } catch (e: any) {
      setError(e.message ?? 'Error al cargar productos.');
    } finally {
      setIsLoading(false);
    }
  }, [soloActivos]);

  /** Carga siguiente página */
  const cargarMas = useCallback(async () => {
    if (isLoadingMore || !hasMore || lastId === undefined) return;
    setIsLoadingMore(true);
    try {
      const data = query
        ? await productoRepository.search(query, PAGE_SIZE, lastId, soloActivos)
        : await productoRepository.findAll(soloActivos, PAGE_SIZE, lastId);
      setProductos(prev => [...prev, ...data]);
      setHasMore(data.length === PAGE_SIZE);
      if (data.length > 0) {
        setLastId(data[data.length - 1].id);
      }
    } catch {
      // silent fail
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, hasMore, lastId, query, soloActivos]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const buscar = useCallback(async (q: string) => await cargar(q), [cargar]);

  const crear = useCallback(
    async (data: Omit<CreateProductoDTO, 'codigo' | 'tipo_medida'> & { codigo?: string; tipo_medida?: TipoMedida }): Promise<Producto> => {
      const nuevo = await productoService.crear(data);
      setProductos(prev => [nuevo, ...prev]);
      setTotalCount(prev => prev + 1);
      return nuevo;
    },
    []
  );

  const actualizar = useCallback(async (id: number, data: UpdateProductoDTO): Promise<Producto> => {
    const actualizado = await productoService.actualizar(id, data);
    setProductos(prev => prev.map(p => (p.id === id ? actualizado : p)));

    // Si cambió el estado activo y filtramos por activos, ajustar el total
    if (data.activo !== undefined && soloActivos) {
      setTotalCount(prev => (data.activo === 1 ? prev + 1 : Math.max(0, prev - 1)));
    }

    return actualizado;
  }, [soloActivos]);

  const eliminar = useCallback(async (id: number) => {
    try {
      await productoService.eliminar(id);
      setProductos(prev => prev.filter(p => p.id !== id));
      setTotalCount(prev => Math.max(0, prev - 1));
    } catch (e: any) {
      console.warn('Error al eliminar producto:', e);
    }
  }, []);

  const getBajoStock = useCallback(async () => await productoService.getBajoStock(), []);

  const refetch = useCallback(async () => {
    await cargar(query);
  }, [cargar, query]);

  return {
    productos,
    totalCount,
    isLoading,
    isLoadingMore,
    hasMore,
    error,
    refetch,
    buscar,
    cargarMas,
    crear,
    actualizar,
    eliminar,
    getBajoStock,
  };
}
