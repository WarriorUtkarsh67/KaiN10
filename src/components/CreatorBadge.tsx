import React from 'react';
import { Sparkles } from 'lucide-react';

interface CreatorBadgeProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const CreatorBadge: React.FC<CreatorBadgeProps> = ({ size = 'sm', className = '' }) => {
  const sizeClasses = {
    sm: 'text-[10px] px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-1 gap-1.5',
    lg: 'text-sm px-3.5 py-1.5 gap-2',
  };

  const iconSizes = {
    sm: 'w-2.5 h-2.5',
    md: 'w-3 h-3',
    lg: 'w-4 h-4',
  };

  return (
    <span
      className={`inline-flex items-center font-semibold tracking-wider rounded-full uppercase select-none shrink-0 ${sizeClasses[size]} ${className}`}
      style={{
        background: 'linear-gradient(135deg, rgba(10, 132, 255, 0.35), rgba(191, 90, 242, 0.35))',
        border: '1px solid rgba(255, 255, 255, 0.28)',
        color: '#F5F5F7',
        boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.4), 0 4px 14px rgba(94, 92, 230, 0.35)',
      }}
    >
      <Sparkles className={`${iconSizes[size]} text-[#64D2FF]`} />
      <span>Creator</span>
    </span>
  );
};
