export type AuthProvider = 'apple' | 'google' | 'email';
type SocialProvider = Exclude<AuthProvider, 'email'>;
export type PasswordPurpose = 'create-account' | 'reset-password';
export type EmailCodePurpose = 'sign-in' | PasswordPurpose | `bind:${SocialProvider}`;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  provider: AuthProvider;
  emailVerified: boolean;
  avatarUrl?: string;
  heightCm?: string;
  birthday?: string;
  weightKg?: string;
  profileCompleted: boolean;
  createdAt: string;
  lastSignedInAt: string;
}

interface StoredAccount {
  id: string;
  name: string;
  email: string;
  provider: AuthProvider;
  providerSubjectId?: string;
  providerSubjects?: Partial<Record<SocialProvider, string>>;
  emailVerified: boolean;
  avatarUrl?: string;
  heightCm?: string;
  birthday?: string;
  weightKg?: string;
  profileCompleted?: boolean;
  passwordHash?: string;
  createdAt: string;
  lastSignedInAt: string;
}

export type AuthResult =
  | { ok: true; user: AuthUser }
  | { ok: false; message: string };

export type EmailCodeResult =
  | { ok: true; message: string; code: string }
  | { ok: false; message: string };

type CodeCheck = { ok: true } | { ok: false; message: string };
type PasswordResult = AuthResult | { ok: true; user?: never };

const AUTH_SESSION_STORAGE_KEY = 'movevi_auth_user';
const AUTH_ACCOUNTS_STORAGE_KEY = 'movevi_auth_accounts';
const AUTH_EMAIL_CODES_STORAGE_KEY = 'movevi_auth_email_codes';
const EMAIL_CODE_TTL_MS = 10 * 60 * 1000;

interface StoredEmailCode {
  email: string;
  code: string;
  expiresAt: number;
  purpose?: EmailCodePurpose;
}

const socialProfiles: Record<Exclude<AuthProvider, 'email'>, Pick<AuthUser, 'name' | 'provider'> & { subjectId: string }> = {
  apple: {
    name: 'Mia Liu',
    provider: 'apple',
    subjectId: 'apple_demo_mia_liu',
  },
  google: {
    name: 'Mia Liu',
    provider: 'google',
    subjectId: 'google_demo_mia_liu',
  },
};

const normalizeEmail = (email: string) => email.trim().toLowerCase();
const emailPattern = /^\S+@\S+\.\S+$/;
export const MIN_PREVIEW_PASSWORD_LENGTH = 8;
export const MAX_PREVIEW_PASSWORD_LENGTH = 128;

const createId = () => `user_${Date.now()}_${Math.random().toString(16).slice(2)}`;

const getProviderSubject = (account: StoredAccount, provider: SocialProvider) =>
  account.providerSubjects?.[provider] ?? (account.provider === provider ? account.providerSubjectId : undefined);

const passwordHashScheme = 'pbkdf2-v1';
const toHex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const derivePassword = async (password: string, salt: Uint8Array<ArrayBuffer>) => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bytes = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt }, key, 256);
  return toHex(new Uint8Array(bytes));
};
const hashPassword = async (password: string) => {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `${passwordHashScheme}:${toHex(salt)}:${await derivePassword(password, salt)}`;
};

async function verifyPassword(password: string, stored: string) {
  if (!stored.startsWith(passwordHashScheme + ':')) {
    // Old demo accounts stored Base64. Rewrite on successful login.
    const bytes = new TextEncoder().encode(password);
    return btoa(String.fromCharCode(...bytes)) === stored;
  }
  const [, salt, digest] = stored.split(':');
  if (!/^[0-9a-f]{32}$/.test(salt) || !/^[0-9a-f]{64}$/.test(digest)) return false;
  const decoded = Uint8Array.from(salt.match(/../g)!, byte => parseInt(byte, 16));
  return await derivePassword(password, decoded) === digest;
}

const toUser = (account: StoredAccount): AuthUser => ({
  id: account.id,
  name: account.name,
  email: account.email,
  provider: account.provider,
  emailVerified: account.emailVerified,
  avatarUrl: account.avatarUrl,
  heightCm: account.heightCm,
  birthday: account.birthday,
  weightKg: account.weightKg,
  profileCompleted: account.profileCompleted ?? true,
  createdAt: account.createdAt,
  lastSignedInAt: account.lastSignedInAt,
});

