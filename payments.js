import { users } from './db.js';

export const CURRENCIES = {
  USD: { symbol: '$', amount: 29, label: '$29 / lifetime' },
  EUR: { symbol: '€', amount: 27, label: '€27 / lifetime' },
  GBP: { symbol: '£', amount: 23, label: '£23 / lifetime' },
};

export async function createCheckout(user, _currency = 'USD') {
  if (!process.env.STRIPE_SECRET_KEY) {
    users.markPaid(user.id);
    return '/?checkout=demo_success';
  }
  throw new Error('Configure Stripe SDK with STRIPE_SECRET_KEY for live checkout.');
}

export async function confirmSession(user, _sessionId) {
  return users.markPaid(user.id);
}

export function handleWebhook(_rawBody, _signature) {}
