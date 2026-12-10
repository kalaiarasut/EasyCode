"use client";
import React, { useEffect, useState } from 'react';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";

import ProblemHeader from '@/components/ProblemHeader';
import ProblemPageNavigation from '@/components/ProblemPageNavigation';
import ProblemSideFooter from '@/components/ProblemPageSideFooter';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ExternalLink, Layers, Loader2, X } from 'lucide-react';

import { mongodbObjectId } from '@/schemas/similarQuestionSchema';
import { toast } from 'sonner';
import axios from 'axios';
import { ApiResponse, codeSubmissionResultType, Judge0SubmissionResult } from '@/types/ApiResponse';
import { IProblem } from '@/models/Problem';
import { Skeleton } from "@/components/ui/skeleton";
import ProblemPageDescription from '@/components/ProblemPageDescription';
import ProblemPageCodeEditor, { codingLanguages } from '@/components/ProblemPageCodeEditor';
import { useTheme } from 'next-themes';
import { useSession } from 'next-auth/react';
import { codeRunValidation } from '@/schemas/codeRunSchema';
import { codeSubmissionValidation } from '@/schemas/codeSubmissionSchema';
import ProblemPageSoluction from '@/components/ProblemPageSoluction';
import ProblemPageSubmission from '@/components/ProblemPageSubmission';
import ProblemPageTestResult from '@/components/ProblemPageTestResult';
import ProblemPageAiTab from '@/components/ProblemPageAiTab';
import ProblemPageRightPanel from '@/components/ProblemPageRightPanel';
import { WorkspaceLayoutType } from '@/components/ProblemPageLayoutsModal';
import confetti from "canvas-confetti";
import { GeneratedProblem } from '@/types/generatedProblem';
import GammaProblemCanvas from '@/components/problem-builder/GammaProblemCanvas';

