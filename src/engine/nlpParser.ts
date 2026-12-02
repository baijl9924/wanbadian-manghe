import { AgentConstraints, LeftoverItem, StrategyId } from '../types';

interface SkuDictEntry {
  aliases: string[];
  canonical: string;
  unit: string;
  originalPrice: number;
  costPrice: number;
  weightKg: number;
  category: 'bakery' | 'fruit' | 'braised';
}

const SKU_DICTIONARY: SkuDictEntry[] = [
  { aliases: ['全麦吐司', '吐司'], canonical: '全麦吐司', unit: '条', originalPrice: 18, costPrice: 6, weightKg: 0.35, category: 'bakery' },
  { aliases: ['法式牛角包', '牛角包', '可颂'], canonical: '法式牛角包', unit: '个', originalPrice: 12, costPrice: 3.5, weightKg: 0.12, category: 'bakery' },
  { aliases: ['红豆麻薯', '麻薯'], canonical: '红豆麻薯', unit: '个', originalPrice: 10, costPrice: 3, weightKg: 0.1, category: 'bakery' },
  { aliases: ['当日鲜奶', '鲜奶', '牛奶'], canonical: '当日鲜奶', unit: '瓶', originalPrice: 15, costPrice: 8, weightKg: 0.25, category: 'bakery' },
  { aliases: ['现切什锦果盒', '什锦果盒', '果盒', '果切'], canonical: '现切什锦果盒', unit: '盒', originalPrice: 22, costPrice: 9, weightKg: 0.35, category: 'fruit' },
  { aliases: ['熟透香蕉', '香蕉'], canonical: '熟透香蕉', unit: '串', originalPrice: 12, costPrice: 5, weightKg: 0.45, category: 'fruit' },
  { aliases: ['奶油草莓', '草莓'], canonical: '奶油草莓', unit: '盒', originalPrice: 28, costPrice: 14, weightKg: 0.25, category: 'fruit' },
  { aliases: ['鲜榨橙汁', '橙汁', '果汁'], canonical: '鲜榨橙汁', unit: '杯', originalPrice: 16, costPrice: 5, weightKg: 0.35, category: 'fruit' },
  { aliases: ['甜辣鸭脖', '鸭脖'], canonical: '甜辣鸭脖', unit: '份', originalPrice: 24, costPrice: 10, weightKg: 0.22, category: 'braised' },
  { aliases: ['五香素鸡', '素鸡'], canonical: '五香素鸡', unit: '份', originalPrice: 10, costPrice: 3, weightKg: 0.2, category: 'braised' },
  { aliases: ['卤毛豆', '毛豆'], canonical: '卤毛豆', unit: '份', originalPrice: 12, costPrice: 3.5, weightKg: 0.22, category: 'braised' },
  { aliases: ['手撕鸡', '扒鸡', '烤鸡'], canonical: '手撕鸡', unit: '份', originalPrice: 32, costPrice: 15, weightKg: 0.35, category: 'braised' },
  { aliases: ['蛋挞'], canonical: '葡式蛋挞', unit: '个', originalPrice: 8, costPrice: 2.5, weightKg: 0.08, category: 'bakery' },
  { aliases: ['欧包', '贝果'], canonical: '杂粮欧包', unit: '个', originalPrice: 16, costPrice: 5.5, weightKg: 0.22, category: 'bakery' },
  { aliases: ['酸奶'], canonical: '手工酸奶', unit: '杯', originalPrice: 14, costPrice: 5, weightKg: 0.2, category: 'bakery' },
  { aliases: ['鸭翅', '鸭掌', '鸡爪'], canonical: '秘制卤鸡爪', unit: '份', originalPrice: 18, costPrice: 7.5, weightKg: 0.22, category: 'braised' },
  { aliases: ['海带', '藕片', '豆干'], canonical: '香卤素拼', unit: '份', originalPrice: 10, costPrice: 3, weightKg: 0.2, category: 'braised' },
];

