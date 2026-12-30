import React from 'react';
import { MessageCircle } from 'lucide-react';

interface KaiChatLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  withGlow?: boolean;
}

export const KaiChatLogo: React.FC<KaiChatLogoProps> = ({
  size = 'md',
  className = '',
  withGlow = true,
}) => {
  const sizeMap = {
    sm: 'w-10 h-10 rounded-[14px]',
    md: 'w-16 h-16 rounded-[20px]',
    lg: 'w-24 h-24 rounded-[26px]',
    xl: 'w-28 h-28 rounded-[30px]',
  };

  const iconSizeMap = {
    sm: 'w-5 h-5',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
    xl: 'w-14 h-14',
  };

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none overflow-hidden ${sizeMap[size]} ${
        withGlow ? 'shadow-[0_12px_36px_rgba(10,132,255,0.38)]' : ''
      } ${className}`}
      style={{
        background:
          'linear-gradient(145deg, rgba(10, 132, 255, 0.34) 0%, rgba(94, 92, 230, 0.28) 55%, rgba(191, 90, 242, 0.16) 100%)',
        backdropFilter: 'blur(24px) saturate(180%)',
        WebkitBackdropFilter: 'blur(24px) saturate(180%)',
        border: '1px solid rgba(255, 255, 255, 0.28)',
        boxShadow:
          'inset 0 1px 0 rgba(255, 255, 255, 0.45), inset 0 -1px 0 rgba(255, 255, 255, 0.08), 0 12px 32px rgba(0, 0, 0, 0.35)',
      }}
    >
      {/* Top specular lens sheen */}
      <div
        className="absolute -top-1/2 -right-1/2 w-full h-full pointer-events-none rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(100, 210, 255, 0.45) 0%, rgba(191, 90, 242, 0.14) 45%, rgba(255, 255, 255, 0) 72%)',
        }}
      />

      {/* Crisp chat mark */}
      <MessageCircle
        className={`relative z-10 text-white drop-shadow-[0_2px_10px_rgba(10,132,255,0.5)] ${iconSizeMap[size]}`}
        strokeWidth={2.2}
      />
    </div>
  );
};
