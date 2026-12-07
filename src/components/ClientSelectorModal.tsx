// src/components/ClientSelectorModal.tsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { clienteService } from '@/src/services/clienteService';
import type { Cliente } from '@/src/types/models';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelect: (cliente: Cliente | null) => void;
}

type Paso = 'buscar' | 'registrar';

const LIMIT = 15;

const AVATAR_COLORS = [
  Colors.primaryLight, Colors.accentLight, Colors.primary,
  Colors.accent, Colors.info,
];

function getInitials(nombre: string) {
  if (!nombre) return '';
  return nombre.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase();
}

export function ClientSelectorModal({ visible, onClose, onSelect }: Props) {
  const [paso, setPaso] = useState<Paso>('buscar');
  const [searchQuery, setSearchQuery] = useState('');
  const [clientesList, setClientesList] = useState<Cliente[]>([]);

  // Paginación basada en Cursor (lastId)
  const [lastId, setLastId] = useState<number | undefined>(undefined);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  // Registro inline
  const [nombre, setNombre] = useState('');
  const [dni, setDni] = useState('');
  const [telefono, setTelefono] = useState('');
  const [registrando, setRegistrando] = useState(false);

  // Estados visuales y de debounce
  const [focusedSearch, setFocusedSearch] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const timeoutBusqueda = useRef<any>(null);

  // Cargar primera página al abrir
  useEffect(() => {
    if (visible) {
      setSearchQuery('');
      setPaso('buscar');
      setLastId(undefined);
      setHasMore(true);
      setBuscando(false);
      setFocusedSearch(false);
      setNombre('');
      setDni('');
      setTelefono('');
      
      // Cargar clientes iniciales
      ejecutarBusqueda('');
    }
    return () => {
      if (timeoutBusqueda.current) {
        clearTimeout(timeoutBusqueda.current);
      }
    };
  }, [visible]);

  const handleClose = () => {
    onClose();
  };

  const handleSelectGeneral = () => {
    onSelect(null);
    onClose();
  };

  const handleSelect = useCallback((cliente: Cliente) => {
    onSelect(cliente);
    onClose();
  }, [onSelect, onClose]);

  // Buscar en tiempo real optimizado con Debounce de 180ms
  const ejecutarBusqueda = async (text: string) => {
    setBuscando(true);
    try {
      const res = await clienteService.buscar(text, LIMIT, undefined);
      setClientesList(res || []);
      setHasMore((res || []).length === LIMIT);
      if (res && res.length > 0) {
        setLastId(res[res.length - 1].id);
      } else {
        setLastId(undefined);
      }
    } catch (err) {
      console.warn('Error al buscar clientes:', err);
    } finally {
      setBuscando(false);
    }
  };

  const manejarCambioBusqueda = (text: string) => {
    setSearchQuery(text);
    if (timeoutBusqueda.current) {
      clearTimeout(timeoutBusqueda.current);
    }
    timeoutBusqueda.current = setTimeout(() => {
      ejecutarBusqueda(text);
    }, 180);
  };

  const limpiarBusqueda = () => {
    setSearchQuery('');
    if (timeoutBusqueda.current) {
      clearTimeout(timeoutBusqueda.current);
    }
    ejecutarBusqueda('');
  };

  // Cargar más elementos (Poco a Poco) usando lastId
  const handleCargarMas = async () => {
    if (loadingMore || !hasMore || lastId === undefined) return;

    setLoadingMore(true);
    try {
      const res = await clienteService.buscar(searchQuery, LIMIT, lastId);
      if (res && res.length > 0) {
        setClientesList((prev) => [...prev, ...res]);
        setLastId(res[res.length - 1].id);
        setHasMore(res.length === LIMIT);
      } else {
        setHasMore(false);
      }
    } catch {
      setHasMore(false);
    } finally {
      setLoadingMore(false);
    }
  };

  const handleGoToRegistrar = () => {
    const q = searchQuery.trim();
    const isDni = /^\d+$/.test(q);
    if (isDni) {
      setDni(q);
      setNombre('');
    } else {
      setNombre(q);
      setDni('');
    }
    setTelefono('');
    setPaso('registrar');
  };

  const handleRegistrar = async () => {
    if (!nombre.trim()) {
      Alert.alert('Campo requerido', 'El nombre del cliente es obligatorio.');
      return;
    }
    setRegistrando(true);
    try {
      const nuevo = await clienteService.crear({
        nombre: nombre.trim(),
        documento: dni.trim() || null,
        telefono: telefono.trim() || null,
        direccion: null,
      });
      onSelect(nuevo);
      onClose();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'No se pudo registrar el cliente.');
    } finally {
      setRegistrando(false);
    }
  };

  const renderClientItem = useCallback(({ item, index }: { readonly item: Cliente; readonly index: number }) => {
    const avatarColor = AVATAR_COLORS[index % AVATAR_COLORS.length];
    return (
      <TouchableOpacity
        style={styles.clientCard}
        onPress={() => handleSelect(item)}
        activeOpacity={0.75}
      >
        <View style={[styles.avatar, { backgroundColor: `${avatarColor}15` }]}>
          <Text style={[styles.avatarText, { color: avatarColor }]}>
            {getInitials(item.nombre)}
          </Text>
        </View>
        <View style={styles.clientInfo}>
          <Text style={styles.clientName} numberOfLines={1}>{item.nombre}</Text>
          <View style={styles.metaRow}>
            {item.documento && (
              <View style={styles.metaBadge}>
                <MaterialIcons name="badge" size={12} color={Colors.textMuted} />
                <Text style={styles.metaText}>{item.documento}</Text>
              </View>
            )}
            {item.telefono && (
              <View style={styles.metaBadge}>
                <MaterialIcons name="phone" size={12} color={Colors.textMuted} />
                <Text style={styles.metaText}>{item.telefono}</Text>
              </View>
            )}
          </View>
        </View>
        <MaterialIcons name="chevron-right" size={20} color={Colors.textMuted} />
      </TouchableOpacity>
    );
  }, [handleSelect]);

  const renderSeparator = useCallback(() => <View style={{ height: Spacing.sm }} />, []);

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={handleClose} />

        <Animated.View style={styles.sheet} entering={ZoomIn.duration(180)}>
          {/* Header */}
          <View style={styles.header}>
            {paso !== 'buscar' ? (
              <TouchableOpacity style={styles.backBtn} onPress={() => setPaso('buscar')}>
                <MaterialIcons name="arrow-back" size={22} color={Colors.textPrimary} />
              </TouchableOpacity>
            ) : (
              <View style={{ width: 32 }} />
            )}
            <Text style={styles.headerTitle}>
              {paso === 'buscar' ? 'Seleccionar Cliente' : 'Registrar Cliente'}
            </Text>
            <TouchableOpacity style={styles.closeBtn} onPress={handleClose}>
              <MaterialIcons name="close" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Paso Búsqueda — Con buscador interactivo fijo arriba */}
          {paso === 'buscar' && (
            <View style={styles.body}>
              {/* Botón de cliente general */}
              <TouchableOpacity style={styles.generalBtn} onPress={handleSelectGeneral} activeOpacity={0.75}>
                <MaterialIcons name="person-outline" size={20} color={Colors.primary} />
                <Text style={styles.generalBtnText}>Usar como Cliente General</Text>
              </TouchableOpacity>

              {/* Input de Búsqueda con foco brillante */}
              <View style={[styles.searchRow, focusedSearch && styles.searchRowFocused]}>
                <MaterialIcons name="search" size={20} color={focusedSearch ? Colors.primaryLight : Colors.textMuted} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Buscar por nombre, DNI o teléfono..."
                  placeholderTextColor={Colors.textMuted}
                  value={searchQuery}
                  onChangeText={manejarCambioBusqueda}
                  onFocus={() => setFocusedSearch(true)}
                  onBlur={() => setFocusedSearch(false)}
                  autoCapitalize="none"
                  returnKeyType="search"
                />
                {buscando ? (
                  <ActivityIndicator size="small" color={Colors.primary} style={styles.loader} />
                ) : searchQuery.length > 0 ? (
                  <TouchableOpacity onPress={limpiarBusqueda} style={styles.clearBtn}>
                    <MaterialIcons name="close" size={18} color={Colors.textMuted} />
                  </TouchableOpacity>
                ) : null}
              </View>

              <Text style={styles.sectionTitle}>
                {searchQuery ? 'Resultados de búsqueda' : 'Clientes recientes'}
              </Text>

              {/* Listado o Empty State con alternancia animada */}
              {clientesList.length === 0 ? (
                <Animated.View style={styles.emptyContainer} entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)}>
                  <View style={styles.emptyIconWrap}>
                    <MaterialIcons name="person-search" size={36} color={Colors.textMuted} />
                  </View>
                  <Text style={styles.emptyTitle}>No se encontraron clientes</Text>
                  {searchQuery.trim() !== '' ? (
                    <TouchableOpacity style={styles.registerLink} onPress={handleGoToRegistrar}>
                      <Text style={styles.registerLinkText}>
                        {"Registrar \"" + searchQuery + "\" como nuevo cliente"}
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={styles.emptySubtitle}>
                      Digita el nombre, DNI o número de teléfono del cliente para buscarlo.
                    </Text>
                  )}
                </Animated.View>
              ) : (
                <Animated.View style={{ flex: 1 }} entering={FadeIn.duration(200)}>
                  <FlatList
                    data={clientesList}
                    keyExtractor={(item) => String(item.id)}
                    contentContainerStyle={styles.listContainerStyle}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                    onEndReached={handleCargarMas}
                    onEndReachedThreshold={0.2}
                    ItemSeparatorComponent={renderSeparator}
                    renderItem={renderClientItem}
                    ListFooterComponent={
                      <View style={{ marginTop: Spacing.xs }}>
                        {loadingMore && (
                          <ActivityIndicator size="small" color={Colors.primary} style={{ marginVertical: 12 }} />
                        )}
                        {!loadingMore && (
                          <TouchableOpacity style={styles.addNewBtn} onPress={handleGoToRegistrar}>
                            <MaterialIcons name="person-add" size={20} color={Colors.primary} />
                            <Text style={styles.addNewText}>Registrar un nuevo cliente</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    }
                  />
                </Animated.View>
              )}
            </View>
          )}

          {/* Paso Registro — ScrollView normal */}
          {paso === 'registrar' && (
            <ScrollView
              contentContainerStyle={styles.body}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.formContainer}>
                <Text style={styles.formSub}>
                  Ingresa los datos para registrar y seleccionar el cliente de inmediato.
                </Text>

                {/* Nombre */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Nombre completo *</Text>
                  <View style={styles.fieldInputWrap}>
                    <MaterialIcons name="person" size={18} color={Colors.textMuted} />
                    <TextInput
                      style={styles.fieldInput}
                      placeholder="Ej: Juan Pérez"
                      placeholderTextColor={Colors.textMuted}
                      value={nombre}
                      onChangeText={setNombre}
                      autoCapitalize="words"
                      returnKeyType="next"
                    />
                  </View>
                </View>

                {/* DNI */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Documento / DNI (opcional)</Text>
                  <View style={styles.fieldInputWrap}>
                    <MaterialIcons name="badge" size={18} color={Colors.textMuted} />
                    <TextInput
                      style={styles.fieldInput}
                      placeholder="Ej: 12345678"
                      placeholderTextColor={Colors.textMuted}
                      value={dni}
                      onChangeText={setDni}
                      keyboardType="number-pad"
                      maxLength={15}
                      returnKeyType="next"
                    />
                  </View>
                </View>

                {/* Teléfono */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Teléfono (opcional)</Text>
                  <View style={styles.fieldInputWrap}>
                    <MaterialIcons name="phone" size={18} color={Colors.textMuted} />
                    <TextInput
                      style={styles.fieldInput}
                      placeholder="Ej: 987654321"
                      placeholderTextColor={Colors.textMuted}
                      value={telefono}
                      onChangeText={setTelefono}
                      keyboardType="phone-pad"
                      returnKeyType="done"
                    />
                  </View>
                </View>

                {/* Botón Guardar */}
                <TouchableOpacity
                  style={[styles.saveBtn, registrando && styles.saveBtnDisabled]}
                  onPress={handleRegistrar}
                  disabled={registrando}
                >
                  {registrando ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <MaterialIcons name="save" size={20} color="#fff" />
                  )}
                  <Text style={styles.saveBtnText}>
                    {registrando ? 'Guardando...' : 'Guardar y Seleccionar'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.cancelBtn} onPress={() => setPaso('buscar')}>
                  <Text style={styles.cancelBtnText}>Cancelar</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(13, 27, 42, 0.4)', justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject },

  sheet: {
    backgroundColor: Colors.bg,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    height: '80%',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 24,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.bgCard,
  },
  headerTitle: { 
    fontSize: FontSize.lg, 
    fontWeight: FontWeight.bold, 
    color: Colors.textPrimary 
  },
  backBtn: { 
    padding: 4, 
    width: 32,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  closeBtn: { 
    width: 32,
    height: 32,
    borderRadius: Radius.full,
    backgroundColor: Colors.bgInput,
    justifyContent: 'center',
    alignItems: 'center',
  },

  body: { 
    flex: 1,
    padding: Spacing.md, 
  },

  // Botón Cliente General
  generalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: Radius.md,
    backgroundColor: Colors.bgCard,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  generalBtnText: { 
    fontSize: FontSize.md, 
    color: Colors.primary, 
    fontWeight: FontWeight.bold 
  },

  // Search input
  searchRow: {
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
  searchRowFocused: {
    borderColor: Colors.primaryLight,
    backgroundColor: '#fff',
  },
  searchInput: {
    flex: 1,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
    height: '100%',
  },
  clearBtn: {
    padding: 4,
  },
  loader: {
    marginRight: 2,
  },

  sectionTitle: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.heavy,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: Spacing.sm,
  },

  // List Container style
  listContainerStyle: {
    paddingBottom: Spacing.xl,
  },

  // Tarjetas premium de clientes (Flat Cards)
  clientCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.bgCard,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  avatarText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
  clientInfo: {
    flex: 1,
    gap: 4,
  },
  clientName: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semi,
    color: Colors.textPrimary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  metaText: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },

  // Empty state Premium
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    flex: 1,
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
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
  registerLink: {
    marginTop: Spacing.sm,
    paddingVertical: 10,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.bgHighlight,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
  },
  registerLinkText: {
    fontSize: FontSize.sm,
    color: Colors.primary,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },

  // Add new client btn in search view
  addNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: Radius.md,
    backgroundColor: Colors.bgHighlight,
    marginTop: Spacing.sm,
  },
  addNewText: {
    fontSize: FontSize.md,
    color: Colors.primary,
    fontWeight: FontWeight.bold,
  },

  // Form registration step
  formContainer: {
    gap: Spacing.md,
    paddingTop: Spacing.xs,
  },
  formSub: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  fieldGroup: { gap: 6 },
  fieldLabel: { 
    fontSize: FontSize.sm, 
    fontWeight: FontWeight.medium, 
    color: Colors.textSecondary 
  },
  fieldInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
  },
  fieldInput: {
    flex: 1,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
    paddingVertical: 12,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: 14,
    marginTop: Spacing.sm,
  },
  saveBtnDisabled: { opacity: 0.5 },
  saveBtnText: { 
    fontSize: FontSize.md, 
    fontWeight: FontWeight.bold, 
    color: '#fff' 
  },
  cancelBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cancelBtnText: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    fontWeight: FontWeight.medium,
  },
});