const getNameFromEmail = (email: string) => {
  const localPart = email.split('@')[0] || 'MOVEVI Runner';
  return localPart
    .split(/[._-]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ') || 'MOVEVI Runner';
};

const readAccounts = (): StoredAccount[] => {
  try {
    const storedAccounts = localStorage.getItem(AUTH_ACCOUNTS_STORAGE_KEY);
    return storedAccounts ? JSON.parse(storedAccounts) as StoredAccount[] : [];
  } catch {
    localStorage.removeItem(AUTH_ACCOUNTS_STORAGE_KEY);
    return [];
  }
};

const saveAccounts = (accounts: StoredAccount[]) => {
  localStorage.setItem(AUTH_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
};

const readEmailCodes = (): StoredEmailCode[] => {
  try {
    const storedCodes = localStorage.getItem(AUTH_EMAIL_CODES_STORAGE_KEY);
    const codes = storedCodes ? JSON.parse(storedCodes) as StoredEmailCode[] : [];
    const now = Date.now();
    const validCodes = codes.filter(code => code.expiresAt > now);
    if (validCodes.length !== codes.length) {
      localStorage.setItem(AUTH_EMAIL_CODES_STORAGE_KEY, JSON.stringify(validCodes));
    }
    return validCodes;
  } catch {
    localStorage.removeItem(AUTH_EMAIL_CODES_STORAGE_KEY);
    return [];
  }
};

const saveEmailCodes = (codes: StoredEmailCode[]) => {
  localStorage.setItem(AUTH_EMAIL_CODES_STORAGE_KEY, JSON.stringify(codes));
};

const createEmailCode = () => String(100_000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900_000);
const codeMatchesPurpose = (code: StoredEmailCode, email: string, purpose: EmailCodePurpose) =>
  code.email === email && (code.purpose ?? 'sign-in') === purpose;

function checkEmailCode(email: string, code: string, purpose: EmailCodePurpose): CodeCheck {
  if (!emailPattern.test(email)) return { ok: false, message: 'Enter a valid email address.' };
  const cleanCode = code.trim();
  if (!/^\d{6}$/.test(cleanCode)) return { ok: false, message: 'Enter the 6-digit code.' };
  const match = readEmailCodes().find(item => codeMatchesPurpose(item, email, purpose));
  if (!match) return { ok: false, message: 'Your code expired. Request a new one.' };
  if (match.code !== cleanCode) return { ok: false, message: 'Incorrect code. Try again.' };
  return { ok: true };
}

const consumeEmailCode = (email: string, purpose: EmailCodePurpose) => {
  saveEmailCodes(readEmailCodes().filter(item => !codeMatchesPurpose(item, email, purpose)));
};

export const loadAuthSession = (): AuthUser | null => {
  try {
    const storedUser = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!storedUser) return null;
    const user = JSON.parse(storedUser) as AuthUser;
    return {
      ...user,
      heightCm: user.heightCm,
      birthday: user.birthday,
      weightKg: user.weightKg,
      profileCompleted: user.profileCompleted ?? true,
    };
  } catch {
    localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    return null;
  }
};

export const saveAuthSession = (user: AuthUser) => {
  localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(user));
};

export const clearAuthSession = () => {
  localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
};

