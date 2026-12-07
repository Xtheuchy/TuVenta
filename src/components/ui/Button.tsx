import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
} from 'react-native';
import { Colors, Radius, FontSize, FontWeight, Spacing } from '@/constants/theme';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';
type Size    = 'sm' | 'md' | 'lg';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
  fullWidth?: boolean;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  style,
  fullWidth = false,
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.75}
      style={[
        styles.base,
        styles[variant],
        styles[size],
        fullWidth && styles.fullWidth,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'ghost' ? Colors.primary : Colors.textPrimary}
        />
      ) : (
        <>
          {icon}
          <Text style={[styles.label, styles[`label_${size}`], styles[`label_${variant}`]]}>
            {label}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    borderRadius: Radius.md,
  },
  fullWidth: { width: '100%' },
  disabled: { opacity: 0.45 },

  // Variantes
  primary:   { backgroundColor: Colors.primary },
  secondary: { backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.border },
  danger:    { backgroundColor: Colors.danger },
  ghost:     { backgroundColor: 'transparent' },

  // Tamaños
  sm: { paddingHorizontal: Spacing.md,  paddingVertical: 8  },
  md: { paddingHorizontal: Spacing.lg,  paddingVertical: 13 },
  lg: { paddingHorizontal: Spacing.xl,  paddingVertical: 16 },

  // Labels base
  label: { fontWeight: FontWeight.semi },

  label_sm:  { fontSize: FontSize.sm, color: Colors.textPrimary },
  label_md:  { fontSize: FontSize.md, color: Colors.textPrimary },
  label_lg:  { fontSize: FontSize.lg, color: Colors.textPrimary },

  label_primary:   { color: Colors.textPrimary },
  label_secondary: { color: Colors.textSecondary },
  label_danger:    { color: Colors.textPrimary },
  label_ghost:     { color: Colors.primary },
});
