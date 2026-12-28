export type ProductDepartment = 'women' | 'men' | 'unisex';

export type ProductCategory =
  | 'dresses'
  | 'tops-shirts'
  | 't-shirts'
  | 'shirts'
  | 'jeans'
  | 'trousers'
  | 'hoodies'
  | 'sweatshirts'
  | 'jackets'
  | 'tops'
  | 'kurtis'
  | 'ethnic-wear'
  | 'coord-sets'
  | 'tailoring'
  | 'knitwear'
  | 'shoes'
  | 'sneakers'
  | 'accessories'
  | 'everyday-essentials';

export type ProductTag = 'New Arrival' | 'Best Seller' | 'Atelier Edition' | 'Trending' | 'Essential';
export type ProductStatus = 'published' | 'draft' | 'archived';

export type MediaFormat = 'jpeg' | 'png' | 'webp';

export interface ProductImageAsset {
  id: string;
  originalUrl: string;
  listingUrl: string;
  detailUrl: string;
  mimeType: string;
  format: MediaFormat;
  width: number;
  height: number;
  originalSizeBytes: number;
  listingSizeBytes: number;
  detailSizeBytes: number;
  altText: string;
  colorName?: string;
  storageProvider: 'firebase' | 'local';
  uploadedBy: string;
  uploadedAt: string;
}

export interface MediaSettings {
  maxFileSizeMb: number;
  allowedFormats: MediaFormat[];
  compressionQuality: number;
  listingWidth: number;
  detailWidth: number;
  maxImagesPerProduct: number;
}

export interface ProductColor {
  name: string;
  hex: string;
}

export interface ServerProduct {
  id: string;
  sku: string;
  slug: string;
  name: string;
  subtitle: string;
  department: ProductDepartment;
  category: ProductCategory;
  categoryLabel: string;
  price: number;
  originalPrice?: number;
  costPrice?: number;
  description: string;
  fabric: string;
  care: string[];
  fitNote: string;
  sizes: string[];
  colors: ProductColor[];
  images: string[];
  imageAssets?: ProductImageAsset[];
  videoUrl?: string;
  imagePosition?: string;
  atelierPlate?: 'wide-leg-trousers' | 'everyday-top';
  tag?: ProductTag;
  status: ProductStatus;
  stockQty: number;
  lowStockThreshold: number;
  sizeStock: Record<string, number>;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isTrending: boolean;
  isEssential: boolean;
  inStock: boolean;
  rating: number;
  reviewCount: number;
  createdAt: string;
  keywords: string[];
  seoTitle?: string;
  seoDescription?: string;
}

export interface StockHistoryEntry {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  change: number;
  previousQty: number;
  newQty: number;
  size?: string;
  reason: string;
  actor: string;
  createdAt: string;
}

export type OrderLifecycleStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Packed'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled'
  | 'Return requested'
  | 'Returned'
  | 'Refund processing'
  | 'Refunded';

export type OrderPaymentStatus =
  | 'cod_pending'
  | 'awaiting_payment'
  | 'paid'
  | 'refund_processing'
  | 'refunded';

export interface OrderStatusHistoryEntry {
  status: string;
  note: string;
  actor: string;
  timestamp: string;
}

export interface ReturnRequestRecord {
  reason: string;
  requestedAt: string;
  status: 'requested' | 'approved' | 'rejected' | 'refunded';
  adminNote?: string;
}

export interface StoredOrder {
  orderId: string;
  createdAt: string;
  customerId?: string;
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
    productId: string;
    sku: string;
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
  taxAmount: number;
  codFee: number;
  refundAmount: number;
  total: number;
  paymentMethod: 'cod' | 'razorpay' | 'upi';
  paymentStatus: OrderPaymentStatus;
  orderStatus: OrderLifecycleStatus;
  courierName?: string;
  trackingNumber?: string;
  assignedTo?: string;
  internalNotes?: string;
  stockDeducted: boolean;
  returnRequest?: ReturnRequestRecord;
  statusHistory: OrderStatusHistoryEntry[];
  razorpayOrderId?: string;
}

export interface CustomerAddress {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  pinCode: string;
}

export interface StoredUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  salt: string;
  passwordHash: string;
  provider: 'email' | 'google';
  emailVerified: boolean;
  suspended: boolean;
  suspendReason?: string;
  notes: string[];
  addresses: CustomerAddress[];
  createdAt: string;
  lastLoginAt?: string;
}

