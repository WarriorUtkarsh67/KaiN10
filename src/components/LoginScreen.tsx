import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowLeft,
  Shield,
  Lock,
  User,
  Loader2,
  UserPlus,
  LogIn,
  KeyRound,
  Copy,
  Check,
  Eye,
  EyeOff,
} from 'lucide-react';
import { KaiChatLogo } from './KaiChatLogo';
import { PWAInstallButton, APKDownloadButton } from './PWAInstallButton';
import {
  authenticateWithUsernameAndPassword,
  getRecoveryOptions,
  resetPasswordWithRecovery,
  SECURITY_QUESTIONS,
} from '../firebase';
import { UserProfile } from '../types';

interface LoginScreenProps {
  onLoginSuccess: (user: UserProfile) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [securityQuestion, setSecurityQuestion] = useState(SECURITY_QUESTIONS[0]);
  const [securityAnswer, setSecurityAnswer] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // One-time recovery code display right after signup
  const [pendingUser, setPendingUser] = useState<UserProfile | null>(null);
  const [signupRecoveryCode, setSignupRecoveryCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Forgot Password flow state
  const [isForgotMode, setIsForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState<'lookup' | 'verify' | 'done'>('lookup');
  const [forgotUsername, setForgotUsername] = useState('');
  const [forgotDisplayName, setForgotDisplayName] = useState('');
  const [forgotQuestion, setForgotQuestion] = useState<string | null>(null);
  const [forgotHasCode, setForgotHasCode] = useState(false);
  const [forgotMethod, setForgotMethod] = useState<'question' | 'code'>('question');
  const [forgotProof, setForgotProof] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [rotatedRecoveryCode, setRotatedRecoveryCode] = useState<string | null>(null);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const resetForgotState = () => {
    setIsForgotMode(false);
    setForgotStep('lookup');
    setForgotQuestion(null);
    setForgotHasCode(false);
    setForgotProof('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setRotatedRecoveryCode(null);
    setError('');
    setCopiedCode(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUser = username.trim();
    if (!trimmedUser) {
      setError('Please enter a username.');
      return;
    }
    if (trimmedUser.length < 2) {
      setError('Username must be at least 2 characters.');
      return;
    }
    if (!password) {
      setError('Please enter a password.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await authenticateWithUsernameAndPassword(
        trimmedUser,
        password,
        isRegisterMode,
        isRegisterMode && securityAnswer.trim()
          ? { securityQuestion, securityAnswer: securityAnswer.trim() }
          : undefined
      );

      if (result.success && result.user) {
        if (isRegisterMode && result.recoveryCode) {
          setPendingUser(result.user);
          setSignupRecoveryCode(result.recoveryCode);
          setCopiedCode(false);
        } else {
          onLoginSuccess(result.user);
        }
      } else {
        setError(result.error || 'Authentication failed.');
      }
    } catch {
      setError('Failed to connect to authentication service.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickRegister = async () => {
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) return;
    setLoading(true);
    setError('');
    try {
      const result = await authenticateWithUsernameAndPassword(
        trimmedUser,
        password,
        true,
        securityAnswer.trim()
          ? { securityQuestion, securityAnswer: securityAnswer.trim() }
          : undefined
      );
      if (result.success && result.user) {
        if (result.recoveryCode) {
          setPendingUser(result.user);
          setSignupRecoveryCode(result.recoveryCode);
          setCopiedCode(false);
        } else {
          onLoginSuccess(result.user);
        }
      } else {
        setError(result.error || 'Registration failed.');
      }
    } catch {
      setError('Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLookupAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = forgotUsername.trim();
    if (!target) {
      setError('Please enter your username.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await getRecoveryOptions(target);
      if (!res.success) {
        setError(res.error || 'Account not found.');
        return;
      }

      if (!res.securityQuestion && !res.hasRecoveryCode) {
        setError(
          'No recovery question or code is set on this account. Ask the admin for help, or set one in Profile after signing in.'
        );
        return;
      }

      setForgotDisplayName(res.username || target);
      setForgotQuestion(res.securityQuestion || null);
      setForgotHasCode(Boolean(res.hasRecoveryCode));
      setForgotMethod(res.securityQuestion ? 'question' : 'code');
      setForgotProof('');
      setForgotStep('verify');
    } catch {
      setError('Failed to look up account.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotProof.trim()) {
      setError(
        forgotMethod === 'question'
          ? 'Please answer your security question.'
          : 'Please enter your recovery code.'
      );
      return;
    }
    if (forgotNewPassword.length < 4) {
      setError('New password must be at least 4 characters.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await resetPasswordWithRecovery(
        forgotUsername.trim(),
        forgotMethod,
        forgotProof.trim(),
        forgotNewPassword
      );
      if (!res.success) {
        setError(res.error || 'Could not reset password.');
        return;
      }

      setRotatedRecoveryCode(res.newRecoveryCode || null);
      setUsername(forgotDisplayName || forgotUsername.trim());
      setPassword('');
      setCopiedCode(false);
      setForgotStep('done');
    } catch {
      setError('Failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  // Post-signup one-time recovery code card
  if (pendingUser && signupRecoveryCode) {
    return (
      <div className="relative min-h-dvh w-full flex flex-col items-center justify-center px-4 py-8 sm:p-6 bg-transparent text-[#F5F5F7] overflow-y-auto select-none">
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.34, 1.56, 0.64, 1] }}
          className="relative z-10 w-full max-w-sm p-6 glass-modal liquid-shimmer-ring space-y-5 text-center"
        >
          <div className="w-12 h-12 rounded-full bg-[#0A84FF]/20 border border-[#0A84FF]/40 flex items-center justify-center mx-auto shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]">
            <KeyRound className="w-6 h-6 text-[#64D2FF]" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold tracking-[-0.02em] text-[#F5F5F7]">Save Your Recovery Code</h2>
            <p className="text-xs text-[#F5F5F7]/70 leading-relaxed">
              Keep this one-time code safe. You can use it in <strong className="text-white">Forgot password?</strong> if you ever forget your password.
            </p>
          </div>
          <div className="p-3.5 rounded-[16px] glass-field flex items-center justify-between gap-2">
            <span className="font-mono text-base font-bold tracking-wider text-[#64D2FF] select-all">
              {signupRecoveryCode}
            </span>
            <button
              type="button"
              onClick={() => handleCopy(signupRecoveryCode)}
              className="w-9 h-9 rounded-full glass-btn-secondary flex items-center justify-center cursor-pointer"
              title="Copy recovery code"
            >
              {copiedCode ? <Check className="w-4 h-4 text-[#30D158]" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
          <button
            type="button"
            onClick={() => onLoginSuccess(pendingUser)}
            className="w-full py-3.5 px-6 text-sm font-semibold glass-btn-primary cursor-pointer flex items-center justify-center gap-2"
          >
            <span>I saved it, Open Kai Chat</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="relative min-h-dvh w-full flex flex-col items-center justify-center px-4 py-8 sm:p-6 bg-transparent text-[#F5F5F7] overflow-y-auto select-none">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-[400px] p-5 sm:p-7 glass-panel liquid-shimmer-ring flex flex-col items-center text-center space-y-5 sm:space-y-6"
      >
        {/* Centered Kai Chat Logo + Tagline */}
        <div className="flex flex-col items-center">
          <div className="transition-transform hover:scale-105 duration-300">
            <KaiChatLogo size="xl" withGlow={true} />
          </div>
          <h1 className="mt-3.5 text-[22px] font-bold tracking-[-0.03em] text-[#F5F5F7]">
            Kai Chat
          </h1>
          <p className="mt-1 text-[14px] font-medium text-[#F5F5F7]/65 tracking-tight">
            Simple, private messaging.
          </p>
        </div>

        {isForgotMode ? (
          <div className="w-full p-4 rounded-[20px] bg-black/20 border border-white/14 space-y-4 text-left">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#64D2FF]" />
                <h2 className="text-sm font-semibold text-[#F5F5F7]">Reset Password</h2>
              </div>
              <button
                type="button"
                onClick={resetForgotState}
                className="text-xs text-[#F5F5F7]/65 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            </div>

            {forgotStep === 'lookup' && (
              <form onSubmit={handleLookupAccount} className="space-y-3">
                <p className="text-xs text-[#F5F5F7]/65 leading-relaxed">
                  Enter your username to recover access with your security question or recovery code.
                </p>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#F5F5F7]/50" />
                  <input
                    type="text"
                    autoFocus
                    value={forgotUsername}
                    onChange={(e) => {
                      setForgotUsername(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Your username..."
                    className="w-full pl-10 pr-4 py-3 text-sm rounded-full glass-field placeholder:text-[#F5F5F7]/45"
                  />
                </div>
                {error && (
                  <div className="p-2.5 rounded-[14px] bg-[#FF453A]/15 border border-[#FF453A]/35 text-xs text-[#FFD2CF]">
                    {error}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 font-semibold text-sm glass-btn-primary cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Find Account</span>}
                </button>
              </form>
            )}

            {forgotStep === 'verify' && (
              <form onSubmit={handleResetPassword} className="space-y-3">
                <p className="text-xs text-[#F5F5F7]/75">
                  Account: <strong className="text-white">{forgotDisplayName}</strong>
                </p>

                {forgotQuestion && forgotHasCode && (
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-black/25 border border-white/14">
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMethod('question');
                        setForgotProof('');
                        setError('');
                      }}
                      className={`py-1.5 text-[11px] font-semibold rounded-full cursor-pointer transition-all ${
                        forgotMethod === 'question'
                          ? 'bg-gradient-to-r from-[#0A84FF] to-[#5E5CE6] text-white shadow-sm'
                          : 'text-[#F5F5F7]/65 hover:text-white'
                      }`}
                    >
                      Security Question
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMethod('code');
                        setForgotProof('');
                        setError('');
                      }}
                      className={`py-1.5 text-[11px] font-semibold rounded-full cursor-pointer transition-all ${
                        forgotMethod === 'code'
                          ? 'bg-gradient-to-r from-[#0A84FF] to-[#5E5CE6] text-white shadow-sm'
                          : 'text-[#F5F5F7]/65 hover:text-white'
                      }`}
                    >
                      Recovery Code
                    </button>
                  </div>
                )}

                {forgotMethod === 'question' && forgotQuestion ? (
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-[#F5F5F7]/75 block">{forgotQuestion}</label>
                    <input
                      type="text"
                      value={forgotProof}
                      onChange={(e) => {
                        setForgotProof(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="Your answer..."
                      className="w-full px-4 py-2.5 text-sm rounded-full glass-field placeholder:text-[#F5F5F7]/45"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-[#F5F5F7]/75 block">One-Time Recovery Code</label>
                    <input
                      type="text"
                      value={forgotProof}
                      onChange={(e) => {
                        setForgotProof(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="KAI-XXXX-XXXX"
                      className="w-full px-4 py-2.5 text-sm font-mono uppercase rounded-full glass-field placeholder:text-[#F5F5F7]/45"
                    />
                  </div>
                )}

                <div className="space-y-2 pt-1">
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={forgotNewPassword}
                      onChange={(e) => {
                        setForgotNewPassword(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="New password (min 4 chars)..."
                      className="w-full px-4 pr-10 py-2.5 text-sm rounded-full glass-field placeholder:text-[#F5F5F7]/45"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#F5F5F7]/55 hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={forgotConfirmPassword}
                    onChange={(e) => {
                      setForgotConfirmPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Confirm new password..."
                    className="w-full px-4 py-2.5 text-sm rounded-full glass-field placeholder:text-[#F5F5F7]/45"
                  />
                </div>

                {error && (
                  <div className="p-2.5 rounded-[14px] bg-[#FF453A]/15 border border-[#FF453A]/35 text-xs text-[#FFD2CF]">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 font-semibold text-sm glass-btn-primary cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Reset Password</span>}
                </button>
              </form>
            )}

            {forgotStep === 'done' && (
              <div className="space-y-3 text-center">
                <div className="p-3 rounded-[14px] bg-[#30D158]/15 border border-[#30D158]/35 text-[#B9F6CA] text-xs">
                  Password updated! You can now sign in with your new password.
                </div>

                {rotatedRecoveryCode && (
                  <div className="space-y-1.5 text-left">
                    <p className="text-[11px] text-[#F5F5F7]/75">
                      Your previous recovery code was used. Save this new one:
                    </p>
                    <div className="p-3 rounded-[14px] glass-field flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-[#64D2FF] select-all">
                        {rotatedRecoveryCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(rotatedRecoveryCode)}
                        className="w-8 h-8 rounded-full glass-btn-secondary flex items-center justify-center cursor-pointer"
                      >
                        {copiedCode ? <Check className="w-3.5 h-3.5 text-[#30D158]" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={resetForgotState}
                  className="w-full py-3 font-semibold text-sm glass-btn-primary cursor-pointer"
                >
                  Back to Login
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Segmented Glass Auth Mode Tabs */}
            <div className="w-full grid grid-cols-2 p-1 rounded-full bg-black/25 border border-white/14">
              <button
                type="button"
                onClick={() => {
                  setIsRegisterMode(false);
                  setError('');
                }}
                className={`py-2 text-xs font-semibold rounded-full flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  !isRegisterMode
                    ? 'bg-white/16 text-white border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                    : 'text-[#F5F5F7]/65 hover:text-white border border-transparent'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRegisterMode(true);
                  setError('');
                }}
                className={`py-2 text-xs font-semibold rounded-full flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  isRegisterMode
                    ? 'bg-white/16 text-white border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                    : 'text-[#F5F5F7]/65 hover:text-white border border-transparent'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Create Account</span>
              </button>
            </div>

            {/* Username & Password Auth */}
            <form onSubmit={handleSubmit} className="w-full space-y-3.5 pt-1">
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#F5F5F7]/50" />
                <input
                  type="text"
                  autoFocus
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError('');
                  }}
                  maxLength={24}
                  placeholder={isRegisterMode ? 'Pick a username...' : 'Username...'}
                  className="w-full pl-11 pr-4 py-3.5 text-sm font-medium rounded-full glass-field placeholder:text-[#F5F5F7]/45"
                />
              </div>

              <div className="space-y-1.5 text-left">
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#F5F5F7]/50" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Password..."
                    className="w-full pl-11 pr-10 py-3.5 text-sm font-medium rounded-full glass-field placeholder:text-[#F5F5F7]/45"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#F5F5F7]/55 hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {!isRegisterMode && (
                  <div className="flex justify-end pr-1">
                    <button
                      type="button"
                      onClick={() => {
                        setForgotUsername(username.trim());
                        setForgotStep('lookup');
                        setError('');
                        setIsForgotMode(true);
                      }}
                      className="text-xs text-[#64D2FF] hover:underline font-medium cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}
              </div>

              {/* Optional Security Question on Signup */}
              {isRegisterMode && (
                <div className="space-y-2 p-3.5 rounded-[18px] bg-black/22 border border-white/14 text-left">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#F5F5F7]/55 block">
                    Password Recovery Question (Optional)
                  </span>
                  <select
                    value={securityQuestion}
                    onChange={(e) => setSecurityQuestion(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-[12px] glass-field text-[#F5F5F7]"
                  >
                    {SECURITY_QUESTIONS.map((q) => (
                      <option key={q} value={q} className="bg-[#161622] text-white">
                        {q}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={securityAnswer}
                    onChange={(e) => setSecurityAnswer(e.target.value)}
                    placeholder="Your answer (saved securely)..."
                    className="w-full px-3 py-2 text-xs rounded-[12px] glass-field placeholder:text-[#F5F5F7]/45"
                  />
                </div>
              )}

              {error && (
                <div className="p-3 rounded-[16px] bg-[#FF453A]/15 border border-[#FF453A]/35 text-xs text-[#FFD2CF] font-medium text-left space-y-1.5">
                  <div>{error}</div>
                  {error === 'Account does not exist.' && (
                    <button
                      type="button"
                      onClick={handleQuickRegister}
                      className="text-xs text-[#64D2FF] hover:underline font-semibold block cursor-pointer"
                    >
                      Create new Kai Chat account as "{username.trim()}"
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-6 font-semibold text-sm glass-btn-primary cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>{isRegisterMode ? 'Create Account' : 'Sign In'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </>
        )}

        {/* Bottom security note, install button & creator credits */}
        <div className="space-y-2.5 text-center">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <PWAInstallButton variant="compact" />
            <APKDownloadButton variant="compact" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-center gap-2 text-xs text-[#F5F5F7]/50">
              <Shield className="w-3.5 h-3.5 text-[#64D2FF]" />
              <span>privacy matters...</span>
            </div>
            <p className="text-[11px] text-[#F5F5F7]/55">
              Created by <span className="text-[#F5F5F7]/90 font-medium">Utkarsh Singh (warrior)</span>
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
