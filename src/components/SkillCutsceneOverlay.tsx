import type { AbilityId } from '../game/gameData';

export interface SkillCutscenePayload {
  id: AbilityId;
  name: string;
  subtitle: string;
  color: string;
  accent: string;
  progress: number;
  duration: number;
  isPreview: boolean;
}

interface SkillCutsceneOverlayProps {
  cutscene: SkillCutscenePayload | null;
}

export function SkillCutsceneOverlay({ cutscene }: SkillCutsceneOverlayProps) {
  if (!cutscene) return null;

  const p = Math.max(0, Math.min(1, cutscene.progress));
  // Sharp punch-in, steady hold, crisp fade-out
  const alpha = p < 0.14 ? p / 0.14 : p > 0.78 ? Math.max(0, (1 - p) / 0.22) : 1;
  const scale = p < 0.18 ? 1.35 - (p / 0.18) * 0.35 : 1 + (p - 0.18) * 0.08;
  const slashX = -120 + p * 280;
  const barHeight = Math.round(alpha * (cutscene.id === 'asura' || cutscene.id === 'cosmic' ? 68 : 34));

  const isMajor =
    cutscene.id === 'asura' ||
    cutscene.id === 'cosmic' ||
    cutscene.id === 'thunder' ||
    cutscene.id === 'poison' ||
    cutscene.id === 'frost' ||
    cutscene.id === 'heal';

  return (
    <div
      className="fixed inset-0 z-25 pointer-events-none overflow-hidden"
      data-testid="skill-cutscene-overlay"
      data-skill-id={cutscene.id}
      style={{ opacity: alpha }}
    >
      {/* Dynamic tinted energy wash / vignette */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 50%, transparent 28%, ${cutscene.color}44 74%, ${cutscene.color}99 100%)`,
        }}
      />

      {/* Impact flash frame on activation */}
      {p < 0.16 && (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: cutscene.accent,
            opacity: (1 - p / 0.16) * 0.42,
          }}
        />
      )}

      {/* Cinema letterbox bars */}
      {isMajor && (
        <>
          <div
            className="absolute top-0 inset-x-0 bg-slate-950/90 border-b"
            style={{ height: barHeight, borderColor: `${cutscene.accent}66` }}
          />
          <div
            className="absolute bottom-0 inset-x-0 bg-slate-950/90 border-t"
            style={{ height: barHeight, borderColor: `${cutscene.accent}66` }}
          />
        </>
      )}

      {/* Skill-specific SVG VFX layers */}
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 1200 720"
        preserveAspectRatio="none"
      >
        {/* Radial anime speed / warp lines for Dash, Blink, Cosmic, Asura, Frost */}
        {(cutscene.id === 'dash' ||
          cutscene.id === 'blink' ||
          cutscene.id === 'cosmic' ||
          cutscene.id === 'asura' ||
          cutscene.id === 'frost') &&
          Array.from({ length: 18 }).map((_, i) => {
            const ang = (i / 18) * Math.PI * 2 + p * 0.15;
            const r1 = cutscene.id === 'blink' ? 180 : 280 - p * 40;
            const r2 = 760;
            const x1 = 600 + Math.cos(ang) * r1;
            const y1 = 360 + Math.sin(ang) * r1 * 0.65;
            const x2 = 600 + Math.cos(ang) * r2;
            const y2 = 360 + Math.sin(ang) * r2 * 0.65;
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={i % 2 === 0 ? cutscene.accent : cutscene.color}
                strokeWidth={i % 3 === 0 ? 4 : 2}
                strokeOpacity={0.55}
              />
            );
          })}

        {/* Thunder jagged lightning bolts */}
        {cutscene.id === 'thunder' && (
          <g stroke={cutscene.accent} strokeWidth="6" fill="none" strokeLinecap="round">
            <polyline
              points={`190,0 145,140 215,175 130,360 195,390 110,720`}
              strokeOpacity={0.85}
            />
            <polyline
              points={`1010,0 1055,150 980,210 1060,390 995,430 1090,720`}
              strokeOpacity={0.85}
            />
            <polyline
              points={`600,0 565,110 625,135 585,260`}
              stroke="#ffffff"
              strokeWidth="4"
              strokeOpacity={0.9}
            />
          </g>
        )}

        {/* Asura sweeping katana slash across the viewport */}
        {cutscene.id === 'asura' && (
          <g>
            <polygon
              points={`${slashX * 8 - 180},620 ${slashX * 10 + 180},120 ${slashX * 10 + 210},148 ${slashX * 8 - 140},648`}
              fill={cutscene.accent}
              fillOpacity={0.82}
            />
            <circle
              cx="600"
              cy="360"
              r={120 + p * 180}
              fill="none"
              stroke={cutscene.color}
              strokeWidth="5"
              strokeDasharray="24 14"
              strokeOpacity={0.75}
            />
          </g>
        )}

        {/* Cosmic expanding supernova rings */}
        {cutscene.id === 'cosmic' && (
          <g fill="none">
            {[0, 1, 2].map((ring) => {
              const rad = Math.max(20, ((p + ring * 0.25) % 1) * 520);
              return (
                <circle
                  key={ring}
                  cx="600"
                  cy="360"
                  r={rad}
                  stroke={ring % 2 === 0 ? '#38bdf8' : '#e879f9'}
                  strokeWidth={6 - ring}
                  strokeOpacity={Math.max(0, 1 - rad / 540) * 0.8}
                />
              );
            })}
          </g>
        )}

        {/* Poison dripping toxic edge tendrils along top */}
        {cutscene.id === 'poison' && (
          <g fill={cutscene.color} fillOpacity={0.85}>
            {[60, 180, 310, 440, 580, 720, 860, 1000, 1130].map((tx, idx) => {
              const dropLen = 65 + (idx % 3) * 42 + p * (48 + (idx % 2) * 35);
              return (
                <g key={tx}>
                  <rect x={tx - 10} y={0} width={20} height={dropLen} rx={10} />
                  <circle cx={tx} cy={dropLen + 14} r={10 + (idx % 2) * 4} fill={cutscene.accent} />
                </g>
              );
            })}
          </g>
        )}

        {/* Frost crystal shards framing corners */}
        {cutscene.id === 'frost' && (
          <g fill={cutscene.accent} fillOpacity={0.48} stroke="#ffffff" strokeWidth="2">
            <polygon points="0,0 240,60 110,175" />
            <polygon points="1200,0 960,60 1090,175" />
            <polygon points="0,720 220,660 110,545" />
            <polygon points="1200,720 980,660 1090,545" />
          </g>
        )}

        {/* Vital Surge healing cross pulse */}
        {cutscene.id === 'heal' && (
          <g transform={`translate(600, 360) scale(${0.7 + p * 0.85})`} opacity={0.42}>
            <rect x="-26" y="-110" width="52" height="220" rx="14" fill="#4ade80" />
            <rect x="-110" y="-26" width="220" height="52" rx="14" fill="#4ade80" />
          </g>
        )}
      </svg>

      {/* Center dynamic title slash card */}
      <div className="absolute inset-0 flex flex-col items-center justify-center px-4">
        <div
          className="relative px-8 py-4 text-center"
          style={{
            transform: `scale(${scale}) skewX(-8deg)`,
          }}
        >
          {/* Glowing horizontal accent slash behind title */}
          <div
            className="absolute inset-0 rounded-xl opacity-85 border-y-2"
            style={{
              background: `linear-gradient(90deg, transparent 0%, rgba(2,6,23,0.88) 18%, rgba(2,6,23,0.88) 82%, transparent 100%)`,
              borderColor: cutscene.accent,
              boxShadow: `0 0 42px ${cutscene.color}aa`,
            }}
          />
          <div className="relative z-10">
            <div
              className="text-xs sm:text-sm font-bold tracking-[0.28em] uppercase font-mono-num"
              style={{ color: cutscene.accent }}
            >
              {cutscene.isPreview ? 'SKILL PREVIEW · ' : ''}
              {cutscene.subtitle}
            </div>
            <div
              className="font-display text-4xl sm:text-6xl font-bold tracking-wider text-white leading-none mt-1"
              style={{
                textShadow: `0 0 24px ${cutscene.color}, 0 4px 12px rgba(0,0,0,0.9)`,
              }}
            >
              {cutscene.name}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
