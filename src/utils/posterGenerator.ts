import QRCode from 'qrcode';
import { ClearancePlan } from '../types';
import { buildShareUrl } from './shareCodec';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let end = text.length;
  while (end > 1 && ctx.measureText(`${text.slice(0, end)}…`).width > maxWidth) {
    end -= 1;
  }
  return `${text.slice(0, end)}…`;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
) {
  const chars = Array.from(text);
  let line = '';
  let lineIdx = 0;

  for (let i = 0; i < chars.length; i += 1) {
    const testLine = line + chars[i];
    if (ctx.measureText(testLine).width > maxWidth && line.length > 0) {
      if (lineIdx === maxLines - 1) {
        ctx.fillText(fitText(ctx, line + chars.slice(i).join(''), maxWidth), x, y + lineIdx * lineHeight);
        return;
      }
      ctx.fillText(line, x, y + lineIdx * lineHeight);
      line = chars[i];
      lineIdx += 1;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, y + lineIdx * lineHeight);
  }
}

export async function generatePosterDataUrl(plan: ClearancePlan): Promise<string> {
  const tiersToDraw = plan.tiers.slice(0, 2);
  const cardH = 200;
  const cardGap = 18;
  const cardsStartY = 276;
  const footerY = cardsStartY + tiersToDraw.length * (cardH + cardGap) + 6;
  const width = 640;
  const height = footerY + 225;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器不支持海报生成');

  // Cream kraft background
  ctx.fillStyle = '#FFFBF2';
  ctx.fillRect(0, 0, width, height);

  // Header lantern banner
  ctx.fillStyle = '#291D14';
  ctx.fillRect(0, 0, width, 185);

  ctx.fillStyle = '#EA580C';
  drawRoundRect(ctx, 36, 30, 146, 32, 16);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `bold 16px ${FONT_STACK}`;
  ctx.fillText(`${plan.startTime} 邻里抢鲜`, 48, 52);

  ctx.fillStyle = '#FFFBF2';
  ctx.font = `bold 38px ${FONT_STACK}`;
  ctx.fillText('晚八点盲盒', 36, 110);

  ctx.fillStyle = '#F5C69A';
  ctx.font = `20px ${FONT_STACK}`;
  ctx.fillText(
    fitText(ctx, `${plan.shopName} · ${plan.pickupWindow}`, width - 72),
    36,
    148
  );

  // Freshness & Trust Bar
  ctx.fillStyle = '#DCFCE7';
  drawRoundRect(ctx, 36, 208, width - 72, 46, 14);
  ctx.fill();
  ctx.fillStyle = '#15803D';
  ctx.font = `bold 16px ${FONT_STACK}`;
  ctx.fillText(fitText(ctx, `✓ ${plan.freshnessPromise}`, width - 104), 52, 237);

  // Blind box cards
  let y = cardsStartY;
  tiersToDraw.forEach((tier, idx) => {
    ctx.fillStyle = '#FFFFFF';
    drawRoundRect(ctx, 36, y, width - 72, cardH, 22);
    ctx.fill();
    ctx.strokeStyle = '#E5D2B5';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Dynamic badge width
    ctx.font = `bold 14px ${FONT_STACK}`;
    const badgeW = Math.max(96, Math.ceil(ctx.measureText(tier.badge).width) + 26);
    ctx.fillStyle = idx === 0 ? '#EA580C' : '#291D14';
    drawRoundRect(ctx, 56, y + 20, badgeW, 28, 8);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(tier.badge, 69, y + 39);

    // Title safely truncated so it never collides with right-aligned price/discount strip
    ctx.fillStyle = '#291D14';
    ctx.font = `bold 23px ${FONT_STACK}`;
    ctx.fillText(fitText(ctx, tier.title, 265), 56, y + 80);

    // Right-aligned price & discount strip
    ctx.textAlign = 'right';
    ctx.fillStyle = '#EA580C';
    ctx.font = `bold 36px ${FONT_STACK}`;
    ctx.fillText(`¥${tier.price}`, width - 56, y + 60);

    ctx.fillStyle = '#8C735F';
    ctx.font = `15px ${FONT_STACK}`;
    const discountMeta =
      tier.price >= tier.originalPrice * 0.98
        ? `保本价 · 限${tier.bagCount}袋`
        : `原价¥${tier.originalPrice} · ${tier.discountRate}折 · 限${tier.bagCount}袋`;
    ctx.fillText(fitText(ctx, discountMeta, 240), width - 56, y + 88);
    ctx.textAlign = 'left';

    // 2-line wrapped bag contents
    const randomSuffix = tier.randomPool.length > 2 ? ' 等' : '';
    const itemsText =
      [
        ...tier.guaranteedItems.map((i) => `${i.name}×${i.guaranteedCount}${i.unit}`),
        ...tier.randomPool.slice(0, 2).map((i) => `随机${i.name}`),
      ].join(' + ') + randomSuffix;
    ctx.fillStyle = '#5C4738';
    ctx.font = `16px ${FONT_STACK}`;
    drawWrappedText(
      ctx,
      `${tier.itemsPerBagText}：${itemsText}`,
      56,
      y + 122,
      width - 112,
      23,
      2
    );

    // Customer-facing eco energy line (no "（模拟）" leak)
    ctx.fillStyle = '#16A34A';
    ctx.font = `bold 15px ${FONT_STACK}`;
    ctx.fillText(`🌱 到店核销可得蚂蚁森林绿色能量约 +${tier.antForestEnergyG}g`, 56, y + 178);

    y += cardH + cardGap;
  });

  // Bottom QR & Eco card
  ctx.fillStyle = '#F7ECD8';
  drawRoundRect(ctx, 36, footerY, width - 72, 168, 22);
  ctx.fill();

  // White quiet-zone backing behind real share URL QR
  ctx.fillStyle = '#FFFFFF';
  drawRoundRect(ctx, 50, footerY + 15, 138, 138, 14);
  ctx.fill();

  const qrPayload = buildShareUrl(plan);
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, qrPayload, {
    width: 126,
    margin: 1,
    color: { dark: '#291D14', light: '#FFFFFF' },
  });
  ctx.drawImage(qrCanvas, 56, footerY + 21, 126, 126);

  ctx.fillStyle = '#291D14';
  ctx.font = `bold 21px ${FONT_STACK}`;
  ctx.fillText('扫码打开邻里抢鲜卡锁袋', 206, footerY + 54);

  ctx.fillStyle = '#5C4738';
  ctx.font = `16px ${FONT_STACK}`;
  ctx.fillText('芝麻信用免押先锁袋 · 到店「碰一下」核销', 206, footerY + 88);

  ctx.fillStyle = '#16A34A';
  ctx.font = `bold 16px ${FONT_STACK}`;
  ctx.fillText(
    `整批共拯救 ${plan.savedFoodKg}kg 美食 · 减碳 ~${plan.carbonReducedKg}kg`,
    206,
    footerY + 124
  );

  // Centered food-safety footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8C735F';
  ctx.font = `13px ${FONT_STACK}`;
  ctx.fillText(
    '食品安全提示：仅限保质期内品质完好的当日余量食品，严禁售卖过期变质商品',
    width / 2,
    height - 22
  );
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}
