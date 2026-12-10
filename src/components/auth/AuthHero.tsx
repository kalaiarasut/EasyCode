"use client";

import React from "react";
import DottedWaveCanvas from "./DottedWaveCanvas";
import Link from "next/link";

export default function AuthHero() {
  return (
    <div className="relative w-full h-full min-h-[580px] lg:min-h-full rounded-[28px] lg:rounded-[36px] bg-card border border-border overflow-hidden flex flex-col justify-between p-8 lg:p-12 select-none shadow-sm">
      {/* Animated Dotted Wave Canvas Background */}
      <DottedWaveCanvas />

      {/* Top Header & Brand */}
      <div className="relative z-10 flex flex-col">
        <Link href="/" className="inline-flex items-center gap-0.5 group w-fit">
          <img src="/qode-logo.png" alt="Qode" className="w-8 h-8 object-contain group-hover:scale-105 transition-transform" />
          <span className="font-bold tracking-tight text-base text-foreground group-hover:opacity-80 transition-opacity">
            ode
          </span>
        </Link>
      </div>

      {/* Bottom Title */}
      <div className="relative z-10 pt-4">
        <h2 className="text-3xl lg:text-4xl xl:text-[44px] font-medium tracking-tight text-foreground leading-[1.15]">
          Algorithmic Practice &amp;<br />
          <span className="font-bold">Engineering Workspace</span>
        </h2>
      </div>
    </div>
  );
}
