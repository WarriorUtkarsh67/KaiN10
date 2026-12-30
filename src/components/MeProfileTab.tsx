import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LogOut,
  Volume2,
  VolumeX,
  Check,
  Sparkles,
  Edit3,
  Camera,
  Upload,
  Trash2,
  X,
  AlertTriangle,
  Loader2,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  Copy,
  Menu,
  Grid3X3,
  Bookmark,
  Film,
  Heart,
} from 'lucide-react';
import { UserProfile, FeedPost, isCreator } from '../types';
import { getChatMediaUrl } from '../lib/appwrite';
import { sound } from '../utils/sound';
import { CreatorBadge } from './CreatorBadge';
import {
  deleteUserAccountFromFirestore,
  changeUserDisplayName,
  changeUserPassword,
  updateAccountRecovery,
  SECURITY_QUESTIONS,
} from '../firebase';

interface MeProfileTabProps {
  currentUser: UserProfile;
  posts?: FeedPost[];
  onOpenFeed?: () => void;
  onUpdateUser: (updated: Partial<UserProfile>) => void;
  onLogout: () => void;
  onAccountDeleted?: () => void;
  onOpenDrawer?: () => void;
}

const PRESET_AVATARS = [
  {
    name: 'Cosmic Glow',
    url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=256&h=256&fit=crop&crop=faces',
  },
  {
    name: 'Matrix Tech',
    url: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=256&h=256&fit=crop&crop=faces',
  },
  {
    name: 'Neural Node',
    url: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=256&h=256&fit=crop&crop=faces',
  },
  {
    name: 'Neon Horizon',
    url: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=256&h=256&fit=crop&crop=faces',
  },
  {
    name: 'Alpha Core',
    url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=256&h=256&fit=crop&crop=faces',
  },
  {
    name: 'Quantum Spark',
    url: 'https://images.unsplash.com/photo-1628157582853-a796fa650a6a?w=256&h=256&fit=crop&crop=faces',
  },
  {
    name: 'Holo Prism',
    url: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=256&h=256&fit=crop&crop=faces',
  },
  {
    name: 'Classic Studio',
    url: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=256&h=256&fit=crop&crop=faces',
  },
];

