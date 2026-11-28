import React from 'react';
import { SignIn, SignUp } from '@clerk/expo/web';

export const ClerkAuthPanel = ({ mode }: { mode: 'signIn' | 'signUp' }) =>
  mode === 'signUp' ? <SignUp routing="hash" /> : <SignIn routing="hash" />;
