import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform, Linking, Alert, DeviceEventEmitter } from 'react-native';
import type { Recordatorio } from '../types/models';
import { recordatorioRepository } from '../database/repositories/recordatorioRepository';
import { fechaActualFormatoISO } from '../utils/date';

// 1. Constante global obligatoria para el canal Android
export const CHANNEL_ID = 'recordatorios-tuventa';

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    console.log('🔔 Notificación recibida en primer plano:', notification.request.content.title);
    return {
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    };
  },
});

/**
 * Calcula la próxima ocurrencia exacta en tiempo local para un día de la semana específico.
 * @param hora Cadena en formato "HH:MM".
 * @param diaSemanaISO Día de la semana (1 = Lunes, 7 = Domingo).
 */
function calcularProximaOcurrencia(hora: string, diaSemanaISO: number): Date {
  const [horas, minutos] = hora.split(':').map(Number);
  const ahora = new Date();
  
  const proxima = new Date();
  proxima.setHours(horas, minutos, 0, 0);

  let diaActualISO = ahora.getDay();
  if (diaActualISO === 0) {
    diaActualISO = 7;
  }

  let diferenciaDias = diaSemanaISO - diaActualISO;

  if (diferenciaDias < 0 || (diferenciaDias === 0 && proxima.getTime() <= ahora.getTime())) {
    diferenciaDias += 7;
  }

  proxima.setDate(proxima.getDate() + diferenciaDias);
  return proxima;
}

export const NOMBRE_TAREA_FONDO_NOTIFICACIONES = 'TAREA_FONDO_NOTIFICACIONES';

TaskManager.defineTask(NOMBRE_TAREA_FONDO_NOTIFICACIONES, async ({ data, error, executionInfo }: any) => {
  if (error) {
    console.error('Error en la tarea de fondo de notificaciones:', error);
    return;
  }

  const respuesta = executionInfo?.notificationResponse || data;
  if (!respuesta) return;

  const esRespuestaNotificacion = typeof respuesta === 'object' && 'actionIdentifier' in respuesta;
  if (esRespuestaNotificacion) {
    const idAccion = respuesta.actionIdentifier;
    const datos = respuesta.notification?.request?.content?.data;

    const recordatorioId = datos && datos.id ? Number(datos.id) : null;



    if (idAccion === 'completar') {
      console.log(`[Headless] Acción "Completar" presionada para recordatorio ID: ${recordatorioId}`);
      
      try {
        await Notifications.dismissNotificationAsync(respuesta.notification.request.identifier);
      } catch (err) {
        console.warn('[Headless] No se pudo descartar la notificación original:', err);
      }

      if (recordatorioId) {
        try {
          const hoyISO = new Date().toISOString().split('T')[0];
          await recordatorioRepository.update(recordatorioId, {
            fecha_ultimo_cumplimiento: hoyISO,
          });
          console.log(`[Headless] Recordatorio ${recordatorioId} marcado como completado para hoy (${hoyISO}) en segundo plano.`);
          
          // Emitir reprogramación reactiva al confirmar la transacción
          DeviceEventEmitter.emit('REPROGRAM_NOTIFICATIONS');
        } catch (err) {
          console.error('[Headless] Error al guardar fecha de cumplimiento en segundo plano:', err);
        }
      } else {
        console.log('[Headless] Completar presionado en notificación sin ID de recordatorio en base de datos.');
      }
    }
  }
});

/**
 * Servicio modular de notificaciones locales para configurar y programar alertas offline.
 */
