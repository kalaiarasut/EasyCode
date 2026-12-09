export async function performWebSearch(query: string): Promise<string> {
  try {
    const cleanQuery = query.replace(/^@\w+\s*/, "").trim();
    if (!cleanQuery) return "";

    const snippets: string[] = [];

    // Run Wikipedia Search + StackExchange Search in parallel (both work reliably without API keys or anti-bot CAPTCHAs)
    const [wikiRes, seRes] = await Promise.allSettled([
      fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQuery)}&format=json&utf8=1&srlimit=3`,
        {
          headers: { "User-Agent": "EasyCodeBot/1.0 (https://easycodehq.vercel.app)" },
          signal: AbortSignal.timeout(4000),
        }
      ).then((r) => (r.ok ? r.json() : null)),
      fetch(
        `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&site=stackoverflow&pagesize=3&q=${encodeURIComponent(cleanQuery)}`,
        {
          headers: { "User-Agent": "EasyCodeBot/1.0 (https://easycodehq.vercel.app)" },
          signal: AbortSignal.timeout(4000),
        }
      ).then((r) => (r.ok ? r.json() : null)),
    ]);

    if (wikiRes.status === "fulfilled" && Array.isArray(wikiRes.value?.query?.search)) {
      const firstTitle = wikiRes.value.query.search[0]?.title;
      for (const item of wikiRes.value.query.search.slice(0, 2)) {
        const cleanSnippet = String(item.snippet || "").replace(/<[^>]+>/g, "").trim();
        if (cleanSnippet) {
          snippets.push(`[Wikipedia: ${item.title}]: ${cleanSnippet}`);
        }
      }
      if (firstTitle) {
        try {
          const sumRes = await fetch(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(firstTitle.replace(/\s+/g, "_"))}`,
            {
              headers: { "User-Agent": "EasyCodeBot/1.0 (https://easycodehq.vercel.app)" },
              signal: AbortSignal.timeout(3000),
            }
          );
          if (sumRes.ok) {
            const sumData = await sumRes.json();
            if (sumData?.extract) {
              snippets.unshift(`[Wikipedia Summary — ${firstTitle}]: ${String(sumData.extract).slice(0, 600)}`);
            }
          }
        } catch {}
      }
    }

    if (seRes.status === "fulfilled" && Array.isArray(seRes.value?.items)) {
      for (const item of seRes.value.items.slice(0, 2)) {
        if (item?.title) {
          snippets.push(`[StackOverflow]: ${item.title} (tags: ${(item.tags || []).join(", ")})`);
        }
      }
    }

    if (snippets.length > 0) {
      return (
        `\n\n--- REAL-TIME WEB SEARCH RESULTS FOR: "${cleanQuery}" ---\n` +
        snippets.slice(0, 5).map((s, i) => `[Source ${i + 1}] ${s}`).join("\n\n") +
        `\n--- END OF SEARCH RESULTS ---\nUse these factual references where helpful (do NOT invent unrequested constraints).\n`
      );
    }
  } catch (e) {
    console.warn("Web search lookup failed, continuing without search context:", e);
  }
  return "";
}
