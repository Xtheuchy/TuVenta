import { useState, useCallback, useMemo, useRef } from 'react';
import { Alert } from 'react-native';

import { useVentaStore } from '@/src/store/useVentaStore';
import { productoService } from '@/src/services/productoService';
import type { ReadonlyCartItem } from '@/src/features/venta/types/venta.types';
import type { Cliente, MetodoPago, Producto } from '@/src/types/models';

interface InformacionVuelto {
  readonly vuelto: number;
  readonly faltaPagar: number;
  readonly mostrarResultado: boolean;
  readonly esVueltoSuficiente: boolean;
}

export function useNuevaVenta() {
  // Selectores del store de Zustand para reactividad de grano fino en la UI
  const items = useVentaStore((s) => s.items) as readonly ReadonlyCartItem[];
  const clienteSeleccionado = useVentaStore((s) => s.clienteSeleccionado);
  const descuentoPct = useVentaStore((s) => s.descuentoPct);
  const metodoPago = useVentaStore((s) => s.metodoPago);
  const cargando = useVentaStore((s) => s.isLoading);

  const storeAgregarProducto = useVentaStore((s) => s.agregarProducto);
  const storeQuitarProducto = useVentaStore((s) => s.quitarProducto);
  const storeActualizarCantidad = useVentaStore((s) => s.actualizarCantidad);
  const storeSetCliente = useVentaStore((s) => s.setCliente);
  const storeSetDescuento = useVentaStore((s) => s.setDescuento);
  const storeSetMetodoPago = useVentaStore((s) => s.setMetodoPago);
  const storeLimpiarCarrito = useVentaStore((s) => s.limpiarCarrito);

  // Estado local para interacción de modales e inputs
  const [mostrarModalProducto, setMostrarModalProducto] = useState<boolean>(false);
  const [mostrarModalCliente, setMostrarModalCliente] = useState<boolean>(false);
  const [textoDescuento, setTextoDescuento] = useState<string>('');
  const [textoMontoPaga, setTextoMontoPaga] = useState<string>('');
  const [estaConfirmando, setEstaConfirmando] = useState<boolean>(false);
  const [fechaVenta, setFechaVenta] = useState<Date>(() => new Date());

  // Semáforo sincrónico de bajo nivel para prevenir condiciones de carrera por clicks rápidos (Double-Tap)
  const clickGuardRef = useRef<boolean>(false);

  // 1. Estado derivado usando useMemo para alto rendimiento en UI
  const subtotal = useMemo(() => {
    return Math.round(items.reduce((acc, item) => acc + item.subtotal, 0) * 100) / 100;
  }, [items]);

  const descuento = useMemo(() => {
    return Math.round(subtotal * (descuentoPct / 100) * 100) / 100;
  }, [subtotal, descuentoPct]);

  const total = useMemo(() => {
    return Math.round((subtotal - descuento) * 100) / 100;
  }, [subtotal, descuento]);

  const tieneStockInsuficiente = useMemo(() => {
    return items.some((item) => item.cantidad > item.producto.stock);
  }, [items]);

  const informacionVuelto = useMemo<InformacionVuelto>(() => {
    const pagaCon = parseFloat(textoMontoPaga);
    if (isNaN(pagaCon) || pagaCon <= 0) {
      return { vuelto: 0, faltaPagar: total, mostrarResultado: false, esVueltoSuficiente: false };
    }
    const diferencia = Math.round((pagaCon - total) * 100) / 100;
    if (diferencia >= 0) {
      return { vuelto: diferencia, faltaPagar: 0, mostrarResultado: true, esVueltoSuficiente: true };
    } else {
      return { vuelto: 0, faltaPagar: Math.round(Math.abs(diferencia) * 100) / 100, mostrarResultado: true, esVueltoSuficiente: false };
    }
  }, [textoMontoPaga, total]);

  // 2. Callbacks estables para evitar re-renderizados innecesarios de componentes hijos
  const agregarProducto = useCallback((producto: Producto, cantidad?: number) => {
    storeAgregarProducto(producto, cantidad);
  }, [storeAgregarProducto]);

  const quitarProducto = useCallback((productoId: number) => {
    storeQuitarProducto(productoId);
  }, [storeQuitarProducto]);

  const actualizarCantidad = useCallback((productoId: number, cantidad: number) => {
    storeActualizarCantidad(productoId, cantidad);
  }, [storeActualizarCantidad]);

  const setCliente = useCallback((cliente: Cliente | null) => {
    storeSetCliente(cliente);
  }, [storeSetCliente]);

  const setMetodoPago = useCallback((metodo: MetodoPago) => {
    storeSetMetodoPago(metodo);
    setTextoMontoPaga('');
  }, [storeSetMetodoPago]);

  const handleVentaRapida = useCallback(async () => {
    try {
      const favoritos = await new Promise<Producto[]>((resolve) => {
        setTimeout(() => {
          resolve(productoService.getFavoritos(50));
        }, 0);
      });

      if (favoritos.length === 0) {
        Alert.alert(
          'Sin favoritos',
          'No tienes productos marcados como favoritos. Ve al catálogo de productos y marca algunos con el icono de estrella.'
        );
        return;
      }

      let agregados = 0;
      favoritos.forEach((prod) => {
        if (prod.stock > 0) {
          storeAgregarProducto(prod, 1);
          agregados++;
        }
      });

      if (agregados === 0) {
        Alert.alert('Sin stock', 'Tus productos favoritos no tienen stock disponible.');
      }
    } catch (err) {
      console.warn('Error en venta rápida:', err);
    }
  }, [storeAgregarProducto]);

  const handleDescuentoChange = useCallback((texto: string) => {
    const formateado = texto.replace(',', '.');
    if (formateado === '') {
      setTextoDescuento('');
      storeSetDescuento(0);
      return;
    }
    if (/^\d*\.?\d*$/.test(formateado)) {
      const valor = parseFloat(formateado);
      if (!isNaN(valor)) {
        if (valor <= 100) {
          setTextoDescuento(formateado);
          storeSetDescuento(valor);
        }
      } else {
        setTextoDescuento(formateado);
        storeSetDescuento(0);
      }
    }
  }, [storeSetDescuento]);

  /**
   * Confirmación de Venta con Estabilización Absoluta de Dependencias.
   * Lee dinámicamente del estado actual del store mediante useVentaStore.getState()
   * y bloquea clics concurrentes sincrónicamente usando clickGuardRef.current.
   * El arreglo de dependencias es estrictamente [] para evitar re-creación de callbacks.
   */
  const handleConfirmar = useCallback(async (onSuccess: (id: number) => void) => {
    // Lectura no reactiva del store en el instante del clic
    const estadoActual = useVentaStore.getState();

    if (estadoActual.items.length === 0) {
      Alert.alert('Carrito vacío', 'Agrega al menos un producto antes de confirmar.');
      return;
    }

    // Bloqueo semafórico sincrónico in-memory
    if (estadoActual.isLoading || clickGuardRef.current) {
      return;
    }

    clickGuardRef.current = true;
    setEstaConfirmando(true);

    try {
      const id = await estadoActual.confirmarVenta(fechaVenta.toISOString());
      onSuccess(id);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'No se pudo registrar la venta.');
    } finally {
      setEstaConfirmando(false);
      clickGuardRef.current = false;
    }
  }, [fechaVenta]); // Cero dependencias reactivas para una estabilidad de renderizado total

  const manejarMontoPagaChange = useCallback((texto: string) => {
    const formateado = texto.replace(',', '.');
    if (formateado === '' || /^\d*\.?\d*$/.test(formateado)) {
      setTextoMontoPaga(formateado);
    }
  }, []);

  const handleLimpiarCarrito = useCallback(() => {
    Alert.alert('Limpiar carrito', '¿Deseas vaciar todos los productos?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Limpiar',
        style: 'destructive',
        onPress: () => {
          storeLimpiarCarrito();
          setTextoDescuento('');
          setTextoMontoPaga('');
        },
      },
    ]);
  }, [storeLimpiarCarrito]);

  return {
    items,
    clienteSeleccionado,
    descuentoPct,
    metodoPago,
    subtotal,
    descuento,
    total,
    isLoading: cargando || estaConfirmando,
    tieneStockInsuficiente,
    showProductModal: mostrarModalProducto,
    showClientModal: mostrarModalCliente,
    descuentoText: textoDescuento,
    montoPagaText: textoMontoPaga,
    vueltoInfo: informacionVuelto,
    setShowProductModal: setMostrarModalProducto,
    setShowClientModal: setMostrarModalCliente,
    setMontoPagaText: manejarMontoPagaChange,
    agregarProducto,
    quitarProducto,
    actualizarCantidad,
    setCliente,
    setMetodoPago,
    handleVentaRapida,
    handleDescuentoChange,
    handleConfirmar,
    handleLimpiarCarrito,
    fechaVenta,
    setFechaVenta,
  };
}
