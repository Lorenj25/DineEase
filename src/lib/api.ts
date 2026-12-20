import type {
  Category,
  MenuItem,
  NotificationRecord,
  OrderRecord,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  ReportsSummary,
  ReservationRecord,
  ReservationStatus,
  RestaurantTable,
  UserProfile,
  UserRole,
} from './domain';

// Session token is kept strictly in memory (never localStorage or sessionStorage).
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(path, { ...init, headers });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `Request failed (${response.status})`;
    throw new Error(message);
  }
  return data as T;
}

export interface AuthStatusResponse {
  needsAdminSetup: boolean;
  emailJsConfigured: boolean;
  payMongoConfigured: boolean;
}

export interface AuthSessionResponse {
  token: string;
  user: UserProfile;
}

export const api = {
  getAuthStatus: () => apiRequest<AuthStatusResponse>('/api/auth/status'),
  setupAdmin: (payload: { fullName: string; email: string; password: string; phone?: string }) =>
    apiRequest<AuthSessionResponse>('/api/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  register: (payload: { fullName: string; email: string; password: string; phone?: string }) =>
    apiRequest<AuthSessionResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    apiRequest<AuthSessionResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMe: () => apiRequest<{ user: UserProfile }>('/api/auth/me'),
  updateMe: (payload: { fullName: string; phone: string }) =>
    apiRequest<{ user: UserProfile }>('/api/auth/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Users (Admin)
  getUsers: () => apiRequest<{ users: UserProfile[] }>('/api/users'),
  createUser: (payload: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    role: UserRole;
  }) =>
    apiRequest<{ user: UserProfile }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateUser: (id: number, payload: { role?: UserRole; isActive?: boolean }) =>
    apiRequest<{ user: UserProfile }>(`/api/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Categories
  getCategories: () => apiRequest<{ categories: Category[] }>('/api/categories'),
  createCategory: (payload: { name: string; description: string; sortOrder: number }) =>
    apiRequest<{ category: Category }>('/api/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCategory: (
    id: number,
    payload: { name?: string; description?: string; sortOrder?: number; isActive?: boolean },
  ) =>
    apiRequest<{ category: Category }>(`/api/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteCategory: (id: number) =>
    apiRequest<{ ok: boolean }>(`/api/categories/${id}`, { method: 'DELETE' }),

  // Menu
  getMenu: (params?: { search?: string; categoryId?: number; includeArchived?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.categoryId) qs.set('categoryId', String(params.categoryId));
    if (params?.includeArchived) qs.set('includeArchived', '1');
    const query = qs.toString();
    return apiRequest<{ items: MenuItem[] }>(`/api/menu${query ? `?${query}` : ''}`);
  },
  createMenuItem: (payload: {
    categoryId: number;
    name: string;
    description: string;
    price: number;
    imageUrl?: string;
    prepMinutes: number;
    isAvailable?: boolean;
    isFeatured?: boolean;
  }) =>
    apiRequest<{ item: MenuItem }>('/api/menu', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMenuItem: (
    id: number,
    payload: Partial<{
      categoryId: number;
      name: string;
      description: string;
      price: number;
      imageUrl: string;
      prepMinutes: number;
      isAvailable: boolean;
      isFeatured: boolean;
      isArchived: boolean;
    }>,
  ) =>
    apiRequest<{ item: MenuItem }>(`/api/menu/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteMenuItem: (id: number) =>
    apiRequest<{ ok: boolean }>(`/api/menu/${id}`, { method: 'DELETE' }),

  // Tables
  getTables: () => apiRequest<{ tables: RestaurantTable[] }>('/api/tables'),
  getTableAvailability: (date: string, timeSlot: string, partySize: number) => {
    const qs = new URLSearchParams({
      date,
      timeSlot,
      partySize: String(partySize),
    });
    return apiRequest<{
      tables: Array<RestaurantTable & { available: boolean; reason: string }>;
    }>(`/api/tables/availability?${qs.toString()}`);
  },
  createTable: (payload: {
    tableCode: string;
    capacity: number;
    zone: string;
    notes?: string;
  }) =>
    apiRequest<{ table: RestaurantTable }>('/api/tables', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTable: (
    id: number,
    payload: Partial<{
      tableCode: string;
      capacity: number;
      zone: string;
      isActive: boolean;
      notes: string;
    }>,
  ) =>
    apiRequest<{ table: RestaurantTable }>(`/api/tables/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteTable: (id: number) =>
    apiRequest<{ ok: boolean }>(`/api/tables/${id}`, { method: 'DELETE' }),

  // Orders
  getOrders: () => apiRequest<{ orders: OrderRecord[] }>('/api/orders'),
  lookupOrder: (orderNumber: string) =>
    apiRequest<{ order: OrderRecord & { maskedEmail: string } }>(
      `/api/orders/lookup/${encodeURIComponent(orderNumber.trim())}`,
    ),
  createOrder: (payload: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    orderType: OrderType;
    tableId: number | null;
    paymentMethod: PaymentMethod;
    specialNotes?: string;
    items: Array<{ menuItemId: number; quantity: number }>;
  }) =>
    apiRequest<{ order: OrderRecord; notification: NotificationRecord }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateOrderStatus: (id: number, status: OrderStatus) =>
    apiRequest<{ order: OrderRecord; notification: NotificationRecord }>(
      `/api/orders/${id}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    ),

  // Reservations
  getReservations: () => apiRequest<{ reservations: ReservationRecord[] }>('/api/reservations'),
  createReservation: (payload: {
    tableId: number;
    guestName: string;
    guestEmail: string;
    guestPhone: string;
    reservationDate: string;
    timeSlot: string;
    partySize: number;
    occasionNotes?: string;
  }) =>
    apiRequest<{ reservation: ReservationRecord; notification: NotificationRecord }>(
      '/api/reservations',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  updateReservationStatus: (id: number, status: ReservationStatus) =>
    apiRequest<{ reservation: ReservationRecord; notification: NotificationRecord }>(
      `/api/reservations/${id}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    ),

  // Payments
  getPayments: () => apiRequest<{ payments: PaymentRecord[] }>('/api/payments'),
  updatePayment: (
    id: number,
    payload: { status: PaymentStatus; method?: PaymentMethod; providerReference?: string },
  ) =>
    apiRequest<{ payment: PaymentRecord }>(`/api/payments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Notifications
  getNotifications: () =>
    apiRequest<{ notifications: NotificationRecord[] }>('/api/notifications'),
  sendTestNotification: (payload: { recipientEmail: string; recipientName: string }) =>
    apiRequest<{ notification: NotificationRecord }>('/api/notifications/test', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Reports
  getReportsSummary: () => apiRequest<ReportsSummary>('/api/reports/summary'),

  // Docs
  getSchemaSql: async () => {
    const res = await fetch('/api/docs/schema.sql');
    if (!res.ok) throw new Error('Failed to load PostgreSQL schema.');
    return res.text();
  },
};
