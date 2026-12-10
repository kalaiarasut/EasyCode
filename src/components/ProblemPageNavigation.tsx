"use client";
import React from 'react';
import { BookText, BookOpen, FlaskConical, History, Maximize2, ChevronLeft, SlidersHorizontal, Bot, X } from 'lucide-react';

interface ProblemPageNavigationProps {
  currentTab: string;
  setCurrentTab: React.Dispatch<React.SetStateAction<string>>;
  isAskAiOpen?: boolean;
  onCloseAskAi?: () => void;
  hasBuilderHud?: boolean;
  showBuilderHud?: boolean;
  onToggleBuilderHud?: () => void;
}

export default function ProblemPageNavigation({
  currentTab,
  setCurrentTab,
  isAskAiOpen = false,
  onCloseAskAi,
  hasBuilderHud = false,
  showBuilderHud = false,
  onToggleBuilderHud,
}: ProblemPageNavigationProps) {
  const [isAiActive, setIsAiActive] = React.useState<boolean>(false);

  // Listen to global easycode-agent-status-change event
  React.useEffect(() => {
    const handleStatus = (e: any) => {
      const detail = e.detail;
      if (!detail) return;
      setIsAiActive(Boolean(detail.isGenerating));
    };
    window.addEventListener("easycode-agent-status-change" as any, handleStatus);
    return () => {
      window.removeEventListener("easycode-agent-status-change" as any, handleStatus);
    };
  }, []);

  // Tabs: Description | Editorial | Solutions | Submissions | Ask AI (if open)
  const tabs = [
    { id: "description", label: "Description", icon: BookText },
    { id: "editorial", label: "Editorial", icon: BookOpen },
    { id: "solutions", label: "Solutions", icon: FlaskConical },
    { id: "submissions", label: "Submissions", icon: History },
    ...(isAskAiOpen || currentTab === "askAi"
      ? [{ id: "askAi", label: "Ask AI", icon: Bot, isAi: true }]
      : []),
  ];

  return (
    <div
      className="w-full h-9 flex items-center justify-between px-1.5 select-none shrink-0 group bg-muted/30 border-b border-border rounded-t-lg font-sans text-sm overflow-x-auto no-scrollbar"
    >
      {/* Left: Tab Buttons */}
      <div className="flex items-center">
        {tabs.map((tab, idx) => {
          const Icon = tab.icon;
          const isActive = currentTab === tab.id;
          const isAiTab = tab.id === "askAi";

          return (
            <React.Fragment key={tab.id}>
              {idx > 0 && (
                <span className="text-border text-sm mx-0.5 select-none">|</span>
              )}
              <div className="relative flex items-center">
                <button
                  type="button"
                  onClick={() => setCurrentTab(tab.id)}
                  className={`relative flex items-center gap-1.5 cursor-pointer transition-all rounded-[5px] h-7 text-sm whitespace-nowrap hover:bg-accent/60 ${
                    isAiTab ? 'pl-2 pr-1 py-1' : 'px-2 py-1'
                  } ${
                    isAiTab && isAiActive
                      ? 'bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/30'
                      : ''
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      isAiTab && isAiActive
                        ? 'text-emerald-500 dark:text-emerald-400 animate-pulse'
                        : isActive
                        ? 'text-foreground'
                        : 'text-muted-foreground'
                    }`}
                  />
                  <span className={
                    isAiTab && isAiActive
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : isActive
                      ? 'text-foreground font-medium'
                      : 'text-muted-foreground'
                  }>
                    {tab.label}
                  </span>

                  {/* Active indicator */}
                  {isAiTab && isAiActive && (
                    <span className="relative flex h-2 w-2 ml-0.5">
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                    </span>
                  )}
                </button>

                {/* Close button for Ask AI tab */}
                {isAiTab && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onCloseAskAi) {
                        onCloseAskAi();
                      } else {
                        setCurrentTab("description");
                      }
                    }}
                    className="p-1 mr-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded hover:bg-black/[0.05] dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
                    title="Close Ask AI tab"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {/* Right: Optional Builder HUD Toggle + Maximize & Collapse Options */}
      <div className="flex items-center gap-1 pr-1">
        {hasBuilderHud && onToggleBuilderHud && (
          <button
            type="button"
            onClick={onToggleBuilderHud}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer mr-1 ${
              showBuilderHud
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-neutral-800'
            }`}
            title={showBuilderHud ? "Hide builder toolbar (Visual / MD / JSON / Solve)" : "Show builder toolbar (Visual / MD / JSON / Solve)"}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Tools</span>
          </button>
        )}
        <div className="flex items-center gap-1 text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            className="p-1 rounded hover:bg-neutral-200/60 dark:hover:bg-neutral-800 hover:text-neutral-700 dark:hover:text-neutral-200 transition-colors cursor-pointer"
            title="Maximize tabset"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            className="p-1 rounded hover:bg-neutral-200/60 dark:hover:bg-neutral-800 hover:text-neutral-700 dark:hover:text-neutral-200 transition-colors cursor-pointer"
            title="Collapse tabset"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
