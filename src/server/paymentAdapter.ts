import crypto from 'node:crypto';
import { SUBSCRIPTION_PLANS } from '../shared/plans.ts';
import type { PlanId } from '../shared/types.ts';

export interface CheckoutSessionResult {
  configured: boolean;
  provider: string;
  checkoutUrl?: string;
  message: string;
}

export interface PaymentProviderAdapter {
  readonly name: string;
  isConfigured(): boolean;
  createCheckoutSession(params: {
    planId: PlanId;
    billingCycle: 'monthly' | 'yearly';
    userEmail: string;
    userId: string;
    successUrl: string;
    cancelUrl: string;
  }): Promise<CheckoutSessionResult>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean;
}

export class StripePaymentAdapter implements PaymentProviderAdapter {
  readonly name = 'stripe';

  isConfigured(): boolean {
    return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY.trim().length > 10);
  }

  async createCheckoutSession(params: {
    planId: PlanId;
    billingCycle: 'monthly' | 'yearly';
    userEmail: string;
    userId: string;
    successUrl: string;
    cancelUrl: string;
  }): Promise<CheckoutSessionResult> {
    if (!this.isConfigured()) {
      return {
        configured: false,
        provider: this.name,
        message:
          'Stripe billing is not yet configured on this server. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in your environment secrets to enable live card checkout.',
      };
    }

    const plan = SUBSCRIPTION_PLANS.find((p) => p.id === params.planId);
    if (!plan || plan.monthlyPriceUsd === null) {
      throw new Error('Selected plan requires custom enterprise onboarding.');
    }

    const unitAmount =
      params.billingCycle === 'yearly'
        ? (plan.yearlyPriceUsd ?? 0) * 100
        : (plan.monthlyPriceUsd ?? 0) * 100;

    if (unitAmount <= 0) {
      throw new Error('Free tier does not require checkout.');
    }

    const body = new URLSearchParams({
      mode: 'subscription',
      customer_email: params.userEmail,
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      'metadata[userId]': params.userId,
      'metadata[planId]': params.planId,
      'metadata[billingCycle]': params.billingCycle,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][unit_amount]': String(unitAmount),
      'line_items[0][price_data][recurring][interval]': params.billingCycle === 'yearly' ? 'year' : 'month',
      'line_items[0][price_data][product_data][name]': `CineGen AI ${plan.name} Plan`,
    });

    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    const json = (await res.json()) as { url?: string; error?: { message?: string } };
    if (!res.ok || !json.url) {
      throw new Error(json.error?.message || 'Failed to create Stripe checkout session.');
    }

    return {
      configured: true,
      provider: this.name,
      checkoutUrl: json.url,
      message: 'Checkout session created.',
    };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret || !signatureHeader) return false;
    const parts = Object.fromEntries(signatureHeader.split(',').map((kv) => kv.split('=')));
    const timestamp = parts.t;
    const sig = parts.v1;
    if (!timestamp || !sig) return false;
    const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  }
}

export const paymentAdapter = new StripePaymentAdapter();
