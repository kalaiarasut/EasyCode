"use client";
import DiscussPageSideBox from '@/components/DiscussPageSideBox';
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/helpers/formatDate';
import { ISolution } from '@/models/Solution';
import { IUser } from '@/models/User';
import { ApiResponse } from '@/types/ApiResponse';
import axios from 'axios';
import { ArrowBigUp, Eye, MessageCircle, SquarePen } from 'lucide-react'
import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner';

export default function page() {
  const [allSolutions, setAllSolutions] = useState<ISolution[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const fetchAllSolutions = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await axios.get<ApiResponse>("/api/solution/all-solutions");

      setAllSolutions(res.data.solutions as ISolution[] || [])
    } catch (error) {
      if (axios.isAxiosError(error) && error.response) {
        toast.error(error.response.data.message || "Problem occur while fetching all solutoins")
        console.log("Problem occur while fetching all solutions: ", error.response.data.message);
      } else {
        toast.error("Error while fetching all solutions")
        console.log("Error while fetching all solutions: ", error);
      }
    } finally {
      setIsLoading(false);
    }
  }, [setAllSolutions])

  useEffect(() => {
    fetchAllSolutions()
  }, [fetchAllSolutions])

  return (
    <div className='w-full min-h-[calc(100vh-4rem)] flex flex-col lg:flex-row'>
      <div className="w-full lg:w-[80%] flex justify-center pt-6 lg:pt-8 px-4 sm:px-6">
        <div className="w-full max-w-5xl h-full">
          <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="h-32 sm:h-44 rounded overflow-hidden">
              <img src="/discuss4.png" alt="Community discussions" className="w-full h-full object-cover" />
            </div>
            <div className="h-32 sm:h-44 rounded overflow-hidden hidden sm:block">
              <img src="/discuss3.jpeg" alt="Algorithm notes" className="w-full h-full object-cover" />
            </div>
            <div className="h-32 sm:h-44 rounded overflow-hidden hidden sm:block">
              <img src="/discuss2.png" alt="Engineering interviews" className="w-full h-full object-cover" />
            </div>
          </div>
          <div className="w-full mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <h1 className='px-3 sm:px-4 py-1.5 h-9 sm:h-10 customBackground rounded-md text-sm sm:text-base flex items-center'>For You</h1>
              <h1 className='px-3 sm:px-4 py-1.5 h-9 sm:h-10 transition-all duration-300 cursor-pointer hover:bg-[var(--card)] rounded-md text-sm sm:text-base flex items-center'>Career</h1>
              <h1 className='px-3 sm:px-4 py-1.5 h-9 sm:h-10 transition-all duration-300 cursor-pointer hover:bg-[var(--card)] rounded-md text-sm sm:text-base flex items-center'>Contest</h1>
              <h1 className='px-3 sm:px-4 py-1.5 h-9 sm:h-10 transition-all duration-300 cursor-pointer hover:bg-[var(--card)] rounded-md text-sm sm:text-base flex items-center'>Compensation</h1>
              <h1 className='px-3 sm:px-4 py-1.5 h-9 sm:h-10 transition-all duration-300 cursor-pointer hover:bg-[var(--card)] rounded-md text-sm sm:text-base flex items-center'>Feedback</h1>
              <h1 className='px-3 sm:px-4 py-1.5 h-9 sm:h-10 transition-all duration-300 cursor-pointer hover:bg-[var(--card)] rounded-md text-sm sm:text-base flex items-center'>Interview</h1>
            </div>
            <Button className='font-semibold cursor-pointer gap-1.5'><SquarePen className='w-4 h-4' /> Create</Button>
          </div>

          <ScrollArea className="w-full mt-4 py-2 lg:h-[calc(100vh-20rem)]">
            {isLoading &&
              <>
                <div className="w-full flex gap-4 cursor-pointer">
                  <Skeleton className="w-10 h-10 rounded-full"></Skeleton>
                  <div className="w-[90%] border-b-2 pb-4">
                    <Skeleton className='w-36 h-6'></Skeleton>
                    <Skeleton className='w-full h-10 my-4'></Skeleton>
                    <Skeleton className='w-[95%] h-12'></Skeleton>
                    <Skeleton className='w-40 h-8 my-4'></Skeleton>
                  </div>
                </div>
                <div className="w-full flex gap-4 cursor-pointer mt-3">
                  <Skeleton className="w-10 h-10 rounded-full"></Skeleton>
                  <div className="w-[90%] border-b-2 pb-4">
                    <Skeleton className='w-36 h-6'></Skeleton>
                    <Skeleton className='w-full h-10 my-4'></Skeleton>
                    <Skeleton className='w-[95%] h-12'></Skeleton>
                    <Skeleton className='w-40 h-8 my-4'></Skeleton>
                  </div>
                </div>
              </>
            }
            {!isLoading && <div className="w-full flex gap-4 cursor-pointer">
              <div className="w-8 h-8 rounded-full bg-card overflow-hidden border border-border shrink-0 flex items-center justify-center p-1">
                <img src="/qode-logo.png" alt="Qode" className="w-full h-full object-contain" />
              </div>
              <div className="w-[90%] border-b border-border pb-4">
                <p className="text-sm text-muted-foreground">Qode {formatDate(new Date())}</p>
                <h2 className="font-semibold text-xl my-2">Qode&apos;s Thanksgiving Sale Is Now Live! Get $40 OFF - Your Final Offer of The Year</h2>
                <p className="text-sm text-muted-foreground">Unlock full workspace features, interview prep tracks, and guided algorithm explanations across all difficulty levels.</p>
                <div className="flex items-center gap-6 mt-4 text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <ArrowBigUp className='w-4 h-4' />
                    <p className="text-sm">300</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Eye className='w-4 h-4' />
                    <p className="text-sm">300</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <MessageCircle className='w-4 h-4' />
                    <p className="text-sm">300</p>
                  </div>
                </div>
              </div>
            </div>
            }

            {(allSolutions.length > 0 && !isLoading) && allSolutions.map((ele, index) =>
              <div key={index} className="w-full flex gap-4 mt-6 cursor-pointer">
                <div className="w-8 h-8 rounded-full bg-card overflow-hidden border border-border shrink-0">
                  <Link href={`/dashboard/${ele.userId._id}`}>
                    <img src={(ele.userId as IUser).avatar} alt={(ele.userId as IUser).username || "Author avatar"} className="w-full h-full object-cover" />
                  </Link>
                </div>
                <div className="w-[90%] border-b border-border pb-4">
                  <Link href={`/solution-post/${ele._id}`} key={index}>
                    <p className="text-sm text-muted-foreground">Qode {formatDate(ele.createdAt as Date)}</p>
                    <h2 className="font-semibold text-xl my-2">{ele.title}</h2>
                    <p className="text-sm text-muted-foreground line-clamp-2">{ele.explanation.split("Explanation:\n\n")[1]}</p>
                    <div className="flex items-center gap-6 mt-4 text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <ArrowBigUp className='w-4 h-4' />
                        <p className="text-sm">300</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Eye className='w-4 h-4' />
                        <p className="text-sm">300</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <MessageCircle className='w-4 h-4' />
                        <p className="text-sm">300</p>
                      </div>
                    </div>
                  </Link>
                </div>
              </div>
            )}
          </ScrollArea>
        </div>
      </div>
      <DiscussPageSideBox />
    </div>
  )
}
