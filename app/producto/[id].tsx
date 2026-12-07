import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState, useRef } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  ActivityIndicator,
  Alert, KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView, StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';

import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { Badge } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { Input } from '@/src/components/ui/Input';
import { Select } from '@/src/components/ui/Select';
import { productoRepository } from '@/src/database/repositories/productoRepository';
import { useCategorias, useMeasurementUnits } from '@/src/hooks/useCatalogos';
import { useProductos } from '@/src/hooks/useProductos';
import type { Producto } from '@/src/types/models';

interface FormValues {
  nombre: string;
  codigo: string;
  precio: string;
  stock: string;
  category_id: string;
  unit_id: string;
  activo: string;
}

const ESTADO_OPTS = [
  { label: 'Activo', value: '1' },
  { label: 'Inactivo', value: '0' },
];

export default function DetalleProductoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { actualizar, eliminar } = useProductos();
  const { categorias } = useCategorias();
  const { units } = useMeasurementUnits();

  // Referencias para encadenamiento de teclado nativo
  const precioInputRef = useRef<TextInput>(null);

  // Estado local para revelación progresiva de inventario
  const [controlarInventario, setControlarInventario] = useState<boolean>(false);

  const [producto, setProducto] = useState<Producto | null>(null);
  const [loading, setLoading] = useState(true);
  const [editMode, setEditMode] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const { control, handleSubmit, reset, setValue, getValues, watch, formState: { errors, isSubmitting } } = useForm<FormValues>({
    defaultValues: {
      nombre: '', codigo: '', precio: '',
      stock: '0', category_id: '', unit_id: '',
      activo: '1',
    }
  });

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const p = await productoRepository.findById(Number(id));
        if (active) {
          setProducto(p);
          if (p) {
            setControlarInventario(p.stock > 0);
            reset({
              nombre: p.nombre, codigo: p.codigo,
              precio: String(p.precio),
              stock: String(p.stock),
              category_id: p.category_id ? String(p.category_id) : '',
              unit_id: p.unit_id ? String(p.unit_id) : '',
              activo: String(p.activo),
            });
          }
        }
      } catch (err) {
        console.warn('Error al cargar producto:', err);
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
  }, [id, reset]);

  const handleToggleFavorite = async () => {
    if (!producto) return;
    try {
      const nuevoFavorito = producto.favorito === 1 ? 0 : 1;
      const actualizado = await actualizar(producto.id, { favorito: nuevoFavorito });
      setProducto(actualizado);
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'No se pudo cambiar el estado de favorito.');
    }
  };

  const categoryOptions = categorias.map(c => ({ label: c.name, value: String(c.id) }));

  // Buscar la abreviatura de la unidad seleccionada actualmente
  const selectedUnitId = watch('unit_id');
  const selectedUnit = units.find(u => String(u.id) === String(selectedUnitId));
  const currentAbbr = (() => {
    if (!selectedUnit) return 'und';
    if (selectedUnit.type === 'masa') return 'kg';
    if (selectedUnit.type === 'volumen') return 'L';
    return 'und';
  })();



  // Sanitizar el input de stock en tiempo real según la unidad elegida
  const manejarCambioStock = (text: string, onChange: (v: string) => void) => {
    if (currentAbbr === 'und') {
      onChange(text.replace(/[^0-9]/g, ''));
    } else {
      onChange(text.replace(',', '.'));
    }
  };

  const onSubmit = async (data: FormValues) => {
    try {
      await actualizar(Number(id), {
        nombre: data.nombre.trim(), codigo: data.codigo.trim(),
        precio: parseFloat(data.precio) || 0,
        stock: controlarInventario ? (parseFloat(data.stock) || 0) : 0,
        category_id: data.category_id ? parseInt(data.category_id) : null,
        unit_id: data.unit_id ? parseInt(data.unit_id) : null,
        activo: parseInt(data.activo),
      });
      setEditMode(false);
      router.back();
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'No se pudo actualizar.');
    }
  };

  const handleEliminar = async () => {
    if (!producto) return;
    const hasSales = await productoRepository.hasSales(producto.id);
    if (hasSales) {
      setShowDeleteModal(true);
    } else {
      Alert.alert(
        'Eliminar producto',
        `¿Estás seguro de que deseas eliminar permanentemente "${producto.nombre}"?`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Eliminar',
            style: 'destructive',
            onPress: async () => {
              try {
                await eliminar(producto.id);
                router.back();
              } catch (e: any) {
                Alert.alert('Error', e.message ?? 'No se pudo eliminar el producto.');
              }
            },
          },
        ]
      );
    }
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color={Colors.primary} /></View>;
  }
  if (!producto) {
    return <View style={styles.center}><Text style={styles.notFound}>Producto no encontrado</Text></View>;
  }

  const stockBajo = producto.stock <= 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Desvanecimiento fluido sincronizado con la transición de navegación */}
      <Animated.View style={styles.root} entering={FadeIn.duration(200)}>
        {/* Header */}
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
            <MaterialIcons name="arrow-back" size={22} color={Colors.textSecondary} />
          </TouchableOpacity>
          <Text style={styles.title} numberOfLines={1}>{producto.nombre}</Text>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.iconBtn} onPress={handleToggleFavorite}>
              <MaterialIcons
                name={producto.favorito === 1 ? 'star' : 'star-border'}
                size={22}
                color={producto.favorito === 1 ? '#FFB300' : Colors.textSecondary}
              />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={() => setEditMode(e => !e)}>
              <MaterialIcons name={editMode ? 'close' : 'edit'} size={20} color={Colors.primary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={handleEliminar}>
              <MaterialIcons name="delete-outline" size={20} color={Colors.danger} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* Resumen si no está en modo edición */}
          {!editMode && (
            <View style={styles.summary}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Estado</Text>
                <Badge
                  label={producto.activo ? 'Activo' : 'Inactivo'}
                  variant={producto.activo ? 'success' : 'default'}
                />
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Precio venta</Text>
                <Text style={styles.summaryPrice}>S/ {producto.precio.toFixed(2)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Stock actual</Text>
                <Badge
                  label={`${producto.stock} ${producto.unidad?.abbreviation ?? (producto.tipo_medida === 'peso' ? 'kg' : producto.tipo_medida === 'volumen' ? 'L' : 'und')}`}
                  variant={stockBajo ? 'danger' : 'success'}
                />
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Código</Text>
                <Text style={styles.summaryVal}>{producto.codigo}</Text>
              </View>
              {producto.categoria && (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Categoría</Text>
                  <Text style={styles.summaryVal}>{producto.categoria.name}</Text>
                </View>
              )}
              <Button label="Editar producto" onPress={() => setEditMode(true)} variant="secondary" fullWidth style={{ marginTop: Spacing.md }} />
            </View>
          )}

          {/* Formulario de edición */}
          {editMode && (
            <>
              <Text style={styles.section}>Información básica</Text>
              <Controller control={control} name="nombre" rules={{ required: 'Requerido' }}
                render={({ field: { onChange, value } }) => (
                  <Input
                    label="Nombre *"
                    value={value}
                    onChangeText={onChange}
                    error={errors.nombre?.message}
                    maxLength={100}
                    autoFocus={true}
                    returnKeyType="next"
                    onSubmitEditing={() => precioInputRef.current?.focus()}
                  />
                )}
              />
              <Controller control={control} name="codigo" rules={{ required: 'Requerido' }}
                render={({ field: { onChange, value } }) => (
                  <Input label="Código *" value={value} onChangeText={onChange} error={errors.codigo?.message} maxLength={30} />
                )}
              />
              <Controller control={control} name="category_id"
                render={({ field: { onChange, value } }) => (
                  <Select label="Categoría" placeholder="Sin categoría" options={categoryOptions} value={value} onChange={v => onChange(String(v))} />
                )}
              />

              {/* Burbujas de Selección Horizontal de Unidad (reemplaza Select de unidad y tipo_medida) */}
              <Controller
                control={control}
                name="unit_id"
                render={({ field: { onChange, value } }) => {
                  const selectedUnit = units.find(u => String(u.id) === String(value));
                  const currentAbbr = (() => {
                    if (selectedUnit) {
                      if (selectedUnit.type === 'masa') return 'kg';
                      if (selectedUnit.type === 'volumen') return 'L';
                      return 'und';
                    }
                    // Resiliencia/Fallback para productos antiguos con unit_id NULL o mientras cargan las unidades
                    if (producto) {
                      if (producto.tipo_medida === 'peso') return 'kg';
                      if (producto.tipo_medida === 'volumen') return 'L';
                    }
                    return 'und';
                  })();

                  return (
                    <View style={styles.bubbleContainer}>
                      <Text style={styles.bubbleLabel}>Unidad de medida *</Text>
                      <View style={styles.bubbleRow}>
                        {[
                          { label: 'und', desc: 'Unidad', icon: 'widgets' },
                          { label: 'kg', desc: 'Peso (kg)', icon: 'scale' },
                          { label: 'L', desc: 'Volumen (L)', icon: 'local-drink' },
                        ].map((opt) => {
                          const seleccionado = currentAbbr === opt.label;
                          return (
                            <TouchableOpacity
                              key={opt.label}
                              style={[styles.bubble, seleccionado && styles.bubbleSelected]}
                              onPress={() => {
                                const matched = units.find(u => u.abbreviation === opt.label);
                                if (matched) {
                                  onChange(String(matched.id));
                                  
                                  // Sanitización reactiva: truncar decimales
                                  if (opt.label === 'und') {
                                    const currentStock = getValues('stock') || '0';
                                    const truncated = String(Math.floor(parseFloat(currentStock) || 0));
                                    setValue('stock', truncated);
                                  }
                                }
                              }}
                              activeOpacity={0.7}
                            >
                              <MaterialIcons
                                name={opt.icon as any}
                                size={16}
                                color={seleccionado ? '#fff' : Colors.textSecondary}
                              />
                              <View>
                                <Text style={[styles.bubbleText, seleccionado && styles.bubbleTextSelected]}>
                                  {opt.label}
                                </Text>
                                <Text style={[styles.bubbleSub, seleccionado && styles.bubbleSubSelected]}>
                                  {opt.desc}
                                </Text>
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  );
                }}
              />

              <Text style={styles.section}>Precios</Text>
              <Controller control={control} name="precio"
                rules={{
                  required: 'Requerido',
                  pattern: { value: /^\d+(\.\d{0,2})?$/, message: 'Número inválido' },
                  validate: val => parseFloat(val) > 0 || 'Debe ser mayor a 0'
                }}
                render={({ field: { onChange, value } }) => (
                  <Input
                    ref={precioInputRef}
                    label="Precio *"
                    value={value}
                    onChangeText={onChange}
                    keyboardType="decimal-pad"
                    error={errors.precio?.message}
                    maxLength={10}
                    left={<Text style={styles.currency}>S/</Text>}
                  />
                )}
              />

              <Text style={styles.section}>Inventario</Text>
              
              {/* Switch de control de stock */}
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchLabel}>¿Controlar Inventario?</Text>
                  <Text style={styles.switchSub}>Habilita el seguimiento de stock físico</Text>
                </View>
                <Switch
                  value={controlarInventario}
                  onValueChange={(val) => {
                    setControlarInventario(val);
                    if (!val) {
                      setValue('stock', '0');
                    }
                  }}
                  trackColor={{ false: Colors.border, true: Colors.primary }}
                  thumbColor={Platform.OS === 'android' ? '#fff' : undefined}
                />
              </View>

              {/* Revelación Progresiva del Input de Stock */}
              {controlarInventario && (
                <Animated.View entering={FadeIn.duration(150)}>
                  <Controller control={control} name="stock"
                    rules={{
                      pattern: { value: /^\d+(\.\d{0,2})?$/, message: 'Número inválido (ej: 10 o 10.50)' }
                    }}
                    render={({ field: { onChange, value } }) => (
                      <Input
                        label="Stock"
                        value={value}
                        onChangeText={(text) => manejarCambioStock(text, onChange)}
                        keyboardType={currentAbbr === 'und' ? 'number-pad' : 'decimal-pad'}
                        error={errors.stock?.message}
                        maxLength={10}
                      />
                    )}
                  />
                </Animated.View>
              )}

              <Text style={styles.section}>Estado</Text>
              <Controller control={control} name="activo"
                render={({ field: { onChange, value } }) => (
                  <Select label="Estado" options={ESTADO_OPTS} value={value} onChange={v => onChange(String(v))} />
                )}
              />

              <Button label="Guardar cambios" onPress={handleSubmit(onSubmit)} loading={isSubmitting} fullWidth style={styles.saveBtn} />
            </>
          )}

          <View style={{ height: insets.bottom + Spacing.lg }} />
        </ScrollView>
      </Animated.View>

      {/* Modal de confirmación segura de eliminación */}
      <Modal
        visible={showDeleteModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowDeleteModal(false);
          setDeleteConfirmText('');
        }}
      >
        <View style={styles.modalOverlay}>
          <Animated.View style={styles.modalContent} entering={ZoomIn.duration(180)}>
            <View style={styles.modalHeader}>
              <MaterialIcons name="warning" size={30} color={Colors.danger} />
              <Text style={styles.modalTitle}>Confirmación de Seguridad</Text>
            </View>
            <Text style={styles.modalWarningText}>
              Este producto tiene ventas registradas. Si continúas, se eliminará el producto y **todas las ventas/reportes asociados** a él de forma permanente.
            </Text>
            <Text style={styles.modalInstructionText}>
              Para confirmar, escribe exactamente la siguiente frase (respetando mayúsculas y espacios):
            </Text>
            <Text style={styles.modalFrase}>ELIMINAR {producto?.nombre}</Text>

            <TextInput
              style={styles.modalInput}
              value={deleteConfirmText}
              onChangeText={setDeleteConfirmText}
              placeholder="Escribe la frase de confirmación..."
              placeholderTextColor={Colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => {
                  setShowDeleteModal(false);
                  setDeleteConfirmText('');
                }}
              >
                <Text style={styles.modalBtnCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalBtn,
                  styles.modalBtnConfirm,
                  deleteConfirmText !== `ELIMINAR ${producto?.nombre}` && styles.modalBtnDisabled
                ]}
                disabled={deleteConfirmText !== `ELIMINAR ${producto?.nombre}`}
                onPress={() => {
                  setShowDeleteModal(false);
                  setDeleteConfirmText('');
                  eliminar(producto.id);
                  router.back();
                }}
              >
                <Text style={styles.modalBtnConfirmText}>Eliminar Todo</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.bg },
  notFound: { color: Colors.textMuted, fontSize: FontSize.lg },

  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.md, paddingBottom: Spacing.md, backgroundColor: Colors.bgCard, borderBottomWidth: 1, borderBottomColor: Colors.border },
  iconBtn: { width: 38, height: 38, borderRadius: Radius.md, backgroundColor: Colors.bgInput, justifyContent: 'center', alignItems: 'center' },
  title: { flex: 1, fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  headerActions: { flexDirection: 'row', gap: Spacing.sm },

  scroll: { flexGrow: 1, padding: Spacing.md, gap: Spacing.md },
  section: { fontSize: FontSize.xs, fontWeight: FontWeight.heavy, color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 1, marginTop: Spacing.sm },
  currency: { fontSize: FontSize.md, color: Colors.textMuted, fontWeight: FontWeight.semi },
  saveBtn: { marginTop: Spacing.sm },

  summary: { backgroundColor: Colors.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, padding: Spacing.md, gap: 2 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  summaryLabel: { fontSize: FontSize.sm, color: Colors.textMuted },
  summaryPrice: { fontSize: FontSize.xl, fontWeight: FontWeight.heavy, color: Colors.accent },
  summaryVal: { fontSize: FontSize.md, color: Colors.textPrimary, fontWeight: FontWeight.medium },

  // Estilos del modal de seguridad de eliminación
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  modalContent: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    width: '95%',
    maxWidth: 380,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.md,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  modalTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    flex: 1,
  },
  modalWarningText: {
    fontSize: FontSize.sm,
    color: Colors.danger,
    lineHeight: 20,
    fontWeight: FontWeight.medium,
  },
  modalInstructionText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  modalFrase: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.heavy,
    color: Colors.textPrimary,
    backgroundColor: Colors.bgInput,
    padding: Spacing.sm,
    borderRadius: Radius.sm,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalInput: {
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnCancel: {
    backgroundColor: Colors.bgInput,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalBtnCancelText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semi,
    color: Colors.textSecondary,
  },
  modalBtnConfirm: {
    backgroundColor: Colors.danger,
  },
  modalBtnConfirmText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: '#fff',
  },
  modalBtnDisabled: {
    backgroundColor: Colors.border,
    opacity: 0.5,
  },
  // Burbujas
  bubbleContainer: { gap: 6, marginTop: Spacing.xs },
  bubbleLabel: { fontSize: FontSize.sm, fontWeight: FontWeight.medium, color: Colors.textSecondary },
  bubbleRow: { flexDirection: 'row', gap: Spacing.sm },
  bubble: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgInput,
  },
  bubbleSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  bubbleText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  bubbleTextSelected: { color: '#fff' },
  bubbleSub: { fontSize: 10, color: Colors.textMuted },
  bubbleSubSelected: { color: 'rgba(255,255,255,0.7)' },
  // Switch
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.bgCard,
    paddingVertical: Spacing.sm,
    marginTop: Spacing.xs,
  },
  switchLabel: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  switchSub: { fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2 },
});
