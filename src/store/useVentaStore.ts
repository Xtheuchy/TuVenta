import { create } from 'zustand';
import type { ItemCarrito, Producto, MetodoPago, Cliente } from '../types/models';
import { ventaService } from '../services/ventaService';

interface VentaState {
  // Carrito
  items: ItemCarrito[];
  clienteSeleccionado: Cliente | null;
  descuentoPct: number;
  metodoPago: MetodoPago;
  // Totales derivados (calculados)
  subtotal: number;
  descuento: number;
  total: number;
  // UI
  isLoading: boolean;
  error: string | null;
}

interface VentaActions {
  agregarProducto: (producto: Producto, cantidad?: number) => void;
  quitarProducto: (productoId: number) => void;
  actualizarCantidad: (productoId: number, cantidad: number) => void;
  setCliente: (cliente: Cliente | null) => void;
  setDescuento: (pct: number) => void;
  setMetodoPago: (metodo: MetodoPago) => void;
  confirmarVenta: (fechaCreacion?: string) => Promise<number>; // retorna ID de venta creada
  limpiarCarrito: () => void;
  clearError: () => void;
}

const INITIAL_STATE: VentaState = {
  items: [],
  clienteSeleccionado: null,
  descuentoPct: 0,
  metodoPago: 'efectivo',
  subtotal: 0,
  descuento: 0,
  total: 0,
  isLoading: false,
  error: null,
};

function recalcularTotales(
  items: ItemCarrito[],
  descuentoPct: number
): Pick<VentaState, 'subtotal' | 'descuento' | 'total'> {
  const subtotal = Math.round(items.reduce((acc, i) => acc + i.subtotal, 0) * 100) / 100;
  const descuento = Math.round(subtotal * (descuentoPct / 100) * 100) / 100;
  const total = Math.round((subtotal - descuento) * 100) / 100;
  return { subtotal, descuento, total };
}

export const useVentaStore = create<VentaState & VentaActions>((set, get) => ({
  ...INITIAL_STATE,

  agregarProducto: (producto, cantidad = 1) => {
    const { items, descuentoPct } = get();
    const existente = items.find(i => i.producto.id === producto.id);

    let nuevosItems: ItemCarrito[];
    if (existente) {
      const nuevaCantidad = existente.cantidad + cantidad;
      nuevosItems = items.map(i =>
        i.producto.id === producto.id
          ? { ...i, cantidad: nuevaCantidad, subtotal: Math.round(nuevaCantidad * producto.precio * 100) / 100 }
          : i
      );
    } else {
      nuevosItems = [
        ...items,
        {
          producto,
          cantidad,
          subtotal: Math.round(cantidad * producto.precio * 100) / 100,
        },
      ];
    }

    set({ items: nuevosItems, ...recalcularTotales(nuevosItems, descuentoPct) });
  },

  quitarProducto: (productoId) => {
    const { items, descuentoPct } = get();
    const nuevosItems = items.filter(i => i.producto.id !== productoId);
    set({ items: nuevosItems, ...recalcularTotales(nuevosItems, descuentoPct) });
  },

  actualizarCantidad: (productoId, cantidad) => {
    if (cantidad <= 0) {
      get().quitarProducto(productoId);
      return;
    }
    const { items, descuentoPct } = get();
    const nuevosItems = items.map(i =>
      i.producto.id === productoId
        ? { ...i, cantidad, subtotal: Math.round(cantidad * i.producto.precio * 100) / 100 }
        : i
    );
    set({ items: nuevosItems, ...recalcularTotales(nuevosItems, descuentoPct) });
  },

  setCliente: (cliente) => set({ clienteSeleccionado: cliente }),

  setDescuento: (pct) => {
    const { items } = get();
    set({ descuentoPct: pct, ...recalcularTotales(items, pct) });
  },

  setMetodoPago: (metodo) => set({ metodoPago: metodo }),

  confirmarVenta: async (fechaCreacion?: string) => {
    const { items, clienteSeleccionado, metodoPago, subtotal, descuento, total } = get();

    if (items.length === 0) throw new Error('El carrito está vacío.');

    set({ isLoading: true, error: null });

    try {
      const venta = await ventaService.crear({
        cliente_id: clienteSeleccionado?.id ?? null,
        subtotal,
        descuento,
        total,
        metodo_pago: metodoPago,
        detalles: items.map(i => ({
          producto_id: i.producto.id,
          cantidad: i.cantidad,
          precio_unitario: i.producto.precio,
          subtotal: i.subtotal,
        })),
        fecha_creacion: fechaCreacion,
      });

      set({ ...INITIAL_STATE });
      return venta.id;
    } catch (e: any) {
      set({ isLoading: false, error: e.message ?? 'Error al registrar la venta.' });
      throw e;
    }
  },

  limpiarCarrito: () => set({ ...INITIAL_STATE }),
  clearError: () => set({ error: null }),
}));
