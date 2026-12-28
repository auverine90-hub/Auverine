export interface ReadinessItem {
  title: string;
  detail: string;
  scope: 'launch-ready' | 'integration-pending';
  envKey?: string;
}

export const STORE_CONFIG = {
  brandName: 'AUVERINE',
  tagline: 'Elegance in Every Detail.',
  announcement:
    'COMPLIMENTARY SHIPPING ON ORDERS ABOVE ₹4,999 · DISCOVER THE NEW SEASON COLLECTION',
  announcementEditableNote:
    'Configure shipping thresholds, contact details, and promotional messages in src/config/storeConfig.ts.',
  currency: 'INR',
  freeShippingThreshold: 4999,
  standardShippingFee: 199,
  codEnabled: true,
  codFee: 99,
  demoCoupons: {
    WELCOME10: {
      discountPercent: 10,
      minSubtotal: 2500,
      label: '10% welcome privilege on orders above ₹2,500',
    },
    ATELIER15: {
      discountPercent: 15,
      minSubtotal: 9000,
      label: '15% seasonal privilege on orders above ₹9,000',
    },
  } as Record<string, { discountPercent: number; minSubtotal: number; label: string }>,
  integrations: {
    googleAppsScriptOrderUrl:
      'https://script.google.com/macros/s/AKfycbyxbpqwy3T4DWeAcM_-mUgR6ZXiDrVOjr_G7-o9VDd5vzhtXF_C-KYxFmWAsEsVGEWH/exec',
    whatsappNumber: '918455805426',
  },
  contact: {
    emailLabel: 'care@your-domain.com (configurable)',
    emailHref: '',
    whatsappLabel: '+91 84558 05426',
    whatsappUrl: 'https://wa.me/918455805426',
    instagramHandle: '@auverine (configure link)',
    instagramUrl: '',
    facebookUrl: '',
    studioCity: 'Configure atelier / dispatch city',
  },
  policies: {
    returnWindowDays: 14,
    dispatchWindow: '2–3 business days (configurable)',
  },
  readinessChecklist: [
    {
      title: 'Storefront, Editorial Home & Lookbook',
      detail: 'Complete responsive luxury UI, category discovery, and original AUVERINE photography.',
      scope: 'launch-ready',
    },
    {
      title: 'Catalog Search, Multi-Facet Filtering & Sorting',
      detail: 'Live search across names, fabrics, and keywords with category, size, color, price, and stock filters.',
      scope: 'launch-ready',
    },
    {
      title: 'Product Details, Size Guide & Gallery Zoom',
      detail: 'Variant selection required before add-to-bag, interactive size guide, related & recently viewed pieces.',
      scope: 'launch-ready',
    },
    {
      title: 'Cart, Wishlist & Server-Authoritative Totals',
      detail: 'Persistent shopping bag and wishlist with server-verified INR subtotals, coupons, and shipping rules.',
      scope: 'launch-ready',
    },
    {
      title: 'Order Form Sync (Google Apps Script & WhatsApp)',
      detail: 'Submits orders via POST to your connected Google Apps Script URL and opens WhatsApp (+91 84558 05426) with complete formatted order details.',
      scope: 'launch-ready',
    },
    {
      title: 'Razorpay Online Payments (UPI, Cards, Net Banking)',
      detail: 'Backend order creation and HMAC-SHA256 verification routes are built and await merchant credentials.',
      scope: 'integration-pending',
      envKey: 'RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET',
    },
    {
      title: 'Courier Serviceability & Live Tracking API',
      detail: 'PIN code endpoint validates 6-digit Indian codes with estimates; connect Shiprocket or Delhivery for live ETAs.',
      scope: 'integration-pending',
      envKey: 'COURIER_API_TOKEN (optional)',
    },
    {
      title: 'Newsletter & ESP Subscription Sync',
      detail: 'Validates emails and consent; forwards live when a webhook URL is configured rather than faking subscriptions.',
      scope: 'integration-pending',
      envKey: 'NEWSLETTER_WEBHOOK_URL',
    },
    {
      title: 'Customer Accounts & Persistent Cloud Database',
      detail: 'Profile, saved addresses, and order history work in local browser preview; connect Firebase/Auth & DB for production.',
      scope: 'integration-pending',
      envKey: 'AUTH_PROVIDER / DATABASE_URL',
    },
  ] as ReadinessItem[],
};
