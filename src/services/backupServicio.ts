import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Notifications from 'expo-notifications';
import * as Sharing from 'expo-sharing';
import * as SQLite from 'expo-sqlite';
import * as Updates from 'expo-updates';
import { Alert, NativeModules } from 'react-native';

import { closeDatabase, getDatabase } from '../database/index';
import type { Recordatorio } from '../types/models';
import { notificacionServicio } from './notificacionServicio';

const DevSettings = NativeModules.DevSettings;

/**
 * Servicio encargado de gestionar las copias de seguridad locales de SQLite.
 * Escribe logs y mensajes de error en español para mantener la consistencia.
 */
export const backupServicio = {
  /**
   * Exporta la base de datos actual abriendo la ventana de compartir nativa del sistema.
   * CRÍTICO: Antes de compartir, se fuerza un checkpoint WAL para volcar TODOS los datos
   * pendientes del journal (WAL) al archivo principal .db. Sin este paso, el archivo .db
   * exportado puede estar vacío o incompleto porque SQLite en modo WAL escribe los datos
   * en un archivo separado (.db-wal) y no directamente en el .db principal.
   */
  async exportarBaseDeDatos(): Promise<void> {
    try {
      // Forzar checkpoint WAL → vaciar todo el contenido del journal al archivo .db principal
      const db = getDatabase();
      db.execSync('PRAGMA wal_checkpoint(TRUNCATE);');
      console.log('Checkpoint WAL ejecutado con éxito antes de exportar.');

      const rutaDb = FileSystem.documentDirectory + 'SQLite/tuventa.db';
      const info = await FileSystem.getInfoAsync(rutaDb);

      if (!info.exists) {
        throw new Error('La base de datos local activa no fue encontrada.');
      }
      if (info.size === 0) {
        throw new Error('La base de datos local activa está vacía.');
      }

      const soporteCompartir = await Sharing.isAvailableAsync();
      if (!soporteCompartir) {
        throw new Error('El dispositivo no soporta la función nativa de compartir archivos.');
      }

      await Sharing.shareAsync(rutaDb, {
        dialogTitle: 'Exportar copia de seguridad - TuVenta',
        mimeType: 'application/x-sqlite3',
        UTI: 'public.sqlite3-database',
      });
    } catch (error: any) {
      console.error('Error al exportar la base de datos:', error);
      throw new Error(error.message || 'No se pudo exportar la copia de seguridad.');
    }
  },

  /**
   * Carga una copia de seguridad seleccionada por el usuario tras pasar validaciones críticas de integridad.
   */
  async cargarBaseDeDatos(): Promise<void> {
    const seleccion = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      copyToCacheDirectory: true,
    });

    if (seleccion.canceled || !seleccion.assets || seleccion.assets.length === 0) {
      return; // El usuario canceló la selección de archivos
    }

    const archivo = seleccion.assets[0];
    const URIOrigen = archivo.uri;
    const nombreArchivo = archivo.name;

    // VALIDACIÓN 1: Verificar la extensión del archivo
    if (!nombreArchivo.toLowerCase().endsWith('.db')) {
      throw new Error('El archivo seleccionado debe tener la extensión .db para ser válido.');
    }

    const SQLiteDir = FileSystem.documentDirectory + 'SQLite/';
    const infoDir = await FileSystem.getInfoAsync(SQLiteDir);
    if (!infoDir.exists) {
      await FileSystem.makeDirectoryAsync(SQLiteDir, { intermediates: true });
    }

    // Nombre temporal ÚNICO para evitar que expo-sqlite reutilice una conexión cacheada
    const nombreTemp = `tuventa_val_${Date.now()}.db`;
    const rutaTemp = SQLiteDir + nombreTemp;

    // Pre-limpiar cualquier residuo previo de validaciones anteriores
    try {
      await FileSystem.deleteAsync(rutaTemp, { idempotent: true });
      await FileSystem.deleteAsync(rutaTemp + '-wal', { idempotent: true });
      await FileSystem.deleteAsync(rutaTemp + '-shm', { idempotent: true });
    } catch { }

    // Copiar el archivo importado al directorio SQLite con nombre temporal
    await FileSystem.copyAsync({
      from: URIOrigen,
      to: rutaTemp,
    });

    // Verificar que la copia fue exitosa y el archivo no está vacío
    const infoCopia = await FileSystem.getInfoAsync(rutaTemp);
    if (!infoCopia.exists || infoCopia.size === 0) {
      throw new Error('Error al copiar el archivo de respaldo al almacenamiento interno.');
    }
    console.log(`Archivo temporal copiado con éxito: ${nombreTemp} (${infoCopia.size} bytes)`);

    let basePrueba: SQLite.SQLiteDatabase | null = null;
    let validacionExitosa = false;
    try {
      // VALIDACIÓN 2: Abrir en SQLite de forma temporal y comprobar la integridad física
      basePrueba = SQLite.openDatabaseSync(nombreTemp);

      const resultadoChequeo = basePrueba.getFirstSync<{ quick_check: string }>('PRAGMA quick_check;');
      if (!resultadoChequeo || resultadoChequeo.quick_check !== 'ok') {
        throw new Error('El archivo de base de datos está corrupto o es inválido.');
      }

      // Verificar que existan las tablas indispensables
      const todasLasTablas = basePrueba.getAllSync<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type='table';"
      );
      console.log('Tablas encontradas en BD importada:', todasLasTablas.map(t => t.name).join(', '));

      const tablasRequeridas = ['ventas', 'productos', 'detalle_venta', 'clientes'];
      const tablasEncontradas = todasLasTablas.map(t => t.name);
      const faltantes = tablasRequeridas.filter(t => !tablasEncontradas.includes(t));

      if (faltantes.length > 0) {
        throw new Error(
          `La base de datos no contiene las tablas requeridas. Faltan: ${faltantes.join(', ')}. ` +
          `Tablas encontradas: ${tablasEncontradas.length > 0 ? tablasEncontradas.join(', ') : '(ninguna)'}. ` +
          'Es posible que el respaldo se haya exportado de forma incompleta. Intenta exportar nuevamente.'
        );
      }

      // VALIDACIÓN 3: Verificar la versión del esquema
      const versionDbImportada = basePrueba.getFirstSync<{ user_version: number }>('PRAGMA user_version;')?.user_version ?? 0;
      const VERSION_ACTUAL_APP = 1; // Esquema actual del software (consolidado)

      if (versionDbImportada > VERSION_ACTUAL_APP) {
        throw new Error(
          `La base de datos importada es de una versión superior (v${versionDbImportada}) a la de esta app (v${VERSION_ACTUAL_APP}). Debes actualizar la aplicación primero.`
        );
      }

      console.log(`Validación exitosa: ${tablasEncontradas.length} tablas, esquema v${versionDbImportada}`);
      validacionExitosa = true;
    } catch (error: any) {
      console.error('Error al validar la base de datos importada:', error);
      throw new Error(error.message || 'El archivo seleccionado no es un respaldo válido.');
    } finally {
      if (basePrueba) {
        try {
          basePrueba.closeSync();
        } catch { }
      }
      // Si falló, limpiamos el temporal de inmediato. Si tuvo éxito, no lo borramos aquí,
      // sino que lo dejamos para ser la fuente de la restauración en el alert onPress.
      if (!validacionExitosa) {
        try {
          await FileSystem.deleteAsync(rutaTemp, { idempotent: true });
          await FileSystem.deleteAsync(rutaTemp + '-wal', { idempotent: true });
          await FileSystem.deleteAsync(rutaTemp + '-shm', { idempotent: true });
        } catch { }
      }
    }

    // Si pasó todas las validaciones, procedemos con el reemplazo de forma segura y transaccional
    return new Promise<void>((resolve, reject) => {
      Alert.alert(
        'Confirmar Restauración',
        '¿Estás seguro de que deseas cargar este respaldo? Se sobrescribirá irreversiblemente toda la información actual de la aplicación.',
        [
          {
            text: 'Cancelar',
            style: 'cancel',
            onPress: async () => {
              // Limpiar temporal al cancelar
              try {
                await FileSystem.deleteAsync(rutaTemp, { idempotent: true });
                await FileSystem.deleteAsync(rutaTemp + '-wal', { idempotent: true });
                await FileSystem.deleteAsync(rutaTemp + '-shm', { idempotent: true });
              } catch { }
              resolve();
            },
          },
          {
            text: 'Restaurar y Reiniciar',
            style: 'destructive',
            onPress: async () => {
              const rutaDbActiva = SQLiteDir + 'tuventa.db';
              const rutaWal = SQLiteDir + 'tuventa.db-wal';
              const rutaShm = SQLiteDir + 'tuventa.db-shm';

              const rutaDbBackup = SQLiteDir + 'tuventa.db.bak';
              const rutaWalBackup = SQLiteDir + 'tuventa.db-wal.bak';
              const rutaShmBackup = SQLiteDir + 'tuventa.db-shm.bak';

              let backupCreado = false;

              try {
                // 1. Crear copia de seguridad temporal de la BD activa actual antes de tocar nada
                const infoDbActiva = await FileSystem.getInfoAsync(rutaDbActiva);
                if (infoDbActiva.exists) {
                  // Cerrar la conexión activa de SQLite para evitar copiar un archivo bloqueado o corrupto
                  closeDatabase();

                  await FileSystem.copyAsync({ from: rutaDbActiva, to: rutaDbBackup });
                  backupCreado = true;

                  // Copiar archivos auxiliares WAL y SHM si existen
                  const infoWal = await FileSystem.getInfoAsync(rutaWal);
                  if (infoWal.exists) {
                    await FileSystem.copyAsync({ from: rutaWal, to: rutaWalBackup });
                  }
                  const infoShm = await FileSystem.getInfoAsync(rutaShm);
                  if (infoShm.exists) {
                    await FileSystem.copyAsync({ from: rutaShm, to: rutaShmBackup });
                  }
                } else {
                  // Si no hay base de datos activa por algún motivo, cerramos cualquier posible handler colgado
                  closeDatabase();
                }

                // 2. Limpiar base de datos activa anterior y sus diarios (WAL y SHM)
                try {
                  await FileSystem.deleteAsync(rutaDbActiva, { idempotent: true });
                  await FileSystem.deleteAsync(rutaWal, { idempotent: true });
                  await FileSystem.deleteAsync(rutaShm, { idempotent: true });
                } catch (e) {
                  console.warn('No se pudieron limpiar los archivos de la base de datos activa:', e);
                }

                // 3. Sobrescribir base de datos principal copiando desde el archivo temporal validado
                await FileSystem.copyAsync({
                  from: rutaTemp,
                  to: rutaDbActiva,
                });

                // 3.5. Reprogramar recordatorios de la base de datos importada en el sistema operativo
                try {
                  // Cancelar todas las alarmas programadas actualmente en el sistema operativo
                  await Notifications.cancelAllScheduledNotificationsAsync();
                  console.log('Se cancelaron todas las notificaciones programadas previas.');

                  // Leer los recordatorios activos de la nueva base de datos importada
                  const dbNueva = SQLite.openDatabaseSync('tuventa.db');
                  // Verificar si la tabla de recordatorios existe
                  const tablaExiste = dbNueva.getFirstSync<{ count: number }>(
                    "SELECT count(*) as count FROM sqlite_master WHERE type='table' AND name='recordatorios';"
                  );

                  if (tablaExiste && tablaExiste.count > 0) {
                    const recordatoriosActivos = dbNueva.getAllSync<any>(
                      "SELECT * FROM recordatorios WHERE activo = 1;"
                    );
                    console.log(`Se encontraron ${recordatoriosActivos.length} recordatorios activos para reprogramar.`);

                    for (const rec of recordatoriosActivos) {
                      // Resolver el nombre del cliente si tiene un cliente_id
                      let cliente_nombre: string | null = null;
                      if (rec.cliente_id) {
                        const cliente = dbNueva.getFirstSync<{ nombre: string }>(
                          "SELECT nombre FROM clientes WHERE id = ?;",
                          [rec.cliente_id]
                        );
                        if (cliente) {
                          cliente_nombre = cliente.nombre;
                        }
                      }

                      const recordatorioMapeado: Recordatorio = {
                        id: rec.id,
                        cliente_id: rec.cliente_id,
                        titulo: rec.titulo,
                        descripcion: rec.descripcion,
                        hora: rec.hora,
                        recurrente: rec.recurrente,
                        dias_semana: rec.dias_semana,
                        activo: rec.activo,
                        fecha_creacion: rec.fecha_creacion || '',
                        cliente_nombre: cliente_nombre || undefined,
                      };

                      await notificacionServicio.programarNotificacionLocal(recordatorioMapeado);
                    }
                    console.log('Todos los recordatorios activos de la nueva base de datos fueron reprogramados en el SO.');
                  }
                  dbNueva.closeSync();
                } catch (recError) {
                  console.error('Error al reprogramar los recordatorios de la base de datos importada:', recError);
                }

                // 4. Limpiar los archivos temporales y copias de seguridad de respaldo (ya no se necesitan)
                try {
                  await FileSystem.deleteAsync(rutaTemp, { idempotent: true });
                  await FileSystem.deleteAsync(rutaTemp + '-wal', { idempotent: true });
                  await FileSystem.deleteAsync(rutaTemp + '-shm', { idempotent: true });

                  if (backupCreado) {
                    await FileSystem.deleteAsync(rutaDbBackup, { idempotent: true });
                    await FileSystem.deleteAsync(rutaWalBackup, { idempotent: true });
                    await FileSystem.deleteAsync(rutaShmBackup, { idempotent: true });
                  }
                } catch { }

                // 5. Reiniciar en caliente
                try {
                  // En desarrollo, DevSettings.reload() es más seguro y no requiere configurar expo-updates en nativo
                  if (__DEV__) {
                    if (DevSettings && typeof DevSettings.reload === 'function') {
                      DevSettings.reload();
                      resolve();
                      return;
                    }
                  }

                  await Updates.reloadAsync();
                } catch (reloadErr) {
                  console.warn('Updates.reloadAsync() falló en este entorno:', reloadErr);

                  // Intentar DevSettings en caliente como plan de rescate
                  try {
                    if (DevSettings && typeof DevSettings.reload === 'function') {
                      DevSettings.reload();
                      resolve();
                      return;
                    }
                  } catch { }

                  Alert.alert(
                    'Restauración Exitosa',
                    'La base de datos se importó con éxito. Por favor, reinicia la aplicación manualmente para ver los cambios.',
                    [{ text: 'Entendido', onPress: () => resolve() }]
                  );
                  return;
                }
                resolve();
              } catch (err: any) {
                console.error('Error durante la sobreescritura de base de datos, restaurando versión anterior:', err);

                // 6. ROLLBACK: Si falló la sobreescritura, intentar restaurar los archivos desde el backup
                if (backupCreado) {
                  try {
                    // Borrar el archivo fallido a medio copiar (si existe)
                    await FileSystem.deleteAsync(rutaDbActiva, { idempotent: true });
                    await FileSystem.deleteAsync(rutaWal, { idempotent: true });
                    await FileSystem.deleteAsync(rutaShm, { idempotent: true });

                    // Restaurar la base de datos principal y sus diarios
                    await FileSystem.copyAsync({ from: rutaDbBackup, to: rutaDbActiva });

                    const infoWalBak = await FileSystem.getInfoAsync(rutaWalBackup);
                    if (infoWalBak.exists) {
                      await FileSystem.copyAsync({ from: rutaWalBackup, to: rutaWal });
                    }
                    const infoShmBak = await FileSystem.getInfoAsync(rutaShmBackup);
                    if (infoShmBak.exists) {
                      await FileSystem.copyAsync({ from: rutaShmBackup, to: rutaShm });
                    }
                    console.log('Rollback exitoso: Base de datos restaurada al estado original.');
                  } catch (rollbackErr) {
                    console.error('Fallo crítico: No se pudo restaurar la base de datos previa:', rollbackErr);
                  }
                }

                // Limpiar archivos temporales y backups
                try {
                  await FileSystem.deleteAsync(rutaTemp, { idempotent: true });
                  await FileSystem.deleteAsync(rutaTemp + '-wal', { idempotent: true });
                  await FileSystem.deleteAsync(rutaTemp + '-shm', { idempotent: true });

                  if (backupCreado) {
                    await FileSystem.deleteAsync(rutaDbBackup, { idempotent: true });
                    await FileSystem.deleteAsync(rutaWalBackup, { idempotent: true });
                    await FileSystem.deleteAsync(rutaShmBackup, { idempotent: true });
                  }
                } catch { }

                reject(new Error(err.message || 'Error al sobreescribir los archivos de base de datos. Se restauró la base de datos anterior.'));
              }
            },
          },
        ]
      );
    });
  },
};
