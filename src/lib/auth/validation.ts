export interface PasswordStrengthReport {
  valid: boolean;
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  score: number;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthReport {
  const minLength = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const score = [minLength, hasUpper, hasLower, hasNumber].filter(Boolean).length;
  return {
    valid: minLength && hasUpper && hasLower && hasNumber,
    minLength,
    hasUpper,
    hasLower,
    hasNumber,
    score,
  };
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function mapSupabaseAuthError(err: unknown): string {
  const raw =
    typeof err === "string"
      ? err
      : err instanceof Error
      ? err.message
      : typeof err === "object" && err !== null && "message" in err
      ? String((err as { message?: unknown }).message ?? "")
      : "";

  const lower = raw.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Incorrect email or password. Please check your credentials and try again.";
  }
  if (lower.includes("email not confirmed")) {
    return "Please confirm your email address via the verification link sent to your inbox.";
  }
  if (lower.includes("user already registered") || lower.includes("already been registered")) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  if (lower.includes("access_denied") || lower.includes("cancelled")) {
    return "Google sign-in was cancelled. You can try again whenever ready.";
  }
  if (lower.includes("network") || lower.includes("fetch failed")) {
    return "Network error communicating with authentication service. Please try again.";
  }
  return raw || "Authentication failed. Please try again.";
}
