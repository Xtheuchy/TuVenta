import React from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  TouchableOpacity, Alert, KeyboardAvoidingView, Platform,
  Pressable,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useForm, Controller } from 'react-hook-form';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';

import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { Input } from '@/src/components/ui/Input';
import { useClientes } from '@/src/hooks/useClientes';
import type { CreateClienteDTO } from '@/src/types/models';

// ─────────────────────────────────────────────────────────────
//  Tipos
// ─────────────────────────────────────────────────────────────

interface ClienteFormValues {
  nombre:    string;
  documento: string;
  telefono:  string;
  direccion: string;
}

// ─────────────────────────────────────────────────────────────
//  Pantalla: Nuevo Cliente
// ─────────────────────────────────────────────────────────────

export default function NuevoClienteScreen() {
  const router   = useRouter();
  const insets   = useSafeAreaInsets();
  const { crear } = useClientes();

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ClienteFormValues>({
    defaultValues: {
      nombre:    '',
      documento: '',
      telefono:  '',
      direccion: '',
    },
  });

  // ── Guardar nuevo cliente ──────────────────────────────────

  async function guardarCliente(formData: ClienteFormValues) {
    const nuevoCliente: CreateClienteDTO = {
      nombre:    formData.nombre.trim(),
      documento: formData.documento.trim() || null,
      telefono:  formData.telefono.trim()  || null,
      direccion: formData.direccion.trim() || null,
    };

    try {
      await crear(nuevoCliente);
      router.back();
    } catch (error: any) {
      Alert.alert('Error', error.message ?? 'No se pudo registrar el cliente.');
    }
  }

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
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <MaterialIcons name="arrow-back" size={22} color={Colors.textSecondary} />
          </TouchableOpacity>
          <Text style={styles.screenTitle}>Nuevo cliente</Text>
          <View style={styles.headerSpacer} />
        </View>

        {/* Formulario */}
        <ScrollView
          contentContainerStyle={styles.formContainer}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.sectionLabel}>Datos del cliente</Text>

          {/* Nombre */}
          <Controller
            control={control}
            name="nombre"
            rules={{ required: 'El nombre es obligatorio' }}
            render={({ field: { onChange, value } }) => (
              <Input
                label="Nombre completo *"
                placeholder="Ej: Juan Pérez García"
                value={value}
                onChangeText={onChange}
                error={errors.nombre?.message}
                maxLength={100}
                left={<MaterialIcons name="person-outline" size={18} color={Colors.textMuted} />}
              />
            )}
          />

          {/* Documento */}
          <Controller
            control={control}
            name="documento"
            rules={{
              validate: val => !val || /^\d{8}$|^\d{11}$/.test(val.trim()) || 'Debe ser un DNI (8 dígitos) o RUC (11 dígitos)'
            }}
            render={({ field: { onChange, value } }) => (
              <Input
                label="DNI / RUC"
                placeholder="Número de documento"
                value={value}
                onChangeText={onChange}
                keyboardType="numeric"
                error={errors.documento?.message}
                maxLength={11}
                left={<MaterialIcons name="badge" size={18} color={Colors.textMuted} />}
              />
            )}
          />

          {/* Teléfono */}
          <Controller
            control={control}
            name="telefono"
            rules={{
              validate: val => !val || /^\+?\d{7,15}$/.test(val.replace(/\s+/g, '')) || 'Número de teléfono inválido'
            }}
            render={({ field: { onChange, value } }) => (
              <Input
                label="Teléfono"
                placeholder="Ej: 987 654 321"
                value={value}
                onChangeText={onChange}
                keyboardType="phone-pad"
                error={errors.telefono?.message}
                maxLength={15}
                left={<MaterialIcons name="phone" size={18} color={Colors.textMuted} />}
              />
            )}
          />

          {/* Dirección */}
          <Controller
            control={control}
            name="direccion"
            render={({ field: { onChange, value } }) => (
              <Input
                label="Dirección"
                placeholder="Calle, número, distrito…"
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
            onPress={handleSubmit(guardarCliente)}
            disabled={isSubmitting}
            style={styles.submitButton}
          >
            <Text style={styles.submitButtonText}>Registrar cliente</Text>
          </Pressable>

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
  backButton: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    backgroundColor: Colors.bgInput,
    justifyContent: 'center',
    alignItems: 'center',
  },
  screenTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  headerSpacer: {
    width: 38,
  },
  formContainer: {
    flexGrow: 1,
    padding: Spacing.md,
    gap: Spacing.md,
  },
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
  submitButtonText:{
    color:"#fff",
    backgroundColor:Colors.primary,
    padding: Spacing.md,
    borderRadius: Radius.md,
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  }
});
