import { useState, useCallback, useEffect } from 'react';
import { clienteRepository } from '../database/repositories/clienteRepository';
import { clienteService } from '../services/clienteService';
import type { Cliente, CreateClienteDTO, UpdateClienteDTO } from '../types/models';

const PAGE_SIZE = 10;

interface UseClientesReturn {
  clientes: Cliente[];
  totalCount: number;
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  buscar: (query: string) => Promise<void>;
  cargarMas: () => Promise<void>;
  crear: (data: CreateClienteDTO) => Promise<Cliente>;
  actualizar: (id: number, data: UpdateClienteDTO) => Promise<Cliente>;
  eliminar: (id: number) => Promise<void>;
}

export function useClientes(): UseClientesReturn {
  const [clientes, setClientes] = useState<Cliente[]>([]);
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
        ? await clienteRepository.search(q, PAGE_SIZE, undefined)
        : await clienteRepository.findAll(PAGE_SIZE, undefined);
      setClientes(data);
      setHasMore(data.length === PAGE_SIZE);
      if (data.length > 0) {
        setLastId(data[data.length - 1].id);
      } else {
        setLastId(undefined);
      }

      // Obtener cantidad total real de clientes
      const total = await clienteRepository.count(q);
      setTotalCount(total);
    } catch (e: any) {
      setError(e.message ?? 'Error al cargar clientes.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  /** Carga siguiente página */
  const cargarMas = useCallback(async () => {
    if (isLoadingMore || !hasMore || lastId === undefined) return;
    setIsLoadingMore(true);
    try {
      const data = query
        ? await clienteRepository.search(query, PAGE_SIZE, lastId)
        : await clienteRepository.findAll(PAGE_SIZE, lastId);
      setClientes(prev => [...prev, ...data]);
      setHasMore(data.length === PAGE_SIZE);
      if (data.length > 0) {
        setLastId(data[data.length - 1].id);
      }
    } catch {
      // silent fail en load-more
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, hasMore, lastId, query]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const buscar = useCallback(async (q: string) => await cargar(q), [cargar]);

  const crear = useCallback(async (data: CreateClienteDTO): Promise<Cliente> => {
    const nuevo = await clienteService.crear(data);
    setClientes(prev => [nuevo, ...prev]);
    setTotalCount(prev => prev + 1);
    return nuevo;
  }, []);

  const actualizar = useCallback(async (id: number, data: UpdateClienteDTO): Promise<Cliente> => {
    const actualizado = await clienteService.actualizar(id, data);
    setClientes(prev => prev.map(c => (c.id === id ? actualizado : c)));
    return actualizado;
  }, []);

  const eliminar = useCallback(async (id: number) => {
    try {
      await clienteService.eliminar(id);
      setClientes(prev => prev.filter(c => c.id !== id));
      setTotalCount(prev => Math.max(0, prev - 1));
    } catch (e: any) {
      console.warn('Error al eliminar cliente:', e);
    }
  }, []);

  const refetch = useCallback(async () => {
    await cargar(query);
  }, [cargar, query]);

  return {
    clientes,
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
  };
}
