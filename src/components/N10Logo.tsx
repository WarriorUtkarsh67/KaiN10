import React from 'react';

interface N10LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  withGlow?: boolean;
}

export const N10Logo: React.FC<N10LogoProps> = ({ size = 'md', className = '', withGlow = true }) => {
  const sizeMap = {
    sm: 'w-10 h-10 text-base rounded-[14px]',
    md: 'w-16 h-16 text-2xl rounded-[20px]',
    lg: 'w-24 h-24 text-4xl rounded-[26px]',
    xl: 'w-36 h-36 text-6xl rounded-[36px]',
  };

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none overflow-hidden ${sizeMap[size]} ${
        withGlow ? 'shadow-[0_12px_36px_rgba(10,132,255,0.38)]' : ''
      } ${className}`}
      style={{
        background:
          'linear-gradient(145deg, rgba(10, 132, 255, 0.28) 0%, rgba(94, 92, 230, 0.24) 55%, rgba(255, 255, 255, 0.08) 100%)',
        backdropFilter: 'blur(24px) saturate(180%)',
        WebkitBackdropFilter: 'blur(24px) saturate(180%)',
        border: '1px solid rgba(255, 255, 255, 0.26)',
        boxShadow:
          'inset 0 1px 0 rgba(255, 255, 255, 0.45), inset 0 -1px 0 rgba(255, 255, 255, 0.08), 0 12px 32px rgba(0, 0, 0, 0.35)',
      }}
    >
      {/* Top specular lens sheen */}
      <div
        className="absolute -top-1/2 -right-1/2 w-full h-full pointer-events-none rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(100, 210, 255, 0.45) 0%, rgba(191, 90, 242, 0.12) 45%, rgba(255, 255, 255, 0) 72%)',
        }}
      />

      {/* Crisp N10 wordmark */}
      <span
        className="relative z-10 font-bold tracking-[-0.04em]"
        style={{
          background: 'linear-gradient(180deg, #FFFFFF 0%, #B8E2FF 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          filter: 'drop-shadow(0 2px 10px rgba(10, 132, 255, 0.45))',
        }}
      >
        N10
      </span>
    </div>
  );
};
