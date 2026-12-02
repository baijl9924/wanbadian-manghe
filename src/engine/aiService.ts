import { AiConfig, ClearancePlan, LeftoverItem } from '../types';

const STORAGE_KEY = 'wbd_ai_config_v1';

export interface ServerProxyInfo {
  configured: boolean;
  provider: string;
  model: string;
}

export const AI_PROVIDER_PRESETS = [
  {
    label: 'OpenCode Go',
    baseUrl: 'https://opencode.ai/inference/go/openai/v1',
    model: 'minimax-m3.1-flash',
  },
  {
    label: '通义千问 (百炼)',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-vl-plus',
  },
  {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
];

let cachedSessionId: string | null = null;

function getClientSessionId(): string {
  if (!cachedSessionId) {
    const rand = Math.random().toString(36).slice(2, 10);
    cachedSessionId = `ses_wbd_${Date.now().toString(36)}_${rand}`;
  }
  return cachedSessionId;
}

export async function detectServerAiProxy(): Promise<ServerProxyInfo | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch('./api/ai/status', {
      method: 'GET',
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<ServerProxyInfo>;
    if (data && data.configured === true && data.model) {
      return {
        configured: true,
        provider: data.provider || 'Hosted AI Proxy',
        model: data.model,
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export function getDefaultAiConfig(): AiConfig {
  const envBase = (import.meta.env.VITE_AI_BASE_URL as string | undefined) || '';
  const envKey = (import.meta.env.VITE_AI_API_KEY as string | undefined) || '';
  const envModel = (import.meta.env.VITE_AI_MODEL as string | undefined) || 'qwen-vl-plus';

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AiConfig>;
      return {
        baseUrl:
          parsed.baseUrl ||
          envBase ||
          'https://dashscope.aliyuncs.com/compatible-mode/v1',
        apiKey: parsed.apiKey ?? envKey,
        model: parsed.model || envModel,
      };
    }
  } catch {
    // Ignore storage read errors
  }

  return {
    baseUrl: envBase || 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKey: envKey,
    model: envModel,
  };
}

export function saveAiConfig(config: AiConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage write errors
  }
}

export function clearAiConfig(): AiConfig {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage remove errors
  }
  return getDefaultAiConfig();
}

export function isAiConfigured(config: AiConfig): boolean {
  return Boolean(config.apiKey.trim() && config.baseUrl.trim());
}

function normalizeEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) return trimmed;
  return `${trimmed}/chat/completions`;
}

function extractJsonBlock(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const arrMatch = text.match(/\[[\s\S]*\]/);
  const objMatch = text.match(/\{[\s\S]*\}/);
  if (objMatch && (!arrMatch || objMatch.index! < arrMatch.index!)) {
    return objMatch[0];
  }
  if (arrMatch) return arrMatch[0];
  return text.trim();
}

