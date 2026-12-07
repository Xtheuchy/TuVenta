import { getDatabase } from '../index';
import type { Venta, DetalleVenta, CreateDetalleDTO, MetodoPago, EstadoVenta, TipoMedida } from '../../types/models';

// ─── Consulta completa con JOIN a cliente ──────────────────────
const SELECT_VENTA_WITH_CLIENT = `
  SELECT
    v.*,
    c.nombre    AS cliente_nombre,
    c.documento AS cliente_documento,
    c.telefono  AS cliente_telefono
  FROM ventas v
  LEFT JOIN clientes c ON v.cliente_id = c.id
`;

// Interfaz estricta para mapear filas de BD de ventas sin usar 'any'
interface VentaDbRow {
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
  readonly cliente_nombre: string | null;
  readonly cliente_documento: string | null;
  readonly cliente_telefono: string | null;
}

interface DetalleDbRow {
  readonly id: number;
  readonly venta_id: number;
  readonly producto_id: number;
  readonly cantidad: number;
  readonly precio_unitario: number;
  readonly subtotal: number;
  readonly producto_nombre: string;
  readonly producto_codigo: string;
  readonly producto_tipo_medida: string;
  readonly abbreviation: string | null; // Mapeo correcto de la abreviación de la unidad
  readonly precio_historico: number | null;
  readonly nombre_historico: string | null;
}

/**
 * Asegura que una cadena de fecha esté en formato ISO-8601 UTC estricto (YYYY-MM-DDT\d{2}:\d{2}:\d{2}.\d{3}Z).
 * Esto garantiza la SARGabilidad y evita Full Table Scans en SQLite al comparar textos directamente
 * sin envolver las columnas indexadas en funciones de fecha nativas de SQLite.
 *
 * @param fechaStr Cadena de fecha recibida.
 * @param esFin Si es verdadero, ajusta al final del día (23:59:59.999Z), de lo contrario al inicio (00:00:00.000Z).
 */
function asegurarISOString(fechaStr: string, esFin = false): string {
  if (!fechaStr) {
    return esFin ? '9999-12-31T23:59:59.999Z' : '0001-01-01T00:00:00.000Z';
  }
  const limpia = fechaStr.trim();

  // Si ya es un ISO completo con Z o zona horaria explícita
  if (limpia.includes('T') && (limpia.endsWith('Z') || limpia.includes('+') || limpia.includes('-'))) {
    return limpia;
  }

  // Normalizar y parsear como fecha local
  const partes = limpia.split(/[\sT]+/);
  const parteFecha = partes[0];

  if (/^\d{4}-\d{2}-\d{2}$/.test(parteFecha)) {
    const dateParts = parteFecha.split('-');
    const year = parseInt(dateParts[0], 10);
    const month = parseInt(dateParts[1], 10) - 1;
    const day = parseInt(dateParts[2], 10);

    let hours = 0;
    let minutes = 0;
    let seconds = 0;
    let ms = 0;

    if (partes[1]) {
      const timeParts = partes[1].split(':');
      hours = parseInt(timeParts[0], 10);
      if (timeParts[1]) {
        minutes = parseInt(timeParts[1], 10);
      }
      if (timeParts[2]) {
        const secParts = timeParts[2].split('.');
        seconds = parseInt(secParts[0], 10);
        if (secParts[1]) {
          let msStr = secParts[1];
          if (msStr.endsWith('Z')) {
            msStr = msStr.slice(0, -1);
          }
          ms = parseInt(msStr.padEnd(3, '0').substring(0, 3), 10);
        }
      }
    } else if (esFin) {
      hours = 23;
      minutes = 59;
      seconds = 59;
      ms = 999;
    }

    const localDate = new Date(year, month, day, hours, minutes, seconds, ms);
    if (!isNaN(localDate.getTime())) {
      return localDate.toISOString();
    }
  }

  // Si no se puede reconocer el patrón, intentar parsear con el Date nativo
  try {
    const objetoFecha = new Date(limpia);
    if (!isNaN(objetoFecha.getTime())) {
      return objetoFecha.toISOString();
    }
  } catch (error) {
    console.error('Error al intentar parsear fecha:', error);
  }

  return limpia;
}

