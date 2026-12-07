import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import Animated, { FadeIn } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { Card } from '@/src/components/ui/Card';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { useClientes } from '@/src/hooks/useClientes';
import { useDrawerStore } from '@/src/store/useDrawerStore';
import type { Cliente } from '@/src/types/models';

// Paleta de colores para avatares (azules y verdes)
const AVATAR_COLORS = [
  Colors.primaryLight, Colors.accentLight, Colors.primary,
  Colors.accent, Colors.info, Colors.accentDark,
];

function getInitials(nombre: string) {
  return nombre.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase();
}

interface PropiedadesCardCliente {
  readonly cliente: Cliente;
  readonly index: number;
  readonly onPress: (id: number) => void;
}

const ComponenteCardCliente = ({ cliente, index, onPress }: PropiedadesCardCliente) => {
  const color = AVATAR_COLORS[index % AVATAR_COLORS.length];
  const manejarPress = () => onPress(cliente.id);

  return (
    <TouchableOpacity activeOpacity={0.75} onPress={manejarPress}>
      <Animated.View entering={FadeIn.duration(150)}>
        <Card style={styles.card}>
          <View style={styles.row}>
          <View style={[styles.avatar, { backgroundColor: `${color}20`, borderColor: `${color}40`, borderWidth: 1 }]}>
            <Text style={[styles.initials, { color }]}>{getInitials(cliente.nombre)}</Text>
          </View>
          <View style={styles.info}>
            <Text style={styles.nombre} numberOfLines={1} ellipsizeMode="tail">{cliente.nombre}</Text>
            <View style={styles.metaRow}>
              {cliente.documento && (
                <View style={styles.metaItem}>
                  <MaterialIcons name="badge" size={12} color={Colors.textMuted} />
                  <Text style={styles.meta} numberOfLines={1} ellipsizeMode="tail">{cliente.documento}</Text>
                </View>
              )}
              {cliente.telefono && (
                <View style={styles.metaItem}>
                  <MaterialIcons name="phone" size={12} color={Colors.textMuted} />
                  <Text style={styles.meta} numberOfLines={1} ellipsizeMode="tail">{cliente.telefono}</Text>
                </View>
              )}
            </View>
          </View>
          <MaterialIcons name="chevron-right" size={20} color={Colors.border} />
          </View>
        </Card>
      </Animated.View>
    </TouchableOpacity>
  );
};

// Comparación personalizada para evitar renderizados de celdas cuyos datos no cambiaron
const sonPropiedadesClientesIguales = (previo: PropiedadesCardCliente, siguiente: PropiedadesCardCliente): boolean => {
  return (
    previo.index === siguiente.index &&
    previo.cliente.id === siguiente.cliente.id &&
    previo.cliente.nombre === siguiente.cliente.nombre &&
    previo.cliente.documento === siguiente.cliente.documento &&
    previo.cliente.telefono === siguiente.cliente.telefono &&
    previo.cliente.direccion === siguiente.cliente.direccion
  );
};

const ClienteCard = React.memo(ComponenteCardCliente, sonPropiedadesClientesIguales);

export default function ClientesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { clientes, totalCount, isLoadingMore, hasMore, refetch, buscar, cargarMas } = useClientes();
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

  const handlePressDetail = useCallback((id: number) => {
    router.push(`/cliente/${id}`);
  }, [router]);

  const renderItem = useCallback(({ item, index }: { readonly item: Cliente; readonly index: number }) => (
    <ClienteCard cliente={item} index={index} onPress={handlePressDetail} />
  ), [handlePressDetail]);

  const keyExtractor = useCallback((c: Cliente) => String(c.id), []);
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
            <Text style={styles.headerTitle}>Clientes</Text>
            <Text style={styles.subtitle}>{totalCount} registrados</Text>
          </View>
        </View>
        <Text style={styles.headerDate}>{fechaStr}</Text>
      </View>

      <View style={styles.searchWrap}>
        <MaterialIcons name="search" size={20} color={Colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Nombre, documento o teléfono..."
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
          data={clientes}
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
              icon="people"
              title={search ? 'Sin resultados' : 'Sin clientes'}
              subtitle="Agrega tu primer cliente"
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
        onPress={() => router.push('/cliente/nuevo')}
      >
        <MaterialIcons name="person-add" size={24} color="#fff" />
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
  card: { minHeight: 72, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  avatar: { width: 46, height: 46, borderRadius: Radius.full, justifyContent: 'center', alignItems: 'center' },
  initials: { fontSize: FontSize.md, fontWeight: FontWeight.bold },
  info: { flex: 1, gap: 4 },
  nombre: { fontSize: FontSize.md, fontWeight: FontWeight.semi, color: Colors.textPrimary },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  meta: { fontSize: FontSize.xs, color: Colors.textMuted },
});
