import { NextRequest, NextResponse } from "next/server";
import { getFallbackModelChain } from "@/utils/modelCatalog";

export const runtime = "nodejs";
export const maxDuration = 20;

function cleanGeneratedTitle(raw: string, fallbackPrompt: string): string {
  const cleaned = raw
    .replace(/^["'`#\-\*\s]+|["'`\s\.]+$/g, "")
    .replace(/[\r\n]+/g, " ")
    .trim();
  if (!cleaned || cleaned.length < 3) {
    const trimmed = fallbackPrompt.replace(/\s+/g, " ").trim();
    return trimmed.length > 42 ? `${trimmed.slice(0, 40)}...` : trimmed || "New Chat";
  }
  return cleaned.length > 52 ? `${cleaned.slice(0, 49)}...` : cleaned;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      prompt = "",
      assistantPreview = "",
      model = "qwen/qwen3.8-27b",
      customKeys = {},
    } = body || {};

    if (!prompt && !assistantPreview) {
      return NextResponse.json({ success: true, title: "New Challenge" });
    }

    const namingPrompt = `Generate a concise, clear 3 to 6 word title summarizing this coding/engineering conversation.
Rules:
- Return ONLY the plain title text (no quotes, no emojis, no numbering, no markdown).
- Make it descriptive of the actual topic (e.g. "Binary Search Pointer Trace", "Merge Sort Optimization", "Redis Cache Design").

User message: "${String(prompt).slice(0, 400)}"
Assistant context: "${String(assistantPreview).slice(0, 400)}"`;

    const hasGeminiKey = Boolean((customKeys.gemini || process.env.GEMINI_API_KEY || "").trim().length > 5);
    const hasGroqKey = Boolean((customKeys.groq || process.env.GROQ_API_KEY || "").trim().length > 5);
    const candidates = [model, ...getFallbackModelChain(model, hasGeminiKey, hasGroqKey)];

    for (const candidate of candidates) {
      try {
        if (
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
              max_tokens: 40,
              temperature: 0.3,
              messages: [{ role: "user", content: namingPrompt }],
            }),
            signal: AbortSignal.timeout(6000),
          });
          if (res.ok) {
            const data = await res.json();
            const raw = data?.choices?.[0]?.message?.content || "";
            if (raw.trim()) {
              return NextResponse.json({
                success: true,
                title: cleanGeneratedTitle(raw, prompt),
              });
            }
          }
        } else if (candidate.startsWith("gemini") || candidate.startsWith("gemma")) {
          const geminiKey = customKeys.gemini || process.env.GEMINI_API_KEY;
          if (!geminiKey) continue;
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${candidate}:generateContent?key=${geminiKey}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ parts: [{ text: namingPrompt }] }],
                generationConfig: { maxOutputTokens: 40, temperature: 0.3 },
              }),
              signal: AbortSignal.timeout(6000),
            }
          );
          if (res.ok) {
            const data = await res.json();
            const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
            if (raw.trim()) {
              return NextResponse.json({
                success: true,
                title: cleanGeneratedTitle(raw, prompt),
              });
            }
          }
        }
      } catch {
        // continue fallback chain
      }
    }

    return NextResponse.json({
      success: true,
      title: cleanGeneratedTitle("", prompt),
    });
  } catch {
    return NextResponse.json({ success: true, title: "Coding Session" });
  }
}
