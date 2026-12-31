import React from 'react';

interface KaiChatLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  withGlow?: boolean;
}

const LOGO_SRC = '/assets/aistudio/file_0000000013989211b3d7b9ad635e8963_7cb795ee.png';

export const KaiChatLogo: React.FC<KaiChatLogoProps> = ({
  size = 'md',
  className = '',
  withGlow = true,
}) => {
  const sizeMap = {
    sm: 'w-10 h-10 rounded-[13px]',
    md: 'w-16 h-16 rounded-[20px]',
    lg: 'w-24 h-24 rounded-[26px]',
    xl: 'w-28 h-28 rounded-[30px]',
  };

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none overflow-hidden shrink-0 bg-black ${sizeMap[size]} ${className}`}
      style={{
        border: '1px solid rgba(100, 175, 255, 0.34)',
        boxShadow: withGlow
          ? 'inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 12px 32px rgba(0, 0, 0, 0.65), 0 0 28px rgba(10, 100, 255, 0.35)'
          : 'inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 4px 12px rgba(0, 0, 0, 0.45)',
      }}
    >
      <img
        src={LOGO_SRC}
        alt="Kai Chat"
        className="w-full h-full object-contain scale-[1.42]"
        draggable={false}
      />

      {/* Subtle top glass sheen */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(155deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0) 42%)',
        }}
      />
    </div>
  );
};
