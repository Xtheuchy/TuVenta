import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';

import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { formatCurrency } from '@/src/utils/format';

interface PropiedadesItemCarrito {
  readonly id: number;
  readonly nombre: string;
  readonly precio: number;
  readonly unidad: string;
  readonly cantidad: number;
  readonly subtotal: number;
  readonly stock: number;
  readonly tipoMedida: string;
  readonly onIncrease: (id: number) => void;
  readonly onDecrease: (id: number) => void;
  readonly onRemove: (id: number) => void;
  readonly onUpdateQty: (id: number, qty: number) => void;
}

const ComponenteItemCarrito = ({
  id,
  nombre,
  precio,
  unidad,
  cantidad,
  subtotal,
  stock,
  onIncrease,
  onDecrease,
  onRemove,
  onUpdateQty,
}: PropiedadesItemCarrito) => {
  const [cantidadTemporal, setCantidadTemporal] = useState<string>(String(cantidad));

  useEffect(() => {
    setCantidadTemporal(String(cantidad));
  }, [cantidad]);

  const manejarCambioCantidad = (texto: string) => {
    const formateado = texto.replace(',', '.');
    if (formateado === '' || /^\d*\.?\d*$/.test(formateado)) {
      setCantidadTemporal(formateado);
    }
  };

  const manejarPerdidaFoco = () => {
    const parsed = parseFloat(cantidadTemporal);
    if (!isNaN(parsed) && parsed >= 0) {
      onUpdateQty(id, parsed);
    } else {
      setCantidadTemporal(String(cantidad));
    }
  };

  const sinStock = cantidad > stock;

  const presionarDisminuir = () => onDecrease(id);
  const presionarIncrementar = () => onIncrease(id);
  const presionarEliminar = () => onRemove(id);

  return (
    <View style={styles.cartItem}>
      <View style={styles.cartItemLeft}>
        <Text style={styles.cartItemName} numberOfLines={1}>
          {nombre}
        </Text>
        <Text style={styles.cartItemPrice}>
          {formatCurrency(precio)} / {unidad}
        </Text>
        {sinStock && (
          <Text style={styles.stockWarning}>
            ¡Stock insuficiente! (Disp: {stock})
          </Text>
        )}
      </View>

      <View style={styles.cartItemRight}>
        <View style={styles.qtyRow}>
          <TouchableOpacity style={styles.qtyBtn} onPress={presionarDisminuir} activeOpacity={0.6}>
            <MaterialIcons name="remove" size={16} color={Colors.textPrimary} />
          </TouchableOpacity>
          <TextInput
            style={[styles.qtyInput, sinStock && styles.qtyInputError]}
            value={cantidadTemporal}
            onChangeText={manejarCambioCantidad}
            onBlur={manejarPerdidaFoco}
            onSubmitEditing={manejarPerdidaFoco}
            keyboardType="decimal-pad"
            selectTextOnFocus
            maxLength={6}
          />
          <TouchableOpacity style={styles.qtyBtn} onPress={presionarIncrementar} activeOpacity={0.6}>
            <MaterialIcons name="add" size={16} color={Colors.textPrimary} />
          </TouchableOpacity>
        </View>
        <Text style={styles.cartItemSub}>{formatCurrency(subtotal)}</Text>
      </View>

      <TouchableOpacity style={styles.removeBtn} onPress={presionarEliminar} activeOpacity={0.6}>
        <MaterialIcons name="close" size={18} color={Colors.danger} />
      </TouchableOpacity>
    </View>
  );
};

// Función de comparación personalizada para React.memo para evitar re-renderizados innecesarios
const sonPropiedadesIguales = (previo: PropiedadesItemCarrito, siguiente: PropiedadesItemCarrito): boolean => {
  return (
    previo.id === siguiente.id &&
    previo.nombre === siguiente.nombre &&
    previo.precio === siguiente.precio &&
    previo.unidad === siguiente.unidad &&
    previo.cantidad === siguiente.cantidad &&
    previo.subtotal === siguiente.subtotal &&
    previo.stock === siguiente.stock &&
    previo.tipoMedida === siguiente.tipoMedida
  );
};

export const CartItem = React.memo(ComponenteItemCarrito, sonPropiedadesIguales);

const styles = StyleSheet.create({
  cartItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  cartItemLeft: { flex: 1 },
  cartItemName: { fontSize: FontSize.md, fontWeight: FontWeight.medium, color: Colors.textPrimary },
  cartItemPrice: { fontSize: FontSize.sm, color: Colors.textMuted, marginTop: 2 },
  cartItemRight: { alignItems: 'flex-end', gap: 6 },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  qtyBtn: { padding: 6 },
  qtyInput: {
    width: 48,
    textAlign: 'center',
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    paddingVertical: 0,
  },
  qtyInputError: {
    color: Colors.danger,
  },
  stockWarning: {
    fontSize: FontSize.xs,
    color: Colors.danger,
    fontWeight: FontWeight.bold,
    marginTop: 2,
  },
  cartItemSub: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.accentLight },
  removeBtn: { padding: 4 },
});
