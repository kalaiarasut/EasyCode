import React from 'react'
import ProfilePageLInearChart from './ProfilePageLInearChart'
import ProblemPageBarChart from './ProfilePageBarChart'
import { ArrowRight, ChevronRight, ClipboardList, FileText, MessageCircleMore, SquareCheckBig } from 'lucide-react'
import CustomContributorGraph from './CustomContributorGraph'
import { LevelWiseProblemType } from '@/app/(app)/problems/page'
import CustomRadialChart from './CustomRadialChart'
import { codeSubmissionResultType } from '@/types/ApiResponse'
import { IProblem } from '@/models/Problem'
import { timeAgoFunction } from '@/helpers/timeAgoFunction'
import Link from 'next/link'

export default function ProfilePageRightSection({ levelWiseSolvedQuestions, allQuestioinsLevelWise, allSubmissions }: { levelWiseSolvedQuestions: LevelWiseProblemType, allQuestioinsLevelWise: LevelWiseProblemType, allSubmissions: codeSubmissionResultType[] }) {
  console.log(allSubmissions)

  return (
    <div className="w-full lg:flex-1 min-w-0 h-full rounded-lg flex flex-col gap-4">
      <div className="customBackground border border-border flex flex-col md:flex-row w-full md:h-60 rounded-md">
        <div className="w-full md:w-1/2 h-56 md:h-full relative">
          <ProfilePageLInearChart />
        </div>
        <div className="border-t md:border-t-0 md:border-l border-border w-full md:w-1/2 h-56 md:h-full">
          <ProblemPageBarChart />
        </div>
      </div>
      <div className="flex flex-col md:flex-row gap-4 w-full md:h-56">
        <div className="customBackground border border-border w-full md:w-1/2 h-56 md:h-full rounded-md">
          <div className="w-full h-full flex gap-3 p-2">
            <div className="w-[75%] h-full bg-[var(--popover)] rounded-md overflow-hidden relative">
              <div className="absolute top-[35%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full">
                <CustomRadialChart totalLevelWiseProblem={allQuestioinsLevelWise} userTotalLevelProblem={levelWiseSolvedQuestions} />
              </div>
            </div>
            <div className="w-[25%] h-full flex flex-col gap-3">
              <div className="w-full h-[30%] bg-[var(--sidebar-accent)] rounded-md flex justify-center items-center flex-col font-semibold text-sm">
                <h3 className="text-green-600 dark:text-green-400">Easy</h3>
                <h3 className="">{levelWiseSolvedQuestions.easy}/{allQuestioinsLevelWise.easy}</h3>
              </div>
              <div className="w-full h-[30%] bg-[var(--sidebar-accent)] rounded-md flex justify-center items-center flex-col font-semibold text-sm">
                <h3 className="text-amber-600 dark:text-amber-400">Med.</h3>
                <h3 className="">{levelWiseSolvedQuestions.medium}/{allQuestioinsLevelWise.medium}</h3>
              </div>
              <div className="w-full h-[30%] bg-[var(--sidebar-accent)] rounded-md flex justify-center items-center flex-col font-semibold text-sm">
                <h3 className="text-rose-600 dark:text-rose-400">Hard</h3>
                <h3 className="">{levelWiseSolvedQuestions.hard}/{allQuestioinsLevelWise.hard}</h3>
              </div>
            </div>
          </div>
        </div>
        <div className="customBackground border border-border w-full md:w-1/2 h-56 md:h-full rounded-md py-3 px-4">
          <div className="flex w-full justify-between">
            <div className="">
              <p className='text-muted-foreground text-sm'>Badges</p>
              <h2 className="text-2xl font-semibold">3</h2>
            </div>
            <ArrowRight className='text-muted-foreground w-4 h-4' />
          </div>
          <div className="w-full h-24 flex gap-3 justify-center items-center">
            <img src="/badge1.png" alt="Badge 1" className="w-16 sm:w-20 h-16 sm:h-20 object-contain" />
            <img src="/badge2.png" alt="Badge 2" className="w-16 sm:w-20 h-16 sm:h-20 object-contain" />
            <img src="/badge3.png" alt="Badge 3" className="w-16 sm:w-20 h-16 sm:h-20 object-contain" />
          </div>
          <div className="">
            <p className="text-muted-foreground text-xs sm:text-sm">Most recent badges</p>
            <h2 className='font-semibold text-base sm:text-lg'>50 Days badge 2025</h2>
          </div>
        </div>
      </div>
      <div className="customBackground border border-border flex w-full h-60 rounded-md py-4 overflow-x-auto">
        <CustomContributorGraph />
      </div>
      <div className="customBackground border border-border flex flex-col w-full min-h-[24rem] rounded-md">
        <div className="w-full py-3 flex flex-wrap justify-between items-center gap-3 px-4 border-b border-border">
          <div className="flex flex-wrap items-center gap-2 text-muted-foreground text-sm">
            <div className="flex items-center gap-2 px-3 py-2 rounded cursor-pointer bg-[var(--sidebar-accent)] text-foreground font-medium">
              <ClipboardList className='w-4 h-4' />
              Recent AC
            </div>
            <div className="flex items-center gap-2 px-3 py-2 rounded cursor-pointer hover:text-foreground">
              <FileText className='w-4 h-4' />
              List
            </div>
            <div className="flex items-center gap-2 px-3 py-2 rounded cursor-pointer hover:text-foreground">
              <SquareCheckBig className='w-4 h-4' />
              Solutions
            </div>
            <div className="flex items-center gap-2 px-3 py-2 rounded cursor-pointer hover:text-foreground">
              <MessageCircleMore className='w-4 h-4' />
              Discuss
            </div>
          </div>
          <Link href={`/all-submissions/${allSubmissions[0]?.userId}`} className="flex gap-1 items-center text-sm text-muted-foreground hover:text-foreground cursor-pointer">
            <span>View all submissions</span>
            <ChevronRight className='w-4 h-4' />
          </Link>
        </div>

        <div className="w-full h-[calc(100%-5rem)] px-4 mt-2">
          {[...allSubmissions].reverse().slice(0, 8).map((ele, index) =>
            <Link href={`/submission/${ele._id}`} key={index}>
            <div className={`w-full flex items-center justify-between px-4 py-4 rounded cursor-pointer ${index % 2 == 0 ? 'bg-[var(--sidebar-accent)]' : ''}`}>
              <h2 className="font-semibold">{(ele.problemId as IProblem).title}</h2>
              <p className="text-gray-500 text-sm font-semibold">{timeAgoFunction(ele.createdAt as Date)}</p>
            </div>
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
