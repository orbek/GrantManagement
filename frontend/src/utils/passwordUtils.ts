/**
 * Password Utilities
 * Client-side password validation and hashing utilities
 */

/**
 * Password requirements configuration
 */
export const PASSWORD_CONFIG = {
  minLength: 8,
  requireUppercase: true,
  requireLowercase: true,
  requireDigit: true,
  requireSymbol: true,
};

/**
 * Password strength validation result
 */
export interface PasswordValidationResult {
  isValid: boolean;
  errors: string[];
  strength: 'weak' | 'fair' | 'strong';
  score: number; // 0-100
}

/**
 * Validate password strength according to requirements
 */
export function validatePasswordStrength(password: string): PasswordValidationResult {
  const errors: string[] = [];
  let score = 0;

  if (!password) {
    return {
      isValid: false,
      errors: ['Password cannot be empty'],
      strength: 'weak',
      score: 0,
    };
  }

  // Check length
  if (password.length < PASSWORD_CONFIG.minLength) {
    errors.push(`Password must be at least ${PASSWORD_CONFIG.minLength} characters long`);
  } else {
    score += 20;
  }

  // Check uppercase
  if (PASSWORD_CONFIG.requireUppercase && !/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter (A-Z)');
  } else {
    score += 20;
  }

  // Check lowercase
  if (PASSWORD_CONFIG.requireLowercase && !/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter (a-z)');
  } else {
    score += 20;
  }

  // Check digit
  if (PASSWORD_CONFIG.requireDigit && !/[0-9]/.test(password)) {
    errors.push('Password must contain at least one digit (0-9)');
  } else {
    score += 20;
  }

  // Check symbol
  if (PASSWORD_CONFIG.requireSymbol && !/[!@#$%^&*()_+\-=\[\]{};:'",.<>?/\\|`~]/.test(password)) {
    errors.push('Password must contain at least one symbol (!@#$%^&* etc.)');
  } else {
    score += 20;
  }

  // Determine strength
  let strength: 'weak' | 'fair' | 'strong' = 'weak';
  if (score === 100) {
    strength = 'strong';
  } else if (score >= 60) {
    strength = 'fair';
  }

  return {
    isValid: errors.length === 0,
    errors,
    strength,
    score,
  };
}

/**
 * Hash password using SHA-256 (for legacy API compatibility)
 * Note: This is only used for API communication. Backend will convert to bcrypt.
 */
export async function hashPasswordSHA256(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return hashHex;
}

/**
 * Get password requirements text for display
 */
export function getPasswordRequirementsText(): string {
  const requirements = [
    `At least ${PASSWORD_CONFIG.minLength} characters long`,
    'At least one uppercase letter (A-Z)',
    'At least one lowercase letter (a-z)',
    'At least one digit (0-9)',
    'At least one symbol (!@#$%^&* etc.)',
  ];

  return 'Password must contain:\n- ' + requirements.join('\n- ');
}

/**
 * Check if two passwords match
 */
export function passwordsMatch(password1: string, password2: string): boolean {
  return password1 === password2 && password1.length > 0;
}
