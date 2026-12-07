import { getDatabase } from '../index';

export interface ChatMessageDB {
  readonly id: number;
  readonly role: 'user' | 'assistant';
  readonly content: string;
  readonly fecha_creacion: string;
}

export const chatMessageRepository = {
  /** Obtiene todos los mensajes de chat ordenados de más antiguo a más reciente de forma asíncrona */
  async findAll(): Promise<ChatMessageDB[]> {
    try {
      return await getDatabase().getAllAsync<ChatMessageDB>(
        'SELECT * FROM chat_messages ORDER BY id ASC'
      );
    } catch (error) {
      console.error('Error al obtener mensajes del chat:', error);
      return [];
    }
  },

  /** Guarda un nuevo mensaje de chat en la base de datos local y retorna su ID de forma asíncrona */
  async create(role: 'user' | 'assistant', content: string): Promise<number> {
    try {
      const result = await getDatabase().runAsync(
        'INSERT INTO chat_messages (role, content) VALUES (?, ?)',
        [role, content]
      );
      return result.lastInsertRowId;
    } catch (error) {
      console.error('Error al guardar mensaje en el chat:', error);
      return 0;
    }
  },

  /** Elimina todo el historial del chat de forma asíncrona */
  async clearAll(): Promise<void> {
    try {
      await getDatabase().runAsync('DELETE FROM chat_messages');
    } catch (error) {
      console.error('Error al vaciar los mensajes del chat:', error);
    }
  }
};
