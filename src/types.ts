export type StrategyId = 'fast' | 'profit' | 'traffic';

export interface StrategyMeta {
  id: StrategyId;
  label: string;
  shortDesc: string;
  ruleTag: string;
}

export interface NlQuickPrompt {
  shortLabel: string;
  fullText: string;
}

export interface AgentConstraints {
  prioritizePerishable: boolean;
  maxLightBagPrice: number | null;
  strictNoRepeat: boolean;
}

export interface LeftoverItem {
  id: string;
  name: string;
  unit: string;
  qty: number;
  originalPrice: number;
  costPrice: number;
  weightKg?: number;
}

export interface ShopPreset {
  id: string;
  emoji: string;
  name: string;
  shortName: string;
  closingLabel: string;
  startTime: string;
  closingTime: string;
  closingTimeText: string;
  pickupWindow: string;
  freshnessPromise: string;
  highlightNote: string;
  items: LeftoverItem[];
}

export interface BoxItemSummary {
  itemId: string;
  name: string;
  unit: string;
  totalUnits: number;
  avgPerBag: number;
  guaranteedCount: number;
  isGuaranteed: boolean;
}

export interface BlindBoxTier {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  price: number;
  originalPrice: number;
  discountRate: number;
  bagCount: number;
  avgCostPerBag: number;
  maxCostInAnyBag: number;
  minOrigInTier: number;
  maxOrigInTier: number;
  minItemsPerBag: number;
  maxItemsPerBag: number;
  itemsPerBagText: string;
  minExtraRandom: number;
  maxExtraRandom: number;
  repeatItemCount: number;
  profitPerBag: number;
  worstBagProfit: number;
  marginPercent: number;
  antForestEnergyG: number;
  hasPriceWarning: boolean;
  priceWarningText?: string;
  autoFix?: {
    label: string;
    kind: 'switch_fast' | 'relax_cap' | 'pack_large';
  };
  hasPackagingWarning?: boolean;
  foodSafetyTags: string[];
  guaranteedItems: BoxItemSummary[];
  randomPool: BoxItemSummary[];
  allItemsSummary: string[];
  businessLogic: string;
}

export type CopyPersonaId = 'alipay' | 'neighborhood' | 'flash' | 'eco';

export interface CopywritingVariant {
  id: CopyPersonaId;
  label: string;
  tag: string;
  text: string;
}

export interface SecondWaveTier {
  tierId: string;
  title: string;
  remaining: number;
  oldPrice: number;
  newPrice: number;
  canDiscount: boolean;
  floorCost: number;
  worstProfitAfterPkg: number;
}

export interface SecondWavePlan {
  triggeredAt: string;
  remainingBags: number;
  newRemainingRevenue: number;
  tiers: SecondWaveTier[];
  urgentCopy: string;
}

export interface ClearancePlan {
  id: string;
  shopName: string;
  closingLabel: string;
  startTime: string;
  closingTime: string;
  pickupWindow: string;
  freshnessPromise: string;
  strategy: StrategyId;
  constraints: AgentConstraints;
  engineMode: 'local' | 'ai';
  totalRevenue: number;
  totalCostCovered: number;
  allInventoryCost: number;
  netOverAllCost: number;
  coversAllInventoryCost: boolean;
  breakevenBags: number;
  totalBags: number;
  totalPackedUnits: number;
  totalInputUnits: number;
  clearanceRatePercent: number;
  savedFoodKg: number;
  carbonReducedKg: number;
  antForestTotalG: number;
  foodSafetyTags: string[];
  agentDecisions: string[];
  tiers: BlindBoxTier[];
  copywriting: CopywritingVariant[];
  tomorrowTip: string;
  generatedAt: string;
}

export interface AiConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface ReservationVoucher {
  id: string;
  tierId: string;
  tierTitle: string;
  price: number;
  originalPrice: number;
  pickupCode: string;
  ecoPoints: number;
  antForestEnergyG: number;
  createdAt: string;
  shopName: string;
  pickupWindow: string;
  verified?: boolean;
  verifiedAt?: string;
}
