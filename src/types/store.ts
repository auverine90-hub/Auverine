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

export interface Product {
  id: string;
  sku?: string;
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
  tag?: 'New Arrival' | 'Best Seller' | 'Atelier Edition' | 'Trending' | 'Essential';
  status?: ProductStatus;
  stockQty?: number;
  lowStockThreshold?: number;
  sizeStock?: Record<string, number>;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isTrending?: boolean;
  isEssential?: boolean;
  inStock: boolean;
  rating: number;
  reviewCount: number;
  createdAt: string;
  keywords: string[];
  seoTitle?: string;
  seoDescription?: string;
}

export interface CartItem {
  key: string;
  productId: string;
  name: string;
  price: number;
  originalPrice?: number;
  size: string;
  color: string;
  colorHex: string;
  quantity: number;
  image?: string;
  atelierPlate?: 'wide-leg-trousers' | 'everyday-top';
}

export interface CategoryTile {
  id: ProductCategory;
  title: string;
  description: string;
  image: string;
  imagePosition?: string;
  atelierPlate?: 'wide-leg-trousers' | 'everyday-top';
  itemCountLabel: string;
}

export interface SavedAddress {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  pinCode: string;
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

export interface OrderRecord {
  orderId: string;
  createdAt: string;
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
    sku?: string;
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
  taxAmount?: number;
  codFee: number;
  refundAmount?: number;
  total: number;
  paymentMethod: 'cod' | 'razorpay' | 'upi';
  paymentStatus: OrderPaymentStatus;
  orderStatus: OrderLifecycleStatus | string;
  courierName?: string;
  trackingNumber?: string;
  assignedTo?: string;
  internalNotes?: string;
  returnRequest?: {
    reason: string;
    requestedAt: string;
    status: 'requested' | 'approved' | 'rejected' | 'refunded';
    adminNote?: string;
  };
  statusHistory?: Array<{
    status: string;
    note: string;
    actor: string;
    timestamp: string;
  }>;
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
  navigation: Array<{
    id: string;
    label: string;
    target: string;
    department?: ProductDepartment | 'all';
    category?: string;
    enabled: boolean;
  }>;
  collections: Array<{
    id: string;
    title: string;
    subtitle: string;
    department: ProductDepartment | 'all';
    category: string;
    image: string;
    imagePosition?: string;
    enabled: boolean;
  }>;
  sections: Array<{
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
  }>;
}

export interface PdfBatchRecord {
  batchId: string;
  createdAt: string;
  windowLabel: string;
  windowHours: number | null;
  orderCount: number;
  totalRevenue: number;
  triggeredBy: 'auto_6h' | 'manual';
  deliveryStatus: 'sent_cloud_api' | 'ready_manual' | 'failed';
  deliveryNote: string;
  filename: string;
}

export interface ReportStatusResponse {
  whatsappCloudConfigured: boolean;
  autoPdfEnabled: boolean;
  intervalHours: number;
  recipientNumber: string;
  nextBatchAt: string;
  lastBatchAt: string | null;
  batches: PdfBatchRecord[];
}

export interface IntegrationStatus {
  razorpayConfigured: boolean;
  newsletterConfigured: boolean;
  emailServiceConfigured?: boolean;
  whatsappCloudConfigured?: boolean;
  codEnabled: boolean;
  upiEnabled?: boolean;
  cardGatewayEnabled?: boolean;
  gatewayMode?: 'test' | 'live';
  freeShippingThreshold: number;
  standardShippingFee?: number;
  codFee: number;
  taxPercent?: number;
  supportEmail: string | null;
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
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
  createdAt: string;
  updatedAt: string;
}

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  emailVerified?: boolean;
}

export interface EmployeeProfile {
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  roleLabel: string;
  permissions: string[];
  active: boolean;
  mustChangePassword?: boolean;
  createdAt: string;
  lastLoginAt: string | null;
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

export interface CustomerSummary {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  provider: 'email' | 'google';
  emailVerified: boolean;
  suspended: boolean;
  suspendReason: string;
  notes: string[];
  addresses: SavedAddress[];
  createdAt: string;
  lastLoginAt: string | null;
  orderCount: number;
  totalSpent: number;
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

export interface StoreNotification {
  id: string;
  type: 'order' | 'low_stock' | 'return' | 'ticket' | 'security' | 'task';
  title: string;
  message: string;
  read: boolean;
  targetAudience: string;
  createdAt: string;
}

export interface TestimonialItem {
  id: string;
  firstName: string;
  city: string;
  rating: number;
  quote: string;
  piece: string;
}

export type ActiveView =
  | 'home'
  | 'catalog'
  | 'login'
  | 'control-center'
  | 'team-portal';

export type PolicyKey =
  | 'story'
  | 'contact'
  | 'faq'
  | 'shipping'
  | 'returns'
  | 'privacy'
  | 'terms';

export interface CatalogFilters {
  department: ProductDepartment | 'all';
  category: ProductCategory | 'all' | 'new-arrivals' | 'bestsellers' | 'trending' | 'essentials';
  query: string;
  size: string;
  color: string;
  priceBand: 'all' | 'under-4000' | '4000-7000' | 'above-7000';
  inStockOnly: boolean;
  sortBy: 'newest' | 'bestsellers' | 'price-asc' | 'price-desc';
}
