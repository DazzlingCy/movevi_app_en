import { useCallback, useId, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Apple,
  ArrowLeft,
  CheckCircle2,
  Chrome,
  Eye,
  EyeOff,
  Loader2,
  Orbit,
  PanelTop,
  User,
  X,
} from 'lucide-react';
import {
  type AuthProvider, type AuthResult, type AuthUser, type EmailCodePurpose, type PasswordPurpose,
  bindProviderEmailAndSignIn, MAX_PREVIEW_PASSWORD_LENGTH, MIN_PREVIEW_PASSWORD_LENGTH,
  requestEmailVerificationCode, savePasswordWithCode, signInWithEmail, signInWithProvider,
  verifyEmailCodeAndSignIn, verifyPasswordCode,
} from '../lib/auth';

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
  onContinueAsGuest: () => void;
}

type SocialProvider = Exclude<AuthProvider, 'email'>;
type AuthScreenStep = 'passwordSignIn' | 'email' | 'code' | 'passwordSetup' | 'provider';
type EmailFlow = 'sign-in' | PasswordPurpose | 'bind';
const emailPattern = /^\S+@\S+\.\S+$/;
const codePattern = /^\d{6}$/;
const emailTitles: Record<EmailFlow, string> = {
  'sign-in': 'Sign in with a code',
  'create-account': 'Create account',
  'reset-password': 'Forgot password?',
  bind: 'Link your email',
};

