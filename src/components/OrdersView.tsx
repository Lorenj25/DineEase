import { useEffect, useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import {
  formatPHP,
  ORDER_STATUS_LABELS,
  RESERVATION_STATUS_LABELS,
  type OrderRecord,
  type OrderStatus,
  type ReservationRecord,
  type RestaurantTable,
  type UserProfile,
} from '../lib/domain';
import { api } from '../lib/api';

interface OrdersViewProps {
  user: UserProfile | null;
  tables: RestaurantTable[];
  recentOrder: OrderRecord | null;
  onGoToAuth: () => void;
}

const PROGRESS_STEPS: OrderStatus[] = ['pending', 'preparing', 'ready', 'completed'];

export function OrdersView({ user, tables, recentOrder, onGoToAuth }: OrdersViewProps) {
  const [lookupInput, setLookupInput] = useState(recentOrder?.orderNumber || '');
  const [lookupResult, setLookupResult] = useState<
    (OrderRecord & { maskedEmail?: string }) | null
  >(recentOrder);
  const [lookupError, setLookupError] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState('');

  useEffect(() => {
    if (recentOrder) {
      setLookupInput(recentOrder.orderNumber);
      setLookupResult(recentOrder);
    }
  }, [recentOrder]);

  const loadAccountHistory = () => {
    if (!user) return;
    setLoadingHistory(true);
    setHistoryError('');
    Promise.all([api.getOrders(), api.getReservations()])
      .then(([ordersRes, resRes]) => {
        setOrders(ordersRes.orders);
        setReservations(resRes.reservations);
      })
      .catch((err) => {
        setHistoryError(err instanceof Error ? err.message : 'Unable to load order history.');
      })
      .finally(() => setLoadingHistory(false));
  };

  useEffect(() => {
    loadAccountHistory();
  }, [user]);

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    if (!lookupInput.trim()) return;
    setLookupLoading(true);
    setLookupError('');
    try {
      const res = await api.lookupOrder(lookupInput.trim());
      setLookupResult(res.order);
    } catch (err) {
      setLookupResult(null);
      setLookupError(err instanceof Error ? err.message : 'Order not found.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCancelReservation = async (id: number) => {
    try {
      await api.updateReservationStatus(id, 'cancelled');
      loadAccountHistory();
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Could not cancel reservation.');
    }
  };

  const tableLabel = (tableId: number | null) => {
    if (!tableId) return 'Takeout';
    const found = tables.find((t) => t.id === tableId);
    return found ? `${found.tableCode} (${found.zone})` : `Table #${tableId}`;
  };

  const renderProgress = (status: OrderStatus) => {
    if (status === 'cancelled') {
      return <p className="text-xs font-medium text-[#9E2A2B]">Cancelled</p>;
    }
    const idx = PROGRESS_STEPS.indexOf(status);
    return (
      <div className="mt-4 grid grid-cols-4 gap-2">
        {PROGRESS_STEPS.map((step, stepIndex) => {
          const done = stepIndex <= idx;
          return (
            <div key={step} className="space-y-1.5">
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  done ? 'bg-[#C86026]' : 'bg-[#E6DDD0]'
                }`}
              />
              <p
                className={`text-xs ${
                  done ? 'font-medium text-[#2C1E16]' : 'text-[#8F7C6E]'
                }`}
              >
                {ORDER_STATUS_LABELS[step]}
              </p>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <section className="mx-auto max-w-[1240px] px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs font-medium tracking-wide text-[#C86026]">Orders & Reservations</p>
        <h1 className="font-display mt-2 text-3xl font-semibold text-[#2C1E16] sm:text-4xl">
          Track live kitchen status
        </h1>
        <p className="mt-3 text-sm text-[#6E5A4C]">
          Enter any order reference number to check preparation progress, or sign in to review your
          full order and reservation history.
        </p>
      </div>

      {/* Public lookup bar */}
      <form onSubmit={handleLookup} className="mt-8 flex max-w-xl flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8F7C6E]"
            aria-hidden="true"
          />
          <label htmlFor="order-lookup" className="sr-only">
            Order number
          </label>
          <input
            id="order-lookup"
            type="text"
            value={lookupInput}
            onChange={(e) => setLookupInput(e.target.value)}
            placeholder="e.g. ORD-20261220-0005"
            className="w-full rounded-md border border-[#E6DDD0] bg-white py-2.5 pr-3 pl-10 font-mono text-sm text-[#2C1E16] focus:border-[#C86026] focus:outline-none focus:ring-2 focus:ring-[#C86026]/20"
          />
        </div>
        <button
          type="submit"
          disabled={lookupLoading}
          className="cursor-pointer whitespace-nowrap rounded-md bg-[#2C1E16] px-5 py-2.5 text-sm font-medium text-[#FAF8F4] transition-colors hover:bg-[#4A372B] disabled:opacity-60"
        >
          {lookupLoading ? 'Checking…' : 'Track Order'}
        </button>
      </form>

      {lookupError && (
        <p role="alert" className="mt-3 max-w-xl rounded-md bg-[#FBEAEA] px-3 py-2 text-xs text-[#9E2A2B]">
          {lookupError}
        </p>
      )}

      {lookupResult && (
        <div className="mt-6 rounded-lg border border-[#E6DDD0] bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6DDD0] pb-4">
            <div>
              <p className="font-mono text-base font-semibold text-[#2C1E16]">
                {lookupResult.orderNumber}
              </p>
              <p className="mt-1 text-xs text-[#8F7C6E]">
                {lookupResult.customerName} · {tableLabel(lookupResult.tableId)} ·{' '}
                {ORDER_STATUS_LABELS[lookupResult.status]}
              </p>
            </div>
            <p className="font-mono text-lg font-semibold tabular-nums text-[#2C1E16]">
              {formatPHP(lookupResult.totalAmount)}
            </p>
          </div>
          {renderProgress(lookupResult.status)}
          <div className="mt-5 divide-y divide-[#E6DDD0]/70 text-sm">
            {lookupResult.items.map((item) => (
              <div key={item.id} className="flex justify-between py-2">
                <span className="text-[#4A372B]">
                  <span className="font-mono text-xs text-[#8F7C6E]">{item.quantity}x</span>{' '}
                  {item.itemName}
                </span>
                <span className="font-mono tabular-nums text-[#2C1E16]">
                  {formatPHP(item.lineTotal)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Authenticated account history */}
      <div className="mt-12 border-t border-[#E6DDD0] pt-10">
        {!user ? (
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#2C1E16]">
                Personal order & reservation history
              </h2>
              <p className="mt-1 text-sm text-[#6E5A4C]">
                Sign in or create a customer account to view all past orders and manage bookings.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToAuth}
              className="cursor-pointer whitespace-nowrap rounded-md bg-[#C86026] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#AD4F1C]"
            >
              Sign In or Register
            </button>
          </div>
        ) : (
          <div className="space-y-10">
            {historyError && (
              <p role="alert" className="rounded-md bg-[#FBEAEA] px-3 py-2 text-xs text-[#9E2A2B]">
                {historyError}
              </p>
            )}

            <div>
              <h2 className="font-display text-2xl font-semibold text-[#2C1E16]">
                Your Orders ({orders.length})
              </h2>
              {loadingHistory ? (
                <p className="mt-3 text-sm text-[#8F7C6E]">Loading orders…</p>
              ) : orders.length === 0 ? (
                <p className="mt-3 text-sm text-[#6E5A4C]">
                  You have not placed any orders yet under {user.email}.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-lg border border-[#E6DDD0] bg-white">
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <thead className="border-b border-[#E6DDD0] bg-[#FAF8F4] text-xs font-medium text-[#6E5A4C]">
                      <tr>
                        <th className="px-4 py-3">Order</th>
                        <th className="px-4 py-3">Service</th>
                        <th className="px-4 py-3">Items</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6DDD0]">
                      {orders.map((order) => (
                        <tr key={order.id} className="hover:bg-[#FAF8F4]/70">
                          <td className="px-4 py-3 font-mono text-xs font-medium text-[#2C1E16]">
                            {order.orderNumber}
                          </td>
                          <td className="px-4 py-3 text-[#4A372B]">{tableLabel(order.tableId)}</td>
                          <td className="px-4 py-3 text-xs text-[#6E5A4C]">
                            {order.items.reduce((sum, i) => sum + i.quantity, 0)} dish(es)
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-[#2C1E16]">
                            {ORDER_STATUS_LABELS[order.status]}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-[#2C1E16]">
                            {formatPHP(order.totalAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h2 className="font-display text-2xl font-semibold text-[#2C1E16]">
                Your Reservations ({reservations.length})
              </h2>
              {reservations.length === 0 ? (
                <p className="mt-3 text-sm text-[#6E5A4C]">
                  You have no table reservations yet under {user.email}.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-lg border border-[#E6DDD0] bg-white">
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <thead className="border-b border-[#E6DDD0] bg-[#FAF8F4] text-xs font-medium text-[#6E5A4C]">
                      <tr>
                        <th className="px-4 py-3">Code</th>
                        <th className="px-4 py-3">Schedule</th>
                        <th className="px-4 py-3">Table</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6DDD0]">
                      {reservations.map((resv) => (
                        <tr key={resv.id} className="hover:bg-[#FAF8F4]/70">
                          <td className="px-4 py-3 font-mono text-xs font-medium text-[#2C1E16]">
                            {resv.reservationCode}
                          </td>
                          <td className="px-4 py-3 text-[#4A372B]">
                            {resv.reservationDate} · {resv.timeSlot} ({resv.partySize} guests)
                          </td>
                          <td className="px-4 py-3 text-[#4A372B]">{tableLabel(resv.tableId)}</td>
                          <td className="px-4 py-3 text-xs font-medium text-[#2C1E16]">
                            {RESERVATION_STATUS_LABELS[resv.status]}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {(resv.status === 'pending' || resv.status === 'approved') && (
                              <button
                                type="button"
                                onClick={() => handleCancelReservation(resv.id)}
                                className="cursor-pointer text-xs font-medium text-[#9E2A2B] hover:underline"
                              >
                                Cancel
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
