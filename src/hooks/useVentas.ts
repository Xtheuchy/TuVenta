import { useState, useCallback, useEffect, useRef } from 'react';
import { ventaRepository, detalleVentaRepository } from '../database/repositories/ventaRepository';
import type { Venta } from '../types/models';

const PAGE_SIZE = 10;

interface UseVentasReturn {
  ventas: Venta[];
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  cargarMas: () => Promise<void>;
  getDetalle: (id: number) => Promise<Venta & { detalles: any[] }>;
  anular: (id: number) => Promise<void>;
  buscar: (q: string) => Promise<void>;
  query: string;
}

export function useVentas(): UseVentasReturn {
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastId, setLastId] = useState<number | undefined>(undefined);
  const [query, setQuery] = useState('');

  // Referencia mutable para almacenar el criterio de búsqueda activo y descartar promesas obsoletas
  const activeQueryRef = useRef<string>('');

  /**
   * Carga inicial o reinicio del listado de ventas.
   * Optimización Senior: Libre de dependencias sobre la variable reactiva 'query' para evitar ciclos de renderizado.
   * Limpia e inicializa los cursores y cancela renders de promesas obsoletas si la búsqueda cambia rápido.
   */
  const cargar = useCallback(async (busqueda = '') => {
    const qLimpia = busqueda.trim();
    activeQueryRef.current = qLimpia;

    setIsLoading(true);
    setError(null);
    setQuery(busqueda);
    
    // Limpieza e inicialización inmediata de paginación al iniciar un nuevo criterio de búsqueda
    setLastId(undefined);
    setHasMore(true);

    try {
      let data: Venta[];
      if (qLimpia) {
        data = await ventaRepository.search(qLimpia, PAGE_SIZE, undefined);
      } else {
        data = await ventaRepository.findAll(PAGE_SIZE, undefined);
      }

      // Condición de salida: Descartar si el usuario modificó la caja de búsqueda en el transcurso de la promesa
      if (activeQueryRef.current !== qLimpia) {
        return;
      }

      setVentas(data);
      setHasMore(data.length === PAGE_SIZE);
      if (data.length > 0) {
        setLastId(data[data.length - 1].id);
      }
    } catch (e: any) {
      if (activeQueryRef.current === qLimpia) {
        setError(e.message ?? 'Error al cargar ventas.');
        setVentas([]);
      }
    } finally {
      if (activeQueryRef.current === qLimpia) {
        setIsLoading(false);
      }
    }
  }, []); // Arreglo de dependencias completamente vacío

  /** Carga la siguiente página de ventas de forma incremental */
  const cargarMas = useCallback(async () => {
    if (isLoadingMore || !hasMore || lastId === undefined) return;
    setIsLoadingMore(true);
    
    const qLimpia = activeQueryRef.current;
    try {
      let data: Venta[];
      if (qLimpia) {
        data = await ventaRepository.search(qLimpia, PAGE_SIZE, lastId);
      } else {
        data = await ventaRepository.findAll(PAGE_SIZE, lastId);
      }

      // Condición de salida para paginaciones obsoletas
      if (activeQueryRef.current !== qLimpia) {
        return;
      }

      setVentas((prev) => [...prev, ...data]);
      setHasMore(data.length === PAGE_SIZE);
      if (data.length > 0) {
        setLastId(data[data.length - 1].id);
      }
    } catch (err) {
      console.warn('Error en la carga incremental de ventas:', err);
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, hasMore, lastId]); // Callback estable libre de la dependencia de 'query'

  // Carga inicial al montar el componente
  useEffect(() => {
    cargar();
  }, [cargar]);

  // Handler expuesto para disparar búsquedas
  const buscar = useCallback(async (q: string) => {
    await cargar(q);
  }, [cargar]);

  const getDetalle = useCallback(async (id: number) => {
    const venta = await ventaRepository.findById(id);
    if (!venta) throw new Error('Venta no encontrada.');
    const detalles = await detalleVentaRepository.findByVentaId(id);
    return { ...venta, detalles };
  }, []);

  const anular = useCallback(async (id: number) => {
    try {
      await ventaRepository.anularCompleta(id);
      setVentas((prev) =>
        prev.map((v) => (v.id === id ? { ...v, estado: 'anulado' as const } : v))
      );
    } catch (e: any) {
      console.warn('Error al anular venta:', e);
      throw e;
    }
  }, []);

  const refetch = useCallback(async () => {
    await cargar(activeQueryRef.current);
  }, [cargar]);

  return {
    ventas,
    isLoading,
    isLoadingMore,
    hasMore,
    error,
    refetch,
    cargarMas,
    getDetalle,
    anular,
    buscar,
    query,
  };
}

/** Hook especializado para ventas de hoy únicamente */
export function useVentasHoy() {
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [resumen, setResumen] = useState({
    totalVentas: 0,
    montoTotal: 0,
    ticketPromedio: 0,
  });

  const cargar = useCallback(async () => {
    try {
      const list = await ventaRepository.findHoy();
      setVentas(list);
      const res = await ventaRepository.getResumenHoy();
      setResumen(res);
    } catch (err) {
      console.warn('Error al cargar ventas de hoy:', err);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return { ventas, resumen, refetch: cargar };
}
