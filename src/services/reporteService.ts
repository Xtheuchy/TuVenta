import { ventaRepository, detalleVentaRepository } from '../database/repositories/ventaRepository';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import type { ResumenDia, VentaPorDia, Venta } from '../types/models';

export const reporteService = {
  /** Resumen del día actual */
  async getResumenHoy(): Promise<ResumenDia> {
    const hoy = format(new Date(), 'yyyy-MM-dd');
    const { totalVentas, montoTotal, ticketPromedio } = await ventaRepository.getResumenHoy();
    const productoMasVendido = await detalleVentaRepository.getProductoMasVendido(
      `${hoy} 00:00:00`,
      `${hoy} 23:59:59`
    );
    return { totalVentas, montoTotal, ticketPromedio, productoMasVendido };
  },

  /** Ventas de los últimos N días agrupadas */
  async getVentasUltimosDias(dias = 7): Promise<VentaPorDia[]> {
    const res = await ventaRepository.getVentasPorDia(dias);
    return res as VentaPorDia[];
  },

  /** Ventas del mes actual */
  async getVentasMesActual(): Promise<Venta[]> {
    const inicio = format(startOfMonth(new Date()), 'yyyy-MM-dd HH:mm:ss');
    const fin    = format(endOfMonth(new Date()),   'yyyy-MM-dd HH:mm:ss');
    return await ventaRepository.findByDateRange(inicio, fin);
  },

  /** Total de ingresos del mes */
  async getTotalMes(): Promise<number> {
    const ventas = await this.getVentasMesActual();
    return ventas.reduce((acc, v) => acc + v.total, 0);
  },

  /** Ventas agrupadas por método de pago */
  async getMetricasMetodosPago() {
    return await ventaRepository.getVentasPorMetodoPago();
  },

  /** Ranking de clientes */
  async getRankingClientes(limit = 5) {
    return await ventaRepository.getRankingClientes(limit);
  },

  /** Top 5 productos más vendidos */
  async getTopProductos(limit = 5) {
    return await detalleVentaRepository.getTopProductos(limit);
  },

  /** Ventas agrupadas por categoría */
  async getVentasPorCategoria() {
    return await detalleVentaRepository.getVentasPorCategoria();
  },

  /** Resumen de ventas en un rango de fechas */
  async getResumenRango(fechaInicio: string, fechaFin: string): Promise<ResumenDia> {
    const { totalVentas, montoTotal, ticketPromedio } = await ventaRepository.getResumenRango(fechaInicio, fechaFin);
    const productoMasVendido = await detalleVentaRepository.getProductoMasVendido(fechaInicio, fechaFin);
    return { totalVentas, montoTotal, ticketPromedio, productoMasVendido };
  },

  /** Ventas agrupadas por día en un rango de fechas */
  async getVentasPorDiaRango(fechaInicio: string, fechaFin: string): Promise<VentaPorDia[]> {
    const res = await ventaRepository.getVentasPorDiaRango(fechaInicio, fechaFin);
    return res as VentaPorDia[];
  },

  /** Ventas agrupadas por método de pago en un rango de fechas */
  async getMetricasMetodosPagoRango(fechaInicio: string, fechaFin: string) {
    return await ventaRepository.getVentasPorMetodoPagoRango(fechaInicio, fechaFin);
  },

  /** Ranking de clientes en un rango de fechas */
  async getRankingClientesRango(fechaInicio: string, fechaFin: string, limit = 5) {
    return await ventaRepository.getRankingClientesRango(fechaInicio, fechaFin, limit);
  },

  /** Top productos más vendidos en un rango de fechas */
  async getTopProductosRango(fechaInicio: string, fechaFin: string, limit = 5) {
    return await detalleVentaRepository.getTopProductosRango(fechaInicio, fechaFin, limit);
  },

  /** Ventas agrupadas por categoría en un rango de fechas */
  async getVentasPorCategoriaRango(fechaInicio: string, fechaFin: string) {
    return await detalleVentaRepository.getVentasPorCategoriaRango(fechaInicio, fechaFin);
  },
};
