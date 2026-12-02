import { DEFAULT_CONSTRAINTS } from '../data/presets';
import {
  AgentConstraints,
  BlindBoxTier,
  BoxItemSummary,
  ClearancePlan,
  CopywritingVariant,
  LeftoverItem,
  SecondWavePlan,
  SecondWaveTier,
  StrategyId,
} from '../types';

interface UnitToken {
  itemId: string;
  name: string;
  unit: string;
  originalPrice: number;
  costPrice: number;
  weightKg: number;
  perishability: number;
}

interface BagSlot {
  tierIndex: 0 | 1;
  targetCapacity: number;
  units: UnitToken[];
  origSum: number;
  costSum: number;
}

const WEIGHT_KEYWORDS: Array<[RegExp, number]> = [
  [/吐司|面包|欧包|法棍/, 0.32],
  [/牛角|可颂|麻薯|蛋挞|泡芙|贝果|司康/, 0.11],
  [/鲜奶|牛奶|酸奶|橙汁|果汁|豆浆|奶茶|咖啡/, 0.28],
  [/果盒|果切|西瓜|哈密瓜|凤梨|草莓|蓝莓|葡萄|香蕉/, 0.35],
  [/鸭脖|鸭翅|鸭掌|鸭头|手撕鸡|烤鸡|猪蹄|牛肉/, 0.25],
  [/素鸡|毛豆|腐竹|海带|莲藕|豆干|花生/, 0.2],
];

const URGENT_PERISHABLE_RE =
  /鲜奶|牛奶|酸奶|鲜榨|果汁|橙汁|草莓|果切|果盒|慕斯|奶油|手撕鸡|鸭脖|熟食|卤/;
const MEDIUM_PERISHABLE_RE = /吐司|牛角|麻薯|蛋挞|面包|香蕉|素鸡|毛豆/;

const ALLERGEN_RULES: Array<[RegExp, string]> = [
  [/鲜奶|牛奶|酸奶|奶油|芝士|黄油|拿铁/, '🥛 含乳制品·需冷藏'],
  [/蛋挞|蛋糕|鸡蛋|布丁|泡芙/, '🥚 含蛋类制品'],
  [/吐司|牛角|面包|欧包|蛋挞|小麦|肉松/, '🌾 含小麦麸质'],
  [/素鸡|毛豆|豆干|豆浆|豆腐|腐竹/, '🫘 含大豆制品'],
  [/麻薯|坚果|花生|核桃|杏仁/, '🥜 可能含坚果/谷物'],
  [/鸭脖|辣|椒|麻辣|泡椒|藤椒/, '🌶️ 含香辛微辣'],
  [/果切|果盒|鲜榨|橙汁|草莓|芒果/, '❄️ 现切鲜果·建议当晚食用'],
  [/手撕鸡|鸭脖|素鸡|毛豆|卤/, '🍗 熟食卤味·未食请密封冷藏'],
];

export function estimateItemWeightKg(item: LeftoverItem): number {
  if (typeof item.weightKg === 'number' && item.weightKg > 0) {
    return item.weightKg;
  }
  for (const [pattern, weight] of WEIGHT_KEYWORDS) {
    if (pattern.test(item.name)) {
      return weight;
    }
  }
  if (item.originalPrice >= 25) return 0.32;
  if (item.originalPrice >= 15) return 0.24;
  return 0.16;
}

export function getPerishabilityScore(name: string): number {
  if (URGENT_PERISHABLE_RE.test(name)) return 3;
  if (MEDIUM_PERISHABLE_RE.test(name)) return 2;
  return 1;
}

