"use client";
import React from 'react'
import { ModeToggle } from './modeToggle'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import Link from 'next/link';
import { Settings, FlaskConical, CreditCard, Package, LogOut, Bell, Timer } from "lucide-react"
import { signOut } from 'next-auth/react';
import { Session } from 'next-auth';

interface NavDropdownPropsType {
    session: Session | null,
    signOut: typeof signOut,
    theme: string | undefined
}

export default function NavDropdown({ session, signOut, theme }: NavDropdownPropsType) {

    return (
        <div className="flex items-center gap-3">
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        aria-label="Open user menu"
                        className="w-8 h-8 overflow-hidden rounded-full bg-muted border border-border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <img src={session?.user.avatar || "/qode-logo.png"} alt={session?.user.username ? `${session.user.username} avatar` : "User avatar"} className="w-full h-full object-cover" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-[18rem]" align="end">
                    <DropdownMenuLabel>
                        <Link href={`/dashboard/${session?.user._id}`}>
                            <div className="flex items-center gap-4 my-2">
                                <div className="w-14 h-14 shrink-0 rounded-full overflow-hidden border border-border bg-muted">
                                    <img src={session?.user.avatar || "/qode-logo.png"} alt={session?.user.username ? `${session.user.username} avatar` : "User avatar"} className="w-full h-full object-cover" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <h2 className="text-lg font-semibold truncate">{session?.user.username}</h2>
                                    {session?.user.userType === "admin" && (
                                        <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-muted text-muted-foreground mt-1">Admin</span>
                                    )}
                                    <p className="text-xs text-muted-foreground truncate mt-0.5">{session?.user.email || "Qode member"}</p>
                                </div>
                            </div>
                        </Link>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                        <DropdownMenuItem className='cursor-pointer' asChild>
                            <Link href="/workspace">
                                <FlaskConical className='w-4 h-4 mr-2' /> AI Workspace
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem className='cursor-pointer' asChild>
                            <Link href={`/profile/${session?.user._id}`}>
                                <Settings className='w-4 h-4 mr-2' /> Settings
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem className='cursor-pointer' asChild>
                            <Link href={`/all-submissions/${session?.user._id}`}>
                                <Package className='w-4 h-4 mr-2' /> Submissions
                            </Link>
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <div className='p-1 flex gap-3 items-center text-sm text-foreground'>
                        <ModeToggle />
                        <span>{theme ? theme[0].toUpperCase() + theme.slice(1) : "Theme"}</span>
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => signOut()} className='text-sm cursor-pointer'>
                        <LogOut className='w-4 h-4 mr-2' /> Sign out
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    )
}
