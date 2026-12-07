import React, { useCallback, useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl, TouchableOpacity, Platform, Alert } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { Card } from '@/src/components/ui/Card';
import { reporteService } from '@/src/services/reporteService';
import type { ResumenDia, VentaPorDia } from '@/src/types/models';
import { useDrawerStore } from '@/src/store/useDrawerStore';
import { formatCurrency } from '@/src/utils/format';

type MIName = React.ComponentProps<typeof MaterialIcons>['name'];

function KpiCard({ label, value, icon, color }: { label: string; value: string; icon: MIName; color: string }) {
  return (
    <Card style={[styles.kpi, { borderTopColor: color, borderTopWidth: 3 }]}>
      <View style={[styles.kpiIcon, { backgroundColor: `${color}15` }]}>
        <MaterialIcons name={icon} size={20} color={color} />
      </View>
      <Text style={[styles.kpiValue, { color }]}>{value}</Text>
      <Text style={styles.kpiLabel}>{label}</Text>
    </Card>
  );
}

export default function ReportesScreen() {
  const insets = useSafeAreaInsets();
  const [resumen, setResumen] = useState<ResumenDia>({
    totalVentas: 0, montoTotal: 0, ticketPromedio: 0, productoMasVendido: null,
  });
  const [porDia, setPorDia] = useState<VentaPorDia[]>([]);
  const [ventasPorMetodo, setVentasPorMetodo] = useState<{ metodo_pago: string; total: number; cantidad: number }[]>([]);
  const [topProductos, setTopProductos] = useState<{
    nombre: string;
    total_vendido: number;
    total_recaudado: number;
    producto_tipo_medida?: string;
    unidad_abbreviation?: string;
  }[]>([]);
  const [ventasPorCat, setVentasPorCat] = useState<{ categoria: string; total: number }[]>([]);
  const [rankingClientes, setRankingClientes] = useState<{ nombre: string; total_gastado: number; total_compras: number }[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const openDrawer = useDrawerStore((state) => state.openDrawer);

  const [fechaInicio, setFechaInicio] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d;
  });
  const [fechaFin, setFechaFin] = useState<Date>(() => new Date());
  const [showPicker, setShowPicker] = useState<'inicio' | 'fin' | null>(null);

  const formatFechaDB = (date: Date, isEnd: boolean) => {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const time = isEnd ? '23:59:59' : '00:00:00';
    return `${yyyy}-${mm}-${dd} ${time}`;
  };

  const cargar = useCallback(async () => {
    const inicioStr = formatFechaDB(fechaInicio, false);
    const finStr = formatFechaDB(fechaFin, true);

    try {
      const [res, pd, vpm, tp, vpc, rc] = await Promise.all([
        reporteService.getResumenRango(inicioStr, finStr),
        reporteService.getVentasPorDiaRango(inicioStr, finStr),
        reporteService.getMetricasMetodosPagoRango(inicioStr, finStr),
        reporteService.getTopProductosRango(inicioStr, finStr, 5),
        reporteService.getVentasPorCategoriaRango(inicioStr, finStr),
        reporteService.getRankingClientesRango(inicioStr, finStr, 5),
      ]);
      setResumen(res);
      setPorDia(pd || []);
      setVentasPorMetodo(vpm || []);
      setTopProductos(tp || []);
      setVentasPorCat(vpc || []);
      setRankingClientes(rc || []);
    } catch (error) {
      console.error('Error al cargar reportes:', error);
    }
  }, [fechaInicio, fechaFin]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useFocusEffect(useCallback(() => { cargar(); }, [cargar]));
  const onRefresh = () => { setRefreshing(true); cargar(); setRefreshing(false); };

  const onDateChange = (event: any, selectedDate?: Date) => {
    setShowPicker(null);
    if (event.type === 'dismissed') return;
    if (selectedDate) {
      if (showPicker === 'inicio') {
        if (selectedDate > fechaFin) {
          setFechaInicio(selectedDate);
          setFechaFin(selectedDate);
        } else {
          setFechaInicio(selectedDate);
        }
      } else if (showPicker === 'fin') {
        if (selectedDate < fechaInicio) {
          setFechaInicio(selectedDate);
          setFechaFin(selectedDate);
        } else {
          setFechaFin(selectedDate);
        }
      }
    }
  };

  const exportarExcel = async () => {
    try {
      const inicioStr = format(fechaInicio, 'dd/MM/yyyy');
      const finStr = format(fechaFin, 'dd/MM/yyyy');

      let csv = 'sep=,\n';
      csv += `Reporte de Ventas - TuVenta\n`;
      csv += `Periodo:,${inicioStr} - ${finStr}\n\n`;

      csv += `RESUMEN GENERAL\n`;
      csv += `Metrica,Valor\n`;
      csv += `Total Ventas,${resumen.totalVentas}\n`;
      csv += `Total Ingresos,S/ ${resumen.montoTotal.toFixed(2)}\n`;
      csv += `Ticket Promedio,S/ ${resumen.ticketPromedio.toFixed(2)}\n\n`;

      csv += `VENTAS POR DIA\n`;
      csv += `Fecha,Total,Cantidad de Ventas\n`;
      porDia.forEach((d) => {
        csv += `${d.fecha},S/ ${d.total.toFixed(2)},${d.cantidad}\n`;
      });
      csv += `\n`;

      csv += `DISTRIBUCION POR METODO DE PAGO\n`;
      csv += `Metodo de Pago,Total Recaudado,Cantidad de Ventas\n`;
      ventasPorMetodo.forEach((m) => {
        const label = m.metodo_pago === 'efectivo' ? 'Efectivo'
                    : m.metodo_pago === 'tarjeta' ? 'Tarjeta'
                    : m.metodo_pago === 'yape' ? 'Yape'
                    : m.metodo_pago;
        csv += `${label},S/ ${m.total.toFixed(2)},${m.cantidad}\n`;
      });
      csv += `\n`;

      csv += `TOP 5 PRODUCTOS MAS VENDIDOS\n`;
      csv += `Producto,Cantidad Fisica Vendida,Ingresos Totales\n`;
      topProductos.forEach((p) => {
        csv += `"${p.nombre}",${p.total_vendido},S/ ${p.total_recaudado.toFixed(2)}\n`;
      });
      csv += `\n`;

      csv += `VENTAS POR CATEGORIA\n`;
      csv += `Categoria,Total Ventas\n`;
      ventasPorCat.forEach((c) => {
        csv += `"${c.categoria}",S/ ${c.total.toFixed(2)}\n`;
      });
      csv += `\n`;

      csv += `RANKING DE CLIENTES\n`;
      csv += `Cliente,Monto Total Gastado,Cantidad de Compras\n`;
      rankingClientes.forEach((rc) => {
        csv += `"${rc.nombre}",S/ ${rc.total_gastado.toFixed(2)},${rc.total_compras}\n`;
      });

      const filename = `Reporte_Ventas_${format(fechaInicio, 'yyyyMMdd')}_${format(fechaFin, 'yyyyMMdd')}.csv`;
      const fileUri = `${FileSystem.documentDirectory}${filename}`;
      await FileSystem.writeAsStringAsync(fileUri, csv, { encoding: FileSystem.EncodingType.UTF8 });

      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert('Error', 'El dispositivo no soporta compartir archivos.');
        return;
      }

      await Sharing.shareAsync(fileUri, {
        mimeType: 'text/csv',
        dialogTitle: 'Exportar Reporte Excel',
        UTI: 'public.comma-separated-values-text',
      });
    } catch (error: any) {
      Alert.alert('Error al exportar', error.message || 'Ocurrió un error inesperado al exportar el reporte.');
    }
  };

  const maxTotal = Math.max(...porDia.map(d => d.total), 1);
  const rangeLabel = `${format(fechaInicio, 'dd MMM')} - ${format(fechaFin, 'dd MMM')}`;

  // Totales y cálculos para métodos de pago
  const totalMetodos = ventasPorMetodo.reduce((acc, curr) => acc + curr.total, 0);

  // Totales y cálculos para productos y categorías
  const maxVendido = topProductos.length > 0 ? topProductos[0].total_vendido : 1;
  const maxCatTotal = ventasPorCat.length > 0 ? ventasPorCat[0].total : 1;



  return (
    <Animated.View style={styles.root} entering={FadeIn.duration(200)}>
      {/* Header */}
      <View style={[styles.header, { height: 60 + insets.top, paddingTop: insets.top }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <TouchableOpacity onPress={openDrawer} style={styles.menuBtn}>
            <MaterialIcons name="menu" size={26} color={Colors.textPrimary} />
          </TouchableOpacity>
          <View>
            <Text style={styles.headerTitle}>Reportes</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              Período seleccionado
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.xs }}>
          <Text style={styles.headerDate}>{rangeLabel}</Text>
          <TouchableOpacity onPress={exportarExcel} style={styles.exportBtn} activeOpacity={0.7}>
            <MaterialIcons name="grid-on" size={18} color={Colors.success} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />
        }
      >
        {/* Filtro de Rango de Fechas */}
        <Card style={styles.filterCard}>
          <View style={styles.filterHeader}>
            <MaterialIcons name="date-range" size={20} color={Colors.primary} />
            <Text style={styles.filterTitle}>Filtrar por período</Text>
          </View>
          <View style={styles.filterRow}>
            <TouchableOpacity
              style={styles.dateButton}
              activeOpacity={0.7}
              onPress={() => setShowPicker('inicio')}
            >
              <Text style={styles.dateLabel}>Desde</Text>
              <Text style={styles.dateValue}>
                {format(fechaInicio, 'dd/MM/yyyy')}
              </Text>
            </TouchableOpacity>

            <View style={styles.dateSeparator}>
              <MaterialIcons name="arrow-forward" size={16} color={Colors.textMuted} />
            </View>

            <TouchableOpacity
              style={styles.dateButton}
              activeOpacity={0.7}
              onPress={() => setShowPicker('fin')}
            >
              <Text style={styles.dateLabel}>Hasta</Text>
              <Text style={styles.dateValue}>
                {format(fechaFin, 'dd/MM/yyyy')}
              </Text>
            </TouchableOpacity>
          </View>
        </Card>

        {/* KPIs del período */}
        <Text style={styles.sectionTitle}>Resumen del Período</Text>
        <View style={styles.kpiGrid}>
          <KpiCard label="Ventas"      value={String(resumen.totalVentas)}   icon="shopping-cart"  color={Colors.primary} />
          <KpiCard label="Ingresos"    value={formatCurrency(resumen.montoTotal)}        icon="attach-money"   color={Colors.accent} />
          <KpiCard label="Promedio"    value={formatCurrency(resumen.ticketPromedio)}    icon="trending-up"    color={Colors.warning} />
          <KpiCard label="Total período" value={formatCurrency(resumen.montoTotal)}       icon="calendar-today" color={Colors.info} />
        </View>

        {/* Gráfico barras — ventas por día */}
        <Text style={styles.sectionTitle}>Ventas por Día</Text>
        <Card style={styles.chartCard}>
          {porDia.length === 0 ? (
            <View style={styles.emptyChart}>
              <MaterialIcons name="bar-chart" size={36} color={Colors.border} />
              <Text style={styles.emptyText}>Sin datos en este período</Text>
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: Spacing.md }}>
              <View style={styles.chart}>
                {porDia.map(day => {
                  const pct = (day.total / maxTotal) * 100;
                  const dayLabel = format(new Date(day.fecha + 'T12:00:00'), 'dd/MM', { locale: es });
                  return (
                    <View key={day.fecha} style={[styles.barWrap, { width: 45 }]}>
                      <Text style={styles.barAmount}>
                        {day.total > 0 ? formatCurrency(day.total).replace('S/ ', '') : ''}
                      </Text>
                      <View style={styles.barTrack}>
                        <View style={[
                          styles.bar,
                          { height: `${Math.max(pct, 5)}%`, backgroundColor: Colors.primary }
                        ]} />
                      </View>
                      <Text style={styles.barDay}>{dayLabel}</Text>
                      <Text style={styles.barCount}>{day.cantidad}v</Text>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          )}
        </Card>

        {/* Métodos de Pago */}
        <Text style={styles.sectionTitle}>Métodos de Pago</Text>
        <Card style={styles.paymentCard}>
          {totalMetodos === 0 ? (
            <View style={styles.emptyStateContainer}>
              <MaterialIcons name="payments" size={32} color={Colors.textMuted} />
              <Text style={styles.emptyStateText}>Sin transacciones registradas</Text>
            </View>
          ) : (
            <View style={{ gap: Spacing.md }}>
              {/* Barra segmentada coloreada */}
              <View style={styles.segmentedBar}>
                {ventasPorMetodo.map((item) => {
                  const pct = totalMetodos > 0 ? (item.total / totalMetodos) * 100 : 0;
                  if (pct === 0) return null;
                  const color = item.metodo_pago === 'efectivo' ? Colors.efectivo
                              : item.metodo_pago === 'tarjeta' ? Colors.tarjeta
                              : item.metodo_pago === 'yape' ? Colors.yape
                              : Colors.textMuted;
                  return (
                    <View
                      key={item.metodo_pago}
                      style={[styles.segment, { width: `${pct}%`, backgroundColor: color }]}
                    />
                  );
                })}
              </View>

              {/* Lista y montos de métodos de pago */}
              <View style={styles.methodsList}>
                {ventasPorMetodo.map((item) => {
                  const pct = totalMetodos > 0 ? (item.total / totalMetodos) * 100 : 0;
                  const color = item.metodo_pago === 'efectivo' ? Colors.efectivo
                              : item.metodo_pago === 'tarjeta' ? Colors.tarjeta
                              : item.metodo_pago === 'yape' ? Colors.yape
                              : Colors.textMuted;
                  const label = item.metodo_pago === 'efectivo' ? 'Efectivo'
                              : item.metodo_pago === 'tarjeta' ? 'Tarjeta'
                              : item.metodo_pago === 'yape' ? 'Yape'
                              : item.metodo_pago;
                  const icon = item.metodo_pago === 'efectivo' ? 'payments'
                             : item.metodo_pago === 'tarjeta' ? 'credit-card'
                             : item.metodo_pago === 'yape' ? 'qr-code-2'
                             : 'help-outline';

                  return (
                    <View key={item.metodo_pago} style={styles.methodRow}>
                      <View style={styles.methodLeft}>
                        <View style={[styles.methodIconBox, { backgroundColor: `${color}15` }]}>
                          <MaterialIcons name={icon as MIName} size={18} color={color} />
                        </View>
                        <View>
                          <Text style={styles.methodName}>{label}</Text>
                          <Text style={styles.methodCount}>{item.cantidad} transacciones</Text>
                        </View>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[styles.methodValue, { color }]}>{formatCurrency(item.total)}</Text>
                        <Text style={styles.methodPct}>{pct.toFixed(0)}%</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          )}
        </Card>

        {/* Top 5 Productos más vendidos */}
        <Text style={styles.sectionTitle}>Top 5 Productos más Vendidos</Text>
        <Card style={styles.progressCard}>
          {topProductos.length === 0 ? (
            <View style={styles.emptyStateContainer}>
              <MaterialIcons name="inventory-2" size={32} color={Colors.textMuted} />
              <Text style={styles.emptyStateText}>Sin productos vendidos aún</Text>
            </View>
          ) : (
            <View style={{ gap: Spacing.md }}>
              {topProductos.map((item) => {
                const pct = (item.total_vendido / maxVendido) * 100;
                const raw = item as any;
                const tipoMedida: string = raw.producto_tipo_medida ?? 'unidad';
                const unidadAbrev: string =
                  raw.unidad_abbreviation ??
                  (tipoMedida === 'peso' ? 'kg' : tipoMedida === 'volumen' ? 'L' : 'und');
                return (
                  <View key={item.nombre} style={styles.progressRow}>
                    <View style={styles.progressHeader}>
                      <Text style={styles.progressLabel} numberOfLines={1}>{item.nombre}</Text>
                      <Text style={styles.progressAmt}>{item.total_vendido} {unidadAbrev} · <Text style={{fontWeight: FontWeight.bold}}>{formatCurrency(item.total_recaudado)}</Text></Text>
                    </View>
                    <View style={styles.progressBarTrack}>
                      <View style={[styles.progressBarFill, { width: `${pct}%`, backgroundColor: Colors.primaryLight }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </Card>

        {/* Ventas por Categoría */}
        <Text style={styles.sectionTitle}>Ventas por Categoría</Text>
        <Card style={styles.progressCard}>
          {ventasPorCat.length === 0 ? (
            <View style={styles.emptyStateContainer}>
              <MaterialIcons name="category" size={32} color={Colors.textMuted} />
              <Text style={styles.emptyStateText}>Sin datos por categorías</Text>
            </View>
          ) : (
            <View style={{ gap: Spacing.md }}>
              {ventasPorCat.map((item) => {
                const pct = (item.total / maxCatTotal) * 100;
                return (
                  <View key={item.categoria} style={styles.progressRow}>
                    <View style={styles.progressHeader}>
                      <Text style={styles.progressLabel} numberOfLines={1}>{item.categoria}</Text>
                      <Text style={styles.progressAmt}>{formatCurrency(item.total)}</Text>
                    </View>
                    <View style={styles.progressBarTrack}>
                      <View style={[styles.progressBarFill, { width: `${pct}%`, backgroundColor: Colors.accentLight }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </Card>

        {/* Ranking de Clientes */}
        <Text style={styles.sectionTitle}>Ranking de Clientes</Text>
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {rankingClientes.length === 0 ? (
            <View style={[styles.emptyStateContainer, { paddingVertical: Spacing.xl }]}>
              <MaterialIcons name="people" size={32} color={Colors.textMuted} />
              <Text style={styles.emptyStateText}>Sin clientes registrados en ventas</Text>
            </View>
          ) : (
            <View>
              {rankingClientes.map((item, index) => (
                <View key={item.nombre}>
                  <View style={styles.leaderboardRow}>
                    <View style={styles.leaderboardLeft}>
                      <View style={[
                        styles.rankBadge,
                        index === 0 && { backgroundColor: '#FFD700' },
                        index === 1 && { backgroundColor: '#C0C0C0' },
                        index === 2 && { backgroundColor: '#CD7F32' },
                      ]}>
                        {index < 3 ? (
                          <MaterialIcons name="emoji-events" size={15} color="#000" />
                        ) : (
                          <Text style={styles.rankText}>
                            {index + 1}
                          </Text>
                        )}
                      </View>
                      <View>
                        <Text style={styles.clientName} numberOfLines={1}>{item.nombre}</Text>
                        <Text style={styles.clientPurchases}>{item.total_compras} compras</Text>
                      </View>
                    </View>
                    <Text style={styles.clientTotal}>{formatCurrency(item.total_gastado)}</Text>
                  </View>
                  {index < rankingClientes.length - 1 && <View style={styles.clientDivider} />}
                </View>
              ))}
            </View>
          )}
        </Card>

        {/* Producto estrella */}
        {resumen.productoMasVendido && (
          <>
            <Text style={styles.sectionTitle}>Destacado del día</Text>
            <Card style={styles.starCard}>
              <View style={styles.starRow}>
                <View style={[styles.starIcon, { backgroundColor: `${Colors.warning}15` }]}>
                  <MaterialIcons name="emoji-events" size={28} color={Colors.warning} />
                </View>
                <View style={styles.starInfo}>
                  <Text style={styles.starLabel}>Producto más vendido</Text>
                  <Text style={styles.starName}>{resumen.productoMasVendido}</Text>
                </View>
              </View>
            </Card>
          </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {showPicker !== null && (
        <DateTimePicker
          value={showPicker === 'inicio' ? fechaInicio : fechaFin}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          maximumDate={new Date()}
          onChange={onDateChange}
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.bgCard,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  menuBtn: { paddingVertical: 4, paddingRight: 4 },
  headerTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  headerDate: { fontSize: FontSize.sm, color: Colors.textMuted, fontWeight: FontWeight.medium },
  subtitle: { fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2, textTransform: 'capitalize' },

  scroll: { paddingHorizontal: Spacing.md, paddingTop: Spacing.md },
  sectionTitle: {
    fontSize: FontSize.xs, fontWeight: FontWeight.heavy, color: Colors.textMuted,
    textTransform: 'uppercase', letterSpacing: 1,
    marginBottom: Spacing.sm, marginTop: Spacing.md,
  },

  filterCard: {
    padding: Spacing.md,
    marginBottom: Spacing.xs,
    backgroundColor: Colors.bgCard,
  },
  filterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  filterTitle: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  dateButton: {
    flex: 1,
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 10,
    paddingHorizontal: Spacing.md,
  },
  dateLabel: {
    fontSize: 9,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    fontWeight: FontWeight.heavy,
    marginBottom: 2,
  },
  dateValue: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  dateSeparator: {
    justifyContent: 'center',
    alignItems: 'center',
  },

  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  kpi:     { flex: 1, minWidth: '45%', gap: 6 },
  kpiIcon: { width: 36, height: 36, borderRadius: Radius.md, justifyContent: 'center', alignItems: 'center' },
  kpiValue:{ fontSize: FontSize.xl, fontWeight: FontWeight.heavy },
  kpiLabel:{ fontSize: FontSize.xs, color: Colors.textMuted },

  chartCard: { padding: Spacing.md },
  emptyChart: { alignItems: 'center', gap: Spacing.xl, paddingVertical: Spacing.xl },
  emptyText:  { color: Colors.textMuted, fontSize: FontSize.md },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 160, gap: 6 },
  barWrap: { alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: 3 },
  barTrack:{ width: '100%', height: 110, justifyContent: 'flex-end', backgroundColor: Colors.bgInput, borderRadius: Radius.sm, overflow: 'hidden' },
  bar:     { width: '100%', minHeight: 4, borderRadius: Radius.sm },
  barAmount:{ fontSize: 9, color: Colors.textMuted },
  barDay:  { fontSize: 10, color: Colors.textSecondary, textTransform: 'capitalize', fontWeight: FontWeight.medium },
  barCount:{ fontSize: 9, color: Colors.accent },

  paymentCard: { padding: Spacing.md },
  segmentedBar: {
    flexDirection: 'row',
    height: 16,
    borderRadius: Radius.full,
    overflow: 'hidden',
    backgroundColor: Colors.bgInput,
  },
  segment: {
    height: '100%',
  },
  methodsList: {
    gap: Spacing.sm,
  },
  methodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.xs,
  },
  methodLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  methodIconBox: {
    width: 32,
    height: 32,
    borderRadius: Radius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  methodName: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semi,
    color: Colors.textPrimary,
  },
  methodCount: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: 1,
  },
  methodValue: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
  },
  methodPct: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: 1,
  },

  progressCard: { padding: Spacing.md },
  progressRow: {
    gap: 6,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    flex: 1,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semi,
    color: Colors.textPrimary,
    marginRight: Spacing.sm,
  },
  progressAmt: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  progressBarTrack: {
    height: 8,
    borderRadius: Radius.full,
    backgroundColor: Colors.bgInput,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: Radius.full,
  },

  leaderboardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
  },
  leaderboardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  rankBadge: {
    width: 28,
    height: 28,
    borderRadius: Radius.full,
    backgroundColor: Colors.bgInput,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rankText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  clientName: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semi,
    color: Colors.textPrimary,
  },
  clientPurchases: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: 1,
  },
  clientTotal: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  clientDivider: {
    height: 1,
    backgroundColor: Colors.borderLight,
    marginLeft: 48,
  },

  emptyStateContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.lg,
    gap: Spacing.xs,
  },
  emptyStateText: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
  },

  starCard: {},
  starRow:  { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  starIcon: { width: 56, height: 56, borderRadius: Radius.lg, justifyContent: 'center', alignItems: 'center' },
  starInfo: { flex: 1 },
  starLabel:{ fontSize: FontSize.xs, color: Colors.textMuted, marginBottom: 4 },
  starName: { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary },

  exportBtn: {
    padding: Spacing.xs,
    backgroundColor: `${Colors.success}15`,
    borderRadius: Radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
