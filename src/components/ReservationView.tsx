import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, CheckCircle2, Clock, Users } from 'lucide-react';
import {
  ORDER_TIME_SLOTS,
  type NotificationRecord,
  type ReservationRecord,
  type RestaurantTable,
  type UserProfile,
} from '../lib/domain';
import { api } from '../lib/api';

interface ReservationViewProps {
  user: UserProfile | null;
  onReservationCreated: (
    reservation: ReservationRecord,
    notification: NotificationRecord,
  ) => void;
}

type AvailableTableRow = RestaurantTable & { available: boolean; reason: string };

export function ReservationView({ user, onReservationCreated }: ReservationViewProps) {
  const defaultDate = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(defaultDate);
  const [timeSlot, setTimeSlot] = useState<string>('18:30');
  const [partySize, setPartySize] = useState<number>(2);
  const [availability, setAvailability] = useState<AvailableTableRow[]>([]);
  const [loadingTables, setLoadingTables] = useState(false);
  const [selectedTableId, setSelectedTableId] = useState<number | null>(null);

  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [occasionNotes, setOccasionNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<{
    reservation: ReservationRecord;
    notification: NotificationRecord;
  } | null>(null);

  useEffect(() => {
    if (user) {
      setGuestName((prev) => prev || user.fullName);
      setGuestEmail((prev) => prev || user.email);
      setGuestPhone((prev) => prev || user.phone);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    setLoadingTables(true);
    setError('');
    api
      .getTableAvailability(date, timeSlot, partySize)
      .then((res) => {
        if (!active) return;
        setAvailability(res.tables);
        setSelectedTableId((current) => {
          const stillValid = res.tables.find((t) => t.id === current && t.available);
          if (stillValid) return current;
          const firstOpen = res.tables.find((t) => t.available);
          return firstOpen ? firstOpen.id : null;
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to check table availability.');
      })
      .finally(() => {
        if (active) setLoadingTables(false);
      });
    return () => {
      active = false;
    };
  }, [date, timeSlot, partySize]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedTableId) {
      setError('Select an available table for your chosen date and guest count.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.createReservation({
        tableId: selectedTableId,
        guestName: guestName.trim(),
        guestEmail: guestEmail.trim(),
        guestPhone: guestPhone.trim(),
        reservationDate: date,
        timeSlot,
        partySize,
        occasionNotes: occasionNotes.trim(),
      });
      setConfirmed(result);
      onReservationCreated(result.reservation, result.notification);
      setOccasionNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit reservation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-[1240px] px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs font-medium tracking-wide text-[#C86026]">Table Reservations</p>
        <h1 className="font-display mt-2 text-3xl font-semibold text-[#2C1E16] sm:text-4xl">
          Reserve your table with live availability
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#6E5A4C] sm:text-base">
          Choose your preferred date, seating window, and party size. Approved reservations
          automatically block overlapping 90-minute bookings on the same table.
        </p>
      </div>

      {confirmed && (
        <div className="mt-8 rounded-lg border border-[#C9DEC9] bg-[#F3F8F3] p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#2D6A4F]" />
              <div>
                <p className="font-display text-lg font-semibold text-[#2C1E16]">
                  Reservation request submitted ({confirmed.reservation.reservationCode})
                </p>
                <p className="mt-1 text-sm text-[#4A372B]">
                  {confirmed.reservation.reservationDate} at {confirmed.reservation.timeSlot} for{' '}
                  {confirmed.reservation.partySize} guests · Status: Pending approval
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setConfirmed(null)}
              className="cursor-pointer self-start rounded-md border border-[#C9DEC9] bg-white px-4 py-2 text-xs font-medium text-[#2C1E16] hover:bg-[#FAF8F4]"
            >
              Book another table
            </button>
          </div>
        </div>
      )}

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left: Schedule picker & live table grid */}
        <div className="space-y-8 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="reserve-date"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#6E5A4C]"
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                Date
              </label>
              <input
                id="reserve-date"
                type="date"
                min={defaultDate}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-md border border-[#E6DDD0] bg-white px-3 py-2.5 text-sm text-[#2C1E16] focus:border-[#C86026] focus:outline-none focus:ring-2 focus:ring-[#C86026]/20"
              />
            </div>

            <div>
              <label
                htmlFor="reserve-time"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#6E5A4C]"
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Seating window
              </label>
              <select
                id="reserve-time"
                value={timeSlot}
                onChange={(e) => setTimeSlot(e.target.value)}
                className="w-full rounded-md border border-[#E6DDD0] bg-white px-3 py-2.5 text-sm text-[#2C1E16] focus:border-[#C86026] focus:outline-none focus:ring-2 focus:ring-[#C86026]/20"
              >
                {ORDER_TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot} (90 min)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="reserve-guests"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#6E5A4C]"
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                Guests
              </label>
              <select
                id="reserve-guests"
                value={partySize}
                onChange={(e) => setPartySize(Number(e.target.value))}
                className="w-full rounded-md border border-[#E6DDD0] bg-white px-3 py-2.5 text-sm text-[#2C1E16] focus:border-[#C86026] focus:outline-none focus:ring-2 focus:ring-[#C86026]/20"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((count) => (
                  <option key={count} value={count}>
                    {count} {count === 1 ? 'guest' : 'guests'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-4 flex items-center justify-between border-b border-[#E6DDD0] pb-2">
              <h2 className="font-display text-xl font-semibold text-[#2C1E16]">
                Select a table
              </h2>
              <span className="text-xs text-[#8F7C6E] tabular-nums">
                {availability.filter((t) => t.available).length} of {availability.length} open
              </span>
            </div>

            {loadingTables ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-24 animate-pulse rounded-lg border border-[#E6DDD0] bg-[#F2ECE2]/60"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {availability.map((table) => {
                  const selected = selectedTableId === table.id && table.available;
                  return (
                    <button
                      key={table.id}
                      type="button"
                      disabled={!table.available}
                      onClick={() => setSelectedTableId(table.id)}
                      className={`flex flex-col items-start rounded-lg border p-4 text-left transition-colors duration-150 ${
                        selected
                          ? 'cursor-pointer border-[#C86026] bg-[#FBF0E8]'
                          : table.available
                            ? 'cursor-pointer border-[#E6DDD0] bg-white hover:border-[#C86026]/60'
                            : 'cursor-not-allowed border-[#E6DDD0] bg-[#F2ECE2]/55 opacity-70'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="font-mono text-sm font-semibold text-[#2C1E16]">
                          {table.tableCode}
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            table.available ? 'text-[#2D6A4F]' : 'text-[#9E2A2B]'
                          }`}
                        >
                          {table.reason}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-[#4A372B]">
                        {table.zone} · Seats {table.capacity}
                      </p>
                      <p className="mt-0.5 text-xs text-[#8F7C6E]">{table.notes}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Guest details form */}
        <form
          onSubmit={handleSubmit}
          className="h-fit space-y-4 rounded-lg border border-[#E6DDD0] bg-white p-6 lg:col-span-5"
        >
          <h2 className="font-display text-xl font-semibold text-[#2C1E16]">Guest details</h2>
          <p className="text-xs text-[#8F7C6E]">
            {selectedTableId
              ? `Booking table ${availability.find((t) => t.id === selectedTableId)?.tableCode ?? ''} on ${date} at ${timeSlot}`
              : 'Select an available table on the left to continue.'}
          </p>

          <div className="space-y-3.5 pt-2">
            <div>
              <label htmlFor="res-name" className="mb-1 block text-xs font-medium text-[#6E5A4C]">
                Full name
              </label>
              <input
                id="res-name"
                type="text"
                required
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Elena Ramos"
                className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2.5 text-sm text-[#2C1E16] focus:border-[#C86026] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C86026]/20"
              />
            </div>

            <div>
              <label htmlFor="res-email" className="mb-1 block text-xs font-medium text-[#6E5A4C]">
                Email address
              </label>
              <input
                id="res-email"
                type="email"
                required
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                placeholder="elena@example.com"
                className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2.5 text-sm text-[#2C1E16] focus:border-[#C86026] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C86026]/20"
              />
            </div>

            <div>
              <label htmlFor="res-phone" className="mb-1 block text-xs font-medium text-[#6E5A4C]">
                Phone number
              </label>
              <input
                id="res-phone"
                type="tel"
                required
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                placeholder="0917-555-0201"
                className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2.5 text-sm text-[#2C1E16] focus:border-[#C86026] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C86026]/20"
              />
            </div>

            <div>
              <label htmlFor="res-notes" className="mb-1 block text-xs font-medium text-[#6E5A4C]">
                Occasion or seating notes (optional)
              </label>
              <textarea
                id="res-notes"
                rows={3}
                value={occasionNotes}
                onChange={(e) => setOccasionNotes(e.target.value)}
                placeholder="Anniversary, high chair request, dietary needs"
                className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2.5 text-sm text-[#2C1E16] focus:border-[#C86026] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C86026]/20"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-md bg-[#FBEAEA] px-3 py-2 text-xs text-[#9E2A2B]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !selectedTableId}
            className="w-full cursor-pointer rounded-md bg-[#C86026] px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-[#AD4F1C] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Submitting request…' : 'Request Reservation'}
          </button>
        </form>
      </div>
    </section>
  );
}
