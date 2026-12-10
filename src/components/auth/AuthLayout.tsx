"use client";

import React, { ReactNode } from "react";
import AuthHero from "./AuthHero";
import { ModeToggle } from "../modeToggle";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

interface AuthLayoutProps {
  children: ReactNode;
}

export default function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="min-h-screen w-full bg-background text-foreground flex items-center justify-center p-3 sm:p-4 lg:p-5 antialiased">
      {/* Top right quick utilities */}
      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-50 flex items-center gap-2.5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-muted-foreground hover:text-foreground bg-muted/80 hover:bg-muted border border-border backdrop-blur-md transition-all"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Home</span>
        </Link>
        <ModeToggle />
      </div>

      <div className="w-full max-w-[1400px] h-full min-h-[calc(100vh-2rem)] lg:min-h-[calc(100vh-2.5rem)] flex flex-col lg:flex-row items-center justify-between gap-6 lg:gap-10">
        {/* Left Side: Animated Hero Showcase Panel */}
        <div className="hidden lg:block w-1/2 h-[calc(100vh-2.5rem)] max-h-[860px]">
          <AuthHero />
        </div>

        {/* Right Side: Form Container */}
        <div className="w-full lg:w-1/2 flex flex-col justify-center items-center px-4 sm:px-8 pt-16 pb-8 lg:py-6 max-h-[100vh] overflow-y-auto">
          {/* Mobile-only Brand Header */}
          <Link href="/" className="lg:hidden mb-6 flex items-center gap-0.5 group">
            <img src="/qode-logo.png" alt="Qode" className="w-7 h-7 object-contain group-hover:scale-105 transition-transform" />
            <span className="font-bold tracking-tight text-base text-foreground">ode</span>
          </Link>

          <div className="w-full max-w-[420px]">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
