"use client";
import React, { useEffect, useState } from 'react'
import { useTheme } from 'next-themes'
import { useSession, signOut } from 'next-auth/react';

import NavDropdown from './NavDropdown';
import { ModeToggle } from './modeToggle';
import { Button } from './ui/button';
import Link from 'next/link';
import NavLinks from './NavLinks';
import NavRunButtonsContainer from './NavRunButtonsContainer';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';

export default function Header() {
  const [mounted, setMounted] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const { resolvedTheme } = useTheme();
  const { data: session } = useSession();
  const pathname = usePathname();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // this line help us to avoid theme hydration error
  if (!mounted) {
    return null;
  }

  // If on home, workspace, auth pages, or problem workspace, render dedicated layout
  if (
    pathname === "/" ||
    pathname.startsWith("/workspace") ||
    pathname.startsWith("/sign-in") ||
    pathname.startsWith("/sign-up") ||
    pathname.startsWith("/forget-password") ||
    pathname.startsWith("/verify") ||
    pathname.startsWith("/problem/")
  ) {
    return null;
  }

  return (
    <header className='w-full border-b bg-background relative z-30'>
      <div className='h-12 flex items-center justify-between gap-3 px-4 sm:px-6 md:px-8'>
        <div className='flex items-center gap-4 md:gap-6 min-w-0'>
          <Link href="/" className="flex items-center gap-0.5 shrink-0 hover:opacity-85 transition-opacity">
            <img src="/qode-logo.png" alt="Qode" className='h-6 w-6 object-contain' />
            <span className="font-bold tracking-tight text-sm text-foreground">ode</span>
          </Link>
          <div className='hidden md:flex items-center'>
            {pathname.startsWith("/problem/") ? <NavRunButtonsContainer theme={resolvedTheme} session={session} /> : <NavLinks theme={resolvedTheme} session={session} pathname={pathname} />}
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {!session && (
            <div className='flex gap-2 items-center'>
              <ModeToggle />
              <Button asChild variant="ghost" size="sm" className='cursor-pointer font-medium'>
                <Link href="/sign-in">Sign in</Link>
              </Button>
              <Button asChild variant="outline" size="sm" className='cursor-pointer font-semibold hidden sm:inline-flex'>
                <Link href="/sign-up">Sign up</Link>
              </Button>
            </div>
          )}
          {session && <NavDropdown session={session} signOut={signOut} theme={resolvedTheme} />}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-8 h-8 rounded-md border border-border text-foreground hover:bg-accent"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>
      {mobileMenuOpen && (
        <div className='md:hidden border-t border-border bg-background px-4 py-3 flex flex-col gap-2'>
          <NavLinks theme={resolvedTheme} session={session} pathname={pathname} mobile />
          {!session && (
            <Link href="/sign-up" className="text-sm font-medium text-foreground py-1 sm:hidden">
              Sign up
            </Link>
          )}
        </div>
      )}
    </header>
  )
}
