import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  BookOpen,
  CalendarClock,
  CreditCard,
  Layers,
  LogOut,
  Mail,
  Plus,
  Receipt,
  Table2,
  Trash2,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import {
  ALLOWED_ORDER_TRANSITIONS,
  ALLOWED_RESERVATION_TRANSITIONS,
  formatPHP,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  RESERVATION_STATUS_LABELS,
  type Category,
  type MenuItem,
  type NotificationRecord,
  type OrderRecord,
  type OrderStatus,
  type PaymentMethod,
  type PaymentRecord,
  type PaymentStatus,
  type ReportsSummary,
  type ReservationRecord,
  type ReservationStatus,
  type RestaurantTable,
  type UserProfile,
  type UserRole,
} from '../lib/domain';
import { api } from '../lib/api';
import { SchemaDocsPanel } from './SchemaDocsPanel';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'reservations'
  | 'menu'
  | 'categories'
  | 'tables'
  | 'payments'
  | 'notifications'
  | 'users'
  | 'docs';

interface AdminConsoleProps {
  user: UserProfile;
  onCatalogChanged: () => void;
  onSignOut: () => void;
}

export function AdminConsole({ user, onCatalogChanged, onSignOut }: AdminConsoleProps) {
  const isAdmin = user.role === 'admin';
  const [activeTab, setActiveTab] = useState<AdminTab>(isAdmin ? 'overview' : 'orders');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Data slices loaded strictly from live backend routes
  const [summary, setSummary] = useState<ReportsSummary | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);

  // Order filter
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<string>('all');

  // Forms: Menu Item
  const [editingMenuId, setEditingMenuId] = useState<number | null>(null);
  const [menuForm, setMenuForm] = useState({
    categoryId: '',
    name: '',
    description: '',
    price: '',
    prepMinutes: '15',
    imageUrl: '',
    isAvailable: true,
    isFeatured: false,
  });

  // Forms: Category
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState('1');

  // Forms: Table
  const [tableCode, setTableCode] = useState('');
  const [tableCap, setTableCap] = useState('4');
  const [tableZone, setTableZone] = useState('Main Dining');
  const [tableNotes, setTableNotes] = useState('');

  // Forms: User creation
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPhone, setNewUserPhone] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('staff');

  // Forms: Notification test
  const [testEmail, setTestEmail] = useState(user.email);
  const [testName, setTestName] = useState(user.fullName);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sumRes, ordRes, resvRes, catRes, menuRes, tabRes, payRes] = await Promise.all([
        api.getReportsSummary(),
        api.getOrders(),
        api.getReservations(),
        api.getCategories(),
        api.getMenu({ includeArchived: true }),
        api.getTables(),
        api.getPayments(),
      ]);
      setSummary(sumRes);
      setOrders(ordRes.orders);
      setReservations(resvRes.reservations);
      setCategories(catRes.categories);
      setMenuItems(menuRes.items);
      setTables(tabRes.tables);
      setPayments(payRes.payments);

      if (catRes.categories.length > 0 && !menuForm.categoryId) {
        setMenuForm((prev) => ({ ...prev, categoryId: String(catRes.categories[0].id) }));
      }

      if (isAdmin) {
        const [notifRes, usrRes] = await Promise.all([api.getNotifications(), api.getUsers()]);
        setNotifications(notifRes.notifications);
        setUsers(usrRes.users);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load management data.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setError('');
    setTimeout(() => setNotice(''), 4000);
  };

  const handleOrderStatus = async (orderId: number, status: OrderStatus) => {
    setError('');
    try {
      await api.updateOrderStatus(orderId, status);
      flashNotice(`Order status updated to ${ORDER_STATUS_LABELS[status]}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update order.');
    }
  };

  const handleReservationStatus = async (id: number, status: ReservationStatus) => {
    setError('');
    try {
      await api.updateReservationStatus(id, status);
      flashNotice(`Reservation marked as ${RESERVATION_STATUS_LABELS[status]}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update reservation.');
    }
  };

  const handlePaymentUpdate = async (
    paymentId: number,
    status: PaymentStatus,
    method?: PaymentMethod,
  ) => {
    setError('');
    try {
      await api.updatePayment(paymentId, { status, method });
      flashNotice(`Payment status saved as ${status}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update payment.');
    }
  };

  const handleImageFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please upload a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 1_200_000) {
      setError('Please select an image smaller than 1.2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMenuForm((prev) => ({ ...prev, imageUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveMenuItem = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const payload = {
      categoryId: Number(menuForm.categoryId),
      name: menuForm.name.trim(),
      description: menuForm.description.trim(),
      price: Number(menuForm.price),
      prepMinutes: Number(menuForm.prepMinutes) || 15,
      imageUrl: menuForm.imageUrl.trim(),
      isAvailable: menuForm.isAvailable,
      isFeatured: menuForm.isFeatured,
    };
    try {
      if (editingMenuId) {
        await api.updateMenuItem(editingMenuId, payload);
        flashNotice(`Updated "${payload.name}".`);
      } else {
        await api.createMenuItem(payload);
        flashNotice(`Added "${payload.name}" to the menu.`);
      }
      setEditingMenuId(null);
      setMenuForm({
        categoryId: categories[0] ? String(categories[0].id) : '',
        name: '',
        description: '',
        price: '',
        prepMinutes: '15',
        imageUrl: '',
        isAvailable: true,
        isFeatured: false,
      });
      await loadData();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save menu item.');
    }
  };

  const handleToggleMenuAvailability = async (item: MenuItem) => {
    try {
      await api.updateMenuItem(item.id, { isAvailable: !item.isAvailable });
      flashNotice(`${item.name} is now ${!item.isAvailable ? 'available' : 'unavailable'}.`);
      await loadData();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update availability.');
    }
  };

  const handleArchiveMenuItem = async (item: MenuItem) => {
    try {
      await api.deleteMenuItem(item.id);
      flashNotice(`Archived "${item.name}".`);
      await loadData();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not archive menu item.');
    }
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.createCategory({
        name: catName.trim(),
        description: catDesc.trim(),
        sortOrder: Number(catOrder) || 0,
      });
      setCatName('');
      setCatDesc('');
      flashNotice('Category added.');
      await loadData();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create category.');
    }
  };

  const handleDeleteCategory = async (id: number) => {
    try {
      await api.deleteCategory(id);
      flashNotice('Category deleted.');
      await loadData();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete category.');
    }
  };

  const handleCreateTable = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.createTable({
        tableCode: tableCode.trim(),
        capacity: Number(tableCap) || 4,
        zone: tableZone.trim(),
        notes: tableNotes.trim(),
      });
      setTableCode('');
      setTableNotes('');
      flashNotice('Table added.');
      await loadData();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add table.');
    }
  };

  const handleDeleteTable = async (id: number) => {
    try {
      await api.deleteTable(id);
      flashNotice('Table deleted.');
      await loadData();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete table.');
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.createUser({
        fullName: newUserName.trim(),
        email: newUserEmail.trim(),
        phone: newUserPhone.trim(),
        password: newUserPassword,
        role: newUserRole,
      });
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPhone('');
      setNewUserPassword('');
      flashNotice(`Created ${newUserRole} account.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create user.');
    }
  };

  const handleSendTestEmail = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.sendTestNotification({
        recipientEmail: testEmail.trim(),
        recipientName: testName.trim(),
      });
      flashNotice(
        res.notification.status === 'sent'
          ? 'Test email dispatched via EmailJS.'
          : 'Test payload recorded in notification log (configure EmailJS keys to send live email).',
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to trigger test notification.');
    }
  };

  const allNavItems: Array<{ id: AdminTab; label: string; icon: typeof BarChart3; adminOnly?: boolean }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'orders', label: 'Orders', icon: Receipt },
    { id: 'reservations', label: 'Reservations', icon: CalendarClock },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'menu', label: 'Menu Items', icon: UtensilsCrossed, adminOnly: true },
    { id: 'categories', label: 'Categories', icon: Layers, adminOnly: true },
    { id: 'tables', label: 'Tables', icon: Table2, adminOnly: true },
    { id: 'notifications', label: 'Email Logs', icon: Mail, adminOnly: true },
    { id: 'users', label: 'Users', icon: Users, adminOnly: true },
    { id: 'docs', label: 'Schema & API', icon: BookOpen },
  ];
  const navItems = allNavItems.filter((item) => isAdmin || !item.adminOnly);

  const visibleOrders = orders.filter((order) => {
    if (orderFilter !== 'all' && order.status !== orderFilter) return false;
    if (orderSearch.trim()) {
      const q = orderSearch.trim().toLowerCase();
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.customerEmail.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const tableLabel = (tableId: number | null) => {
    if (!tableId) return 'Takeout';
    const found = tables.find((t) => t.id === tableId);
    return found ? found.tableCode : `Table #${tableId}`;
  };

  const categoryName = (id: number) => categories.find((c) => c.id === id)?.name || 'Uncategorized';

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-[1440px] flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full shrink-0 border-b border-[#E6DDD0] bg-[#F2ECE2]/65 px-4 py-5 lg:w-60 lg:border-r lg:border-b-0 lg:px-3">
        <div className="mb-5 px-2">
          <p className="text-xs font-medium text-[#C86026]">
            {isAdmin ? 'Admin Console' : 'Staff Console'}
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-[#2C1E16]">{user.fullName}</p>
        </div>

        <nav aria-label="Management sidebar" className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:pb-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex shrink-0 cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-left text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#2C1E16] text-[#FAF8F4]'
                    : 'text-[#4A372B] hover:bg-[#E6DDD0]/60 hover:text-[#2C1E16]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-6 hidden border-t border-[#E6DDD0] pt-4 lg:block">
          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-[#6E5A4C] hover:bg-[#E6DDD0]/60 hover:text-[#2C1E16]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-10">
        {error && (
          <p role="alert" className="mb-5 rounded-md bg-[#FBEAEA] px-4 py-2.5 text-sm text-[#9E2A2B]">
            {error}
          </p>
        )}
        {notice && (
          <p className="mb-5 rounded-md bg-[#F3F8F3] px-4 py-2.5 text-sm text-[#2D6A4F]">
            {notice}
          </p>
        )}

        {/* OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6DDD0] pb-4">
              <div>
                <h1 className="font-display text-3xl font-semibold text-[#2C1E16]">
                  Operations Overview
                </h1>
                <p className="mt-1 text-sm text-[#6E5A4C]">
                  Live sales, order volume, and reservation summaries computed from persisted records.
                </p>
              </div>
              <button
                type="button"
                onClick={loadData}
                className="cursor-pointer rounded-md border border-[#E6DDD0] bg-white px-4 py-2 text-xs font-medium text-[#2C1E16] hover:bg-[#F2ECE2]"
              >
                {loading ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>

            {summary && (
              <>
                {/* 4 KPI Strip */}
                <div className="grid grid-cols-2 divide-y divide-[#E6DDD0] overflow-hidden rounded-lg border border-[#E6DDD0] bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                  <div className="p-5">
                    <p className="text-xs text-[#8F7C6E]">Total sales</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#2C1E16]">
                      {formatPHP(summary.totalSales)}
                    </p>
                    <p className="mt-1 text-xs text-[#6E5A4C]">Excludes cancelled orders</p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-[#8F7C6E]">Orders</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#2C1E16]">
                      {summary.totalOrders}
                    </p>
                    <p className="mt-1 text-xs text-[#6E5A4C]">
                      {summary.pendingOrders} pending · {summary.completedOrders} completed
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-[#8F7C6E]">Reservations</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#2C1E16]">
                      {summary.totalReservations}
                    </p>
                    <p className="mt-1 text-xs text-[#6E5A4C]">
                      {summary.approvedReservations} approved
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-[#8F7C6E]">Customers</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#2C1E16]">
                      {summary.totalCustomers}
                    </p>
                    <p className="mt-1 text-xs text-[#6E5A4C]">Registered & guest diners</p>
                  </div>
                </div>

                {/* Daily Sales Chart + Best Sellers */}
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                  <div className="rounded-lg border border-[#E6DDD0] bg-white p-6 xl:col-span-7">
                    <h2 className="font-display text-xl font-semibold text-[#2C1E16]">
                      Daily Sales Revenue
                    </h2>
                    <p className="mt-0.5 text-xs text-[#8F7C6E]">Gross revenue in PHP by date</p>
                    <div className="mt-5 h-64 w-full">
                      {summary.dailySales.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={summary.dailySales}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E6DDD0" vertical={false} />
                            <XAxis
                              dataKey="date"
                              tick={{ fill: '#6E5A4C', fontSize: 12 }}
                              axisLine={{ stroke: '#E6DDD0' }}
                              tickLine={false}
                            />
                            <YAxis
                              tick={{ fill: '#6E5A4C', fontSize: 12 }}
                              axisLine={false}
                              tickLine={false}
                              width={56}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#FAF8F4',
                                border: '1px solid #E6DDD0',
                                borderRadius: '6px',
                                fontSize: '12px',
                              }}
                              formatter={(value) => [formatPHP(Number(value ?? 0)), 'Sales']}
                            />
                            <Bar dataKey="sales" fill="#C86026" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="flex h-full items-center justify-center text-sm text-[#8F7C6E]">
                          No sales recorded yet.
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#E6DDD0] bg-white p-6 xl:col-span-5">
                    <h2 className="font-display text-xl font-semibold text-[#2C1E16]">
                      Best-Selling Dishes
                    </h2>
                    <p className="mt-0.5 text-xs text-[#8F7C6E]">Ranked by units ordered</p>
                    <div className="mt-4 divide-y divide-[#E6DDD0]">
                      {summary.bestSellingItems.map((item) => (
                        <div key={item.name} className="flex items-center justify-between py-3">
                          <div className="min-w-0 pr-3">
                            <p className="truncate text-sm font-medium text-[#2C1E16]">
                              {item.name}
                            </p>
                            <p className="font-mono text-xs tabular-nums text-[#8F7C6E]">
                              {item.quantity} sold
                            </p>
                          </div>
                          <span className="font-mono text-sm font-medium tabular-nums text-[#2C1E16]">
                            {formatPHP(item.revenue)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ORDERS */}
        {activeTab === 'orders' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-semibold text-[#2C1E16]">
                  Order Management
                </h1>
                <p className="mt-1 text-sm text-[#6E5A4C]">
                  Advance orders through kitchen preparation and notify customers automatically.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search order or guest"
                  className="rounded-md border border-[#E6DDD0] bg-white px-3 py-2 text-sm text-[#2C1E16] focus:border-[#C86026] focus:outline-none"
                />
                <select
                  aria-label="Filter orders by status"
                  value={orderFilter}
                  onChange={(e) => setOrderFilter(e.target.value)}
                  className="rounded-md border border-[#E6DDD0] bg-white px-3 py-2 text-sm text-[#2C1E16] focus:border-[#C86026] focus:outline-none"
                >
                  <option value="all">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="preparing">Preparing</option>
                  <option value="ready">Ready</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[#E6DDD0] bg-white">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead className="border-b border-[#E6DDD0] bg-[#FAF8F4] text-xs font-medium text-[#6E5A4C]">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Update</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6DDD0]">
                  {visibleOrders.map((order) => {
                    const nextStates = ALLOWED_ORDER_TRANSITIONS[order.status];
                    return (
                      <tr key={order.id} className="hover:bg-[#FAF8F4]/60">
                        <td className="px-4 py-3 font-mono text-xs font-medium text-[#2C1E16]">
                          {order.orderNumber}
                          <div className="font-sans text-[11px] font-normal text-[#8F7C6E]">
                            {tableLabel(order.tableId)}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#2C1E16]">{order.customerName}</div>
                          <div className="text-xs text-[#8F7C6E]">{order.customerEmail}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#4A372B]">
                          {order.items.map((i) => `${i.quantity}x ${i.itemName}`).join(', ')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#2C1E16]">
                          {formatPHP(order.totalAmount)}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-[#2C1E16]">
                          {ORDER_STATUS_LABELS[order.status]}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {nextStates.length === 0 ? (
                            <span className="text-xs text-[#8F7C6E]">Final</span>
                          ) : (
                            <div className="flex justify-end gap-1.5">
                              {nextStates.map((next) => (
                                <button
                                  key={next}
                                  type="button"
                                  onClick={() => handleOrderStatus(order.id, next)}
                                  className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium ${
                                    next === 'cancelled'
                                      ? 'border border-[#E6DDD0] text-[#9E2A2B] hover:bg-[#FBEAEA]'
                                      : 'bg-[#2C1E16] text-[#FAF8F4] hover:bg-[#4A372B]'
                                  }`}
                                >
                                  {ORDER_STATUS_LABELS[next]}
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* RESERVATIONS */}
        {activeTab === 'reservations' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-3xl font-semibold text-[#2C1E16]">
                Reservation Requests
              </h1>
              <p className="mt-1 text-sm text-[#6E5A4C]">
                Approve, reject, or complete bookings. Overlapping approved slots are automatically
                blocked.
              </p>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[#E6DDD0] bg-white">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead className="border-b border-[#E6DDD0] bg-[#FAF8F4] text-xs font-medium text-[#6E5A4C]">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Guest</th>
                    <th className="px-4 py-3">Schedule</th>
                    <th className="px-4 py-3">Table</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6DDD0]">
                  {reservations.map((resv) => {
                    const nextStates = ALLOWED_RESERVATION_TRANSITIONS[resv.status];
                    return (
                      <tr key={resv.id} className="hover:bg-[#FAF8F4]/60">
                        <td className="px-4 py-3 font-mono text-xs font-medium text-[#2C1E16]">
                          {resv.reservationCode}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#2C1E16]">{resv.guestName}</div>
                          <div className="text-xs text-[#8F7C6E]">{resv.guestEmail}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#4A372B]">
                          {resv.reservationDate} · {resv.timeSlot} ({resv.partySize} guests)
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[#2C1E16]">
                          {tableLabel(resv.tableId)}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-[#2C1E16]">
                          {RESERVATION_STATUS_LABELS[resv.status]}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {nextStates.length === 0 ? (
                            <span className="text-xs text-[#8F7C6E]">Final</span>
                          ) : (
                            <div className="flex justify-end gap-1.5">
                              {nextStates.map((next) => (
                                <button
                                  key={next}
                                  type="button"
                                  onClick={() => handleReservationStatus(resv.id, next)}
                                  className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium ${
                                    next === 'rejected' || next === 'cancelled'
                                      ? 'border border-[#E6DDD0] text-[#9E2A2B] hover:bg-[#FBEAEA]'
                                      : 'bg-[#C86026] text-white hover:bg-[#AD4F1C]'
                                  }`}
                                >
                                  {RESERVATION_STATUS_LABELS[next]}
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PAYMENTS */}
        {activeTab === 'payments' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-3xl font-semibold text-[#2C1E16]">
                Payments & Transactions
              </h1>
              <p className="mt-1 text-sm text-[#6E5A4C]">
                Verify Cash on Dine-in and Cash on Pickup collections. Staff and admins record
                manual payment status once cash is received.
              </p>
            </div>
            <div className="overflow-x-auto rounded-lg border border-[#E6DDD0] bg-white">
              <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                <thead className="border-b border-[#E6DDD0] bg-[#FAF8F4] text-xs font-medium text-[#6E5A4C]">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Update</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6DDD0]">
                  {payments.map((payment) => {
                    const order = orders.find((o) => o.id === payment.orderId);
                    return (
                      <tr key={payment.id} className="hover:bg-[#FAF8F4]/60">
                        <td className="px-4 py-3 font-mono text-xs text-[#2C1E16]">
                          {order?.orderNumber || `#${payment.orderId}`}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#4A372B]">
                          {PAYMENT_METHOD_LABELS[payment.method]}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[#8F7C6E]">
                          {payment.providerReference}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#2C1E16]">
                          {formatPHP(payment.amount)}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium capitalize text-[#2C1E16]">
                          {payment.status}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            {payment.status !== 'paid' && (
                              <button
                                type="button"
                                onClick={() => handlePaymentUpdate(payment.id, 'paid')}
                                className="cursor-pointer rounded bg-[#2D6A4F] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#23543E]"
                              >
                                Mark Paid
                              </button>
                            )}
                            {isAdmin && payment.status === 'paid' && (
                              <button
                                type="button"
                                onClick={() => handlePaymentUpdate(payment.id, 'refunded')}
                                className="cursor-pointer rounded border border-[#E6DDD0] px-2.5 py-1 text-xs font-medium text-[#9E2A2B] hover:bg-[#FBEAEA]"
                              >
                                Refund
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MENU ITEMS (ADMIN) */}
        {activeTab === 'menu' && isAdmin && (
          <div className="space-y-8">
            <div>
              <h1 className="font-display text-3xl font-semibold text-[#2C1E16]">
                Menu Management
              </h1>
              <p className="mt-1 text-sm text-[#6E5A4C]">
                Add dishes, upload images, toggle availability, or archive older items.
              </p>
            </div>

            <form
              onSubmit={handleSaveMenuItem}
              className="grid grid-cols-1 gap-4 rounded-lg border border-[#E6DDD0] bg-white p-6 md:grid-cols-2"
            >
              <div className="md:col-span-2">
                <h2 className="font-display text-lg font-semibold text-[#2C1E16]">
                  {editingMenuId ? 'Edit menu item' : 'Add menu item'}
                </h2>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6E5A4C]">Dish name</label>
                <input
                  type="text"
                  required
                  value={menuForm.name}
                  onChange={(e) => setMenuForm((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6E5A4C]">Category</label>
                <select
                  required
                  value={menuForm.categoryId}
                  onChange={(e) => setMenuForm((prev) => ({ ...prev, categoryId: e.target.value }))}
                  className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 text-sm"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6E5A4C]">Price (PHP)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={menuForm.price}
                  onChange={(e) => setMenuForm((prev) => ({ ...prev, price: e.target.value }))}
                  className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6E5A4C]">
                  Prep time (minutes)
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={menuForm.prepMinutes}
                  onChange={(e) => setMenuForm((prev) => ({ ...prev, prepMinutes: e.target.value }))}
                  className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 font-mono text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#6E5A4C]">Description</label>
                <textarea
                  rows={2}
                  required
                  value={menuForm.description}
                  onChange={(e) => setMenuForm((prev) => ({ ...prev, description: e.target.value }))}
                  className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6E5A4C]">
                  Image URL (optional)
                </label>
                <input
                  type="text"
                  value={menuForm.imageUrl}
                  onChange={(e) => setMenuForm((prev) => ({ ...prev, imageUrl: e.target.value }))}
                  placeholder="https://... or upload below"
                  className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6E5A4C]">
                  Upload image (PNG/JPG/WebP)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageFile}
                  className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-1.5 text-xs"
                />
              </div>
              <div className="flex items-center gap-6 md:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs text-[#4A372B]">
                  <input
                    type="checkbox"
                    checked={menuForm.isAvailable}
                    onChange={(e) =>
                      setMenuForm((prev) => ({ ...prev, isAvailable: e.target.checked }))
                    }
                  />
                  Available for ordering
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-[#4A372B]">
                  <input
                    type="checkbox"
                    checked={menuForm.isFeatured}
                    onChange={(e) =>
                      setMenuForm((prev) => ({ ...prev, isFeatured: e.target.checked }))
                    }
                  />
                  Featured dish
                </label>
              </div>
              <div className="flex gap-2 md:col-span-2">
                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#C86026] px-4 py-2 text-sm font-medium text-white hover:bg-[#AD4F1C]"
                >
                  <Plus className="h-4 w-4" />
                  {editingMenuId ? 'Save Changes' : 'Add Dish'}
                </button>
                {editingMenuId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMenuId(null);
                      setMenuForm({
                        categoryId: categories[0] ? String(categories[0].id) : '',
                        name: '',
                        description: '',
                        price: '',
                        prepMinutes: '15',
                        imageUrl: '',
                        isAvailable: true,
                        isFeatured: false,
                      });
                    }}
                    className="cursor-pointer rounded-md border border-[#E6DDD0] px-4 py-2 text-sm text-[#6E5A4C]"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </form>

            <div className="overflow-x-auto rounded-lg border border-[#E6DDD0] bg-white">
              <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                <thead className="border-b border-[#E6DDD0] bg-[#FAF8F4] text-xs font-medium text-[#6E5A4C]">
                  <tr>
                    <th className="px-4 py-3">Dish</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Price</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6DDD0]">
                  {menuItems.map((item) => (
                    <tr key={item.id} className={item.isArchived ? 'opacity-50' : ''}>
                      <td className="px-4 py-3 font-medium text-[#2C1E16]">{item.name}</td>
                      <td className="px-4 py-3 text-xs text-[#6E5A4C]">
                        {categoryName(item.categoryId)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatPHP(item.price)}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {item.isArchived
                          ? 'Archived'
                          : item.isAvailable
                            ? 'Available'
                            : 'Sold out'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!item.isArchived && (
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleMenuAvailability(item)}
                              className="cursor-pointer text-xs font-medium text-[#4A372B] hover:underline"
                            >
                              {item.isAvailable ? 'Mark Sold Out' : 'Mark Available'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMenuId(item.id);
                                setMenuForm({
                                  categoryId: String(item.categoryId),
                                  name: item.name,
                                  description: item.description,
                                  price: String(item.price),
                                  prepMinutes: String(item.prepMinutes),
                                  imageUrl: item.imageUrl,
                                  isAvailable: item.isAvailable,
                                  isFeatured: item.isFeatured,
                                });
                              }}
                              className="cursor-pointer text-xs font-medium text-[#C86026] hover:underline"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleArchiveMenuItem(item)}
                              aria-label={`Archive ${item.name}`}
                              className="cursor-pointer text-xs font-medium text-[#9E2A2B] hover:underline"
                            >
                              Archive
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CATEGORIES (ADMIN) */}
        {activeTab === 'categories' && isAdmin && (
          <div className="space-y-8">
            <h1 className="font-display text-3xl font-semibold text-[#2C1E16]">Food Categories</h1>
            <form
              onSubmit={handleCreateCategory}
              className="grid grid-cols-1 gap-4 rounded-lg border border-[#E6DDD0] bg-white p-6 md:grid-cols-4"
            >
              <input
                type="text"
                required
                placeholder="Category name"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className="rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Short description"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                className="rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 text-sm md:col-span-2"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  aria-label="Sort order"
                  value={catOrder}
                  onChange={(e) => setCatOrder(e.target.value)}
                  className="w-20 rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 font-mono text-sm"
                />
                <button
                  type="submit"
                  className="flex-1 cursor-pointer rounded-md bg-[#C86026] px-4 py-2 text-sm font-medium text-white hover:bg-[#AD4F1C]"
                >
                  Add
                </button>
              </div>
            </form>

            <div className="divide-y divide-[#E6DDD0] rounded-lg border border-[#E6DDD0] bg-white">
              {categories.map((cat) => (
                <div key={cat.id} className="flex items-center justify-between px-5 py-4">
                  <div>
                    <p className="font-medium text-[#2C1E16]">{cat.name}</p>
                    <p className="text-xs text-[#8F7C6E]">
                      {cat.description} · Sort order {cat.sortOrder}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat.id)}
                    aria-label={`Delete category ${cat.name}`}
                    className="cursor-pointer rounded p-2 text-[#8F7C6E] hover:bg-[#FBEAEA] hover:text-[#9E2A2B]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TABLES (ADMIN) */}
        {activeTab === 'tables' && isAdmin && (
          <div className="space-y-8">
            <h1 className="font-display text-3xl font-semibold text-[#2C1E16]">
              Restaurant Tables
            </h1>
            <form
              onSubmit={handleCreateTable}
              className="grid grid-cols-1 gap-4 rounded-lg border border-[#E6DDD0] bg-white p-6 md:grid-cols-5"
            >
              <input
                type="text"
                required
                placeholder="Code (e.g. T-07)"
                value={tableCode}
                onChange={(e) => setTableCode(e.target.value)}
                className="rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 font-mono text-sm"
              />
              <input
                type="number"
                min="1"
                max="24"
                required
                placeholder="Seats"
                value={tableCap}
                onChange={(e) => setTableCap(e.target.value)}
                className="rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 font-mono text-sm"
              />
              <input
                type="text"
                required
                placeholder="Zone"
                value={tableZone}
                onChange={(e) => setTableZone(e.target.value)}
                className="rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Notes"
                value={tableNotes}
                onChange={(e) => setTableNotes(e.target.value)}
                className="rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="cursor-pointer rounded-md bg-[#C86026] px-4 py-2 text-sm font-medium text-white hover:bg-[#AD4F1C]"
              >
                Add Table
              </button>
            </form>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {tables.map((t) => (
                <div
                  key={t.id}
                  className="flex items-start justify-between rounded-lg border border-[#E6DDD0] bg-white p-5"
                >
                  <div>
                    <p className="font-mono text-base font-semibold text-[#2C1E16]">
                      {t.tableCode}
                    </p>
                    <p className="mt-1 text-sm text-[#4A372B]">
                      {t.zone} · Seats {t.capacity}
                    </p>
                    <p className="mt-1 text-xs text-[#8F7C6E]">{t.notes}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteTable(t.id)}
                    aria-label={`Delete table ${t.tableCode}`}
                    className="cursor-pointer rounded p-2 text-[#8F7C6E] hover:bg-[#FBEAEA] hover:text-[#9E2A2B]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* EMAILJS NOTIFICATIONS (ADMIN) */}
        {activeTab === 'notifications' && isAdmin && (
          <div className="space-y-8">
            <div>
              <h1 className="font-display text-3xl font-semibold text-[#2C1E16]">
                EmailJS Notification Logs
              </h1>
              <p className="mt-1 text-sm text-[#6E5A4C]">
                Every order and reservation event records its outbound EmailJS payload strictly
                after the database commit succeeds.
                {summary?.integrationStatus.emailJsConfigured
                  ? ' Live EmailJS delivery is active.'
                  : ' Add EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, and EMAILJS_PUBLIC_KEY in environment secrets to send live emails.'}
              </p>
            </div>

            <form
              onSubmit={handleSendTestEmail}
              className="flex flex-wrap items-end gap-3 rounded-lg border border-[#E6DDD0] bg-white p-5"
            >
              <div className="min-w-[200px] flex-1">
                <label className="mb-1 block text-xs font-medium text-[#6E5A4C]">
                  Test recipient name
                </label>
                <input
                  type="text"
                  required
                  value={testName}
                  onChange={(e) => setTestName(e.target.value)}
                  className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 text-sm"
                />
              </div>
              <div className="min-w-[220px] flex-1">
                <label className="mb-1 block text-xs font-medium text-[#6E5A4C]">
                  Test recipient email
                </label>
                <input
                  type="email"
                  required
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="cursor-pointer rounded-md bg-[#C86026] px-4 py-2 text-sm font-medium text-white hover:bg-[#AD4F1C]"
              >
                Send Test Notification
              </button>
            </form>

            <div className="overflow-x-auto rounded-lg border border-[#E6DDD0] bg-white">
              <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                <thead className="border-b border-[#E6DDD0] bg-[#FAF8F4] text-xs font-medium text-[#6E5A4C]">
                  <tr>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Recipient</th>
                    <th className="px-4 py-3">Event</th>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6DDD0]">
                  {notifications.map((n) => (
                    <tr key={n.id}>
                      <td className="px-4 py-3 font-mono text-xs text-[#2C1E16]">
                        {n.referenceCode}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium text-[#2C1E16]">{n.recipientName}</div>
                        <div className="text-[#8F7C6E]">{n.recipientEmail}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#6E5A4C]">{n.eventType}</td>
                      <td className="px-4 py-3 text-xs text-[#4A372B]">{n.subject}</td>
                      <td className="px-4 py-3 text-xs font-medium capitalize text-[#2C1E16]">
                        {n.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* USERS (ADMIN) */}
        {activeTab === 'users' && isAdmin && (
          <div className="space-y-8">
            <h1 className="font-display text-3xl font-semibold text-[#2C1E16]">User Accounts</h1>
            <form
              onSubmit={handleCreateUser}
              className="grid grid-cols-1 gap-3 rounded-lg border border-[#E6DDD0] bg-white p-6 md:grid-cols-5"
            >
              <input
                type="text"
                required
                placeholder="Full name"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                className="rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 text-sm"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                className="rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                placeholder="Password (6+ chars)"
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                className="rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 text-sm"
              />
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                className="rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2 text-sm"
              >
                <option value="staff">Staff</option>
                <option value="customer">Customer</option>
                <option value="admin">Admin</option>
              </select>
              <button
                type="submit"
                className="cursor-pointer rounded-md bg-[#C86026] px-4 py-2 text-sm font-medium text-white hover:bg-[#AD4F1C]"
              >
                Create User
              </button>
            </form>

            <div className="overflow-x-auto rounded-lg border border-[#E6DDD0] bg-white">
              <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                <thead className="border-b border-[#E6DDD0] bg-[#FAF8F4] text-xs font-medium text-[#6E5A4C]">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6DDD0]">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium text-[#2C1E16]">{u.fullName}</td>
                      <td className="px-4 py-3 text-xs text-[#6E5A4C]">{u.email}</td>
                      <td className="px-4 py-3 text-xs font-medium capitalize text-[#2C1E16]">
                        {u.role}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#4A372B]">
                        {u.isActive ? 'Active' : 'Inactive'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SCHEMA & API DOCS */}
        {activeTab === 'docs' && <SchemaDocsPanel />}
      </main>
    </div>
  );
}
