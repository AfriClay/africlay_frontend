export type ResetFieldErrors = {
  code?: string;
  password?: string;
  confirmation?: string;
};

export const validatePasswordResetFields = (
  code: string,
  password: string,
  confirmation: string,
): ResetFieldErrors => {
  if (!/^\d{6}$/.test(code)) return { code: 'Enter the 6-digit code from your email.' };
  if (password.length < 8) return { password: 'Password must be at least 8 characters.' };
  if (!confirmation) return { confirmation: 'Re-enter your new password.' };
  if (password !== confirmation) return { confirmation: 'Passwords do not match.' };
  return {};
};
