import * as SecureStore from 'expo-secure-store';
import { getDatabase } from '../index';

export const settingsRepository = {
  /** Obtiene el valor de una configuración por su clave de forma asíncrona */
  async get(key: string): Promise<string | null> {
    try {
      if (key === 'groq_api_key') {
        return await SecureStore.getItemAsync(key);
      }
      const row = await getDatabase().getFirstAsync<{ readonly value: string }>(
        'SELECT value FROM settings WHERE key = ?',
        [key]
      );
      return row ? row.value : null;
    } catch (error) {
      console.error(`Error al obtener configuracion ${key}:`, error);
      return null;
    }
  },

  /** Guarda o actualiza una configuración de forma asíncrona */
  async set(key: string, value: string): Promise<void> {
    try {
      if (key === 'groq_api_key') {
        if (value === '') {
          await SecureStore.deleteItemAsync(key);
        } else {
          await SecureStore.setItemAsync(key, value);
        }
        return;
      }
      await getDatabase().runAsync(
        'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
        [key, value]
      );
    } catch (error) {
      console.error(`Error al guardar configuracion ${key}:`, error);
    }
  }
};
