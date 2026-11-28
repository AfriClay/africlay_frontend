let getSessionToken: (() => Promise<string | null>) | undefined;
let signOutSession: (() => Promise<void>) | undefined;

export const clerkSession = {
  configure(getToken: () => Promise<string | null>, signOut: () => Promise<void>) {
    getSessionToken = getToken;
    signOutSession = signOut;
    return () => { getSessionToken = undefined; signOutSession = undefined; };
  },
  async token() { return getSessionToken?.() ?? null; },
  async signOut() { await signOutSession?.(); },
};
