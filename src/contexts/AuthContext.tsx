import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authService } from '../services/authService';
import { tokenManager, onSessionExpired } from '../services/api';
import { RegistrationRole, User } from '../types/user';
import { clerkSession } from '../services/clerkSession';

export type LoginResult = 'authenticated' | 'onboarding' | 'verification';
export type VerificationResult = 'authenticated' | 'onboarding';

interface AuthState {
  user?: User;
  role?: User['role'];
  pendingUser?: User;
  pendingEmail?: string;
  pendingVerification?: 'signup' | 'sign_in' | 'password_reset';
  verificationDeliveryFailed?: boolean;
  isGuest: boolean;
  loading: boolean;
  initialized: boolean;
  restoreError?: boolean;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<LoginResult>;
  register: (name: string, email: string, password: string, role?: RegistrationRole) => Promise<void>;
  verifyEmail: (code: string) => Promise<VerificationResult>;
  resendVerification: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  verifyPasswordResetCode: (code: string) => Promise<void>;
  resetPassword: (code: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  continueAsGuest: () => Promise<void>;
  saveProfile: (profile: Partial<User>) => Promise<void>;
  retrySessionRestore: () => Promise<void>;
  finishClerkSignIn: (token: string, role?: RegistrationRole) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const signedOut = { isGuest: true, loading: false, initialized: true } as const;
const signedInState = (user: User): AuthState => ({ user, role: user.role, isGuest: false, loading: false, initialized: true });

export const readSavedSession = async (): Promise<AuthState> => {
  try {
    const access = await tokenManager.getAccessToken();
    const refresh = await tokenManager.getRefreshToken();
    if (!access && !refresh) return signedOut;
    return signedInState(await authService.currentUser());
  } catch {
    // An invalid refresh clears tokens in apiClient. A network/server failure does not.
    const access = await tokenManager.getAccessToken().catch(() => undefined);
    const refresh = await tokenManager.getRefreshToken().catch(() => undefined);
    return access || refresh
      ? { isGuest: false, loading: false, initialized: true, restoreError: true }
      : signedOut;
  }
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AuthState>({ isGuest: false, loading: true, initialized: false });

  useEffect(() => onSessionExpired(() => setState(signedOut)), []);
  useEffect(() => {
    let active = true;
    void readSavedSession().then(next => { if (active) setState(next); });
    return () => { active = false; };
  }, []);

  const retrySessionRestore = useCallback(async () => {
    setState(current => ({ ...current, loading: true, initialized: false, restoreError: false }));
    setState(await readSavedSession());
  }, []);

  const finishClerkSignIn = useCallback(async (token: string, role?: RegistrationRole) => {
    setState(current => ({ ...current, loading: true }));
    try { setState(signedInState(await authService.exchangeClerk(token, role))); }
    catch (error) { setState(current => ({ ...current, loading: false })); throw error; }
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<LoginResult> => {
    setState(current => ({ ...current, loading: true }));
    try {
      const normalized = email.trim().toLowerCase();
      const { user, verificationRequired } = await authService.login(normalized, password);
      if (verificationRequired) {
        setState({ pendingUser: user, pendingEmail: normalized, pendingVerification: 'sign_in',
          role: user.role, isGuest: false, loading: false, initialized: true });
        return 'verification';
      }
      setState(signedInState(user));
      return 'authenticated';
    } catch (error) { setState(current => ({ ...current, loading: false })); throw error; }
  }, []);

  const register = useCallback(async (name: string, email: string, password: string, role: RegistrationRole = 'buyer') => {
    setState(current => ({ ...current, loading: true }));
    try {
      const normalized = email.trim().toLowerCase();
      const { user, deliveryFailed } = await authService.register(name, normalized, password, role);
      setState({ pendingUser: user, pendingEmail: normalized, pendingVerification: 'signup',
        verificationDeliveryFailed: deliveryFailed,
        role: user.role, isGuest: false, loading: false, initialized: true });
    } catch (error) { setState(current => ({ ...current, loading: false })); throw error; }
  }, []);

  const verifyEmail = useCallback(async (code: string): Promise<VerificationResult> => {
    if (!state.pendingEmail) throw new Error('Your verification attempt is missing. Please start again.');
    setState(current => ({ ...current, loading: true }));
    try {
      const { user } = await authService.verifyEmail(state.pendingEmail, code);
      setState(signedInState(user));
      return 'authenticated';
    } catch (error) { setState(current => ({ ...current, loading: false })); throw error; }
  }, [state.pendingEmail]);

  const resendVerification = useCallback(async () => {
    if (!state.pendingEmail) throw new Error('Your verification attempt is missing. Please start again.');
    await authService.resendVerification(state.pendingEmail);
  }, [state.pendingEmail]);

  const sendPasswordReset = useCallback(async (email: string) => {
    const normalized = email.trim().toLowerCase();
    await authService.sendPasswordReset(normalized);
    setState(current => ({ ...current, pendingEmail: normalized, pendingVerification: 'password_reset', loading: false, initialized: true }));
  }, []);

  const verifyPasswordResetCode = useCallback(async (code: string) => {
    if (!state.pendingEmail) throw new Error('Enter your email before verifying the code.');
    await authService.verifyPasswordResetCode(state.pendingEmail, code);
  }, [state.pendingEmail]);

  const resetPassword = useCallback(async (code: string, newPassword: string) => {
    if (!state.pendingEmail) throw new Error('Enter your email before resetting your password.');
    await authService.resetPassword(state.pendingEmail, code, newPassword);
    setState(signedOut);
  }, [state.pendingEmail]);

  const logout = useCallback(async () => {
    try { await authService.logout(); }
    finally { setState(signedOut); }
  }, []);
  const continueAsGuest = useCallback(async () => {
    try { await authService.logout(); }
    finally { await clerkSession.signOut(); setState({ ...signedOut, isGuest: true }); }
  }, []);

  const saveProfile = useCallback(async (profile: Partial<User>) => {
    if (!state.user && !state.pendingUser) throw new Error('Your session expired. Please log in again.');
    setState(current => ({ ...current, loading: true }));
    try {
      const updated = await authService.updateProfile(profile);
      setState(signedInState(updated));
    } catch (error) { setState(current => ({ ...current, loading: false })); throw error; }
  }, [state.pendingUser, state.user]);

  const value = useMemo(() => ({ ...state, login, register, verifyEmail, resendVerification,
    sendPasswordReset, verifyPasswordResetCode, resetPassword, logout, continueAsGuest, saveProfile, retrySessionRestore, finishClerkSignIn }),
    [state, login, register, verifyEmail, resendVerification, sendPasswordReset, verifyPasswordResetCode, resetPassword, logout, continueAsGuest, saveProfile, retrySessionRestore, finishClerkSignIn]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
