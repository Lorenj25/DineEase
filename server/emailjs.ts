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
