import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Animated,
  Easing,
  Dimensions,
  Image,
  PanResponder,
} from 'react-native';
import { usePathname, useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { useDrawerStore } from '@/src/store/useDrawerStore';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_WIDTH = Math.min(SCREEN_WIDTH * 0.78, 310);

type MIName = React.ComponentProps<typeof MaterialIcons>['name'];

interface MenuItem {
  label: string;
  icon: MIName;
  route: Href; // La ruta destino en router.push
  matchPrefix: string; // Para determinar si esta activo
}

const MENU_ITEMS: MenuItem[] = [
  { label: 'Inicio', icon: 'home', route: '/(tabs)', matchPrefix: '/(tabs)' },
  { label: 'Ventas', icon: 'receipt-long', route: '/(tabs)/ventas', matchPrefix: '/ventas' },
  { label: 'Productos', icon: 'inventory-2', route: '/(tabs)/productos', matchPrefix: '/productos' },
  { label: 'Clientes', icon: 'people', route: '/(tabs)/clientes', matchPrefix: '/clientes' },
  { label: 'Recordatorios', icon: 'alarm', route: '/(tabs)/recordatorios', matchPrefix: '/recordatorios' },
  { label: 'Reportes', icon: 'bar-chart', route: '/(tabs)/reportes', matchPrefix: '/reportes' },
  { label: 'Asistente IA', icon: 'smart-toy', route: '/(tabs)/asistente', matchPrefix: '/asistente' },
  { label: 'Ajustes', icon: 'settings', route: '/(tabs)/ajustes', matchPrefix: '/ajustes' },
];

export default function CustomDrawer() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { isOpen, closeDrawer, openDrawer } = useDrawerStore();
  const [rendered, setRendered] = useState(isOpen);

  const animTranslateX = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const animOpacity = useRef(new Animated.Value(0)).current;

  // Control de gestos cuando el menú está cerrado (deslizar hacia la derecha para abrir)
  const panResponderClosed = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        // Activar si se desplaza hacia la derecha significativamente
        return gestureState.dx > 10;
      },
      onPanResponderGrant: () => {
        setRendered(true);
      },
      onPanResponderMove: (_, gestureState) => {
        let nextX = -DRAWER_WIDTH + gestureState.dx;
        if (nextX > 0) nextX = 0;
        if (nextX < -DRAWER_WIDTH) nextX = -DRAWER_WIDTH;
        animTranslateX.setValue(nextX);

        const progress = (nextX + DRAWER_WIDTH) / DRAWER_WIDTH;
        animOpacity.setValue(progress);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx > DRAWER_WIDTH / 3 || gestureState.vx > 0.4) {
          // Completar apertura
          Animated.parallel([
            Animated.timing(animTranslateX, {
              toValue: 0,
              duration: 200,
              useNativeDriver: true,
            }),
            Animated.timing(animOpacity, {
              toValue: 1,
              duration: 200,
              useNativeDriver: true,
            }),
          ]).start(() => {
            openDrawer();
          });
        } else {
          // Revertir a cerrado
          Animated.parallel([
            Animated.timing(animTranslateX, {
              toValue: -DRAWER_WIDTH,
              duration: 200,
              useNativeDriver: true,
            }),
            Animated.timing(animOpacity, {
              toValue: 0,
              duration: 200,
              useNativeDriver: true,
            }),
          ]).start(() => {
            setRendered(false);
          });
        }
      },
    })
  ).current;

  // Control de gestos cuando el menú está abierto (deslizar hacia la izquierda para cerrar)
  const panResponderOpen = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        // Activar si se arrastra hacia la izquierda
        return gestureState.dx < -10;
      },
      onPanResponderMove: (_, gestureState) => {
        let nextX = gestureState.dx;
        if (nextX > 0) nextX = 0;
        if (nextX < -DRAWER_WIDTH) nextX = -DRAWER_WIDTH;
        animTranslateX.setValue(nextX);

        const progress = (nextX + DRAWER_WIDTH) / DRAWER_WIDTH;
        animOpacity.setValue(progress);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx < -DRAWER_WIDTH / 3 || gestureState.vx < -0.4) {
          // Completar cierre
          Animated.parallel([
            Animated.timing(animTranslateX, {
              toValue: -DRAWER_WIDTH,
              duration: 200,
              useNativeDriver: true,
            }),
            Animated.timing(animOpacity, {
              toValue: 0,
              duration: 200,
              useNativeDriver: true,
            }),
          ]).start(() => {
            closeDrawer();
          });
        } else {
          // Reabrir por completo
          Animated.parallel([
            Animated.timing(animTranslateX, {
              toValue: 0,
              duration: 200,
              useNativeDriver: true,
            }),
            Animated.timing(animOpacity, {
              toValue: 1,
              duration: 200,
              useNativeDriver: true,
            }),
          ]).start();
        }
      },
    })
  ).current;

  useEffect(() => {
    if (isOpen) {
      setRendered(true);
      Animated.parallel([
        Animated.timing(animTranslateX, {
          toValue: 0,
          duration: 280,
          easing: Easing.out(Easing.bezier(0.25, 0.46, 0.45, 0.94)),
          useNativeDriver: true,
        }),
        Animated.timing(animOpacity, {
          toValue: 1,
          duration: 280,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(animTranslateX, {
          toValue: -DRAWER_WIDTH,
          duration: 220,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(animOpacity, {
          toValue: 0,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setRendered(false);
      });
    }
  }, [isOpen, animOpacity, animTranslateX]);

  // Determinar si una ruta está activa
  const isItemActive = (item: MenuItem) => {
    // Caso especial para Inicio
    if (item.matchPrefix === '/(tabs)') {
      return pathname === '/' || pathname === '/(tabs)' || pathname === '/index';
    }
    // Para las otras páginas, si la ruta del sistema contiene el prefijo
    return pathname.includes(item.matchPrefix);
  };

  const handleNavigate = (route: Href) => {
    closeDrawer();
    router.navigate(route);
  };

  return (
    <>
      {/* Zona invisible para deslizar y abrir desde el borde izquierdo */}
      {!isOpen && (
        <View
          style={styles.swipeZone}
          {...panResponderClosed.panHandlers}
        />
      )}

      {rendered && (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {/* Backdrop */}
          <Animated.View style={[styles.backdrop, { opacity: animOpacity }]}>
            <Pressable style={styles.backdropPressable} onPress={closeDrawer} />
          </Animated.View>

          {/* Drawer Content */}
          <Animated.View
            {...panResponderOpen.panHandlers}
            style={[
              styles.drawerContainer,
              {
                width: DRAWER_WIDTH,
                transform: [{ translateX: animTranslateX }],
                paddingTop: insets.top + Spacing.md,
                paddingBottom: insets.bottom + Spacing.md,
              },
            ]}
          >
        {/* Header Drawer */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Image
              source={require('@/assets/images/logo-app.png')}
              style={styles.logo}
              resizeMode="contain"
            />
            <View>
              <Text style={styles.appName}>TuVenta</Text>
              <Text style={styles.appVersion}>Control de Negocio</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.closeBtn} onPress={closeDrawer}>
            <MaterialIcons name="chevron-left" size={24} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.divider} />

        {/* Menu Items */}
        <View style={styles.menuContainer}>
          {MENU_ITEMS.map((item) => {
            const active = isItemActive(item);
            return (
              <TouchableOpacity
                key={item.label}
                style={[
                  styles.menuItem,
                  active && styles.menuItemActive,
                ]}
                onPress={() => handleNavigate(item.route)}
                activeOpacity={0.7}
              >
                <View style={[styles.iconBox, active && styles.iconBoxActive]}>
                  <MaterialIcons
                    name={item.icon}
                    size={22}
                    color={active ? Colors.primary : Colors.textSecondary}
                  />
                </View>
                <Text style={[styles.menuLabel, active && styles.menuLabelActive]}>
                  {item.label}
                </Text>
                {active && (
                  <View style={styles.activeIndicator} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>v1.0.0 · TuVenta App</Text>
          <Text style={styles.footerSubText}>Organiza tus ventas con éxito</Text>
        </View>
      </Animated.View>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.overlay,
  },
  backdropPressable: {
    flex: 1,
  },
  drawerContainer: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: Colors.bgCard,
    borderTopRightRadius: Radius.xl,
    borderBottomRightRadius: Radius.xl,
    shadowColor: Colors.textPrimary,
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 16,
    zIndex: 999,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  logo: {
    width: 44,
    height: 44,
    borderRadius:10
  },
  appName: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  appVersion: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: Radius.full,
    backgroundColor: Colors.bgInput,
    justifyContent: 'center',
    alignItems: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderLight,
    marginVertical: Spacing.md,
  },
  menuContainer: {
    flex: 1,
    paddingHorizontal: Spacing.sm,
    gap: Spacing.xs,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    position: 'relative',
  },
  menuItemActive: {
    backgroundColor: Colors.bgHighlight,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  iconBoxActive: {
    backgroundColor: 'rgba(21, 101, 192, 0.1)',
  },
  menuLabel: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  menuLabelActive: {
    color: Colors.primary,
    fontWeight: FontWeight.bold,
  },
  activeIndicator: {
    position: 'absolute',
    right: Spacing.xs,
    width: 4,
    height: 16,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
  },
  footer: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    alignItems: 'center',
  },
  footerText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  footerSubText: {
    fontSize: FontSize.xs - 1,
    color: Colors.textMuted,
    marginTop: 2,
  },
  swipeZone: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 25,
    backgroundColor: 'transparent',
    zIndex: 99999,
  },
});
