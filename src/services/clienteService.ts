import { clienteRepository } from '../database/repositories/clienteRepository';
import type { Cliente, CreateClienteDTO, UpdateClienteDTO } from '../types/models';

export const clienteService = {
  /** Busca por texto con paginación */
  async buscar(query: string, limit = 15, lastId?: number): Promise<Cliente[]> {
    if (!query.trim()) return await clienteRepository.findAll(limit, lastId);
    return await clienteRepository.search(query.trim(), limit, lastId);
  },

  /** Crea un cliente nuevo */
  async crear(data: CreateClienteDTO): Promise<Cliente> {
    if (!data.nombre?.trim()) throw new Error('El nombre del cliente es obligatorio.');
    return await clienteRepository.create({ ...data, nombre: data.nombre.trim() });
  },

  /** Actualiza un cliente */
  async actualizar(id: number, data: UpdateClienteDTO): Promise<Cliente> {
    const updated = await clienteRepository.update(id, data);
    if (!updated) throw new Error('Cliente no encontrado.');
    return updated;
  },

  /** Elimina un cliente */
  async eliminar(id: number): Promise<void> {
    await clienteRepository.delete(id); // Lanza error si tiene ventas
  },
};
