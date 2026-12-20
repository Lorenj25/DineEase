import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Minus, Plus, Trash2, X } from 'lucide-react';
import {
  calculateOrderTotals,
  defaultPaymentMethodForOrderType,
  formatPHP,
  PAYMENT_METHOD_LABELS,
  type CartItem,
  type NotificationRecord,
  type OrderRecord,
  type OrderType,
  type PaymentMethod,
  type RestaurantTable,
  type UserProfile,
} from '../lib/domain';
import { api } from '../lib/api';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  tables: RestaurantTable[];
  user: UserProfile | null;
  onUpdateQty: (menuItemId: number, delta: number) => void;
  onRemoveItem: (menuItemId: number) => void;
  onClearCart: () => void;
  onOrderPlaced: (order: OrderRecord, notification: NotificationRecord) => void;
}

export function CartDrawer({
  open,
  onClose,
  items,
  tables,
  user,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOrderPlaced,
}: CartDrawerProps) {
  const [orderType, setOrderType] = useState<OrderType>('dine_in');
  const [tableId, setTableId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash_on_dine_in');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [specialNotes, setSpecialNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<{
    order: OrderRecord;
    notification: NotificationRecord;
  } | null>(null);

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.fullName);
      setCustomerEmail((prev) => prev || user.email);
      setCustomerPhone((prev) => prev || user.phone);
    }
  }, [user]);

  useEffect(() => {
    if (!open) {
      setError('');
    }
  }, [open]);

  if (!open) return null;

  const totals = calculateOrderTotals(
    items.map((entry) => ({ unitPrice: entry.menuItem.price, quantity: entry.quantity })),
    orderType,
  );

  const activeTables = tables.filter((t) => t.isActive);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (items.length === 0) {
      setError('Add at least one dish to your cart before placing an order.');
      return;
    }
    if (!customerName.trim() || !customerEmail.trim() || !customerPhone.trim()) {
      setError('Please enter your name, email address, and phone number.');
      return;
    }
    if (orderType === 'dine_in' && !tableId) {
      setError('Please select a dining table for dine-in service.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.createOrder({
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim(),
        orderType,
        tableId: orderType === 'dine_in' ? Number(tableId) : null,
        paymentMethod,
        specialNotes: specialNotes.trim(),
        items: items.map((entry) => ({
          menuItemId: entry.menuItem.id,
          quantity: entry.quantity,
        })),
      });
      setConfirmed(result);
      onOrderPlaced(result.order, result.notification);
      onClearCart();
      setSpecialNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit your order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setConfirmed(null);
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#2C1E16]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping cart and checkout"
    >
      <div className="absolute inset-0" onClick={handleClose} aria-hidden="true" />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-[#FAF8F4] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E6DDD0] px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#2C1E16]">Your Order</h2>
            <p className="text-xs text-[#8F7C6E]">
              {items.reduce((sum, i) => sum + i.quantity, 0)} item(s) selected
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close cart drawer"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-[#6E5A4C] transition-colors hover:bg-[#F2ECE2] hover:text-[#2C1E16]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {confirmed ? (
            <div className="space-y-5 py-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#2D6A4F]" />
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#2C1E16]">
                    Order received
                  </h3>
                  <p className="mt-1 text-sm text-[#6E5A4C]">
                    Your order has been queued with our kitchen and logged for email confirmation.
                  </p>
                </div>
              </div>

              <div className="divide-y divide-[#E6DDD0] border-y border-[#E6DDD0] py-1 text-sm">
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-[#6E5A4C]">Order number</span>
                  <span className="font-mono font-medium text-[#2C1E16]">
                    {confirmed.order.orderNumber}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-[#6E5A4C]">Service</span>
                  <span className="text-[#2C1E16]">
                    {confirmed.order.orderType === 'dine_in' ? 'Dine-In' : 'Takeout'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-[#6E5A4C]">Payment</span>
                  <span className="text-[#2C1E16]">
                    {confirmed.order.payment
                      ? `${PAYMENT_METHOD_LABELS[confirmed.order.payment.method]} · Unpaid`
                      : 'Pay in cash'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-[#6E5A4C]">Total due</span>
                  <span className="font-mono font-semibold tabular-nums text-[#2C1E16]">
                    {formatPHP(confirmed.order.totalAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-[#6E5A4C]">Email notification</span>
                  <span className="text-xs font-medium text-[#2D6A4F]">
                    {confirmed.notification.status === 'sent'
                      ? 'Sent via EmailJS'
                      : 'Recorded in notification log'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                className="w-full cursor-pointer rounded-md bg-[#2C1E16] px-4 py-3 text-sm font-medium text-[#FAF8F4] transition-colors hover:bg-[#4A372B]"
              >
                Continue browsing
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <p className="font-display text-lg font-medium text-[#2C1E16]">Your tray is empty</p>
              <p className="mt-2 max-w-[260px] text-sm text-[#6E5A4C]">
                Add dishes from the menu to start a dine-in or takeout order.
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="mt-6 cursor-pointer rounded-md bg-[#C86026] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#AD4F1C]"
              >
                Browse Menu
              </button>
            </div>
          ) : (
            <form id="cart-checkout-form" onSubmit={handleSubmit} className="space-y-6">
              {/* Items list */}
              <div className="divide-y divide-[#E6DDD0]">
                {items.map((entry) => (
                  <div key={entry.menuItem.id} className="flex items-start justify-between gap-4 py-3.5 first:pt-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#2C1E16]">
                        {entry.menuItem.name}
                      </p>
                      <p className="mt-0.5 font-mono text-xs tabular-nums text-[#8F7C6E]">
                        {formatPHP(entry.menuItem.price)} each
                      </p>
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(entry.menuItem.id, -1)}
                          aria-label={`Decrease quantity of ${entry.menuItem.name}`}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-[#E6DDD0] bg-white text-[#2C1E16] hover:bg-[#F2ECE2]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center font-mono text-xs font-medium tabular-nums">
                          {entry.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(entry.menuItem.id, 1)}
                          aria-label={`Increase quantity of ${entry.menuItem.name}`}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-[#E6DDD0] bg-white text-[#2C1E16] hover:bg-[#F2ECE2]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(entry.menuItem.id)}
                          aria-label={`Remove ${entry.menuItem.name}`}
                          className="ml-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#8F7C6E] hover:bg-[#F2ECE2] hover:text-[#9E2A2B]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="font-mono text-sm font-medium tabular-nums text-[#2C1E16]">
                      {formatPHP(entry.menuItem.price * entry.quantity)}
                    </p>
                  </div>
                ))}
              </div>

              {/* Service type */}
              <div className="space-y-2 border-t border-[#E6DDD0] pt-5">
                <p className="text-xs font-medium text-[#6E5A4C]">Service option</p>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#F2ECE2] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderType('dine_in');
                      setPaymentMethod(defaultPaymentMethodForOrderType('dine_in'));
                    }}
                    className={`cursor-pointer rounded-md py-2 text-xs font-medium transition-colors ${
                      orderType === 'dine_in'
                        ? 'bg-white text-[#2C1E16] shadow-xs'
                        : 'text-[#6E5A4C] hover:text-[#2C1E16]'
                    }`}
                  >
                    Dine-In (+5% service)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOrderType('takeout');
                      setPaymentMethod(defaultPaymentMethodForOrderType('takeout'));
                    }}
                    className={`cursor-pointer rounded-md py-2 text-xs font-medium transition-colors ${
                      orderType === 'takeout'
                        ? 'bg-white text-[#2C1E16] shadow-xs'
                        : 'text-[#6E5A4C] hover:text-[#2C1E16]'
                    }`}
                  >
                    Takeout
                  </button>
                </div>
              </div>

              {orderType === 'dine_in' && (
                <div>
                  <label htmlFor="cart-table" className="mb-1.5 block text-xs font-medium text-[#6E5A4C]">
                    Dining table
                  </label>
                  <select
                    id="cart-table"
                    value={tableId}
                    onChange={(e) => setTableId(e.target.value)}
                    required
                    className="w-full rounded-md border border-[#E6DDD0] bg-white px-3 py-2.5 text-sm text-[#2C1E16] focus:border-[#C86026] focus:outline-none focus:ring-2 focus:ring-[#C86026]/20"
                  >
                    <option value="">Choose a table</option>
                    {activeTables.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.tableCode} — {t.zone} ({t.capacity} seats)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Customer details */}
              <div className="space-y-3 border-t border-[#E6DDD0] pt-5">
                <p className="text-xs font-medium text-[#6E5A4C]">Contact details</p>
                <div>
                  <label htmlFor="cart-name" className="mb-1 block text-xs text-[#6E5A4C]">
                    Full name
                  </label>
                  <input
                    id="cart-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Maria Santos"
                    className="w-full rounded-md border border-[#E6DDD0] bg-white px-3 py-2 text-sm text-[#2C1E16] focus:border-[#C86026] focus:outline-none focus:ring-2 focus:ring-[#C86026]/20"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cart-email" className="mb-1 block text-xs text-[#6E5A4C]">
                      Email address
                    </label>
                    <input
                      id="cart-email"
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="maria@example.com"
                      className="w-full rounded-md border border-[#E6DDD0] bg-white px-3 py-2 text-sm text-[#2C1E16] focus:border-[#C86026] focus:outline-none focus:ring-2 focus:ring-[#C86026]/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="cart-phone" className="mb-1 block text-xs text-[#6E5A4C]">
                      Phone number
                    </label>
                    <input
                      id="cart-phone"
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="0917-555-0100"
                      className="w-full rounded-md border border-[#E6DDD0] bg-white px-3 py-2 text-sm text-[#2C1E16] focus:border-[#C86026] focus:outline-none focus:ring-2 focus:ring-[#C86026]/20"
                    />
                  </div>
                </div>
                <div className="rounded-md border border-[#E6DDD0] bg-[#F2ECE2]/60 px-3.5 py-2.5">
                  <p className="text-xs font-medium text-[#2C1E16]">
                    Payment method: {PAYMENT_METHOD_LABELS[paymentMethod]}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6E5A4C]">
                    Orders start as unpaid. Please pay in cash{' '}
                    {orderType === 'dine_in' ? 'at your table' : 'when picking up your order'}.
                  </p>
                </div>
                <div>
                  <label htmlFor="cart-notes" className="mb-1 block text-xs text-[#6E5A4C]">
                    Kitchen notes (optional)
                  </label>
                  <textarea
                    id="cart-notes"
                    rows={2}
                    value={specialNotes}
                    onChange={(e) => setSpecialNotes(e.target.value)}
                    placeholder="Allergies, spice preference, or utensils"
                    className="w-full rounded-md border border-[#E6DDD0] bg-white px-3 py-2 text-sm text-[#2C1E16] focus:border-[#C86026] focus:outline-none focus:ring-2 focus:ring-[#C86026]/20"
                  />
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-md bg-[#FBEAEA] px-3 py-2 text-xs text-[#9E2A2B]">
                  {error}
                </p>
              )}
            </form>
          )}
        </div>

        {!confirmed && items.length > 0 && (
          <div className="border-t border-[#E6DDD0] bg-white px-6 py-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#6E5A4C]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatPHP(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#6E5A4C]">
                <span>Service charge</span>
                <span className="font-mono tabular-nums">{formatPHP(totals.serviceFee)}</span>
              </div>
              <div className="flex justify-between border-t border-[#E6DDD0] pt-2 font-semibold text-[#2C1E16]">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatPHP(totals.totalAmount)}</span>
              </div>
            </div>
            <button
              type="submit"
              form="cart-checkout-form"
              disabled={submitting}
              className="mt-4 w-full cursor-pointer rounded-md bg-[#C86026] px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-[#AD4F1C] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Submitting order…' : `Place Order · ${formatPHP(totals.totalAmount)}`}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
