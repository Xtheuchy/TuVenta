// src/services/comprobanteService.ts
// Genera un comprobante HTML → PDF y lo comparte a través de apps externas.
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import type { Venta, DetalleVenta } from '../types/models';
import { metodoPagoLabel } from '@/constants/theme';

type VentaCompleta = Venta & { detalles: (DetalleVenta & { [key: string]: any })[] };

/** Resuelve la unidad de medida de una línea de detalle */
function resolverUnidad(det: any): string {
  return (
    det.unidad_abbreviation ??
    det.producto?.unidad?.abbreviation ??
    (det.producto_tipo_medida === 'peso'
      ? 'kg'
      : det.producto_tipo_medida === 'volumen'
      ? 'L'
      : 'und')
  );
}

/** Genera el HTML del comprobante */
function generarHTML(venta: VentaCompleta): string {
  const fecha = format(
    new Date(venta.fecha_creacion),
    "d 'de' MMMM 'de' yyyy, HH:mm",
    { locale: es }
  );
  const cliente = venta.cliente?.nombre ?? 'Cliente General';
  const mpLabel = metodoPagoLabel[venta.metodo_pago] ?? venta.metodo_pago;
  const anulado = venta.estado === 'anulado';

  const filas = (venta.detalles ?? [])
    .map((det: any) => {
      const nombre =
        det.producto_nombre ??
        det.producto?.nombre ??
        `Producto #${det.producto_id}`;
      const unidad = resolverUnidad(det);
      return `
        <tr>
          <td class="td-nombre">${nombre}</td>
          <td class="td-cant">${det.cantidad} ${unidad}</td>
          <td class="td-precio">S/ ${det.precio_unitario.toFixed(2)}</td>
          <td class="td-sub">S/ ${det.subtotal.toFixed(2)}</td>
        </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
      font-size: 13px;
      color: #1a1a2e;
      background: #fff;
      padding: 32px 28px;
    }

    /* ─── Cabecera ─────────────────── */
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 24px;
      padding-bottom: 18px;
      border-bottom: 2px solid #1565C0;
    }
    .brand { font-size: 26px; font-weight: 800; color: #1565C0; letter-spacing: -0.5px; }
    .brand span { color: #00A896; }
    .brand-sub { font-size: 11px; color: #7A96B0; margin-top: 2px; }
    .num-venta {
      text-align: right;
    }
    .num-label { font-size: 10px; color: #7A96B0; text-transform: uppercase; letter-spacing: 1px; }
    .num-value { font-size: 20px; font-weight: 800; color: #1565C0; }
    ${anulado ? '.anulado-banner { background:#C62828; color:#fff; text-align:center; font-weight:800; font-size:14px; letter-spacing:2px; padding:6px; border-radius:6px; margin-bottom:16px; }' : ''}

    /* ─── Info venta ───────────────── */
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px 24px;
      margin-bottom: 24px;
      background: #F4F6FA;
      border-radius: 10px;
      padding: 14px 16px;
    }
    .info-item { display: flex; flex-direction: column; gap: 2px; }
    .info-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.8px; color: #7A96B0; }
    .info-value { font-size: 13px; font-weight: 600; color: #0D1B2A; }

    /* ─── Tabla de productos ───────── */
    .section-title {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: #7A96B0;
      margin-bottom: 8px;
      font-weight: 700;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
    }
    thead tr { background: #1565C0; color: #fff; }
    thead th {
      padding: 9px 10px;
      font-size: 11px;
      text-align: left;
      font-weight: 700;
      letter-spacing: 0.5px;
    }
    tbody tr:nth-child(even) { background: #F4F6FA; }
    tbody td { padding: 9px 10px; border-bottom: 1px solid #E8EFF8; }
    .td-nombre { font-weight: 600; color: #0D1B2A; }
    .td-cant { color: #3D5A7A; text-align: center; }
    .td-precio { color: #3D5A7A; text-align: right; }
    .td-sub { font-weight: 700; color: #0D1B2A; text-align: right; }
    thead th:nth-child(2) { text-align: center; }
    thead th:nth-child(3), thead th:nth-child(4) { text-align: right; }

    /* ─── Totales ──────────────────── */
    .totales {
      margin-left: auto;
      width: 220px;
      border-top: 2px solid #D5E0EF;
      padding-top: 10px;
    }
    .tot-row {
      display: flex;
      justify-content: space-between;
      padding: 4px 0;
      font-size: 13px;
      color: #3D5A7A;
    }
    .discount-row td { color: #2E7D32; font-weight: 600; }
    .tot-grand {
      display: flex;
      justify-content: space-between;
      padding: 10px 0 4px;
      border-top: 2px solid #1565C0;
      margin-top: 6px;
      font-size: 18px;
      font-weight: 800;
      color: #1565C0;
    }

    /* ─── Pie de página ────────────── */
    .footer {
      margin-top: 32px;
      text-align: center;
      font-size: 10px;
      color: #7A96B0;
      border-top: 1px solid #E8EFF8;
      padding-top: 14px;
    }
  </style>
</head>
<body>

  <!-- Cabecera -->
  <div class="header">
    <div>
      <div class="brand">Tu<span>Venta</span></div>
      <div class="brand-sub">Sistema de Punto de Venta</div>
    </div>
    <div class="num-venta">
      <div class="num-label">Comprobante</div>
      <div class="num-value">${venta.numero_venta}</div>
    </div>
  </div>

  ${anulado ? '<div class="anulado-banner"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -1.5px; margin-right: 6px; display: inline-block;"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>VENTA ANULADA</div>' : ''}

  <!-- Info general -->
  <div class="info-grid">
    <div class="info-item">
      <span class="info-label">Fecha</span>
      <span class="info-value">${fecha}</span>
    </div>
    <div class="info-item">
      <span class="info-label">Método de Pago</span>
      <span class="info-value">${mpLabel}</span>
    </div>
    <div class="info-item">
      <span class="info-label">Cliente</span>
      <span class="info-value">${cliente}</span>
    </div>
    ${
      venta.cliente?.documento
        ? `<div class="info-item">
             <span class="info-label">Documento</span>
             <span class="info-value">${venta.cliente.documento}</span>
           </div>`
        : ''
    }
  </div>

  <!-- Tabla de productos -->
  <div class="section-title">Detalle de productos</div>
  <table>
    <thead>
      <tr>
        <th>Producto</th>
        <th>Cantidad</th>
        <th>Precio Unit.</th>
        <th>Subtotal</th>
      </tr>
    </thead>
    <tbody>
      ${filas || '<tr><td colspan="4" style="text-align:center;color:#7A96B0">Sin detalle</td></tr>'}
    </tbody>
  </table>

  <!-- Totales -->
  <div class="totales">
    <div class="tot-row">
      <span>Subtotal</span>
      <span>S/ ${venta.subtotal.toFixed(2)}</span>
    </div>
    ${
      venta.descuento > 0
        ? `<div class="tot-row" style="color:#2E7D32">
             <span>Descuento</span>
             <span>-S/ ${venta.descuento.toFixed(2)}</span>
           </div>`
        : ''
    }
    <div class="tot-grand">
      <span>TOTAL</span>
      <span>S/ ${venta.total.toFixed(2)}</span>
    </div>
  </div>

  <!-- Pie -->
  <div class="footer">
    Comprobante generado por TuVenta · ${fecha}<br/>
    Este documento no tiene validez tributaria oficial.
  </div>

</body>
</html>`;
}

/** Genera el PDF y abre el diálogo de compartir del sistema */
export async function compartirComprobante(venta: VentaCompleta): Promise<void> {
  const html = generarHTML(venta);

  // 1. Renderizar HTML → PDF
  const { uri } = await Print.printToFileAsync({ html, base64: false });

  // 2. Verificar que el dispositivo puede compartir
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Este dispositivo no soporta la función de compartir archivos.');
  }

  // 3. Abrir el diálogo nativo de compartir
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: `Comprobante ${venta.numero_venta}`,
    UTI: 'com.adobe.pdf', // iOS
  });
}
