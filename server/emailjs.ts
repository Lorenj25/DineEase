import type { NotificationStatus } from '../src/lib/domain.ts';

export interface EmailDispatchInput {
  recipientEmail: string;
  recipientName: string;
  eventType: string;
  subject: string;
  referenceCode: string;
  messageBody: string;
  payloadSummary: Record<string, string | number | boolean>;
}

export interface EmailDispatchResult {
  provider: 'emailjs';
  status: NotificationStatus;
  errorMessage: string;
}

export function isEmailJsConfigured(): boolean {
  return Boolean(
    process.env['EMAILJS_SERVICE_ID'] &&
      process.env['EMAILJS_TEMPLATE_ID'] &&
      process.env['EMAILJS_PUBLIC_KEY'],
  );
}

export function isPayMongoConfigured(): boolean {
  return Boolean(process.env['PAYMONGO_SECRET_KEY']);
}

export async function dispatchEmailNotification(
  input: EmailDispatchInput,
): Promise<EmailDispatchResult> {
  const serviceId = process.env['EMAILJS_SERVICE_ID'];
  const templateId = process.env['EMAILJS_TEMPLATE_ID'];
  const publicKey = process.env['EMAILJS_PUBLIC_KEY'];
  const privateKey = process.env['EMAILJS_PRIVATE_KEY'];

  if (!serviceId || !templateId || !publicKey) {
    return {
      provider: 'emailjs',
      status: 'logged',
      errorMessage:
        'EmailJS environment keys are not configured yet. Notification payload saved in the audit log.',
    };
  }

  try {
    const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        service_id: serviceId,
        template_id: templateId,
        user_id: publicKey,
        ...(privateKey ? { accessToken: privateKey } : {}),
        template_params: {
          to_email: input.recipientEmail,
          to_name: input.recipientName,
          subject: input.subject,
          reference_code: input.referenceCode,
          event_type: input.eventType,
          message: input.messageBody,
          ...input.payloadSummary,
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      return {
        provider: 'emailjs',
        status: 'failed',
        errorMessage: errorText.slice(0, 240) || `EmailJS responded with HTTP ${response.status}`,
      };
    }

    return {
      provider: 'emailjs',
      status: 'sent',
      errorMessage: '',
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Network error calling EmailJS.';
    return {
      provider: 'emailjs',
      status: 'failed',
      errorMessage: message.slice(0, 240),
    };
  }
}

export async function createPayMongoTestReference(
  orderNumber: string,
  amountPHP: number,
  method: 'paymongo_gcash' | 'paymongo_card',
): Promise<{ reference: string; mode: 'live_test' | 'local_test' }> {
  const secretKey = process.env['PAYMONGO_SECRET_KEY'];
  if (!secretKey) {
    return {
      reference: `PM-TEST-${method === 'paymongo_gcash' ? 'GCASH' : 'CARD'}-${orderNumber}`,
      mode: 'local_test',
    };
  }

  try {
    const amountCentavos = Math.max(10000, Math.round(amountPHP * 100));
    const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;
    const response = await fetch('https://api.paymongo.com/v1/links', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        data: {
          attributes: {
            amount: amountCentavos,
            description: `DineEase Order ${orderNumber} (${method === 'paymongo_gcash' ? 'GCash' : 'Card'})`,
            remarks: `Order ${orderNumber}`,
          },
        },
      }),
    });

    if (!response.ok) {
      return {
        reference: `PM-TEST-${orderNumber}`,
        mode: 'local_test',
      };
    }

    const body = (await response.json()) as {
      data?: { id?: string; attributes?: { reference_number?: string } };
    };
    const ref = body.data?.attributes?.reference_number || body.data?.id || `PM-TEST-${orderNumber}`;
    return { reference: ref, mode: 'live_test' };
  } catch {
    return {
      reference: `PM-TEST-${orderNumber}`,
      mode: 'local_test',
    };
  }
}
