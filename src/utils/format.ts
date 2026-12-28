export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getDiscountPercent(price: number, originalPrice?: number): number | null {
  if (!originalPrice || originalPrice <= price) return null;
  return Math.round(((originalPrice - price) / originalPrice) * 100);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function isValidIndianPin(pin: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pin.trim());
}

export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 13;
}

export function sanitizeExternalUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function calculateDiscount(
  subtotal: number,
  couponCode: string,
  coupons: Record<string, { discountPercent: number; minSubtotal: number; label: string }>
): { code: string | null; amount: number; message: string | null; valid: boolean } {
  const normalized = couponCode.trim().toUpperCase();
  if (!normalized) {
    return { code: null, amount: 0, message: null, valid: true };
  }
  const rule = coupons[normalized];
  if (!rule) {
    return {
      code: null,
      amount: 0,
      message: 'Code not recognized. Try WELCOME10 or ATELIER15.',
      valid: false,
    };
  }
  if (subtotal < rule.minSubtotal) {
    return {
      code: null,
      amount: 0,
      message: `${normalized} applies to orders of ${formatINR(rule.minSubtotal)} or more.`,
      valid: false,
    };
  }
  const amount = Math.round((subtotal * rule.discountPercent) / 100);
  return {
    code: normalized,
    amount,
    message: `${rule.discountPercent}% privilege applied.`,
    valid: true,
  };
}

export function buildWhatsAppOrderUrl(
  whatsappNumber: string,
  order: {
    orderId: string;
    createdAt?: string;
    customer: {
      fullName: string;
      email: string;
      phone: string;
      street: string;
      city: string;
      state: string;
      pinCode: string;
    };
    items: Array<{
      name: string;
      size: string;
      color: string;
      quantity: number;
      unitPrice: number;
    }>;
    couponCode?: string;
    subtotal: number;
    discount: number;
    shipping: number;
    codFee: number;
    total: number;
    paymentMethod: 'cod' | 'razorpay';
  }
): string {
  const digits = whatsappNumber.replace(/\D/g, '');
  const intlNumber = digits.length === 10 ? `91${digits}` : digits;

  const itemLines = order.items
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.name} (${item.color}, Size ${item.size}) x ${item.quantity} - ${formatINR(
          item.unitPrice * item.quantity
        )}`
    )
    .join('\n');

  const lines = [
    `*New AUVERINE Order — ${order.orderId}*`,
    '',
    '*Customer Details:*',
    `Name: ${order.customer.fullName}`,
    `Phone: ${order.customer.phone}`,
    `Email: ${order.customer.email}`,
    `Address: ${order.customer.street}, ${order.customer.city}, ${order.customer.state} - ${order.customer.pinCode}`,
    '',
    '*Items Ordered:*',
    itemLines,
    '',
    `Subtotal: ${formatINR(order.subtotal)}`,
    ...(order.discount > 0
      ? [`Discount (${order.couponCode || 'Promo'}): -${formatINR(order.discount)}`]
      : []),
    `Shipping: ${order.shipping === 0 ? 'Complimentary' : formatINR(order.shipping)}`,
    ...(order.codFee > 0 ? [`COD Fee: ${formatINR(order.codFee)}`] : []),
    `*Total: ${formatINR(order.total)}*`,
    `Payment Method: ${order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Razorpay Online'}`,
  ];

  return `https://wa.me/${intlNumber}?text=${encodeURIComponent(lines.join('\n'))}`;
}