export const notificacionServicio = {
  /**
   * Inicializa la configuración de canales de notificación de alta prioridad para Android,
   * define la categoría de interacción nativa de "Completar" y configura receptores.
   */
  async inicializarCanales(): Promise<void> {
    await this.registerForPushNotificationsAsync();

    try {
      await Notifications.registerTaskAsync(NOMBRE_TAREA_FONDO_NOTIFICACIONES);
      console.log(`Tarea en segundo plano '${NOMBRE_TAREA_FONDO_NOTIFICACIONES}' registrada correctamente.`);
    } catch (error) {
      console.error(`Error al registrar la tarea en segundo plano '${NOMBRE_TAREA_FONDO_NOTIFICACIONES}':`, error);
    }

    try {
      await Notifications.setNotificationCategoryAsync('recordatorio-interactivo', [
        {
          identifier: 'completar',
          buttonTitle: 'Completar',
          options: {
            opensAppToForeground: false,
          },
        },
      ]);
      console.log('Categorías interactivas de notificación configuradas correctamente.');
    } catch (error) {
      console.error('Error al configurar las categorías interactivas:', error);
    }

    this.configurarReceptores();
  },

  /**
   * Solicita permisos de notificaciones al sistema operativo.
   */
  async solicitarPermisos(): Promise<boolean> {
    try {
      const { status: statusExistente } = await Notifications.getPermissionsAsync();
      let statusFinal = statusExistente;

      if (statusExistente !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        statusFinal = status;
      }

      const concedido = statusFinal === 'granted';
      console.log('🔑 Estado de permisos de notificación en el dispositivo:', statusFinal);
      if (!concedido) {
        console.warn('Permisos de notificación no concedidos por el usuario.');
      }
      return concedido;
    } catch (error) {
      console.error('Error al solicitar permisos de notificación:', error);
      return false;
    }
  },

  /**
   * Solicita permisos y configura el canal Android "default" con importancia máxima.
   */
  async registerForPushNotificationsAsync(): Promise<boolean> {
    try {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
          name: 'Recordatorios de Ventas',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#1565C0',
          sound: 'default',
          enableLights: true,
          enableVibrate: true,
          showBadge: true,
        });
        console.log(`Canal de notificaciones Android "${CHANNEL_ID}" (Alta Prioridad: Recordatorios de Ventas) configurado con éxito.`);
      }
      return true;
    } catch (error) {
      console.error('Error al registrar canal de notificación:', error);
      return false;
    }
  },

  /**
   * Calcula segundos desde ahora hasta una fecha futura.
   * Retorna null si la fecha ya pasó (para prevenir errores).
   */
  secondsUntil(targetDate: Date): number | null {
    const ahora = new Date();
    const diffMs = targetDate.getTime() - ahora.getTime();
    if (diffMs <= 0) {
      return null;
    }
    return Math.floor(diffMs / 1000);
  },

  /**
   * Programa alertas para nacimientos / eventos de partos los días 1, 3 y 7 antes, a las 8:00 AM local.
   * Maneja correctamente la zona horaria usando 'T12:00:00'.
   */
  async scheduleBirthNotifications(item: { id: number; titulo?: string; fecha_estimada: string }): Promise<void> {
    if (!item.fecha_estimada) return;
    
    // Evita desfases de huso horario anclando la fecha de parto al mediodía local
    const baseDate = new Date(item.fecha_estimada + 'T12:00:00');
    const diasAnticipacion = [1, 3, 7];

    for (const dias of diasAnticipacion) {
      const targetDate = new Date(baseDate.getTime());
      targetDate.setDate(targetDate.getDate() - dias);
      targetDate.setHours(8, 0, 0, 0);

      const segs = this.secondsUntil(targetDate);
      if (segs !== null && segs > 0) {
        const identifier = `birth_${item.id}_day_${dias}`;
        await Notifications.scheduleNotificationAsync({
          identifier,
          content: {
            title: item.titulo || 'Recordatorio de Evento',
            body: `Faltan ${dias} días para el evento programado.`,
            sound: true,
            priority: Notifications.AndroidNotificationPriority.MAX,
            categoryIdentifier: 'recordatorio-interactivo',
            channelId: CHANNEL_ID,
            data: { id: item.id },
          } as any,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: segs,
          } as any,
        });
        console.log(`Programada alerta de parto para ID ${item.id} (días antes: ${dias}) en ${segs} segundos.`);
      }
    }
  },

  /**
   * Programa alertas para dosis de tratamientos, dos alertas diarias (8:00 AM y 4:00 PM)
   * para cada dosis pendiente en los próximos 7 días.
   */
  async scheduleTreatmentNotifications(item: { id: number; titulo?: string; dosis: Array<{ fechaProgramada: string }> }): Promise<void> {
    if (!item.dosis || item.dosis.length === 0) return;
    const horas = [8, 16]; // 8:00 AM y 4:00 PM

    for (const dose of item.dosis) {
      if (!dose.fechaProgramada) continue;
      // Parsea manualmente en la zona horaria local del dispositivo
      const [y, m, d] = dose.fechaProgramada.split('-').map(Number);

      for (const hora of horas) {
        const targetDate = new Date(y, m - 1, d, hora, 0, 0);
        const segs = this.secondsUntil(targetDate);

        const limite7Dias = new Date();
        limite7Dias.setDate(limite7Dias.getDate() + 7);

        if (segs !== null && segs > 0 && targetDate.getTime() <= limite7Dias.getTime()) {
          const identifier = `treatment_${item.id}_dose_${dose.fechaProgramada}_hour_${hora}`;
          await Notifications.scheduleNotificationAsync({
            identifier,
            content: {
              title: item.titulo || 'Tratamiento Programado',
              body: `Dosis programada a las ${hora === 8 ? '8:00 AM' : '4:00 PM'}.`,
              sound: true,
              priority: Notifications.AndroidNotificationPriority.MAX,
              categoryIdentifier: 'recordatorio-interactivo',
              channelId: CHANNEL_ID,
              data: { id: item.id },
            } as any,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
              seconds: segs,
            } as any,
          });
          console.log(`Programada alerta de dosis para ID ${item.id} a las ${hora}:00 en ${segs} segundos.`);
        }
      }
    }
  },

  /**
   * Cancela y reprograma todas las notificaciones activas de recordatorios consultando SQLite.
   * Maneja el caso de base de datos vacía o inexistente sin arrojar errores.
   */
  async reprogramarTodo(): Promise<void> {
    try {
      console.log('🔄 [reprogramarTodo] Iniciando reprogramación completa de notificaciones...');
      await Notifications.cancelAllScheduledNotificationsAsync();
      console.log('🗑️ [reprogramarTodo] Canceladas todas las alarmas en el SO.');

      let todos: Recordatorio[] = [];
      try {
        todos = await recordatorioRepository.findAll();
      } catch (dbErr) {
        console.log('[reprogramarTodo] Tabla de recordatorios no disponible o vacía. Omitiendo programación.', dbErr);
        return;
      }

      if (!todos || todos.length === 0) {
        console.log('[reprogramarTodo] No hay recordatorios registrados. Retornando.');
        return;
      }

      const activos = todos.filter((r) => r.activo === 1);
      console.log(`📋 [reprogramarTodo] Encontrados ${activos.length} recordatorio(s) activo(s) para reprogramar.`);

      for (const rec of activos) {
        const hoyISO = fechaActualFormatoISO();
        if (rec.recurrente === 0 && rec.fecha_ultimo_cumplimiento === hoyISO) {
          console.log(`⏭️ [reprogramarTodo] Recordatorio único ID ${rec.id} ya se completó hoy. Omitiendo.`);
          continue;
        }

        await this.programarNotificacionLocal(rec);
      }
      console.log('✅ [reprogramarTodo] Reprogramación completada exitosamente.');
    } catch (error) {
      console.error('❌ [reprogramarTodo] Error crítico al reprogramar notificaciones:', error);
    }
  },

  /**
   * Programa las notificaciones nativas correspondientes a un recordatorio usando 'timeInterval'.
   */
  async programarNotificacionLocal(recordatorio: Recordatorio): Promise<void> {
    try {
      await this.cancelarNotificacionLocal(recordatorio.id);

      if (recordatorio.activo === 0) {
        return;
      }

      const [horas, minutos] = recordatorio.hora.split(':').map(Number);
      if (isNaN(horas) || isNaN(minutos)) {
        throw new Error(`Formato de hora inválido: ${recordatorio.hora}`);
      }

      const tituloDinamico = recordatorio.cliente_nombre
        ? `Entrega: ${recordatorio.cliente_nombre}`
        : recordatorio.titulo;

      const cuerpoDinamico = recordatorio.cliente_nombre
        ? `${recordatorio.titulo}${recordatorio.descripcion ? ` - ${recordatorio.descripcion}` : ''}`
        : (recordatorio.descripcion ?? '');

      const baseContenido: any = {
        title: tituloDinamico,
        body: cuerpoDinamico,
        sound: true,
        priority: Notifications.AndroidNotificationPriority.MAX,
        categoryIdentifier: 'recordatorio-interactivo',
        channelId: CHANNEL_ID,
        vibrate: [0, 250, 250, 250],
        ...Platform.select({
          ios: {
            interruptionLevel: 'timeSensitive',
          },
        }),
      };

      if (recordatorio.recurrente === 1 && recordatorio.dias_semana) {
        const dias = recordatorio.dias_semana.split(',').map(Number).filter(d => !isNaN(d));

        for (const diaBD of dias) {
          const idNotificacionRecurrente = `rec_semana_id_${recordatorio.id}_${diaBD}`;
          const expoWeekday = diaBD === 7 ? 1 : diaBD + 1; 

          await Notifications.scheduleNotificationAsync({
            identifier: idNotificacionRecurrente,
            content: {
              ...baseContenido,
              data: {
                id: recordatorio.id,
                titulo: recordatorio.titulo,
                descripcion: recordatorio.descripcion,
                cliente_nombre: recordatorio.cliente_nombre || null,
                recurrente: true,
                diaSemanaISO: diaBD,
                hora: recordatorio.hora,
                triggerId: idNotificacionRecurrente,
              },
            } as any,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
              weekday: expoWeekday,
              hour: horas,
              minute: minutos,
              repeats: true,
            } as any,
          });
          console.log(`Programada alarma semanal NATIVA REPETITIVA ID: ${idNotificacionRecurrente} (Día ISO: ${diaBD}, Expo Weekday: ${expoWeekday} a las ${recordatorio.hora})`);
        }
      } else {
        let fechaTrigger: Date;

        if (recordatorio.fecha) {
          const [anio, mes, dia] = recordatorio.fecha.split('-').map(Number);
          // Parsea manualmente localmente
          fechaTrigger = new Date(anio, mes - 1, dia, horas, minutos, 0, 0);
        } else {
          fechaTrigger = new Date();
          fechaTrigger.setHours(horas, minutos, 0, 0);
          if (fechaTrigger.getTime() <= Date.now()) {
            fechaTrigger.setDate(fechaTrigger.getDate() + 1);
          }
        }

        const segs = this.secondsUntil(fechaTrigger);
        if (segs !== null && segs > 0) {
          const idNotificacionUnica = `notificacion_unica_id_${recordatorio.id}`;
          await Notifications.scheduleNotificationAsync({
            identifier: idNotificacionUnica,
            content: {
              ...baseContenido,
              data: {
                id: recordatorio.id,
                titulo: recordatorio.titulo,
                descripcion: recordatorio.descripcion,
                cliente_nombre: recordatorio.cliente_nombre || null,
                recurrente: false,
                hora: recordatorio.hora,
                triggerId: idNotificacionUnica,
              },
            } as any,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
              seconds: segs,
            } as any,
          });
          console.log(`Programada alarma única EXACTA ID: ${idNotificacionUnica} para dentro de ${segs} segundos (${fechaTrigger.toString()})`);
        } else {
          console.log(`Alarma única ID: ${recordatorio.id} no programada por estar en el pasado o ser cero.`);
        }
      }
    } catch (error) {
      console.error(`Error al programar notificación para el recordatorio ${recordatorio.id}:`, error);
      throw error;
    }
  },

  /**
   * Cancela todos los disparadores del sistema operativo para un recordatorio específico.
   */
  async cancelarNotificacionLocal(recordatorioId: number): Promise<void> {
    try {
      const notificaciones = await Notifications.getAllScheduledNotificationsAsync();
      const prefijoRecurrente = `rec_semana_id_${recordatorioId}_`;
      const idUnica = `notificacion_unica_id_${recordatorioId}`;
      const idSnooze = `notificacion_pospuesta_id_${recordatorioId}`;

      const idsACancelar = notificaciones
        .map(n => n.identifier)
        .filter(id => id.startsWith(prefijoRecurrente) || id === idUnica || id === idSnooze);

      await Promise.all(
        idsACancelar.map(id => Notifications.cancelScheduledNotificationAsync(id))
      );

      console.log(`Canceladas todas las alertas del SO para el recordatorio ID: ${recordatorioId}`);
    } catch (error) {
      console.error(`Error al cancelar notificaciones para el recordatorio ${recordatorioId}:`, error);
    }
  },

  /**
   * Concilia los recordatorios activos de la base de datos con las alarmas del sistema operativo.
   */
  async sincronizarRecordatoriosPasados(
    recordatoriosActivosBD: Recordatorio[]
  ): Promise<number[]> {
    try {
      const notificacionesProgramadas = await Notifications.getAllScheduledNotificationsAsync();
      const identificadoresEnSO = new Set(
        notificacionesProgramadas.map((n) => n.identifier)
      );

      const idsDesactivados: number[] = [];

      for (const rec of recordatoriosActivosBD) {
        if (rec.recurrente === 1) continue;

        const idNotificacionBuscada = `notificacion_unica_id_${rec.id}`;
        const idSnoozeBuscado = `notificacion_pospuesta_id_${rec.id}`;

        if (!identificadoresEnSO.has(idNotificacionBuscada) && !identificadoresEnSO.has(idSnoozeBuscado)) {
          idsDesactivados.push(rec.id);
          console.log(
            `Recordatorio único ID ${rec.id} ("${rec.titulo}") expirado — marcando como inactivo.`
          );
        }
      }

      return idsDesactivados;
    } catch (error) {
      console.error('Error al sincronizar recordatorios pasados con el SO:', error);
      return [];
    }
  },

  /**
   * Configura el receptor global de respuestas del sistema operativo.
   */
  configurarReceptores(): void {
    if ((this as any)._receptorConfigurado) return;
    (this as any)._receptorConfigurado = true;

    Notifications.addNotificationReceivedListener(async (notification) => {
      console.log('🔔 Notificación entregada (App abierta):', notification.request.content.title);
    });

    Notifications.addNotificationResponseReceivedListener(async (respuesta) => {
      const idAccion = respuesta.actionIdentifier;
      const datos = respuesta.notification?.request?.content?.data;

      const recordatorioId = datos && datos.id ? Number(datos.id) : null;

      if (idAccion === 'completar') {
        console.log(`Acción "Completar" presionada para recordatorio: ${recordatorioId}`);
        
        try {
          await Notifications.dismissNotificationAsync(respuesta.notification.request.identifier);
        } catch (err) {
          console.warn('No se pudo descartar la notificación original:', err);
        }

        if (recordatorioId) {
          try {
            const hoyISO = fechaActualFormatoISO();
            await recordatorioRepository.update(recordatorioId, {
              fecha_ultimo_cumplimiento: hoyISO,
            });
            console.log(`Recordatorio ${recordatorioId} marcado como completado para hoy (${hoyISO}).`);
            
            // Emitir reprogramación reactiva al confirmar la transacción
            DeviceEventEmitter.emit('REPROGRAM_NOTIFICATIONS');
          } catch (error) {
            console.error('Error al guardar fecha de cumplimiento para recordatorio interactivo:', error);
          }
        } else {
          console.log('Completar presionado en notificación sin ID de recordatorio en base de datos.');
        }
      }
    });
  },
};
