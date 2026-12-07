// ============================================================
//  TIPOS BASE
// ============================================================

export type MetodoPago = 'efectivo' | 'tarjeta' | 'yape';
export type EstadoVenta = 'completado' | 'anulado';
export type TipoMedida = 'unidad' | 'peso' | 'volumen';
export type TipoUnidad = 'masa' | 'volumen' | 'unidad';

// ============================================================
//  ENTIDADES DE BASE DE DATOS
// ============================================================

export interface MeasurementUnit {
  id: number;
  name: string;
  abbreviation: string;
  type: TipoUnidad;
}

export interface Category {
  id: number;
  name: string;
}

export interface Producto {
  id: number;
  category_id: number | null;
  unit_id: number | null;
  codigo: string;
  nombre: string;
  precio: number;
  stock: number;
  tipo_medida: TipoMedida;
  activo: number; // 1 = activo, 0 = inactivo (SQLite no tiene boolean)
  favorito?: number; // 1 = favorito, 0 = no favorito
  fecha_creacion: string;
  fecha_actualizacion: string;
  // Joins opcionales
  categoria?: Category;
  unidad?: MeasurementUnit;
}

export interface Cliente {
  id: number;
  nombre: string;
  documento: string | null;
  telefono: string | null;
  direccion: string | null;
}

export interface Venta {
  id: number;
  cliente_id: number | null;
  numero_venta: string;
  fecha: string;
  subtotal: number;
  descuento: number;
  total: number;
  metodo_pago: MetodoPago;
  estado: EstadoVenta;
  fecha_creacion: string;
  // Joins opcionales
  cliente?: Cliente;
  detalles?: DetalleVenta[];
}

export interface DetalleVenta {
  id: number;
  venta_id: number;
  producto_id: number;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
  // Joins opcionales
  producto?: Producto;
}

// ============================================================
//  DTOs — Entrada de datos (sin id, sin fechas auto)
// ============================================================

export type CreateProductoDTO = Omit<
  Producto,
  'id' | 'fecha_creacion' | 'fecha_actualizacion' | 'categoria' | 'unidad'
>;

export type UpdateProductoDTO = Partial<CreateProductoDTO>;

export type CreateClienteDTO = Omit<Cliente, 'id'>;
export type UpdateClienteDTO = Partial<CreateClienteDTO>;

export type CreateCategoryDTO = Omit<Category, 'id'>;
export type CreateMeasurementUnitDTO = Omit<MeasurementUnit, 'id'>;

export interface CreateDetalleDTO {
  producto_id: number;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}

export interface CreateVentaDTO {
  cliente_id: number | null;
  subtotal: number;
  descuento: number;
  total: number;
  metodo_pago: MetodoPago;
  detalles: CreateDetalleDTO[];
  fecha_creacion?: string;
}

// ============================================================
//  TIPOS DE UI / Carrito
// ============================================================

export interface ItemCarrito {
  producto: Producto;
  cantidad: number;
  subtotal: number;
}

// ============================================================
//  TIPOS DE REPORTE
// ============================================================

export interface ResumenDia {
  totalVentas: number;
  montoTotal: number;
  ticketPromedio: number;
  productoMasVendido: string | null;
}

export interface VentaPorDia {
  fecha: string;
  total: number;
  cantidad: number;
}

// ============================================================
//  ENTIDADES Y DTOS DE RECORDATORIOS
// ============================================================

export interface Recordatorio {
  id: number;
  cliente_id: number | null;
  titulo: string;
  descripcion: string | null;
  hora: string; // Formato "HH:MM"
  recurrente: number; // 1 | 0
  dias_semana: string | null; // "1,2,3" (Lun, Mar, Mié, etc.)
  fecha?: string | null; // Fecha específica para alarmas de una vez ('YYYY-MM-DD')
  activo: number; // 1 | 0
  fecha_ultimo_cumplimiento?: string | null; // Fecha del último cumplimiento ('YYYY-MM-DD')
  fecha_creacion: string;
  // Join opcional
  cliente_nombre?: string | null;
}

export type CreateRecordatorioDTO = Omit<Recordatorio, 'id' | 'fecha_creacion'>;
export type UpdateRecordatorioDTO = Partial<CreateRecordatorioDTO>;

