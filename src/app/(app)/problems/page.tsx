"use client";
import CustomRadialChart from '@/components/CustomRadialChart';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  ArrowDownUp,
  Check,
  ExternalLink,
  FolderCode,
  Funnel,
  GitFork,
  GraduationCap,
  LibraryBig,
  Play,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Star,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useMemo, useState } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { IProblem } from '@/models/Problem';
import axios from 'axios';
import { ApiResponse } from '@/types/ApiResponse';
import { toast } from 'sonner';
import { useSession } from 'next-auth/react';
import { IUser } from '@/models/User';
import { Skeleton } from '@/components/ui/skeleton';
import { levelWiseProblemSeperate } from '@/helpers/levelWiseProblemSeparate';
import { ObjectId } from 'mongoose';

export interface LevelWiseProblemType {
  easy: number;
  medium: number;
  hard: number;
}

type SidebarFolder = 'library' | 'generations' | 'study-plan' | 'favorites';

interface ProblemListRow {
  _id: string;
  id?: string;
  title: string;
  level: 'Easy' | 'Medium' | 'Hard' | string;
  topics?: string | string[];
  created_by?: string | null;
  created_at?: string;
  frontend_id?: number | null;
  isGenerated?: boolean;
}

const PROBLEMS_CACHE_KEY = 'easycode_problems_summary_cache_v2';
const MY_GENERATIONS_KEY = 'easycode_my_generations';

