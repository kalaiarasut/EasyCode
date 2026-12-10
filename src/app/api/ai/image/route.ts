import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const POLLINATIONS_MODEL_MAP: Record<string, string> = {
  "pollinations-flux": "flux",
  "pollinations-realism": "flux",
  "pollinations-zimage": "zimage",
  "pollinations-flux-klein": "flux-klein",
  "pollinations-flux-pro": "black-forest-labs/flux.1.1-pro",
  "pollinations-flux-schnell": "flux",
  flux: "flux",
  zimage: "zimage",
  "flux-klein": "flux-klein",
};

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const prompt = (searchParams.get("prompt") || "").trim();
    if (!prompt) {
      return NextResponse.json({ success: false, message: "Prompt is required" }, { status: 400 });
    }

    const rawModel = searchParams.get("model") || "pollinations-flux";
    const width = Math.min(2048, Math.max(256, parseInt(searchParams.get("width") || "1024", 10) || 1024));
    const height = Math.min(2048, Math.max(256, parseInt(searchParams.get("height") || "1024", 10) || 1024));
    const rawSeed = parseInt(searchParams.get("seed") || "42", 10) || 42;
    const seed = (Math.abs(rawSeed) % 2147483646) + 1;

    const polKey = process.env.POLLINATIONS_API_KEY || process.env.POLLINATIONS_TOKEN;
    const cfToken = process.env.CLOUDFLARE_API_TOKEN;
    const cfAccountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const hfToken = process.env.HUGGINGFACE_API_KEY || process.env.HF_TOKEN;

    // 1. Cloudflare Workers AI if requested and configured
    if (rawModel.startsWith("cf-") && cfToken && cfAccountId) {
      try {
        const cfRes = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${cfToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ prompt }),
            signal: AbortSignal.timeout(30000),
          }
        );
        if (cfRes.ok) {
          const cfType = cfRes.headers.get("content-type") || "";
          if (cfType.startsWith("image/")) {
            const buf = await cfRes.arrayBuffer();
            return new NextResponse(buf, {
              status: 200,
              headers: {
                "Content-Type": cfType,
                "Cache-Control": "public, max-age=86400",
              },
            });
          }
          const json = await cfRes.json().catch(() => null);
          if (json?.result?.image) {
            const buf = Buffer.from(json.result.image, "base64");
            return new NextResponse(buf, {
              status: 200,
              headers: {
                "Content-Type": "image/jpeg",
                "Cache-Control": "public, max-age=86400",
              },
            });
          }
        }
      } catch {}
    }

    // 2. Hugging Face router if requested and configured (falls back to Pollinations on 402/410)
    if (rawModel.startsWith("hf-") && hfToken) {
      try {
        const hfRes = await fetch(
          "https://router.huggingface.co/fal-ai/fal-ai/flux/schnell",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${hfToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ prompt }),
            signal: AbortSignal.timeout(30000),
          }
        );
        if (hfRes.ok && (hfRes.headers.get("content-type") || "").startsWith("image/")) {
          const buf = await hfRes.arrayBuffer();
          return new NextResponse(buf, {
            status: 200,
            headers: {
              "Content-Type": hfRes.headers.get("content-type") || "image/png",
              "Cache-Control": "public, max-age=86400",
            },
          });
        }
      } catch {}
    }

    // 3. Authenticated Pollinations Gateway (gen.pollinations.ai)
    const polModel = POLLINATIONS_MODEL_MAP[rawModel] || "flux";
    const encodedPrompt = encodeURIComponent(
      rawModel === "pollinations-realism" ? `${prompt}, photorealistic, sharp focus, studio lighting` : prompt
    );

    if (polKey && polKey.trim().length > 5) {
      try {
        const genUrl = `https://gen.pollinations.ai/image/${encodedPrompt}?model=${encodeURIComponent(
          polModel
        )}&width=${width}&height=${height}&seed=${seed}&enhance=true`;
        const genRes = await fetch(genUrl, {
          headers: { Authorization: `Bearer ${polKey.trim()}` },
          signal: AbortSignal.timeout(45000),
        });
        if (genRes.ok && (genRes.headers.get("content-type") || "").startsWith("image/")) {
          const buf = await genRes.arrayBuffer();
          return new NextResponse(buf, {
            status: 200,
            headers: {
              "Content-Type": genRes.headers.get("content-type") || "image/jpeg",
              "Cache-Control": "public, max-age=86400",
            },
          });
        }
      } catch {}
    }

    // 4. Public Pollinations fallback
    const fallbackUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=${width}&height=${height}&seed=${seed}&model=${encodeURIComponent(
      polModel === "zimage" ? "zimage" : "flux"
    )}&nologo=true`;
    const fallbackRes = await fetch(fallbackUrl, { signal: AbortSignal.timeout(45000) });
    if (!fallbackRes.ok) {
      return NextResponse.json(
        { success: false, message: `Image generation failed (${fallbackRes.status})` },
        { status: fallbackRes.status }
      );
    }

    const fallbackBuf = await fallbackRes.arrayBuffer();
    return new NextResponse(fallbackBuf, {
      status: 200,
      headers: {
        "Content-Type": fallbackRes.headers.get("content-type") || "image/jpeg",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Image generation failed" },
      { status: 500 }
    );
  }
}
