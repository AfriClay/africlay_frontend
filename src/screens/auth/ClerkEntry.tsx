import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAuth as useClerkAuth } from '@clerk/expo';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ClerkAuthPanel } from '../../components/auth/ClerkAuthPanel';
import { Button } from '../../components/ui/Button';
import { ChoiceGroup } from '../../components/ui/ChoiceGroup';
import { clerkEnabled } from '../../config/clerk';
import { registrationPolicyDetails, registrationPolicyRequirements } from '../../content/policies';
import { useAuth } from '../../hooks/useAuth';
import type { AuthStackParamList } from '../../navigation/AuthStack';
import { ApiError, extractApiErrorMessage } from '../../services/api';
import { theme } from '../../theme';
import type { RegistrationRole } from '../../types/user';

const ActiveClerkEntry = () => {
  const navigation = useNavigation<NativeStackNavigationProp<AuthStackParamList, 'ClerkEntry'>>();
  const route = useRoute<RouteProp<AuthStackParamList, 'ClerkEntry'>>();
  const { isLoaded, isSignedIn, getToken } = useClerkAuth();
  const auth = useAuth();
  const [needsConsent, setNeedsConsent] = useState(false);
  const [needsLink, setNeedsLink] = useState(false);
  const [role, setRole] = useState<RegistrationRole>('buyer');
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const attempted = useRef(false);

  const exchange = async (selectedRole?: RegistrationRole) => {
    setBusy(true); setError(undefined);
    try {
      const token = await getToken();
      if (!token) throw new Error('Clerk session is not ready. Please try again.');
      await auth.finishClerkSignIn(token, selectedRole);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 400) {
        const data = cause.data as Record<string, unknown> | undefined;
        if (data?.role) setNeedsConsent(true);
        else if (data?.account) setNeedsLink(true);
        else setError(extractApiErrorMessage(data) ?? 'Unable to complete sign-in.');
      } else setError(cause instanceof Error ? cause.message : 'Unable to complete sign-in.');
    } finally { setBusy(false); }
  };

  useEffect(() => {
    if (!isLoaded || !isSignedIn || auth.user || attempted.current) return;
    attempted.current = true;
    void exchange();
  }, [isLoaded, isSignedIn, auth.user]);

  if (auth.user) return null;
  return <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text style={styles.heading}>{route.params?.mode === 'signUp' ? 'Create an account' : 'Sign in'}</Text>
    {!isLoaded ? <Text>Loading secure sign-in…</Text> : !isSignedIn ?
      <ClerkAuthPanel mode={route.params?.mode ?? 'signIn'} /> : needsLink ? <View style={styles.group}>
        <Text style={styles.copy}>This email already belongs to an AfriClay account. Sign in once with your existing password to connect Clerk and keep your orders and access.</Text>
        <Button fullWidth onPress={() => navigation.replace('Login')}>Use existing password</Button>
      </View> : needsConsent ? <View style={styles.group}>
        <Text style={styles.copy}>Choose how you will use AfriClay. Your Clerk email is verified.</Text>
        <ChoiceGroup label="Account type" required value={role} onChange={value => { setRole(value); setAccepted(false); }} options={[
          { value: 'buyer', label: 'Buyer' }, { value: 'seller', label: 'Seller' }, { value: 'both', label: 'Buy & sell' },
        ]} />
        {registrationPolicyRequirements[role].map(code => <Pressable key={code} accessibilityRole="link" onPress={() => navigation.getParent<any>()?.navigate('Policies', {
          policyId: registrationPolicyDetails[code].policyId,
          audience: registrationPolicyDetails[code].audience,
        })}><Text style={styles.policy}>{registrationPolicyDetails[code].label} ↗</Text></Pressable>)}
        <Pressable onPress={() => setAccepted(value => !value)} accessibilityRole="checkbox" accessibilityState={{ checked: accepted }} style={styles.consent}><Text>{accepted ? '✓ Policies accepted' : 'I accept these policies'}</Text></Pressable>
        <Button fullWidth disabled={!accepted || busy} loading={busy} onPress={() => void exchange(role)}>Continue</Button>
      </View> : <Text style={styles.copy}>Connecting your account…</Text>}
    {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
    {isSignedIn && !needsConsent && !needsLink && error ? <Button variant="outline" onPress={() => void exchange()}>Retry</Button> : null}
    <Button variant="tertiary" onPress={() => navigation.navigate('Login')}>Use AfriClay password instead</Button>
  </ScrollView>;
};

export const ClerkEntry = () => clerkEnabled ? <ActiveClerkEntry /> : <View style={styles.content}><Text>Clerk sign-in is not enabled yet.</Text></View>;

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.cream },
  content: { flexGrow: 1, padding: 24, gap: 16, maxWidth: 520, width: '100%', alignSelf: 'center' },
  heading: { fontSize: 28, fontWeight: '800', color: theme.colors.ink },
  group: { gap: 14 }, copy: { color: theme.colors.muted, lineHeight: 22 },
  policy: { color: theme.colors.primary.DEFAULT }, error: { color: theme.colors.error },
  consent: { padding: 14, borderWidth: 1, borderColor: theme.colors.primary.DEFAULT, borderRadius: 8 },
});
