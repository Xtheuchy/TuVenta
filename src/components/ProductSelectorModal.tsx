import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, Modal, StyleSheet, TouchableOpacity, TextInput, Keyboard, ActivityIndicator } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { productoRepository } from '@/src/database/repositories/productoRepository';
import type { Producto } from '@/src/types/models';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';
import { FlashList } from '@shopify/flash-list';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelect: (producto: Producto, cantidad: number) => void;
}

export function ProductSelectorModal({ visible, onClose, onSelect }: Props) {
  // Control de estados de la búsqueda predictiva (en español)
  const [busqueda, setBusqueda] = useState('');
  const [recomendados, setRecomendados] = useState<Producto[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [selectedProducto, setSelectedProducto] = useState<Producto | null>(null);
  const [qtyInput, setQtyInput] = useState('1');
  const [focusedSearch, setFocusedSearch] = useState(false);

  // Referencia para limpiar y controlar timers (evita memory leaks)
  const timeoutBusqueda = useRef<any>(null);

  // Inicialización limpia al abrir y limpieza estricta al desmontar o cerrar
  useEffect(() => {
    if (visible) {
      setBusqueda('');
      setSelectedProducto(null);
      setRecomendados([]);
      setBuscando(false);
      setFocusedSearch(false);
    }
    return () => {
      if (timeoutBusqueda.current) {
        clearTimeout(timeoutBusqueda.current);
      }
    };
  }, [visible]);

  // Consulta predictiva asíncrona optimizada por índices en SQLite (cláusula LIKE parametrizada)
  const ejecutarBusqueda = async (queryStr: string) => {
    const limpia = queryStr.trim();
    if (!limpia) {
      setRecomendados([]);
      return;
    }
    setBuscando(true);
    try {
      const resultados = await productoRepository.search(limpia, 15, undefined, true);

      // Efecto Atómico de Escaneo Directo: si el código coincide de forma EXACTA
      const coincidenciaExacta = resultados.find(
        p => p.codigo.toLowerCase() === limpia.toLowerCase()
      );
      if (coincidenciaExacta && coincidenciaExacta.stock > 0) {
        onSelect(coincidenciaExacta, 1);
        setBusqueda('');
        setRecomendados([]);
        Keyboard.dismiss();
        onClose();
        return;
      }

      setRecomendados(resultados);
    } catch (err) {
      console.warn('Error en búsqueda predictiva:', err);
    } finally {
      setBuscando(false);
    }
  };

  // Manejo de entrada de teclado con Debounce de 180ms para proteger accesos al disco en SQLite
  const manejarCambioTexto = (text: string) => {
    setBusqueda(text);

    if (timeoutBusqueda.current) {
      clearTimeout(timeoutBusqueda.current);
    }

    timeoutBusqueda.current = setTimeout(() => {
      ejecutarBusqueda(text);
    }, 180);
  };

  const limpiarBusqueda = () => {
    setBusqueda('');
    setRecomendados([]);
    setBuscando(false);
    if (timeoutBusqueda.current) {
      clearTimeout(timeoutBusqueda.current);
    }
  };

  const renderProductItem = useCallback(({ item }: { readonly item: Producto }) => {
    const esFavorito = item.favorito === 1;
    const esStockBajo = item.stock <= 5;
    const avatarBg = esFavorito
      ? '#FFF8E1'
      : (esStockBajo ? '#FFF3E0' : '#E3F2FD');
    const avatarIconColor = esFavorito
      ? '#FFB300'
      : (esStockBajo ? Colors.warning : Colors.primary);
    const avatarIcon = esFavorito
      ? 'star'
      : 'inventory-2';

    const stockColor = esStockBajo ? Colors.warning : Colors.success;
    const stockBg = esStockBajo ? '#FFF3E0' : '#E8F5E9';

    return (
      <TouchableOpacity
        style={[
          styles.productCard,
          esStockBajo ? styles.productCardWarning : styles.productCardNormal
        ]}
        activeOpacity={0.75}
        onPress={() => {
          setSelectedProducto(item);
          setQtyInput(item.tipo_medida === 'unidad' ? '1' : '1.0');
        }}
      >
        {/* Indicador de color lateral basado en stock */}
        <View style={[
          styles.cardBorderStrip, 
          { backgroundColor: esStockBajo ? Colors.warning : Colors.successLight }
        ]} />

        <View style={styles.cardContent}>
          {/* Avatar del producto */}
          <View style={[styles.avatarWrap, { backgroundColor: avatarBg }]}>
            <MaterialIcons name={avatarIcon} size={20} color={avatarIconColor} />
          </View>

          {/* Detalles del producto */}
          <View style={styles.itemInfo}>
            <View style={styles.titleRow}>
              <Text style={styles.itemName} numberOfLines={1}>
                {item.nombre}
              </Text>
              {esFavorito && (
                <MaterialIcons name="star" size={16} color="#FFB300" style={{ marginLeft: 4 }} />
              )}
            </View>
            
            <View style={styles.metaRow}>
              <Text style={styles.codeText}>{item.codigo}</Text>
              <Text style={styles.bullet}>·</Text>
              {item.categoria && (
                <>
                  <View style={styles.categoryBadge}>
                    <Text style={styles.categoryText}>{item.categoria.name}</Text>
                  </View>
                  <Text style={styles.bullet}>·</Text>
                </>
              )}
              <View style={[styles.stockPill, { backgroundColor: stockBg }]}>
                <Text style={[styles.stockPillText, { color: stockColor }]}>
                  {item.stock} {item.unidad?.abbreviation ?? 'und'}
                </Text>
              </View>
            </View>
          </View>

          {/* Caja de precio */}
          <View style={styles.priceContainer}>
            <Text style={styles.priceSymbol}>S/</Text>
            <Text style={styles.priceValue}>{item.precio.toFixed(2)}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  }, []);

  const renderSeparator = useCallback(() => <View style={styles.separator} />, []);

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Animated.View style={styles.content} entering={ZoomIn.duration(200)}>
          {/* Drag Handle superior para simular Bottom Sheet */}
          <View style={styles.dragHandle} />

          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Seleccionar Producto</Text>
              <Text style={styles.subtitle}>Busca o escanea un código para agregar</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <MaterialIcons name="close" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Input de búsqueda premium con brillo reactivo */}
          <View style={[styles.searchWrap, focusedSearch && styles.searchWrapFocused]}>
            <MaterialIcons 
              name="search" 
              size={22} 
              color={focusedSearch ? Colors.primaryLight : Colors.textMuted} 
            />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar producto por nombre o código..."
              placeholderTextColor={Colors.textMuted}
              value={busqueda}
              onChangeText={manejarCambioTexto}
              onFocus={() => setFocusedSearch(true)}
              onBlur={() => setFocusedSearch(false)}
              autoFocus
            />
            {buscando ? (
              <ActivityIndicator size="small" color={Colors.primary} style={styles.loader} />
            ) : busqueda.length > 0 ? (
              <TouchableOpacity onPress={limpiarBusqueda} style={styles.clearBtn}>
                <MaterialIcons name="close" size={18} color={Colors.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Alternancia fluida entre Empty State y Listado sin parpadeos síncronos en teclado */}
          {busqueda.trim() === '' || recomendados.length === 0 ? (
            <Animated.View style={styles.emptyContainer} entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)}>
              <View style={styles.emptyIconWrap}>
                <MaterialIcons 
                  name={busqueda.trim() ? "search-off" : "shopping-basket"} 
                  size={36} 
                  color={Colors.textMuted} 
                />
              </View>
              <Text style={styles.emptyTitle}>
                {busqueda.trim() ? 'Sin resultados' : 'Buscador de Productos'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {busqueda.trim() 
                  ? 'No encontramos productos que coincidan con tu búsqueda.' 
                  : 'Escribe el nombre o código, o escanea el código de barras.'}
              </Text>
            </Animated.View>
          ) : (
            <Animated.View style={{ flex: 1 }} entering={FadeIn.duration(200)}>
              <FlashList<Producto>
                data={recomendados.filter((p: Producto) => p.stock > 0)}
                keyExtractor={(p: Producto) => String(p.id)}
                contentContainerStyle={styles.list}
                renderItem={renderProductItem}
                ItemSeparatorComponent={renderSeparator}
                {...({ estimatedItemSize: 70 } as any)}
              />
            </Animated.View>
          )}
        </Animated.View>
      </View>

      {/* Sub-modal para ingresar cantidad */}
      <Modal
        visible={selectedProducto !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedProducto(null)}
      >
        <View style={styles.subOverlay}>
          <Animated.View style={styles.subContent} entering={ZoomIn.duration(200)}>
            {/* Header del modal de cantidad */}
            <View style={styles.subHeader}>
              <View style={styles.subHeaderIcon}>
                <MaterialIcons name="add-shopping-cart" size={24} color={Colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.subTitle} numberOfLines={1}>
                  {selectedProducto?.nombre}
                </Text>
                <Text style={styles.subSubtitle}>
                  Código: {selectedProducto?.codigo}
                </Text>
              </View>
            </View>

            {/* Fila de información de stock y precio */}
            <View style={styles.subMetaGrid}>
              <View style={styles.subMetaCol}>
                <Text style={styles.subMetaLabel}>Stock Disponible</Text>
                <Text style={styles.subMetaVal}>
                  {selectedProducto?.stock} {selectedProducto?.unidad?.abbreviation ?? (selectedProducto?.tipo_medida === 'peso' ? 'kg' : selectedProducto?.tipo_medida === 'volumen' ? 'L' : 'und')}
                </Text>
              </View>
              <View style={styles.subMetaCol}>
                <Text style={styles.subMetaLabel}>Precio Unitario</Text>
                <Text style={[styles.subMetaVal, { color: Colors.accentLight }]}>
                  S/ {selectedProducto?.precio.toFixed(2)}
                </Text>
              </View>
            </View>

            {/* Fila de controles de cantidad */}
            <View style={styles.subQtyControl}>
              <TouchableOpacity
                style={styles.subQtyBtn}
                activeOpacity={0.7}
                onPress={() => {
                  const val = parseFloat(qtyInput) || 0;
                  const step = selectedProducto?.tipo_medida === 'unidad' ? 1 : 0.25;
                  setQtyInput(String(Math.max(step, Math.round((val - step) * 100) / 100)));
                }}
              >
                <MaterialIcons name="remove" size={22} color={Colors.textPrimary} />
              </TouchableOpacity>
              
              <View style={styles.subQtyInputWrap}>
                <TextInput
                  style={styles.subQtyInput}
                  value={qtyInput}
                  onChangeText={(text) => {
                    const formatted = text.replace(',', '.');
                    if (formatted === '' || /^\d*\.?\d*$/.test(formatted)) {
                      setQtyInput(formatted);
                    }
                  }}
                  keyboardType="decimal-pad"
                  autoFocus
                  selectTextOnFocus
                />
                <Text style={styles.subQtyUnit}>
                  {selectedProducto?.unidad?.abbreviation ?? (selectedProducto?.tipo_medida === 'peso' ? 'kg' : selectedProducto?.tipo_medida === 'volumen' ? 'L' : 'und')}
                </Text>
              </View>
              
              <TouchableOpacity
                style={styles.subQtyBtn}
                activeOpacity={0.7}
                onPress={() => {
                  const val = parseFloat(qtyInput) || 0;
                  const step = selectedProducto?.tipo_medida === 'unidad' ? 1 : 0.25;
                  setQtyInput(String(Math.round((val + step) * 100) / 100));
                }}
              >
                <MaterialIcons name="add" size={22} color={Colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {/* Fila de total calculado en tiempo real */}
            {selectedProducto && (
              <View style={styles.subTotalRow}>
                <Text style={styles.subTotalLabel}>Total a agregar:</Text>
                <Text style={styles.subTotalValue}>
                  S/ {((parseFloat(qtyInput) || 0) * selectedProducto.precio).toFixed(2)}
                </Text>
              </View>
            )}

            {/* Alerta de exceso de stock */}
            {selectedProducto &&
              (parseFloat(qtyInput) || 0) > selectedProducto.stock && (
                <View style={styles.errorAlert}>
                  <MaterialIcons name="warning" size={16} color={Colors.danger} />
                  <Text style={styles.stockError}>
                    Supera el stock disponible ({selectedProducto.stock})
                  </Text>
                </View>
              )}

            {/* Acciones */}
            <View style={styles.subButtons}>
              <TouchableOpacity
                style={[styles.subBtn, styles.subBtnCancel]}
                onPress={() => setSelectedProducto(null)}
              >
                <Text style={styles.subBtnCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.subBtn,
                  styles.subBtnConfirm,
                  selectedProducto &&
                  (parseFloat(qtyInput) || 0) > selectedProducto.stock &&
                  styles.subBtnDisabled,
                ]}
                disabled={
                  selectedProducto !== null &&
                  (parseFloat(qtyInput) || 0) > selectedProducto.stock
                }
                onPress={() => {
                  if (!selectedProducto) return;
                  const val = parseFloat(qtyInput);
                  if (!isNaN(val) && val > 0) {
                    if (val > selectedProducto.stock) {
                      return;
                    }
                    onSelect(selectedProducto, val);
                    setSelectedProducto(null);
                    onClose();
                  }
                }}
              >
                <Text style={styles.subBtnConfirmText}>Agregar</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { 
    flex: 1, 
    backgroundColor: 'rgba(13, 27, 42, 0.4)', 
    justifyContent: 'flex-end' 
  },
  content: { 
    backgroundColor: Colors.bg, 
    height: '85%', 
    borderTopLeftRadius: Radius.xl, 
    borderTopRightRadius: Radius.xl, 
    padding: Spacing.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 24,
  },
  dragHandle: {
    width: 40,
    height: 4,
    backgroundColor: Colors.border,
    borderRadius: Radius.full,
    alignSelf: 'center',
    marginBottom: Spacing.sm,
  },
  header: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    marginBottom: Spacing.md,
    marginTop: Spacing.xs,
  },
  title: { 
    fontSize: FontSize.lg, 
    fontWeight: FontWeight.bold, 
    color: Colors.textPrimary 
  },
  subtitle: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: 2,
  },
  closeBtn: { 
    width: 32,
    height: 32,
    borderRadius: Radius.full,
    backgroundColor: Colors.bgInput,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchWrap: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: Spacing.sm, 
    backgroundColor: Colors.bgInput, 
    borderRadius: Radius.md, 
    borderWidth: 1, 
    borderColor: Colors.border, 
    paddingHorizontal: Spacing.md, 
    height: 48,
    marginBottom: Spacing.md,
  },
  searchWrapFocused: {
    borderColor: Colors.primaryLight,
    backgroundColor: '#fff',
  },
  searchInput: { 
    flex: 1, 
    fontSize: FontSize.md, 
    color: Colors.textPrimary,
    height: '100%',
  },
  loader: {
    marginRight: 2,
  },
  clearBtn: {
    padding: 4,
  },
  list: { 
    paddingBottom: Spacing.xxl 
  },
  separator: { 
    height: Spacing.sm 
  },
  
  // Tarjetas premium de productos
  productCard: {
    flexDirection: 'row',
    borderRadius: Radius.lg,
    backgroundColor: Colors.bgCard,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  productCardNormal: {
    borderColor: Colors.borderLight,
  },
  productCardWarning: {
    borderColor: '#FFE0B2',
  },
  cardBorderStrip: {
    width: 4,
    height: '100%',
  },
  cardContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  avatarWrap: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemInfo: { 
    flex: 1, 
    gap: 4 
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemName: { 
    fontSize: FontSize.md, 
    fontWeight: FontWeight.semi, 
    color: Colors.textPrimary,
    maxWidth: '90%',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  codeText: { 
    fontSize: FontSize.xs, 
    color: Colors.textMuted,
    fontWeight: FontWeight.medium,
  },
  bullet: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  categoryBadge: {
    backgroundColor: Colors.bgInput,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  categoryText: {
    fontSize: FontSize.xs - 1,
    color: Colors.textSecondary,
    fontWeight: FontWeight.medium,
  },
  stockPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  stockPillText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
  },
  priceContainer: {
    alignItems: 'flex-end',
    backgroundColor: Colors.bgHighlight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radius.md,
  },
  priceSymbol: {
    fontSize: FontSize.xs - 1,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  priceValue: { 
    fontSize: FontSize.md, 
    fontWeight: FontWeight.bold, 
    color: Colors.accentLight 
  },

  // Empty State Premium
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl,
    paddingHorizontal: Spacing.lg,
  },
  emptyIconWrap: {
    width: 80,
    height: 80,
    borderRadius: Radius.full,
    backgroundColor: Colors.bgInput,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  emptyTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  emptySubtitle: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },

  // Sub-modal de cantidad rediseñado
  subOverlay: {
    flex: 1,
    backgroundColor: 'rgba(13, 27, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  subContent: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    width: '92%',
    maxWidth: 360,
    borderWidth: 1,
    borderColor: Colors.border,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    gap: Spacing.md,
  },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    paddingBottom: Spacing.sm,
  },
  subHeaderIcon: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: Colors.bgHighlight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  subTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  subSubtitle: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: 2,
  },
  subMetaGrid: {
    flexDirection: 'row',
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    gap: Spacing.xs,
  },
  subMetaCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subMetaLabel: {
    fontSize: FontSize.xs - 1,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    fontWeight: FontWeight.bold,
    marginBottom: 4,
  },
  subMetaVal: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  subQtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  subQtyBtn: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    backgroundColor: Colors.bgInput,
    borderWidth: 1,
    borderColor: Colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  subQtyInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.bgHighlight,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
    paddingHorizontal: Spacing.sm,
    height: 48,
  },
  subQtyInput: {
    flex: 1,
    textAlign: 'center',
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  subQtyUnit: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
    marginLeft: 4,
  },
  subTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingTop: Spacing.sm,
  },
  subTotalLabel: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    fontWeight: FontWeight.semi,
  },
  subTotalValue: {
    fontSize: FontSize.lg,
    color: Colors.successLight,
    fontWeight: FontWeight.bold,
  },
  errorAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#FFEBEE',
    paddingVertical: 6,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.sm,
  },
  stockError: {
    fontSize: FontSize.xs,
    color: Colors.danger,
    fontWeight: FontWeight.bold,
  },
  subButtons: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  subBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subBtnCancel: {
    backgroundColor: Colors.bgInput,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  subBtnCancelText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semi,
    color: Colors.textSecondary,
  },
  subBtnConfirm: {
    backgroundColor: Colors.primary,
  },
  subBtnConfirmText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: '#fff',
  },
  subBtnDisabled: {
    backgroundColor: Colors.border,
    opacity: 0.5,
  },
});
