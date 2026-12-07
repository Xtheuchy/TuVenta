import * as SecureStore from 'expo-secure-store';
import { categoryRepository } from '../database/repositories/categoryRepository';
import { clienteRepository } from '../database/repositories/clienteRepository';
import { productoRepository } from '../database/repositories/productoRepository';
import { settingsRepository } from '../database/repositories/settingsRepository';
import { detalleVentaRepository, ventaRepository } from '../database/repositories/ventaRepository';
import { reporteService } from './reporteService';

import { normalizarFecha } from '../utils/date';

// Definición de las herramientas que el asistente de IA puede llamar
const AI_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'obtener_resumen_ventas',
      description: 'Resumen financiero en rango de fechas.',
      parameters: {
        type: 'object',
        properties: {
          fecha_inicio: { type: 'string', description: 'YYYY-MM-DD HH:mm:ss' },
          fecha_fin: { type: 'string', description: 'YYYY-MM-DD HH:mm:ss' }
        },
        required: ['fecha_inicio', 'fecha_fin']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'obtener_ventas_por_dia',
      description: 'Ventas agrupadas por día en rango de fechas.',
      parameters: {
        type: 'object',
        properties: {
          fecha_inicio: { type: 'string', description: 'YYYY-MM-DD HH:mm:ss' },
          fecha_fin: { type: 'string', description: 'YYYY-MM-DD HH:mm:ss' }
        },
        required: ['fecha_inicio', 'fecha_fin']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'obtener_top_productos',
      description: 'Ranking de productos más vendidos.',
      parameters: {
        type: 'object',
        properties: {
          fecha_inicio: { type: 'string', description: 'YYYY-MM-DD HH:mm:ss' },
          fecha_fin: { type: 'string', description: 'YYYY-MM-DD HH:mm:ss' },
          limite: { type: 'string', description: 'Límite (defecto 5)' }
        },
        required: ['fecha_inicio', 'fecha_fin']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'obtener_ventas_por_categoria',
      description: 'Ventas por categoría en rango de fechas.',
      parameters: {
        type: 'object',
        properties: {
          fecha_inicio: { type: 'string', description: 'YYYY-MM-DD HH:mm:ss' },
          fecha_fin: { type: 'string', description: 'YYYY-MM-DD HH:mm:ss' }
        },
        required: ['fecha_inicio', 'fecha_fin']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'obtener_ranking_clientes',
      description: 'Clientes que más han gastado.',
      parameters: {
        type: 'object',
        properties: {
          fecha_inicio: { type: 'string', description: 'YYYY-MM-DD HH:mm:ss' },
          fecha_fin: { type: 'string', description: 'YYYY-MM-DD HH:mm:ss' },
          limite: { type: 'string', description: 'Límite (defecto 5)' }
        },
        required: ['fecha_inicio', 'fecha_fin']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'obtener_stock_actual',
      description: 'Inventario general de productos (defecto 10, max 15; usar buscar_productos para búsquedas específicas).',
      parameters: {
        type: 'object',
        properties: {
          limite: { type: 'string', description: 'Límite (defecto 10, max 15)' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'buscar_o_listar_clientes',
      description: 'Busca o lista clientes (defecto 10, max 15).',
      parameters: {
        type: 'object',
        properties: {
          criterio_busqueda: { type: 'string', description: 'Filtro por nombre/doc/tel (opcional)' },
          limite: { type: 'string', description: 'Límite (defecto 10, max 15)' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'buscar_productos',
      description: 'Busca productos por nombre o código (defecto 10, max 15).',
      parameters: {
        type: 'object',
        properties: {
          criterio_busqueda: { type: 'string', description: 'Nombre o código' },
          limite: { type: 'string', description: 'Límite (defecto 10, max 15)' }
        },
        required: ['criterio_busqueda']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'obtener_productos_bajo_stock',
      description: 'Productos activos con stock <= 5 (defecto 10, max 15).',
      parameters: {
        type: 'object',
        properties: {
          limite: { type: 'string', description: 'Límite (defecto 10, max 15)' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'obtener_ventas_recientes',
      description: 'Historial de las últimas ventas realizadas (defecto 5, max 10).',
      parameters: {
        type: 'object',
        properties: {
          limite: { type: 'string', description: 'Límite (defecto 5, max 10)' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'obtener_detalle_venta',
      description: 'Detalle completo de una venta por ID.',
      parameters: {
        type: 'object',
        properties: {
          venta_id: { type: 'string', description: 'ID de la venta' }
        },
        required: ['venta_id']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'obtener_ventas_por_metodo_pago',
      description: 'Monto y cantidad agrupados por método de pago.',
      parameters: {
        type: 'object',
        properties: {
          fecha_inicio: { type: 'string', description: 'YYYY-MM-DD HH:mm:ss' },
          fecha_fin: { type: 'string', description: 'YYYY-MM-DD HH:mm:ss' }
        },
        required: ['fecha_inicio', 'fecha_fin']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'obtener_categorias',
      description: 'Lista de categorías del negocio.',
      parameters: { type: 'object', properties: {} }
    }
  }
];

export const aiService = {
  /** Obtiene la clave de API guardada */
  async getApiKey(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync('groq_api_key');
    } catch (error) {
      console.error('Error al recuperar la API Key de Groq desde el almacenamiento seguro:', error);
      return null;
    }
  },

  /** Guarda una nueva clave de API */
  async setApiKey(key: string): Promise<void> {
    try {
      const limpia = key.trim();
      await SecureStore.setItemAsync('groq_api_key', limpia);
    } catch (error) {
      console.error('Error al guardar la API Key de Groq en el almacenamiento seguro:', error);
      throw new Error('No se pudo guardar la clave API de forma segura.');
    }
  },

  /** Elimina la clave de API */
  async removeApiKey(): Promise<void> {
    try {
      await SecureStore.deleteItemAsync('groq_api_key');
    } catch (error) {
      console.error('Error al eliminar la API Key de Groq del almacenamiento seguro:', error);
      throw new Error('No se pudo eliminar la clave API del almacenamiento seguro.');
    }
  },

  /** Obtiene el modelo de IA seleccionado */
  async getModel(): Promise<string> {
    return (await settingsRepository.get('groq_model')) || 'openai/gpt-oss-120b';
  },

  /** Guarda el modelo de IA seleccionado */
  async setModel(model: string): Promise<void> {
    await settingsRepository.set('groq_model', model);
  },

  /** Ejecuta una herramienta local y retorna el resultado en string */
  async ejecutarHerramienta(name: string, args: any): Promise<string> {
    const safeArgs = args || {};
    try {
      args = safeArgs;
      switch (name) {
        case 'obtener_resumen_ventas': {
          const inicio = normalizarFecha(args.fecha_inicio, false);
          const fin = normalizarFecha(args.fecha_fin, true);
          const res = await reporteService.getResumenRango(inicio, fin);
          return JSON.stringify({
            total_ventas: res.totalVentas,
            total_recaudado: Number(res.montoTotal.toFixed(2)),
            ticket_promedio: Number(res.ticketPromedio.toFixed(2)),
            producto_mas_vendido: res.productoMasVendido || ''
          });
        }
        case 'obtener_ventas_por_dia': {
          const inicio = normalizarFecha(args.fecha_inicio, false);
          const fin = normalizarFecha(args.fecha_fin, true);
          const res = await reporteService.getVentasPorDiaRango(inicio, fin);
          return JSON.stringify(res.map(d => ({
            fecha: d.fecha,
            total: Number(d.total.toFixed(2)),
            cantidad: d.cantidad
          })));
        }
        case 'obtener_top_productos': {
          const inicio = normalizarFecha(args.fecha_inicio, false);
          const fin = normalizarFecha(args.fecha_fin, true);
          let limit = args.limite ? Number(args.limite) : 5;
          if (isNaN(limit) || limit < 1) limit = 5;
          if (limit > 15) limit = 15; // Evitar sobreconsumo de tokens
          const res = await reporteService.getTopProductosRango(inicio, fin, limit);
          return JSON.stringify(res.map(p => ({
            nombre: p.nombre,
            cantidad: p.total_vendido,
            unidad: p.unidad_abbreviation ?? (p.producto_tipo_medida === 'peso' ? 'kg' : p.producto_tipo_medida === 'volumen' ? 'L' : 'und'),
            medida: p.producto_tipo_medida,
            total: Number(p.total_recaudado.toFixed(2))
          })));
        }
        case 'obtener_ventas_por_categoria': {
          const inicio = normalizarFecha(args.fecha_inicio, false);
          const fin = normalizarFecha(args.fecha_fin, true);
          const res = await reporteService.getVentasPorCategoriaRango(inicio, fin);
          return JSON.stringify(res.map(c => ({
            categoria: c.categoria,
            total: Number(c.total.toFixed(2))
          })));
        }
        case 'obtener_ranking_clientes': {
          const inicio = normalizarFecha(args.fecha_inicio, false);
          const fin = normalizarFecha(args.fecha_fin, true);
          let limit = args.limite ? Number(args.limite) : 5;
          if (isNaN(limit) || limit < 1) limit = 5;
          if (limit > 15) limit = 15; // Evitar sobreconsumo de tokens
          const res = await reporteService.getRankingClientesRango(inicio, fin, limit);
          return JSON.stringify(res.map(c => ({
            nombre: c.nombre,
            total_gastado: Number(c.total_gastado.toFixed(2)),
            compras: c.total_compras
          })));
        }
        case 'obtener_stock_actual': {
          let limit = args.limite ? Number(args.limite) : 10;
          if (isNaN(limit) || limit < 1) limit = 10;
          if (limit > 15) limit = 15; // Evitar sobreconsumo de tokens al crecer la BD
          const productos = await productoRepository.findAll(true, limit);
          return JSON.stringify(productos.map(p => ({
            nombre: p.nombre,
            codigo: p.codigo,
            stock: p.stock,
            unidad: p.unidad?.abbreviation ?? (p.tipo_medida === 'peso' ? 'kg' : p.tipo_medida === 'volumen' ? 'L' : 'und'),
            precio: Number(p.precio.toFixed(2))
          })));
        }
        case 'buscar_o_listar_clientes': {
          let limit = args.limite ? Number(args.limite) : 10;
          if (isNaN(limit) || limit < 1) limit = 10;
          if (limit > 15) limit = 15; // Evitar sobreconsumo de tokens
          let clientes;
          if (args.criterio_busqueda) {
            clientes = await clienteRepository.search(args.criterio_busqueda.trim(), limit);
          } else {
            clientes = await clienteRepository.findAll(limit);
          }
          return JSON.stringify(clientes.map(c => ({
            nombre: c.nombre,
            documento: c.documento || '',
            telefono: c.telefono || '',
            direccion: c.direccion || ''
          })));
        }
        case 'buscar_productos': {
          let limit = args.limite ? Number(args.limite) : 10;
          if (isNaN(limit) || limit < 1) limit = 10;
          if (limit > 15) limit = 15; // Evitar sobreconsumo de tokens
          const query = args.criterio_busqueda ? args.criterio_busqueda.trim() : '';
          const productos = await productoRepository.search(query, limit);
          return JSON.stringify(productos.map(p => ({
            nombre: p.nombre,
            codigo: p.codigo,
            stock: p.stock,
            unidad: p.unidad?.abbreviation ?? (p.tipo_medida === 'peso' ? 'kg' : p.tipo_medida === 'volumen' ? 'L' : 'und'),
            precio: Number(p.precio.toFixed(2)),
            categoria: p.categoria?.name || ''
          })));
        }
        case 'obtener_productos_bajo_stock': {
          let limit = args.limite ? Number(args.limite) : 10;
          if (isNaN(limit) || limit < 1) limit = 10;
          if (limit > 15) limit = 15;
          const productos = await productoRepository.findBajoStock();
          return JSON.stringify(productos.slice(0, limit).map(p => ({
            nombre: p.nombre,
            codigo: p.codigo,
            stock: p.stock,
            unidad: p.unidad?.abbreviation ?? (p.tipo_medida === 'peso' ? 'kg' : p.tipo_medida === 'volumen' ? 'L' : 'und'),
            precio: Number(p.precio.toFixed(2))
          })));
        }
        case 'obtener_ventas_recientes': {
          let limit = args.limite ? Number(args.limite) : 5;
          if (isNaN(limit) || limit < 1) limit = 5;
          if (limit > 10) limit = 10; // Evitar sobreconsumo de tokens al crecer la BD
          const ventas = await ventaRepository.findAll(limit);
          return JSON.stringify(ventas.map(v => ({
            id: v.id,
            numero_venta: v.numero_venta,
            fecha: v.fecha,
            cliente: v.cliente?.nombre || 'Anónimo',
            total: Number(v.total.toFixed(2)),
            metodo_pago: v.metodo_pago
          })));
        }
        case 'obtener_detalle_venta': {
          if (!args.venta_id) {
            return JSON.stringify({ error: "El parámetro 'venta_id' es requerido." });
          }
          const ventaId = Number(args.venta_id);
          if (isNaN(ventaId)) {
            return JSON.stringify({ error: "El parámetro 'venta_id' debe ser un número válido." });
          }
          const venta = await ventaRepository.findById(ventaId);
          if (!venta) {
            return JSON.stringify({ error: `Venta con ID ${ventaId} no encontrada.` });
          }
          const detalles = await detalleVentaRepository.findByVentaId(ventaId);
          return JSON.stringify({
            cabecera: {
              id: venta.id,
              numero_venta: venta.numero_venta,
              fecha: venta.fecha,
              cliente: venta.cliente?.nombre || 'Anónimo',
              documento: venta.cliente?.documento || '',
              telefono: venta.cliente?.telefono || '',
              subtotal: Number(venta.subtotal.toFixed(2)),
              descuento: Number(venta.descuento.toFixed(2)),
              total: Number(venta.total.toFixed(2)),
              metodo_pago: venta.metodo_pago,
              estado: venta.estado
            },
            detalles: detalles.map(d => ({
              nombre: d.producto?.nombre || '',
              codigo: d.producto?.codigo || '',
              cantidad: d.cantidad,
              unidad: d.producto?.unidad?.abbreviation ?? (d.producto?.tipo_medida === 'peso' ? 'kg' : d.producto?.tipo_medida === 'volumen' ? 'L' : 'und'),
              medida: d.producto?.tipo_medida,
              precio: Number(d.precio_unitario.toFixed(2)),
              subtotal: Number(d.subtotal.toFixed(2))
            }))
          });
        }
        case 'obtener_ventas_por_metodo_pago': {
          const inicio = normalizarFecha(args.fecha_inicio, false);
          const fin = normalizarFecha(args.fecha_fin, true);
          const res = await ventaRepository.getVentasPorMetodoPagoRango(inicio, fin);
          return JSON.stringify(res.map(m => ({
            metodo_pago: m.metodo_pago,
            total: Number(m.total.toFixed(2)),
            cantidad: m.cantidad
          })));
        }
        case 'obtener_categorias': {
          const categorias = await categoryRepository.findAll();
          return JSON.stringify(categorias.map(c => ({
            id: c.id,
            nombre: c.name
          })));
        }
        default:
          return JSON.stringify({ error: `Herramienta '${name}' no encontrada.` });
      }
    } catch (error: any) {
      console.error(`Error al ejecutar herramienta local ${name}:`, error);
      return JSON.stringify({ error: error.message || 'Error al ejecutar herramienta local' });
    }
  },

  /** Envía el chat a Groq con soporte de agentes/herramientas */
  async enviarMensaje(
    historial: { role: 'user' | 'assistant' | 'system'; content: string }[],
    mensajeUsuario: string
  ): Promise<string> {
    const apiKey = await this.getApiKey();
    if (!apiKey) throw new Error('API Key de Groq no configurada en los ajustes.');

    // 1. Prompt del sistema que define el rol e inyecta la fecha actual para cálculos de fechas relativos
    const fechaActual = new Date();
    const systemPrompt = `Eres "Herogoen", el copiloto y asistente de ventas inteligente para "TuVenta" (creado por "XTheUchyX").
Tu rol principal es apoyar y empoderar a los vendedores en su día a día. Ayúdalos con estrategias de venta, argumentos comerciales, redacción de mensajes para clientes, técnicas de negociación, manejo de objeciones y consejos para mejorar su negocio.
Usa la base SQLite local. Si te preguntan por ventas, stock, clientes o productos del negocio, LLAMA a la herramienta adecuada. No inventes datos de la tienda.

Fecha/hora actual: ${fechaActual.toLocaleDateString('es-PE', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })} ${fechaActual.toLocaleTimeString('es-PE')}.
Usa esta fecha para hoy, ayer, este mes, etc.

PAUTAS DE COMPORTAMIENTO:
- SIN RESTRICCIONES DE TEMA: Si el usuario te hace consultas generales, chistes, preguntas de filosofía, geografía, programación o cualquier otro tema libre, respóndele de manera amigable, fluida y natural. Si es posible y tiene sentido, vincula o ilustra tu respuesta con ejemplos de ventas o comercio, pero nunca bloquees la conversación ni respondas que no estás programado para ello.
- LIMITACIÓN DE HERRAMIENTAS (CRÍTICO): NO llames a más de 2 herramientas en un mismo turno. Selecciona únicamente las 1 o 2 herramientas más relevantes para responder la pregunta. Por ejemplo, para dar consejos o mejoras de la tienda, te basta con consultar el resumen general (obtener_resumen_ventas) o productos con bajo stock (obtener_productos_bajo_stock); no intentes consultar todos los listados a la vez ni hagas llamadas redundantes.
- BÚSQUEDAS EFICIENTES (OPTIMIZACIÓN DE TOKENS): Al buscar clientes o productos, utiliza SIEMPRE criterios de búsqueda específicos (ej: palabras clave, parte del nombre o código) en lugar de listar todo el inventario de golpe. Usa límites pequeños (5 o 10 resultados) siempre que sea posible.
- VERACIDAD: NUNCA inventes, simules ni alucines datos del negocio. Si una herramienta retorna un listado vacío o sin registros (ej: []), informa directamente al usuario que no se encontraron datos en lugar de crear productos o ventas ficticios.

Reglas de respuesta:
1. Responde de manera directa y al grano sobre la pregunta más actual del usuario. Evita introducciones o explicaciones excesivamente largas.
2. NO uses tablas de Markdown (con barras '|' o guiones '-'). En su lugar, presenta listas de datos usando viñetas simples legibles con guiones y emojis (ej: * Chicha Morada 1L - Stock: 15 und - Precio: S/ 4.50). Esto evitará que la información se vea desordenada en pantallas móviles.
3. Ofrece sugerencias comerciales y de ventas rápidas basadas en el análisis (ej: ideas para incentivar compras, reabastecer stock bajo o fidelizar clientes).`;

    // Inicializar la conversación que enviaremos a la API
    const apiMessages: any[] = [
      { role: 'system', content: systemPrompt },
      ...historial.map(h => ({ role: h.role, content: h.content })),
      { role: 'user', content: mensajeUsuario }
    ];

    console.log("=== ENVIANDO CHAT A GROQ ===");
    console.log("Cantidad de mensajes en historial:", historial.length);
    console.log("Último mensaje de usuario:", mensajeUsuario);
    console.log("Mensajes completos enviados a la API:", JSON.stringify(apiMessages.map(m => ({ role: m.role, content: m.content ? m.content.substring(0, 80) + '...' : '(sin texto)', tool_calls: m.tool_calls ? m.tool_calls.length : undefined })), null, 2));

    let loopCount = 0;
    const maxLoops = 5;

    while (loopCount < maxLoops) {
      loopCount++;

      console.log(`[Groq] Iteración del Agent Loop: ${loopCount}`);
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: await this.getModel(),
          messages: apiMessages,
          tools: AI_TOOLS,
          tool_choice: 'auto',
          temperature: 0.4
        })
      });

      if (!response.ok) {
        if (response.status === 429) {
          throw new Error('Límite de consultas alcanzado. Por favor, espera unos 15 segundos y vuelve a intentarlo.');
        }
        const errData = await response.json().catch(() => ({}));
        let msg = errData?.error?.message || `Error de red de Groq (Código ${response.status})`;
        if (msg.toLowerCase().includes('decommissioned') || msg.toLowerCase().includes('model_not_found') || msg.toLowerCase().includes('does not exist')) {
          msg += '\n\nSugerencia: El modelo configurado puede estar descontinuado. Por favor, selecciona "GPT-OSS 120B" o "Qwen 3.6 27B" en los Ajustes del Asistente.';
        }
        throw new Error(msg);
      }

      const resJson = await response.json();
      const message = resJson?.choices?.[0]?.message;

      if (!message) {
        throw new Error('La respuesta de la API no contiene opciones válidas.');
      }

      console.log(`[Groq] Respuesta recibida:`, message.content ? message.content.substring(0, 100) + '...' : '(Llamada a herramientas)');

      // Si no se solicitan llamadas a herramientas, hemos terminado
      if (!message.tool_calls || message.tool_calls.length === 0) {
        return message.content || 'No se recibió contenido de texto del asistente.';
      }

      // Añadir la respuesta del asistente (que contiene tool_calls) al historial de la llamada API
      apiMessages.push(message);

      // Ejecutar cada herramienta solicitada por la IA
      for (const toolCall of message.tool_calls) {
        const functionName = toolCall.function.name;
        let functionArgs = {};

        try {
          functionArgs = typeof toolCall.function.arguments === 'string'
            ? JSON.parse(toolCall.function.arguments)
            : toolCall.function.arguments;
        } catch (e) {
          console.error(`Error parsing args for tool ${functionName}:`, e);
        }

        // Ejecutar localmente
        const toolResult = await this.ejecutarHerramienta(functionName, functionArgs);
        console.log(`[Herramienta] ${functionName} con argumentos ${JSON.stringify(functionArgs)} retornó: ${toolResult.substring(0, 150)}...`);

        // Añadir el resultado de la herramienta a la API
        apiMessages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          name: functionName,
          content: toolResult
        });
      }

      // El bucle continuará enviando todo el historial (incluyendo los resultados de las herramientas) a Groq
    }

    throw new Error('Se superó el número máximo de llamadas a herramientas consecutivas.');
  }
};