export interface CouponRecord {
  code: string;
  description: string;
  type: 'percentage' | 'fixed';
  value: number;
  minSubtotal: number;
  maxDiscount?: number;
  startDate?: string;
  expiryDate?: string;
  usageLimit?: number;
  usedCount: number;
  perCustomerLimit?: number;
  scopeType: 'all' | 'category' | 'product';
  scopeValues: string[];
  freeShipping: boolean;
  active: boolean;
  createdAt: string;
}

export interface HomepageSectionConfig {
  id:
    | 'hero'
    | 'departments'
    | 'new-arrivals'
    | 'best-sellers'
    | 'trending'
    | 'essentials'
    | 'story'
    | 'newsletter';
  label: string;
  enabled: boolean;
  order: number;
}

export interface NavItemConfig {
  id: string;
  label: string;
  target: string;
  department?: ProductDepartment | 'all';
  category?: string;
  enabled: boolean;
}

export interface CollectionConfig {
  id: string;
  title: string;
  subtitle: string;
  department: ProductDepartment | 'all';
  category: string;
  image: string;
  imagePosition?: string;
  enabled: boolean;
}

export interface SiteConfig {
  brandName: string;
  tagline: string;
  logoText: string;
  themeMode: 'dark' | 'light';
  accentColor: string;
  primaryColor: string;
  announcement: {
    enabled: boolean;
    text: string;
    linkLabel?: string;
    startDate?: string;
    endDate?: string;
  };
  hero: {
    eyebrow: string;
    heading: string;
    subtitle: string;
    ctaLabel: string;
    ctaDepartment: ProductDepartment | 'all';
    bannerImage: string;
    secondaryImage: string;
  };
  story: {
    eyebrow: string;
    heading: string;
    body: string;
    image: string;
  };
  newsletter: {
    heading: string;
    subtitle: string;
    buttonLabel: string;
  };
  footer: {
    aboutText: string;
    email: string;
    phone: string;
    instagramUrl: string;
    studioCity: string;
    copyrightText: string;
  };
  seo: {
    title: string;
    description: string;
    ogImage: string;
  };
  navigation: NavItemConfig[];
  collections: CollectionConfig[];
  sections: HomepageSectionConfig[];
}

export interface SiteConfigVersion {
  versionId: string;
  label: string;
  savedAt: string;
  savedBy: string;
  config: SiteConfig;
}

export interface EmployeeTask {
  id: string;
  title: string;
  description: string;
  assignedToId: string;
  assignedToName: string;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'in_progress' | 'completed';
  dueDate?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupportTicket {
  id: string;
  customerName: string;
  customerEmail: string;
  orderId?: string;
  subject: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high';
  messages: Array<{
    sender: 'customer' | 'staff';
    senderName: string;
    body: string;
    createdAt: string;
  }>;
  assignedTo?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  productName: string;
  customerName: string;
  customerEmail: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  approved: boolean;
  createdAt: string;
}

export interface StoreNotification {
  id: string;
  type: 'order' | 'low_stock' | 'return' | 'ticket' | 'security' | 'task';
  title: string;
  message: string;
  read: boolean;
  targetAudience: 'admin' | 'all_staff' | string;
  createdAt: string;
}

export interface NewsletterSubscriber {
  email: string;
  consentedAt: string;
  source: string;
  syncedToEsp: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  ip: string;
  action: string;
  target: string;
  details: string;
  severity: 'info' | 'warning' | 'security';
}

export interface ShippingZone {
  id: string;
  name: string;
  states: string[];
  rate: number;
  estimatedDays: string;
  codAvailable: boolean;
}

export interface StoreSettings {
  storeName: string;
  supportEmail: string;
  whatsappNumber: string;
  googleAppsScriptUrl: string;
  currency: string;
  taxPercent: number;
  taxInclusive: boolean;
  freeShippingThreshold: number;
  standardShippingFee: number;
  codEnabled: boolean;
  codFee: number;
  upiEnabled: boolean;
  cardGatewayEnabled: boolean;
  gatewayMode: 'test' | 'live';
  autoPdfEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  require2FAHint: boolean;
  mediaSettings: MediaSettings;
  shippingZones: ShippingZone[];
}
