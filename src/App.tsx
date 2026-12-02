import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, NotebookPen, Sparkles } from 'lucide-react';
import { BlindBoxCards } from './components/BlindBoxCards';
import { CopywritingPanel } from './components/CopywritingPanel';
import { CustomerPreviewModal } from './components/CustomerPreviewModal';
import { FoodSafetyFooter } from './components/FoodSafetyFooter';
import { HeaderBanner } from './components/HeaderBanner';
import { InventoryEditor } from './components/InventoryEditor';
import { PresetSelector } from './components/PresetSelector';
import { RecoverySummaryBar } from './components/RecoverySummaryBar';
import { SettingsDrawer } from './components/SettingsDrawer';
import { ThinkingStepper } from './components/ThinkingStepper';
import { Toast } from './components/Toast';
import { DEFAULT_CONSTRAINTS, SHOP_PRESETS, STRATEGIES } from './data/presets';
import {
  clearAiConfig,
  enhancePlanWithAI,
  getDefaultAiConfig,
  isAiConfigured,
  recognizeShelfImage,
  saveAiConfig,
} from './engine/aiService';
import {
  applySecondWaveToPlan,
  generateLocalPlan,
  patchPlanPickupWindow,
} from './engine/localPlanner';
import { parseNaturalLanguageRequest } from './engine/nlpParser';
import {
  AgentConstraints,
  AiConfig,
  BlindBoxTier,
  ClearancePlan,
  LeftoverItem,
  ReservationVoucher,
  SecondWavePlan,
  ShopPreset,
  StrategyId,
} from './types';
import { decodeSharePlan } from './utils/shareCodec';

function cloneItems(items: LeftoverItem[]): LeftoverItem[] {
  return items.map((item) => ({ ...item }));
}

function buildInitialStockMap(plan: ClearancePlan): Record<string, number> {
  const map: Record<string, number> = {};
  for (const tier of plan.tiers) {
    map[tier.id] = tier.bagCount;
  }
  return map;
}

function clearShareHashFromUrl() {
  if (typeof window !== 'undefined' && window.location.hash.startsWith('#share=')) {
    window.history.replaceState(
      null,
      '',
      window.location.pathname + window.location.search
    );
  }
}

function formatCodePrefix(startTime: string): string {
  if (startTime === '20:00') return '晚8点';
  if (startTime === '20:30') return '20点半';
  return startTime.replace(':', '点');
}

function createShelfSvgPair(preset: ShopPreset): {
  merchantImg: string;
  customerImg: string;
} {
  const tags = preset.items
    .slice(0, 4)
    .map((item, idx) => {
      const x = 44 + (idx % 2) * 260;
      const y = idx < 2 ? 92 : 196;
      const color = idx % 2 === 0 ? '#16A34A' : '#EA580C';
      return `<rect x="${x}" y="${y}" width="236" height="54" rx="12" fill="#FFF3E4" stroke="${color}" stroke-width="2.5"/>
        <text x="${x + 16}" y="${y + 33}" font-family="sans-serif" font-size="16" font-weight="bold" fill="${color}">${item.name} ×${item.qty}${item.unit}</text>`;
    })
    .join('');

  const merchantSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300" viewBox="0 0 600 300">
    <rect width="600" height="300" fill="#3B2A1D"/>
    <rect x="20" y="20" width="560" height="260" rx="18" fill="#FFFBF2" stroke="#EA580C" stroke-width="4"/>
    <text x="44" y="64" font-family="sans-serif" font-size="20" font-weight="bold" fill="#291D14">${preset.emoji} ${preset.name} · AI 货架识别样例</text>
    ${tags}
  </svg>`;

  const customerSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="260" viewBox="0 0 600 260">
    <rect width="600" height="260" fill="#291D14"/>
    <rect x="20" y="20" width="560" height="220" rx="18" fill="#FFFBF2"/>
    <text x="44" y="68" font-family="sans-serif" font-size="22" font-weight="bold" fill="#291D14">${preset.emoji} ${preset.name} · ${preset.closingLabel}</text>
    <text x="44" y="108" font-family="sans-serif" font-size="16" fill="#5C4738">${preset.freshnessPromise}</text>
    <rect x="44" y="136" width="512" height="72" rx="14" fill="#F7ECD8"/>
    <text x="64" y="178" font-family="sans-serif" font-size="18" font-weight="bold" fill="#EA580C">今晚余量实拍：${preset.items.map((i) => `${i.name}`).join(' · ')}</text>
  </svg>`;

  return {
    merchantImg: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(merchantSvg)}`,
    customerImg: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(customerSvg)}`,
  };
}

