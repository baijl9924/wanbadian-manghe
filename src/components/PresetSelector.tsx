import { Zap } from 'lucide-react';
import { ShopPreset } from '../types';

interface PresetSelectorProps {
  presets: ShopPreset[];
  activePresetId: string | null;
  isGenerating: boolean;
  onSelectPreset: (preset: ShopPreset) => void;
}

export function PresetSelector({
  presets,
  activePresetId,
  isGenerating,
  onSelectPreset,
}: PresetSelectorProps) {
  return (
    <section className="px-4 pt-4">
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-1.5">
          <Zap className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
          <h2 className="text-[13px] font-bold text-[#291D14] text-balance">
            一键体验真实小店（免录货秒算）
          </h2>
        </div>
        <span className="text-[11px] font-medium text-[#755E4C]">点击即推演</span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {presets.map((preset) => {
          const isActive = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={isGenerating}
              aria-pressed={isActive}
              onClick={() => onSelectPreset(preset)}
              className={`card-hover-lift group text-left rounded-2xl p-2.5 border disabled:opacity-60 ${
                isActive
                  ? 'bg-[#FFF3E4] border-[#EA580C] shadow-sm ring-1 ring-[#EA580C]/20'
                  : 'bg-white border-[#EFE2CE] hover:border-[#E2C5A3]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xl leading-none" role="img" aria-label={preset.shortName}>
                  {preset.emoji}
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold ${
                    isActive
                      ? 'bg-[#EA580C] text-white'
                      : 'bg-[#F7ECD8] text-[#6B5544]'
                  }`}
                >
                  {preset.closingLabel.replace(' 剩余', '')}
                </span>
              </div>
              <div className="mt-2 text-[12px] font-bold text-[#291D14] leading-tight truncate">
                {preset.shortName}
              </div>
              <div className="mt-0.5 text-[10px] text-[#755E4C] leading-tight line-clamp-2">
                {preset.highlightNote}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
