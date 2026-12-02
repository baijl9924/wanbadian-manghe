import { useEffect, useState } from 'react';
import { KeyRound, RotateCcw, X } from 'lucide-react';
import { AI_PROVIDER_PRESETS, ServerProxyInfo } from '../engine/aiService';
import { AiConfig } from '../types';

interface SettingsDrawerProps {
  open: boolean;
  config: AiConfig;
  serverProxy?: ServerProxyInfo | null;
  onClose: () => void;
  onSave: (next: AiConfig) => void;
  onClear: () => void;
}

export function SettingsDrawer({
  open,
  config,
  serverProxy,
  onClose,
  onSave,
  onClear,
}: SettingsDrawerProps) {
  const [draft, setDraft] = useState<AiConfig>(config);

  useEffect(() => {
    if (open) {
      setDraft(config);
    }
  }, [open, config]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="sheet-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#291D14]/60 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="可选 AI 接口设置"
    >
      <div className="sheet-panel overscroll-contain w-full max-w-[430px] rounded-t-3xl sm:rounded-3xl bg-[#FFFBF2] border border-[#EFE2CE] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-elevated)]">
        <div className="flex items-center justify-between pb-3 border-b border-[#EFE2CE]">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EA580C]/10 text-[#EA580C]">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#291D14]">可选：配置 OpenAI 兼容模型</h2>
              <p className="text-[11px] text-[#755E4C]">
                不填 Key 也能 100% 运行本地保本装箱与口语盘货引擎
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="btn-press rounded-full p-1.5 text-[#755E4C] hover:bg-[#F7ECD8]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {serverProxy?.configured && !config.apiKey.trim() && (
          <div className="mt-3 rounded-2xl border border-[#86EFAC] bg-[#DCFCE7] px-3 py-2 text-[11px] font-semibold text-[#15803D]">
            ✅ 服务端已内置托管 AI 代理（{serverProxy.provider} · {serverProxy.model}），无需手动填 Key 即可直接识图与润色文案；如需改用自有 Key，在下方填写即可覆盖。
          </div>
        )}

        {/* Quick domestic & international provider templates */}
        <div className="mt-3">
          <div className="text-[11px] font-semibold text-[#755E4C] mb-1.5">
            一键填入常用端点模板：
          </div>
          <div className="flex flex-wrap gap-1.5">
            {AI_PROVIDER_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    baseUrl: preset.baseUrl,
                    model: preset.model,
                  }))
                }
                className="btn-press rounded-full border border-[#E6D5BE] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#291D14] hover:border-[#EA580C] hover:bg-[#FFF3E4]"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-3 text-xs">
          <div>
            <label htmlFor="wbd-ai-base-url" className="block font-semibold text-[#291D14] mb-1">
              Base URL（OpenAI 兼容端点）
            </label>
            <input
              id="wbd-ai-base-url"
              name="aiBaseUrl"
              type="url"
              autoComplete="off"
              spellCheck={false}
              value={draft.baseUrl}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
              placeholder="https://opencode.ai/inference/go/openai/v1…"
              className="w-full rounded-xl border border-[#E6D5BE] bg-white px-3 py-2 text-xs text-[#291D14] placeholder:text-[#755E4C] focus:border-[#EA580C] focus-visible:ring-2 focus-visible:ring-[#EA580C]/30"
            />
          </div>

          <div>
            <label htmlFor="wbd-ai-api-key" className="block font-semibold text-[#291D14] mb-1">
              API Key（仅保存在本地浏览器）
            </label>
            <input
              id="wbd-ai-api-key"
              name="aiApiKey"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={draft.apiKey}
              onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
              placeholder="sk-…（留空则使用托管或本地模式）"
              className="w-full rounded-xl border border-[#E6D5BE] bg-white px-3 py-2 text-xs text-[#291D14] placeholder:text-[#755E4C] focus:border-[#EA580C] focus-visible:ring-2 focus-visible:ring-[#EA580C]/30"
            />
          </div>

          <div>
            <label htmlFor="wbd-ai-model" className="block font-semibold text-[#291D14] mb-1">
              模型名称（支持视觉识图更佳）
            </label>
            <input
              id="wbd-ai-model"
              name="aiModel"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              placeholder="minimax-m3.1-flash…"
              className="w-full rounded-xl border border-[#E6D5BE] bg-white px-3 py-2 text-xs text-[#291D14] placeholder:text-[#755E4C] focus:border-[#EA580C] focus-visible:ring-2 focus-visible:ring-[#EA580C]/30"
            />
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onClear();
              onClose();
            }}
            className="btn-press inline-flex items-center justify-center gap-1 rounded-xl border border-[#E6D5BE] bg-white px-3 py-2.5 text-xs font-semibold text-[#6B5544] hover:bg-[#F7ECD8]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>恢复默认</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="btn-press flex-1 rounded-xl bg-[#EA580C] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#D94E08]"
          >
            保存配置
          </button>
        </div>
      </div>
    </div>
  );
}
