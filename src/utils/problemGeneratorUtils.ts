import { GeneratedProblem, GeneratedStarterCode } from "@/types/generatedProblem";

const ALGORITHM_NAMES = [
  "bubble sort",
  "insertion sort",
  "selection sort",
  "merge sort",
  "quick sort",
  "quicksort",
  "heap sort",
  "heapsort",
  "counting sort",
  "radix sort",
  "bucket sort",
  "shell sort",
  "tim sort",
  "topological sort",
  "binary search",
  "linear search",
  "bfs",
  "dfs",
  "dijkstra",
  "bellman-ford",
  "floyd-warshall",
  "kruskal",
  "prim",
  "union find",
  "sliding window",
  "two pointers",
  "dynamic programming",
  "backtracking",
  "trie",
  "segment tree",
  "fenwick tree",
  "monotonic stack",
  "kadane",
];

/**
 * Detects whether a prompt is requesting multiple problems (e.g. a suite of sorting algorithms).
 */
export function detectMultiProblemRequest(prompt: string): {
  isMulti: boolean;
  countHint: number;
  matchedTopics: string[];
} {
  const lower = (prompt || "").toLowerCase();

  // Check named sorting/algorithm items mentioned together, ordered by appearance in prompt
  const sortingKeywords = ["bubble", "insertion", "merge", "selection", "quick", "heap", "counting", "radix", "bucket", "shell"];
  const matchedSorting = sortingKeywords
    .map((kw) => {
      const m = new RegExp(`\\b${kw}\\b`, "i").exec(lower);
      return m ? { kw, index: m.index } : null;
    })
    .filter((x): x is { kw: string; index: number } => Boolean(x))
    .sort((a, b) => a.index - b.index)
    .map((x) => x.kw);

  const matchedAlg = ALGORITHM_NAMES
    .map((alg) => {
      const idx = lower.indexOf(alg);
      return idx >= 0 ? { alg, index: idx } : null;
    })
    .filter((x): x is { alg: string; index: number } => Boolean(x))
    .sort((a, b) => a.index - b.index)
    .map((x) => x.alg);

  const combinedMatches = Array.from(
    new Set([
      ...matchedSorting.map((s) => `${s.charAt(0).toUpperCase() + s.slice(1)} Sort`),
      ...matchedAlg.map((a) => a.replace(/\b\w/g, (c) => c.toUpperCase())),
    ])
  );

  // Look for explicit counts like "3 problems", "5 sorting problems", "all 5"
  const numMatch = lower.match(/\b(\d+)\s+(?:different\s+)?(?:coding\s+|dsa\s+|leetcode\s+|algorithm(?:ic)?\s+)?(?:problems?|challenges?|questions?|exercises?)\b/);
  const explicitCount = numMatch ? Math.min(10, Math.max(2, parseInt(numMatch[1], 10))) : 0;

  const hasPluralKeyword =
    /\b(problems|challenges|questions|exercises|suite|set of)\b/.test(lower) ||
    (/\b(?:generate|create|build|make)\s+(?:me\s+)?all\b/i.test(lower) && !/\b(a|one|single)\s+(problem|challenge|question)\b/.test(lower)) ||
    /\bmultiple\b/.test(lower);

  // Also check if existing structured prompt has multiple problem sections (e.g. copied from chat suite)
  const headingMatches = prompt.match(/(?:^|\n)(?:#{1,3}\s+|\d+\.\s+|[A-Z][a-z]+ Sort:)/gm) || [];
  const hasMultipleExistingProblems =
    (prompt.includes("Problem Statement") && headingMatches.length >= 2) ||
    matchedSorting.length >= 2;

  if (hasPluralKeyword || explicitCount >= 2 || hasMultipleExistingProblems || combinedMatches.length >= 2) {
    return {
      isMulti: true,
      countHint: explicitCount >= 2 ? explicitCount : Math.max(combinedMatches.length, 3),
      matchedTopics: combinedMatches,
    };
  }

  return { isMulti: false, countHint: 1, matchedTopics: combinedMatches };
}

function hasImplementationBody(body: string): boolean {
  const meaningfulLines = body
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("//") && !l.startsWith("/*") && !l.startsWith("*"));

  if (meaningfulLines.length === 0) return false;

  // Allow trivial stub return/pass of at most 1 line
  if (
    meaningfulLines.length === 1 &&
    /^(pass|return(\s+(0|false|true|None|null|undefined|\[\]|\{\}|""|''|new\s+[^;]+))?;?)$/.test(meaningfulLines[0])
  ) {
    return false;
  }

  // Anything with loops, conditionals, helper defs, mutations, sorting, or multiple statements is implementation
  return true;
}

export function sanitizePythonStarter(code?: string): string {
  const fallback = "class Solution:\n    def solve(self, nums: list[int]) -> list[int]:\n        # Your solution here\n        pass";
  if (!code || typeof code !== "string" || !code.trim()) return fallback;

  const lines = code.replace(/\r\n/g, "\n").split("\n");
  // Find `class Solution:` first so helper classes like `ListNode` / `TreeNode` before it are preserved intact
  const solutionClassIdx = lines.findIndex((l) => /^\s*class\s+Solution\b/.test(l));
  const searchStart = solutionClassIdx >= 0 ? solutionClassIdx + 1 : 0;

  let defLineIdx = -1;
  let defEndIdx = -1;
  for (let i = searchStart; i < lines.length; i++) {
    if (/^\s*def\s+(?!__init__\b)[a-zA-Z_]\w*\s*\(/.test(lines[i])) {
      defLineIdx = i;
      for (let j = i; j < lines.length; j++) {
        if (lines[j].trimEnd().endsWith(":")) {
          defEndIdx = j;
          break;
        }
      }
      break;
    }
  }

  if (defLineIdx === -1 || defEndIdx === -1) return fallback;

  const bodyLines = lines.slice(defEndIdx + 1);
  if (!hasImplementationBody(bodyLines.join("\n"))) {
    return code.trim();
  }

  const defIndentMatch = lines[defLineIdx].match(/^(\s*)/);
  const defIndent = defIndentMatch ? defIndentMatch[1] : "";
  const bodyIndent = defIndent + "    ";

  const headerLines = lines.slice(0, defEndIdx + 1);
  return `${headerLines.join("\n")}\n${bodyIndent}# Your solution here\n${bodyIndent}pass`;
}

export function sanitizeCStyleStarter(code: string | undefined, lang: "cpp" | "java" | "javascript" | "typescript"): string {
  const fallbacks: Record<typeof lang, string> = {
    cpp: "class Solution {\npublic:\n    vector<int> solve(vector<int>& nums) {\n        // Your solution here\n        return {};\n    }\n};",
    java: "class Solution {\n    public int[] solve(int[] nums) {\n        // Your solution here\n        return new int[0];\n    }\n}",
    javascript: "/**\n * @param {number[]} nums\n * @return {number[]}\n */\nvar solve = function(nums) {\n    // Your solution here\n};",
    typescript: "function solve(nums: number[]): number[] {\n    // Your solution here\n    return [];\n};",
  };

  if (!code || typeof code !== "string" || !code.trim()) return fallbacks[lang];
  const normalized = code.replace(/\r\n/g, "\n").trim();

  if (lang === "cpp" || lang === "java") {
    const methodRegex =
      lang === "cpp"
        ? /([\s\S]*?(?:class\s+Solution\s*\{[\s\S]*?public:\s*\n?)?\s*([a-zA-Z0-9_:<>\[\]&\*\s]+?)\s+[a-zA-Z_]\w*\s*\([^)]*\)\s*(?:const\s*)?\{)([\s\S]*)\}\s*(?:;?\s*\})?\s*;?$/
        : /([\s\S]*?public\s+([a-zA-Z0-9_<>\[\]\s]+?)\s+[a-zA-Z_]\w*\s*\([^)]*\)\s*\{)([\s\S]*)\}\s*\}\s*$/;

    const match = normalized.match(methodRegex);
    if (!match) {
      // If we can't safely parse outer class, only reset if it looks like an implementation
      return /\b(for|while)\s*\(/.test(normalized) ? fallbacks[lang] : normalized;
    }

    const header = match[1];
    const retType = (match[2] || "").trim();
    const body = match[3] || "";

    if (!hasImplementationBody(body)) return normalized;

    let defaultRet = lang === "cpp" ? "return {};" : "return null;";
    if (/void/.test(retType)) defaultRet = "return;";
    else if (/\b(bool|boolean)\b/.test(retType)) defaultRet = "return false;";
    else if (/\b(int|long|double|float|size_t)\b/.test(retType) && !/\[|vector|List/.test(retType)) defaultRet = "return 0;";
    else if (/\b(string|String)\b/.test(retType) && !/\[|vector|List/.test(retType)) defaultRet = 'return "";';
    else if (lang === "java" && /int\[\]/.test(retType)) defaultRet = "return new int[0];";
    else if (lang === "java" && /String\[\]/.test(retType)) defaultRet = "return new String[0];";
    else if (lang === "java" && /List/.test(retType)) defaultRet = "return new ArrayList<>();";

    const retLine = retType === "void" && lang === "java" ? "" : `\n        ${defaultRet}`;
    const closing = lang === "cpp" ? (/\bclass\s+Solution\b/.test(header) ? "\n    }\n};" : "\n}") : "\n    }\n}";
    return `${header}\n        // Your solution here${retLine}${closing}`;
  }

  // JS / TS
  const jsTsRegex =
    lang === "typescript"
      ? /^([\s\S]*?(?:function\s+[a-zA-Z_]\w*|var\s+[a-zA-Z_]\w*\s*=\s*function)\s*\([^)]*\)(?:\s*:\s*([^{]+))?\s*\{)([\s\S]*)\}\s*;?$/
      : /^([\s\S]*?(?:var\s+[a-zA-Z_]\w*\s*=\s*function|function\s+[a-zA-Z_]\w*)\s*\([^)]*\)\s*\{)([\s\S]*)\}\s*;?$/;

  const match = normalized.match(jsTsRegex);
  if (!match) {
    return /\b(for|while)\s*\(/.test(normalized) ? fallbacks[lang] : normalized;
  }

  if (lang === "javascript") {
    const header = match[1];
    const body = match[2] || "";
    if (!hasImplementationBody(body)) return normalized;
    const isVarFn = /\bvar\s+/.test(header);
    return `${header}\n    // Your solution here\n${isVarFn ? "};" : "}"}`;
  } else {
    const header = match[1];
    const retType = (match[2] || "").trim();
    const body = match[3] || "";
    if (!hasImplementationBody(body)) return normalized;

    let retLine = "";
    if (retType && retType !== "void") {
      if (retType.includes("[]") || retType.startsWith("Array")) retLine = "\n    return [];";
      else if (retType === "number") retLine = "\n    return 0;";
      else if (retType === "boolean") retLine = "\n    return false;";
      else if (retType === "string") retLine = '\n    return "";';
      else retLine = "\n    return null as any;";
    }
    return `${header}\n    // Your solution here${retLine}\n};`;
  }
}

export function sanitizeStarterCodeStubs(starterCode: any): GeneratedStarterCode {
  const sc = starterCode && typeof starterCode === "object" ? starterCode : {};
  return {
    python: sanitizePythonStarter(sc.python),
    cpp: sanitizeCStyleStarter(sc.cpp, "cpp"),
    javascript: sanitizeCStyleStarter(sc.javascript, "javascript"),
    typescript: sanitizeCStyleStarter(sc.typescript, "typescript"),
    ...(sc.java ? { java: sanitizeCStyleStarter(sc.java, "java") } : {}),
  };
}

/**
 * Strips any accidental solution code or editorial blocks that the LLM may have leaked into `description`.
 */
export function cleanProblemDescription(description: string): string {
  if (!description || typeof description !== "string") {
    return "Solve the algorithmic problem according to the given constraints and examples.";
  }
  // Truncate if the model mistakenly appended "## Solution", "Solution Code", or fenced solution code blocks
  const stripped = description
    .replace(/\n#{1,4}\s*(?:Solution Code|Solution|Editorial|Approach|Answer)[\s\S]*$/i, "")
    .replace(/\n```(?:python|cpp|java|javascript|typescript)[\s\S]*?```/gi, "")
    .trim();

  return stripped || description.trim();
}

export function normalizeGeneratedProblemItem(
  raw: any,
  difficulty: string,
  topic: string
): GeneratedProblem {
  const parsed = raw && typeof raw === "object" ? raw : {};
  const level = (parsed.level || parsed.difficulty || difficulty || "Medium") as "Easy" | "Medium" | "Hard";

  const visibleCases = Array.isArray(parsed.testCases?.visible)
    ? parsed.testCases.visible
    : Array.isArray(parsed.testCases)
    ? parsed.testCases
    : Array.isArray(parsed.examples)
    ? parsed.examples.map((ex: any) => ({ input: ex.input || "", output: ex.output || "" }))
    : [{ input: "nums = [5, 1, 4, 2, 8]", output: "[1, 2, 4, 5, 8]" }];

  return {
    title: parsed.title || "Algorithmic Challenge",
    level,
    difficulty: level,
    topics: Array.isArray(parsed.topics) && parsed.topics.length > 0 ? parsed.topics : [topic || "Algorithms"],
    description: cleanProblemDescription(parsed.description),
    constraints: Array.isArray(parsed.constraints)
      ? parsed.constraints
      : [parsed.constraints || "1 <= nums.length <= 10^4"],
    examples: Array.isArray(parsed.examples) && parsed.examples.length > 0
      ? parsed.examples.map((ex: any, idx: number) => ({
          id: ex.id || idx + 1,
          input: ex.input || "",
          output: ex.output || "",
          explanation: ex.explanation || "",
        }))
      : visibleCases.slice(0, 2).map((tc: any, idx: number) => ({
          id: idx + 1,
          input: tc.input || "",
          output: tc.output || "",
        })),
    testCases: {
      visible: visibleCases,
      hidden: Array.isArray(parsed.testCases?.hidden) ? parsed.testCases.hidden : [],
    },
    edgeCases: Array.isArray(parsed.edgeCases)
      ? parsed.edgeCases
      : [
          {
            category: "Single / Empty Input",
            scenario: "Array contains 1 element",
            expectedBehavior: "Handles boundary case cleanly without out-of-bounds access",
          },
        ],
    starterCode: sanitizeStarterCodeStubs(parsed.starterCode),
    hints: Array.isArray(parsed.hints)
      ? parsed.hints
      : ["Consider the time/space trade-offs of the target algorithm and handle duplicates properly."],
    followUp: parsed.followUp || {
      prompt: "Can you analyze the best-case and worst-case time complexity of your solution?",
    },
    expectedComplexity: parsed.expectedComplexity || {
      time: "O(N log N)",
      space: "O(1)",
      explanation: "Expected asymptotic complexity bounds.",
    },
    companies: Array.isArray(parsed.companies) ? parsed.companies : ["Google", "Meta", "Amazon"],
  };
}

export function normalizeProblemSuite(
  rawParsed: any,
  difficulty: string,
  topic: string
): GeneratedProblem[] {
  let rawList: any[] = [];
  if (Array.isArray(rawParsed)) {
    rawList = rawParsed;
  } else if (rawParsed && Array.isArray(rawParsed.problems)) {
    rawList = rawParsed.problems;
  } else if (rawParsed && typeof rawParsed === "object") {
    rawList = [rawParsed];
  }

  return rawList
    .filter((item) => item && typeof item === "object")
    .map((item) => normalizeGeneratedProblemItem(item, difficulty, topic));
}

export function buildProblemGenerationPrompt(params: {
  prompt: string;
  difficulty: string;
  topic: string;
  focus: string;
  model: string;
  customInstructions?: string;
  memoryContext?: string;
  webSearchContext?: string;
  singleOnly?: boolean;
  targetAlgorithm?: string;
}): { systemPrompt: string; isMulti: boolean; countHint: number; matchedTopics: string[] } {
  const {
    prompt,
    difficulty,
    topic,
    focus,
    model,
    customInstructions = "",
    memoryContext = "",
    webSearchContext = "",
    singleOnly = false,
    targetAlgorithm = "",
  } = params;

  const isExistingProblemSpec =
    !targetAlgorithm &&
    (prompt.includes("Problem Statement") ||
      prompt.includes("Constraints") ||
      prompt.includes("Solution Code") ||
      prompt.length > 220);

  const multiRequest = singleOnly
    ? { isMulti: false, countHint: 1, matchedTopics: targetAlgorithm ? [targetAlgorithm] : [] }
    : detectMultiProblemRequest(prompt);
  const targetCount = multiRequest.matchedTopics.length > 0 ? multiRequest.matchedTopics.length : multiRequest.countHint;
  const numberedTopics =
    multiRequest.matchedTopics.length > 0
      ? multiRequest.matchedTopics.map((t, i) => `${i + 1}. ${t}`).join(", ")
      : "";
  const requestedListHint =
    multiRequest.matchedTopics.length > 0
      ? `You MUST generate ALL ${targetCount} distinct problems in the "problems" array (do NOT stop after 1 or 2; include every single one): ${numberedTopics}. Keep each problem concise (2 examples, 2 visible testCases, 1 hidden testCase, 1 edgeCase, 1 hint) so all ${targetCount} problems fit cleanly in the JSON output.`
      : `You MUST generate ALL ${targetCount} distinct problems in the "problems" array (do NOT return only 1). Keep each problem concise so all ${targetCount} fit cleanly.`;

  const targetAlgRule = targetAlgorithm
    ? `\nSTRICT ALGORITHM TARGET (MANDATORY):
- This problem MUST specifically test and focus on: "${targetAlgorithm}".
- Include "${targetAlgorithm}" clearly in the "title" (for example: "${targetAlgorithm}: Sort an Array" or "${targetAlgorithm}") AND include "${targetAlgorithm}" in "topics".
- Do NOT disguise it as a different algorithm or unrelated twist.
- Unless the user explicitly asked for a special variation (such as counting swaps or stopping at step k), keep the task clean and direct: apply ${targetAlgorithm} cleanly to the input (NO extra unrequested parameter 'k', NO partial snapshots, NO swap counters).`
    : "";

  const singleSchemaExample = `{
  "title": "${targetAlgorithm ? `${targetAlgorithm}` : "Problem Title"}",
  "level": "${difficulty}",
  "topics": ["${targetAlgorithm || topic || "Algorithms"}"],
  "description": "Clear, direct problem statement matching ONLY what the user asked for. Use inline backticks for variable names like \`nums\`. NEVER include solution code, editorial explanations, or unrequested parameters.",
  "constraints": [
    "1 <= nums.length <= 10^4",
    "-10^6 <= nums[i] <= 10^6"
  ],
  "examples": [
    {
      "id": 1,
      "input": "nums = [4, 2, 7, 1]",
      "output": "[1, 2, 4, 7]",
      "explanation": "Sorted output in ascending order."
    }
  ],
  "testCases": {
    "visible": [
      { "input": "nums = [4, 2, 7, 1]", "output": "[1, 2, 4, 7]" }
    ],
    "hidden": [
      { "input": "nums = [5, -1, 0, 3]", "output": "[-1, 0, 3, 5]" }
    ]
  },
  "edgeCases": [
    {
      "category": "Single element",
      "scenario": "Array has 1 element",
      "expectedBehavior": "Returns the single-element array unchanged"
    }
  ],
  "starterCode": {
    "python": "class Solution:\\n    def solve(self, nums: list[int]) -> list[int]:\\n        # Your solution here\\n        pass",
    "cpp": "class Solution {\\npublic:\\n    vector<int> solve(vector<int>& nums) {\\n        // Your solution here\\n        return {};\\n    }\\n};",
    "javascript": "/**\\n * @param {number[]} nums\\n * @return {number[]}\\n */\\nvar solve = function(nums) {\\n    // Your solution here\\n};",
    "typescript": "function solve(nums: number[]): number[] {\\n    // Your solution here\\n    return [];\\n};"
  },
  "hints": [
    "Trace each step carefully and handle already-sorted or duplicate inputs."
  ],
  "followUp": {
    "prompt": "What are the best-case, average-case, and worst-case time and space complexities?"
  },
  "expectedComplexity": {
    "time": "O(N^2)",
    "space": "O(1)",
    "explanation": "Matches the requested algorithm's standard complexity."
  }
}`;

  const systemPrompt = `You are an AI Coding & Algorithmic Problem Setter.
User Request: "${prompt}"
Preferred Difficulty Label: ${difficulty}
Topic: ${targetAlgorithm || topic || "Algorithms"}
Focus: ${focus || "Generate Problem"}
Model: ${model}
${customInstructions ? `Custom User Preferences: ${customInstructions}` : ""}
${memoryContext}${webSearchContext}${targetAlgRule}
${
  isExistingProblemSpec
    ? `\nSTRICT PRESERVATION RULE: The User Request above ALREADY contains problem specification(s). Convert ${
        multiRequest.isMulti ? "ALL problems present in the specification" : "its PRIMARY/FIRST problem"
      } accurately into the JSON schema below — preserve the exact algorithmic objective, input/output types, return value, and constraints. NEVER substitute a different problem, and NEVER copy any Solution Code into starterCode.`
    : ""
}

CRITICAL FIDELITY & PROBLEM-ONLY GUIDELINES (MUST OBEY):
0. DO LITERALLY WHAT WAS ASKED (ZERO UNREQUESTED TWISTS): Never invent unrequested extra inputs or twists (such as \`k\` iterations, \`target\`, partial state snapshots, swap counters, or unrelated constraints) just to inflate difficulty to "${difficulty}". Only include parameters or variants if the user explicitly asked for them.
1. PROBLEM ONLY (NO SOLUTIONS / NO EXPLANATIONS): Output ONLY the problem statement(s), examples, constraints, and empty starter stubs. NEVER include working solution code, step-by-step algorithm walkthroughs, or editorial answers inside "description" or "starterCode".
2. EMPTY STARTER CODE STUBS ONLY: In "starterCode", NEVER write loops ("for", "while"), swaps, partitions, merges, conditionals, or working solution code! Put ONLY the class/method signature with a placeholder comment and \`pass\` / trivial empty return (e.g. \`# Your solution here\\n        pass\`). Do NOT spoil the solution in starterCode!
3. NO raw LaTeX math markup (NEVER output $$, \\text{}, \\max, \\min, \\times, \\cdot, \\le, \\ge). Write equations and constraints in plain backticked format like \`1 <= nums.length <= 10^5\`.
4. Paragraphs and examples must match LeetCode style clarity.
${
  multiRequest.isMulti
    ? `\nMULTI-PROBLEM MODE (${requestedListHint}):\nReturn ONLY a single valid JSON object (no markdown backticks) with top-level key "problems" containing an array of ALL requested problems:\n{\n  "problems": [\n    ${singleSchemaExample}\n  ]\n}`
    : `\nReturn ONLY a complete LeetCode-style challenge matching this exact JSON format without markdown backticks:\n${singleSchemaExample}`
}`;

  return {
    systemPrompt,
    isMulti: multiRequest.isMulti,
    countHint: multiRequest.countHint,
    matchedTopics: multiRequest.matchedTopics,
  };
}

