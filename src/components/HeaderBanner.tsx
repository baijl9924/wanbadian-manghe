import { Settings } from 'lucide-react';

interface HeaderBannerProps {
  aiConfigured: boolean;
  onOpenSettings: () => void;
}

export function HeaderBanner({ aiConfigured, onOpenSettings }: HeaderBannerProps) {
  return (
    <header className="relative overflow-hidden bg-[#291D14] px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3.5 text-[#FFFBF2]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rounded-full bg-[#EA580C]/25 blur-2xl"
      />

      {/* Top compact status + settings row */}
      <div className="relative flex items-center justify-between gap-2 mb-2">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#3A291C] px-2.5 py-0.5 border border-[#EA580C]/30">
          <span className="h-2 w-2 rounded-full bg-[#EA580C] lantern-dot" aria-hidden="true" />
          <span className="text-[10.5px] font-medium text-[#FDE6C4]">
            {aiConfigured ? 'AI + 本地保本双引擎' : '20:00 清仓档 · 免登录本地秒算'}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="配置可选 AI 模型接口"
          title="配置可选 AI 模型接口"
          className="btn-press inline-flex items-center gap-1 rounded-full bg-[#3A291C] px-2.5 py-1 text-[10.5px] text-[#E7D7C1] hover:bg-[#4B3626] border border-[#5A4230]"
        >
          <Settings className="h-3 w-3 text-[#EA580C]" aria-hidden="true" />
          <span>{aiConfigured ? '已配 AI' : '接口'}</span>
        </button>
      </div>

      {/* Warm lightbox main title */}
      <div className="relative rounded-2xl border border-[#EA580C]/45 bg-gradient-to-br from-[#3C281A] via-[#312116] to-[#291D14] px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,251,242,0.08)]">
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="text-[22px] font-extrabold tracking-[-0.02em] text-balance text-[#FFFBF2] leading-tight">
            晚八点盲盒
          </h1>
          <span className="text-[10.5px] font-semibold text-[#F5C69A] shrink-0">
            社区小店临期组品 Agent
          </span>
        </div>
        <p className="mt-0.5 text-[12px] leading-snug text-[#EBD7BE]">
          帮社区小店把今晚剩货，变成不亏本的邻里拯救袋
        </p>
      </div>
    </header>
  );
}
