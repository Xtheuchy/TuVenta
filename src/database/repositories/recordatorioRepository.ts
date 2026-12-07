import { getDatabase } from '../index';
import type { Recordatorio, CreateRecordatorioDTO, UpdateRecordatorioDTO } from '../../types/models';
import { DeviceEventEmitter } from 'react-native';

/**
 * Repositorio de persistencia en SQLite para la entidad Recordatorio.
 * Toda la documentación y logs internos están escritos en español.
 */
export const recordatorioRepository = {
  /**
   * Obtiene todos los recordatorios con un LEFT JOIN para resolver el nombre del cliente asociado.
   */
  async findAll(): Promise<Recordatorio[]> {
    const db = getDatabase();
    const query = `
      SELECT r.*, c.nombre as cliente_nombre
      FROM recordatorios r
      LEFT JOIN clientes c ON r.cliente_id = c.id
      ORDER BY r.id DESC
    `;
    return db.getAllAsync<Recordatorio>(query);
  },

  /**
   * Busca un recordatorio específico por ID.
   */
  async findById(id: number): Promise<Recordatorio | null> {
    const db = getDatabase();
    const query = `
      SELECT r.*, c.nombre as cliente_nombre
      FROM recordatorios r
      LEFT JOIN clientes c ON r.cliente_id = c.id
      WHERE r.id = ?
    `;
    const row = await db.getFirstAsync<Recordatorio>(query, [id]);
    return row ?? null;
  },

  /**
   * Crea un nuevo recordatorio en la base de datos de manera asíncrona.
   */
  async create(data: CreateRecordatorioDTO): Promise<Recordatorio> {
    const db = getDatabase();
    const fechaUTC = new Date().toISOString();
    const query = `
      INSERT INTO recordatorios (cliente_id, titulo, descripcion, hora, recurrente, dias_semana, fecha, activo, fecha_creacion)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const result = await db.runAsync(query, [
      data.cliente_id ?? null,
      data.titulo,
      data.descripcion ?? null,
      data.hora,
      data.recurrente,
      data.dias_semana ?? null,
      data.fecha ?? null,
      data.activo ?? 1,
      fechaUTC,
    ]);

    const creado = await this.findById(result.lastInsertRowId);
    if (!creado) {
      throw new Error('Error al confirmar la creación del recordatorio.');
    }
    DeviceEventEmitter.emit('REPROGRAM_NOTIFICATIONS');
    return creado;
  },

  /**
   * Actualiza parcialmente un recordatorio basándose en los campos provistos en el DTO.
   */
  async update(id: number, data: UpdateRecordatorioDTO): Promise<Recordatorio | null> {
    const db = getDatabase();
    const fields: string[] = [];
    const values: (string | number | null)[] = [];

    const updatable: (keyof UpdateRecordatorioDTO)[] = [
      'cliente_id',
      'titulo',
      'descripcion',
      'hora',
      'recurrente',
      'dias_semana',
      'fecha',
      'activo',
      'fecha_ultimo_cumplimiento',
    ];

    for (const key of updatable) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        values.push(data[key] as string | number | null);
      }
    }

    if (fields.length === 0) {
      return this.findById(id);
    }

    values.push(id);
    const query = `UPDATE recordatorios SET ${fields.join(', ')} WHERE id = ?`;
    await db.runAsync(query, values as (string | number | null)[]);

    const actualizado = await this.findById(id);
    if (actualizado) {
      DeviceEventEmitter.emit('REPROGRAM_NOTIFICATIONS');
    }
    return actualizado;
  },

  /**
   * Elimina físicamente un recordatorio por su identificador.
   */
  async delete(id: number): Promise<boolean> {
    const db = getDatabase();
    const query = 'DELETE FROM recordatorios WHERE id = ?';
    const result = await db.runAsync(query, [id]);
    const exito = result.changes > 0;
    if (exito) {
      DeviceEventEmitter.emit('REPROGRAM_NOTIFICATIONS');
    }
    return exito;
  },
};
