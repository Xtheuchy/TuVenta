import React, { useCallback } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  TouchableOpacity, RefreshControl,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

import { Colors, FontSize, FontWeight, Radius, Spacing, metodoPagoColor, metodoPagoLabel, estadoColor } from '@/constants/theme';
import { Card } from '@/src/components/ui/Card';
import { Badge } from '@/src/components/ui/Badge';
import { useVentasHoy } from '@/src/hooks/useVentas';
import { useProductos } from '@/src/hooks/useProductos';
import type { Venta, Producto } from '@/src/types/models';
import { useDrawerStore } from '@/src/store/useDrawerStore';
import { formatCurrency } from '@/src/utils/format';

type MIName = React.ComponentProps<typeof MaterialIcons>['name'];

// ── Stat Card ───────────────────────────────────────────────
function StatCard({ label, value, icon, color }: { label: string; value: string; icon: MIName; color: string }) {
  return (
    <Card style={[styles.statCard, { borderLeftColor: color, borderLeftWidth: 3 }]}>
      <View style={[styles.statIcon, { backgroundColor: `${color}20` }]}>
        <MaterialIcons name={icon} size={20} color={color} />
      </View>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </Card>
  );
}

// ── Fila de venta reciente ───────────────────────────────────
function VentaRow({ venta }: { venta: Venta }) {
  const stColor = estadoColor[venta.estado] ?? Colors.textMuted;
  const mpColor = metodoPagoColor[venta.metodo_pago] ?? Colors.textMuted;
  return (
    <View style={styles.ventaRow}>
      <View style={styles.ventaLeft}>
        <Text style={styles.ventaNum}>{venta.numero_venta}</Text>
        <Text style={styles.ventaHora}>
          {format(new Date(venta.fecha_creacion), 'HH:mm')}
        </Text>
      </View>
      <View style={styles.ventaRight}>
        <Text style={[styles.ventaTotal, { color: stColor }]}>{formatCurrency(venta.total)}</Text>
        <View style={[styles.mpBadge, { backgroundColor: `${mpColor}20` }]}>
          <Text style={[styles.mpLabel, { color: mpColor }]}>
            {metodoPagoLabel[venta.metodo_pago]}
          </Text>
        </View>
      </View>
    </View>
  );
}

