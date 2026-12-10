"use client";
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { timeAgoFunction } from '@/helpers/timeAgoFunction';
import { IProblem } from '@/models/Problem';
import { ApiResponse, codeSubmissionResultType } from '@/types/ApiResponse';
import axios from 'axios';
import { ArrowDownUp, Box, Check, CircleCheckBig, CircleQuestionMark, Funnel, Search, Shuffle, SquarePen } from 'lucide-react'
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner';

export default function page() {
  const { userId } = useParams()
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [allSubmissions, setAllSubmissions] = useState<codeSubmissionResultType[]>([]);
  const [filteredSubmissions, setFilteredSubmissions] = useState<codeSubmissionResultType[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchQuery(value);

    if (!value) {
      setFilteredSubmissions(allSubmissions);
      return;
    }

    const filtered = allSubmissions.filter(submission =>
      (submission.problemId as IProblem).title.toLowerCase().includes(value.toLowerCase())
    );
    setFilteredSubmissions(filtered);
  }

  const handleReverseArray = () => {
    setFilteredSubmissions([...filteredSubmissions].reverse());
  }

  const fetchAllSubmisssions = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await axios.post<ApiResponse>("/api/code/get-user-allsubmissions", { userId });

      setAllSubmissions(res.data.submissions as codeSubmissionResultType[] || []);
      setFilteredSubmissions(res.data.submissions as codeSubmissionResultType[] || []);

    } catch (error) {
      if (axios.isAxiosError(error) && error.response) {
        console.log("Problem occur while fetching all submissions: ", error.response.data.message)
        toast.error(error.response.data.message || "Problem occur while fetching all submissions")
      } else {
        console.log("Error while fetching all submissions: ", error);
        toast.error("Error while fetching all submissions");
      }
    } finally {
      setIsLoading(false);
    }
  }, [userId, setAllSubmissions, setFilteredSubmissions]);

  useEffect(() => {
    fetchAllSubmisssions()
  }, [fetchAllSubmisssions]);

  return (
    <div className='w-full min-h-[calc(100vh-3rem)] lg:h-[calc(100vh-3rem)] flex flex-col lg:flex-row'>
      <div className="w-full lg:w-[75%] lg:h-full pt-2 pb-4 px-4 sm:px-8 lg:px-12">
        <div className="w-full py-2 mt-4 flex flex-wrap justify-between items-center gap-3 border-b border-border">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <h1 className='px-4 py-1.5 customBackground rounded-md font-medium'>Submissions</h1>
            <h1 className='px-4 py-1.5 transition-all duration-300 cursor-pointer hover:bg-[var(--card)] rounded-md text-muted-foreground'>Career</h1>
            <h1 className='px-4 py-1.5 transition-all duration-300 cursor-pointer hover:bg-[var(--card)] rounded-md text-muted-foreground'>Contest</h1>
            <h1 className='px-4 py-1.5 transition-all duration-300 cursor-pointer hover:bg-[var(--card)] rounded-md text-muted-foreground'>Compensation</h1>
            <h1 className='px-4 py-1.5 transition-all duration-300 cursor-pointer hover:bg-[var(--card)] rounded-md text-muted-foreground'>Feedback</h1>
            <h1 className='px-4 py-1.5 transition-all duration-300 cursor-pointer hover:bg-[var(--card)] rounded-md text-muted-foreground'>Interview</h1>
          </div>
          <Link href="/problems">
            <Button className='font-semibold cursor-pointer'><SquarePen className='w-4 h-4 mr-1.5' /> Solve More</Button>
          </Link>
        </div>
        <div className="w-full py-3 flex justify-between items-center gap-3">
          <div className="flex items-center gap-2 sm:gap-4 flex-1 min-w-0">
            <div className="flex-1 sm:flex-none sm:w-[20rem] rounded-full overflow-hidden flex gap-1.5 items-center px-3.5 bg-input">
              <Search className='w-4 h-4 text-muted-foreground shrink-0' />
              <Input onChange={handleSearch} placeholder='Search submissions' className='customTransparent border-none outline-none focus-visible:ring-[0px]' value={searchQuery} />
            </div>
            <Button onClick={handleReverseArray} variant="outline" aria-label="Reverse order" className='rounded-full w-9 h-9 cursor-pointer shrink-0'><ArrowDownUp className='w-4 h-4 text-muted-foreground' /></Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" aria-label="Filter by difficulty" className='rounded-full w-9 h-9 cursor-pointer shrink-0'><Funnel className='w-4 h-4 text-muted-foreground' /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem className='justify-between'>Easy</DropdownMenuItem>
                <DropdownMenuItem className='justify-between'>Medium</DropdownMenuItem>
                <DropdownMenuItem className='justify-between'>Hard</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <Shuffle className='w-4 h-4 text-muted-foreground hidden sm:block' />
        </div>
        <ScrollArea className="w-full lg:h-[calc(100vh-12rem)] pr-2">
          {isLoading && <div>
            <Skeleton className='w-full h-11'></Skeleton>
            <Skeleton className='w-full h-11 my-2'></Skeleton>
            <Skeleton className='w-full h-11'></Skeleton>
          </div>}
          {!isLoading && [...filteredSubmissions].reverse().map((ele, index) =>
            <Link key={ele._id?.toString() || index} href={`/submission/${ele._id}`}>
              <div className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded cursor-pointer hover:bg-accent/60 transition-colors ${index % 2 == 0 ? 'bg-[var(--sidebar-accent)]' : ''}`}>
                <h2 className="font-semibold flex gap-3 items-center min-w-0 truncate text-sm sm:text-base"><CircleCheckBig className='w-4 h-4 text-green-500 shrink-0' /> <span className="truncate">{(ele.problemId as IProblem).title}</span></h2>
                <p className="text-muted-foreground text-xs sm:text-sm font-medium shrink-0">{timeAgoFunction(ele.createdAt as Date)}</p>
              </div>
            </Link>
          )}

        </ScrollArea>

      </div>
      <div className="w-full lg:w-[25%] lg:h-full flex flex-col items-center justify-center px-4 py-4">
        <div className="p-3 border border-border w-full max-w-sm rounded-md customBackground">
          <Calendar className='w-full customBackground' />
          <div className="border border-border bg-muted/60 rounded-lg p-3 mt-3">
            <div className="flex justify-between items-center">
              <h3 className="text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1.5 text-sm">Weekly Premium <CircleQuestionMark className='w-4 h-4' /></h3>
              <p className="text-xs text-muted-foreground">3 days left</p>
            </div>
            <div className="flex justify-around mt-4">
              <h3 className="bg-amber-500 text-black px-2 py-1 font-semibold text-xs rounded-full cursor-pointer">W1</h3>
              <h3 className="hover:bg-amber-500 hover:text-black transition-all duration-300 px-2 py-1 font-semibold text-xs rounded-full cursor-pointer text-muted-foreground">W2</h3>
              <h3 className="hover:bg-amber-500 hover:text-black transition-all duration-300 px-2 py-1 font-semibold text-xs rounded-full cursor-pointer text-muted-foreground">W3</h3>
              <h3 className="hover:bg-amber-500 hover:text-black transition-all duration-300 px-2 py-1 font-semibold text-xs rounded-full cursor-pointer text-muted-foreground">W4</h3>
            </div>
            <div className="flex justify-between items-center mt-4 text-sm">
              <p className="flex gap-2 items-center"><Box className='w-4 h-4 text-emerald-500' /> 0 <span className="text-xs text-emerald-600 dark:text-emerald-400">Redeem</span></p>
              <p className="text-muted-foreground text-xs">Rules</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
