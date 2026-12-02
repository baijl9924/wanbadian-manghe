import { useEffect, useState } from 'react';
import { KeyRound, RotateCcw, X } from 'lucide-react';
import { AI_PROVIDER_PRESETS } from '../engine/aiService';
import { AiConfig } from '../types';

interface SettingsDrawerProps {
  open: boolean;
  config: AiConfig;
  onClose: () => void;
  onSave: (next: AiConfig) => void;
  onClear: () => void;
}

export function SettingsDrawer({
  open,
  config,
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

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#291D14]/60 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="可选 AI 接口设置"
    >
      <div className="w-full max-w-[430px] rounded-t-3xl sm:rounded-3xl bg-[#FFFBF2] border border-[#EFE2CE] p-5 shadow-2xl animate-fade-up">
        <div className="flex items-center justify-between pb-3 border-b border-[#EFE2CE]">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EA580C]/10 text-[#EA580C]">
              <KeyRound className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#291D14]">可选：配置 OpenAI 兼容模型</h2>
              <p className="text-[11px] text-[#7A6452]">
                不填 Key 也能 100% 运行本地保本装箱与口语盘货引擎
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="rounded-full p-1.5 text-[#7A6452] hover:bg-[#F7ECD8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Quick domestic & international provider templates */}
        <div className="mt-3">
          <div className="text-[11px] font-semibold text-[#7A6452] mb-1.5">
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
                className="rounded-full border border-[#E6D5BE] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#291D14] hover:border-[#EA580C] hover:bg-[#FFF3E4] transition"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-[#291D14] mb-1">
              Base URL（OpenAI 兼容端点）
            </label>
            <input
              type="url"
              value={draft.baseUrl}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
              placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
              className="w-full rounded-xl border border-[#E6D5BE] bg-white px-3 py-2 text-xs text-[#291D14] focus:border-[#EA580C] focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#291D14] mb-1">
              API Key（仅保存在本地浏览器）
            </label>
            <input
              type="password"
              value={draft.apiKey}
              onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
              placeholder="sk-...（留空则纯本地运行）"
              className="w-full rounded-xl border border-[#E6D5BE] bg-white px-3 py-2 text-xs text-[#291D14] focus:border-[#EA580C] focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#291D14] mb-1">
              模型名称（支持视觉识图更佳）
            </label>
            <input
              type="text"
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              placeholder="qwen-vl-plus"
              className="w-full rounded-xl border border-[#E6D5BE] bg-white px-3 py-2 text-xs text-[#291D14] focus:border-[#EA580C] focus:outline-none"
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
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#E6D5BE] bg-white px-3 py-2.5 text-xs font-semibold text-[#6E5847] hover:bg-[#F7ECD8]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>恢复默认</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="flex-1 rounded-xl bg-[#EA580C] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#D94E08] active:scale-[0.99] transition"
          >
            保存配置
          </button>
        </div>
      </div>
    </div>
  );
}
