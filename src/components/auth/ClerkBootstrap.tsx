import React from 'react';
import { Platform } from 'react-native';
import { ClerkLoaded, ClerkLoading, ClerkProvider } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { PageSkeleton } from '../ui/PageSkeleton';

export const ClerkBootstrap = ({ children }: { children: React.ReactNode }) => (
  <ClerkProvider publishableKey={process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!}
    {...(Platform.OS === 'web' ? {} : { tokenCache })}>
    <ClerkLoading><PageSkeleton variant="marketplace" /></ClerkLoading>
    <ClerkLoaded>{children}</ClerkLoaded>
  </ClerkProvider>
);
