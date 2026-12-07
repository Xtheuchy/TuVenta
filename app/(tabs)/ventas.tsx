import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, RefreshControl, ActivityIndicator } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { FlashList } from '@shopify/flash-list';
import Animated, { FadeIn } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

import { Colors, FontSize, FontWeight, Radius, Spacing, estadoColor, metodoPagoLabel } from '@/constants/theme';
import { Card } from '@/src/components/ui/Card';
import { Badge } from '@/src/components/ui/Badge';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { useVentas } from '@/src/hooks/useVentas';
import type { Venta } from '@/src/types/models';
import { useDrawerStore } from '@/src/store/useDrawerStore';
import { formatCurrency } from '@/src/utils/format';

interface PropiedadesCardVenta {
  readonly venta: Venta;
  readonly onPress: (id: number) => void;
}

const ComponenteCardVenta = ({ venta, onPress }: PropiedadesCardVenta) => {
  const stColor = estadoColor[venta.estado] ?? Colors.textMuted;
  const fecha = format(new Date(venta.fecha_creacion), "d MMM · HH:mm", { locale: es });
  const manejarPress = () => onPress(venta.id);

  return (
    <TouchableOpacity activeOpacity={0.75} onPress={manejarPress}>
      <Animated.View entering={FadeIn.duration(150)}>
        <Card style={styles.card}>
          <View style={styles.cardTop}>
          <View style={styles.cardLeft}>
            <Text style={styles.numero}>{venta.numero_venta}</Text>
            <View style={styles.clienteRow}>
              <MaterialIcons name="person-outline" size={13} color={Colors.textMuted} />
              <Text style={styles.cliente} numberOfLines={1}>
                {venta.cliente?.nombre ?? 'Cliente general'}
              </Text>
            </View>
          </View>
          <Text style={[styles.total, { color: stColor }]}>{formatCurrency(venta.total)}</Text>
        </View>
        <View style={styles.cardBot}>
          <View style={styles.fechaRow}>
            <MaterialIcons name="schedule" size={12} color={Colors.textMuted} />
            <Text style={styles.fecha}>{fecha}</Text>
          </View>
          <View style={styles.badges}>
            <Badge
              label={metodoPagoLabel[venta.metodo_pago] ?? venta.metodo_pago}
              variant={venta.metodo_pago === 'efectivo' ? 'success' : venta.metodo_pago === 'tarjeta' ? 'info' : 'default'}
            />
            {venta.estado === 'anulado' && <Badge label="Anulado" variant="danger" />}
          </View>
        </View>
        </Card>
      </Animated.View>
    </TouchableOpacity>
  );
};

// Comparación personalizada para evitar re-renderizados inútiles
const sonPropiedadesVentasIguales = (previo: PropiedadesCardVenta, siguiente: PropiedadesCardVenta): boolean => {
  return (
    previo.venta.id === siguiente.venta.id &&
    previo.venta.numero_venta === siguiente.venta.numero_venta &&
    previo.venta.total === siguiente.venta.total &&
    previo.venta.estado === siguiente.venta.estado &&
    previo.venta.metodo_pago === siguiente.venta.metodo_pago &&
    previo.venta.cliente?.nombre === siguiente.venta.cliente?.nombre &&
    previo.venta.fecha_creacion === siguiente.venta.fecha_creacion
  );
};

const VentaCard = React.memo(ComponenteCardVenta, sonPropiedadesVentasIguales);

export default function VentasScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { ventas, isLoadingMore, hasMore, refetch, cargarMas, buscar, query } = useVentas();
  const [refreshing, setRefreshing] = useState(false);
  const openDrawer = useDrawerStore((state) => state.openDrawer);

  useFocusEffect(useCallback(() => { refetch(); }, [refetch]));

  const handleSearch = useCallback((texto: string) => {
    buscar(texto);
  }, [buscar]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    refetch().finally(() => setRefreshing(false));
  }, [refetch]);

  const handlePressDetail = useCallback((id: number) => {
    router.push(`/venta/${id}`);
  }, [router]);

  const renderItem = useCallback(({ item }: { readonly item: Venta }) => (
    <VentaCard venta={item} onPress={handlePressDetail} />
  ), [handlePressDetail]);

  const keyExtractor = useCallback((v: Venta) => String(v.id), []);
  const ItemSeparatorComponent = useCallback(() => <View style={{ height: Spacing.sm }} />, []);

  const hoy = format(new Date(), "EEE, d 'de' MMM", { locale: es });
  const fechaStr = hoy.charAt(0).toUpperCase() + hoy.slice(1);

  return (
    <Animated.View style={styles.root} entering={FadeIn.duration(200)}>
      <View style={[styles.header, { height: 60 + insets.top, paddingTop: insets.top }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <TouchableOpacity onPress={openDrawer} style={styles.menuBtn}>
            <MaterialIcons name="menu" size={26} color={Colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Ventas</Text>
        </View>
        <Text style={styles.headerDate}>{fechaStr}</Text>
      </View>

      <View style={styles.searchWrap}>
        <MaterialIcons name="search" size={20} color={Colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Número de venta o cliente..."
          placeholderTextColor={Colors.textMuted}
          value={query}
          onChangeText={handleSearch}
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => handleSearch('')}>
            <MaterialIcons name="close" size={18} color={Colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.listContainer}>
        <LinearGradient
          colors={['rgba(244, 246, 250, 1)', 'rgba(244, 246, 250, 0)']}
          style={styles.topGradient}
          pointerEvents="none"
        />
        <FlashList
          data={ventas}
          keyExtractor={keyExtractor}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primaryLight} />}
          onEndReached={hasMore ? cargarMas : undefined}
          onEndReachedThreshold={0.3}
          removeClippedSubviews={true}
          ListFooterComponent={
            isLoadingMore
              ? () => <ActivityIndicator style={{ marginVertical: 16 }} color={Colors.primaryLight} />
              : undefined
          }
          ListEmptyComponent={
            <EmptyState
              icon="receipt-long"
              title={query ? 'Sin resultados' : 'Sin ventas aún'}
              subtitle={query ? 'Prueba con otro término' : 'Registra tu primera venta'}
            />
          }
          renderItem={renderItem}
          ItemSeparatorComponent={ItemSeparatorComponent}
        />
        <LinearGradient
          colors={['rgba(244, 246, 250, 0)', 'rgba(244, 246, 250, 1)']}
          style={styles.bottomGradient}
          pointerEvents="none"
        />
      </View>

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
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing.md, backgroundColor: Colors.bgCard, borderBottomWidth: 1, borderBottomColor: Colors.border },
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
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, backgroundColor: Colors.bgInput, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border, margin: Spacing.md, paddingHorizontal: Spacing.md, paddingVertical: 11 },
  searchInput: { flex: 1, fontSize: FontSize.md, color: Colors.textPrimary },
  list: { paddingHorizontal: Spacing.md, paddingTop: 16, paddingBottom: 96 },
  listContainer: { flex: 1, position: 'relative' },
  topGradient: { position: 'absolute', top: 0, left: 0, right: 0, height: 25, zIndex: 10 },
  bottomGradient: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 25, zIndex: 10 },

  card:       { gap: 8 },
  cardTop:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cardLeft:   { flex: 1, gap: 4 },
  cardBot:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  numero:     { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  clienteRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cliente:    { fontSize: FontSize.sm, color: Colors.textSecondary },
  total:      { fontSize: FontSize.lg, fontWeight: FontWeight.heavy },
  fechaRow:   { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fecha:      { fontSize: FontSize.xs, color: Colors.textMuted },
  badges:     { flexDirection: 'row', gap: 6 },
});
