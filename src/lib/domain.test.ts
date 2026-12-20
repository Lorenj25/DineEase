import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOrderTotals,
  canTransitionOrderStatus,
  canTransitionReservationStatus,
  defaultPaymentMethodForOrderType,
  findConflictingReservation,
  formatPHP,
  generateReferenceCode,
  hasTimeOverlap,
  isPaymentMethodValidForOrderType,
  isValidImageUrl,
  maskEmail,
  type ReservationRecord,
} from './domain';

test('manual cash payment methods align strictly with order type', () => {
  assert.equal(defaultPaymentMethodForOrderType('dine_in'), 'cash_on_dine_in');
  assert.equal(defaultPaymentMethodForOrderType('takeout'), 'cash_on_pickup');
  assert.equal(isPaymentMethodValidForOrderType('dine_in', 'cash_on_dine_in'), true);
  assert.equal(isPaymentMethodValidForOrderType('dine_in', 'cash_on_pickup'), false);
  assert.equal(isPaymentMethodValidForOrderType('takeout', 'cash_on_pickup'), true);
  assert.equal(isPaymentMethodValidForOrderType('takeout', 'cash_on_dine_in'), false);
});

test('calculateOrderTotals computes dine-in service fee accurately', () => {
  const totals = calculateOrderTotals(
    [
      { unitPrice: 485, quantity: 2 },
      { unitPrice: 165, quantity: 1 },
    ],
    'dine_in',
  );
  assert.equal(totals.subtotal, 1135);
  assert.equal(totals.serviceFee, 56.75);
  assert.equal(totals.totalAmount, 1191.75);
});

test('calculateOrderTotals waives service fee for takeout orders', () => {
  const totals = calculateOrderTotals([{ unitPrice: 540, quantity: 1 }], 'takeout');
  assert.equal(totals.subtotal, 540);
  assert.equal(totals.serviceFee, 0);
  assert.equal(totals.totalAmount, 540);
});

test('hasTimeOverlap detects overlapping and adjacent reservation windows', () => {
  assert.equal(hasTimeOverlap('18:30', 90, '19:00', 90), true);
  assert.equal(hasTimeOverlap('18:30', 90, '20:00', 90), false);
  assert.equal(hasTimeOverlap('12:30', 90, '11:00', 90), false);
});

test('findConflictingReservation blocks only approved overlapping bookings on same table and date', () => {
  const existing: ReservationRecord[] = [
    {
      id: 1,
      reservationCode: 'RSV-20261220-0001',
      customerId: null,
      tableId: 3,
      guestName: 'Maria Cruz',
      guestEmail: 'maria@example.com',
      guestPhone: '09171234567',
      reservationDate: '2026-12-21',
      timeSlot: '18:30',
      durationMinutes: 90,
      partySize: 4,
      status: 'approved',
      occasionNotes: '',
      createdAt: '2026-12-20T00:00:00.000Z',
      updatedAt: '2026-12-20T00:00:00.000Z',
    },
    {
      id: 2,
      reservationCode: 'RSV-20261220-0002',
      customerId: null,
      tableId: 4,
      guestName: 'Jose Reyes',
      guestEmail: 'jose@example.com',
      guestPhone: '09179876543',
      reservationDate: '2026-12-21',
      timeSlot: '18:30',
      durationMinutes: 90,
      partySize: 4,
      status: 'pending',
      occasionNotes: '',
      createdAt: '2026-12-20T00:00:00.000Z',
      updatedAt: '2026-12-20T00:00:00.000Z',
    },
  ];

  // Overlap on approved table 3
  assert.ok(
    findConflictingReservation(existing, {
      tableId: 3,
      reservationDate: '2026-12-21',
      timeSlot: '19:00',
      durationMinutes: 90,
    }),
  );

  // Back-to-back slot after 90 min on table 3 is allowed
  assert.equal(
    findConflictingReservation(existing, {
      tableId: 3,
      reservationDate: '2026-12-21',
      timeSlot: '20:00',
      durationMinutes: 90,
    }),
    undefined,
  );

  // Pending reservation on table 4 does not block table 4
  assert.equal(
    findConflictingReservation(existing, {
      tableId: 4,
      reservationDate: '2026-12-21',
      timeSlot: '18:30',
      durationMinutes: 90,
    }),
    undefined,
  );
});

test('order and reservation status machines prevent invalid backward jumps', () => {
  assert.equal(canTransitionOrderStatus('pending', 'preparing'), true);
  assert.equal(canTransitionOrderStatus('completed', 'pending'), false);
  assert.equal(canTransitionOrderStatus('cancelled', 'ready'), false);
  assert.equal(canTransitionReservationStatus('pending', 'approved'), true);
  assert.equal(canTransitionReservationStatus('rejected', 'approved'), false);
});

test('isValidImageUrl allows safe image URLs and rejects javascript or svg data URIs', () => {
  assert.equal(isValidImageUrl('/src/assets/images/dish_signature_adobo_123.jpg'), true);
  assert.equal(isValidImageUrl('https://example.com/food.jpg'), true);
  assert.equal(isValidImageUrl('javascript:alert(1)'), false);
  assert.equal(isValidImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
});

test('formatting and reference code helpers produce stable outputs', () => {
  assert.equal(generateReferenceCode('ORD', '2026-12-20T05:00:00Z', 7), 'ORD-20261220-0007');
  assert.match(formatPHP(485), /485\.00/);
  assert.equal(maskEmail('loren@carsu.edu.ph'), 'lo***@carsu.edu.ph');
});
