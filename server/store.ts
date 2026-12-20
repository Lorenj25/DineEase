import fs from 'node:fs';
import path from 'node:path';
import type {
  Category,
  MenuItem,
  NotificationRecord,
  OrderItemRecord,
  OrderRecord,
  PaymentRecord,
  ReservationRecord,
  RestaurantTable,
} from '../src/lib/domain.ts';
import type { StoredUser } from './auth.ts';

export interface DatabaseState {
  meta: {
    nextIds: {
      users: number;
      categories: number;
      menuItems: number;
      tables: number;
      orders: number;
      orderItems: number;
      reservations: number;
      payments: number;
      notifications: number;
    };
  };
  users: StoredUser[];
  categories: Category[];
  menuItems: MenuItem[];
  tables: RestaurantTable[];
  orders: Omit<OrderRecord, 'items' | 'payment'>[];
  orderItems: OrderItemRecord[];
  reservations: ReservationRecord[];
  payments: PaymentRecord[];
  notifications: NotificationRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'dineease-db.json');

function createDateOffsetISO(daysOffset: number, timeHHMM: string): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysOffset);
  const [hours, minutes] = timeHHMM.split(':').map(Number);
  date.setUTCHours(hours ?? 12, minutes ?? 0, 0, 0);
  return date.toISOString();
}

function createDateOnlyOffset(daysOffset: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysOffset);
  return date.toISOString().slice(0, 10);
}