// ── Pantalla ─────────────────────────────────────────────────
export default function DashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { ventas, resumen, refetch } = useVentasHoy();
  const { getBajoStock } = useProductos();
  const [productosAlerta, setProductosAlerta] = React.useState<Producto[]>([]);
  const [refreshing, setRefreshing] = React.useState(false);
  const openDrawer = useDrawerStore((state) => state.openDrawer);

  const cargarAlertas = useCallback(async () => {
    try {
      const data = await getBajoStock();
      setProductosAlerta(data || []);
    } catch (err) {
      console.warn('Error al cargar alertas de stock:', err);
    }
  }, [getBajoStock]);

  useFocusEffect(
    useCallback(() => {
      refetch();
      cargarAlertas();
    }, [refetch, cargarAlertas])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refetch(), cargarAlertas()]);
    setRefreshing(false);
  }, [refetch, cargarAlertas]);

  const hoy = format(new Date(), "EEE, d 'de' MMM", { locale: es });
  const fechaStr = hoy.charAt(0).toUpperCase() + hoy.slice(1);

  return (
    <Animated.View style={styles.root} entering={FadeIn.duration(200)}>
      {/* Header */}
      <View style={[styles.header, { height: 60 + insets.top, paddingTop: insets.top }]}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={openDrawer} style={styles.menuBtn}>
            <MaterialIcons name="menu" size={26} color={Colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Inicio</Text>
        </View>
        <Text style={styles.headerDate}>{fechaStr}</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh}
            tintColor={Colors.primaryLight} colors={[Colors.primaryLight]} />
        }
      >
        {/* Stats */}
        <Text style={styles.sectionTitle}>Resumen de hoy</Text>
        <View style={styles.statsGrid}>
          <StatCard label="Ventas"     value={String(resumen.totalVentas)}        icon="shopping-cart"  color={Colors.primaryLight} />
          <StatCard label="Ingresos"   value={formatCurrency(resumen.montoTotal)}            icon="attach-money"   color={Colors.accentLight} />
          <StatCard label="Promedio"   value={formatCurrency(resumen.ticketPromedio)}         icon="trending-up"    color={Colors.warning} />
          <StatCard
            label="Stock bajo"
            value={String(productosAlerta.length)}
            icon="warning-amber"
            color={productosAlerta.length > 0 ? Colors.dangerLight : Colors.successLight}
          />
        </View>

        {/* Alertas de stock */}
        {productosAlerta.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Stock bajo</Text>
            <Card style={styles.alertCard}>
              {productosAlerta.slice(0, 5).map((p, i) => (
                <View key={p.id} style={[styles.alertRow, i < Math.min(productosAlerta.length, 5) - 1 && styles.alertDivider]}>
                  <MaterialIcons name="inventory-2" size={16} color={Colors.textMuted} />
                  <Text style={styles.alertName} numberOfLines={1}>{p.nombre}</Text>
                  <Badge label={`${p.stock} ${p.unidad?.abbreviation ?? (p.tipo_medida === 'peso' ? 'kg' : p.tipo_medida === 'volumen' ? 'L' : 'und')}`} variant="danger" />
                </View>
              ))}
              {productosAlerta.length > 5 && (
                <TouchableOpacity onPress={() => router.push('/(tabs)/productos')}>
                  <Text style={styles.verMas}>Ver {productosAlerta.length - 5} más</Text>
                </TouchableOpacity>
              )}
            </Card>
          </>
        )}

        {/* Ventas recientes */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Ventas de hoy</Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/ventas')}>
            <Text style={styles.verTodas}>Ver todas</Text>
          </TouchableOpacity>
        </View>

        {ventas.length === 0 ? (
          <Card style={styles.emptyCard}>
            <MaterialIcons name="receipt-long" size={36} color={Colors.textMuted} />
            <Text style={styles.emptyText}>Sin ventas por ahora</Text>
            <Text style={styles.emptySub}>Registra tu primera venta del día</Text>
          </Card>
        ) : (
          <Card padding={0} style={styles.ventasCard}>
            {ventas.slice(0, 8).map((v, i) => (
              <View key={v.id}>
                <VentaRow venta={v} />
                {i < Math.min(ventas.length, 8) - 1 && <View style={styles.divider} />}
              </View>
            ))}
          </Card>
        )}

        <View style={{ height: 80 }} />
      </ScrollView>

      {/* Floating Action Button */}
      <TouchableOpacity
        style={styles.fab}
        activeOpacity={0.85}
        onPress={() => router.push('/venta/nueva')}
      >
        <MaterialIcons name="add" size={26} color="#fff" />
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.bgCard,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  menuBtn: { paddingVertical: 4, paddingRight: 4 },
  headerTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  headerDate: { fontSize: FontSize.sm, color: Colors.textMuted, fontWeight: FontWeight.medium },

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
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 8,
  },

  scroll: { paddingHorizontal: Spacing.md, paddingTop: Spacing.md },

  sectionTitle: { fontSize: FontSize.sm, fontWeight: FontWeight.semi, color: Colors.textSecondary, marginBottom: Spacing.sm, marginTop: Spacing.sm, textTransform: 'uppercase', letterSpacing: 0.8 },
  sectionRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: Spacing.sm },
  verTodas:     { fontSize: FontSize.sm, color: Colors.primaryLight },
  verMas:       { fontSize: FontSize.sm, color: Colors.primaryLight, textAlign: 'center', paddingTop: Spacing.sm },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  statCard:  { flex: 1, minWidth: '45%', gap: 6 },
  statIcon:  { width: 36, height: 36, borderRadius: Radius.md, justifyContent: 'center', alignItems: 'center' },
  statValue: { fontSize: FontSize.xl, fontWeight: FontWeight.heavy },
  statLabel: { fontSize: FontSize.xs, color: Colors.textMuted },

  alertCard: { gap: 0 },
  alertRow:  { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 10 },
  alertDivider: { borderBottomWidth: 1, borderBottomColor: Colors.border },
  alertName: { flex: 1, fontSize: FontSize.md, color: Colors.textPrimary },

  emptyCard: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.xl },
  emptyText: { fontSize: FontSize.lg, fontWeight: FontWeight.semi, color: Colors.textSecondary },
  emptySub:  { fontSize: FontSize.sm, color: Colors.textMuted },

  ventasCard: { overflow: 'hidden' },
  ventaRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing.md, paddingVertical: 13 },
  ventaLeft:  { gap: 2 },
  ventaRight: { alignItems: 'flex-end', gap: 4 },
  ventaNum:   { fontSize: FontSize.md, fontWeight: FontWeight.semi, color: Colors.textPrimary },
  ventaHora:  { fontSize: FontSize.xs, color: Colors.textMuted },
  ventaTotal: { fontSize: FontSize.md, fontWeight: FontWeight.bold },
  mpBadge:    { paddingHorizontal: 8, paddingVertical: 2, borderRadius: Radius.full },
  mpLabel:    { fontSize: FontSize.xs, fontWeight: FontWeight.semi },
  divider:    { height: 1, backgroundColor: Colors.border, marginHorizontal: Spacing.md },
});