export const updateAuthProfile = (userId: string, profile: {
  name: string;
  avatarUrl?: string;
  heightCm?: string;
  birthday?: string;
  weightKg?: string;
}): AuthResult => {
  const cleanName = profile.name.trim();
  if (cleanName.length < 2) {
    return { ok: false, message: 'Enter a name with at least 2 characters.' };
  }

  const accounts = readAccounts();
  const accountIndex = accounts.findIndex(account => account.id === userId);
  const sessionUser = loadAuthSession();
  const baseAccount: StoredAccount | null = accountIndex >= 0
    ? accounts[accountIndex]
    : sessionUser && sessionUser.id === userId
      ? {
          id: sessionUser.id,
          name: sessionUser.name,
          email: sessionUser.email,
          provider: sessionUser.provider,
          providerSubjectId: undefined,
          emailVerified: sessionUser.emailVerified,
          avatarUrl: sessionUser.avatarUrl,
          heightCm: sessionUser.heightCm,
          birthday: sessionUser.birthday,
          weightKg: sessionUser.weightKg,
          profileCompleted: sessionUser.profileCompleted,
          createdAt: sessionUser.createdAt,
          lastSignedInAt: sessionUser.lastSignedInAt,
        }
      : null;

  if (!baseAccount) {
    return { ok: false, message: 'Session expired. Sign in again.' };
  }

  const updatedAccount: StoredAccount = {
    ...baseAccount,
    name: cleanName,
    avatarUrl: profile.avatarUrl,
    heightCm: profile.heightCm?.trim(),
    birthday: profile.birthday?.trim(),
    weightKg: profile.weightKg?.trim(),
    profileCompleted: true,
  };

  if (accountIndex >= 0) {
    accounts[accountIndex] = updatedAccount;
    saveAccounts(accounts);
  } else {
    saveAccounts([...accounts, updatedAccount]);
  }

  const user = toUser(updatedAccount);
  saveAuthSession(user);
  return { ok: true, user };
};

function saveAccount(accounts: StoredAccount[], index: number, account: StoredAccount) {
  if (index >= 0) accounts[index] = account;
  else accounts.push(account);
  saveAccounts(accounts);
}

function signInAccount(accounts: StoredAccount[], index: number, account: StoredAccount): AuthResult {
  saveAccount(accounts, index, account);
  const user = toUser(account);
  saveAuthSession(user);
  return { ok: true, user };
}

export const signInWithProvider = (provider: SocialProvider): AuthResult => {
  const profile = socialProfiles[provider];
  const accounts = readAccounts();
  const index = accounts.findIndex(account => getProviderSubject(account, provider) === profile.subjectId);
  if (index < 0) return { ok: false, message: 'Link an email address to finish signing in.' };

  return signInAccount(accounts, index, {
    ...accounts[index],
    name: accounts[index].name || profile.name,
    emailVerified: true,
    lastSignedInAt: new Date().toISOString(),
  });
};

export const bindProviderEmailAndSignIn = (provider: SocialProvider, email: string, code: string): AuthResult => {
  const profile = socialProfiles[provider];
  const cleanEmail = normalizeEmail(email);
  const purpose = `bind:${provider}` as const;
  const verified = checkEmailCode(cleanEmail, code, purpose);
  if (verified.ok === false) return verified;

  const accounts = readAccounts();
  const providerIndex = accounts.findIndex(account => getProviderSubject(account, provider) === profile.subjectId);
  const index = accounts.findIndex(account => account.email === cleanEmail);
  if (providerIndex >= 0 && providerIndex !== index) {
    return { ok: false, message: 'This sign-in method is already linked to a different email.' };
  }

  const now = new Date().toISOString();
  const existing = accounts[index];
  const linkedSubject = existing && getProviderSubject(existing, provider);
  if (linkedSubject && linkedSubject !== profile.subjectId) {
    return { ok: false, message: 'This account is already linked to a different sign-in identity.' };
  }
  const account: StoredAccount = existing
    ? { ...existing, providerSubjects: { ...existing.providerSubjects, [provider]: profile.subjectId } }
    : { id: createId(), name: profile.name, email: cleanEmail, provider, providerSubjectId: profile.subjectId,
        emailVerified: true, profileCompleted: false, createdAt: now, lastSignedInAt: now };

  const result = signInAccount(accounts, index, { ...account, emailVerified: true, lastSignedInAt: now });
  consumeEmailCode(cleanEmail, purpose);
  return result;
};

export const requestEmailVerificationCode = (email: string, purpose: EmailCodePurpose = 'sign-in'): EmailCodeResult => {
  const cleanEmail = normalizeEmail(email);
  if (!emailPattern.test(cleanEmail)) return { ok: false, message: 'Enter a valid email address.' };

  if (purpose === 'create-account' || purpose === 'reset-password') {
    const account = readAccounts().find(account => account.email === cleanEmail);
    if (purpose === 'create-account' && account) {
      return { ok: false, message: 'An account already uses this email. Sign in or reset your password.' };
    }
    if (purpose === 'reset-password' && !account?.emailVerified) {
      return { ok: false, message: 'No verified account found for this email. Check your email or create an account.' };
    }
  }

  const pending = readEmailCodes();
  let code = createEmailCode();
  while (pending.some(item => item.email === cleanEmail && item.code === code)) code = createEmailCode();
  saveEmailCodes([
    ...pending.filter(item => !codeMatchesPurpose(item, cleanEmail, purpose)),
    { email: cleanEmail, code, purpose, expiresAt: Date.now() + EMAIL_CODE_TTL_MS },
  ]);
  return { ok: true, code, message: 'Verification code ready.' };
};

