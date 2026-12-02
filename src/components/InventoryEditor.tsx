import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  MessageSquarePlus,
  Minus,
  Plus,
  ScanLine,
  Send,
  Sparkles,
  Store,
  Trash2,
  Wand2,
} from 'lucide-react';
import { NL_QUICK_PROMPTS, PICKUP_DEADLINES } from '../data/presets';
import { LeftoverItem, StrategyId, StrategyMeta } from '../types';

interface DecimalInputProps {
  value: number;
  name: string;
  ariaLabel: string;
  accentClass?: string;
  onCommit: (num: number) => void;
}

function DecimalInput({
  value,
  name,
  ariaLabel,
  accentClass = 'text-[#291D14]',
  onCommit,
}: DecimalInputProps) {
  const [draft, setDraft] = useState(String(value));
  const isFocusedRef = useRef(false);

  useEffect(() => {
    if (!isFocusedRef.current) {
      setDraft(String(value));
    }
  }, [value]);

  return (
    <input
      type="text"
      name={name}
      inputMode="decimal"
      autoComplete="off"
      spellCheck={false}
      value={draft}
      aria-label={ariaLabel}
      onFocus={(e) => {
        isFocusedRef.current = true;
        e.currentTarget.select();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^\d.]/g, '');
        const parts = raw.split('.');
        const cleaned =
          parts.length > 1 ? `${parts[0]}.${parts.slice(1).join('')}` : parts[0];
        setDraft(cleaned);
        if (cleaned !== '' && !cleaned.endsWith('.') && !/^\d+\.0*$/.test(cleaned)) {
          const parsed = parseFloat(cleaned);
          if (!Number.isNaN(parsed)) {
            const rounded = Math.max(0, Math.round(parsed * 100) / 100);
            if (rounded !== value) {
              onCommit(rounded);
            }
          }
        }
      }}
      onBlur={() => {
        isFocusedRef.current = false;
        const parsed = parseFloat(draft);
        const safe = Number.isNaN(parsed)
          ? 0
          : Math.max(0, Math.round(parsed * 100) / 100);
        setDraft(String(safe));
        if (safe !== value) {
          onCommit(safe);
        }
      }}
      className={`w-full rounded bg-transparent font-semibold tabular-nums focus-visible:ring-2 focus-visible:ring-[#EA580C]/45 ${accentClass}`}
    />
  );
}

interface InventoryEditorProps {
  shopName: string;
  onChangeShopName: (name: string) => void;
  closingTime: string;
  onChangeClosingTime: (time: string) => void;
  items: LeftoverItem[];
  onChangeItems: (items: LeftoverItem[]) => void;
  onRemoveItemWithUndo: (item: LeftoverItem) => void;
  strategy: StrategyId;
  strategies: StrategyMeta[];
  onChangeStrategy: (id: StrategyId) => void;
  uploadedImageUrl: string | null;
  isRecognizingImage: boolean;
  aiConfigured: boolean;
  onImageUpload: (file: File) => void;
  onRunDemoShelfScan: () => void;
  onClearImage: () => void;
  onNaturalLanguageSubmit: (text: string) => void;
  onJumpToResults: () => void;
  isDirty: boolean;
  isGenerating: boolean;
  onGenerate: () => void;
}

