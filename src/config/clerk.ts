export const clerkEnabled = process.env.EXPO_PUBLIC_CLERK_AUTH_ENABLED === 'true'
  && Boolean(process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY);
