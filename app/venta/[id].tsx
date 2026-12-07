// app/venta/[id].tsx — Detalle completo de una Venta
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, FontSize, FontWeight, Radius, Spacing, estadoColor, metodoPagoColor, metodoPagoLabel } from '@/constants/theme';
import { useVentas } from '@/src/hooks/useVentas';
import { compartirComprobante } from '@/src/services/comprobanteService';
import type { DetalleVenta, Venta } from '@/src/types/models';
import { formatCurrency } from '@/src/utils/format';

// ── Fila de info ──────────────────────────────────────────────
function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

// ── Badge de estado ───────────────────────────────────────────
function EstadoBadge({ estado }: { estado: string }) {
  const color = estadoColor[estado] ?? Colors.textMuted;
  const label = estado === 'completado' ? 'COMPLETADO' : 'ANULADO';
  return (
    <View style={[styles.estadoBadge, { backgroundColor: `${color}20`, borderColor: color }]}>
      <MaterialIcons
        name={estado === 'completado' ? 'check-circle' : 'cancel'}
        size={14}
        color={color}
      />
      <Text style={[styles.estadoBadgeText, { color }]}>{label}</Text>
    </View>
  );
}

// ── Pantalla principal ─────────────────────────────────────────
export default function DetalleVentaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { getDetalle, anular } = useVentas();

  const [venta, setVenta] = useState<(Venta & { detalles: DetalleVenta[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const data = await getDetalle(Number(id));
        if (active) {
          setVenta(data as any);
        }
      } catch (e: any) {
        if (active) {
          setError(e.message || 'Error al cargar la venta');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id, getDetalle]);

  const handleAnular = () => {
    Alert.alert(
      'Anular Venta',
      '¿Seguro que deseas anular esta venta? El stock de los productos será restaurado.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Anular Venta',
          style: 'destructive',
          onPress: async () => {
            try {
              await anular(Number(id));
              setVenta((prev) => (prev ? { ...prev, estado: 'anulado' } : null));
              Alert.alert('Éxito', 'La venta ha sido anulada correctamente.');
            } catch (e: any) {
              Alert.alert('Error', e.message || 'No se pudo anular la venta.');
            }
          },
        },
      ]
    );
  };

  const handleCompartir = async () => {
    if (!venta) return;
    setSharing(true);
    try {
      await compartirComprobante(venta as any);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'No se pudo generar el comprobante.');
    } finally {
      setSharing(false);
    }
  };

  // ── Estados de carga / error ──────────────────────────────
  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (error || !venta) {
    return (
      <View style={styles.centered}>
        <MaterialIcons name="error-outline" size={48} color={Colors.danger} />
        <Text style={styles.errorTitle}>{error || 'Venta no encontrada'}</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Volver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const fecha = format(
    new Date(venta.fecha_creacion),
    "d 'de' MMMM, yyyy 'a las' HH:mm",
    { locale: es }
  );

  const fechaVenta = new Date(venta.fecha.replace(' ', 'T'));
  const ahora = new Date();
  const diferenciaHoras = (ahora.getTime() - fechaVenta.getTime()) / (1000 * 60 * 60);
  const esAnulable = diferenciaHoras <= 24;

  const mpColor = metodoPagoColor[venta.metodo_pago] ?? Colors.textMuted;
  const mpLabel = metodoPagoLabel[venta.metodo_pago] ?? venta.metodo_pago;

  // Desvanecimiento fluido sincronizado con la transición de navegación
  return (
    <Animated.View style={[styles.root, { paddingBottom: insets.bottom }]} entering={FadeIn.duration(200)}>
      {/* ─── Cabecera ──────────────────────────────────────── */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <MaterialIcons name="arrow-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{venta.numero_venta}</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* ─── Estado y fecha ────────────────────────────────── */}
        <View style={styles.card}>
          <View style={styles.cardTopRow}>
            <EstadoBadge estado={venta.estado} />
            <View style={[styles.metodoBadge, { backgroundColor: `${mpColor}18`, borderColor: mpColor }]}>
              <Text style={[styles.metodoBadgeText, { color: mpColor }]}>{mpLabel}</Text>
            </View>
          </View>
          <Text style={styles.fechaText}>{fecha}</Text>
        </View>

        {/* ─── Cliente ───────────────────────────────────────── */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Cliente</Text>
          <View style={styles.clienteRow}>
            <View style={styles.clienteAvatar}>
              <MaterialIcons name="person" size={20} color={Colors.primaryLight} />
            </View>
            <Text style={styles.clienteNombre}>
              {venta.cliente?.nombre ?? 'Cliente General'}
            </Text>
          </View>
          {venta.cliente?.documento && (
            <Text style={styles.clienteDoc}>
              Doc: {venta.cliente.documento}
            </Text>
          )}
        </View>

        {/* ─── Detalle de productos ──────────────────────────── */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Productos vendidos</Text>
          {venta.detalles && venta.detalles.length > 0 ? (
            venta.detalles.map((det, i) => {
              const raw = det as any;
              const nombre = raw.producto_nombre ?? det.producto?.nombre ?? `Producto #${det.producto_id}`;
              // Unidad de medida: viene del JOIN como unidad_abbreviation o fallback por tipo_medida
              const tipoMedida: string = raw.producto_tipo_medida ?? det.producto?.tipo_medida ?? 'unidad';
              const unidadAbrev: string =
                raw.unidad_abbreviation ??
                det.producto?.unidad?.abbreviation ??
                (tipoMedida === 'peso' ? 'kg' : tipoMedida === 'volumen' ? 'L' : 'und');

              return (
                <View
                  key={det.id}
                  style={[styles.detalleRow, i > 0 && styles.detalleRowBorder]}
                >
                  <View style={styles.detalleLeft}>
                    <Text style={styles.detalleName}>{nombre}</Text>
                    <Text style={styles.detalleMeta}>
                      {det.cantidad} {unidadAbrev} × {formatCurrency(det.precio_unitario)}
                    </Text>
                  </View>
                  <Text style={styles.detalleSub}>{formatCurrency(det.subtotal)}</Text>
                </View>
              );
            })
          ) : (
            <Text style={styles.noDetalles}>Sin detalle disponible</Text>
          )}
        </View>

        {/* ─── Totales ───────────────────────────────────────── */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Resumen de pago</Text>
          <InfoRow label="Subtotal" value={formatCurrency(venta.subtotal)} />
          {venta.descuento > 0 && (
            <InfoRow label="Descuento" value={`-${formatCurrency(venta.descuento)}`} />
          )}
          <View style={[styles.infoRow, styles.totalRow]}>
            <Text style={styles.totalLabel}>Total pagado</Text>
            <Text style={styles.totalValue}>{formatCurrency(venta.total)}</Text>
          </View>
        </View>

        {/* ─── Botones de Acción ────────────────────────────────── */}
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.shareBtn, sharing && styles.btnDisabled]}
            onPress={handleCompartir}
            disabled={sharing}
            activeOpacity={0.8}
          >
            {sharing ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <MaterialIcons name="share" size={20} color="#fff" />
            )}
            <Text style={styles.shareBtnText}>Compartir Comprobante</Text>
          </TouchableOpacity>

          {venta.estado === 'completado' && (
            <TouchableOpacity
              style={[styles.anularBtn, !esAnulable && styles.btnDisabled]}
              onPress={esAnulable ? handleAnular : undefined}
              activeOpacity={esAnulable ? 0.8 : 1}
            >
              <MaterialIcons name="cancel" size={20} color="#fff" />
              <Text style={styles.anularBtnText}>
                {esAnulable ? 'Anular esta venta' : 'No anulable (Límite 24h)'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </Animated.View>
  );
}

// ─────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: Spacing.md, padding: Spacing.xl },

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
  headerTitle: { fontSize: FontSize.xl, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  iconBtn: { padding: Spacing.xs, width: 36, alignItems: 'center' },

  content: { padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xxl },

  // Card base
  card: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    gap: Spacing.sm,
  },
  cardTitle: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },

  // Estado y método
  estadoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  estadoBadgeText: { fontSize: FontSize.xs, fontWeight: FontWeight.bold },
  metodoBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  metodoBadgeText: { fontSize: FontSize.xs, fontWeight: FontWeight.bold },
  fechaText: { fontSize: FontSize.sm, color: Colors.textMuted },

  // Cliente
  clienteRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  clienteAvatar: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: `${Colors.primaryLight}18`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clienteNombre: { fontSize: FontSize.md, fontWeight: FontWeight.semi, color: Colors.textPrimary },
  clienteDoc: { fontSize: FontSize.sm, color: Colors.textMuted, marginLeft: 44 },

  // Detalle productos
  detalleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  detalleRowBorder: { borderTopWidth: 1, borderTopColor: Colors.borderLight },
  detalleLeft: { flex: 1, gap: 2 },
  detalleName: { fontSize: FontSize.md, fontWeight: FontWeight.medium, color: Colors.textPrimary },
  detalleMeta: { fontSize: FontSize.sm, color: Colors.textMuted },
  detalleSub: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  noDetalles: { fontSize: FontSize.sm, color: Colors.textMuted, textAlign: 'center', paddingVertical: Spacing.sm },

  // Totales
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  infoLabel: { fontSize: FontSize.sm, color: Colors.textSecondary },
  infoValue: { fontSize: FontSize.sm, fontWeight: FontWeight.medium, color: Colors.textPrimary },
  totalRow: { marginTop: 6, paddingTop: 10, borderTopWidth: 1.5, borderTopColor: Colors.border },
  totalLabel: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  totalValue: { fontSize: FontSize.xl, fontWeight: FontWeight.heavy, color: Colors.accentLight },

  // Botones de Acción
  actions: { gap: Spacing.sm, marginTop: Spacing.sm },
  btnDisabled: { opacity: 0.6 },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.accent,
    borderRadius: Radius.md,
    paddingVertical: 14,
  },
  shareBtnText: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: '#fff' },

  anularBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.danger,
    borderRadius: Radius.md,
    paddingVertical: 14,
  },
  anularBtnText: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: '#fff' },

  // Error
  errorTitle: { fontSize: FontSize.lg, color: Colors.textPrimary, textAlign: 'center' },
  backBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 12,
    borderRadius: Radius.md,
    marginTop: Spacing.sm,
  },
  backBtnText: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: '#fff' },
});