export function detectFoodSafetyTags(items: Array<{ name: string }>): string[] {
  const tags = new Set<string>();
  for (const item of items) {
    for (const [pattern, label] of ALLERGEN_RULES) {
      if (pattern.test(item.name)) {
        tags.add(label);
      }
    }
  }
  if (tags.size === 0) {
    tags.add('📦 当日余量·请在保质期内尽早食用');
  }
  return Array.from(tags).slice(0, 4);
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function toRetailPrice(target: number, floor: number): number {
  const safeFloor = Math.max(0.5, floor);
  const minAppetizing = Math.min(1.9, safeFloor * 1.4);
  const safeTarget = Math.max(minAppetizing, target);
  const base = Math.max(safeTarget, safeFloor);

  const intPart = Math.floor(base);
  const candidate = round1(intPart + 0.9);
  if (candidate >= safeFloor && candidate - base <= 1.2) {
    return candidate;
  }

  const nextCandidate = round1(intPart + 1.9);
  if (candidate < safeFloor && nextCandidate >= safeFloor && nextCandidate - safeFloor <= 1.1) {
    return nextCandidate;
  }

  return round1(Math.ceil(base * 10) / 10);
}

function computeTierPrice(
  avgOrigPerBag: number,
  maxCostInAnyBag: number,
  strategy: StrategyId,
  isLightTier: boolean,
  constraints: AgentConstraints
): {
  price: number;
  hasPriceWarning: boolean;
  priceWarningText?: string;
  autoFix?: BlindBoxTier['autoFix'];
} {
  let target = avgOrigPerBag * 0.42;
  let strictFloor = maxCostInAnyBag * 1.2;

  if (strategy === 'fast') {
    target = avgOrigPerBag * 0.42;
    strictFloor = maxCostInAnyBag * 1.2;
  } else if (strategy === 'profit') {
    target = avgOrigPerBag * 0.56;
    // Closed-form O(1) floor ensuring (price - maxCost) / price >= 0.35
    strictFloor = Math.ceil((maxCostInAnyBag / 0.65) * 10) / 10;
  } else if (strategy === 'traffic') {
    target = avgOrigPerBag * 0.38;
    strictFloor = maxCostInAnyBag * 1.1;
  }

  if (isLightTier && constraints.maxLightBagPrice && constraints.maxLightBagPrice > 0) {
    target = Math.min(target, constraints.maxLightBagPrice);
  }

  const price = Math.max(round1(strictFloor), toRetailPrice(target, strictFloor));

  let hasPriceWarning = false;
  let priceWarningText: string | undefined;
  let autoFix: BlindBoxTier['autoFix'];

  if (price >= avgOrigPerBag * 0.98) {
    hasPriceWarning = true;
    priceWarningText =
      '当前单品成本接近或高于原价，已强行锁住保本底价（不打折展示）；请核对成本价是否误填。';
    if (strategy === 'profit') {
      autoFix = { label: '一键改用「保本速清」降价出清', kind: 'switch_fast' };
    }
  } else if (price >= avgOrigPerBag * 0.9) {
    hasPriceWarning = true;
    priceWarningText =
      '为严格守住当前毛利红线，折扣力度较浅（≥9折）；建议改选「保本速清」提高吸引力。';
    if (strategy === 'profit') {
      autoFix = { label: '一键切换「保本速清」压低折扣', kind: 'switch_fast' };
    }
  } else if (
    isLightTier &&
    constraints.maxLightBagPrice &&
    price > constraints.maxLightBagPrice + 0.5
  ) {
    hasPriceWarning = true;
    priceWarningText = `最贵一袋成本达 ¥${round1(
      maxCostInAnyBag
    )}，为防亏本已将售价锁在 ¥${price}（高于 ¥${constraints.maxLightBagPrice} 控价线）。`;
    autoFix = {
      label: `放宽控价至 ¥${Math.ceil(price)}`,
      kind: 'relax_cap',
    };
  }

  return { price, hasPriceWarning, priceWarningText, autoFix };
}

function chooseBestBagForToken(
  bags: BagSlot[],
  token: UnitToken,
  strictNoRepeat: boolean
): BagSlot | null {
  const available = bags.filter((b) => b.units.length < b.targetCapacity);
  if (available.length === 0) return null;

  let best = available[0];
  let bestScore = Number.POSITIVE_INFINITY;

  for (const bag of available) {
    const sameSkuCount = bag.units.filter((u) => u.itemId === token.itemId).length;
    const repeatPenalty = strictNoRepeat ? sameSkuCount * 10000 : sameSkuCount * 40;
    const score = repeatPenalty + bag.origSum * 10 + bag.units.length * 15;
    if (score < bestScore) {
      bestScore = score;
      best = bag;
    }
  }
  return best;
}

function countBagRepeats(bags: BagSlot[]): number {
  let repeats = 0;
  for (const bag of bags) {
    const counts = new Map<string, number>();
    for (const u of bag.units) {
      counts.set(u.itemId, (counts.get(u.itemId) || 0) + 1);
    }
    for (const c of counts.values()) {
      if (c > 1) repeats += c - 1;
    }
  }
  return repeats;
}

function buildTierFromBags(
  id: string,
  badge: string,
  title: string,
  subtitle: string,
  bags: BagSlot[],
  strategy: StrategyId,
  isLightTier: boolean,
  constraints: AgentConstraints
): BlindBoxTier {
  const bagCount = bags.length;
  const flatUnits = bags.flatMap((b) => b.units);
  const totalOrig = flatUnits.reduce((sum, u) => sum + u.originalPrice, 0);
  const totalCost = flatUnits.reduce((sum, u) => sum + u.costPrice, 0);
  const totalWeightKg = flatUnits.reduce((sum, u) => sum + u.weightKg, 0);

  const avgOrigPerBag = round1(totalOrig / bagCount);
  const avgCostPerBag = round2(totalCost / bagCount);
  const maxCostInAnyBag = round2(Math.max(...bags.map((b) => b.costSum)));
  const minOrigInTier = round1(Math.min(...bags.map((b) => b.origSum)));
  const maxOrigInTier = round1(Math.max(...bags.map((b) => b.origSum)));
  const minItemsPerBag = Math.min(...bags.map((b) => b.units.length));
  const maxItemsPerBag = Math.max(...bags.map((b) => b.units.length));
  const itemsPerBagText =
    minItemsPerBag === maxItemsPerBag
      ? `每袋共 ${minItemsPerBag} 件`
      : `每袋 ${minItemsPerBag}~${maxItemsPerBag} 件`;

  const { price, hasPriceWarning, priceWarningText, autoFix } = computeTierPrice(
    avgOrigPerBag,
    maxCostInAnyBag,
    strategy,
    isLightTier,
    constraints
  );

  const profitPerBag = round2(price - avgCostPerBag);
  const worstBagProfit = round2(price - maxCostInAnyBag);
  const hasPackagingWarning = worstBagProfit < 1 && maxCostInAnyBag > 0;
  const marginPercent = price > 0 ? Math.round(((price - avgCostPerBag) / price) * 100) : 0;
  const discountRate =
    avgOrigPerBag > 0
      ? Math.max(1, Math.min(9.9, round1((price / avgOrigPerBag) * 10)))
      : 5;
  const antForestEnergyG = Math.max(18, Math.round((totalWeightKg / bagCount) * 179));
  const repeatItemCount = countBagRepeats(bags);

  const skuMap = new Map<
    string,
    {
      itemId: string;
      name: string;
      unit: string;
      perBagCounts: number[];
      totalUnits: number;
    }
  >();

  bags.forEach((bag, bagIdx) => {
    for (const token of bag.units) {
      let entry = skuMap.get(token.itemId);
      if (!entry) {
        entry = {
          itemId: token.itemId,
          name: token.name,
          unit: token.unit,
          perBagCounts: Array(bagCount).fill(0),
          totalUnits: 0,
        };
        skuMap.set(token.itemId, entry);
      }
      entry.perBagCounts[bagIdx] += 1;
      entry.totalUnits += 1;
    }
  });

  const guaranteedItems: BoxItemSummary[] = [];
  const randomPool: BoxItemSummary[] = [];
  const allItemsSummary: string[] = [];

  for (const entry of skuMap.values()) {
    const minCount = Math.min(...entry.perBagCounts);
    const avgPerBag = round1(entry.totalUnits / bagCount);
    if (minCount >= 1) {
      guaranteedItems.push({
        itemId: entry.itemId,
        name: entry.name,
        unit: entry.unit,
        totalUnits: minCount * bagCount,
        avgPerBag: minCount,
        guaranteedCount: minCount,
        isGuaranteed: true,
      });
      allItemsSummary.push(`${entry.name} ×${minCount}${entry.unit}(必含)`);
    }
    const residual = entry.totalUnits - minCount * bagCount;
    if (residual > 0) {
      randomPool.push({
        itemId: entry.itemId,
        name: entry.name,
        unit: entry.unit,
        totalUnits: residual,
        avgPerBag,
        guaranteedCount: 0,
        isGuaranteed: false,
      });
      allItemsSummary.push(`${entry.name} ×${residual}${entry.unit}(随机池)`);
    }
  }

  const guaranteedTotalPerBag = guaranteedItems.reduce((sum, g) => sum + g.guaranteedCount, 0);
  const minExtraRandom = Math.max(0, minItemsPerBag - guaranteedTotalPerBag);
  const maxExtraRandom = Math.max(0, maxItemsPerBag - guaranteedTotalPerBag);

  const foodSafetyTags = detectFoodSafetyTags(flatUnits);

  const anchorName = guaranteedItems[0]?.name || randomPool[0]?.name || '高价值主品';
  const cushionName =
    randomPool[0]?.name ||
    guaranteedItems[guaranteedItems.length - 1]?.name ||
    '高毛利配品';
  const discountLabel = price >= avgOrigPerBag * 0.98 ? '保本锁定价' : `约 ${discountRate} 折`;
  const strategyReason =
    strategy === 'profit'
      ? `按最贵单袋成本 ¥${maxCostInAnyBag} 锁底，整档毛利率达 ${marginPercent}%`
      : strategy === 'traffic'
        ? `用 ¥${price} 邻里心智价低门槛拉新（最差袋仍保赚 ¥${worstBagProfit}）`
        : `${discountLabel}加速清仓（最贵袋成本 ¥${maxCostInAnyBag}，卖即净赚）`;

  const businessLogic =
    guaranteedItems.length > 0 && randomPool.length > 0
      ? `以「${anchorName}」作每袋必含锚点，配合「${cushionName}」均衡摊薄成本；${strategyReason}。`
      : `按袋均分「${anchorName}」等余货（${itemsPerBagText}，袋间原价差仅 ¥${round1(
          maxOrigInTier - minOrigInTier
        )}）；${strategyReason}。`;

  return {
    id,
    badge,
    title,
    subtitle,
    price,
    originalPrice: avgOrigPerBag,
    discountRate,
    bagCount,
    avgCostPerBag,
    maxCostInAnyBag,
    minOrigInTier,
    maxOrigInTier,
    minItemsPerBag,
    maxItemsPerBag,
    itemsPerBagText,
    minExtraRandom,
    maxExtraRandom,
    repeatItemCount,
    profitPerBag,
    worstBagProfit,
    marginPercent,
    antForestEnergyG,
    hasPriceWarning,
    priceWarningText,
    autoFix,
    hasPackagingWarning,
    foodSafetyTags,
    guaranteedItems,
    randomPool,
    allItemsSummary,
    businessLogic,
  };
}

function formatTierShortLine(tier: BlindBoxTier, idx: number, totalTiers: number): string {
  const label = totalTiers === 1 ? '今晚盲盒' : idx === 0 ? 'A袋' : 'B袋';
  const highlights = [
    ...tier.guaranteedItems.map((i) => `${i.name}×${i.guaranteedCount}${i.unit}`),
    ...tier.randomPool.slice(0, 2).map((i) => `随机${i.name}`),
  ]
    .slice(0, 3)
    .join(' + ');
  const discountPart =
    tier.price >= tier.originalPrice * 0.98 ? '保本价' : `原价¥${tier.originalPrice}·${tier.discountRate}折`;
  return `【${label}·${tier.title}】¥${tier.price}（${discountPart}｜${tier.itemsPerBagText}｜限${tier.bagCount}袋）👉 ${highlights}`;
}

function buildCopywriting(
  shopName: string,
  pickupWindow: string,
  tiers: BlindBoxTier[],
  totalBags: number,
  savedFoodKg: number,
  carbonReducedKg: number,
  antForestTotalG: number
): CopywritingVariant[] {
  const tierLines = tiers
    .map((t, i) => formatTierShortLine(t, i, tiers.length))
    .join('\n');
  const minPrice = Math.min(...tiers.map((t) => t.price));
  const minEnergy = Math.min(...tiers.map((t) => t.antForestEnergyG));
  const maxEnergy = Math.max(...tiers.map((t) => t.antForestEnergyG));
  const energyRangeText =
    minEnergy === maxEnergy ? `+${minEnergy}g/袋` : `+${minEnergy}~${maxEnergy}g/袋`;
  const hasRealDiscount = tiers.some((t) => t.price < t.originalPrice * 0.98);
  const maxDiscount = Math.min(...tiers.map((t) => t.discountRate));
  const slotLimit = Math.min(totalBags, 12);
  const relaySlotsList = Array.from({ length: slotLimit }, (_, i) => `${i + 1}. ___`);
  if (totalBags > 12) {
    relaySlotsList.push(`…（共 ${totalBags} 袋，满 12 后请顺延编号）`);
  }
  const relaySlots = relaySlotsList.join('\n');
  const pickHint = tiers.length > 1 ? '（备注 A袋/B袋）' : '';

  const alipayText = [
    `💙【支付宝·阿宝社区晚八点抢鲜卡】`,
    `📍 门店：${shopName}`,
    `🛡️ 芝麻信用免押先锁袋，不放鸽子；单袋核销预计可得蚂蚁森林能量 ${energyRangeText}（整批合计约 +${antForestTotalG}g）🌱`,
    ``,
    tierLines,
    ``,
    `⏰ 核销时段：${pickupWindow}`,
    `👉 邻居点下方「晚八点盲盒卡」直接锁袋出码，不用微信群刷屏等回复！`,
  ].join('\n');

  const neighborhoodText = [
    `🌙【${shopName} · 晚八点邻里盲盒来啦】`,
    `今晚打烊前还有几份保质期内新鲜余货，品质完好不隔夜，${
      hasRealDiscount ? `直接装袋 ${maxDiscount} 折起` : '保本实在价'
    }回馈小区邻居～`,
    ``,
    tierLines,
    ``,
    `📍 取货时间：${pickupWindow}`,
    `👇 想要的邻居请直接接龙${pickHint}：`,
    relaySlots,
  ].join('\n');

  const flashText = [
    `🔥【手慢无！${shopName} 今晚仅限 ${totalBags} 袋】`,
    `最后清仓倒计时！低至 ¥${minPrice} 带走当日新鲜美味，售完即止不预留！`,
    ``,
    tierLines,
    ``,
    `⏰ 核销时段：${pickupWindow}`,
    `⚡ 抢购接龙编号${pickHint}（先到先得）：`,
    relaySlots,
  ].join('\n');

  const ecoText = [
    `🌱【晚八点惜食行动 · ${shopName} 一起光盘减碳】`,
    `拒绝把当天好食材白白浪费！今晚共整理出 ${totalBags} 袋新鲜拯救盲盒，全部卖完可拯救约 ${savedFoodKg}kg 美食、减少约 ${carbonReducedKg}kg 碳排放（单袋可得绿色能量 ${energyRangeText}）🌍`,
    ``,
    tierLines,
    ``,
    `💚 既省钱又环保，${pickupWindow}，欢迎邻里接龙认领${pickHint}：`,
    relaySlots,
  ].join('\n');

  return [
    {
      id: 'alipay',
      label: '阿宝邻里卡',
      tag: '支付宝生态首选',
      text: alipayText,
    },
    {
      id: 'neighborhood',
      label: '烟火邻里群',
      tag: '小区业主群',
      text: neighborhoodText,
    },
    {
      id: 'flash',
      label: '限时抢购版',
      tag: '高转化催单',
      text: flashText,
    },
    {
      id: 'eco',
      label: '绿色惜食版',
      tag: '环保口碑传播',
      text: ecoText,
    },
  ];
}

function buildTomorrowTip(activeItems: LeftoverItem[], shopName: string): string {
  if (activeItems.length === 0) {
    return '建议记录今日热销时段与余货品类，明日按峰谷微调备货。';
  }
  const topCostItem = [...activeItems].sort(
    (a, b) => b.qty * b.costPrice - a.qty * a.costPrice
  )[0];
  const reduceQty = Math.max(1, Math.round(topCostItem.qty * 0.25));
  return `${shopName}今晚压货成本最高的是「${topCostItem.name}」（余 ${topCostItem.qty}${topCostItem.unit}、压货成本 ¥${round1(
    topCostItem.qty * topCostItem.costPrice
  )}），建议明日备货少做 ${reduceQty}${topCostItem.unit}，或 19:00 前提前拆成半份拼盘。`;
}

function computeBreakevenBags(tiers: BlindBoxTier[], allInventoryCost: number): number {
  if (allInventoryCost <= 0) return 0;
  const bagPrices: number[] = [];
  for (const tier of tiers) {
    for (let i = 0; i < tier.bagCount; i += 1) {
      bagPrices.push(tier.price);
    }
  }
  bagPrices.sort((a, b) => a - b);
  let acc = 0;
  for (let i = 0; i < bagPrices.length; i += 1) {
    acc += bagPrices[i];
    if (acc >= allInventoryCost) {
      return i + 1;
    }
  }
  return bagPrices.length;
}

export function generateSecondWavePlan(
  plan: ClearancePlan,
  stockMap: Record<string, number>
): SecondWavePlan | null {
  const waveTiers: SecondWaveTier[] = [];
  let totalRemaining = 0;
  let newRemainingRevenue = 0;

  for (const tier of plan.tiers) {
    const rem = stockMap[tier.id] ?? tier.bagCount;
    if (rem <= 0) continue;

    // 20:45 second-wave markdown: ~85% of current price, strictly floored at >= maxCost*1.08 + 0.5 packaging buffer
    const floorWithPkg = Math.max(
      round1(tier.maxCostInAnyBag + 0.5),
      round1(tier.maxCostInAnyBag * 1.08)
    );
    const candidateWave = toRetailPrice(tier.price * 0.85, floorWithPkg);
    const canDiscount = candidateWave < tier.price - 0.05 && tier.price > floorWithPkg;
    const newPrice = canDiscount ? Math.max(floorWithPkg, candidateWave) : tier.price;
    const worstProfitAfterPkg = round2(newPrice - tier.maxCostInAnyBag - 0.5);

    waveTiers.push({
      tierId: tier.id,
      title: tier.title,
      remaining: rem,
      oldPrice: tier.price,
      newPrice,
      canDiscount,
      floorCost: tier.maxCostInAnyBag,
      worstProfitAfterPkg,
    });
    totalRemaining += rem;
    newRemainingRevenue = round1(newRemainingRevenue + newPrice * rem);
  }

  if (totalRemaining === 0 || waveTiers.length === 0) return null;

  const lines = waveTiers
    .map((t) =>
      t.canDiscount
        ? `• ${t.title}（仅剩 ${t.remaining} 袋）：¥${t.oldPrice} 降至 ¥${t.newPrice}`
        : `• ${t.title}（仅剩 ${t.remaining} 袋）：已触及保本底价，维持 ¥${t.newPrice}`
    )
    .join('\n');

  const urgentCopy = [
    `⏰【20:45 最后半小时！${plan.shopName} 临闭店二轮追降清仓】`,
    `不想让最后 ${totalRemaining} 袋新鲜好货过夜，已压到保本底价加急出清，${plan.closingTime} 准时打烊：`,
    lines,
    `👉 芝麻信用直接锁袋，到店「碰一下」秒取！`,
  ].join('\n');

  return {
    triggeredAt: '20:45 二轮加速推演',
    remainingBags: totalRemaining,
    newRemainingRevenue,
    tiers: waveTiers,
    urgentCopy,
  };
}

export function applySecondWaveToPlan(
  plan: ClearancePlan,
  stockMap: Record<string, number>,
  secondWave: SecondWavePlan,
  vouchers: Array<{ tierId: string; price: number }> = []
): ClearancePlan {
  const nextTiers = plan.tiers.map((tier) => {
    const wt = secondWave.tiers.find((w) => w.tierId === tier.id);
    if (!wt || !wt.canDiscount) return tier;
    const newPrice = wt.newPrice;
    const profitPerBag = round2(newPrice - tier.avgCostPerBag);
    const worstBagProfit = round2(newPrice - tier.maxCostInAnyBag);
    const marginPercent = newPrice > 0 ? Math.round(((newPrice - tier.avgCostPerBag) / newPrice) * 100) : 0;
    const discountRate =
      tier.originalPrice > 0
        ? Math.max(1, Math.min(9.9, round1((newPrice / tier.originalPrice) * 10)))
        : tier.discountRate;
    return {
      ...tier,
      price: newPrice,
      profitPerBag,
      worstBagProfit,
      marginPercent,
      discountRate,
      hasPackagingWarning: worstBagProfit < 1 && tier.maxCostInAnyBag > 0,
      businessLogic: `【20:45二轮追降】已同步降价至 ¥${newPrice}（仍守住最贵单袋成本 ¥${tier.maxCostInAnyBag}，保底净赚 ¥${worstBagProfit}）。`,
    };
  });

  // Compute exact revenue: actual locked voucher prices + any unrecorded pre-Wave-2 bookings + remaining stock at Wave 2 price
  const totalRevenue = round1(
    nextTiers.reduce((sum, t) => {
      const rem = stockMap[t.id] ?? t.bagCount;
      const bookedCount = Math.max(0, t.bagCount - rem);
      const tierVouchers = vouchers.filter((v) => v.tierId === t.id);
      const recordedSum = tierVouchers.reduce((s, v) => s + v.price, 0);
      const unrecordedCount = Math.max(0, bookedCount - tierVouchers.length);
      const oldPrice = plan.tiers.find((o) => o.id === t.id)?.price ?? t.price;
      return sum + rem * t.price + recordedSum + unrecordedCount * oldPrice;
    }, 0)
  );
  const netOverAllCost = round1(totalRevenue - plan.allInventoryCost);
  const copywriting = buildCopywriting(
    plan.shopName,
    plan.pickupWindow,
    nextTiers,
    plan.totalBags,
    plan.savedFoodKg,
    plan.carbonReducedKg,
    plan.antForestTotalG
  );

  return {
    ...plan,
    tiers: nextTiers,
    totalRevenue,
    netOverAllCost,
    coversAllInventoryCost: totalRevenue >= plan.allInventoryCost,
    breakevenBags: computeBreakevenBags(nextTiers, plan.allInventoryCost),
    copywriting,
    agentDecisions: [
      `20:45 二轮加速已生效：剩余 ${secondWave.remainingBags} 袋已按保本底价下调并同步至邻里抢鲜卡与推广海报。`,
      ...plan.agentDecisions.slice(0, 2),
    ],
  };
}

export function patchPlanPickupWindow(
  plan: ClearancePlan,
  newClosingTime: string
): ClearancePlan {
  const newPickupWindow = `今晚 ${plan.startTime} - ${newClosingTime} 到店自提`;
  const copywriting = buildCopywriting(
    plan.shopName,
    newPickupWindow,
    plan.tiers,
    plan.totalBags,
    plan.savedFoodKg,
    plan.carbonReducedKg,
    plan.antForestTotalG
  );
  return {
    ...plan,
    closingTime: newClosingTime,
    pickupWindow: newPickupWindow,
    copywriting,
  };
}

export function generateLocalPlan(
  shopName: string,
  items: LeftoverItem[],
  strategy: StrategyId,
  closingLabel = '晚 20:00 剩余',
  pickupWindow = '今晚 20:00 - 21:30 到店自提',
  closingTime = '21:30',
  freshnessPromise = '当日余量·品质完好 · 独立封袋 · 建议当晚食用',
  constraints: AgentConstraints = DEFAULT_CONSTRAINTS,
  startTime = '20:00'
): ClearancePlan {
  const safeShopName = shopName.trim() || '社区好味小店';
  const activeItems = items.filter(
    (item) => item.name.trim() !== '' && item.qty > 0 && item.originalPrice > 0
  );

  if (activeItems.length === 0) {
    return {
      id: `plan-${Date.now()}`,
      shopName: safeShopName,
      closingLabel,
      startTime,
      closingTime,
      pickupWindow,
      freshnessPromise,
      strategy,
      constraints,
      engineMode: 'local',
      totalRevenue: 0,
      totalCostCovered: 0,
      allInventoryCost: 0,
      netOverAllCost: 0,
      coversAllInventoryCost: false,
      breakevenBags: 0,
      totalBags: 0,
      totalPackedUnits: 0,
      totalInputUnits: 0,
      clearanceRatePercent: 0,
      savedFoodKg: 0,
      carbonReducedKg: 0,
      antForestTotalG: 0,
      foodSafetyTags: [],
      agentDecisions: [],
      tiers: [],
      copywriting: [],
      tomorrowTip: '请至少保留 1 项数量大于 0 的剩货，即可生成晚八点盲盒方案。',
      generatedAt: new Date().toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
  }

  let allInventoryCost = 0;
  let totalUnits = 0;
  const skuGroups: Array<{ item: LeftoverItem; tokens: UnitToken[]; perishability: number }> = [];

  for (const item of activeItems) {
    const qty = Math.max(1, Math.round(item.qty));
    const orig = Math.max(0.5, Number(item.originalPrice) || 1);
    const cost = Math.max(0, Number(item.costPrice) || 0);
    const weight = estimateItemWeightKg(item);
    const perishability = getPerishabilityScore(item.name);
    allInventoryCost += qty * cost;
    totalUnits += qty;

    const tokens: UnitToken[] = [];
    for (let i = 0; i < qty; i += 1) {
      tokens.push({
        itemId: item.id,
        name: item.name.trim(),
        unit: item.unit.trim() || '份',
        originalPrice: orig,
        costPrice: cost,
        weightKg: weight,
        perishability,
      });
    }
    skuGroups.push({ item, tokens, perishability });
  }
  allInventoryCost = round2(allInventoryCost);

  skuGroups.sort((a, b) => {
    if (constraints.prioritizePerishable && b.perishability !== a.perishability) {
      return b.perishability - a.perishability;
    }
    return b.item.originalPrice - a.item.originalPrice;
  });

  const bagSlots: BagSlot[] = [];
  const hasTwoTiers = totalUnits >= 7;

  if (!hasTwoTiers) {
    const bagCount = totalUnits <= 2 ? 1 : Math.floor(totalUnits / 2);
    const baseCap = Math.floor(totalUnits / bagCount);
    const extra = totalUnits % bagCount;
    for (let i = 0; i < bagCount; i += 1) {
      bagSlots.push({
        tierIndex: 0,
        targetCapacity: baseCap + (i < extra ? 1 : 0),
        units: [],
        origSum: 0,
        costSum: 0,
      });
    }
  } else {
    const tier1Size = totalUnits >= 24 ? 4 : 3;
    let tier1BagsCount = Math.max(2, Math.round((totalUnits * 0.45) / tier1Size));
    // Ensure Tier 2 always gets at least 4 units (2 bags × 2 items) to prevent 1-bag Tier 2 inversion
    while (tier1BagsCount > 1 && totalUnits - tier1BagsCount * tier1Size < 4) {
      tier1BagsCount -= 1;
    }
    const tier1Assigned = Math.min(totalUnits - 4, tier1BagsCount * tier1Size);
    const tier2Units = totalUnits - tier1Assigned;
    const tier2BagsCount = Math.max(
      2,
      Math.min(Math.floor(tier2Units / 2), Math.round(tier2Units / 2.8))
    );

    const t1Base = Math.floor(tier1Assigned / tier1BagsCount);
    const t1Extra = tier1Assigned % tier1BagsCount;
    for (let i = 0; i < tier1BagsCount; i += 1) {
      bagSlots.push({
        tierIndex: 0,
        targetCapacity: t1Base + (i < t1Extra ? 1 : 0),
        units: [],
        origSum: 0,
        costSum: 0,
      });
    }

    const tier2MaxCap = Math.max(2, Math.ceil(tier2Units / tier2BagsCount) + 1);
    for (let i = 0; i < tier2BagsCount; i += 1) {
      bagSlots.push({
        tierIndex: 1,
        targetCapacity: tier2MaxCap,
        units: [],
        origSum: 0,
        costSum: 0,
      });
    }
  }

  let tier1Bags = bagSlots.filter((b) => b.tierIndex === 0);
  let tier2Bags = bagSlots.filter((b) => b.tierIndex === 1);

  const remainingTokens: UnitToken[] = [];

  for (const group of skuGroups) {
    const tokens = [...group.tokens];
    // Only seed Tier 1 when it covers every Tier 1 bag (so rare 1~2 unit perishables stay fair and can fit smaller tier)
    const canSeedTier1 = tokens.length >= tier1Bags.length;

    if (canSeedTier1) {
      const sortedTier1 = [...tier1Bags].sort((a, b) => a.origSum - b.origSum);
      for (const bag of sortedTier1) {
        if (tokens.length === 0) break;
        if (bag.units.length < bag.targetCapacity) {
          const tok = tokens.shift()!;
          bag.units.push(tok);
          bag.origSum += tok.originalPrice;
          bag.costSum += tok.costPrice;
        }
      }
    }
    remainingTokens.push(...tokens);
  }

  remainingTokens.sort((a, b) => b.originalPrice - a.originalPrice);

  for (const tok of remainingTokens) {
    const openTier1 = tier1Bags.filter((b) => b.units.length < b.targetCapacity);
    const openTier2 = tier2Bags.filter((b) => b.units.length < b.targetCapacity);

    let chosen: BagSlot | null = null;
    if (openTier1.length > 0) {
      chosen = chooseBestBagForToken(openTier1, tok, constraints.strictNoRepeat);
    } else if (openTier2.length > 0) {
      const underTwo = openTier2.filter((b) => b.units.length < 2);
      const pool = underTwo.length > 0 ? underTwo : openTier2;
      chosen = chooseBestBagForToken(pool, tok, constraints.strictNoRepeat);
    }

    if (chosen) {
      chosen.units.push(tok);
      chosen.origSum += tok.originalPrice;
      chosen.costSum += tok.costPrice;
    }
  }

  const balanceTierBags = (bags: BagSlot[], fixedCount: boolean) => {
    if (bags.length < 2) return;
    // Compute unavoidable per-bag quota for each SKU inside this tier
    const skuTierCounts = new Map<string, number>();
    for (const bag of bags) {
      for (const u of bag.units) {
        skuTierCounts.set(u.itemId, (skuTierCounts.get(u.itemId) || 0) + 1);
      }
    }
    const maxAllowedForSku = (itemId: string) =>
      Math.max(1, Math.ceil((skuTierCounts.get(itemId) || 1) / bags.length));

    for (let iter = 0; iter < 50; iter += 1) {
      const sorted = [...bags].sort((a, b) => a.origSum - b.origSum);
      const minBag = sorted[0];
      const maxBag = sorted[sorted.length - 1];
      const currentGap = maxBag.origSum - minBag.origSum;
      if (currentGap <= 2) break;

      let improved = false;
      let bestSwap: { i: number; j: number; score: number } | null = null;

      for (let i = 0; i < maxBag.units.length; i += 1) {
        for (let j = 0; j < minBag.units.length; j += 1) {
          const uMax = maxBag.units[i];
          const uMin = minBag.units[j];
          const delta = uMax.originalPrice - uMin.originalPrice;
          if (delta <= 0) continue;

          const minDupCount = minBag.units.filter(
            (u, idx) => idx !== j && u.itemId === uMax.itemId
          ).length;
          const maxDupCount = maxBag.units.filter(
            (u, idx) => idx !== i && u.itemId === uMin.itemId
          ).length;
          if (
            constraints.strictNoRepeat &&
            (minDupCount >= maxAllowedForSku(uMax.itemId) ||
              maxDupCount >= maxAllowedForSku(uMin.itemId))
          ) {
            continue;
          }

          const newGap = Math.abs(maxBag.origSum - delta - (minBag.origSum + delta));
          if (newGap < currentGap - 0.1) {
            const softDupPenalty =
              constraints.strictNoRepeat && (minDupCount > 0 || maxDupCount > 0) ? 0.5 : 0;
            if (!bestSwap || newGap + softDupPenalty < bestSwap.score) {
              bestSwap = { i, j, score: newGap + softDupPenalty };
            }
          }
        }
      }

      if (bestSwap) {
        const uMax = maxBag.units[bestSwap.i];
        const uMin = minBag.units[bestSwap.j];
        maxBag.units[bestSwap.i] = uMin;
        minBag.units[bestSwap.j] = uMax;
        maxBag.origSum = maxBag.origSum - uMax.originalPrice + uMin.originalPrice;
        maxBag.costSum = maxBag.costSum - uMax.costPrice + uMin.costPrice;
        minBag.origSum = minBag.origSum - uMin.originalPrice + uMax.originalPrice;
        minBag.costSum = minBag.costSum - uMin.costPrice + uMax.costPrice;
        improved = true;
      } else if (
        !fixedCount &&
        maxBag.units.length >= 3 &&
        minBag.units.length < minBag.targetCapacity
      ) {
        const avgOrigTier =
          bags.reduce((s, b) => s + b.origSum, 0) / Math.max(1, bags.length);
        const severelySkewed = avgOrigTier > 0 && currentGap / avgOrigTier > 0.28;
        let bestMoveIdx = -1;
        let bestMoveScore = Number.POSITIVE_INFINITY;
        for (let i = 0; i < maxBag.units.length; i += 1) {
          const u = maxBag.units[i];
          const existingInMin = minBag.units.filter((e) => e.itemId === u.itemId).length;
          if (
            constraints.strictNoRepeat &&
            !severelySkewed &&
            existingInMin >= maxAllowedForSku(u.itemId)
          ) {
            continue;
          }
          const newGap = Math.abs(
            maxBag.origSum - u.originalPrice - (minBag.origSum + u.originalPrice)
          );
          if (newGap < currentGap - 0.1) {
            const dupPenalty = constraints.strictNoRepeat ? existingInMin * 3 : 0;
            if (newGap + dupPenalty < bestMoveScore) {
              bestMoveScore = newGap + dupPenalty;
              bestMoveIdx = i;
            }
          }
        }
        if (bestMoveIdx >= 0) {
          const [moved] = maxBag.units.splice(bestMoveIdx, 1);
          minBag.units.push(moved);
          maxBag.origSum -= moved.originalPrice;
          maxBag.costSum -= moved.costPrice;
          minBag.origSum += moved.originalPrice;
          minBag.costSum += moved.costPrice;
          improved = true;
        }
      }

      if (!improved) break;
    }
  };

  balanceTierBags(tier1Bags, true);
  balanceTierBags(tier2Bags, false);

  // Swap bag arrays BEFORE building tier objects if Tier 2 bags ended up higher average value than Tier 1
  if (hasTwoTiers && tier2Bags.length > 0 && tier1Bags.length > 0) {
    const avgOrig1 = tier1Bags.reduce((s, b) => s + b.origSum, 0) / tier1Bags.length;
    const avgOrig2 = tier2Bags.reduce((s, b) => s + b.origSum, 0) / tier2Bags.length;
    if (avgOrig1 < avgOrig2) {
      const tmp = tier1Bags;
      tier1Bags = tier2Bags;
      tier2Bags = tmp;
    }
  }

  const tiers: BlindBoxTier[] = [];

  if (!hasTwoTiers || tier2Bags.length === 0) {
    tiers.push(
      buildTierFromBags(
        'tier-main',
        '晚八点主打袋',
        '邻里精选拯救袋',
        '整批鲜货均衡打包，一袋带走',
        tier1Bags,
        strategy,
        false,
        constraints
      )
    );
  } else {
    const tier1Subtitle =
      strategy === 'profit' ? '高价值主品领衔 · 稳保毛利' : '大份量家庭装 · 必含主品';
    const tier2Subtitle =
      strategy === 'traffic' ? '低门槛尝鲜价 · 吸粉拉复购' : '轻量随手带 · 最快抢光款';

    const t1 = buildTierFromBags(
      'tier-signature',
      '主力招牌袋',
      '晚八点满足大盲盒',
      tier1Subtitle,
      tier1Bags,
      strategy,
      false,
      constraints
    );
    const t2 = buildTierFromBags(
      'tier-starter',
      '轻享引流袋',
      '邻里尝鲜小盲盒',
      tier2Subtitle,
      tier2Bags,
      strategy,
      true,
      constraints
    );
    tiers.push(t1, t2);
  }

  const totalRevenue = round1(
    tiers.reduce((sum, tier) => sum + tier.price * tier.bagCount, 0)
  );
  const totalCostCovered = round1(
    tiers.reduce((sum, tier) => sum + tier.avgCostPerBag * tier.bagCount, 0)
  );
  const netOverAllCost = round1(totalRevenue - allInventoryCost);
  const coversAllInventoryCost = totalRevenue >= allInventoryCost;
  const totalBags = tiers.reduce((sum, tier) => sum + tier.bagCount, 0);
  const breakevenBags = computeBreakevenBags(tiers, allInventoryCost);

  const savedFoodKg = round1(
    bagSlots.flatMap((b) => b.units).reduce((sum, u) => sum + u.weightKg, 0)
  );
  const carbonReducedKg = round1(savedFoodKg * 2.5);
  const antForestTotalG = tiers.reduce(
    (sum, tier) => sum + tier.antForestEnergyG * tier.bagCount,
    0
  );

  const foodSafetyTags = detectFoodSafetyTags(activeItems);

  const urgentItems = skuGroups.filter((g) => g.perishability >= 3).map((g) => g.item.name);
  const primaryTier = tiers[0];
  const worstCostMax = Math.max(...tiers.map((t) => t.maxCostInAnyBag));
  const maxSpreadPct =
    primaryTier.originalPrice > 0
      ? Math.round(
          ((primaryTier.maxOrigInTier - primaryTier.minOrigInTier) / primaryTier.originalPrice) *
            100
        )
      : 0;
  const totalRepeats = tiers.reduce((sum, t) => sum + t.repeatItemCount, 0);

  const costGuardNote =
    allInventoryCost <= 0
      ? '当前成本为 0，已按零售折扣直接生成方案。'
      : strategy === 'profit'
        ? '已按 ≥35% 毛利率锁死售价底线，单袋绝不反亏。'
        : strategy === 'traffic'
          ? '已按 ≥1.1× 成本锁底，兼顾引流低价与零亏损。'
          : breakevenBags > 0 && breakevenBags < totalBags
            ? `已按 ≥1.2× 成本锁底，卖出前 ${breakevenBags} 袋即收回全部货本。`
            : '已按 ≥1.2× 成本锁底，全批清完稳保收回货本。';

  const agentDecisions: string[] = [
    urgentItems.length > 0 && constraints.prioritizePerishable
      ? `临期优先调度：识别「${urgentItems.slice(0, 3).join('、')}」保质期最短，已优先锁入主力袋必含/首批配袋。`
      : `价值均衡调度：按原价梯度将 ${totalUnits} 件余货拆为 ${totalBags} 袋，避免高低档大小倒挂。`,
    `单袋最差成本防线：全组最贵单袋成本 ¥${worstCostMax}，${costGuardNote}`,
    constraints.strictNoRepeat
      ? totalRepeats === 0
        ? `防同品堆积校验：所有盲盒均实现零同品重复，主力档袋间原价极差仅 ${maxSpreadPct}%。`
        : `防同品堆积校验：已尽量打散单品，因部分单品余量较高仅保留 ${totalRepeats} 处同品双拼，主力档极差 ${maxSpreadPct}%。`
      : `弹性组品模式：允许同类多件拼装以最大化出清率（当前 100% 清空 ${totalUnits} 件）。`,
  ];

  const copywriting = buildCopywriting(
    safeShopName,
    pickupWindow,
    tiers,
    totalBags,
    savedFoodKg,
    carbonReducedKg,
    antForestTotalG
  );

  const tomorrowTip = buildTomorrowTip(activeItems, safeShopName);

  return {
    id: `plan-${Date.now()}`,
    shopName: safeShopName,
    closingLabel,
    startTime,
    closingTime,
    pickupWindow,
    freshnessPromise,
    strategy,
    constraints,
    engineMode: 'local',
    totalRevenue,
    totalCostCovered,
    allInventoryCost,
    netOverAllCost,
    coversAllInventoryCost,
    breakevenBags,
    totalBags,
    totalPackedUnits: totalUnits,
    totalInputUnits: totalUnits,
    clearanceRatePercent: 100,
    savedFoodKg,
    carbonReducedKg,
    antForestTotalG,
    foodSafetyTags,
    agentDecisions,
    tiers,
    copywriting,
    tomorrowTip,
    generatedAt: new Date().toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}
