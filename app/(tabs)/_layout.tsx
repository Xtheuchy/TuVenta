import { Tabs } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import CustomDrawer from '@/src/components/ui/CustomDrawer';

export default function TabLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            display: 'none',
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Inicio',
          }}
        />
        <Tabs.Screen
          name="ventas"
          options={{
            title: 'Ventas',
          }}
        />
        <Tabs.Screen
          name="productos"
          options={{
            title: 'Productos',
          }}
        />
        <Tabs.Screen
          name="clientes"
          options={{
            title: 'Clientes',
          }}
        />
        <Tabs.Screen
          name="reportes"
          options={{
            title: 'Reportes',
          }}
        />
        <Tabs.Screen
          name="asistente"
          options={{
            title: 'Asistente IA',
          }}
        />
        <Tabs.Screen
          name="recordatorios"
          options={{
            title: 'Recordatorios',
          }}
        />
        <Tabs.Screen
          name="ajustes"
          options={{
            title: 'Ajustes',
          }}
        />
      </Tabs>
      <CustomDrawer />
    </View>
  );
}

