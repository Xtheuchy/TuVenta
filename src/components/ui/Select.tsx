import React, { useState, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, Modal, FlatList,
  StyleSheet, StyleProp, ViewStyle,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import Animated, { SlideInDown } from 'react-native-reanimated';

export interface SelectOption {
  label: string;
  value: string | number;
  sub?: string;
}

interface SelectProps {
  label?: string;
  placeholder?: string;
  options: SelectOption[];
  value?: string | number | null;
  onChange: (value: string | number) => void;
  error?: string;
  style?: StyleProp<ViewStyle>;
}

export function Select({
  label, placeholder = 'Seleccionar...', options,
  value, onChange, error, style,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find(o => o.value === value);

  const renderOptionItem = useCallback(({ item }: { readonly item: SelectOption }) => {
    const isSelected = item.value === value;
    return (
      <TouchableOpacity
        style={[styles.option, isSelected && styles.optionSelected]}
        activeOpacity={0.7}
        onPress={() => { onChange(item.value); setOpen(false); }}
      >
        <View style={styles.optionLeft}>
          <Text style={[styles.optionLabel, isSelected && styles.optionLabelSelected]}>
            {item.label}
          </Text>
          {item.sub && <Text style={styles.optionSub}>{item.sub}</Text>}
        </View>
        {isSelected && <MaterialIcons name="check" size={18} color={Colors.primary} />}
      </TouchableOpacity>
    );
  }, [value, onChange]);

  const renderSeparator = useCallback(() => <View style={styles.sep} />, []);

  return (
    <View style={[styles.wrapper, style]}>
      {label && <Text style={styles.label}>{label}</Text>}

      <TouchableOpacity
        style={[styles.trigger, error ? styles.triggerError : undefined]}
        activeOpacity={0.7}
        onPress={() => setOpen(true)}
      >
        <Text style={[styles.triggerText, !selected && styles.placeholder]}>
          {selected ? selected.label : placeholder}
        </Text>
        <MaterialIcons name="unfold-more" size={18} color={Colors.textMuted} />
      </TouchableOpacity>

      {error && <Text style={styles.errorText}>{error}</Text>}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setOpen(false)}>
          <Animated.View style={styles.sheet} entering={SlideInDown.duration(200)}>
            {label && <Text style={styles.sheetTitle}>{label}</Text>}
            <FlatList
              data={options}
              keyExtractor={o => String(o.value)}
              ItemSeparatorComponent={renderSeparator}
              renderItem={renderOptionItem}
            />
          </Animated.View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 6 },
  label: { fontSize: FontSize.sm, fontWeight: FontWeight.medium, color: Colors.textSecondary },

  trigger: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: Colors.bgInput, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.border,
    paddingHorizontal: Spacing.md, paddingVertical: 13,
  },
  triggerError: { borderColor: Colors.danger },
  triggerText:  { fontSize: FontSize.md, color: Colors.textPrimary, flex: 1 },
  placeholder:  { color: Colors.textMuted },
  errorText:    { fontSize: FontSize.xs, color: Colors.danger },

  overlay: { flex: 1, backgroundColor: Colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: Colors.bgCard, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    maxHeight: '65%', paddingBottom: 32,
  },
  sheetTitle: {
    fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary,
    paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },

  option: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.lg, paddingVertical: 14 },
  optionSelected: { backgroundColor: Colors.bgHighlight },
  optionLeft:  { flex: 1 },
  optionLabel: { fontSize: FontSize.md, color: Colors.textPrimary },
  optionLabelSelected: { color: Colors.primary, fontWeight: FontWeight.semi },
  optionSub:   { fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2 },
  sep:         { height: 1, backgroundColor: Colors.borderLight },
});
