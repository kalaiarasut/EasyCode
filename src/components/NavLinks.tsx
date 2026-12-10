"use client";
import React from 'react'
import Link from 'next/link'
import { Session } from 'next-auth';

export default function NavLinks({theme, session, pathname, mobile = false}: {theme: string | undefined, session: Session | null, pathname: string, mobile?: boolean}) {
  const linkClass = (active: boolean) =>
    `text-sm transition-colors ${active ? 'text-foreground font-medium' : 'text-muted-foreground hover:text-foreground'} ${mobile ? 'py-1.5' : ''}`;

  return (
    <nav aria-label="Primary navigation" className={mobile ? "flex flex-col gap-1" : "flex items-center gap-5 lg:gap-6"}>
      <Link href="/problems" className={linkClass(pathname === "/problems")}>Problems</Link>
      <Link href="/workspace" className={linkClass(pathname.startsWith("/workspace"))}>Workspace</Link>
      <Link href="/solution" className={linkClass(pathname === "/solution")}>Discuss</Link>
      <Link href="/about" className={linkClass(pathname === "/about")}>About</Link>
      <Link href="/store" className={linkClass(pathname === "/store")}>Store</Link>
      {session && session.user.userType === "admin" && (
        <Link href="/add-problem" className={linkClass(pathname === "/add-problem")}>Add Problem</Link>
      )}
    </nav>
  )
}
