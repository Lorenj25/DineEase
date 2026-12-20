import type { OrderType, PaymentMethod, PaymentStatus } from '../src/lib/domain.ts';

export type PaymentProviderId = 'manual' | 'paymongo';

export interface PaymentPreparationInput {
  orderNumber: string;
  orderType: OrderType;
  amount: number;
  method: PaymentMethod;
}

export interface PaymentPreparationResult {
  provider: PaymentProviderId;
  providerReference: string;
  status: PaymentStatus;
}

/**
 * Modular payment provider interface.
 * Manual cash payments run through ManualCashPaymentAdapter today.
 * When PayMongo access is available again, add a PayMongoPaymentAdapter
 * implementing this same contract without changing checkout or DB storage.
 */
export interface PaymentProviderAdapter {
  readonly provider: PaymentProviderId;
  preparePayment(input: PaymentPreparationInput): Promise<PaymentPreparationResult>;
}

class ManualCashPaymentAdapter implements PaymentProviderAdapter {
  readonly provider = 'manual' as const;

  async preparePayment(input: PaymentPreparationInput): Promise<PaymentPreparationResult> {
    const tag = input.method === 'cash_on_dine_in' ? 'DINEIN' : 'PICKUP';
    const seq = input.orderNumber.split('-').pop() || '0000';
    return {
      provider: this.provider,
      providerReference: `CASH-${tag}-${seq}`,
      status: 'unpaid',
    };
  }
}

export const activePaymentAdapter: PaymentProviderAdapter = new ManualCashPaymentAdapter();

/**
 * PAYMONGO_SECRET_KEY is intentionally optional while PayMongo is paused.
 * Returns false whenever no real server-side key is configured (no fake keys).
 */
export function isPayMongoConfigured(): boolean {
  return Boolean(process.env['PAYMONGO_SECRET_KEY']?.trim());
}