function mapVentaRow(row: VentaDbRow): Venta {
  console.log(`[BD Venta Row] ID: ${row.id}, fecha: "${row.fecha}", fecha_creacion: "${row.fecha_creacion}"`);
  return {
    id: row.id,
    cliente_id: row.cliente_id,
    numero_venta: row.numero_venta,
    fecha: row.fecha,
    subtotal: row.subtotal,
    descuento: row.descuento,
    total: row.total,
    metodo_pago: row.metodo_pago,
    estado: row.estado,
    fecha_creacion: row.fecha_creacion,
    cliente: row.cliente_id
      ? {
          id: row.cliente_id,
          nombre: row.cliente_nombre || '',
          documento: row.cliente_documento,
          telefono: row.cliente_telefono,
          direccion: null,
        }
      : undefined,
  };
}

export const ventaRepository = {
  /**
   * Lista ventas con paginación basada en Cursor (id de la última venta vista)
   * para evitar saltos o duplicados en el listado reactivo.
   */
  async findAll(limit = 50, lastId?: number): Promise<Venta[]> {
    const db = getDatabase();
    let query = SELECT_VENTA_WITH_CLIENT;
    const params: (number | string)[] = [];

    if (lastId !== undefined) {
      query += ' WHERE v.id < ?';
      params.push(lastId);
    }

    query += ' ORDER BY v.id DESC LIMIT ?';
    params.push(limit);

    const rows = await db.getAllAsync<VentaDbRow>(query, params);
    return rows.map(mapVentaRow);
  },

  /** Búsqueda de ventas por comprobante o cliente con paginación */
  async search(queryStr: string, limit = 50, lastId?: number): Promise<Venta[]> {
    const db = getDatabase();
    let query = `
      SELECT
        v.*,
        c.nombre    AS cliente_nombre,
        c.documento AS cliente_documento,
        c.telefono  AS cliente_telefono
      FROM ventas v
      LEFT JOIN clientes c ON v.cliente_id = c.id
      WHERE (v.numero_venta LIKE ? OR c.nombre LIKE ?)
    `;
    const params: (string | number)[] = [`%${queryStr}%`, `%${queryStr}%`];

    if (lastId !== undefined) {
      query += ' AND v.id < ?';
      params.push(lastId);
    }

    query += ' ORDER BY v.id DESC LIMIT ?';
    params.push(limit);

    const rows = await db.getAllAsync<VentaDbRow>(query, params);
    return rows.map(mapVentaRow);
  },

  /** Busca venta por ID de forma asíncrona */
  async findById(id: number): Promise<Venta | null> {
    const db = getDatabase();
    const row = await db.getFirstAsync<VentaDbRow>(
      `${SELECT_VENTA_WITH_CLIENT} WHERE v.id = ?`,
      [id]
    );
    return row ? mapVentaRow(row) : null;
  },

  /** 
   * Ventas en un rango de fechas.
   * Optimización SARGable: Se usa BETWEEN directamente sobre la columna indexada sin envolverla en funciones SQL.
   */
  async findByDateRange(fechaInicio: string, fechaFin: string): Promise<Venta[]> {
    const db = getDatabase();
    const inicioISO = asegurarISOString(fechaInicio, false);
    const finISO = asegurarISOString(fechaFin, true);

    const rows = await db.getAllAsync<VentaDbRow>(
      `${SELECT_VENTA_WITH_CLIENT}
       WHERE v.fecha_creacion BETWEEN ? AND ? AND v.estado = 'completado'
       ORDER BY v.fecha_creacion DESC`,
      [inicioISO, finISO]
    );
    return rows.map(mapVentaRow);
  },

  async findHoy(): Promise<Venta[]> {
    const db = getDatabase();
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');
    const hoyStr = `${anio}-${mes}-${dia}`;
    
    const rows = await db.getAllAsync<VentaDbRow>(
      `${SELECT_VENTA_WITH_CLIENT}
       WHERE (
         CASE 
           WHEN v.fecha_creacion LIKE '%Z' OR v.fecha_creacion LIKE '%T%' THEN date(v.fecha_creacion, 'localtime')
           ELSE date(v.fecha_creacion)
         END
       ) = ?
       ORDER BY v.fecha_creacion DESC`,
      [hoyStr]
    );
    return rows.map(mapVentaRow);
  },

  /**
   * Crea una venta completa de forma atómica y asíncrona:
   * 1. Valida el stock actual de cada producto.
   * 2. Genera el siguiente número secuencial de venta.
   * 3. Inserta la cabecera de la venta incluyendo explícitamente fecha y fecha_creacion en ISO-8601 UTC.
   * 4. Inserta los detalles en lote usando un Prepared Statement.
   * 5. Descuenta el stock correspondiente de cada producto.
   * Ejecutado en el hilo asíncrono nativo con withTransactionAsync.
   */
  async crearCompleta(dto: {
    readonly cliente_id: number | null;
    readonly subtotal: number;
    readonly descuento: number;
    readonly total: number;
    readonly metodo_pago: MetodoPago;
    readonly detalles: readonly CreateDetalleDTO[];
    readonly fecha_creacion?: string;
  }): Promise<Venta> {
    const db = getDatabase();
    let ventaId!: number;

    await db.withTransactionAsync(async () => {
      // 1. Cargar productos en memoria RAM (Map) mediante una única consulta de base de datos
      const idsProductos = Array.from(new Set(dto.detalles.map(d => d.producto_id)));
      if (idsProductos.length === 0) {
        throw new Error('El carrito no contiene productos.');
      }
      
      const marcadoresPosicion = idsProductos.map(() => '?').join(',');
      const consultaProductos = `
        SELECT
          p.*,
          c.name  AS cat_name,
          u.name  AS unit_name,
          u.abbreviation AS unit_abbreviation,
          u.type  AS unit_type
        FROM productos p
        LEFT JOIN categories c ON p.category_id = c.id
        LEFT JOIN measurement_units u ON p.unit_id = u.id
        WHERE p.id IN (${marcadoresPosicion})
      `;
      const filasProductos = await db.getAllAsync<any>(consultaProductos, idsProductos);
      
      const mapaProductos = new Map<number, any>();
      for (const fila of filasProductos) {
        mapaProductos.set(fila.id, fila);
      }

      // Validar stock e integridad en memoria RAM
      for (const detalle of dto.detalles) {
        const producto = mapaProductos.get(detalle.producto_id);
        if (!producto) {
          throw new Error(`Producto con ID ${detalle.producto_id} no encontrado.`);
        }
        if (!producto.activo) {
          throw new Error(`El producto "${producto.nombre}" está inactivo.`);
        }
        if (detalle.cantidad > producto.stock) {
          throw new Error(
            `Stock insuficiente para "${producto.nombre}". Disponible: ${producto.stock}`
          );
        }
      }

      // 2. Generar el siguiente número de venta secuencial de forma atómica dentro de la transacción
      const numeroVenta = await this.generateNumeroVenta(db);

      // Sanitizar campos monetarios en JS
      const subtotalRedondeado = Math.round(dto.subtotal * 100) / 100;
      const descuentoRedondeado = Math.round(dto.descuento * 100) / 100;
      const totalRedondeado = Math.round(dto.total * 100) / 100;
      
      // Fecha en formato estricto ISO-8601 con sufijo UTC 'Z'
      const fechaUTC = dto.fecha_creacion ? asegurarISOString(dto.fecha_creacion) : new Date().toISOString();

      // 3. Crear cabecera aplicando ROUND(?, 2) en SQL e insertando explícitamente fecha y fecha_creacion
      const result = await db.runAsync(
        `INSERT INTO ventas (cliente_id, numero_venta, subtotal, descuento, total, metodo_pago, fecha, fecha_creacion)
         VALUES (?, ?, ROUND(?, 2), ROUND(?, 2), ROUND(?, 2), ?, ?, ?)`,
        [
          dto.cliente_id,
          numeroVenta,
          subtotalRedondeado,
          descuentoRedondeado,
          totalRedondeado,
          dto.metodo_pago,
          fechaUTC,
          fechaUTC,
        ]
      );
      ventaId = result.lastInsertRowId;

      // 4. Inserción en lote de detalles con Prepared Statement usando datos del Map de RAM y ROUND
      const stmtDetalles = await db.prepareAsync(
        `INSERT INTO detalle_venta 
            (venta_id, producto_id, cantidad, precio_unitario, subtotal, precio_historico, nombre_historico) 
         VALUES (?, ?, ?, ROUND(?, 2), ROUND(?, 2), ROUND(?, 2), ?)`
      );
      try {
        for (const d of dto.detalles) {
          const prodInfo = mapaProductos.get(d.producto_id);
          const precioHistorico = prodInfo ? prodInfo.precio : d.precio_unitario;
          const nombreHistorico = prodInfo ? prodInfo.nombre : '';

          const qtyRounded = Math.round(d.cantidad * 100) / 100;
          const priceRounded = Math.round(d.precio_unitario * 100) / 100;
          const subtotalRounded = Math.round(d.subtotal * 100) / 100;
          const histPriceRounded = Math.round(precioHistorico * 100) / 100;

          await stmtDetalles.executeAsync([
            ventaId,
            d.producto_id,
            qtyRounded,
            priceRounded,
            subtotalRounded,
            histPriceRounded,
            nombreHistorico
          ]);
        }
      } finally {
        await stmtDetalles.finalizeAsync();
      }

      // 5. Descontar stock directamente con sentencia aritmética atómica y fecha UTC inyectada
      const stmtStock = await db.prepareAsync(
        "UPDATE productos SET stock = ROUND(MAX(0, stock - ?), 2), fecha_actualizacion = ? WHERE id = ?"
      );
      try {
        for (const d of dto.detalles) {
          const qtyRounded = Math.round(d.cantidad * 100) / 100;
          await stmtStock.executeAsync([qtyRounded, fechaUTC, d.producto_id]);
        }
      } finally {
        await stmtStock.finalizeAsync();
      }
    });

    const creada = await this.findById(ventaId);
    if (!creada) {
      throw new Error('Error crítico: no se pudo verificar la creación de la venta.');
    }
    return creada;
  },

  /** 
   * Anula una venta de forma atómica y asíncrona restaurando el inventario.
   * Optimización Senior: Restauración directa y atómica en SQLite para evitar colisiones de concurrencia.
   */
  async anularCompleta(id: number): Promise<void> {
    const db = getDatabase();
    const venta = await this.findById(id);
    if (!venta) throw new Error('Venta no encontrada.');
    if (venta.estado === 'anulado') throw new Error('La venta ya estaba anulada.');

    // Validar límite de 24 horas para anulación
    const fechaVenta = new Date(venta.fecha_creacion.replace(' ', 'T'));
    const ahora = new Date();
    const diferenciaMs = ahora.getTime() - fechaVenta.getTime();
    const diferenciaHoras = diferenciaMs / (1000 * 60 * 60);
    if (diferenciaHoras > 24) {
      throw new Error('No se puede anular la venta: ya transcurrieron las 24 horas permitidas.');
    }

    const detalles = await detalleVentaRepository.findByVentaId(id);

    await db.withTransactionAsync(async () => {
      // 1. Cambiar estado a anulado
      const result = await db.runAsync(
        `UPDATE ventas SET estado = 'anulado' WHERE id = ? AND estado = 'completado'`,
        [id]
      );

      if (result.changes === 0) {
        throw new Error('No se pudo anular la venta o ya se encuentra anulada.');
      }

      // 2. Restaurar stock atómicamente en SQLite evitando Full Table Scans y cálculos inexactos en RAM
      const stmtRestaurarStock = await db.prepareAsync(
        "UPDATE productos SET stock = ROUND(stock + ?, 2) WHERE id = ?;"
      );
      try {
        for (const d of detalles) {
          await stmtRestaurarStock.executeAsync([d.cantidad, d.producto_id]);
        }
      } finally {
        await stmtRestaurarStock.finalizeAsync();
      }
    });
  },

  /** Genera el siguiente número de venta (TV-001) asíncronamente con bloqueo atómico */
  async generateNumeroVenta(dbInstance?: ReturnType<typeof getDatabase>): Promise<string> {
    const db = dbInstance || getDatabase();
    const row = await db.getFirstAsync<{ readonly max_id: number | null }>(
      'SELECT COALESCE(MAX(id), 0) as max_id FROM ventas'
    );
    const next = (row?.max_id ?? 0) + 1;
    return `TV-${String(next).padStart(3, '0')}`;
  },

  // ──────────────────── Resumen / estadísticas asíncronas ────────────────

  async getResumenHoy(): Promise<{ readonly totalVentas: number; readonly montoTotal: number; readonly ticketPromedio: number }> {
    const db = getDatabase();
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');
    const hoyStr = `${anio}-${mes}-${dia}`;

    const row = await db.getFirstAsync<{
      readonly totalVentas: number;
      readonly montoTotal: number;
    }>(
      `SELECT
         COUNT(*)          AS totalVentas,
         ROUND(COALESCE(SUM(total), 0), 2) AS montoTotal
       FROM ventas
       WHERE (
         CASE 
           WHEN fecha_creacion LIKE '%Z' OR fecha_creacion LIKE '%T%' THEN date(fecha_creacion, 'localtime')
           ELSE date(fecha_creacion)
         END
       ) = ? AND estado = 'completado'`,
      [hoyStr]
    );

    const totalVentas = row?.totalVentas ?? 0;
    const montoTotal = Math.round((row?.montoTotal ?? 0) * 100) / 100;

    return {
      totalVentas,
      montoTotal,
      ticketPromedio: totalVentas > 0 ? Math.round((montoTotal / totalVentas) * 100) / 100 : 0,
    };
  },

  /** 
   * Ventas agrupadas por día (últimos N días).
   * Optimización SARGable: Filtro en WHERE directo sobre fecha_creacion.
   */
  async getVentasPorDia(dias = 7): Promise<{ readonly fecha: string; readonly total: number; readonly cantidad: number }[]> {
    const db = getDatabase();
    const diasSanitizado = Number(dias);
    const hoy = new Date();
    const fechaLimite = new Date(hoy.setDate(hoy.getDate() - diasSanitizado));
    fechaLimite.setHours(0, 0, 0, 0);
    const limiteStr = fechaLimite.toISOString();

    return db.getAllAsync<{ readonly fecha: string; readonly total: number; readonly cantidad: number }>(
      `SELECT
         CASE 
           WHEN fecha_creacion LIKE '%Z' OR fecha_creacion LIKE '%T%' THEN date(fecha_creacion, 'localtime')
           ELSE date(fecha_creacion)
         END AS fecha,
         ROUND(SUM(total), 2)  AS total,
         COUNT(*)    AS cantidad
       FROM ventas
       WHERE fecha_creacion >= ? AND estado = 'completado'
       GROUP BY fecha
       ORDER BY fecha ASC`,
      [limiteStr]
    );
  },

  /** Ventas agrupadas por método de pago */
  async getVentasPorMetodoPago(): Promise<{ readonly metodo_pago: MetodoPago; readonly total: number; readonly cantidad: number }[]> {
    const db = getDatabase();
    return db.getAllAsync<{ readonly metodo_pago: MetodoPago; readonly total: number; readonly cantidad: number }>(
      `SELECT
         metodo_pago,
         COALESCE(SUM(total), 0) AS total,
         COUNT(*)                AS cantidad
       FROM ventas
       WHERE estado = 'completado'
       GROUP BY metodo_pago`
    );
  },

  /** Ranking de clientes que más han gastado */
  async getRankingClientes(limit = 5): Promise<{ readonly nombre: string; readonly total_gastado: number; readonly total_compras: number }[]> {
    const db = getDatabase();
    return db.getAllAsync<{ readonly nombre: string; readonly total_gastado: number; readonly total_compras: number }>(
      `SELECT
         c.nombre,
         COALESCE(SUM(v.total), 0) AS total_gastado,
         COUNT(v.id)               AS total_compras
       FROM ventas v
       JOIN clientes c ON v.cliente_id = c.id
       WHERE v.estado = 'completado'
       GROUP BY v.cliente_id
       ORDER BY total_gastado DESC
       LIMIT ?`,
      [limit]
    );
  },

  /** 
   * Resumen de ventas en un rango de fechas.
   * Optimización SARGable: Se usa BETWEEN sin funciones en la columna.
   */
  async getResumenRango(fechaInicio: string, fechaFin: string): Promise<{ readonly totalVentas: number; readonly montoTotal: number; readonly ticketPromedio: number }> {
    const db = getDatabase();
    const inicioISO = asegurarISOString(fechaInicio, false);
    const finISO = asegurarISOString(fechaFin, true);

    const row = await db.getFirstAsync<{
      readonly totalVentas: number;
      readonly montoTotal: number;
    }>(
      `SELECT
         COUNT(*)          AS totalVentas,
         COALESCE(SUM(total), 0) AS montoTotal
       FROM ventas
       WHERE fecha_creacion BETWEEN ? AND ? AND estado = 'completado'`,
      [inicioISO, finISO]
    );

    const totalVentas = row?.totalVentas ?? 0;
    const montoTotal = row?.montoTotal ?? 0;

    return {
      totalVentas,
      montoTotal,
      ticketPromedio: totalVentas > 0 ? montoTotal / totalVentas : 0,
    };
  },

  /** 
   * Ventas agrupadas por día en un rango de fechas.
   * Optimización SARGable.
   */
  async getVentasPorDiaRango(fechaInicio: string, fechaFin: string): Promise<{ readonly fecha: string; readonly total: number; readonly cantidad: number }[]> {
    const db = getDatabase();
    const inicioISO = asegurarISOString(fechaInicio, false);
    const finISO = asegurarISOString(fechaFin, true);

    return db.getAllAsync<{ readonly fecha: string; readonly total: number; readonly cantidad: number }>(
      `SELECT
         CASE 
           WHEN fecha_creacion LIKE '%Z' OR fecha_creacion LIKE '%T%' THEN date(fecha_creacion, 'localtime')
           ELSE date(fecha_creacion)
         END AS fecha,
         ROUND(SUM(total), 2)  AS total,
         COUNT(*)    AS cantidad
       FROM ventas
       WHERE fecha_creacion BETWEEN ? AND ? AND estado = 'completado'
       GROUP BY fecha
       ORDER BY fecha ASC`,
      [inicioISO, finISO]
    );
  },

  /** 
   * Ventas agrupadas por método de pago en un rango de fechas.
   * Optimización SARGable.
   */
  async getVentasPorMetodoPagoRango(fechaInicio: string, fechaFin: string): Promise<{ readonly metodo_pago: MetodoPago; readonly total: number; readonly cantidad: number }[]> {
    const db = getDatabase();
    const inicioISO = asegurarISOString(fechaInicio, false);
    const finISO = asegurarISOString(fechaFin, true);

    return db.getAllAsync<{ readonly metodo_pago: MetodoPago; readonly total: number; readonly cantidad: number }>(
      `SELECT
         metodo_pago,
         COALESCE(SUM(total), 0) AS total,
         COUNT(*)                AS cantidad
       FROM ventas
       WHERE fecha_creacion BETWEEN ? AND ? AND estado = 'completado'
       GROUP BY metodo_pago`,
      [inicioISO, finISO]
    );
  },

  /** 
   * Ranking de clientes en un rango de fechas.
   * Optimización SARGable.
   */
  async getRankingClientesRango(fechaInicio: string, fechaFin: string, limit = 5): Promise<{ readonly nombre: string; readonly total_gastado: number; readonly total_compras: number }[]> {
    const db = getDatabase();
    const inicioISO = asegurarISOString(fechaInicio, false);
    const finISO = asegurarISOString(fechaFin, true);

    return db.getAllAsync<{ readonly nombre: string; readonly total_gastado: number; readonly total_compras: number }>(
      `SELECT
         c.nombre,
         COALESCE(SUM(v.total), 0) AS total_gastado,
         COUNT(v.id)               AS total_compras
       FROM ventas v
       JOIN clientes c ON v.cliente_id = c.id
       WHERE v.fecha_creacion BETWEEN ? AND ? AND v.estado = 'completado'
       GROUP BY v.cliente_id
       ORDER BY total_gastado DESC
       LIMIT ?`,
      [inicioISO, finISO, limit]
    );
  },
};

