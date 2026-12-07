import { getDatabase } from '../index';
import type { Category } from '../../types/models';

export const categoryRepository = {
  /** Obtiene todas las categorías ordenadas alfabéticamente de forma asíncrona */
  async findAll(): Promise<Category[]> {
    return getDatabase().getAllAsync<Category>(
      'SELECT * FROM categories ORDER BY name'
    );
  },
};
