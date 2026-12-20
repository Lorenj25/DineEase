export type UserRole = 'admin' | 'staff' | 'customer';
export type OrderType = 'dine_in' | 'takeout';
export type OrderStatus = 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled';
export type ReservationStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'completed';
export type PaymentMethod = 'cash_on_dine_in' | 'cash_on_pickup';
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';
export type NotificationStatus = 'sent' | 'logged' | 'failed';

export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface Category {
  id: number;
  name: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
}

export interface MenuItem {
  id: number;
  categoryId: number;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  prepMinutes: number;
  isAvailable: boolean;
  isFeatured: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RestaurantTable {
  id: number;
  tableCode: string;
  capacity: number;
  zone: string;
  isActive: boolean;
  notes: string;
}

export interface OrderItemRecord {
  id: number;
  orderId: number;
  menuItemId: number | null;
  itemName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface PaymentRecord {
  id: number;
  orderId: number;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  provider: string;
  providerReference: string;
  recordedBy: number | null;
  paidAt: string | null;
  createdAt: string;
}

export interface OrderRecord {
  id: number;
  orderNumber: string;
  customerId: number | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  orderType: OrderType;
  tableId: number | null;
  status: OrderStatus;
  subtotal: number;
  serviceFee: number;
  totalAmount: number;
  specialNotes: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItemRecord[];
  payment?: PaymentRecord;
}

export interface ReservationRecord {
  id: number;
  reservationCode: string;
  customerId: number | null;
  tableId: number;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  reservationDate: string;
  timeSlot: string;
  durationMinutes: number;
  partySize: number;
  status: ReservationStatus;
  occasionNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationRecord {
  id: number;
  recipientEmail: string;
  recipientName: string;
  eventType: string;
  subject: string;
  referenceCode: string;
  provider: string;
  status: NotificationStatus;
  payloadSummary: Record<string, string | number | boolean>;
  errorMessage: string;
  createdAt: string;
}

export interface ReportsSummary {
  totalOrders: number;
  totalReservations: number;
  totalCustomers: number;
  totalSales: number;
  pendingOrders: number;
  completedOrders: number;
  approvedReservations: number;
  dailySales: Array<{ date: string; sales: number; orders: number }>;
  monthlySales: Array<{ month: string; sales: number; orders: number }>;
  bestSellingItems: Array<{ name: string; quantity: number; revenue: number }>;
  orderStatusBreakdown: Array<{ status: OrderStatus; count: number }>;
  reservationStatusBreakdown: Array<{ status: ReservationStatus; count: number }>;
  integrationStatus: {
    emailJsConfigured: boolean;
    payMongoConfigured: boolean;
  };
}

export interface CartItem {
  menuItem: MenuItem;
  quantity: number;
}

export const ORDER_TIME_SLOTS = [
  '11:00',
  '12:30',
  '14:00',
  '17:00',
  '18:30',
  '20:00',
] as const;

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pending',
  preparing: 'Preparing',
  ready: 'Ready',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const RESERVATION_STATUS_LABELS: Record<ReservationStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  completed: 'Completed',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash_on_dine_in: 'Cash on Dine-in',
  cash_on_pickup: 'Cash on Pickup',
};

export function defaultPaymentMethodForOrderType(orderType: OrderType): PaymentMethod {
  return orderType === 'dine_in' ? 'cash_on_dine_in' : 'cash_on_pickup';
}

export function isPaymentMethodValidForOrderType(
  orderType: OrderType,
  method: PaymentMethod,
): boolean {
  return orderType === 'dine_in'
    ? method === 'cash_on_dine_in'
    : method === 'cash_on_pickup';
}

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export const ALLOWED_RESERVATION_TRANSITIONS: Record<ReservationStatus, ReservationStatus[]> = {
  pending: ['approved', 'rejected', 'cancelled'],
  approved: ['completed', 'cancelled'],
  rejected: [],
  cancelled: [],
  completed: [],
};

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatPHP(amount: number): string {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function calculateOrderTotals(
  items: Array<{ unitPrice: number; quantity: number }>,
  orderType: OrderType,
): { subtotal: number; serviceFee: number; totalAmount: number } {
  const subtotal = roundCurrency(
    items.reduce((sum, item) => sum + item.unitPrice * Math.max(0, item.quantity), 0),
  );
  // Dine-in carries a 5% table service charge; takeout has zero service fee.
  const serviceFee = orderType === 'dine_in' ? roundCurrency(subtotal * 0.05) : 0;
  const totalAmount = roundCurrency(subtotal + serviceFee);
  return { subtotal, serviceFee, totalAmount };
}

export function parseTimeSlotToMinutes(slot: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(slot.trim());
  if (!match) return -1;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return -1;
  return hours * 60 + minutes;
}

export function hasTimeOverlap(
  slotA: string,
  durationA: number,
  slotB: string,
  durationB: number,
): boolean {
  const startA = parseTimeSlotToMinutes(slotA);
  const startB = parseTimeSlotToMinutes(slotB);
  if (startA < 0 || startB < 0) return false;
  const endA = startA + Math.max(1, durationA);
  const endB = startB + Math.max(1, durationB);
  return startA < endB && startB < endA;
}

export function findConflictingReservation(
  reservations: ReservationRecord[],
  candidate: {
    tableId: number;
    reservationDate: string;
    timeSlot: string;
    durationMinutes: number;
    excludeReservationId?: number;
  },
): ReservationRecord | undefined {
  return reservations.find((existing) => {
    if (candidate.excludeReservationId && existing.id === candidate.excludeReservationId) {
      return false;
    }
    if (existing.status !== 'approved') return false;
    if (existing.tableId !== candidate.tableId) return false;
    if (existing.reservationDate !== candidate.reservationDate) return false;
    return hasTimeOverlap(
      existing.timeSlot,
      existing.durationMinutes,
      candidate.timeSlot,
      candidate.durationMinutes,
    );
  });
}

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return ALLOWED_ORDER_TRANSITIONS[from].includes(to);
}

export function canTransitionReservationStatus(
  from: ReservationStatus,
  to: ReservationStatus,
): boolean {
  if (from === to) return true;
  return ALLOWED_RESERVATION_TRANSITIONS[from].includes(to);
}

export function isValidImageUrl(url: string): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/images/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 2_000_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function generateReferenceCode(prefix: 'ORD' | 'RSV', dateStr: string, seq: number): string {
  const compactDate = dateStr.slice(0, 10).replace(/-/g, '');
  return `${prefix}-${compactDate}-${String(seq).padStart(4, '0')}`;
}

export function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const visible = local.length <= 2 ? local[0] ?? '*' : local.slice(0, 2);
  return `${visible}***@${domain}`;
}
