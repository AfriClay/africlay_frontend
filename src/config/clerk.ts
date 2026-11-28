// The publishable key is public. Pin the production instance to our own web domain
// so a missing or stale Vercel build variable cannot select a development instance.
const productionWebKey = 'pk_live_Y2xlcmsuYWZyaWNsYXltYXJrZXQuY29tJA';
const hostname = typeof document === 'undefined' ? '' : document.location.hostname.toLowerCase();
const isProductionWeb = hostname === 'www.africlaymarket.com' || hostname === 'africlaymarket.com';

export const clerkPublishableKey = isProductionWeb
  ? productionWebKey
  : process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim();

// An explicit false remains a rollback switch.
export const clerkEnabled = Boolean(clerkPublishableKey)
  && process.env.EXPO_PUBLIC_CLERK_AUTH_ENABLED !== 'false';
