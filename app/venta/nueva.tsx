// app/venta/nueva.tsx — Pantalla Nueva Venta con carrito completo
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Keyboard,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import DateTimePicker from '@react-native-community/datetimepicker';

import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { ClientSelectorModal } from '@/src/components/ClientSelectorModal';
import { ProductSelectorModal } from '@/src/components/ProductSelectorModal';
import { CartItem } from '@/src/features/venta/components/CartItem';
import { useNuevaVenta } from '@/src/features/venta/hooks/useNuevaVenta';
import type { MetodoPago } from '@/src/types/models';
import { formatCurrency } from '@/src/utils/format';

/** Calcula los 4 atajos rápidos de efectivo sugeridos en base al total de la venta */
function obtenerAtajosEfectivo(montoTotal: number): number[] {
  if (montoTotal <= 0) return [];
  const atajos = new Set<number>();
  
  // 1. Pago exacto
  atajos.add(Math.round(montoTotal * 100) / 100);
  
  // 2. Siguiente múltiplo de 10
  const mult10 = Math.ceil(montoTotal / 10) * 10;
  if (mult10 > montoTotal) atajos.add(mult10);
  
  // 3. Denominaciones de billetes lógicas superiores
  const billetes = [10, 20, 50, 100, 200];
  for (const b of billetes) {
    if (b > montoTotal) {
      atajos.add(b);
    }
  }
  
  // Si no alcanzamos los 4 atajos, agregamos múltiplos subsiguientes de 10
  let extra = Math.ceil(montoTotal / 10) * 10;
  while (atajos.size < 4) {
    extra += 10;
    atajos.add(extra);
  }
  
  return Array.from(atajos).sort((a, b) => a - b).slice(0, 4);
}

// ── Pill de método de pago ─────────────────────────────────────
interface PropiedadesMetodoPill {
  readonly label: string;
  readonly icon: string;
  readonly value: MetodoPago;
  readonly selected: boolean;
  readonly onPress: () => void;
}

