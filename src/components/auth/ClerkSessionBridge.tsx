import { useEffect } from 'react';
import { useAuth, useClerk } from '@clerk/expo';
import { clerkSession } from '../../services/clerkSession';
import { tokenManager } from '../../services/api';
import { useAuth as useAppAuth } from '../../hooks/useAuth';

export const ClerkSessionBridge = () => {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const clerk = useClerk();
  const appAuth = useAppAuth();
  useEffect(() => clerkSession.configure(() => getToken(), () => clerk.signOut()), [getToken, clerk]);
  useEffect(() => {
    if (!isLoaded || isSignedIn) return;
    void tokenManager.getSessionSource().then(source => {
      if (source === 'clerk') void appAuth.logout();
    });
  }, [isLoaded, isSignedIn, appAuth.logout]);
  return null;
};
