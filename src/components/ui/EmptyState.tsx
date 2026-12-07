import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors, FontSize, FontWeight, Spacing } from '@/constants/theme';

type MIName = React.ComponentProps<typeof MaterialIcons>['name'];

interface EmptyStateProps {
  icon?: MIName;
  title: string;
  subtitle?: string;
}

export function EmptyState({ icon = 'inbox', title, subtitle }: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <View style={styles.iconWrap}>
        <MaterialIcons name={icon} size={40} color={Colors.textMuted} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, paddingVertical: Spacing.xxl },
  iconWrap:  { width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.bgHighlight, justifyContent: 'center', alignItems: 'center' },
  title:     { fontSize: FontSize.lg, fontWeight: FontWeight.semi, color: Colors.textSecondary, textAlign: 'center' },
  subtitle:  { fontSize: FontSize.md, color: Colors.textMuted, textAlign: 'center', paddingHorizontal: Spacing.xl },
});
