import { DEFAULT_CONSTRAINTS } from '../data/presets';
import { detectFoodSafetyTags } from '../engine/localPlanner';
import { BlindBoxTier, ClearancePlan } from '../types';

// Ultra-compact positional array format keeps QR code matrix crisp & easy to scan
type CompactTierTuple = [
  string, // title
  string, // badge
  number, // price
  number, // originalPrice
  number, // discountRate
  number, // bagCount
  Array<[string, number, string]>, // guaranteed [name, qty, unit]
  string[], // random names
  number, // antForestEnergyG
  number, // minItems
  number, // maxItems
  number, // minOrig
  number // maxOrig
];

interface CompactSharePayload {
  s: string; // shopName
  st: string; // startTime
  ct: string; // closingTime
  t: CompactTierTuple[];
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeSharePlan(plan: ClearancePlan, maxRandomNames = 5): string {
  const compact: CompactSharePayload = {
    s: plan.shopName.slice(0, 18),
    st: plan.startTime,
    ct: plan.closingTime,
    t: plan.tiers.slice(0, 2).map((tier) => [
      tier.title.slice(0, 14),
      tier.badge,
      tier.price,
      tier.originalPrice,
      tier.discountRate,
      tier.bagCount,
      tier.guaranteedItems.map((gi) => [gi.name.slice(0, 10), gi.guaranteedCount, gi.unit]),
      tier.randomPool.slice(0, maxRandomNames).map((rp) => rp.name.slice(0, 10)),
      tier.antForestEnergyG,
      tier.minItemsPerBag,
      tier.maxItemsPerBag,
      tier.minOrigInTier,
      tier.maxOrigInTier,
    ]),
  };
  return toBase64Url(JSON.stringify(compact));
}

export function buildShareUrl(plan: ClearancePlan): string {
  const baseOrigin =
    typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://abao.alipay.com/wanbadian-manghe/';

  for (const limit of [5, 3, 1, 0]) {
    const encoded = encodeSharePlan(plan, limit);
    const candidate = `${baseOrigin}#share=${encoded}`;
    if (candidate.length <= 1100 || limit === 0) {
      return candidate;
    }
  }
  return `${baseOrigin}#share=${encodeSharePlan(plan, 0)}`;
}

export function decodeSharePlan(hashStr: string): ClearancePlan | null {
  try {
    const clean = hashStr.replace(/^#/, '');
    if (!clean.startsWith('share=')) return null;
    const raw = clean.slice('share='.length);
    if (!raw) return null;
    const parsed = JSON.parse(fromBase64Url(raw)) as CompactSharePayload;
    if (!parsed || !parsed.s || !Array.isArray(parsed.t) || parsed.t.length === 0) {
      return null;
    }

    const tiers: BlindBoxTier[] = parsed.t.map((ct, tierIdx) => {
      const [title, badge, price, orig, discount, bagCount, gList, rList, energy, minI, maxI, minO, maxO] = ct;
      const guaranteedItems = gList.map(([name, cnt, unit], idx) => ({
        itemId: `sh-g-${tierIdx}-${idx}`,
        name,
        unit,
        totalUnits: cnt * bagCount,
        avgPerBag: cnt,
        guaranteedCount: cnt,
        isGuaranteed: true,
      }));
      const randomPool = rList.map((name, idx) => ({
        itemId: `sh-r-${tierIdx}-${idx}`,
        name,
        unit: '份',
        totalUnits: bagCount,
        avgPerBag: 1,
        guaranteedCount: 0,
        isGuaranteed: false,
      }));
      const gSum = guaranteedItems.reduce((sum, g) => sum + g.guaranteedCount, 0);
      const foodSafetyTags = detectFoodSafetyTags([
        ...guaranteedItems.map((i) => ({ name: i.name })),
        ...randomPool.map((i) => ({ name: i.name })),
      ]);

      return {
        id: tierIdx === 0 ? 'tier-signature' : 'tier-starter',
        badge,
        title,
        subtitle: '扫码直达实时盲盒卡',
        price,
        originalPrice: orig,
        discountRate: discount,
        bagCount,
        avgCostPerBag: 0,
        maxCostInAnyBag: 0,
        minOrigInTier: minO,
        maxOrigInTier: maxO,
        minItemsPerBag: minI,
        maxItemsPerBag: maxI,
        itemsPerBagText: minI === maxI ? `每袋共 ${minI} 件` : `每袋 ${minI}~${maxI} 件`,
        minExtraRandom: Math.max(0, minI - gSum),
        maxExtraRandom: Math.max(0, maxI - gSum),
        repeatItemCount: 0,
        profitPerBag: 0,
        worstBagProfit: 0,
        marginPercent: 0,
        antForestEnergyG: energy,
        hasPriceWarning: false,
        foodSafetyTags,
        guaranteedItems,
        randomPool,
        allItemsSummary: [],
        businessLogic: '',
      };
    });

    const totalBags = tiers.reduce((s, t) => s + t.bagCount, 0);
    const totalRevenue = Math.round(tiers.reduce((s, t) => s + t.price * t.bagCount, 0) * 10) / 10;

    return {
      id: `shared-${Date.now()}`,
      shopName: parsed.s,
      closingLabel: `晚 ${parsed.st} 剩余`,
      startTime: parsed.st,
      closingTime: parsed.ct,
      pickupWindow: `今晚 ${parsed.st} - ${parsed.ct} 到店自提`,
      freshnessPromise: '当日余量·品质完好 · 独立封袋 · 建议当晚食用',
      strategy: 'fast',
      constraints: DEFAULT_CONSTRAINTS,
      engineMode: 'local',
      totalRevenue,
      totalCostCovered: 0,
      allInventoryCost: 0,
      netOverAllCost: 0,
      coversAllInventoryCost: true,
      breakevenBags: 0,
      totalBags,
      totalPackedUnits: 0,
      totalInputUnits: 0,
      clearanceRatePercent: 100,
      savedFoodKg: 0,
      carbonReducedKg: 0,
      antForestTotalG: tiers.reduce((s, t) => s + t.antForestEnergyG * t.bagCount, 0),
      foodSafetyTags: tiers[0]?.foodSafetyTags || [],
      agentDecisions: [],
      tiers,
      copywriting: [],
      tomorrowTip: '',
      generatedAt: '扫码直达',
    };
  } catch {
    return null;
  }
}
