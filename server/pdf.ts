import PDFDocument from 'pdfkit';
import type { StoredOrder } from './types.ts';
import { escapeHtml } from './security.ts';

export function formatIstDateTime(iso: string): { date: string; time: string } {
  const dt = new Date(iso);
  return {
    date: dt.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    time: dt.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }),
  };
}

export function buildOrdersWhatsAppSummaryText(
  orders: StoredOrder[],
  windowLabel: string,
  generatedIso: string
): string {
  const ist = formatIstDateTime(generatedIso);
  const totalRevenue = orders
    .filter((o) => !['Cancelled', 'Refunded'].includes(o.orderStatus))
    .reduce((sum, o) => sum + o.total, 0);

  const lines: string[] = [
    `*AUVERINE — ${windowLabel}*`,
    `Generated: ${ist.date}, ${ist.time} IST`,
    `Total Orders: ${orders.length} | Revenue: INR ${totalRevenue.toLocaleString('en-IN')}`,
    '',
  ];

  if (orders.length === 0) {
    lines.push('No orders recorded in this window.');
  } else {
    orders.slice(0, 25).forEach((o, idx) => {
      const stamp = formatIstDateTime(o.createdAt);
      const itemsShort = o.items.map((i) => `${i.name} x${i.quantity}`).join(', ');
      lines.push(
        `${idx + 1}. [${stamp.date} ${stamp.time}] ${o.orderId} — ${o.customer.fullName} (${o.customer.phone}) | ${o.customer.city} | INR ${o.total} | ${o.paymentMethod.toUpperCase()} | ${itemsShort}`
      );
    });
    if (orders.length > 25) {
      lines.push(`...and ${orders.length - 25} more orders in the attached PDF sheet.`);
    }
  }
  return lines.join('\n');
}