export const MeProfileTab: React.FC<MeProfileTabProps> = ({
  currentUser,
  posts = [],
  onOpenFeed,
  onUpdateUser,
  onLogout,
  onAccountDeleted,
  onOpenDrawer,
}) => {
  const [profileGridTab, setProfileGridTab] = useState<'posts' | 'saved'>('posts');
  const [soundEnabled, setSoundEnabled] = useState(sound.isEnabled());
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [bioInput, setBioInput] = useState(currentUser.bio || "Hey there! I'm on kai-chat.");
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [usernameInput, setUsernameInput] = useState(currentUser.username);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isEditingPassword, setIsEditingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isEditingRecovery, setIsEditingRecovery] = useState(false);
  const [recoveryQuestion, setRecoveryQuestion] = useState(SECURITY_QUESTIONS[0]);
  const [recoveryAnswer, setRecoveryAnswer] = useState('');
  const [isSavingRecovery, setIsSavingRecovery] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [copiedRecoveryCode, setCopiedRecoveryCode] = useState(false);
  const [showPresetModal, setShowPresetModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isEditingBio && currentUser.bio !== undefined) {
      setBioInput(currentUser.bio || "Hey there! I'm on kai-chat.");
    }
  }, [currentUser.bio, isEditingBio]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const initials = currentUser.username
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const showToast = (msg: string) => {
    setStatusNotice(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setStatusNotice(null), 3000);
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    sound.setEnabled(next);
    if (next) sound.playSend();
  };

  const handleSaveBio = () => {
    onUpdateUser({ bio: bioInput.trim() });
    setIsEditingBio(false);
    showToast('Status updated successfully.');
  };

  const handleSaveProfile = async () => {
    const trimmedName = usernameInput.trim();
    if (trimmedName.length < 2) {
      setProfileError('Name must be at least 2 characters.');
      return;
    }

    setIsSavingProfile(true);
    setProfileError(null);

    try {
      const result = await changeUserDisplayName(currentUser.id, trimmedName);
      if (!result.success) {
        setProfileError(result.error || 'Could not update name.');
        return;
      }

      onUpdateUser({
        username: result.username || trimmedName,
      });
      setIsEditingProfile(false);
      sound.playSend();
      showToast('Display name updated successfully!');
    } catch (err: any) {
      setProfileError(err?.message || 'Failed to update profile.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSavePassword = async () => {
    setPasswordError(null);
    if (!currentPassword) {
      setPasswordError('Enter your current password.');
      return;
    }
    if (newPassword.length < 4) {
      setPasswordError('New password must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setIsSavingPassword(true);
    try {
      const result = await changeUserPassword(
        currentUser.id,
        currentPassword,
        newPassword
      );
      if (!result.success) {
        setPasswordError(result.error || 'Could not change password.');
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setIsEditingPassword(false);
      sound.playSend();
      showToast('Password changed successfully!');
    } catch (err: any) {
      setPasswordError(err?.message || 'Failed to change password.');
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleSaveRecoveryQuestion = async () => {
    setRecoveryError(null);
    if (recoveryAnswer.trim().length < 2) {
      setRecoveryError('Answer must be at least 2 characters.');
      return;
    }
    setIsSavingRecovery(true);
    try {
      const res = await updateAccountRecovery(currentUser.id, {
        securityQuestion: recoveryQuestion,
        securityAnswer: recoveryAnswer.trim(),
      });
      if (!res.success) {
        setRecoveryError(res.error || 'Could not save security question.');
        return;
      }
      setRecoveryAnswer('');
      setIsEditingRecovery(false);
      sound.playSend();
      showToast('Security question updated!');
    } catch (err: any) {
      setRecoveryError(err?.message || 'Failed to save security question.');
    } finally {
      setIsSavingRecovery(false);
    }
  };

  const handleGenerateRecoveryCode = async () => {
    setRecoveryError(null);
    setIsSavingRecovery(true);
    try {
      const res = await updateAccountRecovery(currentUser.id, { regenerateCode: true });
      if (!res.success || !res.recoveryCode) {
        setRecoveryError(res.error || 'Could not generate recovery code.');
        return;
      }
      setGeneratedCode(res.recoveryCode);
      setCopiedRecoveryCode(false);
      sound.playSend();
      showToast('New recovery code generated — save it safely!');
    } catch (err: any) {
      setRecoveryError(err?.message || 'Failed to generate recovery code.');
    } finally {
      setIsSavingRecovery(false);
    }
  };

  const handleOpenDeleteModal = () => {
    setDeleteError(null);
    setShowDeleteModal(true);
  };

  const handleConfirmDeleteAccount = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      await deleteUserAccountFromFirestore(currentUser.id, currentUser.username);
      try {
        localStorage.removeItem('kai_chat_user');
        localStorage.removeItem('kai_chat_session_id');
        localStorage.removeItem('kai_n10_user');
        localStorage.removeItem('kai_n10_session_id');
        localStorage.removeItem(`kai_sent_reqs_${currentUser.username}`);
        localStorage.removeItem(`kai_sent_reqs_${currentUser.id}`);
      } catch {}
      setShowDeleteModal(false);
      if (onAccountDeleted) {
        onAccountDeleted();
      } else {
        onLogout();
      }
    } catch (err: any) {
      console.error('Delete account error:', err);
      setDeleteError(err?.message || 'Failed to delete account. Please try again.');
      setIsDeleting(false);
    }
  };



  // Resize and compress image to lightweight base64 data URL
  const resizeImageToDataUrl = (file: File, maxDim = 256): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          if (width > height) {
            if (width > maxDim) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            }
          } else {
            if (height > maxDim) {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(e.target?.result as string);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.onerror = () => reject(new Error('Failed to load image'));
        img.src = e.target?.result as string;
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file.');
      return;
    }

    try {
      setIsUploading(true);
      const dataUrl = await resizeImageToDataUrl(file, 256);
      onUpdateUser({ avatarUrl: dataUrl });
      sound.playSend();
      showToast('Profile picture updated successfully!');
    } catch {
      showToast('Failed to process image.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSelectPreset = (url: string) => {
    onUpdateUser({ avatarUrl: url });
    setShowPresetModal(false);
    sound.playSend();
    showToast('Profile picture updated!');
  };

  const handleRemovePhoto = () => {
    onUpdateUser({ avatarUrl: '' });
    sound.playSend();
    showToast('Profile picture removed. Reverted to initial badge.');
  };

  return (
    <div className="flex flex-col h-full w-full bg-transparent text-[#F5F5F7] overflow-y-auto relative">
      {/* Hidden file input for avatar photo upload */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*"
        className="hidden"
      />

      {/* 64px Glass Header */}
      <header className="h-14 sm:h-16 px-3 sm:px-6 shrink-0 glass-header flex items-center justify-between gap-2 z-10 select-none">
        <div className="flex items-center gap-2 min-w-0">
          {onOpenDrawer && (
            <button
              type="button"
              onClick={onOpenDrawer}
              className="w-9 h-9 -ml-1 rounded-full glass-btn-ghost flex items-center justify-center md:hidden cursor-pointer shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-[18px] h-[18px]" />
            </button>
          )}
          <div className="min-w-0">
            <h2 className="text-[16px] sm:text-[17px] font-semibold tracking-[-0.02em] text-[#F5F5F7] truncate">
              Profile
            </h2>
            <p className="text-[11px] text-[#F5F5F7]/65 truncate">Account &amp; Preferences</p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* iOS-style 51x31 Glass Toggle for Audio */}
          <div className="flex items-center gap-2">
            <span className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-[#F5F5F7]/70">
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#64D2FF]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[#F5F5F7]/45" />
              )}
              <span>{soundEnabled ? 'Audio' : 'Muted'}</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={soundEnabled}
              aria-label={soundEnabled ? 'Mute audio cues' : 'Enable audio cues'}
              data-checked={soundEnabled ? 'true' : 'false'}
              onClick={handleToggleSound}
              className="ios-toggle"
            >
              <span className="ios-toggle-thumb" />
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notice */}
      <AnimatePresence>
        {statusNotice && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mx-4 sm:mx-6 mt-4 px-4 py-3 rounded-[16px] bg-[#0A84FF]/20 backdrop-blur-md border border-[#0A84FF]/35 text-[#F5F5F7] text-xs flex items-center justify-between shadow-lg z-20"
          >
            <span>{statusNotice}</span>
            <button onClick={() => setStatusNotice(null)} className="text-[#F5F5F7]/70 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Profile Body */}
      <div className="flex-1 max-w-xl mx-auto w-full p-4 sm:p-6 space-y-6 flex flex-col justify-between">
        <div className="space-y-5">
          {/* Top Profile Glass Card */}
          <div className="p-6 glass-panel flex flex-col items-center text-center relative overflow-hidden">
            {/* Soft Refractive Glow */}
            <div
              className="absolute -top-14 -right-14 w-44 h-44 rounded-full pointer-events-none opacity-25"
              style={{
                background: 'radial-gradient(circle, #0A84FF 0%, transparent 70%)',
              }}
            />

            {/* Large Avatar */}
            <div className="relative mb-3.5">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="w-24 h-24 rounded-full flex items-center justify-center font-bold text-3xl text-white glass-avatar-ring relative overflow-hidden group cursor-pointer"
                style={{ backgroundColor: currentUser.avatarColor || '#0A84FF' }}
                title="Click to upload a profile picture"
              >
                {currentUser.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.username}
                    className="w-full h-full object-cover rounded-full"
                  />
                ) : (
                  initials
                )}

                <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] rounded-full flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white text-[10px] font-semibold gap-0.5 select-none">
                  <Camera className="w-5 h-5 text-white" />
                  <span>{isUploading ? 'Loading...' : 'Upload'}</span>
                </div>
              </div>

              <span
                className="absolute bottom-1 right-1 w-5 h-5 rounded-full online-glow border-[3px] border-[#161622] pointer-events-none"
                title="Online"
              />
            </div>

            {/* Profile Picture Actions */}
            <div className="flex items-center justify-center gap-2 mb-4 flex-wrap">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="px-3.5 py-1.5 text-xs font-medium glass-btn-secondary flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#64D2FF]" />
                <span>Upload Photo</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPresetModal(true)}
                className="px-3.5 py-1.5 text-xs font-medium glass-btn-secondary flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FFD60A]" />
                <span>Presets</span>
              </button>

              {currentUser.avatarUrl && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="p-2 rounded-full bg-[#FF453A]/15 hover:bg-[#FF453A]/25 border border-[#FF453A]/30 text-[#FF6961] transition-all cursor-pointer"
                  title="Remove custom profile picture"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Username + Creator Badge */}
            <div className="flex items-center justify-center gap-2">
              <h3 className="text-2xl font-semibold tracking-[-0.02em] text-[#F5F5F7]">
                {currentUser.username}
              </h3>
              {isCreator(currentUser.username) && <CreatorBadge size="md" />}
            </div>

            {/* Bio section */}
            <div className="w-full mt-6 pt-5 border-t border-white/12 text-left">
              <div className="flex items-center justify-between text-xs text-[#F5F5F7]/65 mb-2">
                <span className="font-semibold uppercase tracking-wider text-[10px]">About Me</span>
                {!isEditingBio ? (
                  <button
                    onClick={() => setIsEditingBio(true)}
                    className="text-[#64D2FF] hover:underline flex items-center gap-1 cursor-pointer text-xs"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                ) : (
                  <button
                    onClick={handleSaveBio}
                    className="text-[#30D158] hover:underline flex items-center gap-1 cursor-pointer text-xs"
                  >
                    <Check className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                )}
              </div>

              {isEditingBio ? (
                <div className="space-y-2">
                  <textarea
                    rows={2}
                    value={bioInput}
                    onChange={(e) => setBioInput(e.target.value)}
                    className="w-full p-3 rounded-[14px] glass-field text-xs placeholder:text-[#F5F5F7]/45"
                  />
                </div>
              ) : (
                <p className="text-[13px] text-[#F5F5F7]/80 leading-relaxed">
                  {currentUser.bio || bioInput}
                </p>
              )}
            </div>

            {/* Change Name / Profile Details section */}
            <div className="w-full mt-5 pt-5 border-t border-white/12 text-left">
              <div className="flex items-center justify-between text-xs text-[#F5F5F7]/65 mb-2">
                <span className="font-semibold uppercase tracking-wider text-[10px]">Display Name</span>
                {!isEditingProfile ? (
                  <button
                    type="button"
                    onClick={() => {
                      setUsernameInput(currentUser.username);
                      setProfileError(null);
                      setIsEditingProfile(true);
                    }}
                    className="text-[#64D2FF] hover:underline flex items-center gap-1 cursor-pointer text-xs"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Change Name</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={isSavingProfile}
                      onClick={() => {
                        setIsEditingProfile(false);
                        setProfileError(null);
                      }}
                      className="text-[#F5F5F7]/65 hover:text-white cursor-pointer text-xs disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isSavingProfile}
                      onClick={handleSaveProfile}
                      className="text-[#30D158] hover:underline flex items-center gap-1 cursor-pointer text-xs disabled:opacity-50"
                    >
                      {isSavingProfile ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Check className="w-3 h-3" />
                      )}
                      <span>{isSavingProfile ? 'Saving...' : 'Save Changes'}</span>
                    </button>
                  </div>
                )}
              </div>

              {isEditingProfile ? (
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="text-[10px] text-[#F5F5F7]/60 block mb-1">Display Name / Username</label>
                    <input
                      type="text"
                      maxLength={24}
                      value={usernameInput}
                      onChange={(e) => {
                        setUsernameInput(e.target.value);
                        if (profileError) setProfileError(null);
                      }}
                      className="w-full px-3.5 py-2.5 rounded-full glass-field text-xs placeholder:text-[#F5F5F7]/45"
                    />
                  </div>
                  {profileError && (
                    <div className="p-2.5 rounded-[14px] bg-[#FF453A]/15 border border-[#FF453A]/35 text-[#FFD2CF] text-xs">
                      {profileError}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs text-[#F5F5F7]/75 space-y-1">
                  <p>Name: <strong className="text-[#F5F5F7]">{currentUser.username}</strong></p>
                </div>
              )}
            </div>

            {/* Change Password section */}
            <div className="w-full mt-5 pt-5 border-t border-white/12 text-left">
              <div className="flex items-center justify-between text-xs text-[#F5F5F7]/65 mb-2">
                <span className="font-semibold uppercase tracking-wider text-[10px]">Security &amp; Password</span>
                {!isEditingPassword ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPasswordError(null);
                      setCurrentPassword('');
                      setNewPassword('');
                      setConfirmPassword('');
                      setIsEditingPassword(true);
                    }}
                    className="text-[#64D2FF] hover:underline flex items-center gap-1 cursor-pointer text-xs"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Change Password</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={isSavingPassword}
                      onClick={() => {
                        setIsEditingPassword(false);
                        setPasswordError(null);
                      }}
                      className="text-[#F5F5F7]/65 hover:text-white cursor-pointer text-xs disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isSavingPassword}
                      onClick={handleSavePassword}
                      className="text-[#30D158] hover:underline flex items-center gap-1 cursor-pointer text-xs disabled:opacity-50"
                    >
                      {isSavingPassword ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Check className="w-3 h-3" />
                      )}
                      <span>{isSavingPassword ? 'Updating...' : 'Update Password'}</span>
                    </button>
                  </div>
                )}
              </div>

              {isEditingPassword ? (
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="text-[10px] text-[#F5F5F7]/60 block mb-1">Current Password</label>
                    <div className="relative">
                      <input
                        type={showPasswords ? 'text' : 'password'}
                        value={currentPassword}
                        onChange={(e) => {
                          setCurrentPassword(e.target.value);
                          if (passwordError) setPasswordError(null);
                        }}
                        placeholder="Enter current password..."
                        className="w-full px-3.5 pr-9 py-2.5 rounded-full glass-field text-xs placeholder:text-[#F5F5F7]/45"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasswords((p) => !p)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#F5F5F7]/55 hover:text-white cursor-pointer"
                        title={showPasswords ? 'Hide passwords' : 'Show passwords'}
                      >
                        {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] text-[#F5F5F7]/60 block mb-1">New Password</label>
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (passwordError) setPasswordError(null);
                      }}
                      placeholder="At least 4 characters..."
                      className="w-full px-3.5 py-2.5 rounded-full glass-field text-xs placeholder:text-[#F5F5F7]/45"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[#F5F5F7]/60 block mb-1">Confirm New Password</label>
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (passwordError) setPasswordError(null);
                      }}
                      placeholder="Re-enter new password..."
                      className="w-full px-3.5 py-2.5 rounded-full glass-field text-xs placeholder:text-[#F5F5F7]/45"
                    />
                  </div>
                  {passwordError && (
                    <div className="p-2.5 rounded-[14px] bg-[#FF453A]/15 border border-[#FF453A]/35 text-[#FFD2CF] text-xs">
                      {passwordError}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[#F5F5F7]/65">
                  Password: <strong className="text-[#F5F5F7] tracking-widest">••••••••</strong>
                </p>
              )}

              {/* Account Recovery */}
              <div className="mt-4 pt-4 border-t border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold uppercase tracking-wider text-[10px] text-[#F5F5F7]/60">
                    Account Recovery
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setRecoveryError(null);
                        setIsEditingRecovery((prev) => !prev);
                      }}
                      className="text-[#64D2FF] hover:underline text-[11px] font-medium cursor-pointer"
                    >
                      {isEditingRecovery ? 'Close' : 'Set Question'}
                    </button>
                    <button
                      type="button"
                      disabled={isSavingRecovery}
                      onClick={handleGenerateRecoveryCode}
                      className="text-[#64D2FF] hover:underline text-[11px] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <KeyRound className="w-3 h-3" />
                      <span>New Code</span>
                    </button>
                  </div>
                </div>

                {isEditingRecovery && (
                  <div className="space-y-2.5 p-3 rounded-[16px] bg-black/22 border border-white/14">
                    <select
                      value={recoveryQuestion}
                      onChange={(e) => setRecoveryQuestion(e.target.value)}
                      className="w-full px-3 py-2 rounded-[12px] glass-field text-xs text-[#F5F5F7]"
                    >
                      {SECURITY_QUESTIONS.map((q) => (
                        <option key={q} value={q} className="bg-[#161622] text-white">
                          {q}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={recoveryAnswer}
                      onChange={(e) => {
                        setRecoveryAnswer(e.target.value);
                        if (recoveryError) setRecoveryError(null);
                      }}
                      placeholder="Your recovery answer..."
                      className="w-full px-3 py-2 rounded-[12px] glass-field text-xs placeholder:text-[#F5F5F7]/45"
                    />
                    <button
                      type="button"
                      disabled={isSavingRecovery}
                      onClick={handleSaveRecoveryQuestion}
                      className="px-4 py-1.5 text-xs font-semibold glass-btn-primary cursor-pointer disabled:opacity-50"
                    >
                      {isSavingRecovery ? 'Saving...' : 'Save Security Question'}
                    </button>
                  </div>
                )}

                {generatedCode && (
                  <div className="p-3 rounded-[14px] glass-field flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] text-[#F5F5F7]/60">One-time recovery code (save now)</p>
                      <p className="font-mono text-xs font-bold text-[#64D2FF] select-all">
                        {generatedCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(generatedCode);
                          setCopiedRecoveryCode(true);
                          setTimeout(() => setCopiedRecoveryCode(false), 2000);
                        } catch {}
                      }}
                      className="w-8 h-8 rounded-full glass-btn-secondary flex items-center justify-center cursor-pointer shrink-0"
                    >
                      {copiedRecoveryCode ? (
                        <Check className="w-3.5 h-3.5 text-[#30D158]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}

                {recoveryError && (
                  <div className="p-2.5 rounded-[12px] bg-[#FF453A]/15 border border-[#FF453A]/35 text-[#FFD2CF] text-xs">
                    {recoveryError}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Instagram-style Stats & Posts / Saved Grid */}
          {(() => {
            const myKey = currentUser.username.trim().toLowerCase();
            const myPosts = posts.filter((p) => p.authorId.toLowerCase() === currentUser.id.toLowerCase() || p.authorName.toLowerCase() === myKey);
            const savedPosts = posts.filter((p) => (p.savedBy || []).map((u) => u.toLowerCase()).includes(myKey));
            const displayed = profileGridTab === 'posts' ? myPosts : savedPosts;
            return (
              <div className="glass-panel overflow-hidden">
                <div className="grid grid-cols-3 divide-x divide-white/10 py-3.5 text-center border-b border-white/10">
                  <div>
                    <p className="text-[16px] font-bold text-[#F5F5F7]">{myPosts.length}</p>
                    <p className="text-[10px] uppercase tracking-wider text-[#F5F5F7]/55">Posts</p>
                  </div>
                  <div>
                    <p className="text-[16px] font-bold text-[#F5F5F7]">{savedPosts.length}</p>
                    <p className="text-[10px] uppercase tracking-wider text-[#F5F5F7]/55">Saved</p>
                  </div>
                  <div>
                    <p className="text-[16px] font-bold text-[#F5F5F7]">{(currentUser.friends || []).length}</p>
                    <p className="text-[10px] uppercase tracking-wider text-[#F5F5F7]/55">Friends</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 border-b border-white/10">
                  <button
                    type="button"
                    onClick={() => setProfileGridTab('posts')}
                    className={`py-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer border-b-2 ${
                      profileGridTab === 'posts'
                        ? 'text-white border-[#64D2FF] bg-white/5'
                        : 'text-[#F5F5F7]/55 border-transparent hover:text-white'
                    }`}
                  >
                    <Grid3X3 className="w-3.5 h-3.5" />
                    <span>Posts</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileGridTab('saved')}
                    className={`py-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer border-b-2 ${
                      profileGridTab === 'saved'
                        ? 'text-white border-[#64D2FF] bg-white/5'
                        : 'text-[#F5F5F7]/55 border-transparent hover:text-white'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Saved</span>
                  </button>
                </div>

                {displayed.length === 0 ? (
                  <div className="py-8 px-4 text-center space-y-2">
                    <p className="text-xs text-[#F5F5F7]/65">
                      {profileGridTab === 'posts'
                        ? 'No posts shared yet.'
                        : 'No saved posts yet.'}
                    </p>
                    {onOpenFeed && (
                      <button
                        type="button"
                        onClick={onOpenFeed}
                        className="px-4 py-1.5 text-[11px] font-semibold glass-btn-secondary cursor-pointer"
                      >
                        Go to Feed &amp; Reels
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1 p-1.5">
                    {displayed.map((post) => {
                      const mediaUrl = post.fileId ? getChatMediaUrl(post.fileId) : '';
                      const likeCount = (post.likes || []).length;
                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={onOpenFeed}
                          className="relative aspect-square rounded-[10px] overflow-hidden bg-white/5 group cursor-pointer text-left"
                        >
                          {post.type === 'image' && mediaUrl ? (
                            <img
                              src={mediaUrl}
                              alt={post.caption || 'Post'}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              loading="lazy"
                            />
                          ) : post.type === 'video' && mediaUrl ? (
                            <>
                              <video
                                src={mediaUrl}
                                className="w-full h-full object-cover"
                                muted
                                playsInline
                                preload="metadata"
                              />
                              <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-black/60 flex items-center justify-center">
                                <Film className="w-3 h-3 text-white" />
                              </span>
                            </>
                          ) : (
                            <div
                              className="w-full h-full p-2 flex items-center justify-center text-center text-[10px] font-medium text-white leading-snug"
                              style={{ background: post.textBg || 'linear-gradient(135deg, #0A84FF, #5E5CE6)' }}
                            >
                              <span className="line-clamp-4">{post.caption}</span>
                            </div>
                          )}
                          <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1 text-white text-[11px] font-semibold">
                            <Heart className="w-3.5 h-3.5 fill-white" />
                            <span>{likeCount}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Credits Card */}
        <div className="p-4 glass-panel flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#F5F5F7]/55">
              Credits
            </p>
            <p className="text-[13px] font-semibold text-[#F5F5F7] mt-0.5 truncate">
              Utkarsh Singh (warrior)
            </p>
            <p className="text-[11px] text-[#F5F5F7]/60">
              Creator of kai-chat
            </p>
          </div>
          <CreatorBadge size="sm" />
        </div>

        {/* Log Out & Delete Account Buttons */}
        <div className="pt-1 pb-4 space-y-3">
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-3.5 px-6 font-semibold text-sm glass-btn-secondary cursor-pointer flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4 text-[#64D2FF]" />
            <span>Log out</span>
          </button>

          <button
            type="button"
            onClick={handleOpenDeleteModal}
            disabled={isDeleting}
            className="w-full py-3.5 px-6 rounded-full font-semibold text-sm text-[#FFD2CF] bg-[#FF453A]/18 hover:bg-[#FF453A]/28 border border-[#FF453A]/35 active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-4 h-4 text-[#FF6961]" />
            <span>Delete Account</span>
          </button>
        </div>
      </div>

      {/* Preset Avatars Glass Modal */}
      <AnimatePresence>
        {showPresetModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[8px] flex items-center justify-center p-4"
            onClick={() => setShowPresetModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.28, ease: [0.34, 1.56, 0.64, 1] }}
              className="glass-modal max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/12">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#FFD60A]" />
                  <h3 className="text-sm font-semibold text-[#F5F5F7]">Choose Preset Avatar</h3>
                </div>
                <button
                  onClick={() => setShowPresetModal(false)}
                  className="w-8 h-8 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-[#F5F5F7]/70">
                Choose a preset avatar or upload your own photo:
              </p>

              <div className="grid grid-cols-4 gap-3 py-2">
                {PRESET_AVATARS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleSelectPreset(preset.url)}
                    className="group flex flex-col items-center gap-1.5 p-2 rounded-[16px] hover:bg-white/10 border border-transparent hover:border-white/20 transition-all cursor-pointer"
                  >
                    <div className="w-14 h-14 rounded-full overflow-hidden glass-avatar-ring group-hover:scale-105 transition-transform">
                      <img src={preset.url} alt={preset.name} className="w-full h-full object-cover" />
                    </div>
                    <span className="text-[10px] text-[#F5F5F7]/70 group-hover:text-white truncate max-w-full">
                      {preset.name}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/12">
                <button
                  type="button"
                  onClick={() => setShowPresetModal(false)}
                  className="px-4 py-2 text-xs font-medium glass-btn-ghost cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPresetModal(false);
                    fileInputRef.current?.click();
                  }}
                  className="px-4 py-2 text-xs font-semibold glass-btn-primary flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload From Device</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Account Confirmation Glass Modal */}
      <AnimatePresence>
        {showDeleteModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[8px] flex items-center justify-center p-4"
            onClick={() => {
              if (!isDeleting) setShowDeleteModal(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.28, ease: [0.34, 1.56, 0.64, 1] }}
              className="glass-modal border-[#FF453A]/35 max-w-sm w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#FF453A]/20 border border-[#FF453A]/40 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5 text-[#FF6961]" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#F5F5F7]">Delete Account?</h3>
                    <p className="text-[11px] text-[#FF8A80]">Permanent action</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setShowDeleteModal(false)}
                  className="w-8 h-8 rounded-full glass-btn-ghost flex items-center justify-center disabled:opacity-50 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-[#F5F5F7]/75 leading-relaxed">
                This will permanently delete <strong className="text-white">{currentUser.username}</strong> along with your profile, friend requests, and direct chats. This cannot be undone.
              </p>

              {deleteError && (
                <div className="p-3 rounded-[14px] bg-[#FF453A]/18 border border-[#FF453A]/40 text-[#FFD2CF] text-xs">
                  {deleteError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/12">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setShowDeleteModal(false)}
                  className="px-4 py-2 text-xs font-medium glass-btn-ghost disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDeleteAccount}
                  className="px-4 py-2 rounded-full text-xs font-semibold bg-[#FF453A] hover:bg-[#FF5B52] text-white border border-white/20 flex items-center gap-1.5 transition-all disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer shadow-[0_8px_20px_rgba(255,69,58,0.35)]"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Permanently</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
