import * as SQLite from 'expo-sqlite';

let _db: SQLite.SQLiteDatabase | null = null;

/**
 * Singleton: retorna la misma instancia de conexión a la base de datos local SQLite.
 * Ejecuta la inicialización sincrónica solo una vez en el ciclo de vida del proceso de la app.
 */
export function getDatabase(): SQLite.SQLiteDatabase {
  if (!_db) {
    _db = SQLite.openDatabaseSync('tuventa.db');
    
    // Activar integridad referencial (Foreign Key constraints)
    _db.execSync('PRAGMA foreign_keys = ON;');
    
    // WAL mode (Write-Ahead Logging) para permitir escrituras concurrentes asíncronas
    // fuera del hilo principal de UI sin colisiones ni bloqueos de lectores.
    _db.execSync('PRAGMA journal_mode = WAL;');
  }
  return _db;
}

/**
 * Cierra la conexión de forma segura.
 */
export function closeDatabase(): void {
  if (_db) {
    _db.closeSync();
    _db = null;
  }
}