const CN_DIGIT: Record<string, number> = {
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

function parseQtyToken(token: string): number {
  const clean = token.trim();
  if (/^\d+$/.test(clean)) return Math.max(1, Math.min(99, Number(clean)));
  if (clean in CN_DIGIT) return CN_DIGIT[clean];
  if (clean === '十') return 10;
  if (clean.startsWith('十') && clean.length === 2 && clean[1] in CN_DIGIT) {
    return 10 + CN_DIGIT[clean[1]];
  }
  if (clean.endsWith('十') && clean.length === 2 && clean[0] in CN_DIGIT) {
    return CN_DIGIT[clean[0]] * 10;
  }
  if (clean.length === 3 && clean[1] === '十' && clean[0] in CN_DIGIT && clean[2] in CN_DIGIT) {
    return CN_DIGIT[clean[0]] * 10 + CN_DIGIT[clean[2]];
  }
  return 2;
}

const QTY_TOKEN_PATTERN = '(?:[0-9]{1,2}|[一二两三四五六七八九]?十[一二两三四五六七八九]?|[一二两三四五六七八九])';
const UNIT_PATTERN = '(?:条|个|瓶|盒|串|杯|份|袋|包)';

export interface NlpParseResult {
  items: LeftoverItem[];
  strategy: StrategyId | null;
  closingTime: string | null;
  constraints: Partial<AgentConstraints>;
  inferredPresetId: 'bakery' | 'fruit' | 'braised' | null;
  inferredShopName: string | null;
  summaryMessage: string;
}

export function parseNaturalLanguageRequest(input: string): NlpParseResult {
  const text = input.trim();
  const foundMap = new Map<string, { item: LeftoverItem; explicit: boolean; category: 'bakery' | 'fruit' | 'braised' }>();
  const chars = text.split('');

  const maskRange = (start: number, length: number) => {
    for (let i = start; i < start + length && i < chars.length; i += 1) {
      chars[i] = ' ';
    }
  };

  for (const entry of SKU_DICTIONARY) {
    const aliasPattern = entry.aliases.join('|');
    const regex = new RegExp(
      `(?:(${QTY_TOKEN_PATTERN})\\s*${UNIT_PATTERN}?)?\\s*(${aliasPattern})`,
      'g'
    );
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const qtyRaw = match[1];
      let explicit = Boolean(qtyRaw);
      let qty = qtyRaw ? parseQtyToken(qtyRaw) : 3;
      let matchEnd = match.index + match[0].length;

      if (!qtyRaw) {
        const after = text.slice(matchEnd, matchEnd + 8);
        const suffixMatch = after.match(new RegExp(`^\\s*(${QTY_TOKEN_PATTERN})\\s*${UNIT_PATTERN}`));
        if (suffixMatch) {
          qty = parseQtyToken(suffixMatch[1]);
          explicit = true;
          matchEnd += suffixMatch[0].length;
        }
      }

      maskRange(match.index, matchEnd - match.index);

      const prev = foundMap.get(entry.canonical);
      if (!prev || (!prev.explicit && explicit)) {
        foundMap.set(entry.canonical, {
          explicit,
          category: entry.category,
          item: {
            id: prev?.item.id || `nlp-${Date.now()}-${foundMap.size}`,
            name: entry.canonical,
            unit: entry.unit,
            qty,
            originalPrice: entry.originalPrice,
            costPrice: entry.costPrice,
            weightKg: entry.weightKg,
          },
        });
      }
    }
  }

  // Mask out price/time phrases before scanning for unknown generic food items
  const maskedText = chars
    .join('')
    .replace(/\d{1,2}[:：]\d{2}/g, ' ')
    .replace(/(?:21点半|21点45|9点半|九点半|9点45|9点|九点|10点|十点)/g, ' ')
    .replace(/(?:别超|不超过|以内|以下|封顶|控价)\s*\d+\s*(?:元|块)?|\d+\s*(?:元|块)\s*(?:以内|以下|封顶)/g, ' ');

  const genericRegex = new RegExp(
    `(${QTY_TOKEN_PATTERN})\\s*(条|个|瓶|盒|串|杯|份)\\s*([\\u4e00-\\u9fa5]{2,6})`,
    'g'
  );
  let gMatch: RegExpExecArray | null;
  while ((gMatch = genericRegex.exec(maskedText)) !== null) {
    const qty = parseQtyToken(gMatch[1]);
    const unit = gMatch[2];
    const name = gMatch[3]
      .replace(/^(?:还有|以及|剩余?)+/, '')
      .replace(/(?:快过期了?|快坏了?|了|和|跟|以及)+$/, '')
      .trim();
    if (name.length >= 2 && !foundMap.has(name)) {
      foundMap.set(name, {
        explicit: true,
        category: 'bakery',
        item: {
          id: `nlp-g-${Date.now()}-${foundMap.size}`,
          name,
          unit,
          qty,
          originalPrice: 15,
          costPrice: 6,
        },
      });
    }
  }

  // Detect strategy intent (including weather/crowd cues)
  let strategy: StrategyId | null = null;
  if (/微利|赚|毛利|利润|高价/.test(text)) {
    strategy = 'profit';
  } else if (/拉新|引流|低价|爆款|复购|便宜|下雨|雨天|冷清|没人/.test(text)) {
    strategy = 'traffic';
  } else if (/保本|速清|清完|别剩|亏本/.test(text)) {
    strategy = 'fast';
  }

  // Detect closing time: check half-hour / quarter first, and avoid matching "9点15/20" as 21:00
  let closingTime: string | null = null;
  if (/21[:：]?30|9点半|九点半/.test(text)) {
    closingTime = '21:30';
  } else if (/21[:：]?45|9点45|九点四十五/.test(text)) {
    closingTime = '21:45';
  } else if (/21[:：]?00|(?:9|九)点(?:整|00?)?(?!\d|十|一|二|三|四|五|半)/.test(text)) {
    closingTime = '21:00';
  } else if (/22[:：]?00|(?:10|十)点(?:整|00?)?(?!\d|十|一|二|三|四|五|半)/.test(text)) {
    closingTime = '22:00';
  }

  // Detect Agent constraints
  const constraints: Partial<AgentConstraints> = {};
  if (/快过期|临期|鲜奶|鲜榨|易腐|先清/.test(text)) {
    constraints.prioritizePerishable = true;
  }
  if (/不重复|别重复|别超\s*1\s*(?:条|个|盒|份)|分开/.test(text)) {
    constraints.strictNoRepeat = true;
  }

  // Support both "不超过15元" and "15元以内 / 15块封顶", while strictly ignoring "别超10件"
  const capAfter = text.match(/(?:别超|不超过|封顶|控价|≤|<=)\s*(\d{1,3})\s*(?:元|块)/);
  const capBefore = text.match(/(\d{1,3})\s*(?:元|块)\s*(?:以内|以下|封顶|左右)/);
  const capRaw = capAfter?.[1] || capBefore?.[1];
  if (capRaw) {
    const cap = Number(capRaw);
    if (cap >= 5 && cap <= 99) {
      constraints.maxLightBagPrice = cap;
    }
  }

  const entries = Array.from(foundMap.values());
  const items = entries.map((e) => e.item);

  // Infer shop category if items clearly belong to one
  let inferredPresetId: 'bakery' | 'fruit' | 'braised' | null = null;
  let inferredShopName: string | null = null;
  if (entries.length > 0) {
    const counts = { bakery: 0, fruit: 0, braised: 0 };
    entries.forEach((e) => {
      counts[e.category] += 1;
    });
    if (counts.fruit > counts.bakery && counts.fruit >= counts.braised) {
      inferredPresetId = 'fruit';
      inferredShopName = '小区鲜果切铺';
    } else if (counts.braised > counts.bakery && counts.braised > counts.fruit) {
      inferredPresetId = 'braised';
      inferredShopName = '街边卤味熟食店';
    } else if (counts.bakery > 0) {
      inferredPresetId = 'bakery';
      inferredShopName = '手工烘焙面包房';
    }
  }

  const parts: string[] = [];
  if (items.length > 0) {
    parts.push(`识别 ${items.length} 类剩货`);
  }
  if (strategy) {
    const labelMap: Record<StrategyId, string> = {
      fast: '保本速清',
      profit: '稳赚微利',
      traffic: '爆款拉新',
    };
    parts.push(`策略「${labelMap[strategy]}」`);
  }
  if (closingTime) {
    parts.push(`截单 ${closingTime}`);
  }
  if (constraints.maxLightBagPrice) {
    parts.push(`小袋控价≤¥${constraints.maxLightBagPrice}`);
  }
  if (constraints.strictNoRepeat) {
    parts.push('防同品堆积');
  }

  return {
    items,
    strategy,
    closingTime,
    constraints,
    inferredPresetId,
    inferredShopName,
    summaryMessage:
      parts.length > 0
        ? `阿宝已解析并重算：${parts.join(' · ')}`
        : '未识别到明确指令，请试试“4条吐司、3瓶鲜奶，9点半保本清完”',
  };
}
