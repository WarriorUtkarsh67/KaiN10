import React from 'react';
import { Users, MessageSquare, User } from 'lucide-react';
import { AppTab } from '../types';

interface MobileBottomNavProps {
  currentTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  unreadCountTotal: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentTab,
  onSelectTab,
  unreadCountTotal,
}) => {
  const tabs: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    {
      id: 'public',
      label: 'Public',
      icon: (
        <div className="relative">
          <Users className="w-5 h-5" />
          <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full online-glow" />
        </div>
      ),
    },
    {
      id: 'chats',
      label: 'Chats',
      icon: (
        <div className="relative">
          <MessageSquare className="w-5 h-5" />
          {unreadCountTotal > 0 && (
            <span className="absolute -top-1.5 -right-2.5 px-1.5 py-0.2 rounded-full bg-[#0A84FF] text-white text-[9px] font-semibold shadow-[0_2px_8px_rgba(10,132,255,0.5)]">
              {unreadCountTotal}
            </span>
          )}
        </div>
      ),
    },
    {
      id: 'me',
      label: 'Me',
      icon: <User className="w-5 h-5" />,
    },
  ];

  return (
    <div className="lg:hidden px-2.5 sm:px-4 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] shrink-0 z-30 flex justify-center">
      <nav className="w-full max-w-md h-[60px] glass-pill px-2 sm:px-3 flex items-center justify-around select-none">
        {tabs.map((tab) => {
          const active = currentTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`flex-1 max-w-[120px] flex flex-col items-center justify-center gap-0.5 py-1.5 px-3 rounded-full transition-all active:scale-95 cursor-pointer ${
                active
                  ? 'bg-white/14 text-white border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                  : 'text-[#F5F5F7]/65 hover:text-white border border-transparent'
              }`}
            >
              <span className={active ? 'text-[#64D2FF]' : ''}>{tab.icon}</span>
              <span className="text-[11px] font-medium leading-none">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