export async function recognizeShelfImage(
  imageDataUrl: string,
  config: AiConfig,
  useServerProxy = false
): Promise<LeftoverItem[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 25000);
  const proxyActive = useServerProxy && !isAiConfigured(config);
  const endpoint = proxyActive
    ? './api/ai/chat/completions'
    : normalizeEndpoint(config.baseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (proxyActive) {
    headers['x-opencode-session'] = getClientSessionId();
  } else {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
    if (config.baseUrl.includes('opencode.ai')) {
      headers['x-opencode-session'] = getClientSessionId();
    }
  }
  const modelName = proxyActive
    ? 'minimax-m3.1-flash'
    : config.model.trim() || 'qwen-vl-plus';

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers,
      body: JSON.stringify({
        model: modelName,
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content:
              '你是社区生鲜/烘焙/熟食店的AI盘货助手。请识别照片中架子上的临期或当日剩余商品，估算其常见市面原价和进货/制作成本，只返回纯JSON数组，格式为：[{"name":"商品名","unit":"个/条/盒/份/杯","qty":数量整数,"originalPrice":原价数字,"costPrice":成本数字}]。不要输出其他解释文字。',
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: '请盘点这张晚间货架图中的剩余商品名称、大概数量、原价与估算成本（人民币元）。',
              },
              {
                type: 'image_url',
                image_url: { url: imageDataUrl },
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`识图接口返回 ${response.status}`);
    }

    const data = await response.json();
    const content: string = data?.choices?.[0]?.message?.content || '';
    const jsonStr = extractJsonBlock(content);
    const parsed = JSON.parse(jsonStr);
    const list: unknown[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.items)
        ? parsed.items
        : [];

    const items: LeftoverItem[] = list
      .map((raw, idx): LeftoverItem | null => {
        if (!raw || typeof raw !== 'object') return null;
        const r = raw as Record<string, unknown>;
        const name = String(r.name || '').trim();
        if (!name) return null;
        const qty = Math.max(1, Math.round(Number(r.qty) || 1));
        const originalPrice = Math.max(1, Number(r.originalPrice) || 12);
        const costPrice = Math.max(0.5, Number(r.costPrice) || Math.round(originalPrice * 0.4));
        return {
          id: `vision-${Date.now()}-${idx}`,
          name,
          unit: String(r.unit || '份').trim() || '份',
          qty,
          originalPrice,
          costPrice,
        };
      })
      .filter((x): x is LeftoverItem => x !== null);

    if (items.length === 0) {
      throw new Error('未能从图片中解析出有效商品清单');
    }
    return items;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function enhancePlanWithAI(
  localPlan: ClearancePlan,
  items: LeftoverItem[],
  config: AiConfig,
  useServerProxy = false
): Promise<{ plan: ClearancePlan; fallbackReason?: string }> {
  if ((!useServerProxy && !isAiConfigured(config)) || localPlan.tiers.length === 0) {
    return { plan: localPlan };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 22000);
  const proxyActive = useServerProxy && !isAiConfigured(config);
  const endpoint = proxyActive
    ? './api/ai/chat/completions'
    : normalizeEndpoint(config.baseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (proxyActive) {
    headers['x-opencode-session'] = getClientSessionId();
  } else {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
    if (config.baseUrl.includes('opencode.ai')) {
      headers['x-opencode-session'] = getClientSessionId();
    }
  }
  const modelName = proxyActive
    ? 'minimax-m3.1-flash'
    : config.model.trim() || 'qwen-vl-plus';

  try {
    const promptPayload = {
      shopName: localPlan.shopName,
      strategy: localPlan.strategy,
      pickupWindow: localPlan.pickupWindow,
      constraints: localPlan.constraints,
      totalBags: localPlan.totalBags,
      savedFoodKg: localPlan.savedFoodKg,
      carbonReducedKg: localPlan.carbonReducedKg,
      inventory: items.map((i) => ({
        name: i.name,
        qty: i.qty,
        unit: i.unit,
        originalPrice: i.originalPrice,
        costPrice: i.costPrice,
      })),
      tiers: localPlan.tiers.map((t) => ({
        id: t.id,
        title: t.title,
        price: t.price,
        maxCostInAnyBag: t.maxCostInAnyBag,
        originalPrice: t.originalPrice,
        discountRate: t.discountRate,
        bagCount: t.bagCount,
        marginPercent: t.marginPercent,
        items: t.allItemsSummary,
      })),
    };

    const response = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers,
      body: JSON.stringify({
        model: modelName,
        temperature: 0.5,
        messages: [
          {
            role: 'system',
            content:
              '你是支付宝阿宝生态的社区小店清仓运营 Agent。严格守住不亏本底线（不可降低各档定价到成本线以下），请基于库存与约束：1) 为每档盲盒起更有烟火气的名字并写商业搭配逻辑；2) 优化 4 套文案（alipay/neighborhood/flash/eco，其中群文案必须保留 "1. ___" 接龙格式）；3) 给出 2 条结合食材特性的推理洞察（agentDecisions）与 1 句明日备货复盘。返回纯JSON：{"tiers":[{"id":"...","title":"...","businessLogic":"..."}],"agentDecisions":["...","..."],"copywriting":{"alipay":"...","neighborhood":"...","flash":"...","eco":"..."},"tomorrowTip":"..."}',
          },
          {
            role: 'user',
            content: JSON.stringify(promptPayload),
          },
        ],
      }),
    });

    if (!response.ok) {
      return {
        plan: localPlan,
        fallbackReason: `云端 AI 返回 ${response.status}，已使用本地保本精算`,
      };
    }

    const data = await response.json();
    const content: string = data?.choices?.[0]?.message?.content || '';
    const parsed = JSON.parse(extractJsonBlock(content)) as {
      tiers?: Array<{ id?: string; title?: string; businessLogic?: string }>;
      agentDecisions?: string[];
      copywriting?: Partial<Record<'alipay' | 'neighborhood' | 'flash' | 'eco', string>>;
      tomorrowTip?: string;
    };

    const nextTiers = localPlan.tiers.map((tier, idx) => {
      const match = parsed.tiers?.find((t) => t.id === tier.id) || parsed.tiers?.[idx];
      if (!match) return tier;
      return {
        ...tier,
        title: match.title?.trim() || tier.title,
        businessLogic: match.businessLogic?.trim() || tier.businessLogic,
      };
    });

    const nextCopy = localPlan.copywriting.map((variant) => {
      const updated = parsed.copywriting?.[variant.id];
      if (!updated || typeof updated !== 'string' || updated.trim().length < 20) {
        return variant;
      }
      return {
        ...variant,
        text: updated.trim(),
      };
    });

    const aiDecisions = Array.isArray(parsed.agentDecisions)
      ? parsed.agentDecisions.filter((s) => typeof s === 'string' && s.trim().length > 6).slice(0, 3)
      : [];

    return {
      plan: {
        ...localPlan,
        engineMode: 'ai',
        tiers: nextTiers,
        agentDecisions: aiDecisions.length > 0 ? aiDecisions : localPlan.agentDecisions,
        copywriting: nextCopy,
        tomorrowTip: parsed.tomorrowTip?.trim() || localPlan.tomorrowTip,
      },
    };
  } catch {
    return {
      plan: localPlan,
      fallbackReason: 'AI 接口请求超时或格式异常，已无缝切回本地保本精算',
    };
  } finally {
    window.clearTimeout(timer);
  }
}
