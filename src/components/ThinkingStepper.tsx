import { Check, Loader2 } from 'lucide-react';

interface ThinkingStepperProps {
  visible: boolean;
  stepIndex: number;
  shopName: string;
}

const STEPS = [
  '识别易腐短保优先级与单袋成本防线…',
  '执行锚点均分 + 价值平衡装箱，防同品堆积…',
  '测算回本袋数、蚂蚁森林能量与多端推广文案…',
];

export function ThinkingStepper({ visible, stepIndex, shopName }: ThinkingStepperProps) {
  if (!visible) return null;

  return (
    <section className="px-4 pt-4 animate-fade-up">
      <div className="rounded-3xl border border-[#EA580C]/35 bg-[#FFF7ED] p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-[#EA580C]" />
            <span className="text-[13px] font-bold text-[#291D14]">
              正在为「{shopName || '当前小店'}」智能配袋
            </span>
          </div>
          <span className="rounded-full bg-[#EA580C]/15 px-2 py-0.5 text-[10px] font-bold text-[#EA580C]">
            Agent 推演中
          </span>
        </div>

        <div className="space-y-2">
          {STEPS.map((label, idx) => {
            const done = idx < stepIndex;
            const current = idx === stepIndex;
            return (
              <div
                key={label}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs transition ${
                  done
                    ? 'bg-white text-[#16A34A] font-semibold'
                    : current
                      ? 'bg-white border border-[#EA580C]/40 text-[#291D14] font-semibold shadow-xs'
                      : 'text-[#9C8470]'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                    done
                      ? 'bg-[#16A34A] text-white'
                      : current
                        ? 'bg-[#EA580C] text-white'
                        : 'bg-[#EFE2CE] text-[#8C735F]'
                  }`}
                >
                  {done ? <Check className="h-3 w-3" /> : idx + 1}
                </span>
                <span>{label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
