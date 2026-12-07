// ============================================================
//  TEMA TUVENTA — Azul + Verde · CLARO · Profesional
// ============================================================

export const Colors = {
  // Azul primario
  primary:       '#1565C0',
  primaryLight:  '#1976D2',
  primaryDark:   '#0D47A1',

  // Verde acento (dinero, crecimiento)
  accent:        '#00897B',
  accentLight:   '#00A896',
  accentDark:    '#00695C',

  // Semánticos
  success:       '#2E7D32',
  successLight:  '#388E3C',
  warning:       '#E65100',
  danger:        '#C62828',
  dangerLight:   '#D32F2F',
  info:          '#0277BD',

  // ── Fondos CLAROS ────────────────────────────────────────
  bg:            '#F4F6FA',   // fondo general gris azulado
  bgCard:        '#FFFFFF',   // tarjetas blancas
  bgInput:       '#EDF1F7',   // inputs
  bgModal:       '#FFFFFF',
  bgHighlight:   '#E3EBF8',   // resaltados suaves

  // Bordes
  border:        '#D5E0EF',
  borderLight:   '#E8EFF8',

  // Texto oscuro sobre fondo claro
  textPrimary:   '#0D1B2A',
  textSecondary: '#3D5A7A',
  textMuted:     '#7A96B0',

  // Overlay
  overlay: 'rgba(13,27,42,0.4)',

  // Métodos de pago
  efectivo: '#2E7D32',
  tarjeta:  '#1565C0',
  yape:     '#6A1B9A',
} as const;

export const Spacing = {
  xs:  4,
  sm:  8,
  md:  16,
  lg:  24,
  xl:  32,
  xxl: 48,
} as const;

export const Radius = {
  sm:   6,
  md:   10,
  lg:   14,
  xl:   20,
  full: 999,
} as const;

export const FontSize = {
  xs:   11,
  sm:   13,
  md:   15,
  lg:   17,
  xl:   20,
  xxl:  26,
  xxxl: 34,
} as const;

export const FontWeight = {
  regular: '400' as const,
  medium:  '500' as const,
  semi:    '600' as const,
  bold:    '700' as const,
  heavy:   '800' as const,
};

export const estadoColor: Record<string, string> = {
  completado: Colors.successLight,
  anulado:    Colors.dangerLight,
};

export const metodoPagoColor: Record<string, string> = {
  efectivo: Colors.efectivo,
  tarjeta:  Colors.tarjeta,
  yape:     Colors.yape,
};

export const metodoPagoLabel: Record<string, string> = {
  efectivo: 'Efectivo',
  tarjeta:  'Tarjeta',
  yape:     'Yape',
};