export function buildOrdersPdfBuffer(
  orders: StoredOrder[],
  windowLabel: string,
  generatedIso: string,
  whatsappNumber: string
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 30,
      info: {
        Title: `AUVERINE — ${windowLabel}`,
        Author: 'AUVERINE Control Center',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const margin = 30;
    const usableWidth = pageWidth - margin * 2;
    const ist = formatIstDateTime(generatedIso);
    const activeRevenue = orders
      .filter((o) => !['Cancelled', 'Refunded'].includes(o.orderStatus))
      .reduce((sum, o) => sum + o.total, 0);

    const drawBanner = () => {
      doc.rect(0, 0, pageWidth, 64).fill('#101110');
      doc.rect(0, 64, pageWidth, 3).fill('#B49A6A');
      doc
        .fillColor('#F4F0E8')
        .font('Helvetica-Bold')
        .fontSize(18)
        .text('AUVERINE', margin, 17, { characterSpacing: 3 });
      doc
        .fillColor('#B49A6A')
        .font('Helvetica')
        .fontSize(9)
        .text(`SERIAL ORDER SHEET  ·  ${windowLabel.toUpperCase()}`, margin, 40);

      doc
        .fillColor('#F4F0E8')
        .font('Helvetica')
        .fontSize(8.5)
        .text(`Generated: ${ist.date}, ${ist.time} IST`, pageWidth - margin - 260, 19, {
          width: 260,
          align: 'right',
        })
        .text(
          `Orders: ${orders.length}   |   Active Revenue: INR ${activeRevenue.toLocaleString('en-IN')}`,
          pageWidth - margin - 260,
          34,
          { width: 260, align: 'right' }
        )
        .text(`Business WhatsApp: +${whatsappNumber}`, pageWidth - margin - 260, 47, {
          width: 260,
          align: 'right',
        });
    };

    const columns: Array<{ label: string; width: number }> = [
      { label: 'Sr.', width: 26 },
      { label: 'Date & Time (IST)', width: 84 },
      { label: 'Order ID', width: 70 },
      { label: 'Customer & Phone', width: 112 },
      { label: 'Address & PIN', width: 136 },
      { label: 'Items Ordered', width: 144 },
      { label: 'Total (INR)', width: 62 },
      { label: 'Payment', width: 58 },
      { label: 'Status', width: usableWidth - 692 },
    ];

    const drawTableHeader = (startY: number): number => {
      doc.rect(margin, startY, usableWidth, 22).fill('#183F32');
      let x = margin;
      doc.fillColor('#F4F0E8').font('Helvetica-Bold').fontSize(7.2);
      for (const col of columns) {
        doc.text(col.label, x + 4, startY + 7, { width: col.width - 8, ellipsis: true });
        x += col.width;
      }
      return startY + 24;
    };

    drawBanner();
    let y = drawTableHeader(82);

    if (orders.length === 0) {
      doc
        .fillColor('#5A5D55')
        .font('Helvetica')
        .fontSize(10)
        .text('No orders were placed during this reporting window.', margin, y + 28, {
          width: usableWidth,
          align: 'center',
        });
    } else {
      orders.forEach((order, index) => {
        const stamp = formatIstDateTime(order.createdAt);
        const itemsText = order.items
          .map((i) => `${i.name} (${i.size}/${i.color}) x${i.quantity}`)
          .join('; ');
        const addressText = `${order.customer.street}, ${order.customer.city}, ${order.customer.state} - ${order.customer.pinCode}`;
        const customerText = `${order.customer.fullName}\n${order.customer.phone}\n${order.customer.email}`;
        const values = [
          String(index + 1),
          `${stamp.date}\n${stamp.time}`,
          order.orderId,
          customerText,
          addressText,
          itemsText,
          `INR ${order.total.toLocaleString('en-IN')}`,
          `${order.paymentMethod.toUpperCase()}\n${order.paymentStatus}`,
          order.trackingNumber
            ? `${order.orderStatus}\n${order.courierName ? `${order.courierName} · ` : ''}${order.trackingNumber}`
            : order.orderStatus,
        ];

        doc.font('Helvetica').fontSize(6.8);
        const rowHeights = values.map((val, i) =>
          doc.heightOfString(val, { width: columns[i].width - 8 })
        );
        const rowHeight = Math.max(24, Math.max(...rowHeights) + 10);

        if (y + rowHeight > doc.page.height - 36) {
          doc.addPage({ size: 'A4', layout: 'landscape', margin: 30 });
          drawBanner();
          y = drawTableHeader(82);
        }

        if (index % 2 === 1) {
          doc.rect(margin, y, usableWidth, rowHeight).fill('#F6F4EF');
        }

        let x = margin;
        values.forEach((val, i) => {
          if (i === 0 || i === 2 || i === 6) {
            doc.font('Helvetica-Bold').fillColor('#183F32');
          } else {
            doc.font('Helvetica').fillColor('#1D1F1C');
          }
          doc.text(val, x + 4, y + 5, { width: columns[i].width - 8, height: rowHeight - 6 });
          x += columns[i].width;
        });

        y += rowHeight;
        doc
          .strokeColor('#DFDCD3')
          .lineWidth(0.4)
          .moveTo(margin, y)
          .lineTo(margin + usableWidth, y)
          .stroke();
      });
    }

    doc.end();
  });
}

