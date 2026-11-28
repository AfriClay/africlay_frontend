import React from 'react';
import { Platform } from 'react-native';
import { ClerkProvider } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { clerkPublishableKey } from '../../config/clerk';

export const ClerkBootstrap = ({ children }: { children: React.ReactNode }) => (
  <ClerkProvider publishableKey={clerkPublishableKey!}
    {...(Platform.OS === 'web' ? {} : { tokenCache })}>
    {children}
  </ClerkProvider>
);
