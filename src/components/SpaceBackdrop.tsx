import { useEffect, useRef } from 'react';

export function SpaceBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const stars = Array.from({ length: 110 }, (_, idx) => ({
      x: ((idx * 173.7) % 1000) / 1000,
      y: ((idx * 317.3) % 1000) / 1000,
      r: idx % 9 === 0 ? 1.5 : idx % 3 === 0 ? 1.0 : 0.65,
      alpha: 0.2 + ((idx * 37) % 60) / 100,
      vx: ((idx % 5) - 2) * 0.000018,
      vy: 0.000012 + (idx % 4) * 0.000006,
    }));

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (const s of stars) {
        if (!prefersReducedMotion) {
          s.x = (s.x + s.vx + 1) % 1;
          s.y = (s.y + s.vy + 1) % 1;
        }
        ctx.fillStyle = `rgba(226, 232, 240, ${s.alpha})`;
        ctx.beginPath();
        ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!prefersReducedMotion) {
        animId = window.requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      window.removeEventListener('resize', handleResize);
      if (animId) window.cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#07090E]">
      <img
        src="/src/assets/images/astro_deep_space_backdrop_1795728540740.jpg"
        alt="Deep space starfield and nebula backdrop"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover opacity-28"
      />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-0 bg-gradient-to-b from-[#07090E]/55 via-[#07090E]/45 to-[#07090E]/92" />
    </div>
  );
}