export default function App() {
  const initialPreset = SHOP_PRESETS[0];

  const [aiConfig, setAiConfig] = useState<AiConfig>(() => getDefaultAiConfig());
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [activePresetId, setActivePresetId] = useState<string | null>(initialPreset.id);
  const [shopName, setShopName] = useState(initialPreset.name);
  const [closingLabel, setClosingLabel] = useState(initialPreset.closingLabel);
  const [startTime, setStartTime] = useState(initialPreset.startTime);
  const [closingTime, setClosingTime] = useState(initialPreset.closingTime);
  const [freshnessPromise, setFreshnessPromise] = useState(initialPreset.freshnessPromise);
  const [items, setItems] = useState<LeftoverItem[]>(() => cloneItems(initialPreset.items));
  const [strategy, setStrategy] = useState<StrategyId>('fast');
  const [constraints, setConstraints] = useState<AgentConstraints>(DEFAULT_CONSTRAINTS);

  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [customerShelfPhotoUrl, setCustomerShelfPhotoUrl] = useState<string | null>(null);
  const [isRecognizingImage, setIsRecognizingImage] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [thinkingStep, setThinkingStep] = useState(0);
  const [isDirty, setIsDirty] = useState(false);
  const [activeSecondWave, setActiveSecondWave] = useState<SecondWavePlan | null>(null);

  const [plan, setPlan] = useState<ClearancePlan>(() =>
    generateLocalPlan(
      initialPreset.name,
      initialPreset.items,
      'fast',
      initialPreset.closingLabel,
      initialPreset.pickupWindow,
      initialPreset.closingTime,
      initialPreset.freshnessPromise,
      DEFAULT_CONSTRAINTS,
      initialPreset.startTime
    )
  );
  const [stockMap, setStockMap] = useState<Record<string, number>>(() =>
    buildInitialStockMap(plan)
  );
  const [vouchers, setVouchers] = useState<ReservationVoucher[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [sharedPlan, setSharedPlan] = useState<ClearancePlan | null>(null);
  const [sharedStockMap, setSharedStockMap] = useState<Record<string, number>>({});
  const [sharedVouchers, setSharedVouchers] = useState<ReservationVoucher[]>([]);
  const [highlightTick, setHighlightTick] = useState(0);

  const [toastState, setToastState] = useState<{
    message: string;
    undoLabel?: string;
    onUndo?: () => void;
  } | null>(null);

  const resultsRef = useRef<HTMLDivElement | null>(null);
  const runIdRef = useRef(0);
  const hasCustomShopNameRef = useRef(false);
  const voucherSeqRef = useRef(0);
  const sharedSeqRef = useRef(0);

  const aiReady = isAiConfigured(aiConfig);

  const effectivePlan = useMemo(() => {
    if (!activeSecondWave) return plan;
    return applySecondWaveToPlan(plan, stockMap, activeSecondWave, vouchers);
  }, [plan, stockMap, activeSecondWave, vouchers]);

  const showToast = (
    message: string,
    undoOptions?: { undoLabel: string; onUndo: () => void }
  ) => {
    setToastState({
      message,
      undoLabel: undoOptions?.undoLabel,
      onUndo: undoOptions?.onUndo,
    });
  };

  useEffect(() => {
    if (!toastState) return;
    const ms = toastState.onUndo ? 4000 : 2500;
    const timer = window.setTimeout(() => setToastState(null), ms);
    return () => window.clearTimeout(timer);
  }, [toastState]);

  // Listen to initial & subsequent #share= hash entries cleanly without corrupting merchant workbench state
  useEffect(() => {
    const syncFromHash = () => {
      if (typeof window === 'undefined' || !window.location.hash.startsWith('#share=')) {
        setSharedPlan(null);
        return;
      }
      const decoded = decodeSharePlan(window.location.hash);
      if (decoded) {
        sharedSeqRef.current = 0;
        setSharedPlan(decoded);
        setSharedStockMap(buildInitialStockMap(decoded));
        setSharedVouchers([]);
      }
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const makePickupWindow = (sTime: string, cTime: string) =>
    `今晚 ${sTime} - ${cTime} 到店自提`;

  const applyLocalInstant = (
    targetShop: string,
    targetItems: LeftoverItem[],
    targetStrategy: StrategyId,
    targetClosingLabel: string,
    targetStartTime: string,
    targetClosingTime: string,
    targetFreshness: string,
    targetConstraints: AgentConstraints,
    preserveVouchers = false
  ) => {
    runIdRef.current += 1;
    setIsGenerating(false);
    setActiveSecondWave(null);

    const nextPlan = generateLocalPlan(
      targetShop,
      targetItems,
      targetStrategy,
      targetClosingLabel,
      makePickupWindow(targetStartTime, targetClosingTime),
      targetClosingTime,
      targetFreshness,
      targetConstraints,
      targetStartTime
    );
    setPlan(nextPlan);
    if (!preserveVouchers) {
      voucherSeqRef.current = 0;
      setStockMap(buildInitialStockMap(nextPlan));
      setVouchers([]);
    } else {
      // Recalibrate stockMap against new bagCounts while preserving booked counts
      setStockMap((prev) => {
        const nextStock: Record<string, number> = {};
        for (const tier of nextPlan.tiers) {
          const oldTier = plan.tiers.find((o) => o.id === tier.id);
          const booked = oldTier ? Math.max(0, oldTier.bagCount - (prev[tier.id] ?? oldTier.bagCount)) : 0;
          nextStock[tier.id] = Math.max(0, tier.bagCount - booked);
        }
        return nextStock;
      });
    }
    setIsDirty(false);
    return nextPlan;
  };

  const runPlanGeneration = async (
    targetShop: string,
    targetItems: LeftoverItem[],
    targetStrategy: StrategyId,
    targetClosingLabel: string,
    targetStartTime: string,
    targetClosingTime: string,
    targetFreshness: string,
    targetConstraints: AgentConstraints,
    options: { animateMs: number; shouldScroll: boolean }
  ) => {
    const runId = ++runIdRef.current;
    setActiveSecondWave(null);

    const localResult = generateLocalPlan(
      targetShop,
      targetItems,
      targetStrategy,
      targetClosingLabel,
      makePickupWindow(targetStartTime, targetClosingTime),
      targetClosingTime,
      targetFreshness,
      targetConstraints,
      targetStartTime
    );

    if (options.animateMs === 0 && !aiReady) {
      voucherSeqRef.current = 0;
      setPlan(localResult);
      setStockMap(buildInitialStockMap(localResult));
      setVouchers([]);
      setIsDirty(false);
      if (options.shouldScroll) {
        window.setTimeout(() => {
          resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      }
      return;
    }

    setIsGenerating(true);
    setThinkingStep(0);

    const t1 = window.setTimeout(() => {
      if (runIdRef.current === runId) setThinkingStep(1);
    }, Math.round(options.animateMs * 0.35));
    const t2 = window.setTimeout(() => {
      if (runIdRef.current === runId) setThinkingStep(2);
    }, Math.round(options.animateMs * 0.7));

    const delayPromise = new Promise<void>((resolve) => {
      window.setTimeout(resolve, options.animateMs);
    });

    const aiPromise: Promise<{ plan: ClearancePlan; fallbackReason?: string }> = aiReady
      ? enhancePlanWithAI(localResult, targetItems, aiConfig)
      : Promise.resolve({ plan: localResult });

    const [aiOutcome] = await Promise.all([aiPromise, delayPromise]);

    window.clearTimeout(t1);
    window.clearTimeout(t2);

    if (runIdRef.current !== runId) return;

    voucherSeqRef.current = 0;
    setPlan(aiOutcome.plan);
    setStockMap(buildInitialStockMap(aiOutcome.plan));
    setVouchers([]);
    setIsDirty(false);
    setIsGenerating(false);

    if (aiOutcome.fallbackReason) {
      showToast(aiOutcome.fallbackReason);
    }

    if (options.shouldScroll) {
      window.setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleSelectPreset = (preset: ShopPreset) => {
    clearShareHashFromUrl();
    setSharedPlan(null);
    const cloned = cloneItems(preset.items);
    hasCustomShopNameRef.current = false;
    setActivePresetId(preset.id);
    setShopName(preset.name);
    setClosingLabel(preset.closingLabel);
    setStartTime(preset.startTime);
    setClosingTime(preset.closingTime);
    setFreshnessPromise(preset.freshnessPromise);
    setItems(cloned);
    setUploadedImageUrl(null);
    setCustomerShelfPhotoUrl(null);
    void runPlanGeneration(
      preset.name,
      cloned,
      strategy,
      preset.closingLabel,
      preset.startTime,
      preset.closingTime,
      preset.freshnessPromise,
      constraints,
      { animateMs: 700, shouldScroll: true }
    );
  };

  const handleChangeItems = (nextItems: LeftoverItem[]) => {
    setActivePresetId(null);
    setItems(nextItems);
    setIsDirty(true);
    setActiveSecondWave(null);
  };

  const handleRemoveItemWithUndo = (removed: LeftoverItem) => {
    const prevSnapshot = items;
    const prevDirty = isDirty;
    const prevPreset = activePresetId;
    const next = items.filter((item) => item.id !== removed.id);
    setActivePresetId(null);
    setItems(next);
    setIsDirty(true);
    setActiveSecondWave(null);
    showToast(`已移除「${removed.name}」`, {
      undoLabel: '撤销',
      onUndo: () => {
        setItems(prevSnapshot);
        setIsDirty(prevDirty);
        setActivePresetId(prevPreset);
        setToastState(null);
      },
    });
  };

  const handleChangeStrategy = (nextStrategy: StrategyId) => {
    setStrategy(nextStrategy);
    applyLocalInstant(
      shopName,
      items,
      nextStrategy,
      closingLabel,
      startTime,
      closingTime,
      freshnessPromise,
      constraints
    );
    const label = STRATEGIES.find((s) => s.id === nextStrategy)?.label || '';
    showToast(`已切换至「${label}」并实时重算`);
  };

  const handleChangeClosingTime = (nextTime: string) => {
    setClosingTime(nextTime);
    if (!isDirty) {
      // Only patch pickup window & copywriting without clobbering AI titles or stockMap
      setPlan((prev) => patchPlanPickupWindow(prev, nextTime));
    } else {
      applyLocalInstant(
        shopName,
        items,
        strategy,
        closingLabel,
        startTime,
        nextTime,
        freshnessPromise,
        constraints,
        true
      );
    }
  };

  const handleChangeConstraints = (nextConstraints: AgentConstraints) => {
    setConstraints(nextConstraints);
    applyLocalInstant(
      shopName,
      items,
      strategy,
      closingLabel,
      startTime,
      closingTime,
      freshnessPromise,
      nextConstraints
    );
  };

  const handleApplyAutoFix = (
    fix: NonNullable<BlindBoxTier['autoFix']>,
    tierPrice: number
  ) => {
    if (fix.kind === 'switch_fast') {
      handleChangeStrategy('fast');
    } else if (fix.kind === 'relax_cap') {
      const nextCap = Math.ceil(tierPrice);
      const nextConstraints = { ...constraints, maxLightBagPrice: nextCap };
      handleChangeConstraints(nextConstraints);
      showToast(`已放宽小袋控价至 ¥${nextCap} 并重算`);
    }
  };

  const handleNaturalLanguageSubmit = (text: string) => {
    const parsed = parseNaturalLanguageRequest(text);
    const nextItems = parsed.items.length > 0 ? parsed.items : items;
    const nextStrategy = parsed.strategy || strategy;
    const nextClosingTime = parsed.closingTime || closingTime;

    // Reset prior price cap when parsing a brand new item batch unless explicitly stated
    const nextConstraints: AgentConstraints = {
      prioritizePerishable: parsed.constraints.prioritizePerishable ?? constraints.prioritizePerishable,
      strictNoRepeat: parsed.constraints.strictNoRepeat ?? constraints.strictNoRepeat,
      maxLightBagPrice:
        parsed.items.length > 0
          ? (parsed.constraints.maxLightBagPrice ?? null)
          : (parsed.constraints.maxLightBagPrice ?? constraints.maxLightBagPrice),
    };

    let nextShopName = shopName;
    let nextStartTime = startTime;
    let nextClosingLabel = closingLabel;
    let nextFreshness = freshnessPromise;

    if (parsed.items.length > 0 && parsed.inferredPresetId && !hasCustomShopNameRef.current) {
      const matchedPreset = SHOP_PRESETS.find((p) => p.id === parsed.inferredPresetId);
      if (matchedPreset) {
        nextShopName = matchedPreset.name;
        nextStartTime = matchedPreset.startTime;
        nextClosingLabel = matchedPreset.closingLabel;
        nextFreshness = matchedPreset.freshnessPromise;
        setShopName(nextShopName);
        setStartTime(nextStartTime);
        setClosingLabel(nextClosingLabel);
        setFreshnessPromise(nextFreshness);
      }
    }

    if (parsed.items.length > 0) {
      setActivePresetId(null);
      setItems(nextItems);
    }
    setStrategy(nextStrategy);
    setClosingTime(nextClosingTime);
    setConstraints(nextConstraints);

    showToast(parsed.summaryMessage);

    if (parsed.items.length > 0) {
      void runPlanGeneration(
        nextShopName,
        nextItems,
        nextStrategy,
        nextClosingLabel,
        nextStartTime,
        nextClosingTime,
        nextFreshness,
        nextConstraints,
        { animateMs: 550, shouldScroll: true }
      );
    } else if (
      parsed.strategy ||
      parsed.closingTime ||
      Object.keys(parsed.constraints).length > 0
    ) {
      applyLocalInstant(
        nextShopName,
        nextItems,
        nextStrategy,
        nextClosingLabel,
        nextStartTime,
        nextClosingTime,
        nextFreshness,
        nextConstraints
      );
      window.setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setUploadedImageUrl(dataUrl);
      setCustomerShelfPhotoUrl(dataUrl);

      if (aiReady) {
        setIsRecognizingImage(true);
        try {
          const recognized = await recognizeShelfImage(dataUrl, aiConfig);
          setActivePresetId(null);
          setItems(recognized);
          applyLocalInstant(
            shopName,
            recognized,
            strategy,
            closingLabel,
            startTime,
            closingTime,
            freshnessPromise,
            constraints
          );
          showToast(`AI 已从货架图识别出 ${recognized.length} 类剩货并重算`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : '识图失败';
          showToast(`识图未成功（${msg}），已设为顾客盲盒实拍图`);
        } finally {
          setIsRecognizingImage(false);
        }
      } else {
        showToast('已载入实拍货架图，并同步至顾客盲盒卡头图');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunDemoShelfScan = () => {
    const scanId = ++runIdRef.current;
    const currentPreset =
      SHOP_PRESETS.find((p) => p.id === activePresetId) || SHOP_PRESETS[0];
    const { merchantImg, customerImg } = createShelfSvgPair(currentPreset);
    const cloned = cloneItems(currentPreset.items);
    hasCustomShopNameRef.current = false;

    setUploadedImageUrl(merchantImg);
    setCustomerShelfPhotoUrl(customerImg);
    setIsRecognizingImage(true);

    window.setTimeout(() => {
      if (runIdRef.current !== scanId) return;
      setIsRecognizingImage(false);
      setActivePresetId(currentPreset.id);
      setShopName(currentPreset.name);
      setClosingLabel(currentPreset.closingLabel);
      setStartTime(currentPreset.startTime);
      setClosingTime(currentPreset.closingTime);
      setFreshnessPromise(currentPreset.freshnessPromise);
      setItems(cloned);
      applyLocalInstant(
        currentPreset.name,
        cloned,
        strategy,
        currentPreset.closingLabel,
        currentPreset.startTime,
        currentPreset.closingTime,
        currentPreset.freshnessPromise,
        constraints
      );
      showToast(`样例识图完成：已识别「${currentPreset.shortName}」4 类余货`);
      window.setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }, 500);
  };

  const handleOpenPreview = () => {
    if (isDirty) {
      if (!hasValidItems) {
        showToast('请先添加至少 1 件剩货后再预览');
        return;
      }
      applyLocalInstant(
        shopName,
        items,
        strategy,
        closingLabel,
        startTime,
        closingTime,
        freshnessPromise,
        constraints
      );
    }
    setPreviewOpen(true);
  };

  const handleClosePreview = () => {
    setPreviewOpen(false);
    if (vouchers.some((v) => v.verified)) {
      setHighlightTick((t) => t + 1);
      window.setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleReserveBag = (tierId: string) => {
    const tier = effectivePlan.tiers.find((t) => t.id === tierId);
    if (!tier) return;
    const currentLeft = stockMap[tierId] ?? 0;
    if (currentLeft <= 0) return;

    const seqNum = ++voucherSeqRef.current;
    const prefix = formatCodePrefix(effectivePlan.startTime);
    const code = `#${prefix}-${String(seqNum).padStart(2, '0')}号袋`;

    const newVoucher: ReservationVoucher = {
      id: `v-${Date.now()}-${seqNum}`,
      tierId: tier.id,
      tierTitle: tier.title,
      price: tier.price,
      originalPrice: tier.originalPrice,
      pickupCode: code,
      ecoPoints: 15,
      antForestEnergyG: tier.antForestEnergyG,
      createdAt: new Date().toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      shopName: effectivePlan.shopName,
      pickupWindow: effectivePlan.pickupWindow,
      verified: false,
    };

    setStockMap((prev) => ({
      ...prev,
      [tierId]: Math.max(0, (prev[tierId] ?? 0) - 1),
    }));
    setVouchers((prev) => [newVoucher, ...prev]);
    showToast(`锁单成功！取货口令 ${code}`);
  };

  const handleReleaseVoucher = (voucherId: string) => {
    const target = vouchers.find((v) => v.id === voucherId);
    if (!target || target.verified) return;
    setVouchers((prev) => prev.filter((v) => v.id !== voucherId));
    setStockMap((prev) => ({
      ...prev,
      [target.tierId]: (prev[target.tierId] ?? 0) + 1,
    }));
    showToast(`已释放 ${target.pickupCode} 名额，名额已退回库存`);
  };

  const handleVerifyVoucher = (voucherId: string) => {
    const nowTime = new Date().toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const target = vouchers.find((v) => v.id === voucherId);
    setVouchers((prev) =>
      prev.map((v) =>
        v.id === voucherId ? { ...v, verified: true, verifiedAt: nowTime } : v
      )
    );
    setHighlightTick((t) => t + 1);
    if (target) {
      showToast(`已核销 ${target.pickupCode} · 实收 +¥${target.price}`, {
        undoLabel: '撤回',
        onUndo: () => {
          setVouchers((prev) =>
            prev.map((v) =>
              v.id === voucherId ? { ...v, verified: false, verifiedAt: undefined } : v
            )
          );
          setHighlightTick((t) => t + 1);
          setToastState(null);
        },
      });
    }
  };

  const handleUnverifyVoucher = (voucherId: string) => {
    setVouchers((prev) =>
      prev.map((v) =>
        v.id === voucherId ? { ...v, verified: false, verifiedAt: undefined } : v
      )
    );
    setHighlightTick((t) => t + 1);
    showToast('已撤回核销状态');
  };

  const handleResetStock = () => {
    voucherSeqRef.current = 0;
    setStockMap(buildInitialStockMap(effectivePlan));
    setVouchers([]);
    showToast('已重置顾客端演示库存');
  };

  const handleCopyText = async (text: string, toastLabel: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('fallback');
      }
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    showToast(toastLabel);
  };

  // Dedicated standalone C-end view when opened via QR #share= URL (zero merchant workbench leakage!)
  if (sharedPlan) {
    return (
      <>
        <CustomerPreviewModal
          open
          isSharedEntry
          plan={sharedPlan}
          customerShelfPhotoUrl={null}
          stockMap={sharedStockMap}
          vouchers={sharedVouchers}
          onClose={() => {
            clearShareHashFromUrl();
            setSharedPlan(null);
          }}
          onExitSharedMode={() => {
            clearShareHashFromUrl();
            setSharedPlan(null);
          }}
          onReserveBag={(tierId) => {
            const tier = sharedPlan.tiers.find((t) => t.id === tierId);
            if (!tier || (sharedStockMap[tierId] ?? 0) <= 0) return;
            const seq = ++sharedSeqRef.current;
            const code = `#${formatCodePrefix(sharedPlan.startTime)}-${String(seq).padStart(2, '0')}号袋`;
            const v: ReservationVoucher = {
              id: `sv-${Date.now()}-${seq}`,
              tierId: tier.id,
              tierTitle: tier.title,
              price: tier.price,
              originalPrice: tier.originalPrice,
              pickupCode: code,
              ecoPoints: 15,
              antForestEnergyG: tier.antForestEnergyG,
              createdAt: new Date().toLocaleTimeString('zh-CN', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }),
              shopName: sharedPlan.shopName,
              pickupWindow: sharedPlan.pickupWindow,
              verified: false,
            };
            setSharedStockMap((prev) => ({
              ...prev,
              [tierId]: Math.max(0, (prev[tierId] ?? 0) - 1),
            }));
            setSharedVouchers((prev) => [v, ...prev]);
            showToast(`锁单成功！取货口令 ${code}`);
          }}
          onReleaseVoucher={(voucherId) => {
            const target = sharedVouchers.find((v) => v.id === voucherId);
            if (!target) return;
            setSharedVouchers((prev) => prev.filter((v) => v.id !== voucherId));
            setSharedStockMap((prev) => ({
              ...prev,
              [target.tierId]: (prev[target.tierId] ?? 0) + 1,
            }));
            showToast(`已释放 ${target.pickupCode} 名额`);
          }}
          onVerifyVoucher={() => {}}
          onUnverifyVoucher={() => {}}
          onResetStock={() => {
            sharedSeqRef.current = 0;
            setSharedStockMap(buildInitialStockMap(sharedPlan));
            setSharedVouchers([]);
            showToast('已重置库存');
          }}
        />
        <Toast
          message={toastState?.message || null}
          undoLabel={toastState?.undoLabel}
          onUndo={toastState?.onUndo}
        />
      </>
    );
  }

  const verifiedVouchers = vouchers.filter((v) => v.verified);
  const verifiedRevenue =
    Math.round(verifiedVouchers.reduce((sum, v) => sum + v.price, 0) * 10) / 10;
  const remainingTotal = Object.values(stockMap).reduce((a, b) => a + b, 0);
  const netSign = effectivePlan.netOverAllCost >= 0 ? '+¥' : '-¥';
  const netAbs = Math.abs(effectivePlan.netOverAllCost);
  const hasValidItems = items.some(
    (i) => i.name.trim() !== '' && i.qty > 0 && i.originalPrice > 0
  );

  return (
    <div className="min-h-screen w-full flex justify-center bg-[#F4EBDD]">
      <div className="w-full max-w-[430px] min-h-screen bg-[#FFFBF2] shadow-2xl border-x border-[#E8D8C3] flex flex-col">
        <HeaderBanner
          aiConfigured={aiReady}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <main className="flex-1 pb-4">
          <PresetSelector
            presets={SHOP_PRESETS}
            activePresetId={activePresetId}
            isGenerating={isGenerating}
            onSelectPreset={handleSelectPreset}
          />

          <InventoryEditor
            shopName={shopName}
            onChangeShopName={(name) => {
              hasCustomShopNameRef.current = true;
              setShopName(name);
              setIsDirty(true);
              setActiveSecondWave(null);
            }}
            closingTime={closingTime}
            onChangeClosingTime={handleChangeClosingTime}
            items={items}
            onChangeItems={handleChangeItems}
            onRemoveItemWithUndo={handleRemoveItemWithUndo}
            strategy={strategy}
            strategies={STRATEGIES}
            onChangeStrategy={handleChangeStrategy}
            uploadedImageUrl={uploadedImageUrl}
            isRecognizingImage={isRecognizingImage}
            aiConfigured={aiReady}
            onImageUpload={handleImageUpload}
            onRunDemoShelfScan={handleRunDemoShelfScan}
            onClearImage={() => {
              setUploadedImageUrl(null);
              setCustomerShelfPhotoUrl(null);
            }}
            onNaturalLanguageSubmit={handleNaturalLanguageSubmit}
            onJumpToResults={() =>
              resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            isDirty={isDirty}
            isGenerating={isGenerating}
            onGenerate={() =>
              void runPlanGeneration(
                shopName,
                items,
                strategy,
                closingLabel,
                startTime,
                closingTime,
                freshnessPromise,
                constraints,
                { animateMs: aiReady ? 800 : 0, shouldScroll: true }
              )
            }
          />

          <ThinkingStepper
            visible={isGenerating}
            stepIndex={thinkingStep}
            shopName={shopName}
          />

          {!isGenerating && isDirty && hasValidItems && effectivePlan.tiers.length > 0 && (
            <div className="px-4 pt-3">
              <button
                type="button"
                onClick={() =>
                  void runPlanGeneration(
                    shopName,
                    items,
                    strategy,
                    closingLabel,
                    startTime,
                    closingTime,
                    freshnessPromise,
                    constraints,
                    { animateMs: 0, shouldScroll: false }
                  )
                }
                className="w-full rounded-2xl border border-[#EA580C]/45 bg-[#FFF3E4] px-3 py-2 text-xs font-bold text-[#C2410C] hover:bg-[#FFE8CC] transition"
              >
                ⚠️ 剩货清单或店名已改动，点击立即重算下方盲盒方案
              </button>
            </div>
          )}

          {!isGenerating && effectivePlan.tiers.length > 0 && (
            <div ref={resultsRef} className="px-4 pt-4 space-y-4 animate-fade-up">
              <RecoverySummaryBar
                plan={effectivePlan}
                basePlan={plan}
                stockMap={stockMap}
                vouchers={vouchers}
                highlightTick={highlightTick}
                activeSecondWave={activeSecondWave}
                onActivateSecondWave={(wave) => {
                  setActiveSecondWave(wave);
                  showToast('已将 20:45 二轮降价同步至抢鲜卡与海报！');
                }}
                onDeactivateSecondWave={() => {
                  setActiveSecondWave(null);
                  showToast('已恢复首轮晚八点定价');
                }}
                onCopySecondWave={(text) =>
                  void handleCopyText(text, '已复制 20:45 二轮清仓催单文案！')
                }
              />

              <BlindBoxCards
                tiers={effectivePlan.tiers}
                agentDecisions={effectivePlan.agentDecisions}
                constraints={constraints}
                onChangeConstraints={handleChangeConstraints}
                onApplyAutoFix={handleApplyAutoFix}
              />

              <CopywritingPanel
                plan={effectivePlan}
                onCopySuccess={(label) =>
                  showToast(`已复制「${label}」，可直接粘贴发送！`)
                }
                onError={(msg) => showToast(msg)}
              />

              <section className="space-y-3">
                <div className="rounded-3xl border border-[#EA580C]/35 bg-gradient-to-r from-[#FFF3E4] to-[#FFFBF2] p-4 shadow-sm">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EA580C]/15 px-2.5 py-0.5 text-[10.5px] font-bold text-[#EA580C]">
                      <Sparkles className="h-3 w-3" />
                      支付宝阿宝抢鲜卡 · 双端核销闭环
                    </span>
                    <span className="text-[11px] font-semibold text-[#7A6452]">
                      余 {remainingTotal} 袋可约
                    </span>
                  </div>
                  <p className="text-[12px] text-[#5C4738] leading-snug mb-3">
                    切换为邻里视角，实测芝麻信用锁袋、真实可扫二维码出码与店主「碰一下」核销回血：
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenPreview}
                    className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#291D14] px-4 py-3 text-[13.5px] font-bold text-[#FFFBF2] shadow-md hover:bg-[#3A291C] active:scale-[0.99] transition"
                  >
                    <Eye className="h-4 w-4 text-[#FB923C]" />
                    <span>👀 预览发给邻居的盲盒卡片</span>
                  </button>
                </div>

                {effectivePlan.tomorrowTip && (
                  <div className="rounded-2xl border border-[#EFE2CE] bg-white px-3.5 py-3 flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F7ECD8] text-[#EA580C] mt-0.5">
                      <NotebookPen className="h-3.5 w-3.5" />
                    </span>
                    <div className="text-[11.5px] leading-relaxed text-[#5C4738]">
                      <span className="font-bold text-[#291D14]">明日少剩备货小复盘：</span>
                      {effectivePlan.tomorrowTip}
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}
        </main>

        <FoodSafetyFooter />

        {effectivePlan.tiers.length > 0 && (
          <div className="sticky bottom-0 z-30 border-t border-[#E6D5BE] bg-[#FFFBF2]/95 backdrop-blur-sm px-4 py-2.5 flex items-center justify-between gap-2.5 shadow-lg">
            <button
              type="button"
              onClick={() =>
                resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className="text-left min-w-0 flex-1"
            >
              {verifiedVouchers.length > 0 ? (
                <>
                  <div className="text-[10.5px] font-bold text-[#16A34A] truncate">
                    ✅ 已核销 {verifiedVouchers.length}/{effectivePlan.totalBags} 袋
                  </div>
                  <div className="text-[13px] font-extrabold text-[#291D14] tabular-nums truncate">
                    实收回血 ¥{verifiedRevenue}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[10.5px] text-[#7A6452] truncate">
                    {activeSecondWave ? '20:45二轮生效 · ' : ''}预计回血（余 {remainingTotal} 袋）
                  </div>
                  <div className="text-[13px] font-extrabold text-[#EA580C] tabular-nums truncate">
                    ¥{effectivePlan.totalRevenue} · 净赚 {netSign}
                    {netAbs}
                  </div>
                </>
              )}
            </button>

            {isDirty ? (
              <button
                type="button"
                disabled={!hasValidItems}
                onClick={() =>
                  void runPlanGeneration(
                    shopName,
                    items,
                    strategy,
                    closingLabel,
                    startTime,
                    closingTime,
                    freshnessPromise,
                    constraints,
                    { animateMs: 0, shouldScroll: true }
                  )
                }
                className="shrink-0 inline-flex items-center gap-1.5 rounded-2xl bg-[#EA580C] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#D94E08] disabled:opacity-45 disabled:cursor-not-allowed active:scale-95 transition"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{hasValidItems ? '立即重算方案' : '请先添货'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenPreview}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-2xl bg-[#291D14] px-3.5 py-2.5 text-xs font-bold text-[#FFFBF2] shadow-sm hover:bg-[#3A291C] active:scale-95 transition"
              >
                <Eye className="h-3.5 w-3.5 text-[#FB923C]" />
                <span>预览邻里卡 ({remainingTotal})</span>
              </button>
            )}
          </div>
        )}
      </div>

      <SettingsDrawer
        open={settingsOpen}
        config={aiConfig}
        onClose={() => setSettingsOpen(false)}
        onSave={(next) => {
          setAiConfig(next);
          saveAiConfig(next);
          showToast(
            isAiConfigured(next)
              ? '已保存 AI 接口配置，后续将启用双引擎'
              : '已保存配置（当前为纯本地保本模式）'
          );
        }}
        onClear={() => {
          const reset = clearAiConfig();
          setAiConfig(reset);
          showToast('已恢复默认接口配置');
        }}
      />

      <CustomerPreviewModal
        open={previewOpen}
        plan={effectivePlan}
        customerShelfPhotoUrl={customerShelfPhotoUrl}
        stockMap={stockMap}
        vouchers={vouchers}
        onClose={handleClosePreview}
        onReserveBag={handleReserveBag}
        onReleaseVoucher={handleReleaseVoucher}
        onVerifyVoucher={handleVerifyVoucher}
        onUnverifyVoucher={handleUnverifyVoucher}
        onResetStock={handleResetStock}
      />

      <Toast
        message={toastState?.message || null}
        undoLabel={toastState?.undoLabel}
        onUndo={toastState?.onUndo}
      />
    </div>
  );
}
