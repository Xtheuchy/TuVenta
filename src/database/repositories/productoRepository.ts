import type {
  CreateProductoDTO,
  Producto,
  TipoMedida,
  UpdateProductoDTO,
} from '../../types/models';
import { getDatabase } from '../index';

// ─── Query con joins para traer categoria y unidad ───────────
const SELECT_WITH_JOINS = `
  SELECT
    p.*,
    c.name  AS cat_name,
    u.name  AS unit_name,
    u.abbreviation AS unit_abbreviation,
    u.type  AS unit_type
  FROM productos p
  LEFT JOIN categories c ON p.category_id = c.id
  LEFT JOIN measurement_units u ON p.unit_id = u.id
`;

interface ProductoDbRow {
  readonly id: number;
  readonly category_id: number | null;
  readonly unit_id: number | null;
  readonly codigo: string;
  readonly nombre: string;
  readonly precio: number;
  readonly stock: number;
  readonly tipo_medida: TipoMedida;
  readonly activo: number;
  readonly favorito: number;
  readonly fecha_creacion: string;
  readonly fecha_actualizacion: string;
  readonly cat_name: string | null;
  readonly unit_name: string | null;
  readonly unit_abbreviation: string | null;
  readonly unit_type: string | null;
}

/** Deduce el tipo_medida correspondiente según el unit_type de measurement_units */
const unitTypeToTipoMedida = (type: string | null): TipoMedida => {
  if (type === 'masa') return 'peso';
  if (type === 'volumen') return 'volumen';
  return 'unidad';
};

/** Mapea fila raw de la BD a la entidad Producto */
function mapRow(row: ProductoDbRow): Producto {
  return {
    id: row.id,
    category_id: row.category_id,
    unit_id: row.unit_id,
    codigo: row.codigo,
    nombre: row.nombre,
    precio: Math.round(row.precio * 100) / 100, // Redondeo monetario inmediato al leer
    stock: row.stock,
    tipo_medida: unitTypeToTipoMedida(row.unit_type), // Resuelto dinámicamente mediante el LEFT JOIN
    activo: row.activo,
    favorito: row.favorito ?? 0,
    fecha_creacion: row.fecha_creacion,
    fecha_actualizacion: row.fecha_actualizacion,
    categoria: row.category_id && row.cat_name
      ? { id: row.category_id, name: row.cat_name }
      : undefined,
    unidad: row.unit_id && row.unit_name && row.unit_abbreviation && row.unit_type
      ? {
        id: row.unit_id,
        name: row.unit_name,
        abbreviation: row.unit_abbreviation,
        type: row.unit_type as 'masa' | 'volumen' | 'unidad',
      }
      : undefined,
  };
}

/** Deduce el tipo_medida correspondiente según el unit_id en la tabla measurement_units */
async function obtenerTipoMedida(db: ReturnType<typeof getDatabase>, unitId: number | null | undefined): Promise<TipoMedida> {
  if (!unitId) return 'unidad';
  const row = await db.getFirstAsync<{ type: string }>(
    'SELECT type FROM measurement_units WHERE id = ?',
    [unitId]
  );
  if (!row) return 'unidad';
  if (row.type === 'masa') return 'peso';
  if (row.type === 'volumen') return 'volumen';
  return 'unidad';
}

/** Obtiene el unit_id por defecto para un tipo de medida dado */
async function resolverUnitIdPorDefecto(db: ReturnType<typeof getDatabase>, tipo: TipoMedida | undefined): Promise<number | null> {
  const mapping: Record<string, string> = { peso: 'kg', volumen: 'L', unidad: 'und' };
  const abbr = mapping[tipo || 'unidad'] || 'und';
  const row = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM measurement_units WHERE abbreviation = ?',
    [abbr]
  );
  return row?.id ?? null;
}

