import React from 'react';
import { motion } from 'motion/react';
import { MessageSquare, User, Sparkles, Settings } from 'lucide-react';
import { AppTab } from '../types';
import { useLiquidGlassSurface } from './LiquidBackground';

interface MobileBottomNavProps {
  currentTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  unreadCountTotal: number;
  unseenStoriesCount?: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentTab,
  onSelectTab,
  unreadCountTotal,
  unseenStoriesCount = 0,
}) => {
  const glassEvents = useLiquidGlassSurface();
  const tabs: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    {
      id: 'chats',
      label: 'Chats',
      icon: (
        <div className="relative">
          <MessageSquare className="w-5 h-5" />
          {unreadCountTotal > 0 ? (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 520, damping: 24 }}
              className="absolute -top-1.5 -right-2.5 px-1.5 py-0.2 rounded-full bg-[#0A84FF] text-white text-[9px] font-semibold shadow-[0_2px_8px_rgba(10,132,255,0.5)]"
            >
              {unreadCountTotal}
            </motion.span>
          ) : (
            <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full online-glow" />
          )}
        </div>
      ),
    },
    {
      id: 'stories',
      label: 'Moments',
      icon: (
        <div className="relative">
          <Sparkles className="w-5 h-5" />
          {unseenStoriesCount > 0 && (
            <span className="absolute -top-0.5 -right-1 w-2.5 h-2.5 rounded-full bg-gradient-to-tr from-[#FF375F] to-[#BF5AF2] border border-[#12121A]" />
          )}
        </div>
      ),
    },
    {
      id: 'me',
      label: 'Profile',
      icon: <User className="w-5 h-5" />,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <Settings className="w-5 h-5" />,
    },
  ];

  return (
    <div className="lg:hidden px-2.5 sm:px-4 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] shrink-0 z-30 flex justify-center">
      <nav
        {...glassEvents}
        className="relative w-full max-w-md h-[62px] glass-pill liquid-specular liquid-shimmer-ring px-2 sm:px-2.5 flex items-center justify-around select-none"
      >
        {tabs.map((tab) => {
          const active = currentTab === tab.id;
          const activeIconRotate =
            tab.id === 'settings' ? 45 : tab.id === 'stories' ? -10 : 0;
          return (
            <motion.button
              key={tab.id}
              type="button"
              whileTap={{ scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 520, damping: 24 }}
              onClick={() => onSelectTab(tab.id)}
              className={`relative flex-1 max-w-[126px] h-[48px] flex flex-col items-center justify-center gap-0.5 px-3 rounded-full transition-colors cursor-pointer ${
                active
                  ? 'text-white'
                  : 'text-[#F5F5F7]/65 hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobileDockActivePill"
                  transition={{ type: 'spring', stiffness: 350, damping: 25, mass: 0.9 }}
                  className="absolute inset-0 rounded-full liquid-nav-pill"
                />
              )}
              <motion.span
                animate={{
                  scale: active ? 1.14 : 1,
                  y: active ? -1.5 : 0,
                  rotate: active ? activeIconRotate : 0,
                }}
                transition={{ type: 'spring', stiffness: 460, damping: 20 }}
                className={`relative z-10 ${active ? 'text-[#64D2FF]' : ''}`}
              >
                {tab.icon}
              </motion.span>
              <motion.span
                animate={{ opacity: active ? 1 : 0.78 }}
                transition={{ duration: 0.16 }}
                className="relative z-10 text-[11px] font-medium leading-none"
              >
                {tab.label}
              </motion.span>
            </motion.button>
          );
        })}
      </nav>
    </div>
  );
};
