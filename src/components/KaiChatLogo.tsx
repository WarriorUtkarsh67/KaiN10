import React from 'react';

interface KaiChatLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  withGlow?: boolean;
}

const LOGO_SRC = '/assets/aistudio/file_000000006dfc9210862bbf788064542b_256ca455.png';

export const KaiChatLogo: React.FC<KaiChatLogoProps> = ({
  size = 'md',
  className = '',
  withGlow = true,
}) => {
  const sizeMap = {
    sm: 'w-10 h-10',
    md: 'w-16 h-16',
    lg: 'w-24 h-24',
    xl: 'w-28 h-28',
  };

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none shrink-0 ${sizeMap[size]} ${className}`}
      style={{
        filter: withGlow
          ? 'drop-shadow(0 10px 24px rgba(0, 0, 0, 0.5)) drop-shadow(0 0 18px rgba(96, 130, 255, 0.45))'
          : 'drop-shadow(0 4px 12px rgba(0, 0, 0, 0.4))',
      }}
    >
      <img
        src={LOGO_SRC}
        alt="Kai Chat"
        className="w-full h-full object-contain"
        draggable={false}
      />
    </div>
  );
};