export default function AuthScreen({ onAuthenticated, onContinueAsGuest }: AuthScreenProps) {
  const [step, setStep] = useState<AuthScreenStep>('passwordSignIn');
  const [emailFlow, setEmailFlow] = useState<EmailFlow>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [demoCode, setDemoCode] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<SocialProvider | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loadingProvider, setLoadingProvider] = useState<AuthProvider | null>(null);
  const inFlight = useRef(false);
  const providerReturn = useRef<{ step: AuthScreenStep; emailFlow: EmailFlow; email: string }>({ step: 'passwordSignIn', emailFlow: 'sign-in', email: '' });
  const focusHeading = useCallback((node: HTMLHeadingElement | null) => node?.focus({ preventScroll: true }), []);

  const isBusy = loadingProvider !== null;
  const emailValid = emailPattern.test(email.trim());
  const passwordPurpose = emailFlow === 'create-account' || emailFlow === 'reset-password' ? emailFlow : null;
  const codePurpose: EmailCodePurpose | null = emailFlow === 'bind'
    ? (selectedProvider ? `bind:${selectedProvider}` : null)
    : emailFlow;
  const needsTerms = emailFlow === 'sign-in' || emailFlow === 'create-account';
  const showSocial = step === 'passwordSignIn' || (step === 'email' && emailFlow === 'create-account');

  const clearFeedback = () => { setError(''); setMessage(''); };
  const clearPasswords = () => { setPassword(''); setConfirmation(''); };
  const clearCode = () => { setVerificationCode(''); setDemoCode(''); };

  const openEmailFlow = (flow: EmailFlow) => {
    clearFeedback();
    clearPasswords();
    clearCode();
    setAcceptedTerms(false);
    setEmailFlow(flow);
    setStep('email');
  };

  const showPasswordSignIn = () => {
    clearFeedback();
    clearPasswords();
    clearCode();
    setStep('passwordSignIn');
  };

  const openProviderFlow = (provider: SocialProvider) => {
    clearFeedback();
    clearPasswords();
    providerReturn.current = { step, emailFlow, email };
    setSelectedProvider(provider);
    setStep('provider');
  };

  const goBack = () => {
    if (inFlight.current) return;
    clearFeedback();
    clearPasswords();
    if (step === 'passwordSetup') {
      setStep('code');
    } else if (step === 'code') {
      clearCode();
      setStep('email');
    } else if (step === 'email' && emailFlow === 'bind') {
      clearCode();
      setStep('provider');
    } else if (step === 'provider') {
      const previous = providerReturn.current;
      setEmail(previous.email);
      setEmailFlow(previous.emailFlow);
      setStep(previous.step);
      setSelectedProvider(null);
    } else if (step === 'email') {
      setStep('passwordSignIn');
    } else {
      onContinueAsGuest();
    }
  };

  const applyAuthResult = (result: AuthResult) => {
    if (result.ok === true) onAuthenticated(result.user);
    else setError(result.message);
  };

  const runAuth = async (provider: AuthProvider, action: () => void | Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    clearFeedback();
    setLoadingProvider(provider);
    try {
      await action();
    } catch {
      setError('Something went wrong in this preview. Try again.');
    } finally {
      inFlight.current = false;
      setLoadingProvider(null);
    }
  };

  const submitSocialAuth = (provider: SocialProvider) => {
    void runAuth(provider, () => {
      const result = signInWithProvider(provider);
      if (result.ok) onAuthenticated(result.user);
      else {
        setEmail('');
        openEmailFlow('bind');
      }
    });
  };

  const submitEmail = (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (!codePurpose || !emailValid || (step === 'email' && needsTerms && !acceptedTerms)) return;
    void runAuth('email', () => {
      const result = requestEmailVerificationCode(email, codePurpose);
      if (result.ok === false) { setError(result.message); return; }
      setDemoCode(result.code);
      setVerificationCode('');
      setStep('code');
    });
  };

  const submitCode = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!codePattern.test(verificationCode)) return;
    void runAuth('email', () => {
      if (passwordPurpose) {
        const result = verifyPasswordCode(email, verificationCode, passwordPurpose);
        if (result.ok === true) setStep('passwordSetup');
        else setError(result.message);
      } else if (emailFlow === 'bind' && selectedProvider) {
        applyAuthResult(bindProviderEmailAndSignIn(selectedProvider, email, verificationCode));
      } else if (emailFlow === 'sign-in') {
        applyAuthResult(verifyEmailCodeAndSignIn(email, verificationCode));
      }
    });
  };

  const submitPassword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step === 'passwordSignIn') {
      if (!emailValid || !password) return;
      void runAuth('email', async () => applyAuthResult(await signInWithEmail(email, password)));
    } else if (passwordPurpose) {
      if (password.length < MIN_PREVIEW_PASSWORD_LENGTH || password !== confirmation) return;
      void runAuth('email', async () => {
        const result = await savePasswordWithCode(email, verificationCode, password, passwordPurpose);
        if (result.ok === false) { setError(result.message); return; }
        if (result.user) {
          onAuthenticated(result.user);
        } else {
          showPasswordSignIn();
          setMessage('Password reset. Sign in with your new password.');
        }
      });
    }
  };

  const emailInput = (
    <AuthInput label="Email" value={email} onChange={value => { setEmail(value); clearFeedback(); }}
      type="email" autoComplete="username" placeholder="you@example.com" disabled={isBusy} />
  );
  const passwordMatches = !confirmation || confirmation === password;

  return (
    <motion.div className="absolute inset-0 z-[150] flex flex-col overflow-y-auto bg-white text-[#11170f] hide-scrollbar"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <AnimatePresence mode="wait">
        {step === 'provider' && selectedProvider ? (
          selectedProvider === 'apple' ? (
            <AppleProviderMock
              isBusy={isBusy}
              loadingProvider={loadingProvider}
              onBack={goBack}
              onContinue={() => submitSocialAuth('apple')}
            />
          ) : (
            <GoogleProviderMock
              isBusy={isBusy}
              loadingProvider={loadingProvider}
              onBack={goBack}
              onContinue={() => submitSocialAuth('google')}
            />
          )
        ) : (
          <motion.div key={`${step}:${emailFlow}`} className="mx-auto flex min-h-full w-full max-w-[440px] flex-col px-6 pb-8 pt-6"
            initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.2 }}>
            <button type="button" onClick={goBack} disabled={isBusy} aria-label={step === 'passwordSignIn' ? 'Back to guest home' : 'Back'}
              className="-ml-2 mb-5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-neutral-100">
              <ArrowLeft size={24} aria-hidden="true" />
            </button>

            <h1 ref={focusHeading} tabIndex={-1} className="mb-5 text-[29px] font-black leading-tight">
              {step === 'passwordSignIn' ? 'Sign in'
                : step === 'email' ? emailTitles[emailFlow]
                : step === 'code' ? 'Verify your email'
                : emailFlow === 'reset-password' ? 'Reset your password' : 'Create a password'}
            </h1>

            {step === 'passwordSignIn' ? (
              <form className="grid gap-3" onSubmit={submitPassword} noValidate>
                {emailInput}
                <AuthInput label="Password" type="password" value={password} onChange={value => { setPassword(value); clearFeedback(); }}
                  autoComplete="current-password" disabled={isBusy} maxLength={MAX_PREVIEW_PASSWORD_LENGTH} />
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                  <AuthTextButton disabled={isBusy} onClick={() => openEmailFlow('sign-in')}>Sign in with a code</AuthTextButton>
                  <AuthTextButton disabled={isBusy} onClick={() => openEmailFlow('reset-password')}>Forgot password?</AuthTextButton>
                </div>
                <AuthFeedback message={error || message} isError={Boolean(error)} />
                <AuthSubmit disabled={isBusy || !emailValid || !password} busy={isBusy}>Sign in</AuthSubmit>
              </form>
            ) : step === 'email' ? (
              <form className="grid gap-3" onSubmit={submitEmail} noValidate>
                {emailInput}
                {needsTerms && (
                  <label className="flex items-start gap-2.5 text-sm font-medium leading-6 text-neutral-600">
                    <input type="checkbox" checked={acceptedTerms} disabled={isBusy}
                      onChange={event => setAcceptedTerms(event.target.checked)} className="mt-1 h-[18px] w-[18px] shrink-0 accent-[#236247]" />
                    <span>I agree to the <span className="underline">Terms of Service</span> and <span className="underline">Privacy Policy</span>.</span>
                  </label>
                )}
                <AuthFeedback message={error || message} isError={Boolean(error)} />
                <AuthSubmit disabled={isBusy || !emailValid || (needsTerms && !acceptedTerms) || !codePurpose} busy={isBusy}>
                  {emailFlow === 'create-account' ? 'Create account' : 'Send code'}
                </AuthSubmit>
              </form>
            ) : step === 'code' ? (
              <form className="grid gap-3" onSubmit={submitCode} noValidate>
                <p className="break-words text-sm leading-6 text-neutral-600">Enter the 6-digit code for <strong>{email.trim()}</strong>.</p>
                <AuthInput label="Verification code" value={verificationCode}
                  onChange={value => { setVerificationCode(value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
                  inputMode="numeric" placeholder="000000" autoComplete="one-time-code" maxLength={6} disabled={isBusy} />
                {demoCode && <p role="status" className="text-sm font-semibold text-neutral-600">Demo code: {demoCode}</p>}
                <AuthFeedback message={error} isError={Boolean(error)} />
                <AuthSubmit disabled={isBusy || !codePattern.test(verificationCode)} busy={isBusy}>Verify code</AuthSubmit>
                <div className="flex justify-center"><AuthTextButton disabled={isBusy} onClick={() => submitEmail()}>Resend code</AuthTextButton></div>
              </form>
            ) : (
              <form className="grid gap-3" onSubmit={submitPassword} noValidate>
                <AuthInput label="New password" type="password" value={password} onChange={value => { setPassword(value); clearFeedback(); }}
                  autoComplete="new-password" disabled={isBusy} hint={`Use a test password with at least ${MIN_PREVIEW_PASSWORD_LENGTH} characters.`} maxLength={MAX_PREVIEW_PASSWORD_LENGTH} />
                <AuthInput label="Confirm password" type="password" value={confirmation} onChange={value => { setConfirmation(value); clearFeedback(); }}
                  autoComplete="new-password" disabled={isBusy} hint={passwordMatches ? undefined : 'Passwords do not match.'}
                  invalid={!passwordMatches} maxLength={MAX_PREVIEW_PASSWORD_LENGTH} />
                <AuthFeedback message={error} isError={Boolean(error)} />
                <AuthSubmit disabled={isBusy || password.length < MIN_PREVIEW_PASSWORD_LENGTH || password !== confirmation} busy={isBusy}>
                  {emailFlow === 'reset-password' ? 'Reset password' : 'Set password'}
                </AuthSubmit>
              </form>
            )}

            {showSocial && (
              <div className="mt-6">
                <div className="mb-3 flex items-center gap-3 text-sm text-neutral-600 before:h-px before:flex-1 before:bg-neutral-200 after:h-px after:flex-1 after:bg-neutral-200">or</div>
                <div className="grid grid-cols-2 gap-3" role="group" aria-label="Other sign-in options">
                  <button type="button" disabled={isBusy} onClick={() => openProviderFlow('google')} className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-neutral-300 text-sm font-semibold">
                    <Chrome size={18} aria-hidden="true" />Google
                  </button>
                  <button type="button" disabled={isBusy} onClick={() => openProviderFlow('apple')} className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-neutral-300 text-sm font-semibold">
                    <Apple size={18} aria-hidden="true" className="fill-current" />Apple
                  </button>
                </div>
              </div>
            )}

            {(step === 'passwordSignIn' || (step === 'email' && emailFlow !== 'bind')) && (
              <div className="mt-auto flex flex-wrap items-center justify-center gap-x-2 pt-5 text-sm text-neutral-600">
                {step === 'passwordSignIn' ? (
                  <>New to MOVEVI? <AuthTextButton disabled={isBusy} onClick={() => openEmailFlow('create-account')}>Create account</AuthTextButton></>
                ) : (
                  <>Already have an account? <AuthTextButton disabled={isBusy} onClick={showPasswordSignIn}>Sign in</AuthTextButton></>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

interface AuthInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  type?: 'text' | 'email' | 'password';
  inputMode?: 'numeric';
  placeholder?: string;
  maxLength?: number;
  hint?: string;
  invalid?: boolean;
  disabled: boolean;
}

function AuthInput({ label, value, onChange, type = 'text', hint, invalid, ...inputProps }: AuthInputProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const protect = type === 'password';
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold">{label}</label>
      <div className="relative">
        <input {...inputProps} id={id} type={protect && visible ? 'text' : type} value={value} onChange={event => onChange(event.target.value)}
          aria-invalid={invalid || undefined} aria-describedby={hint ? id + '-hint' : undefined}
          autoCapitalize="none" spellCheck={false}
          className={`h-[52px] w-full rounded-lg border bg-neutral-50 px-3 text-base outline-none focus:border-[#236247] focus:ring-2 focus:ring-[#236247]/20 ${protect ? 'pr-12' : ''} ${invalid ? 'border-red-600' : 'border-neutral-300'}`} />
        {protect && (
          <button type="button" onClick={() => setVisible(!visible)} disabled={inputProps.disabled}
            aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`} aria-controls={id}
            className="absolute inset-y-1 right-1 flex w-11 items-center justify-center rounded-md text-neutral-600">
            {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        )}
      </div>
      {hint && <p id={id + '-hint'} className={`mt-1.5 text-sm ${invalid ? 'text-red-700' : 'text-neutral-600'}`}>{hint}</p>}
    </div>
  );
}

function AuthSubmit({ disabled, busy, children }: { disabled: boolean; busy: boolean; children: ReactNode }) {
  return (
    <button type="submit" disabled={disabled} aria-busy={busy}
      className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-lg bg-[#11170f] px-3 text-base font-bold! text-white disabled:bg-neutral-200 disabled:text-neutral-600">
      {busy && <Loader2 size={17} className="animate-spin" aria-hidden="true" />}{children}
    </button>
  );
}

function AuthTextButton({ onClick, disabled, children }: { onClick: () => void; disabled: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="min-h-11 rounded-md text-sm! font-semibold! text-[#236247] hover:underline disabled:text-neutral-500">
      {children}
    </button>
  );
}

interface ProviderMockProps {
  isBusy: boolean;
  loadingProvider: AuthProvider | 'email' | null;
  onBack: () => void;
  onContinue: () => void;
}

function AppleProviderMock({ isBusy, loadingProvider, onBack, onContinue }: ProviderMockProps) {
  return (
    <motion.div
      key="apple-provider"
      className="relative min-h-full overflow-hidden bg-[#eeeeef] text-[#111111]"
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 12 }}
      transition={{ duration: 0.2 }}
    >
      <div className="pointer-events-none min-h-full px-7 pb-8 pt-14 opacity-40 blur-[1px]">
        <div className="flex flex-1 flex-col items-center">
          <div className="mt-9 flex h-20 w-20 items-center justify-center rounded-[28px] bg-[#11170f] text-[#65F06D]">
            <Orbit size={46} strokeWidth={3} />
          </div>
          <h1 className="mt-11 text-center text-[40px] font-black leading-[1.12] tracking-normal text-[#11170f]">
            MOVEVI
          </h1>
          <p className="mt-5 max-w-[320px] text-center text-[22px] font-black leading-[1.35] tracking-normal text-[#11170f]">
            Put the world on your treadmill.
          </p>
          <div className="mt-16 w-full space-y-4">
            <div className="h-16 rounded-full bg-[#f3f3f3]" />
            <div className="h-16 rounded-full bg-[#f3f3f3]" />
            <div className="h-16 rounded-full bg-[#f3f3f3]" />
          </div>
        </div>
      </div>

      <div className="absolute inset-0 bg-white/45" />

      <motion.div
        className="absolute inset-x-0 bottom-0 rounded-t-[30px] bg-white px-6 pb-7 pt-7 shadow-[0_-16px_42px_rgba(0,0,0,0.16)]"
        initial={{ y: 120 }}
        animate={{ y: 0 }}
        transition={{ type: 'spring', damping: 24, stiffness: 260 }}
      >
        <div className="mb-7 flex items-center justify-between">
          <h2 className="text-[22px] font-black leading-[1.25] tracking-normal text-black">Sign in with Apple</h2>
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f4f4f5] text-black transition active:scale-95"
            aria-label="Close Apple sign-in"
          >
            <X size={24} strokeWidth={2.4} />
          </button>
        </div>

        <div className="flex items-start gap-3.5">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#11170f] text-[#65F06D] shadow-sm">
            <Orbit size={38} strokeWidth={3} />
          </div>
          <p className="pt-0.5 text-[16px] font-medium leading-[1.5] tracking-normal text-[#1f1f1f]">
            Use your Apple account to continue to MOVEVI. You may be asked to link an email after authorization.
          </p>
        </div>

        <div className="mt-7 flex h-16 items-center gap-3.5 rounded-3xl bg-[#f1f1f2] px-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#d8d8db] text-[#1f1f1f]">
            <User size={23} strokeWidth={2.5} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-black text-black">Name</p>
            <p className="text-[15px] font-medium text-neutral-500">Mia Liu</p>
          </div>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={onContinue}
          className="mt-7 flex h-14 w-full items-center justify-center gap-3 rounded-full bg-black text-[18px] font-black text-white transition active:scale-[0.99] disabled:bg-neutral-200 disabled:text-neutral-400"
        >
          {loadingProvider === 'apple' ? <Loader2 size={21} className="animate-spin" /> : null}
          Continue
        </button>
      </motion.div>
    </motion.div>
  );
}

function GoogleProviderMock({ isBusy, loadingProvider, onBack, onContinue }: ProviderMockProps) {
  return (
    <motion.div
      key="google-provider"
      className="flex min-h-full flex-col bg-[#f4f4f4] text-[#202124]"
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 12 }}
      transition={{ duration: 0.2 }}
    >
      <div className="mx-0 mt-12 flex flex-1 flex-col rounded-t-[32px] bg-white shadow-[0_-12px_34px_rgba(0,0,0,0.10)]">
        <div className="flex h-20 items-center justify-between px-6">
          <button
            type="button"
            onClick={onBack}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#202124] shadow-[0_4px_18px_rgba(0,0,0,0.08)] transition active:scale-95"
            aria-label="Close Google sign-in"
          >
            <X size={24} strokeWidth={2.2} />
          </button>
          <p className="text-[18px] font-black tracking-normal text-[#202124]">accounts.google.com</p>
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#202124] shadow-[0_4px_18px_rgba(0,0,0,0.08)]">
            <PanelTop size={24} strokeWidth={2.2} />
          </div>
        </div>

        <div className="flex h-20 items-center gap-4 border-b border-[#d4d4d4] px-6">
          <span className="flex h-9 w-9 items-center justify-center text-[36px] font-black leading-none tracking-[-0.08em]">
            <span className="text-[#4285f4]">G</span>
          </span>
          <p className="text-[18px] font-semibold text-[#3c4043]">Sign in with Google</p>
        </div>

        <div className="flex flex-1 flex-col px-7 pb-7 pt-12">
          <div className="mb-16">
            <div className="mb-8 flex h-20 w-20 items-center justify-center rounded-[24px] bg-[#11170f] text-[#65F06D]">
              <Orbit size={48} strokeWidth={3} />
            </div>
            <h2 className="text-[42px] font-normal leading-[1.12] tracking-normal text-[#202124]">Sign in</h2>
            <p className="mt-6 text-[21px] font-normal leading-tight text-[#202124]">
              Continue to <span className="font-semibold text-[#1a73e8]">MOVEVI</span>
            </p>
          </div>

          <label className="block">
            <input
              placeholder="Email or phone"
              className="h-[68px] w-full rounded-none border-2 border-[#5f6368] bg-white px-4 text-[22px] font-normal text-[#202124] outline-none transition placeholder:text-[#5f6368] focus:border-[#1a73e8]"
            />
          </label>

          <button type="button" className="mt-6 self-start text-[19px] font-semibold text-[#1a73e8]">
            Forgot email?
          </button>

          <p className="mt-16 text-[17px] font-normal leading-relaxed text-[#3c4043]">
            Before using MOVEVI, review this app's <span className="font-semibold text-[#1a73e8]">Privacy Policy</span> and{' '}
            <span className="font-semibold text-[#1a73e8]">Terms of Service</span>.
          </p>

          <div className="mt-auto flex items-center justify-between pt-10">
            <button type="button" className="text-[19px] font-semibold text-[#1a73e8]">
              Create account
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={onContinue}
              className="flex h-[52px] min-w-[116px] items-center justify-center gap-2.5 rounded-full bg-[#0b57d0] px-7 text-[19px] font-semibold text-white transition active:scale-[0.99] disabled:bg-neutral-200 disabled:text-neutral-400"
            >
              {loadingProvider === 'google' ? <Loader2 size={20} className="animate-spin" /> : null}
              Next
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

interface AuthFeedbackProps {
  message: string;
  isError: boolean;
}

function AuthFeedback({ message, isError }: AuthFeedbackProps) {
  if (!message) return null;

  return (
    <motion.div
      role={isError ? 'alert' : 'status'}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold ${
        isError ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'
      }`}
    >
      {isError ? <AlertCircle size={17} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={17} className="mt-0.5 shrink-0" />}
      <span>{message}</span>
    </motion.div>
  );
}
