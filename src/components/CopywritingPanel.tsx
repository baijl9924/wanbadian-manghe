import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  Image as ImageIcon,
  Link2,
  MessageCircle,
} from 'lucide-react';
import { ClearancePlan, CopyPersonaId } from '../types';
import { generatePosterDataUrl } from '../utils/posterGenerator';
import { buildShareUrl } from '../utils/shareCodec';

interface CopywritingPanelProps {
  plan: ClearancePlan;
  onCopySuccess: (label: string) => void;
  onError: (msg: string) => void;
}

export function CopywritingPanel({
  plan,
  onCopySuccess,
  onError,
}: CopywritingPanelProps) {
  const [activeId, setActiveId] = useState<CopyPersonaId>('alipay');
  const [copiedId, setCopiedId] = useState<CopyPersonaId | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [customTexts, setCustomTexts] = useState<Record<string, string>>({});
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [isMakingPoster, setIsMakingPoster] = useState(false);

  const planSignature = `${plan.id}|${plan.closingTime}|${plan.totalRevenue}|${plan.tiers
    .map((t) => t.price)
    .join(',')}`;

  useEffect(() => {
    setCustomTexts({});
    setIsEditing(false);
    setPosterUrl(null);
  }, [planSignature]);

  const activeVariant =
    plan.copywriting.find((v) => v.id === activeId) || plan.copywriting[0];

  if (!activeVariant) return null;

  const displayedText = customTexts[activeVariant.id] ?? activeVariant.text;

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(displayedText);
      } else {
        throw new Error('fallback');
      }
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = displayedText;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedId(activeVariant.id);
    onCopySuccess(activeVariant.label);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCopyShareLink = async () => {
    const shareUrl = buildShareUrl(plan);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        throw new Error('fallback');
      }
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = shareUrl;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    onCopySuccess('阿宝活卡片链接');
  };

  const handleGeneratePoster = async () => {
    setIsMakingPoster(true);
    try {
      const url = await generatePosterDataUrl(plan);
      setPosterUrl(url);
    } catch (err) {
      onError(err instanceof Error ? err.message : '海报生成失败，请重试');
    } finally {
      setIsMakingPoster(false);
    }
  };

  return (
    <div className="rounded-3xl bg-white border border-[#EFE2CE] p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-1.5">
          <MessageCircle className="h-4 w-4 text-[#16A34A]" />
          <h3 className="text-[13.5px] font-extrabold text-[#291D14]">
            阿宝社区 / 业主群推广文案
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setIsEditing((v) => !v)}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold border transition ${
            isEditing
              ? 'bg-[#291D14] border-[#291D14] text-white'
              : 'bg-[#FFFBF2] border-[#EFE2CE] text-[#6E5847]'
          }`}
        >
          <Edit3 className="h-3 w-3" />
          <span>{isEditing ? '完成微调' : '微调文案'}</span>
        </button>
      </div>

      {/* 4 Channel / Persona tabs */}
      <div className="grid grid-cols-4 gap-1 rounded-2xl bg-[#F7ECD8]/75 p-1">
        {plan.copywriting.map((variant) => {
          const isSelected = variant.id === activeVariant.id;
          return (
            <button
              key={variant.id}
              type="button"
              onClick={() => setActiveId(variant.id)}
              className={`rounded-xl py-1.5 px-1 text-[10.5px] font-bold transition truncate ${
                isSelected
                  ? variant.id === 'alipay'
                    ? 'bg-[#1677FF] text-white shadow-xs'
                    : 'bg-white text-[#291D14] shadow-xs'
                  : 'text-[#7A6452] hover:text-[#291D14]'
              }`}
            >
              {variant.label}
            </button>
          );
        })}
      </div>

      {/* Bubble preview / editable textarea */}
      <div
        className={`mt-3 rounded-2xl border p-3 ${
          activeVariant.id === 'alipay'
            ? 'bg-[#EFF6FF] border-[#BFDBFE]'
            : 'bg-[#ECE5DD]/65 border-[#E2D8C9]'
        }`}
      >
        <div className="flex items-start gap-2">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold text-white shadow-xs ${
              activeVariant.id === 'alipay' ? 'bg-[#1677FF]' : 'bg-[#EA580C]'
            }`}
          >
            {activeVariant.id === 'alipay' ? '宝' : '店'}
          </div>
          {isEditing ? (
            <textarea
              rows={8}
              value={displayedText}
              onChange={(e) =>
                setCustomTexts((prev) => ({
                  ...prev,
                  [activeVariant.id]: e.target.value,
                }))
              }
              className="flex-1 rounded-xl border border-[#EA580C]/40 bg-white px-2.5 py-2 text-[12px] leading-relaxed text-[#291D14] focus:outline-none"
            />
          ) : (
            <div
              className={`relative flex-1 rounded-2xl rounded-tl-xs border px-3 py-2.5 text-[12px] leading-relaxed whitespace-pre-wrap break-words ${
                activeVariant.id === 'alipay'
                  ? 'bg-white border-[#DBEAFE] text-[#1E293B]'
                  : 'bg-[#95EC69]/35 border-[#84D65A]/45 text-[#1F291A]'
              }`}
            >
              {displayedText}
            </div>
          )}
        </div>
      </div>

      {/* Action buttons: Copy + Share Link + Generate Poster */}
      <div className="mt-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleCopy}
          className="flex-1 flex items-center justify-center gap-1 rounded-2xl bg-[#16A34A] px-2.5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#15803D] active:scale-[0.99] transition"
        >
          {copiedId === activeVariant.id ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>已复制</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>复制文案</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleCopyShareLink}
          title="复制邻居点开即可锁袋的活卡片链接"
          className="shrink-0 inline-flex items-center justify-center gap-1 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-2.5 text-xs font-bold text-[#1D4ED8] hover:bg-[#DBEAFE] active:scale-[0.99] transition"
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>活卡链接</span>
        </button>

        <button
          type="button"
          disabled={isMakingPoster}
          onClick={handleGeneratePoster}
          className="shrink-0 inline-flex items-center justify-center gap-1 rounded-2xl border border-[#E6D5BE] bg-[#FFFBF2] px-2.5 py-2.5 text-xs font-bold text-[#291D14] hover:bg-[#F7ECD8] active:scale-[0.99] transition"
        >
          <ImageIcon className="h-3.5 w-3.5 text-[#EA580C]" />
          <span>{isMakingPoster ? '生成中…' : '海报图'}</span>
        </button>
      </div>

      {/* Generated Kraft Poster Preview */}
      {posterUrl && (
        <div className="mt-3 rounded-2xl border border-[#EFE2CE] bg-[#FFFBF2] p-3 animate-fade-up">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11.5px] font-bold text-[#291D14]">
              已生成群推广海报（扫码直达活卡片）
            </span>
            <a
              href={posterUrl}
              download={`晚八点盲盒-${plan.shopName}.png`}
              className="inline-flex items-center gap-1 rounded-full bg-[#EA580C] px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-[#D94E08]"
            >
              <Download className="h-3 w-3" />
              <span>保存 PNG</span>
            </a>
          </div>
          <img
            src={posterUrl}
            alt="晚八点盲盒推广海报"
            className="w-full rounded-xl border border-[#E5D3B8] shadow-xs"
          />
          <p className="mt-1.5 text-center text-[10px] text-[#8C735F]">
            📱 手机/微信内可长按上方海报图片直接保存发群
          </p>
        </div>
      )}
    </div>
  );
}
