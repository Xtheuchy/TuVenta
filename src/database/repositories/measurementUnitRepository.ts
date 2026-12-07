import { getDatabase } from '../index';
import type { MeasurementUnit } from '../../types/models';

export const measurementUnitRepository = {
  /** Obtiene todas las unidades de medida de forma asíncrona */
  async findAll(): Promise<MeasurementUnit[]> {
    return getDatabase().getAllAsync<MeasurementUnit>(
      'SELECT * FROM measurement_units ORDER BY type, name'
    );
  },
};
