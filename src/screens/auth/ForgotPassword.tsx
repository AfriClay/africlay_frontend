import React, { useState } from 'react';
import { FormFrame } from '../../components/layout/FormFrame';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { passwordResetSchema } from '../../validation/authSchemas';
import { validatePasswordResetFields } from '../../validation/passwordResetFields';
import { getAuthErrorMessage } from '../../services/authService';
import { ApiError, extractApiErrorMessage } from '../../services/api';
import { OTPInput } from '../../components/ui/OTPInput';
import { useAuth } from '../../hooks/useAuth';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../navigation/AuthStack';

type ResetForm = {
  email: string;
};

export const ForgotPassword: React.FC = () => {
  const auth = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<AuthStackParamList, 'ForgotPassword'>>();
  const route = useRoute<RouteProp<AuthStackParamList, 'ForgotPassword'>>();
  const returnToOperations = route.params?.returnToOperations === true;
  const [resetEmail, setResetEmail] = useState(auth.pendingEmail || '');
  const [sent, setSent] = useState(auth.pendingVerification === 'password_reset' && Boolean(auth.pendingEmail));
  const [completed, setCompleted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const { control, handleSubmit } = useForm<ResetForm>({
    resolver: zodResolver(passwordResetSchema),
    defaultValues: { email: auth.pendingEmail || '' },
  });

  const onSubmit = async (data: ResetForm) => {
    setLoading(true);
    setSubmitError(null);
    try {
      await auth.sendPasswordReset(data.email);
      setResetEmail(data.email.trim().toLowerCase());
      setSent(true);
    } catch (error) {
      setSubmitError(getAuthErrorMessage(error, 'Unable to send the reset email.'));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    setSubmitError(null);
    setCodeError(null);
    setPasswordError(null);
    setConfirmError(null);
    const errors = validatePasswordResetFields(code, password, confirmPassword);
    if (errors.code || errors.password || errors.confirmation) {
      setCodeError(errors.code ?? null);
      setPasswordError(errors.password ?? null);
      setConfirmError(errors.confirmation ?? null);
      return;
    }

    setLoading(true);
    try {
      await auth.resetPassword(code, password);
      setCompleted(true);
    } catch (error) {
      const fields = error instanceof ApiError && error.data && typeof error.data === 'object' && !Array.isArray(error.data)
        ? error.data as Record<string, unknown> : {};
      if (fields.otp_code) {
        setCodeError(extractApiErrorMessage(fields.otp_code) ?? 'Invalid or expired reset code.');
        setCode('');
      } else if (fields.new_password) {
        setPasswordError(extractApiErrorMessage(fields.new_password) ?? 'Choose a different password.');
      } else if (fields.new_password_confirm) {
        setConfirmError(extractApiErrorMessage(fields.new_password_confirm) ?? 'Passwords do not match.');
      } else {
        setSubmitError(getAuthErrorMessage(error, 'Unable to reset your password.'));
      }
    } finally {
      setLoading(false);
    }
  };

  if (completed) {
    return <FormFrame style={styles.container}>
      <Text style={styles.title}>Password reset</Text>
      <Text style={styles.copy}>Your password for {resetEmail} has been updated. Sign in with your new password.</Text>
      <Button fullWidth onPress={() => {
        const root = navigation.getParent<any>();
        if (returnToOperations && root) root.navigate('OperationsLogin');
        else navigation.navigate('Login');
      }}>{returnToOperations ? 'Operations sign in' : 'Log In'}</Button>
    </FormFrame>;
  }

  if (sent) {
    return (
      <FormFrame style={styles.container}>
        <Text style={styles.title}>Enter Reset Code</Text>
        <Text style={styles.copy}>If an eligible account exists, a 6-digit code was sent to {resetEmail}. Enter it below and choose a new password for that account.</Text>
        <OTPInput value={code} onChange={value => { setCode(value); setCodeError(null); }} onComplete={() => undefined} error={codeError ?? undefined} accessibilityLabel="Password reset code" />
        <Input label="New password" required value={password} onChangeText={value => { setPassword(value); setPasswordError(null); }} error={passwordError ?? undefined} secureTextEntry placeholder="New password" accessibilityLabel="New password" autoComplete="new-password" />
        <Input label="Confirm password" required value={confirmPassword} onChangeText={value => { setConfirmPassword(value); setConfirmError(null); }} error={confirmError ?? undefined} secureTextEntry placeholder="Repeat new password" accessibilityLabel="Confirm new password" autoComplete="new-password" />
        {submitError ? <Text accessibilityRole="alert" style={styles.error}>{submitError}</Text> : null}
        <Button fullWidth onPress={handleReset} loading={loading} loadingLabel="Resetting password" disabled={loading} accessibilityLabel="Reset password">Reset Password</Button>
      </FormFrame>
    );
  }

  return (
    <FormFrame style={styles.container}>
      <Text style={styles.title}>Forgot Password</Text>
      {returnToOperations && <Text style={styles.copy}>Enter the email assigned to your Operations dashboard. The new password will apply only to that account.</Text>}
      <Controller
        control={control}
        name="email"
        render={({ field: { onChange, value }, fieldState }) => (
          <Input
            label="Email"
            value={value}
            onChangeText={onChange}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            error={fieldState.error?.message}
            accessibilityLabel="Email"
            required
          />
        )}
      />
      {submitError ? <Text style={styles.error}>{submitError}</Text> : null}
      <Button fullWidth onPress={handleSubmit(onSubmit)} loading={loading} loadingLabel="Sending reset code" accessibilityLabel="Send reset code">Send Reset Code</Button>
    </FormFrame>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: theme.spacing.lg,
    backgroundColor: theme.colors.cream,
    justifyContent: 'center',
  },
  title: {
    fontSize: theme.typography.h2.fontSize,
    fontWeight: '800',
    marginBottom: theme.spacing.lg,
    color: theme.colors.ink,
  },
  copy: {
    color: theme.colors.muted,
    fontSize: theme.typography.body.fontSize,
  },
  error: {
    color: theme.colors.error,
    marginBottom: theme.spacing.sm,
  },
});
