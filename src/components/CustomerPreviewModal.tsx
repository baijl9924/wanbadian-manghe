import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Leaf,
  Lock,
  Nfc,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Store,
  TicketCheck,
  Undo2,
  X,
} from 'lucide-react';
import { ClearancePlan, ReservationVoucher } from '../types';
import { QrCodeSvg } from './QrCodeSvg';

interface CustomerPreviewModalProps {
  open: boolean;
  plan: ClearancePlan;
  customerShelfPhotoUrl: string | null;
  stockMap: Record<string, number>;
  vouchers: ReservationVoucher[];
  isSharedEntry?: boolean;
  onClose: () => void;
  onExitSharedMode?: () => void;
  onReserveBag: (tierId: string) => void;
  onReleaseVoucher: (voucherId: string) => void;
  onVerifyVoucher: (voucherId: string) => void;
  onUnverifyVoucher: (voucherId: string) => void;
  onResetStock: () => void;
}

function computeInitialSecondsLeft(
  startTime: string,
  closingTime: string
): {
  seconds: number;
  mode: 'live' | 'daytime_sim' | 'late_drill';
} {
  const [chStr, cmStr] = closingTime.split(':');
  const parsedCH = Number.parseInt(chStr, 10);
  const parsedCM = Number.parseInt(cmStr, 10);
  const closeHour = Number.isNaN(parsedCH) ? 21 : parsedCH;
  const closeMin = Number.isNaN(parsedCM) ? 30 : parsedCM;

  const [shStr, smStr] = startTime.split(':');
  const parsedSH = Number.parseInt(shStr, 10);
  const parsedSM = Number.parseInt(smStr, 10);
  const startHour = Number.isNaN(parsedSH) ? 20 : parsedSH;
  const startMin = Number.isNaN(parsedSM) ? 0 : parsedSM;

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const closeMinutes = closeHour * 60 + closeMin;
  const startMinutes = startHour * 60 + startMin;

  if (nowMinutes >= closeMinutes) {
    // Past closing time at night: enter 45-min interactive drill window so reviewers are never deadlocked
    return { seconds: 45 * 60, mode: 'late_drill' };
  }

  if (nowMinutes >= Math.max(19 * 60 + 30, startMinutes)) {
    const diff = Math.max(60, (closeMinutes - nowMinutes) * 60 - now.getSeconds());
    return { seconds: diff, mode: 'live' };
  }

  const windowMinutes = Math.max(20, closeMinutes - startMinutes);
  return { seconds: windowMinutes * 60, mode: 'daytime_sim' };
}