export const verifyEmailCodeAndSignIn = (email: string, code: string): AuthResult => {
  const cleanEmail = normalizeEmail(email);
  const verified = checkEmailCode(cleanEmail, code, 'sign-in');
  if (verified.ok === false) return verified;

  const now = new Date().toISOString();
  const accounts = readAccounts();
  const index = accounts.findIndex(account => account.email === cleanEmail);
  const existing = accounts[index];
  const account: StoredAccount = existing ?? {
    id: createId(), name: getNameFromEmail(cleanEmail), email: cleanEmail, provider: 'email',
    emailVerified: true, profileCompleted: false, createdAt: now, lastSignedInAt: now,
  };
  const result = signInAccount(accounts, index, { ...account, emailVerified: true, lastSignedInAt: now });
  consumeEmailCode(cleanEmail, 'sign-in');
  return result;
};

export const verifyPasswordCode = (email: string, code: string, purpose: PasswordPurpose): CodeCheck =>
  checkEmailCode(normalizeEmail(email), code, purpose);

export async function savePasswordWithCode(email: string, code: string, password: string, purpose: PasswordPurpose): Promise<PasswordResult> {
  const cleanEmail = normalizeEmail(email);
  if (password.length < MIN_PREVIEW_PASSWORD_LENGTH || password.length > MAX_PREVIEW_PASSWORD_LENGTH) {
    return { ok: false, message: `Use ${MIN_PREVIEW_PASSWORD_LENGTH} to ${MAX_PREVIEW_PASSWORD_LENGTH} characters.` };
  }
  const verified = checkEmailCode(cleanEmail, code, purpose);
  if (verified.ok === false) return verified;

  const passwordHash = await hashPassword(password);
  const stillVerified = checkEmailCode(cleanEmail, code, purpose);
  if (stillVerified.ok === false) return stillVerified;

  const accounts = readAccounts();
  const index = accounts.findIndex(account => account.email === cleanEmail);
  const existing = accounts[index];
  if (purpose === 'reset-password') {
    if (!existing?.emailVerified) return { ok: false, message: 'No verified account found for this email.' };
    saveAccount(accounts, index, { ...existing, passwordHash });
    consumeEmailCode(cleanEmail, purpose);
    clearAuthSession();
    return { ok: true };
  }
  if (existing) return { ok: false, message: 'An account already uses this email. Sign in or reset your password.' };

  const now = new Date().toISOString();
  const result = signInAccount(accounts, index, {
    id: createId(), name: getNameFromEmail(cleanEmail), email: cleanEmail, provider: 'email',
    emailVerified: true, profileCompleted: false, passwordHash, createdAt: now, lastSignedInAt: now,
  });
  consumeEmailCode(cleanEmail, purpose);
  return result;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  const cleanEmail = normalizeEmail(email);
  if (!emailPattern.test(cleanEmail)) return { ok: false, message: 'Enter a valid email address.' };
  if (!password) return { ok: false, message: 'Enter your password.' };
  const invalid = { ok: false, message: "That email or password doesn't match. Try again or reset your password." } as const;
  if (password.length > MAX_PREVIEW_PASSWORD_LENGTH) return invalid;

  const account = readAccounts().find(item => item.email === cleanEmail && item.passwordHash);
  if (!account?.passwordHash || !await verifyPassword(password, account.passwordHash)) return invalid;
  const passwordHash = account.passwordHash.startsWith(passwordHashScheme + ':') ? account.passwordHash : await hashPassword(password);
  const accounts = readAccounts();
  const index = accounts.findIndex(item => item.id === account.id && item.email === cleanEmail && item.passwordHash === account.passwordHash);
  if (index < 0) return invalid;

  return signInAccount(accounts, index, { ...accounts[index], passwordHash, lastSignedInAt: new Date().toISOString() });
}
