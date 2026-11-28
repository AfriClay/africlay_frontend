import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useHostedAuth } from '@clerk/expo/hosted-auth';
import { Button } from '../ui/Button';

export const ClerkAuthPanel = ({ mode }: { mode: 'signIn' | 'signUp' }) => {
  const { startHostedAuth } = useHostedAuth();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  return <View>
    {error ? <Text accessibilityRole="alert">{error}</Text> : null}
    <Button fullWidth loading={loading} onPress={async () => {
      setError(undefined); setLoading(true);
      try { await startHostedAuth({ mode: mode === 'signUp' ? 'sign-up' : 'sign-in' }); }
      catch { setError('Clerk sign-in could not be completed. Please retry.'); }
      finally { setLoading(false); }
    }}>{mode === 'signUp' ? 'Create account with Clerk' : 'Continue with Clerk'}</Button>
  </View>;
};
