import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, RefreshControl, ActivityIndicator, Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { FlashList } from '@shopify/flash-list';
import Animated, { FadeIn } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { Card } from '@/src/components/ui/Card';
import { Badge } from '@/src/components/ui/Badge';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { useProductos } from '@/src/hooks/useProductos';
import type { Producto } from '@/src/types/models';
import { useDrawerStore } from '@/src/store/useDrawerStore';
import { formatCurrency } from '@/src/utils/format';

interface PropiedadesCardProducto {
  readonly producto: Producto;
  readonly onPress: (id: number) => void;
  readonly onToggleFavorite: (producto: Producto) => void;
}

const ComponenteCardProducto = ({
  producto,
  onPress,
  onToggleFavorite,
}: PropiedadesCardProducto) => {
  const stockBajo = producto.stock <= 0;
  const inactivo = producto.activo === 0;

  const manejarClickCard = () => onPress(producto.id);
  const manejarClickFavorito = () => onToggleFavorite(producto);

  return (
    <Animated.View entering={FadeIn.duration(150)}>
      <Card style={[styles.card, inactivo && { opacity: 0.6 }]}>
      <View style={styles.row}>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={manejarClickCard}
          style={styles.cardClickable}
        >
          <View style={[styles.iconWrap, { backgroundColor: inactivo ? Colors.bgInput : (stockBajo ? `${Colors.dangerLight}15` : `${Colors.primary}15`) }]}>
            <MaterialIcons
              name="inventory-2"
              size={22}
              color={inactivo ? Colors.textMuted : (stockBajo ? Colors.dangerLight : Colors.primaryLight)}
            />
          </View>
          <View style={styles.info}>
            <Text style={styles.nombre} numberOfLines={2} ellipsizeMode="tail">{producto.nombre}</Text>
            <View style={styles.metaRow}>
              <Text style={styles.codigo}>{producto.codigo}</Text>
              {producto.categoria && (
                <>
                  <Text style={styles.sep}>·</Text>
                  <Text style={styles.cat}>{producto.categoria.name}</Text>
                </>
              )}
            </View>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={manejarClickFavorito}
          style={styles.starBtn}
        >
          <MaterialIcons
            name={producto.favorito === 1 ? 'star' : 'star-border'}
            size={24}
            color={producto.favorito === 1 ? '#FFB300' : Colors.textMuted}
          />
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.75}
          onPress={manejarClickCard}
          style={styles.cardPriceClickable}
        >
          <View style={styles.right}>
            <Text style={styles.precio}>{formatCurrency(producto.precio)}</Text>
            <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              {inactivo && <Badge label="Inactivo" variant="default" />}
              <Badge
                label={`${producto.stock} ${producto.unidad?.abbreviation ?? (producto.tipo_medida === 'peso' ? 'kg' : producto.tipo_medida === 'volumen' ? 'L' : 'und')}`}
                variant={stockBajo ? 'danger' : 'success'}
              />
            </View>
          </View>
        </TouchableOpacity>
      </View>
      </Card>
    </Animated.View>
  );
};

// Función de comparación personalizada para evitar diffing inútil del catálogo
const sonPropiedadesProductosIguales = (previo: PropiedadesCardProducto, siguiente: PropiedadesCardProducto): boolean => {
  return (
    previo.producto.id === siguiente.producto.id &&
    previo.producto.nombre === siguiente.producto.nombre &&
    previo.producto.codigo === siguiente.producto.codigo &&
    previo.producto.precio === siguiente.producto.precio &&
    previo.producto.stock === siguiente.producto.stock &&
    previo.producto.activo === siguiente.producto.activo &&
    previo.producto.favorito === siguiente.producto.favorito &&
    previo.producto.categoria?.name === siguiente.producto.categoria?.name &&
    previo.producto.unidad?.abbreviation === siguiente.producto.unidad?.abbreviation
  );
};

const ProductoCard = React.memo(ComponenteCardProducto, sonPropiedadesProductosIguales);

export default function ProductosScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { productos, totalCount, isLoadingMore, hasMore, refetch, buscar, cargarMas, actualizar } = useProductos(false);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const openDrawer = useDrawerStore((state) => state.openDrawer);

  useFocusEffect(useCallback(() => { refetch(); }, [refetch]));

  const handleSearch = useCallback((q: string) => {
    setSearch(q);
    buscar(q);
  }, [buscar]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    refetch().finally(() => setRefreshing(false));
  }, [refetch]);

  const handleToggleFavorite = useCallback((item: Producto) => {
    try {
      actualizar(item.id, { favorito: item.favorito === 1 ? 0 : 1 });
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'No se pudo cambiar el estado de favorito.');
    }
  }, [actualizar]);

  const handlePressDetail = useCallback((id: number) => {
    router.push(`/producto/${id}`);
  }, [router]);

  const renderItem = useCallback(({ item }: { readonly item: Producto }) => (
    <ProductoCard
      producto={item}
      onPress={handlePressDetail}
      onToggleFavorite={handleToggleFavorite}
    />
  ), [handlePressDetail, handleToggleFavorite]);

  const keyExtractor = useCallback((p: Producto) => String(p.id), []);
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
          <View>
            <Text style={styles.headerTitle}>Productos</Text>
            <Text style={styles.subtitle}>{totalCount} total</Text>
          </View>
        </View>
        <Text style={styles.headerDate}>{fechaStr}</Text>
      </View>

      <View style={styles.searchWrap}>
        <MaterialIcons name="search" size={20} color={Colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Nombre, código o código de barras..."
          placeholderTextColor={Colors.textMuted}
          value={search}
          onChangeText={handleSearch}
        />
        {search.length > 0 && (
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
          data={productos}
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
              icon="inventory-2"
              title={search ? 'Sin resultados' : 'Sin productos'}
              subtitle={search ? 'Intenta con otro término' : 'Agrega tu primer producto'}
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
        onPress={() => router.push('/producto/nuevo')}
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
  subtitle: { fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2 },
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
  card: { minHeight: 88, justifyContent: 'center' },
  row:  { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  cardClickable: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, flex: 1 },
  cardPriceClickable: { justifyContent: 'center', alignItems: 'flex-end' },
  starBtn: { paddingHorizontal: Spacing.xs, paddingVertical: Spacing.sm, justifyContent: 'center', alignItems: 'center' },
  iconWrap: { width: 44, height: 44, borderRadius: Radius.md, justifyContent: 'center', alignItems: 'center' },
  info:     { flex: 1, gap: 3 },
  metaRow:  { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nombre:   { fontSize: FontSize.md, fontWeight: FontWeight.semi, color: Colors.textPrimary },
  codigo:   { fontSize: FontSize.xs, color: Colors.textMuted },
  sep:      { fontSize: FontSize.xs, color: Colors.textMuted },
  cat:      { fontSize: FontSize.xs, color: Colors.primaryLight },
  right:    { alignItems: 'flex-end', gap: 6 },
  precio:   { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.accentLight },
});
