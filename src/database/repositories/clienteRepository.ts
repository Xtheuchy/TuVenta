import { getDatabase } from '../index';
import type { Cliente, CreateClienteDTO, UpdateClienteDTO } from '../../types/models';
import { DeviceEventEmitter } from 'react-native';

export const clienteRepository = {
  /**
   * Lista clientes con paginación basada en Cursor (lastId) asíncronamente
   * para mitigar colisiones y saltos en la UI.
   */
  async findAll(limit = 10, lastId?: number): Promise<Cliente[]> {
    const db = getDatabase();
    let query = 'SELECT * FROM clientes';
    const params: (number | string)[] = [];

    if (lastId !== undefined && lastId !== 0) {
      query += ' WHERE id < ?';
      params.push(lastId);
    }

    query += ' ORDER BY id DESC LIMIT ?';
    params.push(limit);

    try {
      const res = await db.getAllAsync<Cliente>(query, params);
      console.log('[clienteRepository.findAll] Query:', query, 'Params:', params, 'Results Count:', res.length);
      return res;
    } catch (err) {
      console.error('[clienteRepository.findAll] Error executing query:', query, 'Params:', params, 'Err:', err);
      throw err;
    }
  },

  /** Obtiene la cantidad total de clientes de forma asíncrona, con soporte opcional para filtrar por búsqueda. */
  async count(queryStr = ''): Promise<number> {
    const db = getDatabase();
    let query = 'SELECT COUNT(*) as total FROM clientes';
    const params: string[] = [];

    if (queryStr.trim()) {
      const term = `%${queryStr.trim()}%`;
      query += ' WHERE (nombre LIKE ? OR documento LIKE ? OR telefono LIKE ?)';
      params.push(term, term, term);
    }

    try {
      const result = await db.getFirstAsync<{ total: number }>(query, params);
      const total = result?.total ?? 0;
      console.log('[clienteRepository.count] Query:', query, 'Params:', params, 'Total:', total);
      return total;
    } catch (err) {
      console.error('[clienteRepository.count] Error:', err);
      throw err;
    }
  },

  /** Busca cliente por ID asíncronamente */
  async findById(id: number): Promise<Cliente | null> {
    const db = getDatabase();
    try {
      const row = await db.getFirstAsync<Cliente>(
        'SELECT * FROM clientes WHERE id = ?',
        [id]
      );
      return row ?? null;
    } catch (err) {
      console.error('[clienteRepository.findById] Error ID:', id, err);
      throw err;
    }
  },

  /** Búsqueda por nombre, documento o teléfono con ordenación por relevancia en memoria, insensible a mayúsculas y acentos */
  async search(queryStr: string, limit = 10, lastId?: number): Promise<Cliente[]> {
    const db = getDatabase();
    const cleanQuery = queryStr.trim();
    if (!cleanQuery) {
      return this.findAll(limit, lastId);
    }

    const qLower = cleanQuery.toLowerCase();
    const removeAccents = (str: string) => str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const qNormalized = removeAccents(qLower);

    try {
      // Traemos los últimos 1000 clientes para buscar y ordenar por relevancia en memoria.
      // Esto nos permite soportar búsquedas insensibles a acentos y diacríticos de forma ultra veloz en JS,
      // resolviendo las carencias del operador LIKE de SQLite nativo con acentos en español.
      const query = 'SELECT * FROM clientes ORDER BY id DESC LIMIT 1000';
      const rows = await db.getAllAsync<Cliente>(query);
      console.log('[clienteRepository.search] Total rows fetched for in-memory filtering:', rows.length);

      // Filtrar clientes comparando de forma normalizada (sin acentos)
      const filtered = rows.filter(c => {
        const nombreNorm = removeAccents(c.nombre.toLowerCase());
        const docNorm = removeAccents((c.documento || '').toLowerCase());
        const telNorm = removeAccents((c.telefono || '').toLowerCase());
        return nombreNorm.includes(qNormalized) || docNorm.includes(qNormalized) || telNorm.includes(qNormalized);
      });

      console.log('[clienteRepository.search] Found matches:', filtered.length, 'for query:', cleanQuery);

      // Función de puntuación de relevancia:
      // 3: Coincidencia exacta (nombre, documento o teléfono)
      // 2: Comienza con el término (nombre, documento o teléfono)
      // 1: Contiene el término (subcadena)
      const obtenerPuntaje = (c: Cliente) => {
        const nombreLower = c.nombre.toLowerCase();
        const nombreNorm = removeAccents(nombreLower);
        const docLower = (c.documento || '').toLowerCase();
        const telLower = (c.telefono || '').toLowerCase();

        if (nombreLower === qLower || docLower === qLower || telLower === qLower) {
          return 3;
        }
        if (nombreNorm === qNormalized) {
          return 3;
        }
        if (nombreLower.startsWith(qLower) || docLower.startsWith(qLower) || telLower.startsWith(qLower)) {
          return 2;
        }
        if (nombreNorm.startsWith(qNormalized)) {
          return 2;
        }
        return 1;
      };

      // Ordenar por: 1. Puntaje de relevancia descendente, 2. ID descendente (más nuevos primero)
      filtered.sort((a, b) => {
        const scoreA = obtenerPuntaje(a);
        const scoreB = obtenerPuntaje(b);
        if (scoreA !== scoreB) {
          return scoreB - scoreA;
        }
        return b.id - a.id;
      });

      // Paginación basada en cursor sobre la lista ordenada
      if (lastId !== undefined && lastId !== 0) {
        const index = filtered.findIndex(c => c.id === lastId);
        if (index !== -1) {
          const paginated = filtered.slice(index + 1, index + 1 + limit);
          console.log('[clienteRepository.search] Paginated result count:', paginated.length, 'lastId:', lastId);
          return paginated;
        }
        console.log('[clienteRepository.search] lastId not found in matches, returning empty. lastId:', lastId);
        return [];
      }

      const finalSlice = filtered.slice(0, limit);
      console.log('[clienteRepository.search] Returning first page, count:', finalSlice.length);
      return finalSlice;
    } catch (err) {
      console.error('[clienteRepository.search] Error executing search. Query:', cleanQuery, 'Err:', err);
      throw err;
    }
  },

  /** Crea un nuevo cliente asíncronamente */
  async create(data: CreateClienteDTO): Promise<Cliente> {
    const db = getDatabase();
    const result = await db.runAsync(
      'INSERT INTO clientes (nombre, documento, telefono, direccion) VALUES (?, ?, ?, ?)',
      [data.nombre, data.documento ?? null, data.telefono ?? null, data.direccion ?? null]
    );
    const creado = await this.findById(result.lastInsertRowId);
    if (!creado) throw new Error('Error al confirmar la creación del cliente.');
    return creado;
  },

  /** Actualiza datos de un cliente asíncronamente */
  async update(id: number, data: UpdateClienteDTO): Promise<Cliente | null> {
    const db = getDatabase();
    const fields: string[] = [];
    const values: (string | number | null)[] = [];

    const updatable: (keyof UpdateClienteDTO)[] = ['nombre', 'documento', 'telefono', 'direccion'];
    for (const key of updatable) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        values.push(data[key] as any);
      }
    }

    if (fields.length === 0) return this.findById(id);

    values.push(id);
    await db.runAsync(
      `UPDATE clientes SET ${fields.join(', ')} WHERE id = ?`,
      values as any
    );
    const actualizado = await this.findById(id);
    if (actualizado) {
      DeviceEventEmitter.emit('REPROGRAM_NOTIFICATIONS');
    }
    return actualizado;
  },

  /** Elimina un cliente de forma asíncrona (solo si no tiene ventas) */
  async delete(id: number): Promise<boolean> {
    const db = getDatabase();
    const inUse = await db.getFirstAsync<{ readonly count: number }>(
      'SELECT COUNT(*) as count FROM ventas WHERE cliente_id = ?',
      [id]
    );
    if ((inUse?.count ?? 0) > 0) {
      throw new Error('No se puede eliminar: el cliente tiene ventas registradas.');
    }
    const result = await db.runAsync('DELETE FROM clientes WHERE id = ?', [id]);
    const exito = result.changes > 0;
    if (exito) {
      DeviceEventEmitter.emit('REPROGRAM_NOTIFICATIONS');
    }
    return exito;
  },

  /** Total de ventas de un cliente de forma asíncrona */
  async getTotalCompras(id: number): Promise<number> {
    const db = getDatabase();
    const row = await db.getFirstAsync<{ readonly total: number }>(
      `SELECT COALESCE(SUM(total), 0) as total FROM ventas
       WHERE cliente_id = ? AND estado = 'completado'`,
      [id]
    );
    return row?.total ?? 0;
  },
};
