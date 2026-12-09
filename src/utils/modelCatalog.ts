export interface CatalogModelMeta {
  id: string;
  name: string;
  provider: string;
  category:
    | "Frontier"
    | "Reasoning"
    | "Coding"
    | "Speed"
    | "Open Source"
    | "Search"
    | "Local"
    | "Universal"
    | "Image"
    | "Video";
  badge: string;
  contextWindow: string;
  description: string;
  requiredKey: string;
}

export const GEMINI_PINNED_ORDER = [
  "gemini-3.7-flash",
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
] as const;

const GEMINI_SECONDARY_PRIORITY = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-4-hydrogen",
  "gemini-4-carbon",
  "gemini-4-neon",
  "gemini-3-flash-preview",
  "gemini-3.1-pro-preview",
  "gemini-3.1-flash-lite",
  "gemini-3.1-flash-lite-preview",
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
  "gemini-pro-latest",
  "gemma-4-31b-it",
  "gemma-4-26b-a4b-it",
];

function extractVersionScore(id: string): number {
  const matches = id.match(/\d+(?:\.\d+)?/g);
  if (!matches) return 0;
  const primary = parseFloat(matches[0]) || 0;
  const secondary = matches[1] ? parseFloat(matches[1]) / 1000 : 0;
  return primary + secondary;
}

/**
 * Ranks Gemini models with 3.7 Flash, 3.5 Flash, and 3.5 Flash Lite pinned at the top,
 * followed by remaining quota-verified models in capability/version order.
 */
export function sortGeminiModels(ids: string[]): string[] {
  const unique = Array.from(new Set(ids));
  return unique.sort((a, b) => {
    const pinA = GEMINI_PINNED_ORDER.indexOf(a as any);
    const pinB = GEMINI_PINNED_ORDER.indexOf(b as any);
    if (pinA !== -1 && pinB !== -1) return pinA - pinB;
    if (pinA !== -1) return -1;
    if (pinB !== -1) return 1;

    const secA = GEMINI_SECONDARY_PRIORITY.indexOf(a);
    const secB = GEMINI_SECONDARY_PRIORITY.indexOf(b);
    if (secA !== -1 && secB !== -1) return secA - secB;
    if (secA !== -1) return -1;
    if (secB !== -1) return 1;

    const isGemmaA = a.startsWith("gemma");
    const isGemmaB = b.startsWith("gemma");
    if (isGemmaA !== isGemmaB) return isGemmaA ? 1 : -1;

    return extractVersionScore(b) - extractVersionScore(a) || a.localeCompare(b);
  });
}

/**
 * Ranks Groq models with the latest Qwen model 1st, followed by the remaining active models.
 */
export function sortGroqModels(ids: string[]): string[] {
  const unique = Array.from(new Set(ids));
  const groqSecondaryOrder = [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "groq/compound",
    "groq/compound-mini",
    "llama-3.3-70b-versatile",
    "allam-2-7b",
  ];

  return unique.sort((a, b) => {
    const isQwenA = a.toLowerCase().includes("qwen");
    const isQwenB = b.toLowerCase().includes("qwen");
    if (isQwenA && !isQwenB) return -1;
    if (!isQwenA && isQwenB) return 1;
    if (isQwenA && isQwenB) {
      return extractVersionScore(b) - extractVersionScore(a) || a.localeCompare(b);
    }

    const idxA = groqSecondaryOrder.indexOf(a);
    const idxB = groqSecondaryOrder.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;

    return extractVersionScore(b) - extractVersionScore(a) || a.localeCompare(b);
  });
}

