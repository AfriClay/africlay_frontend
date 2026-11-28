# Clerk sign-in rollout

Clerk verifies identity. Django remains the source of truth for account IDs, orders, wallets, seller stores, rider approvals, and staff roles. The existing password/OTP flow stays available while users connect their accounts.

## Configure

1. In Clerk, enable email sign-in and any desired social connection (Google requires its production OAuth setup). Enable the Native API for the Expo app.
2. On Render, set `CLERK_SECRET_KEY`, `CLERK_JWT_ISSUER` (the Clerk instance issuer/Frontend API URL), and `CLERK_AUTHORIZED_PARTIES` (comma-separated exact web origins allowed to obtain session tokens). Never add the secret key to Expo or Vercel.
3. Deploy the backend first and apply migration `authapp.0016_user_clerk_user_id`. Confirm `/api/auth/clerk/exchange/` is present. Keep the frontend feature flag off at this point.
4. On Vercel, set `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` for the frontend Production environment and redeploy. A nonempty publishable key shows Clerk sign-in and registration. `EXPO_PUBLIC_CLERK_AUTH_ENABLED=false` is an optional rollback switch; remove it or set it to `true` to use Clerk. These are build-time values. The publishable key is public; the secret key is not.
   The web build also accepts the existing `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` Vercel variable as a temporary alias. It clears Metro's transform cache so a newly configured public key is embedded in the deployed JavaScript. The Expo-prefixed name takes precedence when both are present.
5. For native Android/iOS builds, rebuild after adding the Clerk Expo config plugin so the hosted sign-in callback reaches the app.

## Accounts

- New Clerk users choose buyer, seller, or both and accept the matching AfriClay policies before Django creates a local account.
- An existing AfriClay email is never automatically mapped by email. The user signs in once with the existing AfriClay password while the Clerk session is active; the server then links the exact verified email to that Django account. This preserves the existing user ID and permissions.
- Clerk-created accounts can set a separate payment confirmation password in Profile. This is required for the existing M-Pesa payout destination change flow. Existing accounts retain their current password.
- Staff and superadmin rights continue to come only from Django. Clerk metadata cannot assign operations access.
- Clerk sign-in returns a Django token pair for the current API contract. The frontend signs out of both sessions together. Verify Render configuration before adding the Vercel publishable key. Test sign-in, refresh, logout, payment confirmation password, and account linking in production.

## Rollback

Set `EXPO_PUBLIC_CLERK_AUTH_ENABLED=false` and redeploy the frontend. The legacy login remains available; the nullable `clerk_user_id` field does not remove any existing accounts.
