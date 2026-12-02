import { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Cpu,
  Lightbulb,
  ShoppingBag,
  SlidersHorizontal,
} from 'lucide-react';
import { AgentConstraints, BlindBoxTier } from '../types';

interface BlindBoxCardsProps {
  tiers: BlindBoxTier[];
  agentDecisions: string[];
  constraints: AgentConstraints;
  onChangeConstraints: (next: AgentConstraints) => void;
  onApplyAutoFix: (fix: NonNullable<BlindBoxTier['autoFix']>, tierPrice: number) => void;
}

export function BlindBoxCards({
  tiers,
  agentDecisions,
  constraints,
  onChangeConstraints,
  onApplyAutoFix,
}: BlindBoxCardsProps) {
  const [showAllDecisions, setShowAllDecisions] = useState(false);

  const visibleDecisions = showAllDecisions ? agentDecisions : agentDecisions.slice(0, 2);

  return (
    <div className="space-y-3">
      {/* Compact Agent Decision Reasoning & Live Constraint Toggles */}
      <div className="rounded-3xl border border-[#EA580C]/25 bg-[#FFF7EC] p-3">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[12px] font-extrabold text-[#291D14]">
            <Cpu className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
            <span>Agent 推演与约束微调</span>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#755E4C]">
            <SlidersHorizontal className="h-3 w-3 text-[#EA580C]" aria-hidden="true" />
            点按即重算
          </span>
        </div>

        {/* 3 interactive constraint chips */}
        <div className="flex flex-wrap gap-1.5 mb-2" role="group" aria-label="组品约束开关">
          <button
            type="button"
            aria-pressed={constraints.prioritizePerishable}
            onClick={() =>
              onChangeConstraints({
                ...constraints,
                prioritizePerishable: !constraints.prioritizePerishable,
              })
            }
            className={`btn-press rounded-full px-2.5 py-1 text-[10.5px] font-bold border ${
              constraints.prioritizePerishable
                ? 'bg-[#291D14] border-[#291D14] text-white'
                : 'bg-white border-[#E6D5BE] text-[#6B5544]'
            }`}
          >
            🥛 易腐优先主力袋
          </button>

          <button
            type="button"
            aria-pressed={constraints.maxLightBagPrice !== null}
            onClick={() =>
              onChangeConstraints({
                ...constraints,
                maxLightBagPrice: constraints.maxLightBagPrice !== null ? null : 15,
              })
            }
            className={`btn-press rounded-full px-2.5 py-1 text-[10.5px] font-bold border tabular-nums ${
              constraints.maxLightBagPrice !== null
                ? 'bg-[#EA580C] border-[#EA580C] text-white'
                : 'bg-white border-[#E6D5BE] text-[#6B5544]'
            }`}
          >
            💰 小袋控价 ≤¥{constraints.maxLightBagPrice ?? 15}
          </button>

          <button
            type="button"
            aria-pressed={constraints.strictNoRepeat}
            onClick={() =>
              onChangeConstraints({
                ...constraints,
                strictNoRepeat: !constraints.strictNoRepeat,
              })
            }
            className={`btn-press rounded-full px-2.5 py-1 text-[10.5px] font-bold border ${
              constraints.strictNoRepeat
                ? 'bg-[#16A34A] border-[#16A34A] text-white'
                : 'bg-white border-[#E6D5BE] text-[#6B5544]'
            }`}
          >
            ⚖️ 严防同品堆积
          </button>
        </div>

        {/* Concise reasoning statements */}
        <ul className="space-y-1 text-[11px] leading-relaxed text-[#5C4738]">
          {visibleDecisions.map((line, idx) => (
            <li key={idx} className="flex items-start gap-1.5">
              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#EA580C] shrink-0" aria-hidden="true" />
              <span>{line}</span>
            </li>
          ))}
        </ul>

        {agentDecisions.length > 2 && (
          <button
            type="button"
            aria-expanded={showAllDecisions}
            onClick={() => setShowAllDecisions((v) => !v)}
            className="btn-press mt-1.5 inline-flex items-center gap-0.5 text-[10.5px] font-bold text-[#C2410C] hover:underline"
          >
            <span>{showAllDecisions ? '收起推演详情' : `展开全部推演 (${agentDecisions.length})`}</span>
            {showAllDecisions ? (
              <ChevronUp className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Blind Box Tier Cards */}
      <div className="flex items-center justify-between px-0.5 pt-1">
        <h3 className="text-[13.5px] font-extrabold text-[#291D14] flex items-center gap-1.5 text-balance">
          <ShoppingBag className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
          <span>智能盲盒组品卡（共 {tiers.length} 档）</span>
        </h3>
        <span className="text-[11px] font-medium text-[#755E4C]">均衡装箱 · 无单袋亏本</span>
      </div>

      {tiers.map((tier, idx) => {
        const isInvertedPrice = tier.price >= tier.originalPrice * 0.98;
        return (
          <article
            key={tier.id}
            style={{ ['--notch-bg' as string]: '#FFFBF2' }}
            className="stagger-item relative overflow-hidden rounded-3xl border border-[#E7D4BA] bg-gradient-to-b from-[#FFFFFF] to-[#FDF6EB] p-4 shadow-[var(--shadow-card)]"
          >
            {/* Top header: badge + limited count */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold text-white ${
                      idx === 0 ? 'bg-[#EA580C]' : 'bg-[#291D14]'
                    }`}
                  >
                    {tier.badge}
                  </span>
                  <span className="rounded-md bg-[#F7ECD8] px-2 py-0.5 text-[10px] font-bold text-[#6B5544]">
                    {isInvertedPrice ? '保本价' : `${tier.discountRate} 折`}
                  </span>
                  <span className="rounded-md bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#15803D]">
                    {tier.itemsPerBagText}
                  </span>
                </div>
                <h4 className="mt-1.5 text-[16px] font-extrabold text-[#291D14] leading-tight text-balance">
                  {tier.title}
                </h4>
                <p className="text-[11px] text-[#755E4C] mt-0.5">{tier.subtitle}</p>
              </div>

              <div className="text-right shrink-0">
                <div className="flex items-baseline justify-end gap-0.5">
                  <span className="text-xs font-bold text-[#EA580C]">¥</span>
                  <span className="text-[26px] font-extrabold leading-none tracking-[-0.02em] text-[#EA580C] tabular-nums">
                    {tier.price}
                  </span>
                </div>
                {!isInvertedPrice && (
                  <div className="mt-1 text-[11px] text-[#755E4C] line-through tabular-nums">
                    均原价 ¥{tier.originalPrice}
                  </div>
                )}
                <div className="mt-1 inline-block rounded-full bg-[#FFF3E4] border border-[#EA580C]/30 px-2 py-0.5 text-[10px] font-bold text-[#C2410C] tabular-nums">
                  限量 {tier.bagCount} 袋
                </div>
              </div>
            </div>

            {/* Bag contents (clearly separating per-bag guaranteed vs whole-tier pool) */}
            <div className="mt-3 rounded-2xl bg-[#FFFBF2] border border-[#EFE2CE] p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#6B5544]">
                <span>袋内组品搭配（{tier.itemsPerBagText}）</span>
                <span className="font-normal text-[#755E4C] tabular-nums">
                  原价区间 ¥{tier.minOrigInTier}~¥{tier.maxOrigInTier}
                </span>
              </div>

              {tier.guaranteedItems.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {tier.guaranteedItems.map((item) => (
                    <span
                      key={`g-${item.itemId}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-white border border-[#E6D5BE] px-2.5 py-1 text-[11.5px] font-semibold text-[#291D14]"
                    >
                      <span className="rounded bg-[#EA580C]/12 px-1 py-0.5 text-[9.5px] font-bold text-[#C2410C]">
                        每袋必含
                      </span>
                      <span>
                        {item.name} ×{item.guaranteedCount}
                        {item.unit}
                      </span>
                    </span>
                  ))}
                </div>
              )}

              {tier.randomPool.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-dashed border-[#EFE2CE]">
                  <span className="text-[10.5px] font-bold text-[#6B5544]">
                    {tier.minExtraRandom === tier.maxExtraRandom
                      ? `再随机配 ${tier.minExtraRandom} 件：`
                      : `再随机配 ${tier.minExtraRandom}~${tier.maxExtraRandom} 件：`}
                  </span>
                  {tier.randomPool.map((item) => (
                    <span
                      key={`r-${item.itemId}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#F7ECD8]/75 border border-[#E6D5BE] px-2 py-0.5 text-[11px] font-medium text-[#5C4738]"
                    >
                      {item.name}（池共{item.totalUnits}
                      {item.unit}）
                    </span>
                  ))}
                </div>
              )}
            </div>

            {tier.hasPriceWarning && tier.priceWarningText && (
              <div className="mt-2.5 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] px-2.5 py-2 text-[11px] text-[#B91C1C] space-y-1.5">
                <div className="flex items-start gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{tier.priceWarningText}</span>
                </div>
                {tier.autoFix && (
                  <button
                    type="button"
                    onClick={() => onApplyAutoFix(tier.autoFix!, tier.price)}
                    className="btn-press inline-flex items-center gap-1 rounded-lg bg-[#EA580C] px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-[#D94E08]"
                  >
                    <span>✨ 阿宝自愈建议：{tier.autoFix.label}</span>
                  </button>
                )}
              </div>
            )}

            {tier.hasPackagingWarning && !tier.hasPriceWarning && (
              <div className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-[#FFFBEB] border border-[#FCD34D] px-2.5 py-1.5 text-[10.5px] text-[#92400E]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  最差袋毛利低于 ¥1，扣除牛皮纸袋/冰袋等包材（约 ¥0.5~¥0.8）后接近零利润，建议微调策略。
                </span>
              </div>
            )}

            {/* Ticket tear-notch dashed divider */}
            <div className="ticket-divider my-3.5" aria-hidden="true" />

            {/* Cost & Margin 3-column grid */}
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-xl bg-[#FFFBF2] border border-[#EFE2CE] py-1.5 px-1">
                <div className="text-[10px] font-medium text-[#755E4C]">最贵袋成本</div>
                <div className="text-[13px] font-extrabold text-[#291D14] tabular-nums">
                  ¥{tier.maxCostInAnyBag}
                </div>
                <div className="text-[9.5px] text-[#755E4C] tabular-nums">
                  均 ¥{tier.avgCostPerBag}
                </div>
              </div>
              <div className="rounded-xl bg-[#FFFBF2] border border-[#EFE2CE] py-1.5 px-1">
                <div className="text-[10px] font-medium text-[#755E4C]">单袋保底赚</div>
                <div className="text-[13px] font-extrabold text-[#15803D] tabular-nums">
                  +¥{tier.worstBagProfit}
                </div>
                <div className="text-[9.5px] text-[#755E4C] tabular-nums">
                  均赚 +¥{tier.profitPerBag}
                </div>
              </div>
              <div className="rounded-xl bg-[#DCFCE7] border border-[#BBF7D0] py-1.5 px-1">
                <div className="text-[10px] font-medium text-[#15803D]">平均毛利率</div>
                <div className="text-[13px] font-extrabold text-[#15803D] tabular-nums">
                  {tier.marginPercent}%
                </div>
                <div className="text-[9.5px] text-[#15803D]">0亏本校验</div>
              </div>
            </div>

            {/* Allergen / Storage tags */}
            <div className="mt-2.5 flex flex-wrap gap-1">
              {tier.foodSafetyTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-md bg-[#F7ECD8]/70 px-2 py-0.5 text-[10px] font-medium text-[#6B5544]"
                >
                  {tag}
                </span>
              ))}
            </div>

            {/* 1-sentence business logic */}
            <div className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-[#F7ECD8]/65 px-2.5 py-2 text-[11px] leading-relaxed text-[#5C4738]">
              <Lightbulb className="h-3.5 w-3.5 text-[#EA580C] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{tier.businessLogic}</span>
            </div>
          </article>
        );
      })}
    </div>
  );
}
