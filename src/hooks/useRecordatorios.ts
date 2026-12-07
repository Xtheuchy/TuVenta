import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { recordatorioRepository } from '../database/repositories/recordatorioRepository';
import { notificacionServicio } from '../services/notificacionServicio';
import type { CreateRecordatorioDTO, Recordatorio, UpdateRecordatorioDTO } from '../types/models';
import { fechaActualFormatoISO } from '../utils/date';

/**
 * Hook personalizado para manejar el estado y la lógica de negocio del módulo de recordatorios.
 * Previene condiciones de carrera con bloqueos de concurrencia y escribe comentarios en español.
 *
 * Integra la conciliación automática de recordatorios únicos expirados al cargar la lista,
 * sincronizando el estado de SQLite con las alarmas realmente programadas en el SO.
 */
export function useRecordatorios() {
  const [recordatorios, setRecordatoriosRaw] = useState<Recordatorio[]>([]);
  const [loading, setLoading] = useState(false);

  // Wrapper para garantizar que el estado de recordatorios siempre esté ordenado por fecha de alarma más cercana
  const setRecordatorios = useCallback((
    val: Recordatorio[] | ((prev: Recordatorio[]) => Recordatorio[])
  ) => {
    setRecordatoriosRaw((prev) => {
      const nuevo = typeof val === 'function' ? val(prev) : val;
      return ordenarRecordatorios(nuevo);
    });
  }, []);

  // Semáforo mutable para evitar condiciones de carrera sin forzar re-renders adicionales
  const estaBloqueadoPorConcurrenciaRef = useRef(false);

  /**
   * Carga los recordatorios de la base de datos local de SQLite.
   * Al finalizar, ejecuta la conciliación silenciosa de recordatorios únicos expirados:
   * compara las alarmas activas en SQLite contra las notificaciones realmente programadas
   * en el SO y desactiva las que ya caducaron.
   */
  const cargarRecordatorios = useCallback(async () => {
    setLoading(true);
    try {
      const datos = await recordatorioRepository.findAll();

      // ── Conciliación silenciosa de recordatorios únicos expirados ──
      // Filtramos los que están como activo=1 para pasarlos al servicio de sincronización
      const activosEnBD = datos.filter((r) => r.activo === 1);

      if (activosEnBD.length > 0) {
        const idsExpirados = await notificacionServicio.sincronizarRecordatoriosPasados(activosEnBD);

        if (idsExpirados.length > 0) {
          // Marcar como inactivos en SQLite de forma silenciosa (sin programar/cancelar alarmas)
          for (const id of idsExpirados) {
            await recordatorioRepository.update(id, { activo: 0 });
          }

          // Actualizar la lista en memoria reflejando los cambios de conciliación
          const datosActualizados = datos.map((r) =>
            idsExpirados.includes(r.id) ? { ...r, activo: 0 } : r
          );
          setRecordatorios(datosActualizados);

          console.log(
            `Conciliación completada: ${idsExpirados.length} recordatorio(s) único(s) marcado(s) como inactivo(s).`
          );
          return;
        }
      }

      // Si no hubo conciliación, simplemente actualizar con los datos cargados
      setRecordatorios(datos);
    } catch (error) {
      console.error('Error al cargar recordatorios:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Crea un nuevo recordatorio, lo almacena en SQLite y lo programa en el sistema operativo.
   */
  const crearRecordatorio = useCallback(async (dto: CreateRecordatorioDTO): Promise<Recordatorio | null> => {
    if (estaBloqueadoPorConcurrenciaRef.current) return null;
    estaBloqueadoPorConcurrenciaRef.current = true;
    try {
      // 1. Guardar en base de datos
      const creado = await recordatorioRepository.create(dto);

      // 2. Programar en el sistema operativo si está activo
      if (creado.activo === 1) {
        await notificacionServicio.programarNotificacionLocal(creado);
      }

      // 3. Recargar lista
      const datos = await recordatorioRepository.findAll();
      setRecordatorios(datos);

      return creado;
    } catch (error) {
      console.error('Error al crear recordatorio:', error);
      throw error;
    } finally {
      estaBloqueadoPorConcurrenciaRef.current = false;
    }
  }, []);

  /**
   * Cambia el estado de activo/inactivo de un recordatorio de manera optimista en la interfaz
   * para brindar una respuesta inmediata y suave, y procesa la actualización persistente y del SO en segundo plano.
   */
  const conmutarActivo = useCallback(async (recordatorio: Recordatorio): Promise<void> => {
    if (estaBloqueadoPorConcurrenciaRef.current) return;
    estaBloqueadoPorConcurrenciaRef.current = true;

    // Validación cronológica: si el recordatorio único ya expiró en tiempo real, bloquea el encendido
    if (recordatorio.recurrente === 0 && recordatorio.fecha) {
      const [anio, mes, dia] = recordatorio.fecha.split('-').map(Number);
      const [horas, minutos] = recordatorio.hora.split(':').map(Number);
      const fechaHoraRecordatorio = new Date(anio, mes - 1, dia, horas, minutos, 0, 0);

      // Si está intentando activarlo pero ya pasó el momento actual (caducó)
      if (recordatorio.activo === 0 && fechaHoraRecordatorio.getTime() <= Date.now()) {
        Alert.alert(
          'Recordatorio Vencido',
          'No se puede activar este recordatorio porque la fecha y hora programadas ya pasaron en tiempo real.'
        );

        // Asegurar consistencia física en la base de datos local
        try {
          await recordatorioRepository.update(recordatorio.id, { activo: 0 });
        } catch (error) {
          console.error('Error al forzar inactivo en base de datos:', error);
        }

        // Forzar estado inactivo en la UI
        setRecordatorios((prev) =>
          prev.map((r) => (r.id === recordatorio.id ? { ...r, activo: 0 } : r))
        );
        estaBloqueadoPorConcurrenciaRef.current = false;
        return;
      }
    }

    const hoyISO = fechaActualFormatoISO();
    let nuevoEstadoActivo = recordatorio.activo;
    let nuevaFechaCumplimiento = recordatorio.fecha_ultimo_cumplimiento || null;

    if (recordatorio.activo === 0) {
      // Inactivo -> Activo y pendiente hoy
      nuevoEstadoActivo = 1;
      nuevaFechaCumplimiento = null;
    } else {
      // Activo -> Evaluar si ya está completado hoy
      const completadoHoy = recordatorio.fecha_ultimo_cumplimiento === hoyISO;
      if (completadoHoy) {
        // Ya completado hoy -> Desactivar alarma completamente
        nuevoEstadoActivo = 0;
        nuevaFechaCumplimiento = null;
      } else {
        // Activo y pendiente hoy -> Completar para hoy
        nuevoEstadoActivo = 1;
        nuevaFechaCumplimiento = hoyISO;
      }
    }

    // 1. Actualización Optimista en la interfaz para evitar delay del Switch
    setRecordatorios((prev) =>
      prev.map((r) =>
        r.id === recordatorio.id
          ? { ...r, activo: nuevoEstadoActivo, fecha_ultimo_cumplimiento: nuevaFechaCumplimiento }
          : r
      )
    );

    try {
      // 2. Actualizar base de datos
      const actualizado = await recordatorioRepository.update(recordatorio.id, {
        activo: nuevoEstadoActivo,
        fecha_ultimo_cumplimiento: nuevaFechaCumplimiento,
      });

      if (actualizado) {
        // 3. Cancelar o programar la notificación local en el SO
        if (nuevoEstadoActivo === 1) {
          await notificacionServicio.programarNotificacionLocal(actualizado);
        } else {
          await notificacionServicio.cancelarNotificacionLocal(recordatorio.id);
        }

        // 4. Sincronizar el objeto final desde la base de datos (con posibles relaciones/campos adicionales)
        setRecordatorios((prev) =>
          prev.map((r) => (r.id === recordatorio.id ? actualizado : r))
        );
      } else {
        throw new Error('No se pudo actualizar el recordatorio en la base de datos');
      }
    } catch (error) {
      console.error('Error al cambiar estado de recordatorio:', error);

      // Revertir el estado optimista en caso de falla
      setRecordatorios((prev) =>
        prev.map((r) => (r.id === recordatorio.id ? recordatorio : r))
      );
      throw error;
    } finally {
      estaBloqueadoPorConcurrenciaRef.current = false;
    }
  }, []);

  /**
   * Elimina permanentemente un recordatorio de la base de datos y cancela sus alarmas del SO.
   */
  const eliminarRecordatorio = useCallback(async (id: number): Promise<boolean> => {
    if (estaBloqueadoPorConcurrenciaRef.current) return false;
    estaBloqueadoPorConcurrenciaRef.current = true;
    try {
      // 1. Cancelar en el SO
      await notificacionServicio.cancelarNotificacionLocal(id);

      // 2. Eliminar de base de datos
      const exito = await recordatorioRepository.delete(id);

      if (exito) {
        // 3. Actualizar lista en memoria
        setRecordatorios((prev) => prev.filter((r) => r.id !== id));
      }
      return exito;
    } catch (error) {
      console.error('Error al eliminar recordatorio:', error);
      throw error;
    } finally {
      estaBloqueadoPorConcurrenciaRef.current = false;
    }
  }, []);

  /**
   * Edita un recordatorio existente: actualiza sus datos en SQLite y reprograma la alarma en el SO.
   */
  const editarRecordatorio = useCallback(async (id: number, dto: UpdateRecordatorioDTO): Promise<Recordatorio | null> => {
    if (estaBloqueadoPorConcurrenciaRef.current) return null;
    estaBloqueadoPorConcurrenciaRef.current = true;
    try {
      // 1. Cancelar la notificación previa en el sistema operativo
      await notificacionServicio.cancelarNotificacionLocal(id);

      // 2. Actualizar en base de datos
      const actualizado = await recordatorioRepository.update(id, dto);

      if (actualizado) {
        // 3. Si está activo, reprogramar la alarma con los nuevos datos
        if (actualizado.activo === 1) {
          await notificacionServicio.programarNotificacionLocal(actualizado);
        }

        // 4. Actualizar la lista en memoria sin hacer fetch completo a SQLite
        setRecordatorios((prev) =>
          prev.map((r) => (r.id === id ? actualizado : r))
        );
      }

      return actualizado;
    } catch (error) {
      console.error('Error al editar recordatorio:', error);
      throw error;
    } finally {
      estaBloqueadoPorConcurrenciaRef.current = false;
    }
  }, []);

  return {
    recordatorios,
    loading,
    cargarRecordatorios,
    crearRecordatorio,
    editarRecordatorio,
    conmutarActivo,
    eliminarRecordatorio,
  };
}

/**
 * Calcula la próxima fecha de ocurrencia para un día específico de la semana (1 = Lunes, 7 = Domingo).
 */
function calcularProximaOcurrencia(hora: string, diaSemanaISO: number): Date {
  const [horas, minutos] = hora.split(':').map(Number);
  const ahora = new Date();
  
  const proxima = new Date(ahora);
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

/**
 * Calcula la fecha de la próxima alarma de un recordatorio para poder ordenarlo.
 */
function calcularSiguienteAlarma(r: Recordatorio): Date {
  const ahora = new Date();
  const [horas, minutos] = r.hora.split(':').map(Number);

  if (r.fecha) {
    // Recordatorio único con fecha específica: YYYY-MM-DD
    const [anio, mes, dia] = r.fecha.split('-').map(Number);
    return new Date(anio, mes - 1, dia, horas, minutos, 0, 0);
  }

  // Recordatorio recurrente (semanal o diario)
  if (r.dias_semana) {
    const dias = r.dias_semana.split(',').map(Number).filter((d) => !isNaN(d));
    if (dias.length > 0) {
      let proximaMasCercana: Date | null = null;
      for (const diaBD of dias) {
        const ocurrencia = calcularProximaOcurrencia(r.hora, diaBD);
        if (!proximaMasCercana || ocurrencia.getTime() < proximaMasCercana.getTime()) {
          proximaMasCercana = ocurrencia;
        }
      }
      if (proximaMasCercana) {
        return proximaMasCercana;
      }
    }
  }

  // Fallback / Diario (si no tiene días_semana pero es recurrente, o por defecto)
  const proximaHoy = new Date(ahora);
  proximaHoy.setHours(horas, minutos, 0, 0);
  if (proximaHoy.getTime() <= ahora.getTime()) {
    proximaHoy.setDate(proximaHoy.getDate() + 1);
  }
  return proximaHoy;
}

/**
 * Determina el grupo de ordenamiento para un recordatorio basándose en su estado.
 * Grupos:
 * 1 = Activos pendientes con fecha específica (alta prioridad)
 * 2 = Activos pendientes con solo hora (diarios/semanales, menor prioridad)
 * 3 = Completados hoy (fecha_ultimo_cumplimiento === hoyISO)
 * 4 = Cancelados/Inactivos (activo === 0)
 */
function obtenerGrupo(r: Recordatorio, hoyISO: string): number {
  if (r.activo === 0) {
    return 4; // Cancelados / Inactivos (al final de todo)
  }
  if (r.fecha_ultimo_cumplimiento === hoyISO) {
    return 3; // Completados hoy (después de los pendientes)
  }
  if (!r.fecha) {
    return 2; // Activos pendientes que solo tienen hora (diarios/semanales)
  }
  return 1; // Activos pendientes con fecha y año (los de fecha específica)
}

/**
 * Ordena los recordatorios de manera que:
 * 1. Los activos con fecha específica primero, ordenados por alarma más cercana.
 * 2. Los activos con solo hora (diarios/semanales) después, ordenados por hora más cercana.
 * 3. Los completados hoy a continuación.
 * 4. Los cancelados/inactivos al final de todo.
 */
function ordenarRecordatorios(lista: Recordatorio[]): Recordatorio[] {
  const hoyISO = new Date().toISOString().split('T')[0];

  return [...lista].sort((a, b) => {
    const grupoA = obtenerGrupo(a, hoyISO);
    const grupoB = obtenerGrupo(b, hoyISO);

    if (grupoA !== grupoB) {
      return grupoA - grupoB; // Menor número de grupo primero
    }

    // Si están en el mismo grupo, ordenar por la fecha de alarma más cercana
    const fechaA = calcularSiguienteAlarma(a).getTime();
    const fechaB = calcularSiguienteAlarma(b).getTime();
    return fechaA - fechaB;
  });
}
