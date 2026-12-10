"use client";
import CustomBarChart from '@/components/CustomBarChart';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/helpers/formatDate';
import { IProblem } from '@/models/Problem';
import { ApiResponse, codeSubmissionResultType } from '@/types/ApiResponse';
import MDEditor from '@uiw/react-md-editor';
import axios from 'axios';
import { Clock4, Cpu, Info, SquarePen } from 'lucide-react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner';

export default function page() {
  const { data: session, status } = useSession();
  const [submissionOutput, setSubmissionOutput] = useState<codeSubmissionResultType | null>(null);
  const { submissionId } = useParams();
  console.log(submissionId)
  console.log(submissionOutput)

  const fetchSubmission = useCallback(async () => {
    if (!submissionId) return;
    try {
      const res = await axios.get<ApiResponse>(`/api/code/fetch-submission?submissionId=${submissionId}`);

      setSubmissionOutput(res.data.submissionOutput || null);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response) {
        toast.error(error.response.data.message || "Problem while fetching submission")
        console.log("Problem while fetching submission: ", error.response);
      } else {
        toast.error("Error while fetching the submission");
        console.log("Error while fetching the submission: ", error);
      }
    }
  }, [submissionId, setSubmissionOutput]);

  useEffect(() => {
    fetchSubmission();
  }, [fetchSubmission]);

  return (
    <div className='w-full flex flex-col items-center px-4 pb-8'>
      {submissionOutput &&
        <h1 className='text-2xl mt-4 mb-6 font-semibold w-full max-w-4xl'>{(submissionOutput.problemId as IProblem).title}</h1>
      }
      {submissionOutput &&
        <div className="w-full max-w-4xl flex flex-col">
          <div className="w-full flex flex-wrap justify-between items-start gap-4 mb-4">
            <div className="">
              <div className="flex items-center gap-2 mb-3">
                <h2 className="text-xl font-semibold text-green-600 dark:text-green-400">{submissionOutput.status || "Accepted"}</h2>
                <p className="text-sm text-muted-foreground">3 / 3 testcases passed</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <img src={session?.user.avatar || "/qode-logo.png"} alt={session?.user.username ? `${session.user.username} avatar` : "User avatar"} className="w-8 h-8 rounded-full bg-muted object-cover" />
                <h2 className="text-base sm:text-lg font-semibold">{session?.user.username || "User"}</h2>
                <p className="text-xs sm:text-sm text-muted-foreground">Submitted at {formatDate(submissionOutput.createdAt as Date)}</p>
              </div>
            </div>
            <Link href={`/add-solution?id=${submissionId}`}>
            <Button className='font-semibold cursor-pointer'><SquarePen className='w-4 h-4 mr-1.5' /> Solution</Button>
            </Link>
          </div>
          <div className="w-full border border-border p-4 rounded-lg bg-card">
            <div className="w-full sm:w-1/2 p-4 rounded-md mt-1 bg-[var(--sidebar-accent)] flex flex-col gap-2">
              <div className="w-full flex items-center justify-between">
                <h2 className={`flex gap-2 items-center text-sm ${submissionOutput.status === "Accepted" ? '' : 'text-destructive'}`}><Clock4 className="w-4 h-4" /> Runtime</h2>
                <Info className={`w-4 h-4 ${submissionOutput.status === "Accepted" ? 'text-muted-foreground' : 'text-destructive'}`} />
              </div>
              <h2 className={`text-xl font-semibold ${submissionOutput.status === "Accepted" ? '' : 'text-destructive'}`}>{submissionOutput.status === "Accepted" ? `${(submissionOutput.time * 1000).toFixed(2)} ms` : 'N/A'}</h2>
              {submissionOutput.status === "Accepted" &&
                <h2 className="flex items-center gap-2 text-sm text-primary"><Cpu className='w-4 h-4' /> Analyze complexity</h2>
              }
            </div>
            <div className="w-full h-[20rem] overflow-hidden mt-4">
              <CustomBarChart session={session} labelValue={submissionOutput.time} />
            </div>
          </div>
          <div className="w-full">
            <h1 className='text-muted-foreground my-4 font-semibold'>Code | {submissionOutput.language}</h1>
            <div className="w-full border border-border rounded-md overflow-hidden mb-8">
              <MDEditor.Markdown
                source={`\`\`\`\n${submissionOutput.sourceCode}\n\`\`\``}
                className="markdown-body text-foreground w-full p-2" style={{ background: "var(--card)" }} />
            </div>
            <div className="w-full min-h-48 customBackground border border-border rounded-md p-3 flex flex-col gap-2">
              <textarea className='w-full min-h-36 resize-none outline-none bg-transparent text-sm' placeholder='Write your notes here'></textarea>
              <div className="w-full border-t border-border flex justify-between pt-2">
                <h3 className='text-muted-foreground text-sm'>Select related tags</h3>
                <h3 className='text-muted-foreground text-sm'>0/5</h3>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  )
}
