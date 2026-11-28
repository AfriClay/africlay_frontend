import { apiClient, getApiErrorMessage, TokenPair, tokenManager } from './api';
import { RegistrationRole, StaffRole, User, UserRole } from '../types/user';
import { registrationPolicyRequirements } from '../content/policies';
import { clerkSession } from './clerkSession';

type BackendRole = UserRole;

type BackendProfile = {
  first_name?: string;
  last_name?: string;
  avatar_url?: string | null;
  bio?: string;
  notification_preferences?: { email_order_updates?: boolean; email_seller_sales?: boolean; email_booking_updates?: boolean; email_seller_bookings?: boolean; email_wallet_updates?: boolean; email_promotions?: boolean; sms_order_updates?: boolean; sms_seller_sales?: boolean; sms_booking_updates?: boolean; sms_seller_bookings?: boolean; sms_wallet_updates?: boolean };
};

type BackendUser = {
  id: string;
  email?: string;
  phone_number?: string | null;
  role?: BackendRole;
  staff_roles?: StaffRole[];
  is_approved_rider?: boolean;
  is_verified?: boolean;
  has_local_password?: boolean;
  full_name?: string;
  profile?: BackendProfile | null;
};

type AuthResponse = {
  user: BackendUser;
  tokens: TokenPair;
};

type LoginResponse = AuthResponse | {
  user: BackendUser;
  verification_required: true;
  message: string;
};

export const mapBackendUser = (backendUser: BackendUser): User => {
  const profile = backendUser.profile;
  const profileName = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim();
  const name = backendUser.full_name?.trim() || profileName || backendUser.email?.split('@')[0] || 'AfriClay Member';

  return {
    id: backendUser.id,
    name,
    email: backendUser.email,
    phoneNumber: backendUser.phone_number ?? undefined,
    bio: profile?.bio ?? undefined,
    location: 'Kenya',
    verified: backendUser.is_verified ?? false,
    hasLocalPassword: backendUser.has_local_password,
    onboardingCompleted: true,
    role: backendUser.role ?? 'buyer',
    staffRoles: backendUser.staff_roles ?? [],
    approvedRider: backendUser.is_approved_rider === true,
    avatarUrl: profile?.avatar_url ?? undefined,
    notificationPreferences: {
      email_order_updates: profile?.notification_preferences?.email_order_updates !== false,
      email_seller_sales: profile?.notification_preferences?.email_seller_sales === true,
      email_booking_updates: profile?.notification_preferences?.email_booking_updates !== false,
      email_seller_bookings: profile?.notification_preferences?.email_seller_bookings === true,
      email_wallet_updates: profile?.notification_preferences?.email_wallet_updates !== false,
      email_promotions: profile?.notification_preferences?.email_promotions === true,
      sms_order_updates: profile?.notification_preferences?.sms_order_updates === true,
      sms_seller_sales: profile?.notification_preferences?.sms_seller_sales === true,
      sms_booking_updates: profile?.notification_preferences?.sms_booking_updates === true,
      sms_seller_bookings: profile?.notification_preferences?.sms_seller_bookings === true,
      sms_wallet_updates: profile?.notification_preferences?.sms_wallet_updates === true,
    },
    stats: {
      orders: 0,
      wishlist: 0,
      reviews: 0,
    },
  };
};

const splitName = (name: string): { first_name: string; last_name: string } => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first_name = parts.shift() ?? '';
  return {
    first_name,
    last_name: parts.join(' '),
  };
};

