import { NextRequest, NextResponse } from "next/server";
import { detectMultiProblemRequest } from "@/utils/problemGeneratorUtils";
import { getFallbackModelChain } from "@/utils/modelCatalog";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      prompt,
      model = "qwen/qwen3.8-27b",
      customKeys = {},
    } = body || {};

    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json({ success: false, message: "Prompt is required" }, { status: 400 });
    }

    const detected = detectMultiProblemRequest(prompt);

    // 1. Single problem request
    if (!detected.isMulti) {
      return NextResponse.json({
        success: true,
        isMulti: false,
        items: [prompt],
      });
    }

    // 2. Dynamic LLM planner for ANY multi-problem request (handles sorting, graphs, DP, trees, SQL, custom lists, etc.)
    const planPrompt = `Split the user's coding problem request into an exact JSON list of individual sub-topics/algorithms to turn into separate coding problems.
User Request: "${prompt}"
Rules:
- Preserve the user's exact requested topics and order if they named specific items (do NOT drop any item and do NOT invent unrelated ones).
- If they gave a category or count (e.g. "3 graph problems" or "all sorting algorithms"), pick ${detected.countHint} distinct representative topics (max 6).
- Keep each item short and clear (2-5 words), e.g. "Bubble Sort", "Topological Sort", "Dynamic Programming: Knapsack".
Return ONLY valid JSON: { "items": ["Topic 1", "Topic 2", ...] }`;

    const hasGeminiKey = Boolean((customKeys.gemini || process.env.GEMINI_API_KEY || "").trim().length > 5);
    const hasGroqKey = Boolean((customKeys.groq || process.env.GROQ_API_KEY || "").trim().length > 5);
    const candidates = [model, ...getFallbackModelChain(model, hasGeminiKey, hasGroqKey)];

    for (const candidate of candidates) {
      try {
        if (candidate.startsWith("gemini") || candidate.startsWith("gemma")) {
          const geminiKey = customKeys.gemini || process.env.GEMINI_API_KEY;
          if (!geminiKey) continue;
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${candidate}:generateContent?key=${geminiKey}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ contents: [{ parts: [{ text: planPrompt }] }] }),
            }
          );
          if (res.ok) {
            const data = await res.json();
            const text = (data?.candidates?.[0]?.content?.parts?.[0]?.text || "")
              .replace(/```json\n?/g, "")
              .replace(/```\n?/g, "")
              .trim();
            const parsed = JSON.parse(text);
            if (Array.isArray(parsed?.items) && parsed.items.length > 0) {
              return NextResponse.json({
                success: true,
                isMulti: parsed.items.length > 1,
                items: parsed.items.slice(0, 6).map(String),
              });
            }
          }
        } else if (
          candidate.startsWith("groq") ||
          candidate.startsWith("qwen/") ||
          candidate.startsWith("openai/gpt-oss") ||
          candidate.startsWith("allam-")
        ) {
          const groqKey = customKeys.groq || process.env.GROQ_API_KEY;
          if (!groqKey) continue;
          const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${groqKey}`,
            },
            body: JSON.stringify({
              model: candidate,
              max_tokens: 400,
              messages: [{ role: "user", content: planPrompt }],
              response_format: { type: "json_object" },
            }),
          });
          if (res.ok) {
            const data = await res.json();
            const parsed = JSON.parse(data?.choices?.[0]?.message?.content || "{}");
            if (Array.isArray(parsed?.items) && parsed.items.length > 0) {
              return NextResponse.json({
                success: true,
                isMulti: parsed.items.length > 1,
                items: parsed.items.slice(0, 6).map(String),
              });
            }
          }
        }
      } catch (e) {
        // try next fallback candidate
      }
    }

    // Fallback if planner LLM calls failed: use matchedTopics when available or numbered focus prompts
    const fallbackItems =
      detected.matchedTopics.length >= 2
        ? detected.matchedTopics
        : Array.from(
            { length: Math.min(5, Math.max(2, detected.countHint)) },
            (_, idx) => `${prompt} (Problem ${idx + 1})`
          );
    return NextResponse.json({
      success: true,
      isMulti: true,
      items: fallbackItems,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to plan problems" },
      { status: 500 }
    );
  }
}
