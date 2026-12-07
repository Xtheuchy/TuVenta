import type { MetodoPago, EstadoVenta, Producto, Cliente } from '@/src/types/models';

export interface ReadonlyDetalleVenta {
  readonly id: number;
  readonly venta_id: number;
  readonly producto_id: number;
  readonly cantidad: number;
  readonly precio_unitario: number;
  readonly subtotal: number;
  readonly producto?: Producto;
}

export interface ReadonlyVenta {
  readonly id: number;
  readonly cliente_id: number | null;
  readonly numero_venta: string;
  readonly fecha: string;
  readonly subtotal: number;
  readonly descuento: number;
  readonly total: number;
  readonly metodo_pago: MetodoPago;
  readonly estado: EstadoVenta;
  readonly fecha_creacion: string;
  readonly cliente?: Cliente;
  readonly detalles?: readonly ReadonlyDetalleVenta[];
}

export interface ReadonlyCartItem {
  readonly producto: Producto;
  readonly cantidad: number;
  readonly subtotal: number;
}

export interface ReadonlyCreateDetalleDTO {
  readonly producto_id: number;
  readonly cantidad: number;
  readonly precio_unitario: number;
  readonly subtotal: number;
}

export interface ReadonlyVentaDTO {
  readonly cliente_id: number | null;
  readonly subtotal: number;
  readonly descuento: number;
  readonly total: number;
  readonly metodo_pago: MetodoPago;
  readonly detalles: readonly ReadonlyCreateDetalleDTO[];
}
