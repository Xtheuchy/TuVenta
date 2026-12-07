import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  Alert, KeyboardAvoidingView, Platform,
  Pressable,
  ScrollView, StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Switch,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { Input } from '@/src/components/ui/Input';
import { Select } from '@/src/components/ui/Select';
import { productoRepository } from '@/src/database/repositories/productoRepository';
import { useCategorias, useMeasurementUnits } from '@/src/hooks/useCatalogos';
import { useProductos } from '@/src/hooks/useProductos';

interface FormValues {
  nombre: string;
  codigo: string;
  precio: string;
  stock: string;
  category_id: string;
  unit_id: string;
}

export default function NuevoProductoScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { crear } = useProductos();
  const { categorias } = useCategorias();
  const { units } = useMeasurementUnits();

  // Referencias para encadenamiento de teclado nativo
  const precioInputRef = useRef<TextInput>(null);

  // Estado local para revelación progresiva de inventario
  const [controlarInventario, setControlarInventario] = useState<boolean>(false);

  const { control, handleSubmit, setValue, getValues, watch, formState: { errors, isSubmitting } } = useForm<FormValues>({
    defaultValues: {
      nombre: '', codigo: '', precio: '',
      stock: '0', category_id: '', unit_id: '',
    },
  });

  // Auto-generar código al arrancar
  useEffect(() => {
    async function cargarCodigo() {
      try {
        const code = await productoRepository.generateCodigo();
        setValue('codigo', code);
      } catch (err) {
        console.warn('Error al generar código:', err);
      }
    }
    cargarCodigo();
  }, [setValue]);

  // Inicializar unit_id por defecto a 'und' una vez cargadas las unidades
  useEffect(() => {
    if (units.length > 0 && !watch('unit_id')) {
      const unidadDefault = units.find(u => u.abbreviation === 'und');
      if (unidadDefault) {
        setValue('unit_id', String(unidadDefault.id));
      }
    }
  }, [units, setValue, watch]);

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
      await crear({
        nombre: data.nombre.trim(),
        codigo: data.codigo.trim(),
        precio: parseFloat(data.precio) || 0,
        stock: controlarInventario ? (parseFloat(data.stock) || 0) : 0,
        category_id: data.category_id ? parseInt(data.category_id) : null,
        unit_id: data.unit_id ? parseInt(data.unit_id) : null,
        activo: 1,
      });
      router.back();
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'No se pudo guardar el producto.');
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Desvanecimiento fluido sincronizado con la transición de navegación */}
      <Animated.View style={styles.root} entering={FadeIn.duration(200)}>
        {/* Header */}
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <MaterialIcons name="arrow-back" size={22} color={Colors.textSecondary} />
          </TouchableOpacity>
          <Text style={styles.title}>Nuevo producto</Text>
          <View style={{ width: 38 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* Información básica */}
          <Text style={styles.section}>Información básica</Text>

          <Controller control={control} name="nombre"
            rules={{ required: 'El nombre es obligatorio' }}
            render={({ field: { onChange, value } }) => (
              <Input
                label="Nombre *"
                placeholder="Ej: Azúcar rubia 1kg"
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

          <Controller control={control} name="codigo"
            rules={{ required: 'Requerido' }}
            render={({ field: { onChange, value } }) => (
              <Input label="Código *" placeholder="P-001" value={value} onChangeText={onChange} error={errors.codigo?.message} maxLength={30} />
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
                if (!selectedUnit) return 'und';
                if (selectedUnit.type === 'masa') return 'kg';
                if (selectedUnit.type === 'volumen') return 'L';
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

          {/* Precios */}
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
                label="Precio venta *"
                placeholder="0.00"
                value={value}
                onChangeText={onChange}
                keyboardType="decimal-pad"
                error={errors.precio?.message}
                maxLength={10}
                left={<Text style={styles.currency}>S/</Text>}
              />
            )}
          />

          {/* Inventario */}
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
                  pattern: { value: /^\d+(\.\d{0,2})?$/, message: 'Número inválido' }
                }}
                render={({ field: { onChange, value } }) => (
                  <Input
                    label="Stock inicial *"
                    placeholder="0"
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

          <Pressable
            onPress={handleSubmit(onSubmit)}
            disabled={isSubmitting}
            style={styles.saveBtn}>
            <Text style={styles.saveBtnText}>Guardar producto</Text>
          </Pressable>
          <View style={{ height: insets.bottom + Spacing.lg }} />
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.md, paddingBottom: Spacing.md, backgroundColor: Colors.bgCard, borderBottomWidth: 1, borderBottomColor: Colors.border },
  backBtn: { width: 38, height: 38, borderRadius: Radius.md, backgroundColor: Colors.bgInput, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  scroll: { flexGrow: 1, padding: Spacing.md, gap: Spacing.md },
  section: { fontSize: FontSize.xs, fontWeight: FontWeight.heavy, color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 1, marginTop: Spacing.sm },
  currency: { fontSize: FontSize.md, color: Colors.textMuted, fontWeight: FontWeight.semi },
  saveBtn: { marginTop: Spacing.sm },
  saveBtnText: {
    color: "#fff",
    backgroundColor: Colors.primary,
    padding: Spacing.md,
    borderRadius: Radius.md,
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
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