export default function ProblemsPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const currentUserId = (session?.user as any)?._id || (session?.user as any)?.id || null;

  const [catalogProblems, setCatalogProblems] = useState<ProblemListRow[]>([]);
  const [myGeneratedProblems, setMyGeneratedProblems] = useState<ProblemListRow[]>([]);
  const [activeFolder, setActiveFolder] = useState<SidebarFolder>('library');
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadingUserInfo, setLoadingUserInfo] = useState<boolean>(false);
  const [fullUserInfo, setFullUserInfo] = useState<IUser | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterLevel, setFilterLevel] = useState<string>('');
  const [reversed, setReversed] = useState<boolean>(false);

  const problemColors: Record<string, string> = {
    Easy: 'text-[#00b8a3]',
    Medium: 'text-[#ffb800]',
    Hard: 'text-[#ff2d55]',
  };

  // Helper to read locally stored user generations
  const readLocalGenerations = (): ProblemListRow[] => {
    try {
      const raw = localStorage.getItem(MY_GENERATIONS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map((item: any) => ({
        _id: item.id || item._id,
        id: item.id || item._id,
        title: item.title || 'Generated Problem',
        level: item.level || 'Medium',
        topics: item.topics || [],
        created_at: item.created_at,
        isGenerated: true,
      }));
    } catch {
      return [];
    }
  };

  useEffect(() => {
    // 1. Instant hydration from local cache for near-zero load latency
    try {
      const favRaw = localStorage.getItem('easycode_favorite_problems');
      if (favRaw) {
        setFavoriteIds(new Set(JSON.parse(favRaw)));
      }
      const localGens = readLocalGenerations();
      if (localGens.length > 0) {
        setMyGeneratedProblems(localGens);
      }

      const cachedRaw = localStorage.getItem(PROBLEMS_CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (Array.isArray(cached?.catalog) && cached.catalog.length > 0) {
          setCatalogProblems(cached.catalog);
          if (Array.isArray(cached?.generated)) {
            const localIds = new Set(localGens.map((g) => g._id));
            const mergedMap = new Map<string, ProblemListRow>();
            localGens.forEach((g) => mergedMap.set(g._id, g));
            cached.generated.forEach((g: ProblemListRow) => {
              if ((currentUserId && g.created_by === currentUserId) || localIds.has(g._id)) {
                mergedMap.set(g._id, g);
              }
            });
            setMyGeneratedProblems(Array.from(mergedMap.values()));
          }
          setIsLoading(false);
        }
      }
    } catch {}

    // 2. Refresh lightweight list from API in background
    const fetchAllProblems = async () => {
      try {
        const url = currentUserId
          ? `/api/problem/all-problems?userId=${encodeURIComponent(currentUserId)}`
          : '/api/problem/all-problems';
        const res = await axios.get<ApiResponse & { generatedProblems?: ProblemListRow[] }>(url);
        if (!res.data.success) return;

        const catalog: ProblemListRow[] = (res.data.allProblems as any[]) || [];
        const dbGenerated: ProblemListRow[] = res.data.generatedProblems || [];
        const localGens = readLocalGenerations();
        const localIds = new Set(localGens.map((g) => g._id));

        const mergedGenMap = new Map<string, ProblemListRow>();
        // Keep DB rows belonging to this user or tracked locally first
        for (const g of dbGenerated) {
          if ((currentUserId && g.created_by === currentUserId) || localIds.has(g._id)) {
            mergedGenMap.set(g._id, { ...g, isGenerated: true });
          }
        }
        // Include any local-only generations
        for (const lg of localGens) {
          if (!mergedGenMap.has(lg._id)) {
            mergedGenMap.set(lg._id, lg);
          }
        }

        const mergedGens = Array.from(mergedGenMap.values()).sort((a, b) => {
          const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
          const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
          return tb - ta;
        });

        setCatalogProblems(catalog);
        setMyGeneratedProblems(mergedGens);

        try {
          localStorage.setItem(
            PROBLEMS_CACHE_KEY,
            JSON.stringify({ catalog, generated: dbGenerated, ts: Date.now() })
          );
        } catch {}
      } catch (error) {
        if (axios.isAxiosError(error) && error.response) {
          toast.error(error.response.data.message);
        } else {
          console.error('Error while fetching problems:', error);
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchAllProblems();
  }, [currentUserId]);

  useEffect(() => {
    const fetchUserInfo = async () => {
      if (!currentUserId) {
        setLoadingUserInfo(false);
        return;
      }
      setLoadingUserInfo(true);
      try {
        const res = await axios.get<ApiResponse>(`/api/user/get-user?userId=${currentUserId}`);
        setFullUserInfo(res.data.user || null);
      } catch (error) {
        console.error('Error while fetching user info:', error);
      } finally {
        setLoadingUserInfo(false);
      }
    };

    fetchUserInfo();
  }, [currentUserId]);

  const checkIsProblemSolvedOrnot = (problemId: string): boolean => {
    if (!fullUserInfo) return false;
    for (let i = 0; i < fullUserInfo.solvedQuestions.length; i++) {
      if ((fullUserInfo.solvedQuestions[i]._id as string | ObjectId).toString() === problemId) return true;
    }
    return false;
  };

  const activeSourceProblems = useMemo(() => {
    if (activeFolder === 'generations') {
      return myGeneratedProblems;
    }
    if (activeFolder === 'favorites') {
      return [...myGeneratedProblems, ...catalogProblems].filter((p) => favoriteIds.has(p._id));
    }
    if (activeFolder === 'study-plan') {
      return catalogProblems.slice(0, 75);
    }
    return catalogProblems;
  }, [activeFolder, catalogProblems, myGeneratedProblems, favoriteIds]);

  const visibleProblems = useMemo(() => {
    let list = activeSourceProblems;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((p) => p.title.toLowerCase().includes(q));
    }
    if (filterLevel) {
      list = list.filter((p) => p.level === filterLevel);
    }
    return reversed ? [...list].reverse() : list;
  }, [activeSourceProblems, searchQuery, filterLevel, reversed]);

  const totalLevelWiseProblem = useMemo<LevelWiseProblemType>(() => {
    const data = levelWiseProblemSeperate(activeSourceProblems as unknown as IProblem[]);
    return { easy: data.e, medium: data.m, hard: data.h };
  }, [activeSourceProblems]);

  const userTotalLevelProblem = useMemo<LevelWiseProblemType>(() => {
    if (!fullUserInfo?.solvedQuestions) return { easy: 0, medium: 0, hard: 0 };
    const activeIds = new Set(activeSourceProblems.map((p) => p._id));
    const solvedInFolder = fullUserInfo.solvedQuestions.filter((sq: any) =>
      activeIds.has((sq._id || sq.id || '').toString())
    );
    const data = levelWiseProblemSeperate(solvedInFolder as unknown as IProblem[]);
    return { easy: data.e, medium: data.m, hard: data.h };
  }, [fullUserInfo, activeSourceProblems]);

  const getProblemHref = (problem: ProblemListRow) => {
    if (problem.id && problem.id.startsWith('local-gen-')) {
      return `/problem/new?genId=${encodeURIComponent(problem.id)}`;
    }
    if (problem._id && problem._id.startsWith('local-gen-')) {
      return `/problem/new?genId=${encodeURIComponent(problem._id)}`;
    }
    return `/problem/${problem._id}`;
  };

  const folderHeading =
    activeFolder === 'generations'
      ? 'My Generations'
      : activeFolder === 'favorites'
      ? 'Favorites'
      : activeFolder === 'study-plan'
      ? 'Study Plan'
      : 'All Problems';

  const handleToggleFavoriteCard = () => {
    if (visibleProblems.length === 0) return;
    const firstId = visibleProblems[0]._id;
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (next.has(firstId)) next.delete(firstId);
      else next.add(firstId);
      try {
        localStorage.setItem('easycode_favorite_problems', JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
  };

  const handlePracticeFirst = () => {
    if (visibleProblems.length > 0) {
      router.push(getProblemHref(visibleProblems[0]));
    } else {
      router.push('/workspace');
    }
  };

  const handleShuffleLaunch = () => {
    if (visibleProblems.length === 0) return;
    const randomProblem = visibleProblems[Math.floor(Math.random() * visibleProblems.length)];
    router.push(getProblemHref(randomProblem));
  };

  const sidebarItemClass = (active: boolean) =>
    `shrink-0 lg:w-full px-3 py-2 rounded-lg lg:mb-1.5 flex items-center justify-between gap-2.5 transition-colors cursor-pointer text-sm ${
      active
        ? 'bg-[var(--sidebar-accent)] font-semibold text-foreground'
        : 'text-muted-foreground hover:text-foreground hover:bg-[var(--sidebar-accent)]/60'
    }`;

  return (
    <div className="w-full min-h-[calc(100vh-3rem)] lg:h-[calc(100vh-3rem)] flex flex-col lg:flex-row">
      {/* Left Navigation Sidebar */}
      <div className="w-full lg:w-[16%] lg:h-full py-4 lg:py-6 px-3 border-b lg:border-b-0 lg:border-r border-border flex lg:block gap-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveFolder('library')}
          className={sidebarItemClass(activeFolder === 'library')}
        >
          <span className="flex items-center gap-2.5 truncate">
            <LibraryBig className="w-4 h-4 shrink-0" />
            <span>Library</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveFolder('study-plan')}
          className={sidebarItemClass(activeFolder === 'study-plan')}
        >
          <span className="flex items-center gap-2.5 truncate">
            <GraduationCap className="w-4 h-4 shrink-0" />
            <span>Study Plan</span>
          </span>
        </button>

        <div className="hidden lg:block w-full border-t border-border my-4" />

        <div className="hidden lg:flex items-center justify-between px-3 mb-2 text-xs font-medium text-muted-foreground">
          <span>My List</span>
          <Link
            href="/workspace"
            title="Generate new problems in Workspace"
            className="hover:text-foreground transition-colors"
          >
            <Plus className="w-4 h-4" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setActiveFolder('generations')}
          className={sidebarItemClass(activeFolder === 'generations')}
        >
          <span className="flex items-center gap-2.5 truncate">
            <FolderCode className="w-4 h-4 shrink-0 text-emerald-500" />
            <span>My Generations</span>
          </span>
          {myGeneratedProblems.length > 0 && (
            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              {myGeneratedProblems.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveFolder('favorites')}
          className={sidebarItemClass(activeFolder === 'favorites')}
        >
          <span className="flex items-center gap-2.5 truncate">
            <Star className="w-4 h-4 shrink-0" />
            <span>Favorite</span>
          </span>
        </button>
      </div>

      {/* Middle Summary Card */}
      <div className="w-full lg:w-[34%] lg:h-full py-4 px-4 sm:px-6 lg:px-8">
        <div className="w-full h-full bg-[var(--sidebar-accent)] rounded-md p-5 sm:p-6 flex flex-col gap-2">
          <div className="w-16 h-16 rounded-xl bg-background/80 border border-border flex items-center justify-center overflow-hidden">
            {activeFolder === 'generations' ? (
              <Sparkles className="w-7 h-7 text-emerald-500" />
            ) : (
              <img src="/qode-logo.png" alt="Qode" className="w-14 h-14 object-contain" />
            )}
          </div>
          <h2 className="text-2xl font-semibold">{folderHeading}</h2>
          <p className="text-muted-foreground text-sm mb-2">
            Qode • {activeSourceProblems.length} questions • {userTotalLevelProblem.easy + userTotalLevelProblem.medium + userTotalLevelProblem.hard} solved
          </p>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-2">
            <Button
              onClick={handlePracticeFirst}
              className="rounded-full font-semibold w-32 text-base flex items-center h-10 cursor-pointer"
            >
              <Play className="w-4 h-4 mr-1.5" /> Practice
            </Button>
            <Button
              variant="outline"
              onClick={handleToggleFavoriteCard}
              aria-label="Favorite"
              className="rounded-full w-10 h-10 cursor-pointer"
            >
              <Star className="w-4 h-4 text-muted-foreground" />
            </Button>
            <Button
              variant="outline"
              onClick={() => router.push('/workspace')}
              aria-label="Generate in Workspace"
              className="rounded-full w-10 h-10 cursor-pointer"
            >
              <ExternalLink className="w-4 h-4 text-muted-foreground" />
            </Button>
            <Button
              variant="outline"
              onClick={handleShuffleLaunch}
              aria-label="Random Problem"
              className="rounded-full w-10 h-10 cursor-pointer"
            >
              <GitFork className="w-4 h-4 text-muted-foreground" />
            </Button>
          </div>
          <p className="text-muted-foreground text-sm border-b border-border pb-4">
            {activeFolder === 'generations' ? 'AI problems created by you' : 'Synced live catalog'}
          </p>
          <div className="w-full flex items-center justify-between">
            <h2 className="font-semibold mb-4">Progress</h2>
            <RotateCcw
              onClick={() => {
                setSearchQuery('');
                setFilterLevel('');
                setReversed(false);
              }}
              className="w-4 h-4 text-muted-foreground cursor-pointer hover:text-foreground transition-colors"
            />
          </div>
          <div className="w-full h-60 flex gap-2">
            <div className="w-[70%] h-full bg-[var(--popover)] rounded-md overflow-hidden">
              {!loadingUserInfo && !isLoading && (
                <CustomRadialChart
                  totalLevelWiseProblem={totalLevelWiseProblem}
                  userTotalLevelProblem={userTotalLevelProblem}
                />
              )}
            </div>
            <div className="w-[30%] h-full flex flex-col gap-2">
              <div className="w-full h-[33.3%] bg-[var(--popover)] rounded-md flex justify-center items-center flex-col font-semibold text-sm">
                <h3 className="text-green-600 dark:text-green-400">Easy</h3>
                <h3>
                  {userTotalLevelProblem.easy}/{totalLevelWiseProblem.easy}
                </h3>
              </div>
              <div className="w-full h-[33.3%] bg-[var(--popover)] rounded-md flex justify-center items-center flex-col font-semibold text-sm">
                <h3 className="text-amber-600 dark:text-amber-400">Med.</h3>
                <h3>
                  {userTotalLevelProblem.medium}/{totalLevelWiseProblem.medium}
                </h3>
              </div>
              <div className="w-full h-[33.3%] bg-[var(--popover)] rounded-md flex justify-center items-center flex-col font-semibold text-sm">
                <h3 className="text-rose-600 dark:text-rose-400">Hard</h3>
                <h3>
                  {userTotalLevelProblem.hard}/{totalLevelWiseProblem.hard}
                </h3>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Problem Table */}
      <div className="w-full lg:w-1/2 lg:h-full">
        <div className="w-full py-3 flex flex-wrap justify-between items-center gap-3 px-4 sm:pr-8">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <div className="flex-1 sm:flex-none sm:w-[20rem] rounded-full overflow-hidden flex gap-1.5 items-center px-3.5 bg-input">
              <Search className="w-4 h-4 text-muted-foreground shrink-0" />
              <Input
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search questions"
                className="customTransparent border-none outline-none focus-visible:ring-[0px]"
                value={searchQuery}
              />
            </div>
            <Button
              onClick={() => setReversed((r) => !r)}
              variant="outline"
              aria-label="Reverse order"
              className="rounded-full w-9 h-9 cursor-pointer shrink-0"
            >
              <ArrowDownUp className="w-4 h-4 text-muted-foreground" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  aria-label="Filter by difficulty"
                  className="rounded-full w-9 h-9 cursor-pointer shrink-0"
                >
                  <Funnel className="w-4 h-4 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem
                  onClick={() => setFilterLevel((f) => (f === 'Easy' ? '' : 'Easy'))}
                  className="justify-between"
                >
                  Easy {filterLevel === 'Easy' && <Check className="w-4 h-4" />}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setFilterLevel((f) => (f === 'Medium' ? '' : 'Medium'))}
                  className="justify-between"
                >
                  Medium {filterLevel === 'Medium' && <Check className="w-4 h-4" />}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setFilterLevel((f) => (f === 'Hard' ? '' : 'Hard'))}
                  className="justify-between"
                >
                  Hard {filterLevel === 'Hard' && <Check className="w-4 h-4" />}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <button
            type="button"
            onClick={handleShuffleLaunch}
            title="Pick a random problem"
            className="p-1.5 rounded-full hover:bg-[var(--sidebar-accent)] transition-colors cursor-pointer hidden sm:block"
          >
            <Shuffle className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        <ScrollArea className="w-full lg:h-[calc(100%-4.5rem)] flex flex-col px-4 pb-4">
          {isLoading && catalogProblems.length === 0 && activeFolder !== 'generations' ? (
            <div className="w-full">
              <Skeleton className="w-full h-12 flex items-center gap-2 px-4 rounded-md mb-2" />
              <Skeleton className="w-full h-12 flex items-center gap-2 px-4 rounded-md mb-2" />
              <Skeleton className="w-full h-12 flex items-center gap-2 px-4 rounded-md mb-2" />
            </div>
          ) : visibleProblems.length === 0 ? (
            <div className="py-12 px-4 text-center text-sm text-muted-foreground space-y-3">
              {activeFolder === 'generations' ? (
                <>
                  <p>No generated problems in your library yet.</p>
                  <Link
                    href="/workspace"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary text-primary-foreground text-xs font-medium no-underline"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Generate Problems in Workspace</span>
                  </Link>
                </>
              ) : (
                <p>No problems match your current filter.</p>
              )}
            </div>
          ) : (
            visibleProblems.map((problem, index) => (
              <Link key={problem._id || index} href={getProblemHref(problem)}>
                <div
                  className={`w-full min-h-12 py-2 flex items-center gap-2 px-3 sm:px-4 rounded-md hover:bg-accent/60 transition-colors ${
                    index % 2 === 0 ? 'bg-[var(--sidebar-accent)]' : ''
                  }`}
                >
                  <span className="w-6 shrink-0 flex justify-center">
                    {checkIsProblemSolvedOrnot(problem._id) ? (
                      <Check className="w-4 h-4 text-[#00b8a3]" />
                    ) : problem.isGenerated ? (
                      <Sparkles className="w-3.5 h-3.5 text-emerald-500 opacity-80" />
                    ) : null}
                  </span>
                  <span className="flex-1 font-semibold text-sm sm:text-base truncate">
                    {problem.title}
                  </span>
                  <span
                    className={`shrink-0 text-xs sm:text-sm font-medium ${
                      problemColors[problem.level] || ''
                    }`}
                  >
                    {problem.level}
                  </span>
                </div>
              </Link>
            ))
          )}
        </ScrollArea>
      </div>
    </div>
  );
}
