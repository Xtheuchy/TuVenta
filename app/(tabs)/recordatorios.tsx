import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Switch,
  Modal,
  TextInput,
  ScrollView,
  Platform,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { FlashList } from '@shopify/flash-list';
import DateTimePicker from '@react-native-community/datetimepicker';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import Animated, { FadeIn, ZoomIn, useSharedValue, useAnimatedStyle, withTiming, interpolateColor } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { Card } from '@/src/components/ui/Card';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { ClientSelectorModal } from '@/src/components/ClientSelectorModal';
import { useDrawerStore } from '@/src/store/useDrawerStore';
import { useRecordatorios } from '@/src/hooks/useRecordatorios';
import { convertirA12Horas, convertirA24Horas, fechaActualFormatoISO } from '@/src/utils/date';
import type { Recordatorio, Cliente } from '@/src/types/models';

// Lista de días de la semana según estándar ISO (1 = Lunes, 7 = Domingo)
const DIAS_SEMANA_OPCIONES = [
  { valor: 1, label: 'L', nombre: 'Lunes' },
  { valor: 2, label: 'M', nombre: 'Martes' },
  { valor: 3, label: 'M', nombre: 'Miércoles' },
  { valor: 4, label: 'J', nombre: 'Jueves' },
  { valor: 5, label: 'V', nombre: 'Viernes' },
  { valor: 6, label: 'S', nombre: 'Sábado' },
  { valor: 7, label: 'D', nombre: 'Domingo' },
];

interface RecordatorioCardProps {
  readonly recordatorio: Recordatorio;
  readonly onToggle: (recordatorio: Recordatorio) => void;
  readonly onDelete: (id: number) => void;
  readonly onEdit: (recordatorio: Recordatorio) => void;
}

const AnimatedCard = Animated.createAnimatedComponent(Card);

/**
 * Componente de tarjeta de recordatorio optimizado y memoizado.
 * Muestra la hora en formato 12h (AM/PM) usando la función utilitaria convertirA12Horas.
 */