function buildSeedState(): DatabaseState {
  const now = createDateOffsetISO(0, '08:00');
  const d0 = createDateOnlyOffset(0);
  const d1 = createDateOnlyOffset(1);
  const dm1 = createDateOnlyOffset(-1);
  const dm2 = createDateOnlyOffset(-2);
  const dm3 = createDateOnlyOffset(-3);
  const dm4 = createDateOnlyOffset(-4);

  const categories: Category[] = [
    {
      id: 1,
      name: 'House Signatures',
      description: 'Slow-braised classics and chef specialties plated fresh to order.',
      sortOrder: 1,
      isActive: true,
      createdAt: now,
    },
    {
      id: 2,
      name: 'Seafood & Grill',
      description: 'Line-caught coastal plates finished over open flame.',
      sortOrder: 2,
      isActive: true,
      createdAt: now,
    },
    {
      id: 3,
      name: 'Handmade Pasta',
      description: 'Small-batch fresh pasta tossed with aged cheeses and herbs.',
      sortOrder: 3,
      isActive: true,
      createdAt: now,
    },
    {
      id: 4,
      name: 'Artisan Desserts',
      description: 'Daily baked sweets and warm seasonal pastries.',
      sortOrder: 4,
      isActive: true,
      createdAt: now,
    },
    {
      id: 5,
      name: 'Cafe & Beverages',
      description: 'Single-origin espresso drinks and house-pressed coolers.',
      sortOrder: 5,
      isActive: true,
      createdAt: now,
    },
  ];

  const menuItems: MenuItem[] = [
    {
      id: 1,
      categoryId: 1,
      name: 'Heirloom Pork Belly Adobo',
      description:
        'Slow-braised pork belly in soy-cane reduction, toasted garlic confit, pickled shallots, and steamed jasmine rice.',
      price: 485,
      imageUrl: '/src/assets/images/dish_signature_adobo_1797757154248.jpg',
      prepMinutes: 18,
      isAvailable: true,
      isFeatured: true,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 2,
      categoryId: 2,
      name: 'Pan-Seared Atlantic Salmon',
      description:
        'Crispy-skin salmon fillet over charred broccolini, lemon-herb veloute, and cold-pressed dill oil.',
      price: 690,
      imageUrl: '/src/assets/images/dish_seared_salmon_1797757152560.jpg',
      prepMinutes: 20,
      isAvailable: true,
      isFeatured: true,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 3,
      categoryId: 3,
      name: 'Truffle Mushroom Tagliatelle',
      description:
        'Fresh ribbon pasta folded with roasted cremini, black truffle cream, aged parmesan, and wild thyme.',
      price: 540,
      imageUrl: '/src/assets/images/dish_truffle_pasta_1797757154424.jpg',
      prepMinutes: 16,
      isAvailable: true,
      isFeatured: true,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 4,
      categoryId: 4,
      name: 'Burnt Basque Mango Cheesecake',
      description:
        'Caramelized cream cheesecake crowned with fresh Philippine mango ribbons and toasted almond crumbs.',
      price: 295,
      imageUrl: '/src/assets/images/dish_mango_cheesecake_1797757153853.jpg',
      prepMinutes: 8,
      isAvailable: true,
      isFeatured: true,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 5,
      categoryId: 5,
      name: 'Iced Caramel Espresso & Croissant',
      description:
        'Layered double espresso with oat milk and sea-salt caramel alongside a warm flaky butter croissant.',
      price: 265,
      imageUrl: '/src/assets/images/dish_espresso_latte_1797757154534.jpg',
      prepMinutes: 6,
      isAvailable: true,
      isFeatured: true,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 6,
      categoryId: 1,
      name: 'Smoked Garlic Chicken Inasal',
      description:
        'Lemongrass-calamansi marinated half chicken charred over coconut charcoal, served with warm annatto rice.',
      price: 420,
      imageUrl: '',
      prepMinutes: 22,
      isAvailable: true,
      isFeatured: false,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 7,
      categoryId: 2,
      name: 'Grilled Calamari & Garlic Aioli',
      description:
        'Tender whole squid brushed with olive oil, smoked paprika, sea salt, and charred lemon cheek.',
      price: 360,
      imageUrl: '',
      prepMinutes: 14,
      isAvailable: true,
      isFeatured: false,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 8,
      categoryId: 5,
      name: 'Spiced Calamansi Honey Tonic',
      description:
        'Fresh-pressed local calamansi shaken with wildflower honey, crushed rosemary sprig, and chilled tonic.',
      price: 165,
      imageUrl: '',
      prepMinutes: 5,
      isAvailable: true,
      isFeatured: false,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const tables: RestaurantTable[] = [
    {
      id: 1,
      tableCode: 'T-01',
      capacity: 2,
      zone: 'Window Nook',
      isActive: true,
      notes: 'Intimate street-facing two-top',
    },
    {
      id: 2,
      tableCode: 'T-02',
      capacity: 2,
      zone: 'Window Nook',
      isActive: true,
      notes: 'Quiet corner table in afternoon light',
    },
    {
      id: 3,
      tableCode: 'T-03',
      capacity: 4,
      zone: 'Main Dining',
      isActive: true,
      notes: 'Walnut booth under terracotta pendant',
    },
    {
      id: 4,
      tableCode: 'T-04',
      capacity: 4,
      zone: 'Main Dining',
      isActive: true,
      notes: 'Central table beside indoor olive tree',
    },
    {
      id: 5,
      tableCode: 'T-05',
      capacity: 6,
      zone: 'Garden Patio',
      isActive: true,
      notes: 'Shaded veranda seating for small groups',
    },
    {
      id: 6,
      tableCode: 'T-06',
      capacity: 8,
      zone: 'Private Room',
      isActive: true,
      notes: 'Long harvest table for celebrations',
    },
  ];

  // Historical guest transactions give real database-computed dashboard metrics on first boot
  // (No hardcoded fake accounts or passwords are seeded.)
  const orders: Omit<OrderRecord, 'items' | 'payment'>[] = [
    {
      id: 1,
      orderNumber: `ORD-${dm4.replace(/-/g, '')}-0001`,
      customerId: null,
      customerName: 'Clarisse Mendoza',
      customerEmail: 'clarisse.m@example.com',
      customerPhone: '0917-555-0142',
      orderType: 'dine_in',
      tableId: 3,
      status: 'completed',
      subtotal: 1660,
      serviceFee: 83,
      totalAmount: 1743,
      specialNotes: 'Extra garlic confit on the side.',
      createdAt: createDateOffsetISO(-4, '12:45'),
      updatedAt: createDateOffsetISO(-4, '13:30'),
    },
    {
      id: 2,
      orderNumber: `ORD-${dm3.replace(/-/g, '')}-0002`,
      customerId: null,
      customerName: 'Rafael Santos',
      customerEmail: 'rafael.s@example.com',
      customerPhone: '0918-555-0194',
      orderType: 'takeout',
      tableId: null,
      status: 'completed',
      subtotal: 1025,
      serviceFee: 0,
      totalAmount: 1025,
      specialNotes: 'No utensils needed.',
      createdAt: createDateOffsetISO(-3, '18:10'),
      updatedAt: createDateOffsetISO(-3, '18:40'),
    },
    {
      id: 3,
      orderNumber: `ORD-${dm2.replace(/-/g, '')}-0003`,
      customerId: null,
      customerName: 'Beatriz Villanueva',
      customerEmail: 'bea.v@example.com',
      customerPhone: '0920-555-0118',
      orderType: 'dine_in',
      tableId: 5,
      status: 'completed',
      subtotal: 2150,
      serviceFee: 107.5,
      totalAmount: 2257.5,
      specialNotes: 'Birthday dessert candle requested.',
      createdAt: createDateOffsetISO(-2, '19:15'),
      updatedAt: createDateOffsetISO(-2, '20:20'),
    },
    {
      id: 4,
      orderNumber: `ORD-${dm1.replace(/-/g, '')}-0004`,
      customerId: null,
      customerName: 'Miguel Bautista',
      customerEmail: 'miguel.b@example.com',
      customerPhone: '0917-555-0177',
      orderType: 'dine_in',
      tableId: 1,
      status: 'completed',
      subtotal: 985,
      serviceFee: 49.25,
      totalAmount: 1034.25,
      specialNotes: '',
      createdAt: createDateOffsetISO(-1, '13:05'),
      updatedAt: createDateOffsetISO(-1, '13:55'),
    },
    {
      id: 5,
      orderNumber: `ORD-${d0.replace(/-/g, '')}-0005`,
      customerId: null,
      customerName: 'Hannah Dizon',
      customerEmail: 'hannah.d@example.com',
      customerPhone: '0919-555-0133',
      orderType: 'takeout',
      tableId: null,
      status: 'preparing',
      subtotal: 805,
      serviceFee: 0,
      totalAmount: 805,
      specialNotes: 'Less ice on the espresso latte.',
      createdAt: createDateOffsetISO(0, '09:20'),
      updatedAt: createDateOffsetISO(0, '09:30'),
    },
  ];

  const orderItems: OrderItemRecord[] = [
    { id: 1, orderId: 1, menuItemId: 1, itemName: 'Heirloom Pork Belly Adobo', unitPrice: 485, quantity: 2, lineTotal: 970 },
    { id: 2, orderId: 1, menuItemId: 2, itemName: 'Pan-Seared Atlantic Salmon', unitPrice: 690, quantity: 1, lineTotal: 690 },
    { id: 3, orderId: 2, menuItemId: 1, itemName: 'Heirloom Pork Belly Adobo', unitPrice: 485, quantity: 1, lineTotal: 485 },
    { id: 4, orderId: 2, menuItemId: 3, itemName: 'Truffle Mushroom Tagliatelle', unitPrice: 540, quantity: 1, lineTotal: 540 },
    { id: 5, orderId: 3, menuItemId: 2, itemName: 'Pan-Seared Atlantic Salmon', unitPrice: 690, quantity: 2, lineTotal: 1380 },
    { id: 6, orderId: 3, menuItemId: 4, itemName: 'Burnt Basque Mango Cheesecake', unitPrice: 295, quantity: 2, lineTotal: 590 },
    { id: 7, orderId: 3, menuItemId: 8, itemName: 'Spiced Calamansi Honey Tonic', unitPrice: 180, quantity: 1, lineTotal: 180 },
    { id: 8, orderId: 4, menuItemId: 3, itemName: 'Truffle Mushroom Tagliatelle', unitPrice: 540, quantity: 1, lineTotal: 540 },
    { id: 9, orderId: 4, menuItemId: 4, itemName: 'Burnt Basque Mango Cheesecake', unitPrice: 295, quantity: 1, lineTotal: 295 },
    { id: 10, orderId: 4, menuItemId: 8, itemName: 'Spiced Calamansi Honey Tonic', unitPrice: 150, quantity: 1, lineTotal: 150 },
    { id: 11, orderId: 5, menuItemId: 3, itemName: 'Truffle Mushroom Tagliatelle', unitPrice: 540, quantity: 1, lineTotal: 540 },
    { id: 12, orderId: 5, menuItemId: 5, itemName: 'Iced Caramel Espresso & Croissant', unitPrice: 265, quantity: 1, lineTotal: 265 },
  ];

  const payments: PaymentRecord[] = [
    {
      id: 1,
      orderId: 1,
      amount: 1743,
      method: 'cash_on_dine_in',
      status: 'paid',
      provider: 'manual',
      providerReference: 'CASH-DINEIN-0001',
      recordedBy: null,
      paidAt: createDateOffsetISO(-4, '13:30'),
      createdAt: createDateOffsetISO(-4, '12:45'),
    },
    {
      id: 2,
      orderId: 2,
      amount: 1025,
      method: 'cash_on_pickup',
      status: 'paid',
      provider: 'manual',
      providerReference: 'CASH-PICKUP-0002',
      recordedBy: null,
      paidAt: createDateOffsetISO(-3, '18:15'),
      createdAt: createDateOffsetISO(-3, '18:10'),
    },
    {
      id: 3,
      orderId: 3,
      amount: 2257.5,
      method: 'cash_on_dine_in',
      status: 'paid',
      provider: 'manual',
      providerReference: 'CASH-DINEIN-0003',
      recordedBy: null,
      paidAt: createDateOffsetISO(-2, '20:20'),
      createdAt: createDateOffsetISO(-2, '19:15'),
    },
    {
      id: 4,
      orderId: 4,
      amount: 1034.25,
      method: 'cash_on_dine_in',
      status: 'paid',
      provider: 'manual',
      providerReference: 'CASH-DINEIN-0004',
      recordedBy: null,
      paidAt: createDateOffsetISO(-1, '13:55'),
      createdAt: createDateOffsetISO(-1, '13:05'),
    },
    {
      id: 5,
      orderId: 5,
      amount: 805,
      method: 'cash_on_pickup',
      status: 'unpaid',
      provider: 'manual',
      providerReference: 'CASH-PICKUP-0005',
      recordedBy: null,
      paidAt: null,
      createdAt: createDateOffsetISO(0, '09:20'),
    },
  ];

  const reservations: ReservationRecord[] = [
    {
      id: 1,
      reservationCode: `RSV-${d0.replace(/-/g, '')}-0001`,
      customerId: null,
      tableId: 3,
      guestName: 'Elena Ramos',
      guestEmail: 'elena.r@example.com',
      guestPhone: '0917-555-0201',
      reservationDate: d0,
      timeSlot: '18:30',
      durationMinutes: 90,
      partySize: 4,
      status: 'approved',
      occasionNotes: 'Anniversary dinner',
      createdAt: createDateOffsetISO(-1, '15:00'),
      updatedAt: createDateOffsetISO(-1, '15:30'),
    },
    {
      id: 2,
      reservationCode: `RSV-${d1.replace(/-/g, '')}-0002`,
      customerId: null,
      tableId: 5,
      guestName: 'Paulo Torres',
      guestEmail: 'paulo.t@example.com',
      guestPhone: '0918-555-0288',
      reservationDate: d1,
      timeSlot: '12:30',
      durationMinutes: 90,
      partySize: 5,
      status: 'pending',
      occasionNotes: 'Family lunch by the garden',
      createdAt: createDateOffsetISO(0, '07:45'),
      updatedAt: createDateOffsetISO(0, '07:45'),
    },
  ];

  const notifications: NotificationRecord[] = [
    {
      id: 1,
      recipientEmail: 'elena.r@example.com',
      recipientName: 'Elena Ramos',
      eventType: 'reservation_approved',
      subject: `Reservation Approved — RSV-${d0.replace(/-/g, '')}-0001`,
      referenceCode: `RSV-${d0.replace(/-/g, '')}-0001`,
      provider: 'emailjs',
      status: 'logged',
      payloadSummary: {
        table_code: 'T-03',
        date: d0,
        time_slot: '18:30',
        party_size: 4,
      },
      errorMessage: '',
      createdAt: createDateOffsetISO(-1, '15:30'),
    },
    {
      id: 2,
      recipientEmail: 'hannah.d@example.com',
      recipientName: 'Hannah Dizon',
      eventType: 'order_submitted',
      subject: `Order Received — ORD-${d0.replace(/-/g, '')}-0005`,
      referenceCode: `ORD-${d0.replace(/-/g, '')}-0005`,
      provider: 'emailjs',
      status: 'logged',
      payloadSummary: {
        order_type: 'takeout',
        total_amount: 805,
        status: 'preparing',
      },
      errorMessage: '',
      createdAt: createDateOffsetISO(0, '09:20'),
    },
  ];

  return {
    meta: {
      nextIds: {
        users: 1,
        categories: 6,
        menuItems: 9,
        tables: 7,
        orders: 6,
        orderItems: 13,
        reservations: 3,
        payments: 6,
        notifications: 3,
      },
    },
    users: [],
    categories,
    menuItems,
    tables,
    orders,
    orderItems,
    reservations,
    payments,
    notifications,
  };
}

let cachedState: DatabaseState | null = null;

function ensureLoaded(): DatabaseState {
  if (cachedState) return cachedState;
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const loaded = JSON.parse(raw) as DatabaseState;
      // Migrate legacy payment methods to manual Cash on Dine-in / Cash on Pickup
      let migrated = false;
      for (const payment of loaded.payments) {
        const order = loaded.orders.find((o) => o.id === payment.orderId);
        const rawMethod = payment.method as string;
        if (rawMethod !== 'cash_on_dine_in' && rawMethod !== 'cash_on_pickup') {
          const isTakeout = order?.orderType === 'takeout';
          payment.method = isTakeout ? 'cash_on_pickup' : 'cash_on_dine_in';
          migrated = true;
        }
        if (!payment.provider) {
          payment.provider = 'manual';
          migrated = true;
        }
        if (payment.providerReference?.startsWith('PM-TEST-') || /^CASH-\d+$/.test(payment.providerReference ?? '')) {
          const tag = payment.method === 'cash_on_dine_in' ? 'DINEIN' : 'PICKUP';
          payment.providerReference = `CASH-${tag}-${String(payment.orderId).padStart(4, '0')}`;
          migrated = true;
        }
      }
      cachedState = loaded;
      if (migrated) persistState(cachedState);
      return cachedState;
    }
  } catch (error) {
    console.error('Failed to read DineEase database file; initializing fresh seed.', error);
  }
  cachedState = buildSeedState();
  persistState(cachedState);
  return cachedState;
}

function persistState(state: DatabaseState): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_FILE);
}

export function readDb(): DatabaseState {
  return ensureLoaded();
}

export function mutateDb<T>(fn: (db: DatabaseState) => T): T {
  const db = ensureLoaded();
  const snapshot = JSON.stringify(db);
  try {
    const result = fn(db);
    persistState(db);
    return result;
  } catch (error) {
    // Roll back in-memory state cleanly on transactional failure
    cachedState = JSON.parse(snapshot) as DatabaseState;
    throw error;
  }
}

export function hydrateOrders(
  db: DatabaseState,
  rows: Omit<OrderRecord, 'items' | 'payment'>[],
): OrderRecord[] {
  return rows.map((order) => ({
    ...order,
    items: db.orderItems.filter((item) => item.orderId === order.id),
    payment: db.payments.find((p) => p.orderId === order.id),
  }));
}
