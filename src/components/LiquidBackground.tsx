import React, { useCallback } from 'react';

/**
 * Fixed Apple Liquid Glass drifting gradient mesh backdrop behind the entire app.
 */
export const LiquidBackground: React.FC = () => {
  const layerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!window.matchMedia('(pointer: fine)').matches) return;

    let rafId = 0;
    let nextX = 0;
    let nextY = 0;

    const handleMove = (e: PointerEvent) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      nextX = nx * 24;
      nextY = ny * 20;
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (layerRef.current) {
          layerRef.current.style.setProperty('--px', `${nextX.toFixed(1)}px`);
          layerRef.current.style.setProperty('--py', `${nextY.toFixed(1)}px`);
        }
      });
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handleMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 -z-10 overflow-hidden bg-[#0A0A0F] pointer-events-none select-none"
      aria-hidden="true"
    >
      <div ref={layerRef} className="absolute -inset-8 liquid-parallax-layer">
        {/* Indigo blob */}
        <div className="mesh-blob mesh-blob-1 -top-32 -left-24 w-[52vw] h-[52vw] min-w-[340px] min-h-[340px] max-w-[720px] max-h-[720px]" />
        {/* Violet blob */}
        <div className="mesh-blob mesh-blob-2 top-1/4 -right-32 w-[48vw] h-[48vw] min-w-[320px] min-h-[320px] max-w-[680px] max-h-[680px]" />
        {/* Cyan blob */}
        <div className="mesh-blob mesh-blob-3 -bottom-36 left-1/4 w-[46vw] h-[46vw] min-w-[300px] min-h-[300px] max-w-[640px] max-h-[640px]" />
        {/* Soft pink blob */}
        <div className="mesh-blob mesh-blob-4 bottom-10 -left-20 w-[40vw] h-[40vw] min-w-[260px] min-h-[260px] max-w-[560px] max-h-[560px]" />
        {/* Sapphire caustic orb */}
        <div className="mesh-blob mesh-blob-5 top-1/3 left-1/3 w-[34vw] h-[34vw] min-w-[220px] min-h-[220px] max-w-[480px] max-h-[480px]" />
      </div>

      {/* Subtle darkening veil for guaranteed >=4.5:1 text contrast */}
      <div className="absolute inset-0 bg-[#0A0A0F]/42" />
    </div>
  );
};

/**
 * Hook that adds cursor-following radial specular highlight (--x / --y)
 * and liquid overlay click ripple to any glass surface.
 */
export function useLiquidGlassSurface() {
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--x', `${e.clientX - rect.left}px`);
    el.style.setProperty('--y', `${e.clientY - rect.top}px`);
  }, []);

  const handleClickRipple = useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const ripple = document.createElement('span');
    ripple.className = 'liquid-ripple-dot';
    ripple.style.left = `${e.clientX - rect.left}px`;
    ripple.style.top = `${e.clientY - rect.top}px`;
    el.appendChild(ripple);
    window.setTimeout(() => ripple.remove(), 580);
  }, []);

  return { onMouseMove: handleMouseMove, onMouseDown: handleClickRipple };
}