const ComponenteCardRecordatorio = ({ recordatorio, onToggle, onDelete, onEdit }: RecordatorioCardProps) => {
  const manejarToggle = () => onToggle(recordatorio);
  const manejarEditar = () => onEdit(recordatorio);
  const manejarDelete = () => {
    Alert.alert(
      'Eliminar Recordatorio',
      '¿Estás seguro de que deseas eliminar este recordatorio?',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Eliminar', style: 'destructive', onPress: () => onDelete(recordatorio.id) },
      ]
    );
  };

  // Convertir string de días ("1,3,5") a un conjunto para búsquedas rápidas
  const diasActivos = recordatorio.dias_semana
    ? new Set(recordatorio.dias_semana.split(',').map(Number))
    : new Set<number>();

  // Formateo de hora a 12h (AM/PM) para presentación visual
  const horaFormateada = convertirA12Horas(recordatorio.hora);

  // Formateo de la fecha específica para recordatorios de una vez
  const fechaFormateada = recordatorio.fecha
    ? format(new Date(recordatorio.fecha + 'T00:00:00'), "eee, d 'de' MMM", { locale: es })
    : 'Una vez';
  const fechaDisplay = fechaFormateada.charAt(0).toUpperCase() + fechaFormateada.slice(1);

  const estaCompletadoHoy = recordatorio.fecha_ultimo_cumplimiento === fechaActualFormatoISO();

  // Valor compartido para animar suavemente el estado activo/inactivo
  const animacionActivo = useSharedValue(recordatorio.activo === 1 ? 1 : 0);

  React.useEffect(() => {
    animacionActivo.value = withTiming(recordatorio.activo === 1 ? 1 : 0, { duration: 250 });
  }, [recordatorio.activo, animacionActivo]);

  // Estilo animado para desvanecer la opacidad y el color del borde izquierdo de forma suave
  const estiloAnimadoTarjeta = useAnimatedStyle(() => {
    return {
      opacity: estaCompletadoHoy ? 1.0 : (0.6 + animacionActivo.value * 0.4),
      borderLeftColor: estaCompletadoHoy
        ? Colors.success
        : interpolateColor(
            animacionActivo.value,
            [0, 1],
            [Colors.textMuted, Colors.primary]
          ),
    };
  });

  return (
    <Animated.View entering={FadeIn.duration(150)}>
      <AnimatedCard style={[styles.card, estiloAnimadoTarjeta, estaCompletadoHoy && { backgroundColor: 'rgba(46, 125, 50, 0.05)' }]}>
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderLeft}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Text style={[styles.cardTitulo, recordatorio.activo === 0 && styles.textMuted, estaCompletadoHoy && { color: Colors.success }]} numberOfLines={1}>
                {recordatorio.titulo}
              </Text>
              {estaCompletadoHoy && (
                <View style={styles.badgeCompletado}>
                  <Text style={styles.badgeCompletadoText}>Completado</Text>
                </View>
              )}
            </View>
            {recordatorio.cliente_nombre && (
              <View style={styles.clienteRow}>
                <MaterialIcons name="person-outline" size={14} color={Colors.textSecondary} />
                <Text style={styles.clienteText} numberOfLines={1}>
                  {recordatorio.cliente_nombre}
                </Text>
              </View>
            )}
          </View>
          <Switch
            value={recordatorio.activo === 1}
            onValueChange={manejarToggle}
            trackColor={{ false: Colors.border, true: estaCompletadoHoy ? '#C8E6C9' : Colors.primaryLight }}
            thumbColor={recordatorio.activo === 1 ? (estaCompletadoHoy ? Colors.success : Colors.primary) : Colors.bgInput}
          />
        </View>

        {recordatorio.descripcion && (
          <Text style={[styles.cardDescripcion, recordatorio.activo === 0 && styles.textMuted]} numberOfLines={2}>
            {recordatorio.descripcion}
          </Text>
        )}

        <View style={styles.cardFooter}>
          <View style={styles.horaRow}>
            <MaterialIcons
              name="access-time"
              size={16}
              color={estaCompletadoHoy ? Colors.success : (recordatorio.activo === 1 ? Colors.primary : Colors.textMuted)}
            />
            <Text style={[styles.horaText, recordatorio.activo === 0 && styles.textMuted, estaCompletadoHoy && { color: Colors.success }]}>
              {horaFormateada}
            </Text>
          </View>

          {recordatorio.recurrente === 1 ? (
            <View style={styles.diasContainer}>
              {DIAS_SEMANA_OPCIONES.map((dia) => {
                const activo = diasActivos.has(dia.valor);
                return (
                  <View
                    key={dia.valor}
                    style={[
                      styles.diaPill,
                      activo && recordatorio.activo === 1 && (estaCompletadoHoy ? { backgroundColor: Colors.success } : styles.diaPillActivo),
                      activo && recordatorio.activo === 0 && styles.diaPillActivoInactivo,
                    ]}
                  >
                    <Text
                      style={[
                        styles.diaPillText,
                        activo && styles.diaPillTextActivo,
                      ]}
                    >
                      {dia.label}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={[styles.unaVezBadge, estaCompletadoHoy && { backgroundColor: 'rgba(46, 125, 50, 0.12)' }]}>
              <Text style={[styles.unaVezText, estaCompletadoHoy && { color: Colors.success }]}>
                {fechaDisplay}
              </Text>
            </View>
          )}

          <TouchableOpacity onPress={manejarEditar} style={styles.editBtn} activeOpacity={0.7}>
            <MaterialIcons name="edit" size={18} color={estaCompletadoHoy ? Colors.success : Colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity onPress={manejarDelete} style={styles.deleteBtn} activeOpacity={0.7}>
            <MaterialIcons name="delete-outline" size={20} color={Colors.dangerLight} />
          </TouchableOpacity>
        </View>
      </AnimatedCard>
    </Animated.View>
  );
};

// Comparación personalizada para evitar renders de tarjetas que no han cambiado
const sonRecordatoriosIguales = (previo: RecordatorioCardProps, siguiente: RecordatorioCardProps): boolean => {
  return (
    previo.recordatorio.id === siguiente.recordatorio.id &&
    previo.recordatorio.activo === siguiente.recordatorio.activo &&
    previo.recordatorio.titulo === siguiente.recordatorio.titulo &&
    previo.recordatorio.descripcion === siguiente.recordatorio.descripcion &&
    previo.recordatorio.hora === siguiente.recordatorio.hora &&
    previo.recordatorio.recurrente === siguiente.recordatorio.recurrente &&
    previo.recordatorio.dias_semana === siguiente.recordatorio.dias_semana &&
    previo.recordatorio.fecha === siguiente.recordatorio.fecha &&
    previo.recordatorio.cliente_nombre === siguiente.recordatorio.cliente_nombre &&
    previo.recordatorio.fecha_ultimo_cumplimiento === siguiente.recordatorio.fecha_ultimo_cumplimiento
  );
};

const RecordatorioCard = React.memo(ComponenteCardRecordatorio, sonRecordatoriosIguales);

// ────────────────────────────────────────────────────────────────────────────
//  BOTÓN FLOTANTE MEMOIZADO — Aislado del ciclo de re-render de la FlashList
//  para evitar destellos o parpadeos al hacer toggle en las tarjetas.
// ────────────────────────────────────────────────────────────────────────────

interface BotonFlotanteProps {
  readonly deshabilitado?: boolean;
  readonly onPress: () => void;
}

/**
 * Componente del botón flotante "+" completamente aislado.
 * Usa React.memo con comparador personalizado para que SOLO se re-renderice
 * cuando cambie su estado de habilitado/deshabilitado, ignorando cualquier
 * cambio en el arreglo de recordatorios o estado del interruptor de tarjetas.
 */
const ComponenteBotonFlotante = ({ deshabilitado = false, onPress }: BotonFlotanteProps) => (
  <TouchableOpacity
    style={[styles.fab, deshabilitado && styles.fabDisabled]}
    onPress={onPress}
    disabled={deshabilitado}
    activeOpacity={0.85}
  >
    <MaterialIcons name="add" size={28} color="#fff" />
  </TouchableOpacity>
);

// Comparador estricto: solo re-renderizar si cambia el estado de deshabilitado
const sonPropsFABIguales = (previo: BotonFlotanteProps, siguiente: BotonFlotanteProps): boolean => {
  return previo.deshabilitado === siguiente.deshabilitado;
};

const BotonFlotanteCrear = React.memo(ComponenteBotonFlotante, sonPropsFABIguales);

export default function RecordatoriosScreen() {
  const insets = useSafeAreaInsets();
  const openDrawer = useDrawerStore((state) => state.openDrawer);
  const {
    recordatorios,
    loading,
    cargarRecordatorios,
    crearRecordatorio,
    editarRecordatorio,
    conmutarActivo,
    eliminarRecordatorio,
  } = useRecordatorios();

  // Estado para edición: si es null, el modal está en modo "crear"
  const [editandoRecordatorio, setEditandoRecordatorio] = useState<Recordatorio | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await cargarRecordatorios();
    } finally {
      setRefreshing(false);
    }
  }, [cargarRecordatorios]);

  // Estados del Formulario
  const [modalVisible, setModalVisible] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [recurrente, setRecurrente] = useState(false);
  const [diasSeleccionados, setDiasSeleccionados] = useState<number[]>([]);
  const [clienteSeleccionado, setClienteSeleccionado] = useState<Cliente | null>(null);

  // Estados de los Selectores
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [horaDate, setHoraDate] = useState(() => new Date(Date.now() + 6 * 60 * 1000));
  const [fechaDate, setFechaDate] = useState(() => new Date(Date.now() + 6 * 60 * 1000));
  const [clienteModalVisible, setClienteModalVisible] = useState(false);

  // Cargar datos al enfocar (incluye conciliación automática de alarmas expiradas)
  useFocusEffect(
    useCallback(() => {
      cargarRecordatorios();
    }, [cargarRecordatorios])
  );

  const conmutarDia = (diaValor: number) => {
    setDiasSeleccionados((prev) =>
      prev.includes(diaValor) ? prev.filter((d) => d !== diaValor) : [...prev, diaValor]
    );
  };

  const handleTimeChange = (event: any, selectedDate?: Date) => {
    setShowTimePicker(false);
    if (event.type === 'dismissed') return;
    if (selectedDate) {
      setHoraDate(selectedDate);
    }
  };

  const handleDateChange = (event: any, selectedDate?: Date) => {
    setShowDatePicker(false);
    if (event.type === 'dismissed') return;
    if (selectedDate) {
      setFechaDate(selectedDate);
    }
  };

  const limpiarFormulario = () => {
    setTitulo('');
    setDescripcion('');
    setRecurrente(false);
    setDiasSeleccionados([]);
    setClienteSeleccionado(null);
    const fechaHoraDefecto = new Date(Date.now() + 6 * 60 * 1000);
    setHoraDate(fechaHoraDefecto);
    setFechaDate(fechaHoraDefecto);
    setEditandoRecordatorio(null);
  };

  /**
   * Abre el modal en modo edición, pre-rellenando todos los campos del formulario.
   */
  const abrirEditarRecordatorio = useCallback((recordatorio: Recordatorio) => {
    setEditandoRecordatorio(recordatorio);
    setTitulo(recordatorio.titulo);
    setDescripcion(recordatorio.descripcion || '');
    setRecurrente(recordatorio.recurrente === 1);
    setDiasSeleccionados(
      recordatorio.dias_semana
        ? recordatorio.dias_semana.split(',').map(Number)
        : []
    );

    // Parsear la hora "HH:MM" a un objeto Date para el TimePicker
    const [horas, minutos] = recordatorio.hora.split(':').map(Number);
    const fechaHora = new Date();
    fechaHora.setHours(horas, minutos, 0, 0);
    setHoraDate(fechaHora);

    // Pre-seleccionar la fecha del recordatorio si existe
    if (recordatorio.fecha) {
      const [a, m, d] = recordatorio.fecha.split('-').map(Number);
      const f = new Date();
      f.setFullYear(a, m - 1, d);
      setFechaDate(f);
    } else {
      setFechaDate(new Date(Date.now() + 6 * 60 * 1000));
    }

    // Pre-seleccionar cliente si existe
    if (recordatorio.cliente_id && recordatorio.cliente_nombre) {
      setClienteSeleccionado({
        id: recordatorio.cliente_id,
        nombre: recordatorio.cliente_nombre,
        documento: null,
        telefono: null,
        direccion: null,
      });
    } else {
      setClienteSeleccionado(null);
    }

    setModalVisible(true);
  }, []);

  const guardarRecordatorio = async () => {
    if (!titulo.trim()) {
      Alert.alert('Datos Incompletos', 'Por favor ingresa un título para el recordatorio.');
      return;
    }

    if (recurrente && diasSeleccionados.length === 0) {
      Alert.alert('Datos Incompletos', 'Por favor selecciona al menos un día para la recurrencia semanal.');
      return;
    }

    // Usar la función utilitaria para convertir el Date del picker a formato 24h para SQLite
    const horaFormateada = convertirA24Horas(horaDate);

    // Validar que la alarma esté programada al menos 5 minutos en el futuro
    const ahora = new Date();
    const limiteMinimo = new Date(ahora.getTime() + 5 * 60 * 1000); // ahora + 5 minutos

    if (!recurrente) {
      const fechaHoraRecordatorio = new Date(
        fechaDate.getFullYear(),
        fechaDate.getMonth(),
        fechaDate.getDate(),
        horaDate.getHours(),
        horaDate.getMinutes(),
        0,
        0
      );

      if (fechaHoraRecordatorio.getTime() < limiteMinimo.getTime()) {
        Alert.alert(
          'Fecha u Hora Inválida',
          'El recordatorio debe programarse al menos con 5 minutos de anticipación en el futuro.'
        );
        return;
      }
    } else {
      // Para recordatorios recurrentes, verificar si el próximo evento programado está a menos de 5 minutos
      let diaHoyISO = ahora.getDay();
      if (diaHoyISO === 0) diaHoyISO = 7; // Domingo es 7 en ISO

      if (diasSeleccionados.includes(diaHoyISO)) {
        const [horas, minutos] = horaFormateada.split(':').map(Number);
        const proximaHoy = new Date(ahora);
        proximaHoy.setHours(horas, minutos, 0, 0);

        // Si la hora programada para hoy está en el futuro pero a menos de 5 minutos
        if (proximaHoy.getTime() > ahora.getTime() && proximaHoy.getTime() < limiteMinimo.getTime()) {
          Alert.alert(
            'Hora Muy Cercana',
            'Para asegurar que se reciba la notificación, la hora seleccionada para hoy debe programarse al menos con 5 minutos de anticipación.'
          );
          return;
        }
      }
    }

    const datosRecordatorio = {
      cliente_id: clienteSeleccionado ? clienteSeleccionado.id : null,
      titulo: titulo.trim(),
      descripcion: descripcion.trim() || null,
      hora: horaFormateada,
      recurrente: recurrente ? 1 : 0,
      dias_semana: recurrente ? diasSeleccionados.sort().join(',') : null,
      fecha: recurrente ? null : format(fechaDate, 'yyyy-MM-dd'),
      activo: 1,
    };

    try {
      if (editandoRecordatorio) {
        // Modo edición: actualizar el recordatorio existente
        await editarRecordatorio(editandoRecordatorio.id, datosRecordatorio);
        Alert.alert('Éxito', 'Recordatorio actualizado correctamente.');
      } else {
        // Modo creación: crear un nuevo recordatorio
        await crearRecordatorio(datosRecordatorio);
        Alert.alert('Éxito', 'Recordatorio guardado y programado con éxito.');
      }

      setModalVisible(false);
      limpiarFormulario();
    } catch (e: any) {
      Alert.alert('Error al guardar', e.message || 'No se pudo guardar el recordatorio.');
    }
  };

  // Callback congelado para abrir el modal en modo creación.
  // Aislado con useCallback para que el componente BotonFlotanteCrear (React.memo)
  // NO se re-renderice cuando cambian los recordatorios o el estado del toggle.
  const abrirCrearRecordatorio = useCallback(() => {
    limpiarFormulario();
    setModalVisible(true);
  }, []);

  // Corregido: incluir TODAS las funciones de acción en el array de dependencias
  // para evitar cierres estancados (stale closures) en memoria
  const renderItem = useCallback(
    ({ item }: { readonly item: Recordatorio }) => (
      <RecordatorioCard
        recordatorio={item}
        onToggle={conmutarActivo}
        onDelete={eliminarRecordatorio}
        onEdit={abrirEditarRecordatorio}
      />
    ),
    [conmutarActivo, eliminarRecordatorio, abrirEditarRecordatorio]
  );

  const hoy = format(new Date(), "EEE, d 'de' MMM", { locale: es });
  const fechaStr = hoy.charAt(0).toUpperCase() + hoy.slice(1);

  // Hora formateada en 12h para el campo visual del TimePicker en el modal
  const horaPickerDisplay = convertirA12Horas(convertirA24Horas(horaDate));

  // Fecha formateada en español para el campo visual del DatePicker en el modal
  const fechaPickerDisplayRaw = format(fechaDate, "eee, d 'de' MMM", { locale: es });
  const fechaPickerDisplay = fechaPickerDisplayRaw.charAt(0).toUpperCase() + fechaPickerDisplayRaw.slice(1);

  return (
    <Animated.View style={styles.root} entering={FadeIn.duration(200)}>
      {/* Cabecera */}
      <View style={[styles.header, { height: 60 + insets.top, paddingTop: insets.top }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <TouchableOpacity onPress={openDrawer} style={styles.menuBtn}>
            <MaterialIcons name="menu" size={26} color={Colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Recordatorios</Text>
        </View>
        <Text style={styles.headerDate}>{fechaStr}</Text>
      </View>

      {/* Lista Principal con máscaras de gradiente en bordes */}
      {loading && recordatorios.length === 0 ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Cargando alarmas...</Text>
        </View>
      ) : recordatorios.length === 0 ? (
        <ScrollView
          contentContainerStyle={{ flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Colors.primaryLight}
              colors={[Colors.primaryLight]}
            />
          }
        >
          <EmptyState
            icon="alarm"
            title="Sin Recordatorios"
            subtitle="Crea alarmas de alta prioridad para entregas, pagos o deudas de tus clientes."
          />
        </ScrollView>
      ) : (
        <View style={styles.listContainer}>
          {/* Máscara de gradiente superior — ocultamiento suave de 25px */}
          <LinearGradient
            colors={['rgba(244, 246, 250, 1)', 'rgba(244, 246, 250, 0)']}
            style={styles.topGradient}
            pointerEvents="none"
          />
          <FlashList
            data={recordatorios}
            renderItem={renderItem}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyExtractor={(item) => item.id.toString()}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={Colors.primaryLight}
                colors={[Colors.primaryLight]}
              />
            }
          />
          {/* Máscara de gradiente inferior — ocultamiento suave de 25px */}
          <LinearGradient
            colors={['rgba(244, 246, 250, 0)', 'rgba(244, 246, 250, 1)']}
            style={styles.bottomGradient}
            pointerEvents="none"
          />
        </View>
      )}

      {/* Botón Flotante memoizado — inmune a re-renders de la FlashList */}
      <BotonFlotanteCrear
        onPress={abrirCrearRecordatorio}
      />

      {/* Modal Nuevo/Editar Recordatorio */}
      <Modal
        visible={modalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <Animated.View
            style={[
              styles.modalContent,
              { paddingBottom: Math.max(insets.bottom, Spacing.md) }
            ]}
            entering={ZoomIn.duration(180)}
          >
            {/* Header del Modal — dinámico según modo crear/editar */}
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editandoRecordatorio ? 'Editar Recordatorio' : 'Nuevo Recordatorio'}
              </Text>
              <TouchableOpacity onPress={() => { setModalVisible(false); limpiarFormulario(); }} style={styles.closeModalBtn}>
                <MaterialIcons name="close" size={24} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll} showsVerticalScrollIndicator={false}>
              {/* Título */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Título del Recordatorio *</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="Ej: Cobro de pedido, Entrega de gaseosas..."
                  placeholderTextColor={Colors.textMuted}
                  value={titulo}
                  onChangeText={setTitulo}
                  maxLength={60}
                />
              </View>

              {/* Descripción */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Descripción (Opcional)</Text>
                <TextInput
                  style={[styles.textInput, styles.textArea]}
                  placeholder="Detalles adicionales..."
                  placeholderTextColor={Colors.textMuted}
                  value={descripcion}
                  onChangeText={setDescripcion}
                  multiline={true}
                  numberOfLines={3}
                  maxLength={150}
                />
              </View>

              {/* Cliente */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Cliente Asociado (Opcional)</Text>
                {clienteSeleccionado ? (
                  <View style={styles.clienteSeleccionadoCard}>
                    <MaterialIcons name="person" size={20} color={Colors.primary} />
                    <Text style={styles.clienteSeleccionadoNombre} numberOfLines={1}>
                      {clienteSeleccionado.nombre}
                    </Text>
                    <TouchableOpacity onPress={() => setClienteSeleccionado(null)} style={styles.clearClienteBtn}>
                      <MaterialIcons name="cancel" size={20} color={Colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.selectClienteBtn}
                    onPress={() => setClienteModalVisible(true)}
                  >
                    <MaterialIcons name="person-add-alt" size={20} color={Colors.textSecondary} />
                    <Text style={styles.selectClienteText}>Vincular Cliente</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Fecha (Solo si NO es recurrente) */}
              {!recurrente && (
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Fecha de Alarma</Text>
                  <TouchableOpacity style={styles.timePickerBtn} onPress={() => setShowDatePicker(true)}>
                    <MaterialIcons name="calendar-today" size={20} color={Colors.primary} />
                    <Text style={styles.timePickerText}>
                      {fechaPickerDisplay}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Hora — muestra en formato 12h (AM/PM) */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Hora de Alarma</Text>
                <TouchableOpacity style={styles.timePickerBtn} onPress={() => setShowTimePicker(true)}>
                  <MaterialIcons name="access-time" size={22} color={Colors.primary} />
                  <Text style={styles.timePickerText}>
                    {horaPickerDisplay}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Recurrencia */}
              <View style={styles.recurrenciaRow}>
                <View>
                  <Text style={styles.recurrenciaTitle}>Repetir Semanalmente</Text>
                  <Text style={styles.recurrenciaDesc}>Programar la alarma para días específicos</Text>
                </View>
                <Switch
                  value={recurrente}
                  onValueChange={setRecurrente}
                  trackColor={{ false: Colors.border, true: Colors.primaryLight }}
                  thumbColor={recurrente ? Colors.primary : Colors.bgInput}
                />
              </View>

              {/* Burbujas de Días de la Semana */}
              {recurrente && (
                <View style={styles.selectorDiasContainer}>
                  <Text style={styles.inputLabel}>Selecciona los días:</Text>
                  <View style={styles.diasFlexRow}>
                    {DIAS_SEMANA_OPCIONES.map((dia) => {
                      const seleccionado = diasSeleccionados.includes(dia.valor);
                      return (
                        <TouchableOpacity
                          key={dia.valor}
                          style={[
                            styles.diaBurbuja,
                            seleccionado && styles.diaBurbujaSeleccionada,
                          ]}
                          onPress={() => conmutarDia(dia.valor)}
                          activeOpacity={0.7}
                        >
                          <Text
                            style={[
                              styles.diaBurbujaText,
                              seleccionado && styles.diaBurbujaTextSeleccionada,
                            ]}
                          >
                            {dia.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              <View style={{ height: 20 }} />
            </ScrollView>

            {/* Acciones */}
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  setModalVisible(false);
                  limpiarFormulario();
                }}
              >
                <Text style={styles.cancelBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={guardarRecordatorio}>
                <Text style={styles.saveBtnText}>
                  {editandoRecordatorio ? 'Guardar Cambios' : 'Crear Alarma'}
                </Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </Modal>

      {/* Selector de Cliente */}
      <ClientSelectorModal
        visible={clienteModalVisible}
        onClose={() => setClienteModalVisible(false)}
        onSelect={(cliente) => {
          setClienteSeleccionado(cliente);
          setClienteModalVisible(false);
        }}
      />

      {/* DateTimePicker Nivel de Pantalla — Configurado en formato de fecha y de 12h (AM/PM) */}
      {showDatePicker && (
        <DateTimePicker
          value={fechaDate}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={handleDateChange}
        />
      )}

      {showTimePicker && (
        <DateTimePicker
          value={horaDate}
          mode="time"
          is24Hour={false}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={handleTimeChange}
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.bgCard,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  menuBtn: { paddingVertical: 4, paddingRight: 4 },
  headerTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  headerDate: { fontSize: FontSize.sm, color: Colors.textMuted, fontWeight: FontWeight.medium },

  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: Spacing.sm },
  loadingText: { fontSize: FontSize.sm, color: Colors.textSecondary },

  // Contenedor de lista con posición relativa para las máscaras de gradiente absolutas
  listContainer: { flex: 1, position: 'relative' },
  topGradient: { position: 'absolute', top: 0, left: 0, right: 0, height: 25, zIndex: 10 },
  bottomGradient: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 25, zIndex: 10 },

  listContent: { padding: Spacing.md, paddingBottom: 90 },

  // Tarjeta de Recordatorio
  card: {
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderLeftWidth: 4,
    borderLeftColor: Colors.primary,
  },
  cardInactivo: {
    borderLeftColor: Colors.textMuted,
    opacity: 0.6,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  cardHeaderLeft: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  cardTitulo: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  clienteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  clienteText: {
    fontSize: FontSize.sm - 1,
    color: Colors.textSecondary,
    fontWeight: FontWeight.medium,
  },
  cardDescripcion: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginBottom: 12,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  horaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  horaText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.heavy,
    color: Colors.textPrimary,
  },
  editBtn: {
    padding: 6,
    marginLeft: Spacing.xs,
  },
  deleteBtn: {
    padding: 6,
    marginLeft: 2,
  },

  // Recurrencia días
  diasContainer: {
    flexDirection: 'row',
    gap: 3,
  },
  diaPill: {
    width: 20,
    height: 20,
    borderRadius: Radius.full,
    backgroundColor: Colors.bgInput,
    justifyContent: 'center',
    alignItems: 'center',
  },
  diaPillActivo: {
    backgroundColor: Colors.primary,
  },
  diaPillActivoInactivo: {
    backgroundColor: Colors.textMuted,
  },
  diaPillText: {
    fontSize: 9,
    fontWeight: FontWeight.bold,
    color: Colors.textMuted,
  },
  diaPillTextActivo: {
    color: '#fff',
  },
  unaVezBadge: {
    backgroundColor: Colors.bgHighlight,
    borderRadius: Radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  unaVezText: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  textMuted: {
    color: Colors.textMuted,
  },

  // FAB
  fab: {
    position: 'absolute',
    right: Spacing.md,
    bottom: Spacing.md,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  fabDisabled: {
    backgroundColor: Colors.textMuted,
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    maxHeight: '85%',
    paddingBottom: Platform.OS === 'ios' ? 24 : Spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  closeModalBtn: {
    padding: 4,
  },
  modalScroll: {
    padding: Spacing.md,
  },
  inputGroup: {
    marginBottom: Spacing.md,
    gap: 6,
  },
  inputLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
  },
  textInput: {
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  textArea: {
    height: 70,
    textAlignVertical: 'top',
  },

  // Cliente picker
  selectClienteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    borderStyle: 'dashed',
  },
  selectClienteText: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    fontWeight: FontWeight.medium,
  },
  clienteSeleccionadoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.bgHighlight,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  clienteSeleccionadoNombre: {
    flex: 1,
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  clearClienteBtn: {
    padding: 2,
  },

  // Timepicker
  timePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  timePickerText: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },

  // Recurrencia
  recurrenciaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.bgCard,
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    marginTop: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  recurrenciaTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  recurrenciaDesc: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: 2,
  },

  // Selector días
  selectorDiasContainer: {
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
    gap: 8,
  },
  diasFlexRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  diaBurbuja: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.bgInput,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  diaBurbujaSeleccionada: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  diaBurbujaText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
  },
  diaBurbujaTextSeleccionada: {
    color: '#fff',
  },

  // Modal Acciones
  modalActions: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.md,
    paddingVertical: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
  },
  saveBtn: {
    flex: 2,
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: '#fff',
  },
  badgeCompletado: {
    backgroundColor: 'rgba(46, 125, 50, 0.12)',
    borderRadius: Radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeCompletadoText: {
    fontSize: 9,
    fontWeight: FontWeight.bold,
    color: Colors.success,
  },
});
