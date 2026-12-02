import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Copy,
  Info,
  Leaf,
  PackageCheck,
  TicketCheck,
  TrendingUp,
} from 'lucide-react';
import { generateSecondWavePlan } from '../engine/localPlanner';
import { ClearancePlan, ReservationVoucher, SecondWavePlan } from '../types';

interface RecoverySummaryBarProps {
  plan: ClearancePlan;
  basePlan: ClearancePlan;
  stockMap: Record<string, number>;
  vouchers: ReservationVoucher[];
  highlightTick?: number;
  activeSecondWave: SecondWavePlan | null;
  onActivateSecondWave: (wave: SecondWavePlan) => void;
  onDeactivateSecondWave: () => void;
  onCopySecondWave: (text: string) => void;
}

export function RecoverySummaryBar({
  plan,
  basePlan,
  stockMap,
  vouchers,
  highlightTick = 0,
  activeSecondWave,
  onActivateSecondWave,
  onDeactivateSecondWave,
  onCopySecondWave,
}: RecoverySummaryBarProps) {
  const [showMethod, setShowMethod] = useState(false);
  const [showSecondWave, setShowSecondWave] = useState(false);

  const secondWaveActive = activeSecondWave !== null;
  const netSign = plan.netOverAllCost >= 0 ? '+' : '';
  const lockedCount = vouchers.length;
  const verifiedVouchers = vouchers.filter((v) => v.verified);
  const verifiedRevenue =
    Math.round(verifiedVouchers.reduce((sum, v) => sum + v.price, 0) * 10) / 10;

  const remainingBags = Object.values(stockMap).reduce((sum, n) => sum + n, 0);
  // Always compute preview from basePlan (never double-discount effectivePlan!), or show frozen activeSecondWave
  const secondWave = useMemo(
    () =>
      activeSecondWave ??
      (showSecondWave ? generateSecondWavePlan(basePlan, stockMap) : null),
    [activeSecondWave, showSecondWave, basePlan, stockMap]
  );

  const bookedPercent =
    plan.totalBags > 0 ? Math.min(100, Math.round((lockedCount / plan.totalBags) * 100)) : 0;
  const verifiedPercent =
    plan.totalBags > 0
      ? Math.min(100, Math.round((verifiedVouchers.length / plan.totalBags) * 100))
      : 0;

  const pureProfitBags = Math.max(0, plan.totalBags - plan.breakevenBags);

  return (
    <div className="rounded-3xl bg-gradient-to-br from-[#291D14] to-[#3B2A1D] p-4 text-[#FFFBF2] shadow-[var(--shadow-elevated)] border border-[#5A4230]">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#EA580C] px-2.5 py-0.5 text-[10.5px] font-bold text-white">
          <TrendingUp className="h-3 w-3" aria-hidden="true" />
          今晚清仓回血方案包
        </span>
        <span className="text-[11px] text-[#E7D3BC]">
          {plan.engineMode === 'ai' ? 'AI 智囊润色' : '本地保本精算'} · {plan.generatedAt}
        </span>
      </div>

      {/* Big revenue & bag count */}
      <div className="mt-2 flex items-end justify-between gap-3">
        <div>
          <div className="text-[11px] text-[#E7D3BC]">预计总回血营收</div>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-lg font-bold text-[#FB923C]">¥</span>
            <span className="text-[32px] font-extrabold leading-none tracking-[-0.03em] tabular-nums text-[#FFFBF2]">
              {plan.totalRevenue.toFixed(1).replace(/\.0$/, '')}
            </span>
          </div>
        </div>

        <div className="text-right">
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5">
            <PackageCheck className="h-4 w-4 text-[#FB923C]" aria-hidden="true" />
            <div className="text-left">
              <div className="text-[10px] text-[#E7D3BC] leading-none">可配盲盒总袋数</div>
              <div className="mt-0.5 text-[15px] font-extrabold leading-none text-white tabular-nums">
                {plan.totalBags} 袋
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Cost coverage & Breakeven Bags Callout */}
      <div className="mt-3 rounded-2xl bg-white/10 px-3 py-2.5 space-y-1.5 text-[11.5px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#FDE6C4]">
            {plan.coversAllInventoryCost
              ? `卖完覆盖全部货本 ¥${plan.allInventoryCost}`
              : `剩货总成本 ¥${plan.allInventoryCost}`}
          </span>
          <span
            className={`shrink-0 font-extrabold tabular-nums ${
              plan.netOverAllCost >= 0 ? 'text-[#4ADE80]' : 'text-[#FDBA74]'
            }`}
          >
            满清净赚 {netSign}¥{plan.netOverAllCost}
          </span>
        </div>

        {plan.coversAllInventoryCost && plan.breakevenBags > 0 && (
          <div className="flex items-center gap-1.5 text-[11px] text-[#F5C69A] pt-1 border-t border-white/10">
            <Coins className="h-3.5 w-3.5 text-[#FB923C] shrink-0" aria-hidden="true" />
            <span>
              {pureProfitBags > 0 ? (
                <>
                  <strong>回本临界点</strong>：卖出前{' '}
                  <strong className="text-white">{plan.breakevenBags} 袋</strong>{' '}
                  即收回全部货本，其余 {pureProfitBags} 袋全是纯赚！
                </>
              ) : (
                <>
                  <strong>回本临界点</strong>：全批 {plan.totalBags} 袋售罄即可收回全部货本并净赚{' '}
                  <strong className="text-[#4ADE80]">¥{plan.netOverAllCost}</strong>
                </>
              )}
            </span>
          </div>
        )}
      </div>

      {/* Live Merchant Verification Progress bar (GPU scaleX transform) */}
      {lockedCount > 0 && (
        <div
          key={highlightTick}
          className="mt-2.5 rounded-2xl bg-[#1677FF]/25 border border-[#60A5FA]/45 px-3 py-2.5 text-[11.5px] animate-stamp"
        >
          <div className="flex items-center justify-between gap-2 text-[#DBEAFE] mb-1.5">
            <span className="inline-flex items-center gap-1 font-bold">
              <TicketCheck className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
              今晚实时核销回血
            </span>
            <span className="tabular-nums font-extrabold text-[#4ADE80] text-[13px]">
              实收 ¥{verifiedRevenue}
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-white/15 relative">
            <div
              className="progress-fill absolute inset-0 rounded-full bg-[#93C5FD]"
              style={{ transform: `scaleX(${bookedPercent / 100})` }}
            />
            <div
              className="progress-fill absolute inset-0 rounded-full bg-[#4ADE80]"
              style={{ transform: `scaleX(${verifiedPercent / 100})` }}
            />
          </div>

          <div className="mt-1 flex items-center justify-between text-[10.5px] text-[#DBEAFE] tabular-nums">
            <span>已锁单 {lockedCount}/{plan.totalBags} 袋</span>
            <span>已到店核销 {verifiedVouchers.length}/{plan.totalBags} 袋</span>
          </div>
        </div>
      )}

      {/* Eco badge + Ant Forest energy */}
      <div className="mt-2.5 rounded-2xl bg-[#16A34A]/20 border border-[#16A34A]/45 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#16A34A] text-white">
            <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="text-[11.5px] font-semibold text-[#BBF7D0] leading-snug">
            预计拯救约 {plan.savedFoodKg}kg 美食 · 减碳 ~{plan.carbonReducedKg}kg · 蚂蚁森林能量约 +
            {plan.antForestTotalG}g（整批测算）
          </div>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={showMethod}
            onClick={() => setShowMethod((v) => !v)}
            className="btn-press inline-flex items-center gap-1 text-[10.5px] text-[#86EFAC] hover:underline"
          >
            <Info className="h-3 w-3" aria-hidden="true" />
            <span>算法与减碳口径</span>
            {showMethod ? (
              <ChevronUp className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            )}
          </button>

          {(remainingBags > 0 || secondWaveActive) && (
            <button
              type="button"
              aria-expanded={showSecondWave}
              onClick={() => setShowSecondWave((v) => !v)}
              className="btn-press inline-flex items-center gap-1 rounded-full bg-[#EA580C]/25 border border-[#FB923C]/50 px-2.5 py-0.5 text-[10.5px] font-bold text-[#FDBA74] hover:bg-[#EA580C]/40"
            >
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>
                {showSecondWave
                  ? '收起 20:45 二轮清仓'
                  : secondWaveActive
                    ? '20:45 二轮价生效中'
                    : `20:45 仍余${remainingBags}袋？二轮加速`}
              </span>
            </button>
          )}
        </div>

        {showMethod && (
          <div className="mt-2 rounded-xl bg-[#1E140E]/75 p-2.5 text-[10.5px] leading-relaxed text-[#E7D7C1] space-y-1 animate-fade-up">
            <p>
              • <strong>单袋硬保本口径</strong>：按组内「最贵那一袋」的真实成本校验策略底线，确保任意随机组合均不亏损（不含门店包材约 ¥0.5/袋）。
            </p>
            <p>
              • <strong>减碳与绿色能量口径</strong>：参考联合国粮农组织（FAO）食物浪费排放估算系数（每节约 1kg 食物约减排 2.5kg CO₂e），蚂蚁森林能量按公益低碳行为经验值做演示折算。
            </p>
          </div>
        )}

        {/* Dynamic 20:45 Second-Wave Clearance Agent Panel */}
        {showSecondWave && secondWave && (
          <div className="mt-2.5 rounded-2xl bg-[#FFFBF2] text-[#291D14] p-3 border border-[#FB923C] animate-fade-up space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-extrabold text-[#EA580C]">
                ⏱️ {secondWave.triggeredAt} · 剩余 {secondWave.remainingBags} 袋追降方案
              </span>
              <span className="text-[11px] font-bold text-[#15803D] tabular-nums">
                补回血 ¥{secondWave.newRemainingRevenue}
              </span>
            </div>

            <div className="space-y-1.5">
              {secondWave.tiers.map((wt) => {
                const profitSign = wt.worstProfitAfterPkg >= 0 ? '+' : '-';
                const absProfit = Math.abs(wt.worstProfitAfterPkg);
                return (
                  <div
                    key={wt.tierId}
                    className="flex items-center justify-between rounded-xl bg-white border border-[#EFE2CE] px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <span className="font-bold">{wt.title}</span>
                      <span className="text-[#755E4C] ml-1.5">余{wt.remaining}袋</span>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      {wt.canDiscount ? (
                        <>
                          <span className="line-through text-[#755E4C] mr-1">¥{wt.oldPrice}</span>
                          <span className="font-extrabold text-[#EA580C]">¥{wt.newPrice}</span>
                        </>
                      ) : (
                        <span className="font-extrabold text-[#291D14]">
                          底价 ¥{wt.newPrice}
                        </span>
                      )}
                      <span
                        className={`ml-1.5 text-[10px] ${
                          wt.worstProfitAfterPkg >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                        }`}
                      >
                        (扣包材{profitSign}¥{absProfit})
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  secondWaveActive
                    ? onDeactivateSecondWave()
                    : onActivateSecondWave(secondWave)
                }
                className={`btn-press flex-1 flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold ${
                  secondWaveActive
                    ? 'bg-[#291D14] text-white'
                    : 'bg-[#16A34A] text-white hover:bg-[#15803D]'
                }`}
              >
                <span>
                  {secondWaveActive ? '↩️ 恢复首轮价格' : '⚡ 同步二轮价至抢鲜卡'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onCopySecondWave(secondWave.urgentCopy)}
                className="btn-press flex-1 flex items-center justify-center gap-1 rounded-xl bg-[#EA580C] py-2 text-[11px] font-bold text-white hover:bg-[#D94E08]"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>复制催单文案</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
