import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  ActivityIndicator,
  Alert, KeyboardAvoidingView, Platform,
  Pressable,
  ScrollView, StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { Input } from '@/src/components/ui/Input';
import { clienteRepository } from '@/src/database/repositories/clienteRepository';
import { useClientes } from '@/src/hooks/useClientes';
import type { Cliente, UpdateClienteDTO } from '@/src/types/models';

// ─────────────────────────────────────────────────────────────
//  Tipos
// ─────────────────────────────────────────────────────────────

interface ClienteFormValues {
  nombre: string;
  documento: string;
  telefono: string;
  direccion: string;
}

// ─────────────────────────────────────────────────────────────
//  Sub-componente: fila de detalle informativo
// ─────────────────────────────────────────────────────────────

function DetalleRow({
  icon,
  label,
  value,
}: {
  icon: React.ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  value: string | null;
}) {
  if (!value) return null;
  return (
    <View style={detailStyles.row}>
      <View style={detailStyles.iconWrapper}>
        <MaterialIcons name={icon} size={16} color={Colors.primary} />
      </View>
      <View style={detailStyles.textWrapper}>
        <Text style={detailStyles.label}>{label}</Text>
        <Text style={detailStyles.value}>{value}</Text>
      </View>
    </View>
  );
}

const detailStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  iconWrapper: { width: 32, height: 32, borderRadius: Radius.sm, backgroundColor: `${Colors.primary}12`, justifyContent: 'center', alignItems: 'center', marginTop: 2 },
  textWrapper: { flex: 1 },
  label: { fontSize: FontSize.xs, color: Colors.textMuted, marginBottom: 2 },
  value: { fontSize: FontSize.md, color: Colors.textPrimary, fontWeight: FontWeight.medium },
});

// ─────────────────────────────────────────────────────────────
//  Pantalla: Detalle / Edición de Cliente
// ─────────────────────────────────────────────────────────────

