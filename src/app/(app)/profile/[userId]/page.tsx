"use client";
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { IUser } from '@/models/User';
import { ApiResponse } from '@/types/ApiResponse';
import axios, { isAxiosError } from 'axios';
import { CreditCard, ExternalLink, FlaskConical, Loader2, Package, Settings, ShieldCheck, University } from 'lucide-react'
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner';
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form"
import { useForm } from "react-hook-form";
import { z } from "zod";
import { updateUserValidation } from '@/schemas/updateUserSchema';
import { zodResolver } from '@hookform/resolvers/zod';

export default function page() {

    const { userId } = useParams()
    const [fullUserInfo, setFullUserInfo] = useState<IUser | null>(null)
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

    const form = useForm<z.infer<typeof updateUserValidation>>({
        resolver: zodResolver(updateUserValidation),
        defaultValues: {
            username: "",
            bio: "",
            country: "",
            university: "",
            github: "",
            linkdin: "",
            skills: []
        }
    })

    const allValues = form.watch();
    console.log(allValues)

    const fetchFullUserInfo = useCallback(async () => {
        try {
            const res = await axios.get<ApiResponse>(`/api/user/get-user?userId=${userId}`);

            setFullUserInfo(res.data.user || null);
            if (!res.data.user) return;

            form.reset({
                username: res.data.user.username,
                bio: res.data.user.bio,
                country: res.data.user.country,
                university: res.data.user.university,
                github: res.data.user.github,
                linkdin: res.data.user.linkdin,
                skills: res.data.user.skills || []
            });
        } catch (error) {
            if (isAxiosError(error) && error.response) {
                toast.error(error.response.data.message || "Problem occur while fetching userinfo")
                console.log("Problem occur while fetching userinfo: ", error.response.data.message);
            } else {
                toast.error("Error while fetching user info");
                console.log("Error while fetching user info: ", error);
            }
        }
    }, [userId, setFullUserInfo]);

    useEffect(() => {
        fetchFullUserInfo();
    }, [fetchFullUserInfo]);

    const onSubmit = async (data: z.infer<typeof updateUserValidation>) => {
        setIsSubmitting(true);

        try {
            const res = await axios.post("/api/user/update-user", data);
            toast.success("User info updated successfully")
        } catch (error) {
            if(isAxiosError(error) && error.response){
                toast.error(error.response.data.message || "Problem occur while submitting info")
                console.log("Problem occur while submitting information: ", error.response.data.message);
            }else{
                toast.error("Error while submitting user info")
                console.log("Error while submitting user info: ", error);
            }
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <div className='w-full min-h-[calc(100vh-3rem)] max-w-5xl mx-auto px-4 sm:px-6 py-8'>
            <div className="w-full flex flex-col sm:flex-row items-center sm:items-end gap-6 mb-8">
                <div className="w-28 h-28 sm:w-36 sm:h-36 border-border border-2 rounded-xl overflow-hidden bg-muted shrink-0">
                    <img src={fullUserInfo?.avatar || "/qode-logo.png"} alt={fullUserInfo?.username ? `${fullUserInfo.username} avatar` : "Profile avatar"} className="w-full h-full object-cover" />
                </div>
                <div className="text-center sm:text-left">
                    <h1 className="text-2xl font-semibold flex items-center justify-center sm:justify-start gap-2">
                        <span>{fullUserInfo?.username}</span>
                    </h1>
                    <p className="text-muted-foreground text-sm mt-1">Qode ID: {(fullUserInfo?._id || "").toString()}</p>
                </div>
            </div>
            <div className="w-full flex flex-col md:flex-row gap-6 items-start">
                <div className="w-full md:w-56 shrink-0 flex md:flex-col gap-1 overflow-x-auto pb-2 md:pb-0">
                    <h2 className="shrink-0 bg-primary text-primary-foreground py-2.5 px-4 text-sm font-medium rounded-md">Basic Info</h2>
                    <div className="shrink-0 flex items-center gap-3 px-4 py-2.5 text-sm text-muted-foreground">
                        <Settings className='w-4 h-4' />
                        <span>Account</span>
                    </div>
                    <div className="shrink-0 flex items-center gap-3 px-4 py-2.5 text-sm text-muted-foreground">
                        <FlaskConical className='w-4 h-4' />
                        <span>Labs</span>
                    </div>
                    <div className="shrink-0 flex items-center gap-3 px-4 py-2.5 text-sm text-muted-foreground">
                        <ShieldCheck className='w-4 h-4' />
                        <span>Privacy</span>
                    </div>
                    <div className="shrink-0 flex items-center gap-3 px-4 py-2.5 text-sm text-muted-foreground">
                        <CreditCard className='w-4 h-4' />
                        <span>Billing</span>
                    </div>
                    <div className="shrink-0 flex items-center gap-3 px-4 py-2.5 text-sm text-muted-foreground">
                        <Package className='w-4 h-4' />
                        <span>Orders</span>
                    </div>
                </div>
                <div className="w-full flex-1 bg-card rounded-xl py-6 px-5 sm:px-8 border border-border">
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className='flex flex-col gap-5'>
                            <h1 className="font-semibold text-lg pb-2 border-b border-border">Basic Info</h1>
                            <FormField
                                name="username"
                                control={form.control}
                                render={({ field }) => (
                                    <FormItem className='flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6'>
                                        <FormLabel className='sm:w-32 shrink-0'>Username</FormLabel>
                                        <div className='flex-1 space-y-1'>
                                            <FormControl>
                                                <Input placeholder="Username" {...field} className='text-sm h-10 w-full' />
                                            </FormControl>
                                            <FormMessage />
                                        </div>
                                    </FormItem>
                                )}
                            />
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
                                <span className="sm:w-32 shrink-0 text-sm font-medium">Email</span>
                                <Input disabled readOnly value={fullUserInfo?.email || ""} className="flex-1 h-10 bg-muted text-muted-foreground cursor-not-allowed" />
                            </div>
                            <FormField
                                name="bio"
                                control={form.control}
                                render={({ field }) => (
                                    <FormItem className='flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-6'>
                                        <FormLabel className='sm:w-32 shrink-0 sm:pt-2'>Bio</FormLabel>
                                        <div className='flex-1 space-y-1'>
                                            <textarea className="w-full h-24 rounded-md resize-none bg-background border border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring px-3 py-2 text-sm" onChange={(e) => field.onChange(e.target.value)} value={allValues.bio}></textarea>
                                            <FormMessage />
                                        </div>
                                    </FormItem>
                                )}
                            />
                            <FormField
                                name="country"
                                control={form.control}
                                render={({ field }) => (
                                    <FormItem className='flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6'>
                                        <FormLabel className='sm:w-32 shrink-0'>Country</FormLabel>
                                        <div className='flex-1 space-y-1'>
                                            <FormControl>
                                                <Input placeholder="Country" {...field} className='text-sm h-10 w-full' />
                                            </FormControl>
                                            <FormMessage />
                                        </div>
                                    </FormItem>
                                )}
                            />
                            <FormField
                                name="university"
                                control={form.control}
                                render={({ field }) => (
                                    <FormItem className='flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6'>
                                        <FormLabel className='sm:w-32 shrink-0'>University</FormLabel>
                                        <div className='flex-1 space-y-1'>
                                            <FormControl>
                                                <Input placeholder="University" {...field} className='text-sm h-10 w-full' />
                                            </FormControl>
                                            <FormMessage />
                                        </div>
                                    </FormItem>
                                )}
                            />
                            <FormField
                                name="github"
                                control={form.control}
                                render={({ field }) => (
                                    <FormItem className='flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6'>
                                        <FormLabel className='sm:w-32 shrink-0'>GitHub</FormLabel>
                                        <div className='flex-1 space-y-1'>
                                            <FormControl>
                                                <Input placeholder="GitHub URL" {...field} className='text-sm h-10 w-full' />
                                            </FormControl>
                                            <FormMessage />
                                        </div>
                                    </FormItem>
                                )}
                            />
                            <FormField
                                name="linkdin"
                                control={form.control}
                                render={({ field }) => (
                                    <FormItem className='flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6'>
                                        <FormLabel className='sm:w-32 shrink-0'>LinkedIn</FormLabel>
                                        <div className='flex-1 space-y-1'>
                                            <FormControl>
                                                <Input placeholder="LinkedIn URL" {...field} className='text-sm h-10 w-full' />
                                            </FormControl>
                                            <FormMessage />
                                        </div>
                                    </FormItem>
                                )}
                            />
                            <FormField
                                name="skills"
                                control={form.control}
                                render={({ field }) => (
                                    <FormItem className='flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6'>
                                        <FormLabel className='sm:w-32 shrink-0'>Skills</FormLabel>
                                        <div className='flex-1 space-y-1'>
                                            <FormControl>
                                                <Input placeholder="Skills (add space separated tags | Max 6)" value={Array.isArray(field.value)? field.value.join(" ") : field.value} 
                                                onChange={(e) => {
                                                    const inputValue = e.target.value;
                                                    const allSkills = inputValue.split(" ").map((ele) => ele.trim());
                                                    form.setValue("skills", allSkills)
                                                }} className='text-sm h-10 w-full' autoComplete='off' />
                                            </FormControl>
                                            <FormMessage />
                                        </div>
                                    </FormItem>
                                )}
                            />
                            {allValues.skills.filter(Boolean).length > 0 && (
                                <div className="flex flex-wrap gap-2 sm:pl-38">
                                    {allValues.skills.filter(Boolean).map((skill, index) => 
                                    <span key={index} className="px-3 py-1 text-xs bg-[var(--sidebar-accent)] rounded-full">{skill}</span>
                                    )}
                                </div>
                            )}
                            <div className="flex justify-end pt-2">
                                <Button disabled={isSubmitting} type='submit' className='w-full sm:w-auto px-8 font-semibold cursor-pointer h-10 text-sm'>{isSubmitting ? <><Loader2 className='animate-spin w-4 h-4 mr-2' /> Please wait</> : 'Save Changes'}</Button>
                            </div>
                        </form>
                    </Form>
                </div>
            </div>
        </div>
    )
}