function formatCountdown(secondsLeft: number): string {
  const safe = Math.max(0, secondsLeft);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export function CustomerPreviewModal({
  open,
  plan,
  customerShelfPhotoUrl,
  stockMap,
  vouchers,
  isSharedEntry = false,
  onClose,
  onExitSharedMode,
  onReserveBag,
  onReleaseVoucher,
  onVerifyVoucher,
  onUnverifyVoucher,
  onResetStock,
}: CustomerPreviewModalProps) {
  const [roleTab, setRoleTab] = useState<'customer' | 'merchant'>('customer');
  const [selectedTierId, setSelectedTierId] = useState<string>(plan.tiers[0]?.id || '');
  const [selectedVoucherId, setSelectedVoucherId] = useState<string>('');
  const [codeFilter, setCodeFilter] = useState('');
  const [nfcFlashMsg, setNfcFlashMsg] = useState<string | null>(null);

  const voucherRef = useRef<HTMLDivElement | null>(null);
  const prevVoucherCountRef = useRef(vouchers.length);

  const initialTimer = useMemo(
    () => computeInitialSecondsLeft(plan.startTime, plan.closingTime),
    [plan.startTime, plan.closingTime, open]
  );
  const [countdownSec, setCountdownSec] = useState<number>(initialTimer.seconds);
  const isClosed = countdownSec <= 0;

  useEffect(() => {
    setCountdownSec(initialTimer.seconds);
  }, [initialTimer]);

  useEffect(() => {
    if (open) {
      setRoleTab('customer');
      setNfcFlashMsg(null);
    }
  }, [open]);

  useEffect(() => {
    if (plan.tiers.length > 0 && !plan.tiers.some((t) => t.id === selectedTierId)) {
      setSelectedTierId(plan.tiers[0].id);
    }
  }, [plan, selectedTierId]);

  useEffect(() => {
    if (vouchers.length > prevVoucherCountRef.current && vouchers[0]) {
      setSelectedVoucherId(vouchers[0].id);
      window.setTimeout(() => {
        voucherRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    } else if (vouchers.length > 0 && !vouchers.some((v) => v.id === selectedVoucherId)) {
      setSelectedVoucherId(vouchers[0].id);
    }
    prevVoucherCountRef.current = vouchers.length;
  }, [vouchers, selectedVoucherId]);

  useEffect(() => {
    if (!open || isClosed) return;
    const timer = window.setInterval(() => {
      setCountdownSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, isClosed]);

  useEffect(() => {
    if (!open || isSharedEntry) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isSharedEntry, onClose]);

  useEffect(() => {
    if (!vouchers.some((v) => v.verified)) {
      setNfcFlashMsg(null);
    }
  }, [vouchers]);

  if (!open || plan.tiers.length === 0) return null;

  const activeTier =
    plan.tiers.find((t) => t.id === selectedTierId) || plan.tiers[0];
  const remaining = stockMap[activeTier.id] ?? activeTier.bagCount;
  const bookedCount = activeTier.bagCount - remaining;
  const soldOut = remaining <= 0;
  const bookedPercent =
    activeTier.bagCount > 0
      ? Math.min(100, Math.round((bookedCount / activeTier.bagCount) * 100))
      : 0;

  const activeVoucher =
    vouchers.find((v) => v.id === selectedVoucherId) || vouchers[0] || null;

  const verifiedList = vouchers.filter((v) => v.verified);
  const verifiedTotalRevenue =
    Math.round(verifiedList.reduce((s, v) => s + v.price, 0) * 10) / 10;

  // Sort unverified vouchers to the top in Merchant Verify Desk
  const sortedMerchantVouchers = [...vouchers].sort(
    (a, b) => Number(Boolean(a.verified)) - Number(Boolean(b.verified))
  );
  const filteredMerchantVouchers = sortedMerchantVouchers.filter((v) =>
    codeFilter.trim()
      ? v.pickupCode.toLowerCase().includes(codeFilter.trim().toLowerCase()) ||
        v.tierTitle.includes(codeFilter.trim())
      : true
  );

  const isPriceInverted = activeTier.price >= activeTier.originalPrice * 0.98;

  const handleQuickNfcVerify = () => {
    const target =
      filteredMerchantVouchers.find((v) => !v.verified) ||
      vouchers.find((v) => !v.verified);
    if (!target) {
      setNfcFlashMsg('当前已无待核销订单');
      return;
    }
    onVerifyVoucher(target.id);
    setNfcFlashMsg(
      `「碰一下」感应成功：${target.pickupCode} 已收款 ¥${target.price}，蚂蚁森林能量 +${target.antForestEnergyG}g 已计入社区低碳账单！`
    );
  };

  const innerContent = (
    <div
      className={
        isSharedEntry
          ? 'w-full max-w-[430px] min-h-screen bg-[#FFFBF2] border-x border-[#E8D8C3] shadow-2xl flex flex-col'
          : 'sheet-panel warm-scroll overscroll-contain relative max-h-[92vh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FFFBF2] border border-[#EFE2CE] shadow-[var(--shadow-elevated)]'
      }
    >
      {/* Sticky Alipay Header */}
      <div className="sticky top-0 z-10 bg-[#1677FF] px-4 pt-3 pb-2.5 text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-black text-[#1677FF]"
            >
              支
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[12.5px] font-bold leading-none truncate">
                <span>阿宝 · 晚八点社区抢鲜卡</span>
                {isSharedEntry && (
                  <span className="rounded bg-white/25 px-1.5 py-0.5 text-[9px]">
                    邻里扫码专享
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-[10px] text-white/85 truncate">
                芝麻信用免押锁袋 · 到店「碰一下」秒核销
              </div>
            </div>
          </div>

          {!isSharedEntry && (
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭弹窗"
              className="btn-press rounded-full bg-white/15 px-2.5 py-1 text-[10.5px] font-bold hover:bg-white/25 flex items-center gap-1 shrink-0"
            >
              <span>{verifiedList.length > 0 ? '看主屏实收' : '关闭'}</span>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Role Switcher ONLY in Merchant Preview Mode */}
        {!isSharedEntry && (
          <div
            role="tablist"
            aria-label="切换顾客与店主视角"
            className="mt-2.5 grid grid-cols-2 gap-1 rounded-xl bg-black/15 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={roleTab === 'customer'}
              onClick={() => setRoleTab('customer')}
              className={`btn-press rounded-lg py-1.5 text-[11px] font-bold ${
                roleTab === 'customer'
                  ? 'bg-white text-[#1677FF] shadow-xs'
                  : 'text-white/90 hover:text-white'
              }`}
            >
              🛍️ 邻居抢鲜卡（C端）
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={roleTab === 'merchant'}
              onClick={() => setRoleTab('merchant')}
              className={`btn-press rounded-lg py-1.5 text-[11px] font-bold tabular-nums ${
                roleTab === 'merchant'
                  ? 'bg-white text-[#1677FF] shadow-xs'
                  : 'text-white/90 hover:text-white'
              }`}
            >
              📱 店主碰一下核销（{vouchers.length}单）
            </button>
          </div>
        )}
      </div>

      {roleTab === 'customer' || isSharedEntry ? (
        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3.5 flex-1">
          {customerShelfPhotoUrl && (
            <div className="relative overflow-hidden rounded-2xl border border-[#EFE2CE]">
              <img
                src={customerShelfPhotoUrl}
                alt="门店晚间货架实拍"
                width={400}
                height={112}
                className="h-28 w-full object-cover"
              />
              <div className="absolute bottom-1.5 left-2 rounded-full bg-[#291D14]/80 px-2.5 py-0.5 text-[10px] font-semibold text-[#FFFBF2]">
                📸 店主晚间实拍余货
              </div>
            </div>
          )}

          {/* Store & closing countdown */}
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-white border border-[#EFE2CE] px-3 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FFF3E4] text-[#EA580C]">
                <Store className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-[13px] font-extrabold text-[#291D14] truncate">
                  {plan.shopName}
                </div>
                <div className="text-[10.5px] text-[#755E4C] truncate">
                  {plan.pickupWindow}
                </div>
              </div>
            </div>
            <div className="shrink-0 rounded-xl bg-[#FFF3E4] border border-[#EA580C]/30 px-2.5 py-1 text-right">
              <div className="flex items-center justify-end gap-1 text-[9.5px] font-semibold text-[#C2410C]">
                <Clock className="h-3 w-3" aria-hidden="true" />
                <span>
                  {initialTimer.mode === 'live'
                    ? `距 ${plan.closingTime} 截单`
                    : initialTimer.mode === 'late_drill'
                      ? isSharedEntry
                        ? `临期延迟开放`
                        : `已过${plan.closingTime} · 演练窗`
                      : `晚${plan.startTime}档 · 距 ${plan.closingTime}`}
                </span>
              </div>
              <div className="text-xs font-extrabold tabular-nums text-[#291D14]">
                {isClosed ? '当前时段截单' : formatCountdown(countdownSec)}
              </div>
            </div>
          </div>

          {/* Tier switcher */}
          {plan.tiers.length > 1 && (
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="选择盲盒档位">
              {plan.tiers.map((tier) => {
                const isSelected = tier.id === activeTier.id;
                const tierRem = stockMap[tier.id] ?? tier.bagCount;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedTierId(tier.id)}
                    className={`btn-press rounded-2xl p-2.5 text-left border ${
                      isSelected
                        ? 'bg-[#291D14] border-[#291D14] text-[#FFFBF2]'
                        : 'bg-white border-[#EFE2CE] text-[#291D14]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className={isSelected ? 'text-[#FDBA74] font-bold' : 'text-[#C2410C] font-bold'}>
                        {tier.badge}
                      </span>
                      <span className={`tabular-nums ${isSelected ? 'text-[#E7D7C1]' : 'text-[#755E4C]'}`}>
                        余 {tierRem} 袋
                      </span>
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                      <span className="text-base font-extrabold text-[#EA580C]">¥{tier.price}</span>
                      {tier.price < tier.originalPrice * 0.98 && (
                        <span
                          className={`text-[10.5px] line-through ${
                            isSelected ? 'text-[#C7B39F]' : 'text-[#755E4C]'
                          }`}
                        >
                          ¥{tier.originalPrice}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Customer blind box main card */}
          <div className="rounded-3xl bg-white border border-[#EFE2CE] p-4 shadow-[var(--shadow-card)]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#15803D]">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  {plan.freshnessPromise}
                </div>
                <h3 className="mt-1.5 text-[17px] font-extrabold text-[#291D14] text-balance">
                  {activeTier.title}
                </h3>
                <div className="mt-0.5 text-[11px] font-semibold text-[#755E4C] tabular-nums">
                  {activeTier.itemsPerBagText} · 袋内价值 ¥{activeTier.minOrigInTier}~¥
                  {activeTier.maxOrigInTier}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[24px] font-extrabold leading-none tracking-[-0.02em] text-[#EA580C] tabular-nums">
                  ¥{activeTier.price}
                </div>
                {!isPriceInverted && (
                  <div className="mt-0.5 text-[11px] text-[#755E4C] line-through tabular-nums">
                    门店均价 ¥{activeTier.originalPrice}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-3 space-y-2">
              {activeTier.guaranteedItems.length > 0 && (
                <div className="rounded-2xl bg-[#FFFBF2] border border-[#EFE2CE] p-2.5">
                  <div className="text-[11px] font-bold text-[#C2410C] mb-1">
                    ✅ 本袋必含好物
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeTier.guaranteedItems.map((item) => (
                      <span
                        key={item.itemId}
                        className="rounded-xl bg-white border border-[#E6D5BE] px-2.5 py-1 text-xs font-semibold text-[#291D14]"
                      >
                        {item.name} ×{item.guaranteedCount}
                        {item.unit}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {activeTier.randomPool.length > 0 && (
                <div className="rounded-2xl bg-[#F7ECD8]/55 border border-[#EFE2CE] p-2.5">
                  <div className="text-[11px] font-bold text-[#6B5544] mb-1">
                    🎁{' '}
                    {activeTier.minExtraRandom > 0
                      ? activeTier.minExtraRandom === activeTier.maxExtraRandom
                        ? `再随机装入 ${activeTier.minExtraRandom} 件（池内优选）`
                        : `再随机装入 ${activeTier.minExtraRandom}~${activeTier.maxExtraRandom} 件（池内优选）`
                      : '盲盒随机好物池'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeTier.randomPool.map((item) => (
                      <span
                        key={item.itemId}
                        className="rounded-xl bg-white/85 border border-[#E6D5BE] px-2.5 py-1 text-[11.5px] font-medium text-[#5C4738]"
                      >
                        {item.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1">
              {activeTier.foodSafetyTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-md bg-[#FFFBF2] border border-[#EFE2CE] px-2 py-0.5 text-[10px] font-medium text-[#6B5544]"
                >
                  {tag}
                </span>
              ))}
            </div>

            <div className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] px-2.5 py-1.5 text-[10.5px] font-semibold text-[#1D4ED8]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                芝麻信用免押先锁袋，超时自动释放 · 预计得蚂蚁森林能量 +{activeTier.antForestEnergyG}g
              </span>
            </div>

            <div className="mt-3.5">
              <div className="flex items-center justify-between text-[11.5px] mb-1">
                <span className="font-semibold text-[#291D14]">
                  {soldOut
                    ? '本档盲盒已全部被邻居抢光'
                    : bookedCount === 0
                      ? `刚刚上架 · 0/${activeTier.bagCount} 袋已约`
                      : `已抢 ${bookedCount}/${activeTier.bagCount} 袋 · 仅剩 ${remaining} 袋`}
                </span>
                <span className="text-[#C2410C] font-bold tabular-nums">{bookedPercent}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F3E6D3] relative">
                <div
                  className={`progress-fill absolute inset-0 rounded-full ${
                    soldOut ? 'bg-[#16A34A]' : 'bg-gradient-to-r from-[#EA580C] to-[#F59E0B]'
                  }`}
                  style={{ transform: `scaleX(${bookedPercent / 100})` }}
                />
              </div>
            </div>

            {!soldOut && !isClosed ? (
              <button
                type="button"
                onClick={() => onReserveBag(activeTier.id)}
                className="btn-press mt-4 w-full flex items-center justify-center gap-2 rounded-2xl bg-[#EA580C] px-4 py-3 text-[13.5px] font-bold text-white shadow-md shadow-[#EA580C]/25 hover:bg-[#D94E08]"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>立即预约锁 1 袋（到店核销）</span>
              </button>
            ) : (
              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  disabled
                  className="flex-1 rounded-2xl bg-[#E7D7C1] px-4 py-3 text-xs font-bold text-[#6B5544]"
                >
                  {isClosed
                    ? isSharedEntry
                      ? '本场次已截单'
                      : '当前演示窗口已倒计时结束'
                    : '当前档位已约满'}
                </button>
                {isClosed ? (
                  <button
                    type="button"
                    onClick={() => setCountdownSec(30 * 60)}
                    className="btn-press inline-flex items-center gap-1 rounded-2xl bg-[#EA580C] px-3 py-3 text-xs font-bold text-white"
                  >
                    <span>延长 +30分</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onResetStock}
                    className="btn-press inline-flex items-center gap-1 rounded-2xl border border-[#E6D5BE] bg-white px-3 py-3 text-xs font-semibold text-[#291D14] hover:bg-[#F7ECD8]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>重置库存</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Instant Scannable QR Pickup Voucher Card */}
          {activeVoucher && (
            <div
              ref={voucherRef}
              className="rounded-3xl border-2 border-[#16A34A] bg-white p-4 shadow-md animate-stamp"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-dashed border-[#D3EBD9]">
                <div className="flex items-center gap-1.5">
                  <TicketCheck className="h-5 w-5 text-[#16A34A]" aria-hidden="true" />
                  <div>
                    <div className="text-[13.5px] font-extrabold text-[#291D14]">
                      我的锁单核销凭证
                    </div>
                    <div className="text-[10.5px] text-[#15803D] font-medium">
                      {activeVoucher.pickupWindow}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[10px] font-extrabold text-[#15803D] tabular-nums">
                  <Leaf className="h-3 w-3" aria-hidden="true" />
                  森林能量 +{activeVoucher.antForestEnergyG}g
                </span>
              </div>

              <div className="mt-3 flex items-center gap-3.5">
                <div className="shrink-0 text-center">
                  <QrCodeSvg
                    payload={`晚八点盲盒|${activeVoucher.shopName}|${activeVoucher.pickupCode}|${activeVoucher.tierTitle}|¥${activeVoucher.price}`}
                    size={112}
                  />
                  <div className="mt-1 text-[9.5px] text-[#755E4C]">真实可扫核销码</div>
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="inline-block rounded-lg bg-[#FFF3E4] border border-[#EA580C]/35 px-2 py-0.5 text-[11px] font-extrabold text-[#C2410C]">
                    取货口令：{activeVoucher.pickupCode}
                  </div>
                  <div className="text-[13px] font-bold text-[#291D14] truncate">
                    {activeVoucher.tierTitle}
                  </div>
                  <div className="text-[11px] text-[#755E4C] tabular-nums">
                    {activeVoucher.shopName} · ¥{activeVoucher.price}
                    {activeVoucher.originalPrice > activeVoucher.price && (
                      <span>
                        （省 ¥
                        {Math.max(
                          0,
                          Math.round((activeVoucher.originalPrice - activeVoucher.price) * 10) / 10
                        )}
                        ）
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-[10.5px] text-[#15803D] font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {activeVoucher.verified
                        ? `已于 ${activeVoucher.verifiedAt} 到店核销收款`
                        : `锁单时间 ${activeVoucher.createdAt} · 待核销`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Release / Jump actions */}
              <div className="mt-3 flex items-center gap-2">
                {!activeVoucher.verified && (
                  <button
                    type="button"
                    onClick={() => onReleaseVoucher(activeVoucher.id)}
                    className="btn-press rounded-xl border border-[#E6D5BE] bg-white px-3 py-2 text-[11px] font-semibold text-[#6B5544] hover:bg-[#FEF2F2] hover:text-[#DC2626] shrink-0"
                  >
                    取消释放名额
                  </button>
                )}

                {!isSharedEntry && (
                  <button
                    type="button"
                    onClick={() => setRoleTab('merchant')}
                    className="btn-press flex-1 flex items-center justify-center gap-1 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] py-2 px-2.5 text-[11px] font-bold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                  >
                    <span>店主「碰一下」核销台验码</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {vouchers.length > 1 && (
                <div className="mt-2.5 pt-2 border-t border-[#F2EAE0] text-[11px] text-[#755E4C] flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-[#291D14]">切换凭证：</span>
                  {vouchers.map((v) => {
                    const isCurrent = v.id === activeVoucher.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVoucherId(v.id)}
                        className={`btn-press rounded-md px-2 py-0.5 text-[10.5px] font-bold border ${
                          isCurrent
                            ? 'bg-[#291D14] border-[#291D14] text-white'
                            : v.verified
                              ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]'
                              : 'bg-[#F7ECD8] border-[#E6D5BE] text-[#5C4738]'
                        }`}
                      >
                        {v.pickupCode}
                        {v.verified ? ' ✓' : ''}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Low-key merchant escape hatch in standalone #share= view */}
          {isSharedEntry && onExitSharedMode && (
            <div className="pt-2 pb-4 text-center">
              <button
                type="button"
                onClick={onExitSharedMode}
                className="btn-press text-[11px] text-[#755E4C] underline underline-offset-4 hover:text-[#291D14]"
              >
                我是店主 · 退出邻里扫码页进入组品工作台
              </button>
            </div>
          )}
        </div>
      ) : (
        /* B-End Merchant Touch-to-Verify Desk */
        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3.5">
          <div className="rounded-3xl bg-[#291D14] p-4 text-[#FFFBF2] shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] text-[#F5C69A]">今晚已核销实收</div>
                <div className="text-[28px] font-extrabold text-[#4ADE80] tabular-nums tracking-[-0.02em] leading-tight">
                  ¥{verifiedTotalRevenue}
                </div>
              </div>
              <div className="text-right text-xs tabular-nums">
                <div className="text-[#E7D7C1]">待核销 {vouchers.length - verifiedList.length} 袋</div>
                <div className="text-[#4ADE80] font-bold">已核销 {verifiedList.length} 袋</div>
              </div>
            </div>

            {vouchers.some((v) => !v.verified) && (
              <button
                type="button"
                onClick={handleQuickNfcVerify}
                className="btn-press mt-3 w-full flex items-center justify-center gap-2 rounded-2xl bg-[#1677FF] px-3 py-2.5 text-xs font-bold text-white shadow-md hover:bg-[#0958D9]"
              >
                <Nfc className="h-4 w-4" aria-hidden="true" />
                <span>模拟「支付宝碰一下」秒核销下一单</span>
              </button>
            )}

            {nfcFlashMsg && (
              <div className="mt-2.5 rounded-xl bg-[#16A34A]/25 border border-[#4ADE80]/40 px-3 py-2 text-[11px] font-semibold text-[#BBF7D0] animate-fade-up">
                {nfcFlashMsg}
              </div>
            )}
          </div>

          {vouchers.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#D8BE9E] bg-white p-6 text-center space-y-3">
              <QrCode className="h-8 w-8 mx-auto text-[#EA580C]" aria-hidden="true" />
              <div className="text-xs text-[#5C4738]">
                还没有邻居锁单。先切回「邻居抢鲜卡」点预约锁 1 袋，即可在此体验到店「碰一下」核销！
              </div>
              <button
                type="button"
                onClick={() => setRoleTab('customer')}
                className="btn-press inline-flex items-center gap-1 rounded-xl bg-[#EA580C] px-4 py-2 text-xs font-bold text-white"
              >
                <span>去锁 1 袋体验</span>
              </button>
            </div>
          ) : (
            <>
              <input
                type="text"
                name="pickupCodeFilter"
                autoComplete="off"
                spellCheck={false}
                aria-label="按取货口令尾号或盲盒名称筛选"
                value={codeFilter}
                onChange={(e) => setCodeFilter(e.target.value)}
                placeholder="输入取货口令尾号筛选（如 01、02）…"
                className="w-full rounded-xl border border-[#E6D5BE] bg-white px-3 py-2 text-xs text-[#291D14] placeholder:text-[#755E4C] focus:border-[#1677FF] focus-visible:ring-2 focus-visible:ring-[#1677FF]/30"
              />

              {filteredMerchantVouchers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#E2CBB0] bg-white py-6 text-center text-xs text-[#755E4C]">
                  未找到匹配「{codeFilter}」的锁单凭证
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredMerchantVouchers.map((v) => (
                    <div
                      key={v.id}
                      className={`rounded-2xl border p-3.5 transition-colors duration-150 ${
                        v.verified
                          ? 'border-[#86EFAC] bg-[#F0FDF4]'
                          : 'border-[#EFE2CE] bg-white shadow-xs'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-block rounded-md bg-[#FFF3E4] px-2 py-0.5 text-[11px] font-extrabold text-[#C2410C]">
                            {v.pickupCode}
                          </span>
                          <div className="mt-1 text-[13px] font-bold text-[#291D14] truncate">
                            {v.tierTitle} · ¥{v.price}
                          </div>
                          <div className="text-[10.5px] text-[#755E4C] tabular-nums">
                            锁单 {v.createdAt} · 森林能量 +{v.antForestEnergyG}g
                          </div>
                        </div>

                        {v.verified ? (
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span className="rounded-xl bg-[#DCFCE7] border border-[#86EFAC] px-2.5 py-1 text-[11px] font-extrabold text-[#15803D]">
                              ✅ 已核销
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setNfcFlashMsg(null);
                                onUnverifyVoucher(v.id);
                              }}
                              className="btn-press inline-flex items-center gap-0.5 text-[10px] text-[#755E4C] hover:text-[#DC2626]"
                            >
                              <Undo2 className="h-3 w-3" aria-hidden="true" />
                              <span>撤回误核销</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onVerifyVoucher(v.id);
                              setNfcFlashMsg(
                                `已核销 ${v.pickupCode} · 实收 ¥${v.price}，蚂蚁森林能量 +${v.antForestEnergyG}g 已计入社区低碳账单！`
                              );
                            }}
                            className="btn-press inline-flex items-center gap-1 rounded-xl bg-[#1677FF] px-3 py-2 text-[11.5px] font-bold text-white hover:bg-[#0958D9] shrink-0"
                          >
                            <Nfc className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>碰一下核销</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );

  if (isSharedEntry) {
    return (
      <div className="min-h-screen w-full flex justify-center bg-[#F4EBDD]">
        {innerContent}
      </div>
    );
  }

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="sheet-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#291D14]/70 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="阿宝社区晚八点抢鲜卡与店主核销台"
    >
      {innerContent}
    </div>
  );
}
