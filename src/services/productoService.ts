import { productoRepository } from '../database/repositories/productoRepository';
import type { Producto, CreateProductoDTO, UpdateProductoDTO, TipoMedida } from '../types/models';

export const productoService = {
  /** Obtiene productos con stock bajo */
  async getBajoStock(): Promise<Producto[]> {
    return await productoRepository.findBajoStock();
  },

  /** Obtiene productos favoritos */
  async getFavoritos(limit = 10): Promise<Producto[]> {
    return await productoRepository.findFavoritos(limit);
  },

  /** Crea un nuevo producto con código auto-generado si no se provee */
  async crear(data: Omit<CreateProductoDTO, 'codigo' | 'tipo_medida'> & { codigo?: string; tipo_medida?: TipoMedida }): Promise<Producto> {
    const codigo = data.codigo?.trim() || await productoRepository.generateCodigo();

    // Verificar que el código no esté en uso
    const existing = await productoRepository.findByCodigo(codigo);
    if (existing) {
      throw new Error(`Ya existe un producto con el código "${codigo}".`);
    }

    return await productoRepository.create({ ...data, codigo });
  },

  /** Actualiza un producto */
  async actualizar(id: number, data: UpdateProductoDTO): Promise<Producto> {
    // Si se cambia el código, verificar unicidad
    if (data.codigo) {
      const existing = await productoRepository.findByCodigo(data.codigo);
      if (existing && existing.id !== id) {
        throw new Error(`El código "${data.codigo}" ya está en uso.`);
      }
    }
    const updated = await productoRepository.update(id, data);
    if (!updated) throw new Error('Producto no encontrado.');
    return updated;
  },

  /** Elimina definitivamente un producto y todas sus ventas */
  async eliminar(id: number): Promise<void> {
    const existing = await productoRepository.findById(id);
    if (!existing) throw new Error('Producto no encontrado.');
    await productoRepository.delete(id);
  },
};
