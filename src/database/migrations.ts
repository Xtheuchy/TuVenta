import { getDatabase } from './index';

/**
 * Versión del esquema — consolidado en v1 para arranque limpio en producción.
 */
const SCHEMA_VERSION = 1;

/**
 * Crea todas las tablas corregidas de forma nativa si no existen y carga datos iniciales.
 * Se ejecuta una sola vez al iniciar la app desde cero.
 */
export async function runMigrations(): Promise<void> {
  const db = getDatabase();

  // Leer versión actual almacenada
  const versionActual = db.getFirstSync<{ user_version: number }>(
    'PRAGMA user_version'
  )?.user_version ?? 0;

  if (versionActual >= SCHEMA_VERSION) return;

  // Ejecutar creación e inicialización dentro de una transacción segura
  db.withTransactionSync(() => {
    _createTables(db);
    _seedData(db);

    db.execSync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

// ─────────────────────────────────────────────────────────────
//  CREACIÓN DE TABLAS NATIVAS (ESQUEMA BASE V1)
// ─────────────────────────────────────────────────────────────

function _createTables(db: ReturnType<typeof getDatabase>): void {
  // 1. Unidades de medida
  db.execSync(`
    CREATE TABLE IF NOT EXISTS measurement_units (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      name         TEXT    NOT NULL,
      abbreviation TEXT    NOT NULL,
      type         TEXT    NOT NULL CHECK(type IN ('masa', 'volumen', 'unidad'))
    );
  `);

  // 2. Categorías
  db.execSync(`
    CREATE TABLE IF NOT EXISTS categories (
      id   INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE
    );
  `);

  // 3. Productos (con borrado lógico y columna favorito nativa)
  db.execSync(`
    CREATE TABLE IF NOT EXISTS productos (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id         INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      unit_id             INTEGER REFERENCES measurement_units(id) ON DELETE SET NULL,
      codigo              TEXT    NOT NULL UNIQUE,
      nombre              TEXT    NOT NULL,
      precio              REAL    NOT NULL DEFAULT 0,
      stock               REAL    NOT NULL DEFAULT 0,
      tipo_medida         TEXT    NOT NULL DEFAULT 'unidad'
                            CHECK(tipo_medida IN ('unidad', 'peso', 'volumen')),
      activo              INTEGER NOT NULL DEFAULT 1,
      favorito            INTEGER NOT NULL DEFAULT 0,
      fecha_creacion      TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
      fecha_actualizacion TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
  `);

  // Índices de productos
  db.execSync(`CREATE INDEX IF NOT EXISTS idx_productos_activo    ON productos(activo);`);
  db.execSync(`CREATE INDEX IF NOT EXISTS idx_productos_categoria ON productos(category_id);`);
  db.execSync(`CREATE INDEX IF NOT EXISTS idx_productos_codigo    ON productos(codigo);`);
  db.execSync(`CREATE INDEX IF NOT EXISTS idx_productos_nombre    ON productos(nombre);`);
  db.execSync(`CREATE INDEX IF NOT EXISTS idx_productos_favorito  ON productos(favorito, activo);`);

  // 4. Clientes
  db.execSync(`
    CREATE TABLE IF NOT EXISTS clientes (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre    TEXT NOT NULL,
      documento TEXT,
      telefono  TEXT,
      direccion TEXT
    );
  `);
  db.execSync(`CREATE INDEX IF NOT EXISTS idx_clientes_nombre     ON clientes(nombre);`);
  db.execSync(`CREATE INDEX IF NOT EXISTS idx_clientes_documento  ON clientes(documento);`);

  // 5. Ventas
  db.execSync(`
    CREATE TABLE IF NOT EXISTS ventas (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente_id    INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
      numero_venta  TEXT    NOT NULL UNIQUE,
      fecha         TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
      subtotal      REAL    NOT NULL DEFAULT 0,
      descuento     REAL    NOT NULL DEFAULT 0,
      total         REAL    NOT NULL DEFAULT 0,
      metodo_pago   TEXT    NOT NULL DEFAULT 'efectivo'
                      CHECK(metodo_pago IN ('efectivo', 'tarjeta', 'yape')),
      estado        TEXT    NOT NULL DEFAULT 'completado'
                      CHECK(estado IN ('completado', 'anulado')),
      fecha_creacion TEXT   NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
  `);

  db.execSync(`CREATE INDEX IF NOT EXISTS idx_ventas_fecha  ON ventas(fecha);`);
  db.execSync(`CREATE INDEX IF NOT EXISTS idx_ventas_estado ON ventas(estado);`);
  db.execSync(`CREATE INDEX IF NOT EXISTS idx_ventas_cliente_id ON ventas(cliente_id);`);
  db.execSync(`CREATE INDEX IF NOT EXISTS idx_ventas_fecha_estado ON ventas(fecha, estado);`);

  // 6. Detalle de venta (con columnas desnormalizadas históricas nativas)
  db.execSync(`
    CREATE TABLE IF NOT EXISTS detalle_venta (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      venta_id        INTEGER NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
      producto_id     INTEGER NOT NULL REFERENCES productos(id),
      cantidad        REAL    NOT NULL,
      precio_unitario REAL    NOT NULL,
      subtotal        REAL    NOT NULL,
      precio_historico REAL,
      nombre_historico TEXT
    );
  `);

  db.execSync(`CREATE INDEX IF NOT EXISTS idx_detalle_venta_venta ON detalle_venta(venta_id);`);
  db.execSync(`CREATE INDEX IF NOT EXISTS idx_detalle_venta_producto ON detalle_venta(producto_id);`);

  // 7. Configuración / Ajustes
  db.execSync(`
    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT
    );
  `);

  // 8. Mensajes del Chat persistente (Local Cache)
  db.execSync(`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      role           TEXT    NOT NULL CHECK(role IN ('user', 'assistant')),
      content        TEXT    NOT NULL,
      fecha_creacion TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
  `);

  // 9. Recordatorios (Estructura Nativa en V1)
  db.execSync(`
    CREATE TABLE IF NOT EXISTS recordatorios (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente_id     INTEGER,
      titulo         TEXT NOT NULL,
      descripcion    TEXT,
      hora           TEXT NOT NULL,
      recurrente     INTEGER NOT NULL,
      dias_semana    TEXT,
      fecha          TEXT,
      activo         INTEGER NOT NULL DEFAULT 1,
      fecha_ultimo_cumplimiento TEXT,
      fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY(cliente_id) REFERENCES clientes(id) ON DELETE SET NULL
    );
  `);
  db.execSync(`CREATE INDEX IF NOT EXISTS idx_recordatorios_activo ON recordatorios(activo);`);
  db.execSync(`CREATE INDEX IF NOT EXISTS idx_recordatorios_cliente_id ON recordatorios(cliente_id);`);
}

// ─────────────────────────────────────────────────────────────
//  DATOS INICIALES (SEED)
// ─────────────────────────────────────────────────────────────

function _seedData(db: ReturnType<typeof getDatabase>): void {
  // Unidades de medida básicas
  const units = [
    { name: 'Kilogramo', abbreviation: 'kg', type: 'masa' },
    { name: 'Litro', abbreviation: 'L', type: 'volumen' },
    { name: 'Unidad', abbreviation: 'und', type: 'unidad' },
  ];

  for (const u of units) {
    const existing = db.getFirstSync<{ id: number }>(
      'SELECT id FROM measurement_units WHERE abbreviation = ?',
      [u.abbreviation]
    );
    if (!existing) {
      db.runSync(
        'INSERT INTO measurement_units (name, abbreviation, type) VALUES (?, ?, ?)',
        [u.name, u.abbreviation, u.type]
      );
    }
  }

  // Categorías base
  const categories = [
    'Abarrotes', 'Bebidas', 'Lácteos', 'Carnes', 'Frutas y Verduras',
    'Limpieza', 'Higiene Personal', 'Panadería', 'Confitería', 'Otros',
  ];

  for (const name of categories) {
    db.runSync('INSERT OR IGNORE INTO categories (name) VALUES (?)', [name]);
  }

  // Insertar clave de Groq vacía por defecto
  db.runSync(
    "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
    ['groq_api_key', '']
  );
}