export default function DetalleClienteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { actualizar, eliminar } = useClientes();

  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [totalCompras, setTotalCompras] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ClienteFormValues>();

  // ── Cargar cliente al montar ──────────────────────────────

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setIsLoading(true);
        const [clienteEncontrado, total] = await Promise.all([
          clienteRepository.findById(Number(id)),
          clienteRepository.getTotalCompras(Number(id)),
        ]);
        if (active) {
          setCliente(clienteEncontrado);
          setTotalCompras(total);
          if (clienteEncontrado) {
            reset({
              nombre: clienteEncontrado.nombre,
              documento: clienteEncontrado.documento ?? '',
              telefono: clienteEncontrado.telefono ?? '',
              direccion: clienteEncontrado.direccion ?? '',
            });
          }
        }
      } catch (err) {
        console.warn('Error al cargar cliente:', err);
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id, reset]);

  // ── Guardar cambios ───────────────────────────────────────

  async function guardarCambios(formData: ClienteFormValues) {
    const cambios: UpdateClienteDTO = {
      nombre: formData.nombre.trim(),
      documento: formData.documento.trim() || null,
      telefono: formData.telefono.trim() || null,
      direccion: formData.direccion.trim() || null,
    };

    try {
      await actualizar(Number(id), cambios);
      setIsEditing(false);
      router.back();
    } catch (error: any) {
      Alert.alert('Error', error.message ?? 'No se pudo actualizar el cliente.');
    }
  }

  // ── Confirmar eliminación ────────────────────────────────

  function confirmarEliminacion() {
    Alert.alert(
      'Eliminar cliente',
      `¿Estás seguro de que deseas eliminar a "${cliente?.nombre}"?\nSolo es posible si no tiene ventas registradas.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await eliminar(Number(id));
              router.back();
            } catch (error: any) {
              Alert.alert('No se puede eliminar', error.message);
            }
          },
        },
      ]
    );
  }

  // ── Estados de carga / no encontrado ─────────────────────

  if (isLoading) {
    return (
      <View style={styles.centeredState}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!cliente) {
    return (
      <View style={styles.centeredState}>
        <MaterialIcons name="person-off" size={48} color={Colors.border} />
        <Text style={styles.notFoundText}>Cliente no encontrado</Text>
      </View>
    );
  }

  // ── Iniciales para el avatar ──────────────────────────────

  const initiales = cliente.nombre
    .split(' ')
    .slice(0, 2)
    .map(palabra => palabra[0])
    .join('')
    .toUpperCase();

  // ── Render ────────────────────────────────────────────────

  return (
    <KeyboardAvoidingView
      style={styles.keyboardAvoid}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Desvanecimiento fluido sincronizado con la transición de navegación */}
      <Animated.View style={styles.screenContainer} entering={FadeIn.duration(200)}>

        {/* Encabezado */}
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <TouchableOpacity style={styles.iconButton} onPress={() => router.back()}>
            <MaterialIcons name="arrow-back" size={22} color={Colors.textSecondary} />
          </TouchableOpacity>
          <Text style={styles.screenTitle} numberOfLines={1}>
            {isEditing ? 'Editar cliente' : cliente.nombre}
          </Text>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => setIsEditing(prev => !prev)}
            >
              <MaterialIcons
                name={isEditing ? 'close' : 'edit'}
                size={20}
                color={Colors.primary}
              />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconButton} onPress={confirmarEliminacion}>
              <MaterialIcons name="delete-outline" size={20} color={Colors.danger} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Vista de detalle (modo lectura) ── */}
          {!isEditing && (
            <>
              {/* Avatar y nombre */}
              <View style={styles.avatarSection}>
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarInitials}>{initiales}</Text>
                </View>
                <Text style={styles.clienteNombre}>{cliente.nombre}</Text>
                {totalCompras > 0 && (
                  <Text style={styles.totalCompras}>
                    Total en compras: S/ {totalCompras.toFixed(2)}
                  </Text>
                )}
              </View>

              {/* Filas de información */}
              <Card style={styles.infoCard}>
                <DetalleRow icon="badge" label="Documento" value={cliente.documento} />
                <DetalleRow icon="phone" label="Teléfono" value={cliente.telefono} />
                <DetalleRow icon="place" label="Dirección" value={cliente.direccion} />
              </Card>

              <Button
                label="Editar información"
                variant="secondary"
                onPress={() => setIsEditing(true)}
                fullWidth
              />
            </>
          )}

          {/* ── Formulario de edición ── */}
          {isEditing && (
            <>
              <Text style={styles.sectionLabel}>Datos del cliente</Text>

              <Controller
                control={control}
                name="nombre"
                rules={{ required: 'El nombre es obligatorio' }}
                render={({ field: { onChange, value } }) => (
                  <Input
                    label="Nombre completo *"
                    value={value}
                    onChangeText={onChange}
                    error={errors.nombre?.message}
                    maxLength={100}
                    left={<MaterialIcons name="person-outline" size={18} color={Colors.textMuted} />}
                  />
                )}
              />

              <Controller
                control={control}
                name="documento"
                rules={{
                  validate: val => !val || /^\d{8}$|^\d{11}$/.test(val.trim()) || 'Debe ser un DNI (8 dígitos) o RUC (11 dígitos)'
                }}
                render={({ field: { onChange, value } }) => (
                  <Input
                    label="DNI / RUC"
                    value={value}
                    onChangeText={onChange}
                    keyboardType="numeric"
                    error={errors.documento?.message}
                    maxLength={11}
                    left={<MaterialIcons name="badge" size={18} color={Colors.textMuted} />}
                  />
                )}
              />

              <Controller
                control={control}
                name="telefono"
                rules={{
                  validate: val => !val || /^\+?\d{7,15}$/.test(val.replace(/\s+/g, '')) || 'Número de teléfono inválido'
                }}
                render={({ field: { onChange, value } }) => (
                  <Input
                    label="Teléfono"
                    value={value}
                    onChangeText={onChange}
                    keyboardType="phone-pad"
                    error={errors.telefono?.message}
                    maxLength={15}
                    left={<MaterialIcons name="phone" size={18} color={Colors.textMuted} />}
                  />
                )}
              />

              <Controller
                control={control}
                name="direccion"
                render={({ field: { onChange, value } }) => (
                  <Input
                    label="Dirección"
                    value={value}
                    onChangeText={onChange}
                    multiline
                    numberOfLines={2}
                    maxLength={200}
                    left={<MaterialIcons name="place" size={18} color={Colors.textMuted} />}
                  />
                )}
              />
              <Pressable
                onPress={handleSubmit(guardarCambios)}
                disabled={isSubmitting}
                style={styles.submitButton}>
                <Text style={styles.submitButtonText}>Guardar cambios</Text>
              </Pressable>

            </>
          )}

          <View style={{ height: insets.bottom + Spacing.lg }} />
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

// ─────────────────────────────────────────────────────────────
//  Estilos
// ─────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  keyboardAvoid: {
    flex: 1,
  },
  screenContainer: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  centeredState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.bg,
    gap: Spacing.md,
  },
  notFoundText: {
    fontSize: FontSize.lg,
    color: Colors.textMuted,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    backgroundColor: Colors.bgCard,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    backgroundColor: Colors.bgInput,
    justifyContent: 'center',
    alignItems: 'center',
  },
  screenTitle: {
    flex: 1,
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  headerActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },

  // Scroll
  scrollContent: {
    flexGrow: 1,
    padding: Spacing.md,
    gap: Spacing.md,
  },

  // Avatar section
  avatarSection: {
    alignItems: 'center',
    paddingVertical: Spacing.lg,
    gap: Spacing.sm,
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: `${Colors.primary}20`,
    borderWidth: 2,
    borderColor: `${Colors.primary}40`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitials: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  clienteNombre: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  totalCompras: {
    fontSize: FontSize.sm,
    color: Colors.accent,
    fontWeight: FontWeight.semi,
  },

  // Info card
  infoCard: {
    gap: 0,
  },

  // Formulario
  sectionLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.heavy,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  submitButton: {
    marginTop: Spacing.sm,
  },
  submitButtonText: {
    color: "#fff",
    backgroundColor: Colors.primary,
    padding: Spacing.md,
    borderRadius: Radius.md,
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  }
});
