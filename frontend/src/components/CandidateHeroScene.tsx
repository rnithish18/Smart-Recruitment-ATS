import { Briefcase, FileText, TrendingUp } from 'lucide-react';

/**
 * Lazy-loaded original geometric laptop and orbit illustration for the Candidate cockpit hero.
 */
export default function CandidateHeroScene() {
  return (
    <div
      aria-hidden="true"
      className="relative hidden md:flex h-[170px] w-[280px] shrink-0 items-center justify-center select-none"
    >
      {/* Subtle hero orbit glow ring (static when prefers-reduced-motion: reduce) */}
      <div className="ats-hero-orbit absolute h-[146px] w-[146px] rounded-full border border-dashed border-[#A9B4D6]/45 bg-[#1B2A63]/35" />

      {/* Inner static soft halo */}
      <div className="absolute h-[108px] w-[108px] rounded-full border border-[#5B3FD0]/40 bg-[#0F1B3D]/55" />

      {/* Original geometric laptop illustration hosting unmodified supplied logo */}
      <div className="relative z-10 flex flex-col items-center">
        <div className="flex h-[84px] w-[132px] flex-col justify-between rounded-t-[10px] border-2 border-[#A9B4D6]/50 bg-[#0B1442] p-2.5 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="h-1.5 w-8 rounded-full bg-white/25" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]/80" />
          </div>
          <div className="flex items-center justify-center py-1">
            <img
              src="/brand/logo-v2.png"
              alt=""
              loading="lazy"
              className="h-9 w-24 object-contain"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 flex-1 rounded-full bg-[#2457D6]/75" />
            <span className="h-1.5 w-6 rounded-full bg-[#5B3FD0]/75" />
          </div>
        </div>
        <div className="h-[9px] w-[154px] rounded-b-[6px] border border-[#A9B4D6]/40 bg-gradient-to-r from-[#243B82] via-[#3A4D9B] to-[#243B82]" />
      </div>

      {/* Three drifting original geometric icon badges (no people, no emojis) */}
      <div className="ats-hero-float-a absolute left-2 top-3 z-20 flex items-center gap-1.5 rounded-[10px] border border-white/20 bg-[#1B2A63]/95 px-2.5 py-1.5 text-[11px] font-medium text-white shadow-md">
        <span className="flex h-6 w-6 items-center justify-center rounded-[6px] bg-[#2457D6]/40 text-[#93C5FD]">
          <Briefcase className="h-3.5 w-3.5" />
        </span>
        <span>Roles</span>
      </div>

      <div className="ats-hero-float-b absolute right-1 top-5 z-20 flex items-center gap-1.5 rounded-[10px] border border-white/20 bg-[#1B2A63]/95 px-2.5 py-1.5 text-[11px] font-medium text-white shadow-md">
        <span className="flex h-6 w-6 items-center justify-center rounded-[6px] bg-[#5B3FD0]/50 text-[#C4B5FD]">
          <TrendingUp className="h-3.5 w-3.5" />
        </span>
        <span>Match</span>
      </div>

      <div className="ats-hero-float-c absolute bottom-2 right-3 z-20 flex items-center gap-1.5 rounded-[10px] border border-white/20 bg-[#1B2A63]/95 px-2.5 py-1.5 text-[11px] font-medium text-white shadow-md">
        <span className="flex h-6 w-6 items-center justify-center rounded-[6px] bg-[#1F7A4D]/45 text-[#86EFAC]">
          <FileText className="h-3.5 w-3.5" />
        </span>
        <span>Resume</span>
      </div>
    </div>
  );
}