export default function ProblemPage() {
  const [mounted, setMounted] = useState<boolean>(false);
  const pathname = useParams();
  const searchParams = useSearchParams();
  const problemId = pathname?.problemId as string;
  const { resolvedTheme } = useTheme();
  const { data: session } = useSession();
  const [mobilePane, setMobilePane] = useState<'description' | 'code' | 'ai'>('description');

  const fallbackProblem: any = {
    _id: "c0000000-0000-0000-0000-000000000001",
    title: "Two Sum",
    level: "Easy",
    description: "You are given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.",
    examples: [
      { input: "nums = [2,7,11,15], target = 9", output: "[0,1]", explanation: "Because nums[0] + nums[1] == 9, we return [0, 1]." },
      { input: "nums = [3,2,4], target = 6", output: "[1,2]" },
      { input: "nums = [3,3], target = 6", output: "[0,1]" }
    ],
    constraints: [
      "2 <= nums.length <= 10^4",
      "-10^9 <= nums[i] <= 10^9",
      "-10^9 <= target <= 10^9",
      "Only one valid answer exists."
    ],
    testCases: [
      { input: "nums = [2,7,11,15], target = 9", output: "[0,1]" },
      { input: "nums = [3,2,4], target = 6", output: "[1,2]" },
      { input: "nums = [3,3], target = 6", output: "[0,1]" }
    ],
    topics: ["Array", "Hash Table"],
    companies: ["Google", "Amazon", "Meta"],
    hints: [
      "A really brute force way would be to search for all possible pairs of numbers but that would be too slow. Can you think of an optimization using extra memory or a hash map?",
      "So, if we check each element in one pass, can we look up its complement in O(1) time?",
      "Store elements you've seen so far in a hash table with their index for quick lookup!"
    ]
  };

  const [problemInfo, setProblemInfo] = useState<any>(null);
  const [allProblemIds, setAllProblemIds] = useState<string[]>([]);
  const [sourceCode, setSourceCode] = useState<string>("");
  const [selectedLanguage, setSelectedLanguage] = useState<string>("Python");
  const [selectedLanguageCode, setSelectedLanguageCode] = useState<number>(71);
  const [isCodeRunning, setIsCodeRunning] = useState<boolean>(false);
  const [isSubmitLoading, setIsSubmitLoading] = useState<boolean>(false);
  const [currentTab, setCurrentTab] = useState<string>("description");
  const [consoleTab, setConsoleTab] = useState<'testcase' | 'testresult'>('testcase');
  const [codeOutput, setCodeOutput] = useState<Judge0SubmissionResult[] | null>(null);
  const [submissionOutput, setSubmissionOutput] = useState<codeSubmissionResultType | null>(null);

  // Ask AI Dynamic Tab State
  const [isAskAiOpen, setIsAskAiOpen] = useState<boolean>(false);

  // Note Tab & Layout State
  const [isNoteOpen, setIsNoteOpen] = useState<boolean>(false);
  const [activeEditorTab, setActiveEditorTab] = useState<'code' | 'note'>('code');
  const [currentLayout, setCurrentLayout] = useState<WorkspaceLayoutType>('default');
  const [layoutKey, setLayoutKey] = useState<number>(0);
  const [panelSizes, setPanelSizes] = useState<{ left: number; right: number }>({ left: 50, right: 50 });

  const handleSelectLayout = (layout: WorkspaceLayoutType) => {
    setCurrentLayout(layout);
    // Prevent duplication: in 3-column layouts or focus mode, tabs belong in the right column
    if (layout === 'leet' || layout === 'note-taking' || layout === 'debug') {
      setIsNoteOpen(false);
      setActiveEditorTab('code');
      setIsAskAiOpen(false);
      if (currentTab === 'askAi') {
        setCurrentTab('description');
      }
    } else if (layout === 'focus') {
      setIsNoteOpen(false);
      setActiveEditorTab('code');
      setIsAskAiOpen(false);
      setPanelSizes({ left: 15, right: 85 });
    } else {
      // Default 2-column layout
      setPanelSizes({ left: 50, right: 50 });
    }
    setLayoutKey((prev) => prev + 1);
  };

  // Live Problem Generator State (triggered from Dashboard Chat)
  const [isLiveGenerating, setIsLiveGenerating] = useState<boolean>(false);
  const [liveGeneratedProblem, setLiveGeneratedProblem] = useState<GeneratedProblem | null>(null);
  const [generatedProblems, setGeneratedProblems] = useState<GeneratedProblem[]>([]);
  const [activeGeneratedIndex, setActiveGeneratedIndex] = useState<number>(0);
  type ProblemSlot = {
    label: string;
    status: "pending" | "generating" | "done" | "error";
    problem?: GeneratedProblem;
  };
  const [problemSlots, setProblemSlots] = useState<ProblemSlot[]>([]);
  const [hasAnimatedFirst, setHasAnimatedFirst] = useState<boolean>(false);
  const [isProblemSidebarOpen, setIsProblemSidebarOpen] = useState<boolean>(false);
  const [showBuilderHud, setShowBuilderHud] = useState<boolean>(false);
  const generationInFlightRef = React.useRef<boolean>(false);

  const recordToMyGenerations = (prob: GeneratedProblem & { id?: string; _id?: string }) => {
    try {
      const existingRaw = localStorage.getItem("easycode_my_generations");
      const existing: any[] = existingRaw ? JSON.parse(existingRaw) : [];
      const genId = prob.id || (prob as any)._id || `local-gen-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const entry = {
        id: genId,
        _id: genId,
        title: prob.title,
        level: prob.level || prob.difficulty || "Medium",
        topics: Array.isArray(prob.topics) ? prob.topics : [],
        created_at: new Date().toISOString(),
        isGenerated: true,
        problem: prob,
      };
      const merged = [entry, ...existing.filter((x) => x.id !== genId && x.title !== prob.title)].slice(0, 100);
      localStorage.setItem("easycode_my_generations", JSON.stringify(merged));
    } catch (e) {}
  };

  const adaptGeneratedProblem = (prob: GeneratedProblem, idx = 0) => ({
    _id: `gen-${idx}-${Date.now()}`,
    title: prob.title,
    level: prob.level || prob.difficulty || "Medium",
    description: prob.description,
    examples: prob.examples,
    constraints: prob.constraints,
    testCases: prob.testCases?.visible || prob.testCases || prob.examples || [],
    topics: prob.topics,
    companies: prob.companies || ["Google", "Meta", "Amazon"],
    hints: prob.hints,
    followUp: prob.followUp,
    expectedComplexity: prob.expectedComplexity,
    edgeCases: prob.edgeCases,
    starterCode: prob.starterCode,
    code_templates: prob.starterCode || {},
  });

  const syncStarterCodeToEditor = (prob: GeneratedProblem) => {
    if (!prob?.starterCode) return;
    const currentLang = (typeof window !== "undefined" ? localStorage.getItem("easycode_pref_lang") : null) || selectedLanguage || "Python";
    const lowerLang = currentLang.toLowerCase();
    const codeKey = lowerLang.includes("python")
      ? "python"
      : lowerLang.includes("c++") || lowerLang.includes("cpp")
      ? "cpp"
      : lowerLang.includes("java") && !lowerLang.includes("script")
      ? "java"
      : lowerLang.includes("type")
      ? "typescript"
      : "javascript";

    const matchedCode =
      (prob.starterCode as any)[codeKey] ||
      prob.starterCode.python ||
      prob.starterCode.cpp ||
      "";
    if (matchedCode) {
      setSourceCode(matchedCode);
    }
  };

  const handleSelectGeneratedProblem = (idx: number) => {
    const slotProb = problemSlots[idx]?.problem;
    const targetProb = slotProb || generatedProblems[idx];
    if (!targetProb) return;
    // Animate ONLY the 1st generated problem on initial generation; keep HUD toolbar hidden unless user presses Tools
    setHasAnimatedFirst(true);
    setShowBuilderHud(false);
    setActiveGeneratedIndex(idx);
    setLiveGeneratedProblem(targetProb);
    setProblemInfo(adaptGeneratedProblem(targetProb, idx));
    syncStarterCodeToEditor(targetProb);
    setCodeOutput(null);
    setSubmissionOutput(null);
    setCurrentTab("description");
    try {
      localStorage.setItem("easycode_last_generated_index", String(idx));
      localStorage.setItem("easycode_last_generated_problem", JSON.stringify(targetProb));
    } catch (e) {}
  };

  useEffect(() => {
    setMounted(true);
    // Read preferred language from settings (defaults to Python)
    try {
      const savedLang = localStorage.getItem("easycode_pref_lang");
      if (savedLang) {
        setSelectedLanguage(savedLang);
        const langConfig = (codingLanguages as any)[savedLang];
        if (langConfig?.apiId) {
          setSelectedLanguageCode(langConfig.apiId);
        }
      }
    } catch (e) {}
  }, []);

  // Fetch all problem IDs for next/prev/random navigation
  useEffect(() => {
    const fetchAllProblems = async () => {
      try {
        const res = await axios.get<ApiResponse>('/api/problem/all-problems');
        if (res.data.allProblems) {
          const ids = res.data.allProblems.map((p: any) => (p._id || p.id).toString());
          setAllProblemIds(ids);
        }
      } catch (err) {
        console.error("Error fetching all problem IDs:", err);
      }
    };
    fetchAllProblems();
  }, []);

  // Check for Live Problem Generation request from Dashboard Chat
  useEffect(() => {
    if (!mounted) return;

    const isGenerateParam = searchParams?.get("generate") === "true";
    const paramPrompt = searchParams?.get("prompt");
    const paramDiff = (searchParams?.get("difficulty") || "Medium") as "Easy" | "Medium" | "Hard";
    const paramTopic = searchParams?.get("topic") || "Algorithms";
    const paramModel = searchParams?.get("model");
    const paramOnline = searchParams?.get("online") !== "0";

    let storedPrompt = "";
    let storedModel = "qwen/qwen3.8-27b";
    try {
      storedPrompt = sessionStorage.getItem("easycode_live_generate_prompt") || "";
      storedModel = sessionStorage.getItem("easycode_live_generate_model") || localStorage.getItem("easycode_last_active_model") || "qwen/qwen3.8-27b";
    } catch (e) {}

    const activePrompt = storedPrompt || paramPrompt;
    const activeModel = paramModel || storedModel || "qwen/qwen3.8-27b";

    if (isGenerateParam && activePrompt && !generationInFlightRef.current) {
      generationInFlightRef.current = true;
      // Clear stored prompt so it doesn't trigger repeatedly on reload
      try {
        sessionStorage.removeItem("easycode_live_generate_prompt");
      } catch (e) {}

      const triggerGeneration = async () => {
        setIsLiveGenerating(true);
        setLiveGeneratedProblem(null);
        setProblemInfo(null);
        setGeneratedProblems([]);
        setProblemSlots([]);
        setActiveGeneratedIndex(0);
        setHasAnimatedFirst(false);
        setCurrentTab("description");

        try {
          let apiKeys: Record<string, string> = {};
          try {
            const saved = localStorage.getItem("easycode_custom_keys");
            if (saved) apiKeys = JSON.parse(saved);
          } catch (e) {}

          // 1. Fast plan step: split multi-problem request into individual topics/algorithms
          let plannedItems: string[] = [activePrompt];
          let isMulti = false;
          try {
            const planRes = await fetch("/api/ai/plan-problems", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                prompt: activePrompt,
                model: activeModel,
                customKeys: apiKeys,
              }),
            });
            if (planRes.ok) {
              const planData = await planRes.json();
              if (Array.isArray(planData.items) && planData.items.length > 0) {
                plannedItems = planData.items;
                isMulti = Boolean(planData.isMulti && plannedItems.length > 1);
              }
            }
          } catch (e) {}

          const initialSlots: ProblemSlot[] = plannedItems.map((label, idx) => ({
            label,
            status: idx === 0 ? "generating" : "pending",
          }));
          setProblemSlots(initialSlots);
          if (isMulti) {
            setIsProblemSidebarOpen(true);
          }

          let activeWorkingModel = activeModel;
          const generateSingleSlot = async (slotIndex: number, targetLabel: string) => {
            const slotPrompt = isMulti
              ? `Generate a problem specifically focused on "${targetLabel}" (from user request: "${activePrompt}").`
              : activePrompt;

            const res = await fetch("/api/ai/generate", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                prompt: slotPrompt,
                difficulty: paramDiff,
                topic: isMulti ? targetLabel : paramTopic,
                focus: "Generate Problem",
                model: activeWorkingModel,
                customKeys: apiKeys,
                singleOnly: true,
                targetAlgorithm: isMulti ? targetLabel : "",
                onlineSearch: paramOnline,
                userId: (session?.user as any)?._id || (session?.user as any)?.id || null,
              }),
            });

            const rawText = await res.text();
            let data: any = {};
            try {
              data = JSON.parse(rawText);
            } catch {
              throw new Error(res.ok ? "Invalid response from server" : `Server error (${res.status}) for ${targetLabel}`);
            }
            const prob: GeneratedProblem | null =
              data.success && (data.problem || (Array.isArray(data.problems) && data.problems[0]))
                ? data.problem || data.problems[0]
                : null;

            if (!prob) {
              throw new Error(data.message || `Failed to generate problem for ${targetLabel}`);
            }

            if (data.fallbackFrom && data.modelUsed) {
              activeWorkingModel = data.modelUsed;
              try {
                localStorage.setItem("easycode_last_active_model", data.modelUsed);
              } catch (e) {}
              if (slotIndex === 0) {
                toast.info(`${data.fallbackFrom} hit quota limit — switched to ${data.modelUsed}`);
              }
            }
            return prob;
          };

          // 2. Generate the FIRST problem alone so it renders immediately as soon as it finishes
          const firstProblem = await generateSingleSlot(0, plannedItems[0]);

          setProblemSlots((prev) =>
            prev.map((slot, idx) =>
              idx === 0 ? { label: firstProblem.title, status: "done", problem: firstProblem } : slot
            )
          );
          setGeneratedProblems([firstProblem]);
          setActiveGeneratedIndex(0);
          setLiveGeneratedProblem(firstProblem);
          setProblemInfo(adaptGeneratedProblem(firstProblem, 0));
          setIsLiveGenerating(false);
          syncStarterCodeToEditor(firstProblem);

          try {
            recordToMyGenerations(firstProblem as any);
            localStorage.setItem("easycode_last_generated_problem", JSON.stringify(firstProblem));
            localStorage.setItem("easycode_last_generated_problems", JSON.stringify([firstProblem]));
            localStorage.setItem("easycode_last_generated_index", "0");
          } catch (e) {}

          // Clean URL query params so reload won't re-trigger
          if (typeof window !== "undefined") {
            window.history.replaceState(null, "", window.location.pathname);
          }

          // 3. Progressively generate remaining problems (concurrency 2) and reveal each as it completes
          if (plannedItems.length > 1) {
            const resultsMap: Record<number, GeneratedProblem> = { 0: firstProblem };
            const remainingIndices = plannedItems.map((_, idx) => idx).slice(1);
            const concurrency = 2;
            let cursor = 0;

            const worker = async () => {
              while (cursor < remainingIndices.length) {
                const slotIdx = remainingIndices[cursor++];
                const label = plannedItems[slotIdx];
                setProblemSlots((prev) =>
                  prev.map((s, i) => (i === slotIdx ? { ...s, status: "generating" } : s))
                );
                try {
                  const prob = await generateSingleSlot(slotIdx, label);
                  resultsMap[slotIdx] = prob;
                  setProblemSlots((prev) =>
                    prev.map((s, i) =>
                      i === slotIdx ? { label: prob.title, status: "done", problem: prob } : s
                    )
                  );
                  const orderedDone = plannedItems
                    .map((_, i) => resultsMap[i])
                    .filter((p): p is GeneratedProblem => Boolean(p));
                  setGeneratedProblems(orderedDone);
                  try {
                    recordToMyGenerations(prob as any);
                    localStorage.setItem("easycode_last_generated_problems", JSON.stringify(orderedDone));
                  } catch (e) {}
                } catch (slotErr) {
                  console.warn(`Failed generating slot ${slotIdx} (${label}):`, slotErr);
                  setProblemSlots((prev) =>
                    prev.map((s, i) => (i === slotIdx ? { ...s, status: "error" } : s))
                  );
                }
              }
            };

            await Promise.all(
              Array.from({ length: Math.min(concurrency, remainingIndices.length) }, () => worker())
            );
          }
        } catch (error: any) {
          console.error("Live generation error:", error);
          toast.error(error?.message || "Error connecting to AI generation service");
          setIsLiveGenerating(false);
        } finally {
          generationInFlightRef.current = false;
        }
      };

      triggerGeneration();
    }
  }, [mounted, searchParams]);

  // Restore cached generated problem(s) on refresh or when opened from /problems?genId=...
  useEffect(() => {
    if (!mounted) return;
    if (problemId === "new" && searchParams?.get("generate") !== "true") {
      try {
        const requestedGenId = searchParams?.get("genId");
        if (requestedGenId) {
          const myGensRaw = localStorage.getItem("easycode_my_generations");
          const myGens: any[] = myGensRaw ? JSON.parse(myGensRaw) : [];
          const found = myGens.find((g) => g.id === requestedGenId || g._id === requestedGenId);
          if (found?.problem) {
            const genProb = found.problem as GeneratedProblem;
            setGeneratedProblems([genProb]);
            setProblemSlots([{ label: genProb.title, status: "done", problem: genProb }]);
            setActiveGeneratedIndex(0);
            setHasAnimatedFirst(true);
            setLiveGeneratedProblem(genProb);
            setProblemInfo(adaptGeneratedProblem(genProb, 0));
            syncStarterCodeToEditor(genProb);
            return;
          }
        }

        const cachedListStr = localStorage.getItem("easycode_last_generated_problems");
        const cachedIndexStr = localStorage.getItem("easycode_last_generated_index");
        const cachedStr = localStorage.getItem("easycode_last_generated_problem");

        let restoredList: GeneratedProblem[] = [];
        if (cachedListStr) {
          const parsedList = JSON.parse(cachedListStr);
          if (Array.isArray(parsedList) && parsedList.length > 0) {
            restoredList = parsedList;
          }
        }
        if (restoredList.length === 0 && cachedStr) {
          const single = JSON.parse(cachedStr);
          if (single?.title) restoredList = [single];
        }

        if (restoredList.length > 0 && !problemInfo && !liveGeneratedProblem) {
          const parsedIdx = cachedIndexStr ? parseInt(cachedIndexStr, 10) : 0;
          const safeIdx = parsedIdx >= 0 && parsedIdx < restoredList.length ? parsedIdx : 0;
          const activeProb = restoredList[safeIdx];

          setGeneratedProblems(restoredList);
          setProblemSlots(
            restoredList.map((prob) => ({
              label: prob.title,
              status: "done",
              problem: prob,
            }))
          );
          setActiveGeneratedIndex(safeIdx);
          setHasAnimatedFirst(true);
          if (restoredList.length > 1) {
            setIsProblemSidebarOpen(true);
          }
          setLiveGeneratedProblem(activeProb);
          setProblemInfo(adaptGeneratedProblem(activeProb, safeIdx));
          syncStarterCodeToEditor(activeProb);
        }
      } catch (e) {}
    }
  }, [mounted, problemId, searchParams]);

  // Fetch problem details for static problems
  useEffect(() => {
    const fetchProblemDetails = async () => {
      if (
        !mounted ||
        !problemId ||
        problemId === "new" ||
        problemId === "generate" ||
        problemId === "c0000000-0000-0000-0000-000000000001" ||
        searchParams?.get("generate") === "true"
      )
        return;

      try {
        if (problemId.startsWith("local-gen-")) {
          const myGensRaw = localStorage.getItem("easycode_my_generations");
          const myGens: any[] = myGensRaw ? JSON.parse(myGensRaw) : [];
          const found = myGens.find((g) => g.id === problemId || g._id === problemId);
          if (found?.problem) {
            const genProb = found.problem as GeneratedProblem;
            setGeneratedProblems([genProb]);
            setProblemSlots([{ label: genProb.title, status: "done", problem: genProb }]);
            setHasAnimatedFirst(true);
            setLiveGeneratedProblem(genProb);
            setProblemInfo(adaptGeneratedProblem(genProb, 0));
            syncStarterCodeToEditor(genProb);
            return;
          }
        }

        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(problemId);
        const parsedData = mongodbObjectId.safeParse(problemId);
        if (!isUuid && !parsedData.success && !/^[a-z0-9-]+$/i.test(problemId)) {
          setProblemInfo(fallbackProblem);
          return;
        }

        const res = await axios.get<ApiResponse>(`/api/problem/get-problem?problemId=${encodeURIComponent(problemId)}`);
        if (res.data.problem) {
          setLiveGeneratedProblem(null);
          setProblemInfo(res.data.problem);
        } else {
          setProblemInfo(fallbackProblem);
        }
      } catch (error) {
        setProblemInfo(fallbackProblem);
      }
    };

    fetchProblemDetails();
  }, [problemId, mounted, searchParams]);

  // Confetti effect for successful submission
  const showConfetti = () => {
    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 },
    });
  };

  // Run Code against Judge0
  const handleCodeRun = async () => {
    if (!sourceCode.trim()) {
      toast.error("Please write some code first!");
      return;
    }

    const testcases = problemInfo?.testCases || fallbackProblem.testCases;

    const data = {
      source_code: sourceCode,
      language_id: selectedLanguageCode,
      testCases: testcases,
    };

    const parsedData = codeRunValidation.safeParse(data);
    if (!parsedData.success) {
      toast.error(parsedData.error.issues[0].message);
      return;
    }

    setIsCodeRunning(true);
    setConsoleTab('testresult');
    try {
      const res = await axios.post<ApiResponse>("/api/code/run-code", data);
      setCodeOutput(res.data.results ?? null);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response) {
        toast.error(error.response.data.message || "Execution failed");
      } else {
        toast.error("Error while running code");
      }
    } finally {
      setIsCodeRunning(false);
    }
  };

  // Submit Code
  const handleCodeSubmission = async () => {
    if (!sourceCode.trim()) {
      toast.error("Please write some code before submitting!");
      return;
    }

    const data = {
      source_code: sourceCode,
      language_id: selectedLanguageCode,
      problemId: problemInfo?._id || problemId,
    };

    const parsedData = codeSubmissionValidation.safeParse(data);
    if (!parsedData.success) {
      toast.error(parsedData.error.issues[0].message);
      return;
    }

    setIsSubmitLoading(true);
    setConsoleTab('testresult');
    try {
      const res = await axios.post<ApiResponse>("/api/code/submit-code", data);
      if (res.data.submissionOutput?.status === "Accepted") {
        showConfetti();
      }
      setSubmissionOutput(res.data.submissionOutput ?? null);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response) {
        toast.error(error.response.data.message || "Submission failed");
      } else {
        toast.error("Error while submitting code");
      }
    } finally {
      setIsSubmitLoading(false);
    }
  };

  // Apply Generated Problem from Gamma Builder into the active Problem Page
  const handleApplyGeneratedProblem = (generated: GeneratedProblem) => {
    const adaptedProblem: any = {
      _id: "gen-" + Date.now(),
      title: generated.title,
      level: generated.level || generated.difficulty || "Medium",
      description: generated.description,
      examples: generated.examples,
      constraints: generated.constraints,
      testCases: generated.testCases?.visible || generated.testCases || [],
      topics: generated.topics,
      companies: generated.companies || ["Google", "Meta", "Amazon"],
      hints: generated.hints,
      followUp: generated.followUp,
      expectedComplexity: generated.expectedComplexity,
      edgeCases: generated.edgeCases,
    };

    setProblemInfo(adaptedProblem);

    // Synchronize starter code stub to editor
    if (generated.starterCode) {
      const lowerLang = selectedLanguage.toLowerCase();
      const codeKey = lowerLang.includes("python")
        ? "python"
        : lowerLang.includes("c++") || lowerLang.includes("cpp")
        ? "cpp"
        : lowerLang.includes("java") && !lowerLang.includes("script")
        ? "java"
        : lowerLang.includes("type")
        ? "typescript"
        : "javascript";

      const matchedCode = (generated.starterCode as any)[codeKey] || generated.starterCode.python || generated.starterCode.cpp || "";
      if (matchedCode) {
        setSourceCode(matchedCode);
      }
    }

    setLiveGeneratedProblem(null);
    setCurrentTab("description");
    toast.success(`"${generated.title}" loaded into editor!`);
  };

  // Navbar "Ask AI" button handler: opens the dynamic Ask AI tab next to Solutions
  const handleOpenAskAi = () => {
    setIsAskAiOpen(true);
    setCurrentTab("askAi");
  };

  const handleCloseAskAi = () => {
    setIsAskAiOpen(false);
    if (currentTab === "askAi") {
      setCurrentTab("description");
    }
  };

  if (!mounted) {
    return null;
  }

  return (
    <div className="w-full h-screen flex flex-col bg-background overflow-hidden">
      {/* Top Navbar */}
      <ProblemHeader
        problemId={problemId}
        allProblemIds={allProblemIds}
        generatedProblems={generatedProblems}
        activeGeneratedIndex={activeGeneratedIndex}
        onSelectGeneratedProblem={handleSelectGeneratedProblem}
        isSidebarOpen={isProblemSidebarOpen}
        onToggleSidebar={() => setIsProblemSidebarOpen((prev) => !prev)}
        isCodeRunning={isCodeRunning}
        isSubmitLoading={isSubmitLoading}
        onRunCode={handleCodeRun}
        onSubmitCode={handleCodeSubmission}
        onOpenAi={() => {
          if (currentLayout === 'default') {
            handleOpenAskAi();
          } else {
            handleSelectLayout('leet');
          }
        }}
        onOpenNote={() => {
          if (currentLayout === 'default') {
            setIsNoteOpen((prev) => !prev);
            setActiveEditorTab((prev) => (prev === 'note' ? 'code' : 'note'));
          } else {
            handleSelectLayout('note-taking');
          }
        }}
        onOpenDebugger={() => handleSelectLayout('debug')}
        currentLayout={currentLayout}
        onSelectLayout={handleSelectLayout}
      />

      {/* Mobile Pane Switcher (< md) */}
      <div className="md:hidden flex items-center gap-1 px-2.5 pb-2 pt-1 shrink-0">
        {([
          { id: 'description', label: 'Problem' },
          { id: 'code', label: 'Code & Console' },
          { id: 'ai', label: 'Qode AI' },
        ] as const).map((pane) => (
          <button
            key={pane.id}
            type="button"
            onClick={() => setMobilePane(pane.id)}
            className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mobilePane === pane.id
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'bg-card border border-border text-muted-foreground hover:text-foreground'
            }`}
          >
            {pane.label}
          </button>
        ))}
      </div>

      {/* Main Workspace with Collapsible Problem List Sidebar & Resizable Panels */}
      <div className="flex-1 w-full px-2.5 pb-2.5 pt-0 overflow-hidden flex gap-2.5">
        {isProblemSidebarOpen && (
          <aside className="w-64 shrink-0 h-full rounded-lg border border-border bg-card flex flex-col overflow-hidden shadow-sm">
            <div className="flex items-center justify-between px-3 py-2.5 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                  {problemSlots.length > 0
                    ? `Problem List (${problemSlots.filter((s) => s.status === "done").length}/${problemSlots.length})`
                    : generatedProblems.length > 0
                    ? `Problem List (${generatedProblems.length})`
                    : "Problem List"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsProblemSidebarOpen(false)}
                className="p-1 rounded text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                title="Close sidebar"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {problemSlots.length > 0 ? (
                problemSlots.map((slot, idx) => {
                  const isActive = idx === activeGeneratedIndex && slot.status === "done";
                  const prob = slot.problem;
                  const diffLevel = prob?.level || prob?.difficulty || "Medium";
                  const diffColor =
                    diffLevel === "Easy"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : diffLevel === "Hard"
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-amber-600 dark:text-amber-400";

                  return (
                    <button
                      key={`${slot.label}-${idx}`}
                      type="button"
                      disabled={slot.status !== "done"}
                      onClick={() => handleSelectGeneratedProblem(idx)}
                      className={`w-full text-left px-2.5 py-2 rounded-md border transition-all ${
                        slot.status === "done" ? "cursor-pointer" : "cursor-default opacity-80"
                      } ${
                        isActive
                          ? "bg-emerald-500/10 border-emerald-500/40 text-neutral-900 dark:text-white shadow-2xs"
                          : "border-transparent hover:bg-neutral-100 dark:hover:bg-white/[0.04] text-neutral-700 dark:text-neutral-300"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span
                          className={`mt-0.5 text-[11px] font-mono shrink-0 w-5 h-5 rounded flex items-center justify-center ${
                            isActive
                              ? "bg-emerald-500 text-white font-bold"
                              : "bg-neutral-200/70 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400"
                          }`}
                        >
                          {slot.status === "generating" ? (
                            <Loader2 className="w-3 h-3 animate-spin text-emerald-500" />
                          ) : (
                            idx + 1
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium leading-snug line-clamp-2">
                            {prob?.title || slot.label}
                          </div>
                          <div className="flex items-center gap-2 mt-1 text-[10px]">
                            {slot.status === "done" && prob ? (
                              <>
                                <span className={`font-medium ${diffColor}`}>{diffLevel}</span>
                                {Array.isArray(prob.topics) && prob.topics[0] && (
                                  <span className="text-neutral-400 truncate">• {prob.topics[0]}</span>
                                )}
                              </>
                            ) : slot.status === "generating" ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                Generating...
                              </span>
                            ) : slot.status === "error" ? (
                              <span className="text-rose-500 font-medium">Failed</span>
                            ) : (
                              <span className="text-neutral-400">Queued...</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })
              ) : generatedProblems.length > 0 ? (
                generatedProblems.map((prob, idx) => {
                  const isActive = idx === activeGeneratedIndex;
                  const diffLevel = prob.level || prob.difficulty || "Medium";
                  const diffColor =
                    diffLevel === "Easy"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : diffLevel === "Hard"
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-amber-600 dark:text-amber-400";

                  return (
                    <button
                      key={`${prob.title}-${idx}`}
                      type="button"
                      onClick={() => handleSelectGeneratedProblem(idx)}
                      className={`w-full text-left px-2.5 py-2 rounded-md border transition-all cursor-pointer ${
                        isActive
                          ? "bg-emerald-500/10 border-emerald-500/40 text-neutral-900 dark:text-white shadow-2xs"
                          : "border-transparent hover:bg-neutral-100 dark:hover:bg-white/[0.04] text-neutral-700 dark:text-neutral-300"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span
                          className={`mt-0.5 text-[11px] font-mono shrink-0 w-5 h-5 rounded flex items-center justify-center ${
                            isActive
                              ? "bg-emerald-500 text-white font-bold"
                              : "bg-neutral-200/70 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium leading-snug line-clamp-2">
                            {prob.title}
                          </div>
                          <div className="flex items-center gap-2 mt-1 text-[10px]">
                            <span className={`font-medium ${diffColor}`}>{diffLevel}</span>
                            {Array.isArray(prob.topics) && prob.topics[0] && (
                              <span className="text-neutral-400 truncate">• {prob.topics[0]}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="px-2 py-4 text-xs text-neutral-500 dark:text-neutral-400 space-y-2">
                  <p>No multi-problem suite generated in this session yet.</p>
                </div>
              )}
            </div>

            <div className="p-2 border-t border-neutral-200 dark:border-neutral-800">
              <Link
                href="/problems"
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/[0.05] hover:text-neutral-900 dark:hover:text-white transition-colors no-underline"
              >
                <span>Browse All Problems</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </aside>
        )}

        <div className="flex-1 min-w-0 h-full overflow-hidden">
        {/* Mobile Single-Pane View (< md) */}
        <div className="md:hidden w-full h-full flex flex-col gap-2 overflow-hidden">
          {mobilePane === 'description' && (
            <div className="flex-1 rounded-lg overflow-hidden border border-border bg-card flex flex-col shadow-sm">
              <ProblemPageNavigation
                currentTab={currentTab}
                setCurrentTab={setCurrentTab}
                isAskAiOpen={isAskAiOpen}
                onCloseAskAi={handleCloseAskAi}
                hasBuilderHud={Boolean(liveGeneratedProblem)}
                showBuilderHud={showBuilderHud}
                onToggleBuilderHud={() => setShowBuilderHud((prev) => !prev)}
              />
              <div className="flex-1 overflow-y-auto min-h-0 bg-card">
                {(liveGeneratedProblem || isLiveGenerating) && currentTab === "description" ? (
                  <GammaProblemCanvas
                    problem={liveGeneratedProblem}
                    isGenerating={isLiveGenerating}
                    skipAnimation={activeGeneratedIndex > 0 || hasAnimatedFirst}
                    showHud={showBuilderHud}
                    onRequestSkip={() => setHasAnimatedFirst(true)}
                    onComplete={() => setHasAnimatedFirst(true)}
                    onSolveInEditor={handleApplyGeneratedProblem}
                  />
                ) : !problemInfo && !liveGeneratedProblem ? (
                  <div className="p-4 space-y-4">
                    <Skeleton className="h-7 w-48 rounded-md" />
                    <Skeleton className="h-32 w-full rounded-md" />
                  </div>
                ) : null}
                {!liveGeneratedProblem && problemInfo && currentTab === "description" && (
                  <ProblemPageDescription problemInfo={problemInfo} session={session} />
                )}
                {problemInfo && currentTab === "solutions" && (
                  <ProblemPageSoluction problemId={problemId} />
                )}
                {(isAskAiOpen || currentTab === "askAi") && currentTab === "askAi" && (
                  <ProblemPageAiTab
                    sourceCode={sourceCode}
                    theme={resolvedTheme}
                    problemInfo={problemInfo}
                    onSwitchTab={setCurrentTab}
                    onApplyCode={(code) => {
                      setSourceCode(code);
                      toast.success("Applied code to Monaco Editor!");
                    }}
                  />
                )}
                {problemInfo && currentTab === "submissions" && (
                  <ProblemPageSubmission
                    theme={resolvedTheme}
                    problemInfo={problemInfo}
                    setCurrentTab={setCurrentTab}
                    setSubmissionOutput={setSubmissionOutput}
                  />
                )}
              </div>
              <ProblemSideFooter />
            </div>
          )}
          {mobilePane === 'code' && (
            <div className="flex-1 flex flex-col gap-2 min-h-0">
              <div className="flex-1 min-h-[260px] rounded-lg overflow-hidden border border-border bg-card shadow-sm">
                <ProblemPageCodeEditor
                  theme={resolvedTheme}
                  selectedLanguage={selectedLanguage}
                  setSelectedLanguage={setSelectedLanguage}
                  setSelectedLanguageCode={setSelectedLanguageCode}
                  sourceCode={sourceCode}
                  setSourceCode={setSourceCode}
                  problemId={problemId}
                  problemInfo={problemInfo}
                  isNoteOpen={isNoteOpen}
                  activeEditorTab={activeEditorTab}
                  setActiveEditorTab={setActiveEditorTab}
                  onCloseNote={() => {
                    setIsNoteOpen(false);
                    setActiveEditorTab('code');
                  }}
                />
              </div>
              <div className="h-[40%] min-h-[180px] rounded-lg overflow-hidden border border-border bg-card shadow-sm">
                <ProblemPageTestResult
                  codeOutput={codeOutput}
                  isCodeRunning={isCodeRunning}
                  theme={resolvedTheme}
                  problemInfo={problemInfo || (liveGeneratedProblem ? {
                    ...liveGeneratedProblem,
                    testCases: liveGeneratedProblem.testCases?.visible || liveGeneratedProblem.testCases || [],
                  } as any : null)}
                  session={session}
                  submissionOutput={submissionOutput}
                  setSubmissionOutput={setSubmissionOutput}
                  activeConsoleTab={consoleTab}
                  setActiveConsoleTab={setConsoleTab}
                />
              </div>
            </div>
          )}
          {mobilePane === 'ai' && (
            <div className="flex-1 rounded-lg overflow-hidden border border-border bg-card shadow-sm">
              <ProblemPageRightPanel
                layout={currentLayout === 'default' || currentLayout === 'focus' ? 'leet' : currentLayout}
                problemId={problemId}
                problemInfo={problemInfo}
                sourceCode={sourceCode}
                setSourceCode={setSourceCode}
                theme={resolvedTheme}
                onClose={() => setMobilePane('code')}
              />
            </div>
          )}
        </div>

        <div className="hidden md:block w-full h-full">
        {currentLayout === 'leet' || currentLayout === 'note-taking' || currentLayout === 'debug' ? (
          /* 3-Column Layout (Matching Leet, Note-taking, and Debug reference modes) */
          <ResizablePanelGroup key={layoutKey} direction="horizontal" className="w-full h-full">
            {/* Column 1: Left Panel (Description & Community Tabs) */}
            <ResizablePanel
              defaultSize={28}
              minSize={18}
              className="rounded-lg overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1a1a1a] flex flex-col shadow-sm"
            >
              <ProblemPageNavigation
                currentTab={currentTab}
                setCurrentTab={setCurrentTab}
                isAskAiOpen={isAskAiOpen}
                onCloseAskAi={handleCloseAskAi}
                hasBuilderHud={Boolean(liveGeneratedProblem)}
                showBuilderHud={showBuilderHud}
                onToggleBuilderHud={() => setShowBuilderHud((prev) => !prev)}
              />
              <div className="flex-1 overflow-y-auto min-h-0 bg-white dark:bg-[#1a1a1a]">
                {(liveGeneratedProblem || isLiveGenerating) && currentTab === "description" ? (
                  <GammaProblemCanvas
                    problem={liveGeneratedProblem}
                    isGenerating={isLiveGenerating}
                    skipAnimation={activeGeneratedIndex > 0 || hasAnimatedFirst}
                    showHud={showBuilderHud}
                    onRequestSkip={() => setHasAnimatedFirst(true)}
                    onComplete={() => setHasAnimatedFirst(true)}
                    onSolveInEditor={handleApplyGeneratedProblem}
                  />
                ) : !problemInfo && !liveGeneratedProblem ? (
                  <div className="p-6 space-y-4">
                    <Skeleton className="h-7 w-48 rounded-md" />
                    <div className="flex gap-2">
                      <Skeleton className="h-6 w-16 rounded-full" />
                      <Skeleton className="h-6 w-20 rounded-full" />
                      <Skeleton className="h-6 w-24 rounded-full" />
                    </div>
                    <Skeleton className="h-32 w-full rounded-md mt-6" />
                    <Skeleton className="h-28 w-full rounded-md mt-4" />
                  </div>
                ) : null}
                {!liveGeneratedProblem && problemInfo && currentTab === "description" && (
                  <ProblemPageDescription problemInfo={problemInfo} session={session} />
                )}
                {problemInfo && currentTab === "editorial" && (
                  <div className="p-6 text-xs text-neutral-700 dark:text-neutral-300 space-y-4">
                    <h2 className="text-base font-bold text-neutral-900 dark:text-white">Editorial Approach</h2>
                    <p className="leading-relaxed">
                      To solve this problem with optimal time and space complexity, consider a two-pointer or hash-map lookup approach to reduce search time from \(O(N^2)\) to \(O(N)\).
                    </p>
                  </div>
                )}
                {problemInfo && currentTab === "solutions" && (
                  <ProblemPageSoluction problemId={problemId} />
                )}
                {problemInfo && currentTab === "submissions" && (
                  <ProblemPageSubmission
                    theme={resolvedTheme}
                    problemInfo={problemInfo}
                    setCurrentTab={setCurrentTab}
                    setSubmissionOutput={setSubmissionOutput}
                  />
                )}
              </div>
              <ProblemSideFooter />
            </ResizablePanel>

            <ResizableHandle />

            {/* Column 2: Middle Panel (Code Editor + Testcase/Test Result Console) */}
            <ResizablePanel defaultSize={42} minSize={25} className="overflow-hidden">
              <ResizablePanelGroup direction="vertical" className="w-full h-full">
                {/* Top: Code Editor */}
                <ResizablePanel
                  defaultSize={60}
                  minSize={25}
                  className="rounded-lg overflow-hidden border border-border bg-card shadow-sm"
                >
                  <ProblemPageCodeEditor
                    theme={resolvedTheme}
                    selectedLanguage={selectedLanguage}
                    setSelectedLanguage={setSelectedLanguage}
                    setSelectedLanguageCode={setSelectedLanguageCode}
                    sourceCode={sourceCode}
                    setSourceCode={setSourceCode}
                    problemId={problemId}
                    problemInfo={problemInfo}
                    isNoteOpen={isNoteOpen}
                    activeEditorTab={activeEditorTab}
                    setActiveEditorTab={setActiveEditorTab}
                    onCloseNote={() => {
                      setIsNoteOpen(false);
                      setActiveEditorTab('code');
                    }}
                  />
                </ResizablePanel>

                <ResizableHandle />

                {/* Bottom: Testcase & Test Result Console */}
                <ResizablePanel
                  defaultSize={40}
                  minSize={20}
                  className="rounded-lg overflow-hidden border border-border bg-card shadow-sm"
                >
                  <ProblemPageTestResult
                    codeOutput={codeOutput}
                    isCodeRunning={isCodeRunning}
                    theme={resolvedTheme}
                    problemInfo={problemInfo || (liveGeneratedProblem ? {
                      ...liveGeneratedProblem,
                      testCases: liveGeneratedProblem.testCases?.visible || liveGeneratedProblem.testCases || [],
                    } as any : null)}
                    session={session}
                    submissionOutput={submissionOutput}
                    setSubmissionOutput={setSubmissionOutput}
                    activeConsoleTab={consoleTab}
                    setActiveConsoleTab={setConsoleTab}
                  />
                </ResizablePanel>
              </ResizablePanelGroup>
            </ResizablePanel>

            <ResizableHandle />

            {/* Column 3: Right Panel */}
            <ResizablePanel defaultSize={30} minSize={20} className="overflow-hidden">
              <ProblemPageRightPanel
                layout={currentLayout}
                problemId={problemId}
                problemInfo={problemInfo}
                sourceCode={sourceCode}
                setSourceCode={setSourceCode}
                theme={resolvedTheme}
                onClose={() => handleSelectLayout('default')}
              />
            </ResizablePanel>
          </ResizablePanelGroup>
        ) : (
          /* 2-Column Layout (Default & Focus Modes) */
          <ResizablePanelGroup key={layoutKey} direction="horizontal" className="w-full h-full">
            {/* Left Panel: Description & Community Tabs */}
            <ResizablePanel
              defaultSize={panelSizes.left}
              minSize={15}
              className="rounded-lg overflow-hidden border border-border bg-card flex flex-col shadow-sm"
            >
              <ProblemPageNavigation
                currentTab={currentTab}
                setCurrentTab={setCurrentTab}
                isAskAiOpen={isAskAiOpen}
                onCloseAskAi={handleCloseAskAi}
                hasBuilderHud={Boolean(liveGeneratedProblem)}
                showBuilderHud={showBuilderHud}
                onToggleBuilderHud={() => setShowBuilderHud((prev) => !prev)}
              />
              <div className="flex-1 overflow-y-auto min-h-0 bg-card">
                {(liveGeneratedProblem || isLiveGenerating) && currentTab === "description" ? (
                  <GammaProblemCanvas
                    problem={liveGeneratedProblem}
                    isGenerating={isLiveGenerating}
                    skipAnimation={activeGeneratedIndex > 0 || hasAnimatedFirst}
                    showHud={showBuilderHud}
                    onRequestSkip={() => setHasAnimatedFirst(true)}
                    onComplete={() => setHasAnimatedFirst(true)}
                    onSolveInEditor={handleApplyGeneratedProblem}
                  />
                ) : !problemInfo && !liveGeneratedProblem ? (
                  <div className="p-6 space-y-4">
                    <Skeleton className="h-7 w-48 rounded-md" />
                    <div className="flex gap-2">
                      <Skeleton className="h-6 w-16 rounded-full" />
                      <Skeleton className="h-6 w-20 rounded-full" />
                      <Skeleton className="h-6 w-24 rounded-full" />
                    </div>
                    <Skeleton className="h-32 w-full rounded-md mt-6" />
                    <Skeleton className="h-28 w-full rounded-md mt-4" />
                  </div>
                ) : null}
                {!liveGeneratedProblem && problemInfo && currentTab === "description" && (
                  <ProblemPageDescription problemInfo={problemInfo} session={session} />
                )}
                {problemInfo && currentTab === "editorial" && (
                  <div className="p-6 text-xs text-muted-foreground space-y-4">
                    <h2 className="text-base font-bold text-foreground">Editorial Approach</h2>
                    <p className="leading-relaxed">
                      To solve this problem with optimal time and space complexity, consider a two-pointer or hash-map lookup approach to reduce search time from O(N^2) to O(N).
                    </p>
                  </div>
                )}
                {problemInfo && currentTab === "solutions" && (
                  <ProblemPageSoluction problemId={problemId} />
                )}
                {(isAskAiOpen || currentTab === "askAi") && currentTab === "askAi" && (
                  <ProblemPageAiTab
                    sourceCode={sourceCode}
                    theme={resolvedTheme}
                    problemInfo={problemInfo}
                    onSwitchTab={setCurrentTab}
                    onApplyCode={(code) => {
                      setSourceCode(code);
                      toast.success("Applied code to Monaco Editor!");
                    }}
                  />
                )}
                {problemInfo && currentTab === "submissions" && (
                  <ProblemPageSubmission
                    theme={resolvedTheme}
                    problemInfo={problemInfo}
                    setCurrentTab={setCurrentTab}
                    setSubmissionOutput={setSubmissionOutput}
                  />
                )}
              </div>
              <ProblemSideFooter />
            </ResizablePanel>

            <ResizableHandle />

            {/* Right Panel: Split Vertically (Top: Editor, Bottom: Testcase/Test Result Console) */}
            <ResizablePanel defaultSize={panelSizes.right} minSize={25} className="overflow-hidden">
              <ResizablePanelGroup direction="vertical" className="w-full h-full">
                {/* Top: Code Editor */}
                <ResizablePanel
                  defaultSize={60}
                  minSize={25}
                  className="rounded-lg overflow-hidden border border-border bg-card shadow-sm"
                >
                  <ProblemPageCodeEditor
                    theme={resolvedTheme}
                    selectedLanguage={selectedLanguage}
                    setSelectedLanguage={setSelectedLanguage}
                    setSelectedLanguageCode={setSelectedLanguageCode}
                    sourceCode={sourceCode}
                    setSourceCode={setSourceCode}
                    problemId={problemId}
                    problemInfo={problemInfo}
                    isNoteOpen={isNoteOpen}
                    activeEditorTab={activeEditorTab}
                    setActiveEditorTab={setActiveEditorTab}
                    onCloseNote={() => {
                      setIsNoteOpen(false);
                      setActiveEditorTab('code');
                    }}
                  />
                </ResizablePanel>

                <ResizableHandle />

                {/* Bottom: Testcase & Test Result Console */}
                <ResizablePanel
                  defaultSize={40}
                  minSize={20}
                  className="rounded-lg overflow-hidden border border-border bg-card shadow-sm"
                >
                  <ProblemPageTestResult
                    codeOutput={codeOutput}
                    isCodeRunning={isCodeRunning}
                    theme={resolvedTheme}
                    problemInfo={problemInfo}
                    session={session}
                    submissionOutput={submissionOutput}
                    setSubmissionOutput={setSubmissionOutput}
                    activeConsoleTab={consoleTab}
                    setActiveConsoleTab={setConsoleTab}
                  />
                </ResizablePanel>
              </ResizablePanelGroup>
            </ResizablePanel>
          </ResizablePanelGroup>
        )}
        </div>
        </div>
      </div>
    </div>
  );
}
