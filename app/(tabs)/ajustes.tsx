import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { Card } from '@/src/components/ui/Card';
import { useDrawerStore } from '@/src/store/useDrawerStore';
import { backupServicio } from '@/src/services/backupServicio';

export default function AjustesScreen() {
  const insets = useSafeAreaInsets();
  const openDrawer = useDrawerStore((state) => state.openDrawer);

  const [exportando, setExportando] = useState(false);
  const [importando, setImportando] = useState(false);

  const handleExportar = async () => {
    if (exportando || importando) return;
    setExportando(true);
    try {
      await backupServicio.exportarBaseDeDatos();
      Alert.alert('Éxito', 'Copia de seguridad exportada correctamente.');
    } catch (e: any) {
      Alert.alert('Error al Exportar', e.message || 'No se pudo generar el respaldo.');
    } finally {
      setExportando(false);
    }
  };

  const handleImportar = async () => {
    if (exportando || importando) return;
    setImportando(true);
    try {
      await backupServicio.cargarBaseDeDatos();
    } catch (e: any) {
      Alert.alert('Error al Importar', e.message || 'Ocurrió un fallo al cargar el respaldo.');
    } finally {
      setImportando(false);
    }
  };

  const hoy = format(new Date(), "EEE, d 'de' MMM", { locale: es });
  const fechaStr = hoy.charAt(0).toUpperCase() + hoy.slice(1);

  const bloqueado = exportando || importando;

  return (
    <Animated.View style={styles.root} entering={FadeIn.duration(200)}>
      {/* Cabecera */}
      <View style={[styles.header, { height: 60 + insets.top, paddingTop: insets.top }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <TouchableOpacity onPress={openDrawer} style={styles.menuBtn}>
            <MaterialIcons name="menu" size={26} color={Colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Ajustes</Text>
        </View>
        <Text style={styles.headerDate}>{fechaStr}</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* SECCIÓN: Copias de Seguridad */}
        <Text style={styles.sectionTitle}>Copias de Seguridad (Local)</Text>
        <Card style={styles.sectionCard}>
          <Text style={styles.cardDesc}>
            Respalda la base de datos de tu negocio en un archivo externo o restaura una copia guardada previamente.
          </Text>

          <View style={styles.backupGrid}>
            <TouchableOpacity
              style={[styles.backupBtn, styles.exportColor, bloqueado && styles.btnDisabled]}
              onPress={handleExportar}
              disabled={bloqueado}
              activeOpacity={0.8}
            >
              {exportando ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <View style={styles.btnIconBox}>
                    <MaterialIcons name="cloud-upload" size={24} color="#fff" />
                  </View>
                  <Text style={styles.backupBtnTitle}>Exportar Respaldo</Text>
                  <Text style={styles.backupBtnDesc}>Generar y compartir archivo .db</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.backupBtn, styles.importColor, bloqueado && styles.btnDisabled]}
              onPress={handleImportar}
              disabled={bloqueado}
              activeOpacity={0.8}
            >
              {importando ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <View style={styles.btnIconBox}>
                    <MaterialIcons name="cloud-download" size={24} color="#fff" />
                  </View>
                  <Text style={styles.backupBtnTitle}>Importar Respaldo</Text>
                  <Text style={styles.backupBtnDesc}>Restaurar datos desde archivo .db</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </Card>

        <View style={{ height: 40 }} />
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.bgCard,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  menuBtn: { paddingVertical: 4, paddingRight: 4 },
  headerTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  headerDate: { fontSize: FontSize.sm, color: Colors.textMuted, fontWeight: FontWeight.medium },

  scrollContent: { padding: Spacing.md, gap: Spacing.xs },
  sectionTitle: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.heavy,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  sectionCard: { gap: Spacing.md },
  cardDesc: { fontSize: FontSize.sm, color: Colors.textSecondary, lineHeight: 20 },
  btnDisabled: { opacity: 0.5 },

  backupGrid: { flexDirection: 'row', gap: Spacing.md },
  backupBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.sm,
    shadowColor: Colors.textPrimary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
    gap: Spacing.xs,
  },
  exportColor: { backgroundColor: Colors.primaryLight },
  importColor: { backgroundColor: Colors.accent },
  btnIconBox: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: 'rgba(255,255,255,0.18)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  backupBtnTitle: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: '#fff' },
  backupBtnDesc: { fontSize: FontSize.xs - 1, color: 'rgba(255,255,255,0.8)', textAlign: 'center' },
});
