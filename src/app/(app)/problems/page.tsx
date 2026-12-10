"use client";
import CustomRadialChart from '@/components/CustomRadialChart';
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ArrowDownUp, Check, ExternalLink, Funnel, GitFork, GraduationCap, LibraryBig, Play, Plus, RotateCcw, Search, Shuffle, Star } from 'lucide-react'
import Link from 'next/link';
import React, { useEffect, useState } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
  easy: number,
  medium: number,
  hard: number
}

export default function page() {
  const [allProblems, setAllProblems] = useState<IProblem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingUserInfo, setLoadingUserInfo] = useState<boolean>(false);
  const [fullUserInfo, setFullUserInfo] = useState<IUser | null>(null);
  const { data: session, status } = useSession();
  const [totalLevelWiseProblem, setTotalLevelWiseProblem] = useState<LevelWiseProblemType>({
    easy: 0,
    medium: 0,
    hard: 0
  })
  const [userTotalLevelProblem, setUserTotalLevelProblem] = useState<LevelWiseProblemType>({
    easy: 0,
    medium: 0,
    hard: 0
  })
  const [filteredProblems, setFilteredProblems] = useState<IProblem[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [filter, setFilter] = useState<string>("");

  const problemColors = {
    "Easy": "text-[#00b8a3]",
    "Medium": "text-[#ffb800]",
    "Hard": "text-[#ff2d55]"
  }

  type problemColorsType = keyof typeof problemColors;

  useEffect(() => {
    const fetchAllProblems = async () => {
      setIsLoading(true);
      try {
        const res = await axios.get<ApiResponse>("/api/problem/all-problems");

        setAllProblems(res.data.allProblems || []);
        setFilteredProblems(res.data.allProblems || []);
        if (!res.data.success) return;
        const data = levelWiseProblemSeperate(res.data.allProblems as IProblem[]);
        setTotalLevelWiseProblem({
          easy: data.e, medium: data.m, hard: data.h
        })

      } catch (error) {
        if (axios.isAxiosError(error) && error.response) {
          console.log("Problem fetching route error: ", error.response.data.message);
          toast.error(error.response.data.message);
        } else {
          console.error("Error while fetching problem: ", error);
          toast.error("Error while fetch Problems");
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchAllProblems();
  }, []);

  useEffect(() => {
    const fetchUserInfo = async () => {
      setLoadingUserInfo(true);
      if (!session) return;

      try {
        const res = await axios.get<ApiResponse>(`/api/user/get-user?userId=${session?.user._id}`);

        setFullUserInfo(res.data.user || null);

        if (!res.data.success) return;
        const data = levelWiseProblemSeperate(res.data.user?.solvedQuestions as IProblem[]);

        setUserTotalLevelProblem({
          easy: data.e, medium: data.m, hard: data.h
        });

      } catch (error) {
        if (axios.isAxiosError(error) && error.response) {
          console.log("Problem while fetching user info: ", error.response.data.message);
          toast.error(error.response.data.message || "Problem while fetching user info");
        } else {
          console.error("Error while fetching user info: ", error);
          toast.error("Error while fetching user info");
        }
      } finally {
        setLoadingUserInfo(false);
      }
    }

    fetchUserInfo();
  }, [session]);

  const checkIsProblemSolvedOrnot = (problemId: string): boolean => {
    if (!fullUserInfo) return false;
    for (let i = 0; i < fullUserInfo.solvedQuestions.length; i++) {
      if ((fullUserInfo.solvedQuestions[i]._id as string | ObjectId).toString() === problemId) return true;
    }
    return false;
  }

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchQuery(value);

    if (!value) {
      setFilteredProblems(allProblems);
      return;
    }

    const filtered = allProblems.filter(problem =>
      problem.title.toLowerCase().includes(value.toLowerCase())
    );
    setFilteredProblems(filtered);
  };

  const handleFilterBtn = (level: string) => {
    const temp = filter === level ? "" : level;
    setFilter(temp);

    if (!temp) {
      setFilteredProblems(allProblems);
    } else {
      const filtered = allProblems.filter((problem) =>
        problem.level === temp
      )
      setFilteredProblems(filtered);
    }
  }

  const handleReverseArray = () => {
    let temp = [];
    for (let i = filteredProblems.length - 1; i >= 0; i--) {
      temp.push(filteredProblems[i]);
    }
    setFilteredProblems(temp);
  }

  return (
    <div className='w-full min-h-[calc(100vh-3rem)] lg:h-[calc(100vh-3rem)] flex flex-col lg:flex-row'>
      <div className="w-full lg:w-[15%] lg:h-full py-4 lg:py-6 px-4 border-b lg:border-b-0 lg:border-r border-border flex lg:block gap-2 overflow-x-auto">
        <div className="shrink-0 lg:w-full p-2 rounded lg:mb-3 flex items-center gap-3 hover:bg-[var(--sidebar-accent)] transition-all duration-300 cursor-pointer text-sm"><LibraryBig className='w-4 h-4' /> Library</div>
        <div className="shrink-0 lg:w-full p-2 rounded lg:mb-3 flex items-center gap-3 hover:bg-[var(--sidebar-accent)] transition-all duration-300 cursor-pointer text-sm"><GraduationCap className='w-4 h-4' /> Study Plan</div>
        <div className='hidden lg:block w-full border-t border-border mb-4 mt-8'></div>
        <div className="shrink-0 lg:w-full p-2 rounded lg:mb-3 flex items-center justify-between gap-2 hover:bg-[var(--sidebar-accent)] transition-all duration-300 cursor-pointer text-muted-foreground text-sm">My List <Plus className='w-4 h-4' /></div>
        <div className="shrink-0 lg:w-full p-2 rounded lg:mb-3 flex items-center gap-3 hover:bg-[var(--sidebar-accent)] transition-all duration-300 cursor-pointer text-sm"><Star className='w-4 h-4' /> Favorite</div>
      </div>
      <div className="w-full lg:w-[35%] lg:h-full py-4 px-4 sm:px-6 lg:px-8">
        <div className="w-full h-full bg-[var(--sidebar-accent)] rounded-md p-5 sm:p-6 flex flex-col gap-2">
          <img src="/qode-logo.png" alt="Qode" className="w-16 h-16 object-contain rounded-md" />
          <h2 className="text-2xl font-semibold">All Problems</h2>
          <p className="text-muted-foreground text-sm mb-2">Qode • {allProblems.length} questions • {fullUserInfo?.solvedQuestions.length || 0} solved</p>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-2">
            <Button className='rounded-full font-semibold w-32 text-base flex items-center h-10 cursor-pointer'><Play className='w-4 h-4 mr-1.5' /> Practice</Button>
            <Button variant="outline" aria-label="Favorite" className='rounded-full w-10 h-10 cursor-pointer'><Star className='w-4 h-4 text-muted-foreground' /></Button>
            <Button variant="outline" aria-label="Open" className='rounded-full w-10 h-10 cursor-pointer'><ExternalLink className='w-4 h-4 text-muted-foreground' /></Button>
            <Button variant="outline" aria-label="Fork" className='rounded-full w-10 h-10 cursor-pointer'><GitFork className='w-4 h-4 text-muted-foreground' /></Button>
          </div>
          <p className="text-muted-foreground text-sm border-b border-border pb-4">Updated 15 days ago</p>
          <div className="w-full flex items-center justify-between">
            <h2 className="font-semibold mb-4">Progress</h2>
            <RotateCcw className='w-4 h-4 text-muted-foreground' />
          </div>
          <div className="w-full h-60 flex gap-2">
            <div className="w-[70%] h-full bg-[var(--popover)] rounded-md overflow-hidden">
              {(!loadingUserInfo && !isLoading) && <CustomRadialChart totalLevelWiseProblem={totalLevelWiseProblem} userTotalLevelProblem={userTotalLevelProblem} />}
            </div>
            <div className="w-[30%] h-full flex flex-col gap-2">
              <div className="w-full h-[33.3%] bg-[var(--popover)] rounded-md flex justify-center items-center flex-col font-semibold text-sm">
                <h3 className="text-green-600 dark:text-green-400">Easy</h3>
                <h3 className="">{userTotalLevelProblem.easy}/{totalLevelWiseProblem.easy}</h3>
              </div>
              <div className="w-full h-[33.3%] bg-[var(--popover)] rounded-md flex justify-center items-center flex-col font-semibold text-sm">
                <h3 className="text-amber-600 dark:text-amber-400">Med.</h3>
                <h3 className="">{userTotalLevelProblem.medium}/{totalLevelWiseProblem.medium}</h3>
              </div>
              <div className="w-full h-[33.3%] bg-[var(--popover)] rounded-md flex justify-center items-center flex-col font-semibold text-sm">
                <h3 className="text-rose-600 dark:text-rose-400">Hard</h3>
                <h3 className="">{userTotalLevelProblem.hard}/{totalLevelWiseProblem.hard}</h3>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="w-full lg:w-1/2 lg:h-full">
        <div className="w-full py-3 flex flex-wrap justify-between items-center gap-3 px-4 sm:pr-8">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <div className="flex-1 sm:flex-none sm:w-[20rem] rounded-full overflow-hidden flex gap-1.5 items-center px-3.5 bg-input">
              <Search className='w-4 h-4 text-muted-foreground shrink-0' />
              <Input onChange={handleSearch} placeholder='Search questions' className='customTransparent border-none outline-none focus-visible:ring-[0px]' value={searchQuery} />
            </div>
            <Button onClick={handleReverseArray} variant="outline" aria-label="Reverse order" className='rounded-full w-9 h-9 cursor-pointer shrink-0'><ArrowDownUp className='w-4 h-4 text-muted-foreground' /></Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" aria-label="Filter by difficulty" className='rounded-full w-9 h-9 cursor-pointer shrink-0'><Funnel className='w-4 h-4 text-muted-foreground' /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => handleFilterBtn("Easy")} className='justify-between'>Easy {filter === "Easy" && <Check className='w-4 h-4' />}</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleFilterBtn("Medium")} className='justify-between'>Medium {filter === "Medium" && <Check className='w-4 h-4' />}</DropdownMenuItem>
                <DropdownMenuItem className='justify-between' onClick={() => handleFilterBtn("Hard")}>Hard {filter === "Hard" && <Check className='w-4 h-4' />}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <Shuffle className='w-4 h-4 text-muted-foreground hidden sm:block' />
        </div>
        <ScrollArea className="w-full lg:h-[calc(100%-4.5rem)] flex flex-col px-4 pb-4">
          {isLoading &&
            <div className="w-full">
              <Skeleton className="w-full h-12 flex items-center gap-2 px-4 rounded-md mb-2"></Skeleton>
              <Skeleton className="w-full h-12 flex items-center gap-2 px-4 rounded-md mb-2"></Skeleton>
              <Skeleton className="w-full h-12 flex items-center gap-2 px-4 rounded-md mb-2"></Skeleton>
            </div>
          }
          {(filteredProblems.length > 0 && !isLoading) && filteredProblems.map((problem, index) =>
            <Link key={problem._id?.toString() || index} href={`/problem/${problem._id}`}>
              <div className={`w-full min-h-12 py-2 flex items-center gap-2 px-3 sm:px-4 rounded-md hover:bg-accent/60 transition-colors ${index % 2 === 0 ? 'bg-[var(--sidebar-accent)]' : ''}`}>
                <span className="w-6 shrink-0 flex justify-center">{checkIsProblemSolvedOrnot(problem._id as string) && <Check className='w-4 h-4 text-[#00b8a3]' />}</span>
                <span className="flex-1 font-semibold text-sm sm:text-base truncate">{problem.title}</span>
                <span className={`shrink-0 text-xs sm:text-sm font-medium ${problemColors[problem.level as problemColorsType]}`}>{problem.level}</span>
              </div>
            </Link>
          )}
        </ScrollArea>
      </div>
    </div>
  )
}