const KNOWN_MODEL_META: Record<string, Partial<CatalogModelMeta>> = {
  "gemini-3.7-flash": {
    name: "Gemini 3.7 Flash",
    category: "Reasoning",
    badge: "Hybrid CoT",
    contextWindow: "1M tokens",
    description: "Top-ranked Google Flash model with hybrid chain-of-thought reasoning.",
  },
  "gemini-3.5-flash": {
    name: "Gemini 3.5 Flash",
    category: "Speed",
    badge: "Fast",
    contextWindow: "1M tokens",
    description: "Balanced low-latency Gemini Flash model for real-time problem generation and code.",
  },
  "gemini-3.5-flash-lite": {
    name: "Gemini 3.5 Flash Lite",
    category: "Speed",
    badge: "Ultra Lite",
    contextWindow: "1M tokens",
    description: "Ultra-fast, high-throughput Gemini Flash Lite model for rapid coding tasks.",
  },
  "gemini-3.6-flash": {
    name: "Gemini 3.6 Flash",
    category: "Frontier",
    badge: "Flagship",
    contextWindow: "1M tokens",
    description: "Low-latency frontier reasoning engine with 1M context window.",
  },
  "gemini-3.8-flash": {
    name: "Gemini 3.8 Flash",
    category: "Frontier",
    badge: "Latest Flash",
    contextWindow: "1M tokens",
    description: "Next-generation Gemini Flash reasoning model.",
  },
  "gemini-4-hydrogen": {
    name: "Gemini 4 Hydrogen",
    category: "Frontier",
    badge: "Gemini 4",
    contextWindow: "1M tokens",
    description: "Gemini 4 series high-capability reasoning model.",
  },
  "gemini-flash-latest": {
    name: "Gemini Flash Latest",
    category: "Speed",
    badge: "Latest Alias",
    contextWindow: "1M tokens",
    description: "Alias pointing to the latest stable Gemini Flash model.",
  },
  "gemini-flash-lite-latest": {
    name: "Gemini Flash Lite Latest",
    category: "Speed",
    badge: "Lite Alias",
    contextWindow: "1M tokens",
    description: "Alias pointing to the latest stable Gemini Flash Lite model.",
  },
  "gemma-4-31b-it": {
    name: "Gemma 4 31B",
    category: "Open Source",
    badge: "Open Weights",
    contextWindow: "128k tokens",
    description: "Google DeepMind's 31B open-weights instruction-tuned model.",
  },
  "gemma-4-26b-a4b-it": {
    name: "Gemma 4 26B A4B",
    category: "Open Source",
    badge: "MoE Open",
    contextWindow: "128k tokens",
    description: "Google DeepMind's 26B active-4B Mixture-of-Experts open model.",
  },
  "qwen/qwen3.8-27b": {
    name: "Qwen 3.8 27B",
    category: "Reasoning",
    badge: "Latest Qwen",
    contextWindow: "128k tokens",
    description: "Latest Qwen reasoning and coding model running at ultra-fast speed on Groq LPUs.",
  },
  "openai/gpt-oss-120b": {
    name: "GPT-OSS 120B",
    category: "Frontier",
    badge: "120B LPU",
    contextWindow: "128k tokens",
    description: "Flagship 120B open-weights reasoning model hosted on Groq LPUs.",
  },
  "openai/gpt-oss-20b": {
    name: "GPT-OSS 20B",
    category: "Speed",
    badge: "Fast LPU",
    contextWindow: "128k tokens",
    description: "High-speed 20B open-weights reasoning model on Groq.",
  },
  "allam-2-7b": {
    name: "Allam 2 7B",
    category: "Speed",
    badge: "Multilingual",
    contextWindow: "32k tokens",
    description: "Lightweight multilingual model accelerated on Groq hardware.",
  },
};

function formatHumanModelName(id: string): string {
  const withoutNamespace = id.includes("/") ? id.split("/").pop() || id : id;
  return withoutNamespace
    .split("-")
    .map((part) => {
      if (part === "it") return "";
      if (part === "oss") return "OSS";
      if (part === "gpt") return "GPT";
      if (/^\d+(?:\.\d+)?[a-z]?$/i.test(part)) return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .filter(Boolean)
    .join(" ");
}

export function buildDynamicModelMeta(
  providerKey: "gemini" | "groq",
  modelId: string
): CatalogModelMeta {
  const known = KNOWN_MODEL_META[modelId];
  const provider = providerKey === "gemini" ? "Google" : "Groq";
  const defaultCategory =
    providerKey === "gemini"
      ? modelId.includes("lite")
        ? "Speed"
        : modelId.includes("pro") || modelId.includes("4-")
        ? "Frontier"
        : "Reasoning"
      : modelId.includes("qwen")
      ? "Reasoning"
      : modelId.includes("120b")
      ? "Frontier"
      : "Speed";

  const defaultBadge =
    providerKey === "gemini"
      ? modelId.includes("lite")
        ? "Lite"
        : modelId.includes("preview")
        ? "Preview"
        : "Flash"
      : modelId.includes("qwen")
      ? "Latest Qwen"
      : "Groq LPU";

  return {
    id: modelId,
    name: known?.name || formatHumanModelName(modelId),
    provider,
    category: known?.category || defaultCategory,
    badge: known?.badge || defaultBadge,
    contextWindow: known?.contextWindow || (providerKey === "gemini" ? "1M tokens" : "128k tokens"),
    description:
      known?.description ||
      `${formatHumanModelName(modelId)} verified active on ${provider}.`,
    requiredKey: providerKey,
  };
}

export function isQuotaOrOverloadError(errOrMsg: unknown): { isQuotaError: boolean; isRateLimit: boolean } {
  const msg =
    typeof errOrMsg === "string"
      ? errOrMsg
      : (errOrMsg as any)?.message || String(errOrMsg || "");
  const lower = msg.toLowerCase();
  const isRateLimit =
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("rate-limit");
  const isOverload =
    lower.includes("503") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("try again later");
  return {
    isQuotaError: isRateLimit || isOverload,
    isRateLimit,
  };
}

export function getFallbackModelChain(
  failedModel: string,
  hasGeminiKey: boolean,
  hasGroqKey: boolean
): string[] {
  const chain: string[] = [];
  if (hasGeminiKey) {
    chain.push(
      "gemini-3.5-flash-lite",
      "gemini-3.5-flash",
      "gemini-3.7-flash",
      "gemini-flash-lite-latest",
      "gemini-3.6-flash"
    );
  }
  if (hasGroqKey) {
    chain.push(
      "qwen/qwen3.8-27b",
      "openai/gpt-oss-120b",
      "openai/gpt-oss-20b"
    );
  }
  return Array.from(new Set(chain)).filter((m) => m !== failedModel);
}
