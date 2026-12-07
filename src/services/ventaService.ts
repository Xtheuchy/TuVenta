import { ventaRepository, detalleVentaRepository } from '../database/repositories/ventaRepository';
import type { CreateVentaDTO, Venta, DetalleVenta } from '../types/models';

export const ventaService = {
  /**
   * Crea una venta completa de forma atómica y asíncrona delegando al repositorio.
   */
  async crear(dto: CreateVentaDTO): Promise<Venta> {
    return await ventaRepository.crearCompleta(dto);
  },

  /**
   * Anula una venta y restaura el stock de los productos de forma asíncrona delegando al repositorio.
   */
  async anular(ventaId: number): Promise<void> {
    await ventaRepository.anularCompleta(ventaId);
  },

  /** Obtiene el detalle completo de una venta (cabecera + líneas) asíncronamente */
  async getDetalle(ventaId: number): Promise<Venta & { detalles: DetalleVenta[] }> {
    const venta = await ventaRepository.findById(ventaId);
    if (!venta) throw new Error('Venta no encontrada.');
    const detalles = await detalleVentaRepository.findByVentaId(ventaId);
    return { ...venta, detalles };
  },
};