function MetodoPill({
  label,
  icon,
  selected,
  onPress,
}: PropiedadesMetodoPill) {
  return (
    <TouchableOpacity
      style={[styles.pill, selected && styles.pillSelected]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <MaterialIcons
        name={icon as any}
        size={16}
        color={selected ? '#fff' : Colors.textSecondary}
      />
      <Text style={[styles.pillText, selected && styles.pillTextSelected]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

// ── Pantalla principal ─────────────────────────────────────────
export default function NuevaVentaScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const {
    items,
    clienteSeleccionado,
    descuentoPct,
    metodoPago,
    subtotal,
    descuento,
    total,
    isLoading,
    tieneStockInsuficiente,
    showProductModal,
    showClientModal,
    descuentoText,
    montoPagaText,
    vueltoInfo,
    setShowProductModal,
    setShowClientModal,
    setMontoPagaText,
    agregarProducto,
    quitarProducto,
    actualizarCantidad,
    setCliente,
    setMetodoPago,
    handleVentaRapida,
    handleDescuentoChange,
    handleConfirmar,
    handleLimpiarCarrito,
    fechaVenta,
    setFechaVenta,
  } = useNuevaVenta();

  const [showDatePicker, setShowDatePicker] = React.useState(false);
  const [showTimePicker, setShowTimePicker] = React.useState(false);

  const onDateChange = (event: any, selectedDate?: Date) => {
    setShowDatePicker(false);
    if (event.type === 'dismissed') return;
    if (selectedDate) {
      const newDate = new Date(fechaVenta);
      newDate.setFullYear(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
      setFechaVenta(newDate);
    }
  };

  const onTimeChange = (event: any, selectedTime?: Date) => {
    setShowTimePicker(false);
    if (event.type === 'dismissed') return;
    if (selectedTime) {
      const newDate = new Date(fechaVenta);
      newDate.setHours(selectedTime.getHours(), selectedTime.getMinutes());
      setFechaVenta(newDate);
    }
  };

  const manejarConfirmacion = () => {
    handleConfirmar((id) => {
      router.replace(`/venta/${id}`);
    });
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Desvanecimiento fluido sincronizado con la transición de navegación */}
      <Animated.View style={[styles.root, { paddingBottom: insets.bottom }]} entering={FadeIn.duration(200)}>
        {/* ─── Cabecera ─────────────────────────────────────── */}
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
            <MaterialIcons name="arrow-back" size={24} color={Colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Nueva Venta</Text>
          {items.length > 0 ? (
            <TouchableOpacity onPress={handleLimpiarCarrito} style={styles.iconBtn}>
              <MaterialIcons name="delete-outline" size={24} color={Colors.danger} />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 36 }} />
          )}
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* ─── Cliente ──────────────────────────────────────── */}
          <TouchableOpacity
            style={styles.clienteBtn}
            onPress={() => setShowClientModal(true)}
          >
            <View style={styles.clienteIcon}>
              <MaterialIcons name="person" size={20} color={Colors.primaryLight} />
            </View>
            <View style={styles.clienteInfo}>
              <Text style={styles.clienteLabel}>Cliente</Text>
              <Text style={styles.clienteValue} numberOfLines={1}>
                {clienteSeleccionado ? clienteSeleccionado.nombre : 'Cliente general (sin registrar)'}
              </Text>
            </View>
            <MaterialIcons name="chevron-right" size={20} color={Colors.textMuted} />
          </TouchableOpacity>

          {/* ─── Fecha y Hora ─────────────────────────────────── */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Fecha y Hora de Venta</Text>
            <View style={styles.fechaRowSelect}>
              <TouchableOpacity
                style={styles.fechaSelectBtn}
                onPress={() => setShowDatePicker(true)}
                activeOpacity={0.7}
              >
                <MaterialIcons name="calendar-today" size={16} color={Colors.primaryLight} />
                <Text style={styles.fechaSelectText}>
                  {format(fechaVenta, "dd/MM/yyyy", { locale: es })}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.fechaSelectBtn}
                onPress={() => setShowTimePicker(true)}
                activeOpacity={0.7}
              >
                <MaterialIcons name="access-time" size={16} color={Colors.primaryLight} />
                <Text style={styles.fechaSelectText}>
                  {format(fechaVenta, "HH:mm", { locale: es })}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* ─── Lista de productos ────────────────────────────── */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                Productos
                {items.length > 0 && (
                  <Text style={styles.sectionCount}> ({items.length})</Text>
                )}
              </Text>
              <View style={styles.headerButtonsRow}>
                <TouchableOpacity
                  style={styles.quickSaleBtn}
                  onPress={handleVentaRapida}
                  activeOpacity={0.7}
                >
                  <MaterialIcons name="flash-on" size={16} color="#B76E00" />
                  <Text style={styles.quickSaleBtnText}>Selección rápida</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.addProductBtn}
                  onPress={() => setShowProductModal(true)}
                  activeOpacity={0.7}
                >
                  <MaterialIcons name="add" size={18} color="#fff" />
                  <Text style={styles.addProductBtnText}>Agregar</Text>
                </TouchableOpacity>
              </View>
            </View>

            {items.length === 0 ? (
              <TouchableOpacity
                style={styles.emptyCart}
                onPress={() => setShowProductModal(true)}
              >
                <MaterialIcons name="add-shopping-cart" size={40} color={Colors.textMuted} />
                <Text style={styles.emptyCartText}>Toca para agregar productos</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.cartList}>
                {items.map((item) => (
                  <CartItem
                    key={item.producto.id}
                    id={item.producto.id}
                    nombre={item.producto.nombre}
                    precio={item.producto.precio}
                    unidad={item.producto.unidad?.abbreviation ?? (item.producto.tipo_medida === 'peso' ? 'kg' : item.producto.tipo_medida === 'volumen' ? 'L' : 'und')}
                    cantidad={item.cantidad}
                    subtotal={item.subtotal}
                    stock={item.producto.stock}
                    tipoMedida={item.producto.tipo_medida}
                    onIncrease={(id) => {
                      const step = item.producto.tipo_medida === 'unidad' ? 1 : 0.25;
                      actualizarCantidad(id, Math.round((item.cantidad + step) * 100) / 100);
                    }}
                    onDecrease={(id) => {
                      const step = item.producto.tipo_medida === 'unidad' ? 1 : 0.25;
                      actualizarCantidad(id, Math.round((item.cantidad - step) * 100) / 100);
                    }}
                    onRemove={(id) => quitarProducto(id)}
                    onUpdateQty={(id, qty) => actualizarCantidad(id, qty)}
                  />
                ))}
              </View>
            )}
          </View>

          {/* ─── Método de pago ────────────────────────────────── */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Método de Pago</Text>
            <View style={styles.pillRow}>
              <MetodoPill
                label="Efectivo"
                icon="payments"
                value="efectivo"
                selected={metodoPago === 'efectivo'}
                onPress={() => setMetodoPago('efectivo')}
              />
              <MetodoPill
                label="Tarjeta"
                icon="credit-card"
                value="tarjeta"
                selected={metodoPago === 'tarjeta'}
                onPress={() => setMetodoPago('tarjeta')}
              />
              <MetodoPill
                label="Yape"
                icon="qr-code-scanner"
                value="yape"
                selected={metodoPago === 'yape'}
                onPress={() => setMetodoPago('yape')}
              />
            </View>

            {metodoPago === 'efectivo' && (
              <View style={styles.vueltoContainer}>
                <View style={styles.vueltoInputRow}>
                  <Text style={styles.vueltoLabel}>Paga con (S/):</Text>
                  <TextInput
                    style={styles.vueltoInput}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor={Colors.textMuted}
                    value={montoPagaText}
                    onChangeText={setMontoPagaText}
                    selectTextOnFocus
                    maxLength={8}
                  />
                </View>

                {/* Accesos rápidos de billetes lógicos (Smart Cash Shortcuts) */}
                <View style={styles.shortcutsRow}>
                  {obtenerAtajosEfectivo(total).map((monto) => (
                    <TouchableOpacity
                      key={monto}
                      style={styles.shortcutBtn}
                      onPress={() => {
                        setMontoPagaText(String(monto));
                        Keyboard.dismiss();
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.shortcutText}>
                        {monto === total ? 'Exacto' : `S/ ${monto}`}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {vueltoInfo.mostrarResultado && (
                  vueltoInfo.esVueltoSuficiente ? (
                    <View style={styles.vueltoResultRow}>
                      <Text style={styles.vueltoResultLabel}>Vuelto:</Text>
                      <Text style={[styles.vueltoResultValue, { color: Colors.success }]}>
                        {formatCurrency(vueltoInfo.vuelto)}
                      </Text>
                    </View>
                  ) : (
                    <Animated.View style={styles.vueltoResultRow} entering={FadeIn.duration(150)}>
                      <Text style={styles.vueltoResultLabel}>Falta pagar:</Text>
                      <Text style={[styles.vueltoResultValue, { color: Colors.danger }]}>
                        {formatCurrency(vueltoInfo.faltaPagar)}
                      </Text>
                    </Animated.View>
                  )
                )}
              </View>
            )}
          </View>

          {/* ─── Descuento ─────────────────────────────────────── */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Descuento</Text>
            <View style={styles.descuentoRow}>
              <View style={styles.descuentoInput}>
                <TextInput
                  style={styles.descuentoField}
                  placeholder="0"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="decimal-pad"
                  value={descuentoText}
                  onChangeText={handleDescuentoChange}
                  maxLength={5}
                />
                <Text style={styles.descuentoPct}>%</Text>
              </View>
              {descuento > 0 && (
                <Text style={styles.descuentoVal}>
                  Ahorro: {formatCurrency(descuento)}
                </Text>
              )}
            </View>
          </View>

          {/* ─── Resumen de totales ─────────────────────────────── */}
          <View style={styles.totalesCard}>
            <View style={styles.totRow}>
              <Text style={styles.totLabel}>Subtotal</Text>
              <Text style={styles.totVal}>{formatCurrency(subtotal)}</Text>
            </View>
            {descuento > 0 && (
              <View style={styles.totRow}>
                <Text style={styles.totLabel}>Descuento ({descuentoPct}%)</Text>
                <Text style={[styles.totVal, { color: Colors.success }]}>
                  -{formatCurrency(descuento)}
                </Text>
              </View>
            )}
            <View style={[styles.totRow, styles.totGrand]}>
              <Text style={styles.grandLabel}>TOTAL</Text>
              <Text style={styles.grandVal}>{formatCurrency(total)}</Text>
            </View>
          </View>

          {/* ─── Botón confirmar ───────────────────────────────── */}
          <TouchableOpacity
            style={[
              styles.confirmBtn,
              (items.length === 0 || isLoading || tieneStockInsuficiente) && styles.confirmBtnDisabled,
            ]}
            onPress={manejarConfirmacion}
            disabled={items.length === 0 || isLoading || tieneStockInsuficiente}
            activeOpacity={0.8}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <MaterialIcons name="check-circle" size={22} color="#fff" />
            )}
            <Text style={styles.confirmBtnText}>
              {isLoading ? 'Procesando...' : 'Confirmar Venta'}
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {/* ─── Modales ───────────────────────────────────────── */}
        <ProductSelectorModal
          visible={showProductModal}
          onClose={() => setShowProductModal(false)}
          onSelect={(prod, qty) => agregarProducto(prod, qty)}
        />
        <ClientSelectorModal
          visible={showClientModal}
          onClose={() => setShowClientModal(false)}
          onSelect={(cliente) => setCliente(cliente)}
        />

        {showDatePicker && (
          <DateTimePicker
            value={fechaVenta}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            maximumDate={new Date()}
            onChange={onDateChange}
          />
        )}
        {showTimePicker && (
          <DateTimePicker
            value={fechaVenta}
            mode="time"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={onTimeChange}
          />
        )}
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

// ─────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    backgroundColor: Colors.bgCard,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTitle: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  iconBtn: { padding: Spacing.xs, width: 36, alignItems: 'center' },

  // Scroll
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xxl },

  // Cliente
  clienteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  clienteIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: `${Colors.primaryLight}15`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clienteInfo: { flex: 1 },
  clienteLabel: { fontSize: FontSize.xs, color: Colors.textMuted },
  clienteValue: { fontSize: FontSize.md, fontWeight: FontWeight.medium, color: Colors.textPrimary, marginTop: 2 },

  // Sección
  section: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  sectionCount: { fontSize: FontSize.md, fontWeight: FontWeight.regular, color: Colors.textMuted },
  addProductBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  addProductBtnText: { fontSize: FontSize.sm, fontWeight: FontWeight.semi, color: '#fff' },

  // Carrito vacío
  emptyCart: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
  },
  emptyCartText: { fontSize: FontSize.sm, color: Colors.textMuted },

  // Lista carrito
  cartList: { gap: Spacing.sm },

  // Método de pago
  pillRow: { flexDirection: 'row', gap: Spacing.sm },
  pill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgInput,
  },
  pillSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  pillText: { fontSize: FontSize.sm, fontWeight: FontWeight.semi, color: Colors.textSecondary },
  pillTextSelected: { color: '#fff' },

  // Descuento
  descuentoRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  descuentoInput: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    width: 100,
  },
  descuentoField: {
    flex: 1,
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    paddingVertical: 10,
  },
  descuentoPct: { fontSize: FontSize.md, color: Colors.textMuted, fontWeight: FontWeight.bold },
  descuentoVal: { fontSize: FontSize.sm, color: Colors.success, fontWeight: FontWeight.semi },

  // Totales
  totalesCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 8,
  },
  totRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totLabel: { fontSize: FontSize.sm, color: Colors.textSecondary },
  totVal: { fontSize: FontSize.sm, fontWeight: FontWeight.medium, color: Colors.textPrimary },
  totGrand: {
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1.5,
    borderTopColor: Colors.border,
  },
  grandLabel: { fontSize: FontSize.lg, fontWeight: FontWeight.heavy, color: Colors.textPrimary },
  grandVal: { fontSize: FontSize.xxl, fontWeight: FontWeight.heavy, color: Colors.accentLight },

  // Botón confirmar
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: 16,
    marginTop: Spacing.sm,
  },
  confirmBtnDisabled: { opacity: 0.45 },
  confirmBtnText: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: '#fff' },

  // Vueltos Calculator
  vueltoContainer: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    gap: Spacing.xs,
  },
  vueltoInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
  },
  vueltoLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  vueltoInput: {
    flex: 1,
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    textAlign: 'right',
    paddingVertical: 8,
    paddingLeft: Spacing.sm,
  },
  vueltoResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xs,
    marginTop: 4,
  },
  vueltoResultLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semi,
    color: Colors.textSecondary,
  },
  vueltoResultValue: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
  },
  shortcutsRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    justifyContent: 'space-between',
    marginTop: Spacing.xs,
  },
  shortcutBtn: {
    flex: 1,
    backgroundColor: Colors.bgInput,
    paddingVertical: 8,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
  },

  // Botones de cabecera de sección (Productos)
  headerButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  quickSaleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF8E1',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: '#FFE082',
  },
  quickSaleBtnText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semi,
    color: '#B76E00',
  },
  fechaRowSelect: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  fechaSelectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 12,
  },
  fechaSelectText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
});
