import React from 'react';
import { motion } from 'motion/react';
import { MessageSquare, User, LogOut, Sparkles, Settings, Bell } from 'lucide-react';
import { AppTab, UserProfile, isCreator } from '../types';
import { KaiChatLogo } from './KaiChatLogo';
import { CreatorBadge } from './CreatorBadge';
import { PWAInstallButton } from './PWAInstallButton';
import { useLiquidGlassSurface } from './LiquidBackground';

interface DesktopSidebarProps {
  currentTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  currentUser: UserProfile;
  unreadCountTotal: number;
  unseenStoriesCount?: number;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
  onLogout: () => void;
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  currentTab,
  onSelectTab,
  currentUser,
  unreadCountTotal,
  unseenStoriesCount = 0,
  unreadNotificationsCount = 0,
  onOpenNotifications,
  onLogout,
}) => {
  const glassEvents = useLiquidGlassSurface();
  const initials = currentUser.username
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const userIsCreator = isCreator(currentUser.username);

  const navItems: { id: AppTab; label: string; icon: React.ReactNode; badge?: React.ReactNode }[] = [
    {
      id: 'chats',
      label: 'Chats',
      icon: <MessageSquare className="w-4 h-4" />,
      badge:
        unreadCountTotal > 0 ? (
          <span className="px-2 py-0.5 rounded-full bg-[#0A84FF] text-white text-[10px] font-semibold shadow-[0_2px_10px_rgba(10,132,255,0.45)]">
            {unreadCountTotal}
          </span>
        ) : (
          <span className="w-2 h-2 rounded-full online-glow" />
        ),
    },
    {
      id: 'stories',
      label: 'Moments',
      icon: <Sparkles className="w-4 h-4" />,
      badge:
        unseenStoriesCount > 0 ? (
          <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#FF375F] to-[#BF5AF2] text-white text-[10px] font-semibold">
            {unseenStoriesCount}
          </span>
        ) : undefined,
    },
    {
      id: 'me',
      label: 'Profile',
      icon: <User className="w-4 h-4" />,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <Settings className="w-4 h-4" />,
    },
  ];

  return (
    <aside
      className="w-[224px] xl:w-[252px] shrink-0 h-full glass-panel liquid-specular liquid-shimmer-ring flex flex-col justify-between select-none overflow-hidden"
      {...glassEvents}
    >
      {/* Top: Branding + Nav */}
      <div className="relative z-10 p-5 space-y-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <KaiChatLogo size="sm" withGlow={true} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[17px] font-bold tracking-[-0.02em] text-[#F5F5F7] truncate">Kai Chat</span>
              </div>
              <p className="text-[11px] text-[#F5F5F7]/65 font-normal truncate">Direct Messaging</p>
            </div>
          </div>

          {onOpenNotifications && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={onOpenNotifications}
              aria-label="Open notifications"
              title="Notifications"
              className="relative w-9 h-9 rounded-full bg-white/8 hover:bg-white/16 border border-white/14 text-[#F5F5F7]/85 hover:text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                  className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#FF453A] text-white text-[9.5px] font-bold flex items-center justify-center shadow-[0_2px_8px_rgba(255,69,58,0.65)] tabular-nums"
                >
                  {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                </motion.span>
              )}
            </motion.button>
          )}
        </div>

        <PWAInstallButton variant="header" />

        <nav className="space-y-1.5">
          {navItems.map((item, idx) => {
            const active = currentTab === item.id;
            const activeIconRotate =
              item.id === 'settings' ? 45 : item.id === 'stories' ? -10 : 0;
            return (
              <motion.button
                key={item.id}
                type="button"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  type: 'spring',
                  stiffness: 380,
                  damping: 28,
                  delay: idx * 0.045,
                }}
                whileHover={{ x: 3 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => onSelectTab(item.id)}
                className={`relative w-full h-11 px-4 rounded-full text-[14px] font-medium flex items-center justify-between transition-colors cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'text-[#F5F5F7]/70 hover:text-[#F5F5F7] hover:bg-white/6'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="desktopSidebarActivePill"
                    transition={{ type: 'spring', stiffness: 360, damping: 26, mass: 0.9 }}
                    className="absolute inset-0 rounded-full liquid-nav-pill -z-0"
                  />
                )}
                <div className="relative z-10 flex items-center gap-3">
                  <motion.span
                    animate={{
                      scale: active ? 1.12 : 1,
                      rotate: active ? activeIconRotate : 0,
                    }}
                    transition={{ type: 'spring', stiffness: 460, damping: 20 }}
                    className={active ? 'text-[#64D2FF]' : 'text-[#F5F5F7]/65'}
                  >
                    {item.icon}
                  </motion.span>
                  <span>{item.label}</span>
                </div>
                <span className="relative z-10">{item.badge}</span>
              </motion.button>
            );
          })}
        </nav>
      </div>

      {/* Bottom User Mini-Card & Sign Out */}
      <div className="relative z-10 p-4 border-t border-white/12 bg-black/15 space-y-2.5">
        <div
          onClick={() => onSelectTab('me')}
          className="flex items-center gap-3 p-2.5 rounded-[16px] hover:bg-white/8 transition-colors cursor-pointer"
        >
          <div className="relative shrink-0">
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center font-semibold text-xs text-white overflow-hidden glass-avatar-ring"
              style={{ backgroundColor: currentUser.avatarColor || '#0A84FF' }}
            >
              {currentUser.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.username}
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full online-glow border-2 border-[#161622]" />
          </div>

          <div className="flex-1 min-w-0 text-left">
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-semibold text-[#F5F5F7] truncate">
                {currentUser.username}
              </span>
              {userIsCreator && <CreatorBadge size="sm" />}
            </div>
            <div className="text-[11px] text-[#30D158]/90 truncate">Online</div>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          title="Log out"
          className="w-full h-10 px-4 rounded-full text-[13px] font-medium text-[#FF6961] bg-[#FF453A]/12 hover:bg-[#FF453A]/20 border border-[#FF453A]/25 flex items-center justify-center gap-2 transition-all active:scale-96 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Log out</span>
        </button>

        <p className="text-[10px] text-center text-[#F5F5F7]/50 pt-1 leading-tight">
          Created by <span className="text-[#F5F5F7]/80 font-medium">Utkarsh Singh (warrior)</span>
        </p>
      </div>
    </aside>
  );
};
