import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Crosshair,
  MessageSquare,
  Sparkles,
  Wind,
  Zap,
} from 'lucide-react';
import type { HudSnapshot, KnifeArenaEngine } from '../game/engine';
import { computeJoystickVector } from '../game/mobileInput';

interface MobileControlsProps {
  hud: HudSnapshot;
  engine: KnifeArenaEngine | null;
}

const JOYSTICK_RADIUS = 46;

export function MobileControls({ hud, engine }: MobileControlsProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });
  const throwIntervalRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });

  const stopAutoThrow = () => {
    if (throwIntervalRef.current !== null) {
      window.clearInterval(throwIntervalRef.current);
      throwIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopAutoThrow();
      engine?.setTouchMove(0, 0);
    };
  }, [engine]);

  const updateJoystick = (clientX: number, clientY: number) => {
    const dx = clientX - joyCenter.current.x;
    const dy = clientY - joyCenter.current.y;
    const vec = computeJoystickVector(dx, dy, JOYSTICK_RADIUS, 0.14);
    setKnob({ x: vec.knobX, y: vec.knobY, active: true });
    engine?.setTouchMove(vec.x, vec.y);
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setKnob({ x: 0, y: 0, active: false });
    engine?.setTouchMove(0, 0);
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== null) return;
    e.stopPropagation();
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return;
    joyPointerId.current = e.pointerId;
    joyCenter.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    resetJoystick();
  };

  const handleThrowDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    engine?.triggerThrow();
    stopAutoThrow();
    throwIntervalRef.current = window.setInterval(() => {
      engine?.triggerThrow();
    }, 185);
  };

  const handleThrowUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    stopAutoThrow();
  };

  const skillReady = Boolean(hud.equippedAbility) && hud.abilityCooldown <= 0 && hud.abilityUsesLeft > 0;
  const stormReady = hud.stormCharges > 0;
  const slideReady = hud.slideCooldown <= 0;

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-20 pointer-events-none select-none flex items-end justify-between px-4 pb-4 sm:px-6 sm:pb-6"
      style={{
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left))',
        paddingRight: 'max(1rem, env(safe-area-inset-right))',
      }}
      data-testid="mobile-controls"
    >
      {/* Left Thumb: Virtual Movement Joystick */}
      <div
        ref={baseRef}
        data-testid="mobile-joystick"
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
        className="pointer-events-auto touch-none relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-slate-950/45 border-2 border-white/25 backdrop-blur-[2px] flex items-center justify-center shadow-lg"
      >
        {/* Subtle cardinal direction ticks */}
        <div className="absolute top-2.5 w-1.5 h-1.5 rounded-full bg-white/40" />
        <div className="absolute bottom-2.5 w-1.5 h-1.5 rounded-full bg-white/40" />
        <div className="absolute left-2.5 w-1.5 h-1.5 rounded-full bg-white/40" />
        <div className="absolute right-2.5 w-1.5 h-1.5 rounded-full bg-white/40" />
        <div
          className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 shadow-md transition-colors ${
            knob.active
              ? 'bg-amber-400/80 border-amber-100'
              : 'bg-white/25 border-white/60'
          }`}
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>

      {/* Right Thumb: Action Button Cluster */}
      <div className="pointer-events-auto touch-none flex flex-col items-end gap-2.5">
        {/* Contextual Interact Button when near NPC/Turret/Crate */}
        {hud.promptText && (
          <button
            type="button"
            data-testid="mobile-interact-btn"
            onPointerDown={(e) => {
              e.stopPropagation();
              engine?.triggerInteract();
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-amber-500/95 active:scale-95 text-slate-950 font-display text-xs font-bold border border-amber-200 shadow-lg"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Action [E]</span>
          </button>
        )}

        <div className="flex items-end gap-2.5">
          {/* Secondary Column: Storm + Skill */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              data-testid="mobile-storm-btn"
              onPointerDown={(e) => {
                e.stopPropagation();
                engine?.triggerStorm();
              }}
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 flex flex-col items-center justify-center active:scale-95 shadow-lg transition-colors ${
                stormReady
                  ? 'bg-amber-500/90 border-amber-200 text-slate-950'
                  : 'bg-slate-950/55 border-white/20 text-slate-400'
              }`}
              aria-label="Knife Storm"
            >
              <Sparkles className="w-4 h-4" />
              <span className="text-[9px] font-bold font-mono-num leading-none mt-0.5">
                {stormReady ? `x${hud.stormCharges}` : `${hud.killProgress}/${hud.killsPerStorm}`}
              </span>
            </button>

            <button
              type="button"
              data-testid="mobile-skill-btn"
              onPointerDown={(e) => {
                e.stopPropagation();
                engine?.triggerAbility();
              }}
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 flex flex-col items-center justify-center active:scale-95 shadow-lg transition-colors ${
                skillReady
                  ? 'bg-violet-600/90 border-violet-200 text-white'
                  : 'bg-slate-950/55 border-white/20 text-slate-400'
              }`}
              aria-label="Use Skill"
            >
              <Zap className="w-4 h-4" />
              <span className="text-[9px] font-bold font-mono-num leading-none mt-0.5">
                {hud.abilityCooldown > 0
                  ? `${hud.abilityCooldown.toFixed(0)}s`
                  : hud.equippedAbility
                    ? `${hud.abilityUsesLeft}`
                    : '—'}
              </span>
            </button>
          </div>

          {/* Primary Column: Jump + Slide + Big Throw */}
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="mobile-slide-btn"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engine?.triggerSlide();
                }}
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 flex flex-col items-center justify-center active:scale-95 shadow-lg transition-colors ${
                  slideReady
                    ? 'bg-sky-600/85 border-sky-200 text-white'
                    : 'bg-slate-950/55 border-white/20 text-slate-400'
                }`}
                aria-label="Slide"
              >
                <Wind className="w-4 h-4" />
                <span className="text-[9px] font-bold leading-none mt-0.5">SLIDE</span>
              </button>

              <button
                type="button"
                data-testid="mobile-jump-btn"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engine?.triggerJump();
                }}
                className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-slate-950/65 active:bg-white/30 active:scale-95 border-2 border-white/35 text-white flex flex-col items-center justify-center shadow-lg"
                aria-label="Jump"
              >
                <ArrowUp className="w-4 h-4" />
                <span className="text-[9px] font-bold leading-none mt-0.5">JUMP</span>
              </button>
            </div>

            <button
              type="button"
              data-testid="mobile-throw-btn"
              onPointerDown={handleThrowDown}
              onPointerUp={handleThrowUp}
              onPointerCancel={handleThrowUp}
              className="w-20 h-20 sm:w-22 sm:h-22 rounded-full bg-gradient-to-br from-rose-500/95 to-amber-500/95 active:scale-95 border-2 border-amber-100 text-white flex flex-col items-center justify-center shadow-[0_8px_28px_rgba(244,63,94,0.45)]"
              aria-label="Throw Knife"
            >
              <Crosshair className="w-7 h-7" />
              <span className="font-display text-[11px] font-bold tracking-wider leading-none mt-0.5">
                THROW
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
