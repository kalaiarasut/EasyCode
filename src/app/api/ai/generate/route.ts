import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { getToken } from "next-auth/jwt";
import { supabase } from "@/lib/supabaseClient";
import { getFallbackModelChain } from "@/utils/modelCatalog";
import { buildProblemGenerationPrompt, normalizeProblemSuite } from "@/utils/problemGeneratorUtils";
import { performWebSearch } from "@/utils/webSearch";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

async function resolveWorkingGeminiModel(
  apiKey: string,
  preferredModel: string
): Promise<{ modelName: string; availableModels: string[]; error?: string }> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`,
      { method: "GET" }
    );
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const msg = errData?.error?.message || `Google API error (Status ${res.status}): ${res.statusText}`;
      return { modelName: "", availableModels: [], error: msg };
    }

    const data = await res.json();
    const models: any[] = data.models || [];
    const supported = models
      .filter((m: any) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m: any) => m.name.replace(/^models\//, ""));

    if (supported.length === 0) {
      return {
        modelName: "",
        availableModels: [],
        error: "Your Google API key has no models enabled for generateContent. Please ensure 'Generative Language API' is enabled on your project in Google Cloud / Google AI Studio.",
      };
    }

    if (supported.includes(preferredModel)) {
      return { modelName: preferredModel, availableModels: supported };
    }

    const cleanPreferred = preferredModel.replace("-exp", "").replace("-latest", "").replace("-001", "").replace("-002", "");
    const match = supported.find((m) => m.includes(cleanPreferred) || cleanPreferred.includes(m));
    if (match) {
      return { modelName: match, availableModels: supported };
    }

    const priorityList = [
      "gemini-3.7-flash",
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
      "gemini-3.6-flash",
      "gemini-4-hydrogen",
      "gemini-flash-latest",
      "gemini-flash-lite-latest",
    ];

    for (const p of priorityList) {
      if (supported.includes(p)) {
        return { modelName: p, availableModels: supported };
      }
    }

    return { modelName: supported[0], availableModels: supported };
  } catch (e: any) {
    return { modelName: preferredModel, availableModels: [], error: e?.message || String(e) };
  }
}

export async function POST(req: NextRequest) {
    try {
        const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET }).catch(() => null);
        const tokenUserId = (token as any)?._id || (token as any)?.id || null;

        const body = await req.json();
        const {
            prompt,
            difficulty = "Medium",
            topic = "Algorithms",
            focus = "Generate Problem",
            model = "qwen/qwen3.8-27b",
            customInstructions = "",
            customKeys = {},
            memories = [],
            singleOnly = false,
            targetAlgorithm = "",
            onlineSearch = false,
            userId = null
        } = body;
        const effectiveUserId = tokenUserId || userId || null;

        if (!prompt || typeof prompt !== "string") {
            return NextResponse.json({
                success: false,
                message: "Prompt is required"
            }, { status: 400 });
        }

        // Combine system context with user's instructions and memories
        const memoryContext = Array.isArray(memories) && memories.length > 0
            ? `\nUser Learning Context & Background:\n` + memories.map((m: any) => `- [${m.category || 'Context'}]: ${m.content}`).join('\n')
            : "";

        let webSearchContext = "";
        if (onlineSearch) {
            webSearchContext = await performWebSearch(targetAlgorithm || prompt);
        }

        const { systemPrompt } = buildProblemGenerationPrompt({
            prompt,
            difficulty,
            topic,
            focus,
            model,
            customInstructions,
            memoryContext,
            webSearchContext,
            singleOnly,
            targetAlgorithm,
        });

        let generatedProblem = null;

        // 1. Moonshot AI (Kimi)
        if (model.startsWith("kimi") || model.startsWith("moonshot")) {
            const apiKey = customKeys.kimi || process.env.KIMI_API_KEY;
            if (apiKey) {
                try {
                    let targetModel = "moonshot-v1-8k";
                    if (model.includes("32k")) targetModel = "moonshot-v1-32k";
                    else if (model.includes("128k")) targetModel = "moonshot-v1-128k";
                    else if (model.includes("latest")) targetModel = "moonshot-v1-auto";

                    const res = await fetch("https://api.moonshot.cn/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: targetModel,
                            max_tokens: 8192,
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("Moonshot Kimi error:", err);
                }
            }
        }

        // 2. Google Gemini Provider Family
        else if (model.startsWith("gemini")) {
            const apiKey = customKeys.gemini || process.env.GEMINI_API_KEY;
            if (apiKey && !apiKey.startsWith("your_") && apiKey.length > 5) {
                try {
                    const { modelName: activeGeminiModel, error: geminiResolveErr } = await resolveWorkingGeminiModel(apiKey, model);
                    if (activeGeminiModel) {
                        const ai = new GoogleGenAI({ apiKey });
                        try {
                            const response = await ai.models.generateContent({
                                model: activeGeminiModel,
                                contents: systemPrompt
                            });
                            const text = response.text || "";
                            const cleanJson = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
                            if (cleanJson) {
                                generatedProblem = JSON.parse(cleanJson);
                            }
                        } catch (sdkErr) {
                            // Direct REST fallback
                            const restRes = await fetch(
                                `https://generativelanguage.googleapis.com/v1beta/models/${activeGeminiModel}:generateContent?key=${apiKey}`,
                                {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                        contents: [{ parts: [{ text: systemPrompt }] }],
                                    }),
                                }
                            );
                            if (restRes.ok) {
                                const data = await restRes.json();
                                const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
                                const cleanJson = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
                                if (cleanJson) {
                                    generatedProblem = JSON.parse(cleanJson);
                                }
                            }
                        }
                    }
                } catch (err) {
                    console.warn("Gemini execution error:", err);
                }
            }
        }

        // 3. Anthropic Claude Provider Family
        else if (model.startsWith("claude")) {
            const apiKey = customKeys.anthropic || process.env.ANTHROPIC_API_KEY;
            if (apiKey && apiKey.startsWith("sk-ant-")) {
                try {
                    let targetModel = "claude-3-5-sonnet-20241022";
                    if (model.includes("3.7")) targetModel = "claude-3-7-sonnet-20250219";
                    else if (model.includes("haiku")) targetModel = "claude-3-5-haiku-20241022";
                    else if (model.includes("opus")) targetModel = "claude-3-opus-20240229";

                    const res = await fetch("https://api.anthropic.com/v1/messages", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "x-api-key": apiKey,
                            "anthropic-version": "2023-06-01"
                        },
                        body: JSON.stringify({
                            model: targetModel,
                            max_tokens: 6000,
                            messages: [{ role: "user", content: systemPrompt }]
                        })
                    });
                    const data = await res.json();
                    const text = data.content?.[0]?.text || "";
                    const cleanJson = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
                    generatedProblem = JSON.parse(cleanJson);
                } catch (err) {
                    console.warn("Anthropic API error:", err);
                }
            }
        }

        // 4. OpenAI Provider Family (GPT-4o, o1, o3-mini)
        else if (model.startsWith("gpt") || model.startsWith("o1") || model.startsWith("o3")) {
            const apiKey = customKeys.openai || process.env.OPENAI_API_KEY;
            if (apiKey) {
                try {
                    const res = await fetch("https://api.openai.com/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: model === "o1" ? "o1" : model === "o3-mini" ? "o3-mini" : model === "o1-mini" ? "o1-mini" : model === "gpt-4o-mini" ? "gpt-4o-mini" : "gpt-4o",
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("OpenAI API error:", err);
                }
            }
        }

        // 5. DeepSeek Provider Family (R1, V3, Coder)
        else if (model.startsWith("deepseek")) {
            const apiKey = customKeys.deepseek || process.env.DEEPSEEK_API_KEY;
            if (apiKey) {
                try {
                    const res = await fetch("https://api.deepseek.com/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: model.includes("r1") ? "deepseek-reasoner" : "deepseek-chat",
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("DeepSeek API error:", err);
                }
            }
        }

        // 6. Groq LPU Provider Family
        else if (
            model.startsWith("groq") ||
            model.startsWith("qwen/") ||
            model.startsWith("openai/gpt-oss") ||
            model.startsWith("allam-")
        ) {
            const apiKey = customKeys.groq || process.env.GROQ_API_KEY;
            if (apiKey) {
                try {
                    const targetModel =
                        model.startsWith("qwen/") ||
                        model.startsWith("openai/gpt-oss") ||
                        model.startsWith("allam-") ||
                        model.startsWith("groq/")
                            ? model
                            : "qwen/qwen3.8-27b";

                    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: targetModel,
                            max_tokens: 8192,
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("Groq API error:", err);
                }
            }
        }

        // 7. Alibaba Cloud (Qwen) DashScope
        else if (model.startsWith("qwen") || model.startsWith("qwq")) {
            const apiKey = customKeys.qwen || process.env.DASHSCOPE_API_KEY;
            if (apiKey) {
                try {
                    let targetModel = "qwen-2.5-coder-32b-instruct";
                    if (model.includes("qwq")) targetModel = "qwq-32b-preview";
                    else if (model.includes("72b")) targetModel = "qwen-2.5-72b-instruct";

                    const res = await fetch("https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: targetModel,
                            max_tokens: 8192,
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("Alibaba DashScope Qwen error:", err);
                }
            }
        }

        // 8. Cerebras Systems
        else if (model.startsWith("cerebras")) {
            const apiKey = customKeys.cerebras || process.env.CEREBRAS_API_KEY;
            if (apiKey) {
                try {
                    const targetModel = model.includes("r1") ? "deepseek-r1-distill-llama-70b" : "llama-3.3-70b";
                    const res = await fetch("https://api.cerebras.ai/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: targetModel,
                            max_tokens: 8192,
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("Cerebras API error:", err);
                }
            }
        }

        // 9. SambaNova Systems
        else if (model.startsWith("sambanova")) {
            const apiKey = customKeys.sambanova || process.env.SAMBANOVA_API_KEY;
            if (apiKey) {
                try {
                    const targetModel = model.includes("r1") ? "DeepSeek-R1" : "Meta-Llama-3.3-70B-Instruct";
                    const res = await fetch("https://api.sambanova.ai/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: targetModel,
                            max_tokens: 8192,
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("SambaNova API error:", err);
                }
            }
        }

        // 10. Zhipu AI (GLM)
        else if (model.startsWith("glm") || model.startsWith("codegeex") || model.startsWith("zhipu")) {
            const apiKey = customKeys.zhipu || process.env.ZHIPU_API_KEY;
            if (apiKey) {
                try {
                    const targetModel = model.includes("codegeex") ? "codegeex-4" : "glm-4-plus";
                    const res = await fetch("https://open.bigmodel.cn/api/paas/v4/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: targetModel,
                            max_tokens: 8192,
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("Zhipu AI GLM error:", err);
                }
            }
        }

        // 11. 01.AI (Yi)
        else if (model.startsWith("yi")) {
            const apiKey = customKeys.yi || process.env.YI_API_KEY;
            if (apiKey) {
                try {
                    const targetModel = model.includes("lightning") ? "yi-lightning" : "yi-large";
                    const res = await fetch("https://api.lingyiwanwu.com/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: targetModel,
                            max_tokens: 8192,
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("01.AI Yi error:", err);
                }
            }
        }

        // 12. SiliconFlow
        else if (model.startsWith("siliconflow")) {
            const apiKey = customKeys.siliconflow || process.env.SILICONFLOW_API_KEY;
            if (apiKey) {
                try {
                    const targetModel = model.includes("r1") ? "deepseek-ai/DeepSeek-R1" : "Qwen/Qwen2.5-Coder-32B-Instruct";
                    const res = await fetch("https://api.siliconflow.cn/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: targetModel,
                            max_tokens: 8192,
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("SiliconFlow error:", err);
                }
            }
        }

        // 13. Mistral AI
        else if (model.startsWith("codestral") || model.startsWith("mistral") || model.startsWith("pixtral")) {
            const apiKey = customKeys.mistral || process.env.MISTRAL_API_KEY;
            if (apiKey) {
                try {
                    const targetModel = model.includes("codestral") ? "codestral-latest" : "mistral-large-latest";
                    const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: targetModel,
                            max_tokens: 8192,
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("Mistral API error:", err);
                }
            }
        }

        // 14. xAI (Grok)
        else if (model.startsWith("grok")) {
            const apiKey = customKeys.grok || process.env.XAI_API_KEY;
            if (apiKey) {
                try {
                    const res = await fetch("https://api.x.ai/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: "grok-2-latest",
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("xAI Grok error:", err);
                }
            }
        }

        // 15. Together AI
        else if (model.startsWith("together")) {
            const apiKey = customKeys.together || process.env.TOGETHER_API_KEY;
            if (apiKey) {
                try {
                    const targetModel = model.includes("r1") ? "deepseek-ai/DeepSeek-R1" : "meta-llama/Llama-3.3-70B-Instruct-Turbo";
                    const res = await fetch("https://api.together.xyz/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: targetModel,
                            max_tokens: 8192,
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("Together AI error:", err);
                }
            }
        }

        // 16. Fireworks AI
        else if (model.startsWith("fireworks")) {
            const apiKey = customKeys.fireworks || process.env.FIREWORKS_API_KEY;
            if (apiKey) {
                try {
                    const targetModel = model.includes("r1") ? "accounts/fireworks/models/deepseek-r1" : "accounts/fireworks/models/llama-v3p3-70b-instruct";
                    const res = await fetch("https://api.fireworks.ai/inference/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: targetModel,
                            max_tokens: 8192,
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("Fireworks AI error:", err);
                }
            }
        }

        // 17. Perplexity AI
        else if (model.startsWith("sonar") || model.startsWith("perplexity")) {
            const apiKey = customKeys.perplexity || process.env.PERPLEXITY_API_KEY;
            if (apiKey) {
                try {
                    const res = await fetch("https://api.perplexity.ai/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: "sonar-reasoning-pro",
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("Perplexity AI error:", err);
                }
            }
        }

        // 18. OpenRouter Universal Gateway (300+ Models)
        else if (model.startsWith("openrouter")) {
            const apiKey = customKeys.openrouter || process.env.OPENROUTER_API_KEY;
            if (apiKey) {
                try {
                    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`,
                            "HTTP-Referer": "http://localhost:3000",
                            "X-Title": "Qode"
                        },
                        body: JSON.stringify({
                            model: "auto",
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("OpenRouter API error:", err);
                }
            }
        }

        // 19. Local Ollama Endpoint
        else if (model.startsWith("ollama")) {
            const endpoint = customKeys.ollamaUrl || "http://localhost:11434";
            try {
                const res = await fetch(`${endpoint}/api/generate`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        model: "qwen2.5-coder:latest",
                        prompt: systemPrompt,
                        format: "json",
                        stream: false
                    })
                });
                const data = await res.json();
                if (data.response) {
                    generatedProblem = JSON.parse(data.response);
                }
            } catch (err) {
                console.warn("Local Ollama endpoint error:", err);
            }
        }

        // 20. Cloudflare Workers AI Gateway
        else if (model.startsWith("@cf/") || model.startsWith("cloudflare")) {
            const cfToken = customKeys.cloudflare || process.env.CLOUDFLARE_API_TOKEN;
            const cfAccountId = customKeys.cloudflareAccountId || process.env.CLOUDFLARE_ACCOUNT_ID;
            if (cfToken && cfAccountId) {
                try {
                    const targetModel = model.startsWith("@cf/") ? model : "@cf/meta/llama-3.3-70b-instruct";
                    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/ai/v1/chat/completions`, {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${cfToken}`
                        },
                        body: JSON.stringify({
                            model: targetModel,
                            max_tokens: 8192,
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("Cloudflare Workers AI error:", err);
                }
            }
        }

        // 21. Hugging Face Inference
        else if (model.startsWith("Qwen/") || model.startsWith("meta-llama/") || model.startsWith("deepseek-ai/")) {
            const apiKey = customKeys.huggingface || process.env.HUGGINGFACE_API_KEY || process.env.HF_TOKEN;
            if (apiKey) {
                try {
                    const res = await fetch("https://router.huggingface.co/hf-inference/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`
                        },
                        body: JSON.stringify({
                            model: model,
                            messages: [{ role: "user", content: systemPrompt }],
                            response_format: { type: "json_object" }
                        })
                    });
                    const data = await res.json();
                    if (data.choices?.[0]?.message?.content) {
                        generatedProblem = JSON.parse(data.choices[0].message.content);
                    }
                } catch (err) {
                    console.warn("Hugging Face error:", err);
                }
            }
        }

        // 22. Pollinations.ai Gateway
        else if (model.startsWith("pollinations")) {
            try {
                const res = await fetch("https://text.pollinations.ai/openai/chat/completions", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        model: "openai",
                        messages: [{ role: "user", content: systemPrompt }],
                        response_format: { type: "json_object" }
                    })
                });
                const data = await res.json();
                if (data.choices?.[0]?.message?.content) {
                    generatedProblem = JSON.parse(data.choices[0].message.content);
                }
            } catch (err) {
                console.warn("Pollinations AI error:", err);
            }
        }

        // 23. Custom OpenAI-Compatible Base URL
        else if (customKeys.customBaseUrl) {
            try {
                const endpoint = `${customKeys.customBaseUrl.replace(/\/$/, '')}/chat/completions`;
                const headers: Record<string, string> = { "Content-Type": "application/json" };
                if (customKeys.customApiKey) {
                    headers["Authorization"] = `Bearer ${customKeys.customApiKey}`;
                }
                const res = await fetch(endpoint, {
                    method: "POST",
                    headers,
                    body: JSON.stringify({
                        model: customKeys.customModelName || model,
                        messages: [{ role: "user", content: systemPrompt }],
                        response_format: { type: "json_object" }
                    })
                });
                const data = await res.json();
                if (data.choices?.[0]?.message?.content) {
                    generatedProblem = JSON.parse(data.choices[0].message.content);
                }
            } catch (err) {
                console.warn("Custom endpoint error:", err);
            }
        }

        // Automatic fallback if primary model hit quota/rate-limit or failed to return valid JSON
        let actualModelUsed = model;
        if (!generatedProblem) {
            const hasGeminiKey = Boolean((customKeys.gemini || process.env.GEMINI_API_KEY || "").trim().length > 5);
            const hasGroqKey = Boolean((customKeys.groq || process.env.GROQ_API_KEY || "").trim().length > 5);
            const fallbacks = getFallbackModelChain(model, hasGeminiKey, hasGroqKey);

            for (const fbModel of fallbacks) {
                if (generatedProblem) break;
                try {
                    if (fbModel.startsWith("gemini") || fbModel.startsWith("gemma")) {
                        const geminiKey = customKeys.gemini || process.env.GEMINI_API_KEY;
                        if (geminiKey) {
                            const restRes = await fetch(
                                `https://generativelanguage.googleapis.com/v1beta/models/${fbModel}:generateContent?key=${geminiKey}`,
                                {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                        contents: [{ parts: [{ text: systemPrompt }] }],
                                    }),
                                }
                            );
                            if (restRes.ok) {
                                const data = await restRes.json();
                                const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
                                const cleanJson = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
                                if (cleanJson) {
                                    generatedProblem = JSON.parse(cleanJson);
                                    actualModelUsed = fbModel;
                                }
                            }
                        }
                    } else if (
                        fbModel.startsWith("groq") ||
                        fbModel.startsWith("qwen/") ||
                        fbModel.startsWith("openai/gpt-oss") ||
                        fbModel.startsWith("allam-")
                    ) {
                        const groqKey = customKeys.groq || process.env.GROQ_API_KEY;
                        if (groqKey) {
                            const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                                method: "POST",
                                headers: {
                                    "Content-Type": "application/json",
                                    "Authorization": `Bearer ${groqKey}`
                                },
                                body: JSON.stringify({
                                    model: fbModel,
                                    max_tokens: 8192,
                                    messages: [{ role: "user", content: systemPrompt }],
                                    response_format: { type: "json_object" }
                                })
                            });
                            if (res.ok) {
                                const data = await res.json();
                                if (data.choices?.[0]?.message?.content) {
                                    generatedProblem = JSON.parse(data.choices[0].message.content);
                                    actualModelUsed = fbModel;
                                }
                            }
                        }
                    }
                } catch (fbErr) {
                    console.warn(`Fallback ${fbModel} failed:`, fbErr);
                }
            }
        }

        const normalizedProblems = normalizeProblemSuite(generatedProblem, difficulty, topic);
        if (normalizedProblems.length === 0) {
            return NextResponse.json({
                success: false,
                message: `No active API key configured or quota exhausted for model "${model}". Please try another model or add your API key in Settings.`
            }, { status: 400 });
        }

        // Save generated problem(s) to Supabase and attach their created IDs
        let enrichedProblems = normalizedProblems;
        try {
            const { data: insertedRows } = await supabase
                .from('problems')
                .insert(
                    normalizedProblems.map((prob) => ({
                        title: prob.title,
                        level: prob.level,
                        description: prob.description,
                        examples: prob.examples,
                        constraints: prob.constraints,
                        test_cases: prob.testCases,
                        code_templates: prob.starterCode,
                        topics: prob.topics,
                        companies: prob.companies || ["Google", "Meta", "Amazon", "Apple"],
                        created_by: effectiveUserId,
                    }))
                )
                .select('id, title, created_at');

            if (Array.isArray(insertedRows) && insertedRows.length > 0) {
                enrichedProblems = normalizedProblems.map((prob, idx) => {
                    const row = insertedRows[idx];
                    return row?.id ? { ...prob, _id: row.id, id: row.id } : prob;
                });
            }
        } catch (dbErr) {
            console.warn("Supabase record persistence notice:", dbErr);
        }

        const primaryProblem = enrichedProblems[0];

        return NextResponse.json({
            success: true,
            problem: primaryProblem,
            problems: enrichedProblems,
            modelUsed: actualModelUsed,
            fallbackFrom: actualModelUsed !== model ? model : undefined,
        }, { status: 200 });

    } catch (error: any) {
        console.error("AI Generation error:", error);
        return NextResponse.json({
            success: false,
            message: error.message || "Failed to generate problem"
        }, { status: 500 });
    }
}