// ─────────────────────────────────────────────────────────────
//  DETALLE DE VENTA ASÍNCRONO
// ─────────────────────────────────────────────────────────────

export const detalleVentaRepository = {
  /** Obtiene todos los detalles de una venta con info del producto */
  async findByVentaId(ventaId: number): Promise<DetalleVenta[]> {
    const db = getDatabase();
    const rows = await db.getAllAsync<DetalleDbRow & { readonly unit_type: string | null }>(
      `SELECT
         dv.*,
         COALESCE(dv.nombre_historico, p.nombre, '') AS producto_nombre,
         COALESCE(p.codigo, '')                      AS producto_codigo,
         u.abbreviation,
         u.type                                       AS unit_type
       FROM detalle_venta dv
       LEFT JOIN productos p ON dv.producto_id = p.id
       LEFT JOIN measurement_units u ON p.unit_id = u.id
       WHERE dv.venta_id = ?`,
      [ventaId]
    );

    const unitTypeToTipoMedida = (type: string | null): TipoMedida => {
      if (type === 'masa') return 'peso';
      if (type === 'volumen') return 'volumen';
      return 'unidad';
    };

    return rows.map((row) => ({
      id: row.id,
      venta_id: row.venta_id,
      producto_id: row.producto_id,
      cantidad: Math.round(row.cantidad * 100) / 100,
      precio_unitario: Math.round(row.precio_unitario * 100) / 100,
      subtotal: Math.round(row.subtotal * 100) / 100,
      producto: {
        id: row.producto_id,
        category_id: null,
        unit_id: null,
        codigo: row.producto_codigo,
        nombre: row.producto_nombre,
        precio: Math.round((row.precio_historico ?? row.precio_unitario) * 100) / 100,
        stock: 0,
        tipo_medida: unitTypeToTipoMedida(row.unit_type),
        activo: 1,
        fecha_creacion: '',
        fecha_actualizacion: '',
        unidad: row.abbreviation ? {
          id: 0,
          name: '',
          abbreviation: row.abbreviation,
          type: row.unit_type as 'masa' | 'volumen' | 'unidad' || 'unidad',
        } : undefined,
      },
    }));
  },

  /** 
   * Producto más vendido en un rango de fechas.
   * Optimización SARGable.
   */
  async getProductoMasVendido(fechaInicio: string, fechaFin: string): Promise<string | null> {
    const db = getDatabase();
    const inicioISO = asegurarISOString(fechaInicio, false);
    const finISO = asegurarISOString(fechaFin, true);

    const row = await db.getFirstAsync<{ readonly nombre: string }>(
      `SELECT p.nombre, SUM(dv.cantidad) AS total_vendido
       FROM detalle_venta dv
       JOIN productos p ON dv.producto_id = p.id
       JOIN ventas v ON dv.venta_id = v.id
       WHERE v.fecha_creacion BETWEEN ? AND ? AND v.estado = 'completado'
       GROUP BY dv.producto_id
       ORDER BY total_vendido DESC
       LIMIT 1`,
      [inicioISO, finISO]
    );
    return row?.nombre ?? null;
  },

  /** Ranking de los top productos más vendidos */
  async getTopProductos(limit = 5): Promise<{ readonly nombre: string; readonly total_vendido: number; readonly total_recaudado: number; readonly producto_tipo_medida?: string; readonly unidad_abbreviation?: string }[]> {
    const db = getDatabase();
    const rows = await db.getAllAsync<{
      readonly nombre: string;
      readonly total_vendido: number;
      readonly total_recaudado: number;
      readonly unit_type: string | null;
      readonly abbreviation: string | null;
    }>(
      `SELECT
         p.nombre,
         COALESCE(SUM(dv.cantidad), 0) AS total_vendido,
         ROUND(COALESCE(SUM(dv.subtotal), 0), 2) AS total_recaudado,
         u.type AS unit_type,
         u.abbreviation
       FROM detalle_venta dv
       JOIN productos p ON dv.producto_id = p.id
       LEFT JOIN measurement_units u ON p.unit_id = u.id
       JOIN ventas v ON dv.venta_id = v.id
       WHERE v.estado = 'completado'
       GROUP BY dv.producto_id
       ORDER BY total_vendido DESC
       LIMIT ?`,
      [limit]
    );

    const unitTypeToTipoMedida = (type: string | null): TipoMedida => {
      if (type === 'masa') return 'peso';
      if (type === 'volumen') return 'volumen';
      return 'unidad';
    };

    return rows.map((row) => ({
      nombre: row.nombre,
      total_vendido: Math.round(row.total_vendido * 100) / 100,
      total_recaudado: Math.round(row.total_recaudado * 100) / 100,
      producto_tipo_medida: unitTypeToTipoMedida(row.unit_type),
      unidad_abbreviation: row.abbreviation || undefined,
    }));
  },

  /** Ventas acumuladas agrupadas por categoría */
  async getVentasPorCategoria(): Promise<{ readonly categoria: string; readonly total: number }[]> {
    const db = getDatabase();
    return db.getAllAsync<{ readonly categoria: string; readonly total: number }>(
      `SELECT
         c.name AS categoria,
         COALESCE(SUM(dv.subtotal), 0) AS total
       FROM detalle_venta dv
       JOIN productos p ON dv.producto_id = p.id
       JOIN categories c ON p.category_id = c.id
       JOIN ventas v ON dv.venta_id = v.id
       WHERE v.estado = 'completado'
       GROUP BY p.category_id
       ORDER BY total DESC`
    );
  },

  /** 
   * Ranking de los top productos más vendidos en un rango de fechas.
   * Optimización SARGable.
   */
  async getTopProductosRango(fechaInicio: string, fechaFin: string, limit = 5): Promise<{ readonly nombre: string; readonly total_vendido: number; readonly total_recaudado: number; readonly producto_tipo_medida?: string; readonly unidad_abbreviation?: string }[]> {
    const db = getDatabase();
    const inicioISO = asegurarISOString(fechaInicio, false);
    const finISO = asegurarISOString(fechaFin, true);

    const rows = await db.getAllAsync<{
      readonly nombre: string;
      readonly total_vendido: number;
      readonly total_recaudado: number;
      readonly unit_type: string | null;
      readonly abbreviation: string | null;
    }>(
      `SELECT
         p.nombre,
         COALESCE(SUM(dv.cantidad), 0) AS total_vendido,
         ROUND(COALESCE(SUM(dv.subtotal), 0), 2) AS total_recaudado,
         u.type AS unit_type,
         u.abbreviation
       FROM detalle_venta dv
       JOIN productos p ON dv.producto_id = p.id
       LEFT JOIN measurement_units u ON p.unit_id = u.id
       JOIN ventas v ON dv.venta_id = v.id
       WHERE v.fecha_creacion BETWEEN ? AND ? AND v.estado = 'completado'
       GROUP BY dv.producto_id
       ORDER BY total_vendido DESC
       LIMIT ?`,
      [inicioISO, finISO, limit]
    );

    const unitTypeToTipoMedida = (type: string | null): TipoMedida => {
      if (type === 'masa') return 'peso';
      if (type === 'volumen') return 'volumen';
      return 'unidad';
    };

    return rows.map((row) => ({
      nombre: row.nombre,
      total_vendido: Math.round(row.total_vendido * 100) / 100,
      total_recaudado: Math.round(row.total_recaudado * 100) / 100,
      producto_tipo_medida: unitTypeToTipoMedida(row.unit_type),
      unidad_abbreviation: row.abbreviation || undefined,
    }));
  },

  /** 
   * Ventas agrupadas por categoría en un rango de fechas.
   * Optimización SARGable.
   */
  async getVentasPorCategoriaRango(fechaInicio: string, fechaFin: string): Promise<{ readonly categoria: string; readonly total: number }[]> {
    const db = getDatabase();
    const inicioISO = asegurarISOString(fechaInicio, false);
    const finISO = asegurarISOString(fechaFin, true);

    return db.getAllAsync<{ readonly categoria: string; readonly total: number }>(
      `SELECT
         c.name AS categoria,
         COALESCE(SUM(dv.subtotal), 0) AS total
       FROM detalle_venta dv
       JOIN productos p ON dv.producto_id = p.id
       JOIN categories c ON p.category_id = c.id
       JOIN ventas v ON dv.venta_id = v.id
       WHERE v.fecha_creacion BETWEEN ? AND ? AND v.estado = 'completado'
       GROUP BY p.category_id
       ORDER BY total DESC`,
      [inicioISO, finISO]
    );
  },
};