export const authService = {
  async login(email: string, password: string): Promise<{ user: User; tokens?: TokenPair; verificationRequired: boolean }> {
    const response = await apiClient<LoginResponse>('/auth/login/', {
      method: 'POST',
      auth: false,
      body: { email: email.trim().toLowerCase(), password },
    });
    if ('verification_required' in response) {
      return { user: mapBackendUser(response.user), verificationRequired: true };
    }
    await tokenManager.setTokens(response.tokens, 'legacy');
    // A legacy password proves ownership before the server links the same verified Clerk email.
    const clerkToken = await clerkSession.token().catch(() => null);
    if (clerkToken) {
      try { await apiClient('/auth/clerk/link/', { method: 'POST', body: { token: clerkToken } }); }
      catch {
        // A mismatch must not block legacy login; an expired Django session must not look signed in.
        if (!await tokenManager.getAccessToken()) throw new Error('Unable to finish sign-in. Please retry.');
      }
    }
    return { user: mapBackendUser(response.user), tokens: response.tokens, verificationRequired: false };
  },

  async exchangeClerk(token: string, role?: RegistrationRole): Promise<User> {
    const response = await apiClient<AuthResponse>('/auth/clerk/exchange/', {
      method: 'POST', auth: false,
      body: { token, ...(role ? { role, accepted_policies: registrationPolicyRequirements[role] } : {}) },
    });
    await tokenManager.setTokens(response.tokens, 'clerk');
    return mapBackendUser(response.user);
  },

  async setupClerkPassword(password: string): Promise<User> {
    const token = await clerkSession.token();
    if (!token) throw new Error('Please sign in with Clerk again before setting your password.');
    const response = await apiClient<AuthResponse>('/auth/clerk/local-password/', {
      method: 'POST', body: { token, password },
    });
    await tokenManager.setTokens(response.tokens, 'clerk');
    return mapBackendUser(response.user);
  },

  async register(name: string, email: string, password: string, role: RegistrationRole = 'buyer'): Promise<{ user: User; deliveryFailed: boolean }> {
    const names = splitName(name);
    const response = await apiClient<{ user: BackendUser; verification_delivery?: 'sent' | 'failed' }>('/auth/register/', {
      method: 'POST',
      auth: false,
      body: {
        email: email.trim().toLowerCase(),
        password,
        password_confirm: password,
        role,
        accepted_policies: registrationPolicyRequirements[role],
        ...names,
      },
    });
    return { user: mapBackendUser(response.user), deliveryFailed: response.verification_delivery === 'failed' };
  },

  async verifyEmail(email: string, code: string): Promise<{ user: User; tokens: TokenPair }> {
    const response = await apiClient<AuthResponse>('/auth/verify-email/', {
      method: 'POST',
      auth: false,
      body: {
        email: email.trim().toLowerCase(),
        otp_code: code.trim(),
      },
    });
    await tokenManager.setTokens(response.tokens);
    return { user: mapBackendUser(response.user), tokens: response.tokens };
  },

  async resendVerification(email: string): Promise<void> {
    await apiClient('/auth/resend-otp/', {
      method: 'POST',
      auth: false,
      body: {
        email: email.trim().toLowerCase(),
        otp_type: 'email_verification',
      },
    });
  },

  async sendPasswordReset(email: string): Promise<void> {
    await apiClient('/auth/password-reset/', {
      method: 'POST',
      auth: false,
      body: { email: email.trim().toLowerCase() },
    });
  },

  async verifyPasswordResetCode(email: string, code: string): Promise<void> {
    await apiClient('/auth/password-reset/verify/', {
      method: 'POST',
      auth: false,
      body: { email: email.trim().toLowerCase(), otp_code: code.trim() },
    });
  },

  async resetPassword(email: string, code: string, newPassword: string): Promise<void> {
    await apiClient('/auth/password-reset/confirm/', {
      method: 'POST',
      auth: false,
      body: {
        email: email.trim().toLowerCase(),
        otp_code: code.trim(),
        new_password: newPassword,
        new_password_confirm: newPassword,
      },
    });
  },

  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    await apiClient('/auth/change-password/', {
      method: 'POST',
      body: {
        old_password: oldPassword,
        new_password: newPassword,
        new_password_confirm: newPassword,
      },
    });
  },

  async logout(): Promise<void> {
    try {
      if (!await tokenManager.getRefreshToken()) return;
      await apiClient('/auth/me/', { method: 'GET' });
      const refresh = await tokenManager.getRefreshToken();
      if (!refresh) return;
      await apiClient('/auth/logout/', {
        method: 'POST',
        body: { refresh },
        retryOnUnauthorized: false,
      });
    } finally {
      await tokenManager.clearTokens();
      await clerkSession.signOut();
    }
  },

  async currentUser(): Promise<User> {
    const response = await apiClient<BackendUser>('/auth/me/', { method: 'GET', timeoutMs: 15_000 });
    return mapBackendUser(response);
  },

  async updateProfile(profile: Partial<User>): Promise<User> {
    const names = profile.name ? splitName(profile.name) : {};
    const response = await apiClient<{ user: BackendUser }>('/auth/me/', {
      method: 'PATCH',
      body: {
        ...names,
        ...(profile.phoneNumber !== undefined ? { phone_number: profile.phoneNumber } : {}),
        ...(profile.bio !== undefined ? { bio: profile.bio } : {}),
        ...(profile.notificationPreferences !== undefined ? { notification_preferences: profile.notificationPreferences } : {}),
      },
    });
    return mapBackendUser(response.user);
  },
};

export const getAuthErrorMessage = getApiErrorMessage;