export function buildInvoiceHtml(order: StoredOrder, storeEmail: string, phone: string): string {
  const ist = formatIstDateTime(order.createdAt);
  const rows = order.items
    .map(
      (i) => `
      <tr>
        <td>${escapeHtml(i.name)}<div style="font-size:11px;color:#666">SKU: ${escapeHtml(i.sku)} · ${escapeHtml(i.color)} · Size ${escapeHtml(i.size)}</div></td>
        <td style="text-align:center">${i.quantity}</td>
        <td style="text-align:right">₹${i.unitPrice.toLocaleString('en-IN')}</td>
        <td style="text-align:right">₹${(i.unitPrice * i.quantity).toLocaleString('en-IN')}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Invoice ${escapeHtml(order.orderId)} — AUVERINE</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #181a18; margin: 40px auto; max-width: 760px; padding: 0 20px; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #183f32; padding-bottom: 18px; margin-bottom: 24px; }
    .brand { font-family: Georgia, serif; font-size: 28px; letter-spacing: 0.28em; color: #183f32; }
    table { width: 100%; border-collapse: collapse; margin: 22px 0; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; padding: 10px 8px; border-bottom: 1px solid #343832; background: #f5f3ee; }
    td { padding: 12px 8px; border-bottom: 1px solid #e2dfd6; font-size: 13px; }
    .totals { margin-left: auto; width: 280px; }
    .totals div { display: flex; justify-content: space-between; padding: 6px 0; font-size: 13px; }
    .grand { border-top: 2px solid #183f32; margin-top: 6px; padding-top: 10px; font-weight: 700; font-size: 15px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:20px"><button onclick="window.print()" style="padding:8px 16px;background:#183f32;color:#f4f0e8;border:none;cursor:pointer">Print / Save as PDF</button></div>
  <div class="head">
    <div>
      <div class="brand">AUVERINE</div>
      <div style="font-size:12px;color:#555;margin-top:6px">Tax Invoice · Order ${escapeHtml(order.orderId)}</div>
      <div style="font-size:12px;color:#555">Date: ${escapeHtml(ist.date)}, ${escapeHtml(ist.time)} IST</div>
    </div>
    <div style="text-align:right;font-size:12px;color:#555">
      <div>${escapeHtml(storeEmail)}</div>
      <div>${escapeHtml(phone)}</div>
      <div style="margin-top:6px"><strong>Status:</strong> ${escapeHtml(order.orderStatus)}</div>
    </div>
  </div>
  <div style="display:flex;justify-content:space-between;gap:24px;font-size:13px">
    <div>
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#666;margin-bottom:6px">Billed & Shipped To</div>
      <strong>${escapeHtml(order.customer.fullName)}</strong><br/>
      ${escapeHtml(order.customer.street)}<br/>
      ${escapeHtml(order.customer.city)}, ${escapeHtml(order.customer.state)} - ${escapeHtml(order.customer.pinCode)}<br/>
      ${escapeHtml(order.customer.phone)} · ${escapeHtml(order.customer.email)}
    </div>
    <div style="text-align:right">
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#666;margin-bottom:6px">Payment</div>
      <div>Method: ${escapeHtml(order.paymentMethod.toUpperCase())}</div>
      <div>Status: ${escapeHtml(order.paymentStatus)}</div>
      ${order.trackingNumber ? `<div>Tracking: ${escapeHtml(order.courierName || '')} ${escapeHtml(order.trackingNumber)}</div>` : ''}
    </div>
  </div>
  <table>
    <thead><tr><th>Item</th><th style="text-align:center">Qty</th><th style="text-align:right">Unit Price</th><th style="text-align:right">Amount</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="totals">
    <div><span>Subtotal</span><span>₹${order.subtotal.toLocaleString('en-IN')}</span></div>
    ${order.discount > 0 ? `<div><span>Discount ${order.couponCode ? `(${escapeHtml(order.couponCode)})` : ''}</span><span>-₹${order.discount.toLocaleString('en-IN')}</span></div>` : ''}
    <div><span>Shipping</span><span>${order.shipping === 0 ? 'Complimentary' : `₹${order.shipping.toLocaleString('en-IN')}`}</span></div>
    ${order.taxAmount > 0 ? `<div><span>Tax (included/applied)</span><span>₹${order.taxAmount.toLocaleString('en-IN')}</span></div>` : ''}
    ${order.codFee > 0 ? `<div><span>COD Fee</span><span>₹${order.codFee.toLocaleString('en-IN')}</span></div>` : ''}
    <div class="grand"><span>Total</span><span>₹${order.total.toLocaleString('en-IN')}</span></div>
  </div>
</body>
</html>`;
}
