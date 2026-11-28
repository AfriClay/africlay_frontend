// The public key makes Clerk available; an explicit false remains a rollback switch.
export const clerkEnabled = Boolean(process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim())
  && process.env.EXPO_PUBLIC_CLERK_AUTH_ENABLED !== 'false';
