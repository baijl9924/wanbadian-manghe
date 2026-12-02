import { ShieldCheck } from 'lucide-react';

export function FoodSafetyFooter() {
  return (
    <footer className="mt-6 border-t border-[#E8D8C3] bg-[#F7ECD8]/85 px-4 py-3.5">
      <div className="flex items-start gap-2 text-[11px] leading-relaxed text-[#6E5847]">
        <ShieldCheck className="h-4 w-4 shrink-0 text-[#16A34A] mt-0.5" />
        <p>
          食品安全提示：本工具仅适用于仍在保质期内、品质完好的当日余量及临期食品，请商家严格遵守食品安全法规，严禁售卖过期或变质商品。
        </p>
      </div>
    </footer>
  );
}