export function InventoryEditor({
  shopName,
  onChangeShopName,
  closingTime,
  onChangeClosingTime,
  items,
  onChangeItems,
  onRemoveItemWithUndo,
  strategy,
  strategies,
  onChangeStrategy,
  uploadedImageUrl,
  isRecognizingImage,
  aiConfigured,
  onImageUpload,
  onRunDemoShelfScan,
  onClearImage,
  onNaturalLanguageSubmit,
  onJumpToResults,
  isDirty,
  isGenerating,
  onGenerate,
}: InventoryEditorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [nlInput, setNlInput] = useState('');
  const [isListExpanded, setIsListExpanded] = useState(false);

  const totalQty = items.reduce((sum, i) => sum + Math.max(0, i.qty), 0);
  const totalOriginal = items.reduce(
    (sum, i) => sum + Math.max(0, i.qty) * Math.max(0, i.originalPrice),
    0
  );
  const totalCost = items.reduce(
    (sum, i) => sum + Math.max(0, i.qty) * Math.max(0, i.costPrice),
    0
  );
  const hasAnyCostTooHigh = items.some(
    (i) => i.qty > 0 && i.costPrice >= i.originalPrice && i.originalPrice > 0
  );
  const activeSkuCount = items.filter((i) => i.qty > 0).length;

  const showFullList = isListExpanded || items.length === 0;

  const updateItem = (id: string, patch: Partial<LeftoverItem>) => {
    onChangeItems(
      items.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const addNewItem = () => {
    const newItem: LeftoverItem = {
      id: `custom-${Date.now()}`,
      name: '新品余货',
      unit: '份',
      qty: 2,
      originalPrice: 15,
      costPrice: 6,
    };
    onChangeItems([...items, newItem]);
    setIsListExpanded(true);
  };

  const handleEstimateAllCosts = () => {
    onChangeItems(
      items.map((item) => ({
        ...item,
        costPrice: Math.max(0.5, Math.round(item.originalPrice * 0.4 * 10) / 10),
      }))
    );
  };

  const submitNl = () => {
    if (!nlInput.trim()) return;
    onNaturalLanguageSubmit(nlInput.trim());
    setNlInput('');
  };

  return (
    <section className="px-4 pt-3">
      <div className="rounded-3xl bg-white border border-[#EFE2CE] p-3.5 shadow-[var(--shadow-card)]">
        {/* Compact Natural Language Agent Bar */}
        <div className="rounded-2xl bg-gradient-to-br from-[#FFF7EC] to-[#FFFBF2] border border-[#EA580C]/25 p-2.5 mb-3">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#291D14]">
              <MessageSquarePlus className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
              <span>跟阿宝说一句，极速盘货调策略</span>
            </div>
            <span className="rounded-full bg-[#EA580C]/12 px-2 py-0.5 text-[9.5px] font-semibold text-[#C2410C]">
              口语识别
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              name="nlCommand"
              autoComplete="off"
              aria-label="口语输入盘货与清仓要求"
              value={nlInput}
              onChange={(e) => setNlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitNl();
                }
              }}
              placeholder="例：4条吐司、3瓶鲜奶，9点半保本清完…"
              className="flex-1 min-w-0 rounded-xl border border-[#E6D5BE] bg-white px-2.5 py-1.5 text-[11.5px] text-[#291D14] placeholder:text-[#755E4C] focus:border-[#EA580C] focus-visible:ring-2 focus-visible:ring-[#EA580C]/30"
            />
            <button
              type="button"
              onClick={submitNl}
              disabled={!nlInput.trim()}
              aria-label="解析口语指令并生成方案"
              className="btn-press shrink-0 inline-flex items-center justify-center rounded-xl bg-[#EA580C] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#D94E08] disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Single-row horizontally scrollable concise prompt chips */}
          <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {NL_QUICK_PROMPTS.map((sample) => (
              <button
                key={sample.shortLabel}
                type="button"
                onClick={() => {
                  setNlInput('');
                  onNaturalLanguageSubmit(sample.fullText);
                }}
                className="btn-press shrink-0 whitespace-nowrap rounded-full bg-white border border-[#E6D5BE] px-2.5 py-1 text-[10px] font-semibold text-[#5C4738] hover:border-[#EA580C] hover:text-[#EA580C]"
              >
                {sample.shortLabel}
              </button>
            ))}
          </div>
        </div>

        {/* Full-width Shop Name Row */}
        <div className="flex items-center gap-2 pb-2.5 border-b border-[#F4E9D8]">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#F7ECD8] text-[#EA580C]">
            <Store className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <label htmlFor="wbd-shop-name" className="text-[11px] font-semibold text-[#755E4C] shrink-0">
            店铺
          </label>
          <input
            id="wbd-shop-name"
            name="shopName"
            type="text"
            autoComplete="off"
            value={shopName}
            onChange={(e) => onChangeShopName(e.target.value)}
            placeholder="输入你的小店名…"
            className="min-w-0 flex-1 rounded px-1 text-[13.5px] font-bold text-[#291D14] bg-transparent border-b border-transparent focus:border-[#EA580C] focus-visible:ring-2 focus-visible:ring-[#EA580C]/30"
          />
        </div>

        {/* Unified photo upload + deadline bar */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          aria-label="上传或拍摄晚间剩货架照片"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onImageUpload(file);
              e.target.value = '';
            }
          }}
        />
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-press inline-flex items-center gap-1 rounded-xl bg-[#F7ECD8] px-2.5 py-1.5 text-[11px] font-semibold text-[#291D14] hover:bg-[#EFE0C3]"
            >
              <Camera className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
              <span>拍/传货架</span>
            </button>
            <button
              type="button"
              onClick={onRunDemoShelfScan}
              title="无 Key 也可体验当前品类的货架盘货样例"
              className="btn-press inline-flex items-center gap-1 rounded-xl border border-[#EFE2CE] bg-white px-2 py-1.5 text-[11px] font-semibold text-[#6B5544] hover:bg-[#FFF3E4]"
            >
              <ScanLine className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
              <span>样例识图</span>
            </button>
          </div>

          <div className="flex items-center gap-1" role="group" aria-label="选择打烊截单时间">
            <Clock className="h-3 w-3 text-[#EA580C] shrink-0" aria-hidden="true" />
            {PICKUP_DEADLINES.map((time) => (
              <button
                key={time}
                type="button"
                aria-pressed={closingTime === time}
                onClick={() => onChangeClosingTime(time)}
                className={`btn-press rounded-lg px-1.5 py-1 text-[10.5px] font-bold tabular-nums ${
                  closingTime === time
                    ? 'bg-[#291D14] text-white'
                    : 'bg-[#FFFBF2] border border-[#EFE2CE] text-[#6B5544] hover:bg-[#F7ECD8]'
                }`}
              >
                {time}
              </button>
            ))}
          </div>
        </div>

        {/* Uploaded image preview */}
        {uploadedImageUrl && (
          <div className="mt-2.5 rounded-2xl bg-[#FFFBF2] border border-[#EFE2CE] p-2.5 flex items-center gap-2.5">
            <img
              src={uploadedImageUrl}
              alt="晚间剩货架预览"
              width={48}
              height={48}
              className="h-12 w-12 rounded-xl object-cover border border-[#E5D3B8] shrink-0"
            />
            <div className="flex-1 min-w-0">
              {isRecognizingImage ? (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#EA580C]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>正在扫描货架余货并匹配成本…</span>
                </div>
              ) : (
                <p className="text-[11px] text-[#5C4738] leading-snug">
                  {aiConfigured
                    ? '已同步货架实拍至顾客盲盒头图，识图结果已填入清单。'
                    : '已载入货架实拍，将同步作为顾客盲盒头图展示。'}
                </p>
              )}
              {!isRecognizingImage && (
                <button
                  type="button"
                  onClick={onJumpToResults}
                  className="btn-press mt-1 inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#15803D]"
                >
                  已生成方案，查看 ↓
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClearImage}
              aria-label="移除货架照片"
              className="btn-press rounded-lg p-1.5 text-[#755E4C] hover:bg-[#EFE2CE]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Inventory list header + collapse toggle */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h3 className="text-[12.5px] font-bold text-[#291D14]">今晚剩货清单</h3>
            <span className="rounded-full bg-[#F7ECD8] px-2 py-0.5 text-[10px] font-semibold text-[#6B5544] tabular-nums">
              {activeSkuCount}类 共{totalQty}件
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10.5px] text-[#755E4C] tabular-nums">
              原¥{Math.round(totalOriginal)} · 本
              <strong className="text-[#EA580C]">¥{Math.round(totalCost * 10) / 10}</strong>
            </span>
            {items.length > 0 && (
              <button
                type="button"
                aria-expanded={showFullList}
                onClick={() => setIsListExpanded((v) => !v)}
                className="btn-press inline-flex items-center gap-0.5 rounded-lg bg-[#FFFBF2] border border-[#EFE2CE] px-2 py-0.5 text-[10.5px] font-bold text-[#C2410C] hover:bg-[#FFF3E4]"
              >
                <span>{showFullList ? '收起' : '改价/改数'}</span>
                {showFullList ? (
                  <ChevronUp className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Compact collapsed chip view */}
        {!showFullList && items.length > 0 && (
          <div className="mt-2 space-y-1.5">
            {hasAnyCostTooHigh && (
              <button
                type="button"
                onClick={() => setIsListExpanded(true)}
                className="btn-press w-full flex items-center gap-1.5 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] px-2.5 py-1.5 text-[11px] font-bold text-[#B91C1C]"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>有商品成本 ≥ 原价，点此展开核对价格</span>
              </button>
            )}
            <div className="flex flex-wrap gap-1.5">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setIsListExpanded(true)}
                  className={`btn-press inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-semibold ${
                    item.qty === 0
                      ? 'bg-[#F5F5F4] border-[#E7E5E4] text-[#755E4C]'
                      : 'bg-[#FFFBF2] border-[#EFE2CE] text-[#291D14] hover:border-[#EA580C]'
                  }`}
                >
                  <span>{item.name}</span>
                  <span className={item.qty === 0 ? 'text-[#755E4C]' : 'text-[#EA580C] font-bold tabular-nums'}>
                    {item.qty === 0 ? '已清零' : `×${item.qty}${item.unit}`}
                  </span>
                  {item.qty > 0 && (
                    <span className="text-[10px] text-[#755E4C] tabular-nums">
                      (¥{item.originalPrice}/本¥{item.costPrice})
                    </span>
                  )}
                </button>
              ))}
              <button
                type="button"
                onClick={addNewItem}
                className="btn-press inline-flex items-center gap-0.5 rounded-xl border border-dashed border-[#D8BE9E] px-2.5 py-1 text-[11px] font-semibold text-[#6B5544] hover:bg-[#F7ECD8]"
              >
                <Plus className="h-3 w-3 text-[#EA580C]" aria-hidden="true" />
                <span>加货</span>
              </button>
            </div>
          </div>
        )}

        {/* Full editable rows when expanded */}
        {showFullList && (
          <>
            <div className="mt-2.5 space-y-2">
              {items.length === 0 && (
                <div className="rounded-2xl border border-dashed border-[#E2CBB0] bg-[#FFFBF2] py-5 text-center text-xs text-[#755E4C]">
                  暂无剩货，请点击下方「+ 添加剩货」、上方样例或口语输入
                </div>
              )}

              {items.map((item) => {
                const costTooHigh = item.costPrice >= item.originalPrice && item.originalPrice > 0;
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-2.5 transition-colors duration-150 ${
                      costTooHigh
                        ? 'border-[#DC2626]/50 bg-[#FEF2F2]'
                        : 'border-[#EFE2CE] bg-[#FFFBF2] focus-within:border-[#EA580C]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onRemoveItemWithUndo(item)}
                        aria-label={`删除 ${item.name}`}
                        className="btn-press rounded-lg p-1.5 text-[#755E4C] hover:bg-[#F7ECD8] hover:text-[#DC2626] shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      <input
                        type="text"
                        name={`item-name-${item.id}`}
                        autoComplete="off"
                        value={item.name}
                        onChange={(e) => updateItem(item.id, { name: e.target.value })}
                        placeholder="商品名…"
                        aria-label="商品名"
                        className="min-w-0 flex-1 rounded bg-transparent px-1 text-[13px] font-bold text-[#291D14] focus-visible:ring-2 focus-visible:ring-[#EA580C]/40"
                      />

                      <div className="flex items-center gap-1 rounded-xl bg-white border border-[#E6D5BE] p-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(item.id, { qty: Math.max(0, item.qty - 1) })
                          }
                          aria-label={`减少 ${item.name} 数量`}
                          className="btn-press flex h-8 w-8 items-center justify-center rounded-lg text-[#6B5544] hover:bg-[#F7ECD8]"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="w-7 text-center text-xs font-extrabold tabular-nums text-[#291D14]">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateItem(item.id, { qty: item.qty + 1 })}
                          aria-label={`增加 ${item.name} 数量`}
                          className="btn-press flex h-8 w-8 items-center justify-center rounded-lg text-[#EA580C] hover:bg-[#FFF3E4]"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-2 text-[11px] text-[#755E4C]">
                      <label className="flex items-center gap-1 rounded-lg bg-white border border-[#EFE2CE] px-2 py-1.5 flex-1">
                        <span className="shrink-0">原价 ¥</span>
                        <DecimalInput
                          name={`orig-${item.id}`}
                          value={item.originalPrice}
                          ariaLabel={`${item.name} 原价`}
                          onCommit={(num) => updateItem(item.id, { originalPrice: num })}
                        />
                      </label>

                      <label className="flex items-center gap-1 rounded-lg bg-white border border-[#EFE2CE] px-2 py-1.5 flex-1">
                        <span className="shrink-0">成本 ¥</span>
                        <DecimalInput
                          name={`cost-${item.id}`}
                          value={item.costPrice}
                          ariaLabel={`${item.name} 估算成本`}
                          accentClass={costTooHigh ? 'text-[#DC2626]' : 'text-[#EA580C]'}
                          onCommit={(num) => updateItem(item.id, { costPrice: num })}
                        />
                      </label>

                      <label className="flex items-center gap-1 rounded-lg bg-white border border-[#EFE2CE] px-2 py-1.5 w-16">
                        <input
                          type="text"
                          name={`unit-${item.id}`}
                          autoComplete="off"
                          value={item.unit}
                          onChange={(e) => updateItem(item.id, { unit: e.target.value })}
                          aria-label={`${item.name} 单位`}
                          className="w-full rounded bg-transparent font-medium text-[#291D14] text-center focus-visible:ring-2 focus-visible:ring-[#EA580C]/40"
                        />
                      </label>
                    </div>

                    {costTooHigh && (
                      <div className="mt-1.5 flex items-center gap-1 text-[10.5px] font-semibold text-[#DC2626]">
                        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>成本价 ≥ 原价，将触发单袋保本保护（请确认是否误填）</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={addNewItem}
                className="btn-press flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-dashed border-[#D8BE9E] bg-[#FFFBF2] py-2 text-xs font-semibold text-[#6B5544] hover:bg-[#F7ECD8]"
              >
                <Plus className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
                <span>添加剩货</span>
              </button>

              {items.length > 0 && (
                <button
                  type="button"
                  onClick={handleEstimateAllCosts}
                  title="懒得记进价时，按行业常见 40% 估算成本"
                  className="btn-press inline-flex items-center justify-center gap-1 rounded-xl border border-[#EFE2CE] bg-white px-3 py-2 text-[11px] font-semibold text-[#6B5544] hover:bg-[#F7ECD8]"
                >
                  <Wand2 className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
                  <span>按4折估成本</span>
                </button>
              )}
            </div>
          </>
        )}

        {/* Strategy pills */}
        <div className="mt-3 pt-2.5 border-t border-[#F4E9D8]">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[12px] font-bold text-[#291D14]">
              清仓保本策略（点击即刻重算）
            </span>
            <span className="text-[10.5px] text-[#15803D] font-semibold">
              {strategies.find((s) => s.id === strategy)?.ruleTag}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="选择清仓策略">
            {strategies.map((s) => {
              const selected = s.id === strategy;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onChangeStrategy(s.id)}
                  className={`btn-press rounded-2xl px-2 py-1.5 text-center border ${
                    selected
                      ? 'bg-[#291D14] border-[#291D14] text-[#FFFBF2] shadow-sm'
                      : 'bg-[#FFFBF2] border-[#EFE2CE] text-[#5C4738] hover:bg-[#F7ECD8]'
                  }`}
                >
                  <div className="text-[11.5px] font-bold">{s.label}</div>
                  <div
                    className={`mt-0.5 text-[9px] leading-tight ${
                      selected ? 'text-[#F5C69A]' : 'text-[#755E4C]'
                    }`}
                  >
                    {s.ruleTag}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary CTA */}
        <button
          type="button"
          disabled={isGenerating || totalQty === 0}
          onClick={onGenerate}
          className={`btn-press mt-3 w-full flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-[13.5px] font-bold text-white shadow-md disabled:opacity-50 disabled:cursor-not-allowed ${
            isDirty
              ? 'bg-gradient-to-r from-[#EA580C] to-[#C2410C] ring-2 ring-[#EA580C]/35 shadow-[#EA580C]/35'
              : 'bg-gradient-to-r from-[#EA580C] to-[#DC4D08] shadow-[#EA580C]/25 hover:brightness-105'
          }`}
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>AI 正在推演最佳组品方案…</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>
                {isDirty ? '清单已变动 · 立即重算盲盒方案' : 'AI 一键生成晚八点盲盒方案'}
              </span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