export const productoRepository = {
  /**
   * Lista productos activos de forma asíncrona con paginación basada en Cursor (lastId)
   * para evitar saltos o registros duplicados si ocurren inserciones simultáneas.
   */
  async findAll(soloActivos = true, limit = 10, lastId?: number): Promise<Producto[]> {
    const db = getDatabase();
    let where = soloActivos ? 'WHERE p.activo = 1' : '';
    const params: (number | string)[] = [];

    if (lastId !== undefined) {
      where = where ? `${where} AND p.id < ?` : 'WHERE p.id < ?';
      params.push(lastId);
    }

    const query = `${SELECT_WITH_JOINS} ${where} ORDER BY p.id DESC LIMIT ?`;
    params.push(limit);

    const rows = await db.getAllAsync<ProductoDbRow>(query, params);
    return rows.map(mapRow);
  },

  /**
   * Obtiene la cantidad total de productos de forma asíncrona, con soporte opcional para filtrar activos/búsqueda.
   */
  async count(soloActivos = true, queryStr = ''): Promise<number> {
    const db = getDatabase();
    let where = soloActivos ? 'WHERE p.activo = 1' : '';
    const params: string[] = [];

    if (queryStr.trim()) {
      const term = `%${queryStr.trim()}%`;
      where = where
        ? `${where} AND (p.nombre LIKE ? OR p.codigo LIKE ?)`
        : 'WHERE (p.nombre LIKE ? OR p.codigo LIKE ?)';
      params.push(term, term);
    }

    const query = `
      SELECT COUNT(*) as total
      FROM productos p
      ${where}
    `;
    const result = await db.getFirstAsync<{ total: number }>(query, params);
    return result?.total ?? 0;
  },

  /** Busca producto por ID asíncronamente */
  async findById(id: number): Promise<Producto | null> {
    const db = getDatabase();
    const row = await db.getFirstAsync<ProductoDbRow>(
      `${SELECT_WITH_JOINS} WHERE p.id = ?`,
      [id]
    );
    return row ? mapRow(row) : null;
  },

  /** Busca producto por código único asíncronamente */
  async findByCodigo(codigo: string): Promise<Producto | null> {
    const db = getDatabase();
    const row = await db.getFirstAsync<ProductoDbRow>(
      `${SELECT_WITH_JOINS} WHERE p.codigo = ?`,
      [codigo]
    );
    return row ? mapRow(row) : null;
  },

  /** Búsqueda de texto libre por nombre o código con cursor de paginación */
  async search(queryStr: string, limit = 10, lastId?: number, soloActivos = true): Promise<Producto[]> {
    const db = getDatabase();
    const cleanQuery = queryStr.trim();
    if (!cleanQuery) {
      return this.findAll(soloActivos, limit, lastId);
    }

    const term = `%${cleanQuery}%`;
    const where = soloActivos 
      ? 'p.activo = 1 AND (p.nombre LIKE ? OR p.codigo LIKE ?)' 
      : '(p.nombre LIKE ? OR p.codigo LIKE ?)';

    // Traemos un conjunto razonable (máx 300) para ordenar por relevancia en memoria
    const query = `${SELECT_WITH_JOINS} WHERE ${where} ORDER BY p.id DESC LIMIT 300`;
    const rows = await db.getAllAsync<ProductoDbRow>(query, [term, term]);
    const todosLosProductos = rows.map(mapRow);

    // Función de puntuación de relevancia:
    // 3: Coincidencia exacta (nombre o código)
    // 2: Comienza con el término de búsqueda (nombre o código)
    // 1: Contiene el término de búsqueda (subcadena)
    const qLower = cleanQuery.toLowerCase();
    const obtenerPuntaje = (p: Producto) => {
      const nombreLower = p.nombre.toLowerCase();
      const codigoLower = p.codigo.toLowerCase();
      if (nombreLower === qLower || codigoLower === qLower) {
        return 3;
      }
      if (nombreLower.startsWith(qLower) || codigoLower.startsWith(qLower)) {
        return 2;
      }
      return 1;
    };

    // Ordenar por: 1. Puntaje descendente, 2. ID descendente (más nuevos primero)
    todosLosProductos.sort((a, b) => {
      const scoreA = obtenerPuntaje(a);
      const scoreB = obtenerPuntaje(b);
      if (scoreA !== scoreB) {
        return scoreB - scoreA;
      }
      return b.id - a.id;
    });

    // Paginación basada en cursor sobre la lista ordenada
    if (lastId !== undefined) {
      const index = todosLosProductos.findIndex(p => p.id === lastId);
      if (index !== -1) {
        return todosLosProductos.slice(index + 1, index + 1 + limit);
      }
      return [];
    }

    return todosLosProductos.slice(0, limit);
  },

  /** Productos con stock bajo (menor o igual a 5) */
  async findBajoStock(): Promise<Producto[]> {
    const db = getDatabase();
    const rows = await db.getAllAsync<ProductoDbRow>(
      `${SELECT_WITH_JOINS} WHERE p.activo = 1 AND p.stock <= 5 ORDER BY p.stock ASC`
    );
    return rows.map(mapRow);
  },

  /** Búsqueda de productos marcados como favoritos */
  async findFavoritos(limit = 10): Promise<Producto[]> {
    const db = getDatabase();
    const rows = await db.getAllAsync<ProductoDbRow>(
      `${SELECT_WITH_JOINS} WHERE p.favorito = 1 AND p.activo = 1 ORDER BY p.nombre ASC LIMIT ?`,
      [limit]
    );
    return rows.map(mapRow);
  },

  /** Crea un nuevo producto asíncronamente */
  async create(data: Omit<CreateProductoDTO, 'tipo_medida'> & { tipo_medida?: TipoMedida }): Promise<Producto> {
    const db = getDatabase();
    let unitId = data.unit_id;
    if (!unitId) {
      unitId = await resolverUnitIdPorDefecto(db, data.tipo_medida);
    }
    const tipoMedidaDeducido = await obtenerTipoMedida(db, unitId);
    const fechaUTC = new Date().toISOString();
    const precioRedondeado = Math.round(data.precio * 100) / 100;

    const result = await db.runAsync(
      `INSERT INTO productos
         (category_id, unit_id, codigo, nombre, precio, stock,
          tipo_medida, activo, favorito, fecha_creacion, fecha_actualizacion)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.category_id,
        unitId,
        data.codigo,
        data.nombre,
        precioRedondeado,
        data.stock,
        tipoMedidaDeducido,
        data.activo ?? 1,
        data.favorito ?? 0,
        fechaUTC,
        fechaUTC,
      ]
    );
    const creado = await this.findById(result.lastInsertRowId);
    if (!creado) throw new Error('Error al confirmar la creación del producto.');
    return creado;
  },

  /** Actualiza un producto existente de forma asíncrona */
  async update(id: number, data: Omit<UpdateProductoDTO, 'tipo_medida'> & { tipo_medida?: TipoMedida }): Promise<Producto | null> {
    const db = getDatabase();
    
    let unitId = data.unit_id;
    if (data.unit_id !== undefined && !data.unit_id) {
      const actual = await this.findById(id);
      const tipo = data.tipo_medida || actual?.tipo_medida || 'unidad';
      unitId = await resolverUnitIdPorDefecto(db, tipo);
    }

    const fields: string[] = [];
    const values: (string | number | null)[] = [];

    const updatable: (keyof CreateProductoDTO)[] = [
      'category_id', 'codigo', 'nombre', 'precio',
      'stock', 'activo', 'favorito',
    ];

    for (const key of updatable) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        let val = data[key];
        if (key === 'precio' && typeof val === 'number') {
          val = Math.round(val * 100) / 100;
        }
        values.push(val as string | number | null);
      }
    }

    if (data.unit_id !== undefined || (data.tipo_medida !== undefined && !data.unit_id)) {
      if (unitId === undefined && data.tipo_medida !== undefined) {
        unitId = await resolverUnitIdPorDefecto(db, data.tipo_medida);
      }
      fields.push('unit_id = ?');
      values.push(unitId ?? null);
      
      const tipoMedidaDeducido = await obtenerTipoMedida(db, unitId);
      fields.push('tipo_medida = ?');
      values.push(tipoMedidaDeducido);
    }

    if (fields.length === 0) return this.findById(id);

    const fechaUTC = new Date().toISOString();
    fields.push('fecha_actualizacion = ?');
    values.push(fechaUTC);
    values.push(id);

    await db.runAsync(
      `UPDATE productos SET ${fields.join(', ')} WHERE id = ?`,
      values as (string | number | null)[]
    );
    return this.findById(id);
  },

  /** Actualiza el stock directamente asíncronamente */
  async updateStock(id: number, nuevoStock: number): Promise<void> {
    const db = getDatabase();
    const fechaUTC = new Date().toISOString();
    await db.runAsync(
      `UPDATE productos SET stock = ?, fecha_actualizacion = ? WHERE id = ?`,
      [nuevoStock, fechaUTC, id]
    );
  },

  /** Desactiva un producto (soft delete) asíncronamente */
  async deactivate(id: number): Promise<boolean> {
    const db = getDatabase();
    const fechaUTC = new Date().toISOString();
    const result = await db.runAsync(
      `UPDATE productos SET activo = 0, fecha_actualizacion = ? WHERE id = ?`,
      [fechaUTC, id]
    );
    return result.changes > 0;
  },

  /** Elimina un producto. Si tiene ventas registradas realiza un borrado lógico (soft-delete), de lo contrario realiza un borrado físico. */
  async delete(id: number): Promise<void> {
    const db = getDatabase();
    const tieneVentas = await this.hasSales(id);

    if (tieneVentas) {
      // Borrado lógico si ya existen ventas asociadas
      const fechaUTC = new Date().toISOString();
      await db.runAsync(
        `UPDATE productos 
         SET activo = 0, 
             fecha_actualizacion = ? 
         WHERE id = ?`,
        [fechaUTC, id]
      );
    } else {
      // Borrado físico seguro si no tiene ventas asociadas
      await db.runAsync('DELETE FROM productos WHERE id = ?', [id]);
    }
  },

  /** Verifica si el producto tiene ventas asociadas asíncronamente */
  async hasSales(id: number): Promise<boolean> {
    const db = getDatabase();
    const row = await db.getFirstAsync<{ readonly count: number }>(
      'SELECT COUNT(*) as count FROM detalle_venta WHERE producto_id = ?',
      [id]
    );
    return (row?.count ?? 0) > 0;
  },

  /** Genera el siguiente código de producto (P-001, P-002, ...) asíncronamente */
  async generateCodigo(): Promise<string> {
    const db = getDatabase();
    const row = await db.getFirstAsync<{ readonly max_id: number | null }>(
      'SELECT MAX(id) as max_id FROM productos'
    );
    const next = (row?.max_id ?? 0) + 1;
    return `P-${String(next).padStart(3, '0')}`;
  },
};
