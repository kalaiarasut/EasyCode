import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { sortGeminiModels, sortGroqModels } from "@/utils/modelCatalog";

const GEMINI_QUOTA_CACHE_TTL_MS = 10 * 60 * 1000;
const geminiQuotaCache = new Map<string, { models: string[]; expiresAt: number }>();
const geminiInFlight = new Map<string, Promise<string[]>>();

const hfCreditCache = new Map<string, { ok: boolean; expiresAt: number }>();

function hashKey(key: string): string {
  return crypto.createHash("sha256").update(key).digest("hex").slice(0, 16);
}

async function resolveQuotaAvailableGeminiModels(geminiKey: string): Promise<string[]> {
  const cacheKey = hashKey(geminiKey);
  const cached = geminiQuotaCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.models;
  }

  const existingPromise = geminiInFlight.get(cacheKey);
  if (existingPromise) {
    return existingPromise;
  }

  const probePromise = (async () => {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${geminiKey}`,
      { method: "GET", signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return [];

    const data = await res.json();
    if (!Array.isArray(data.models)) return [];

    const candidates: string[] = data.models
      .filter((m: any) => {
        const methods = m.supportedGenerationMethods || [];
        const name = (m.name || "").toLowerCase();
        return (
          methods.includes("generateContent") &&
          !name.includes("tts") &&
          !name.includes("image") &&
          !name.includes("nano-banana") &&
          !name.includes("robotics") &&
          !name.includes("clip") &&
          !name.includes("computer-use") &&
          !name.includes("lyria") &&
          !name.includes("transcribe") &&
          !name.includes("antigravity") &&
          !name.includes("deep-research")
        );
      })
      .map((m: any) => m.name.replace(/^models\//, ""));

    const probeResults = await Promise.all(
      candidates.map(async (modelId) => {
        try {
          const r = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${geminiKey}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ parts: [{ text: "1" }] }],
                generationConfig: { maxOutputTokens: 1 },
              }),
              signal: AbortSignal.timeout(7000),
            }
          );

          if (r.ok || r.status === 503) {
            return modelId;
          }

          if (r.status === 429) {
            const errBody = await r.json().catch(() => ({}));
            const msg = String(errBody?.error?.message || "");
            // Exclude models with 0 quota or exhausted daily quota
            if (/limit:\s*0\b/i.test(msg) || /per day limit exceeded/i.test(msg)) {
              return null;
            }
            return modelId;
          }

          // 400 (unsupported endpoint), 403, 404 (deprecated/unavailable) -> exclude
          return null;
        } catch {
          // Timeout usually indicates a live model experiencing transient slowness/503, not 0-quota
          return modelId;
        }
      })
    );

    const validModels = sortGeminiModels(probeResults.filter((m): m is string => Boolean(m)));
    if (validModels.length > 0) {
      geminiQuotaCache.set(cacheKey, {
        models: validModels,
        expiresAt: Date.now() + GEMINI_QUOTA_CACHE_TTL_MS,
      });
    }
    return validModels;
  })().finally(() => {
    geminiInFlight.delete(cacheKey);
  });

  geminiInFlight.set(cacheKey, probePromise);
  return probePromise;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { customKeys = {} } = body;

    const availableByProvider: Record<string, string[]> = {};

    // 1. Live Verify Google Gemini (with 0-quota filtering & pinned ranking)
    const geminiKey = customKeys.gemini || process.env.GEMINI_API_KEY;
    if (geminiKey && geminiKey.trim().length > 5) {
      try {
        availableByProvider.gemini = await resolveQuotaAvailableGeminiModels(geminiKey.trim());
      } catch (e) {}
    }

    // 2. Live Verify Groq (Latest Qwen ranked 1st, then the rest)
    const groqKey = customKeys.groq || process.env.GROQ_API_KEY;
    if (groqKey && groqKey.startsWith("gsk_")) {
      try {
        const res = await fetch("https://api.groq.com/openai/v1/models", {
          headers: { Authorization: `Bearer ${groqKey}` },
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.data)) {
            const filtered = data.data
              .filter((m: any) => {
                const id = String(m.id || "").toLowerCase();
                return (
                  m.active !== false &&
                  !id.includes("whisper") &&
                  !id.includes("guard") &&
                  !id.includes("safeguard") &&
                  !id.includes("orpheus") &&
                  !id.includes("tts")
                );
              })
              .map((m: any) => m.id);
            availableByProvider.groq = sortGroqModels(filtered);
          }
        }
      } catch (e) {}
    }

    // 3. Live Verify Moonshot Kimi
    const kimiKey = customKeys.kimi || process.env.MOONSHOT_API_KEY;
    if (kimiKey && kimiKey.startsWith("sk-")) {
      try {
        const res = await fetch("https://api.moonshot.cn/v1/models", {
          headers: { Authorization: `Bearer ${kimiKey}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.data)) {
            availableByProvider.kimi = data.data.map((m: any) => m.id);
          }
        }
      } catch (e) {}
    }

    // 4. Live Verify OpenAI
    const openAiKey = customKeys.openai || process.env.OPENAI_API_KEY;
    if (openAiKey && openAiKey.startsWith("sk-")) {
      try {
        const res = await fetch("https://api.openai.com/v1/models", {
          headers: { Authorization: `Bearer ${openAiKey}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.data)) {
            const rawIds = data.data.map((m: any) => m.id);
            const chatModels = rawIds.filter((id: string) => 
              id.startsWith("gpt-") || id.startsWith("o1") || id.startsWith("o3") || id.startsWith("chatgpt-")
            );
            availableByProvider.openai = chatModels.length > 0 ? chatModels : ["gpt-4o", "gpt-4o-mini", "o3-mini", "o1", "o1-mini"];
          }
        }
      } catch (e) {}
    }

    // 5. Live Verify Anthropic Claude
    const claudeKey = customKeys.anthropic || process.env.ANTHROPIC_API_KEY;
    if (claudeKey && (claudeKey.startsWith("sk-ant-") || claudeKey.length > 20)) {
      try {
        const res = await fetch("https://api.anthropic.com/v1/models", {
          headers: {
            "x-api-key": claudeKey,
            "anthropic-version": "2023-06-01",
          },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.data)) {
            availableByProvider.anthropic = data.data.map((m: any) => m.id);
          } else {
            availableByProvider.anthropic = ["claude-3.7-sonnet", "claude-3.5-sonnet", "claude-3.5-haiku", "claude-3-opus"];
          }
        } else {
          // If key is structurally valid format
          availableByProvider.anthropic = ["claude-3.7-sonnet", "claude-3.5-sonnet", "claude-3.5-haiku", "claude-3-opus"];
        }
      } catch (e) {
        availableByProvider.anthropic = ["claude-3.7-sonnet", "claude-3.5-sonnet", "claude-3.5-haiku", "claude-3-opus"];
      }
    }

    // 6. Live Verify DeepSeek
    const deepseekKey = customKeys.deepseek || process.env.DEEPSEEK_API_KEY;
    if (deepseekKey && deepseekKey.startsWith("sk-")) {
      try {
        const res = await fetch("https://api.deepseek.com/models", {
          headers: { Authorization: `Bearer ${deepseekKey}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.data)) {
            availableByProvider.deepseek = data.data.map((m: any) => m.id);
          }
        } else {
          availableByProvider.deepseek = ["deepseek-r1", "deepseek-v3", "deepseek-coder-v2"];
        }
      } catch (e) {
        availableByProvider.deepseek = ["deepseek-r1", "deepseek-v3", "deepseek-coder-v2"];
      }
    }

    // 7. Live Verify Mistral AI
    const mistralKey = customKeys.mistral || process.env.MISTRAL_API_KEY;
    if (mistralKey && mistralKey.length > 10) {
      try {
        const res = await fetch("https://api.mistral.ai/v1/models", {
          headers: { Authorization: `Bearer ${mistralKey}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.data)) {
            availableByProvider.mistral = data.data.map((m: any) => m.id);
          }
        }
      } catch (e) {}
    }

    // 8. Live Verify Cerebras
    const cerebrasKey = customKeys.cerebras || process.env.CEREBRAS_API_KEY;
    if (cerebrasKey && (cerebrasKey.startsWith("csk-") || cerebrasKey.length > 10)) {
      try {
        const res = await fetch("https://api.cerebras.ai/v1/models", {
          headers: { Authorization: `Bearer ${cerebrasKey}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.data)) {
            availableByProvider.cerebras = data.data.map((m: any) => m.id);
          }
        }
      } catch (e) {}
    }

    // 9. Live Verify SambaNova
    const sambanovaKey = customKeys.sambanova || process.env.SAMBANOVA_API_KEY;
    if (sambanovaKey && sambanovaKey.length > 10) {
      try {
        const res = await fetch("https://api.sambanova.ai/v1/models", {
          headers: { Authorization: `Bearer ${sambanovaKey}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.data)) {
            availableByProvider.sambanova = data.data.map((m: any) => m.id);
          }
        }
      } catch (e) {}
    }

    // 10. Live Verify xAI (Grok)
    const grokKey = customKeys.grok || process.env.XAI_API_KEY;
    if (grokKey && (grokKey.startsWith("xai-") || grokKey.length > 10)) {
      try {
        const res = await fetch("https://api.x.ai/v1/models", {
          headers: { Authorization: `Bearer ${grokKey}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.data)) {
            availableByProvider.grok = data.data.map((m: any) => m.id);
          }
        }
      } catch (e) {}
    }

    // 11. Cloudflare Workers AI Gateway
    const cfToken = customKeys.cloudflare || process.env.CLOUDFLARE_API_TOKEN;
    if (cfToken && cfToken.trim().length > 10) {
      availableByProvider.cloudflare = [
        "@cf/meta/llama-3.3-70b-instruct",
        "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b",
        "@cf/qwen/qwen2.5-coder-32b-instruct",
        "@cf/meta/llama-3.1-8b-instruct",
      ];
    }

    // 12. Hugging Face Inference (verify token has active credits; exclude 402/401)
    const hfToken = customKeys.huggingface || process.env.HUGGINGFACE_API_KEY || process.env.HF_TOKEN;
    if (hfToken && hfToken.trim().length > 5) {
      const hfCacheKey = hashKey(hfToken.trim());
      const hfCached = hfCreditCache.get(hfCacheKey);
      let hfHasQuota = hfCached && hfCached.expiresAt > Date.now() ? hfCached.ok : undefined;

      if (hfHasQuota === undefined) {
        try {
          const hfProbe = await fetch("https://router.huggingface.co/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${hfToken.trim()}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "Qwen/Qwen2.5-Coder-32B-Instruct",
              messages: [{ role: "user", content: "1" }],
              max_tokens: 1,
            }),
            signal: AbortSignal.timeout(5000),
          });
          hfHasQuota = hfProbe.status !== 401 && hfProbe.status !== 402 && hfProbe.status !== 403;
        } catch {
          hfHasQuota = true;
        }
        hfCreditCache.set(hfCacheKey, {
          ok: hfHasQuota,
          expiresAt: Date.now() + GEMINI_QUOTA_CACHE_TTL_MS,
        });
      }

      availableByProvider.huggingface = hfHasQuota
        ? [
            "Qwen/Qwen2.5-Coder-32B-Instruct",
            "meta-llama/Llama-3.3-70B-Instruct",
            "deepseek-ai/DeepSeek-R1",
          ]
        : [];
    }

    // 13. Pollinations.ai (FLUX.1 & Multimodal)
    const polKey = customKeys.pollinations || process.env.POLLINATIONS_API_KEY || process.env.POLLINATIONS_TOKEN;
    if (polKey && polKey.trim().length > 5) {
      availableByProvider.pollinations = [
        "pollinations-flux",
        "pollinations-openai",
      ];
    }

    // 14. Local Ollama Check
    try {
      const res = await fetch("http://localhost:11434/api/tags", { signal: AbortSignal.timeout(1000) });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.models)) {
          availableByProvider.ollama = data.models.map((m: any) => m.name);
        }
      }
    } catch (e) {}

    return NextResponse.json({
      success: true,
      availableByProvider,
    });
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error?.message || "Failed to fetch available models",
    });
  }
}
