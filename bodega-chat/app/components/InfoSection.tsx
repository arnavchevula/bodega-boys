"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronsUpDown } from "lucide-react";

// Height (px) a section's content is clipped to until "Show all" is clicked.
const PREVIEW_HEIGHT = 384;

export default function InfoSection({
  id,
  title,
  icon,
  count,
  className = "",
  children,
}: {
  id: string;
  title: string;
  icon: ReactNode;
  count?: number;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const sectionRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Radix unmounts closed content, so re-attach the observer each time the
  // section opens. Observing the unclipped inner div keeps this accurate
  // while the outer wrapper is capped.
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() =>
      setOverflows(el.offsetHeight > PREVIEW_HEIGHT),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [open]);

  function showLess() {
    setExpanded(false);
    // After reading a long expanded list the header is often off-screen;
    // bring it back so collapsing doesn't strand the reader further down.
    const top = sectionRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 80) {
      sectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }

  return (
    <Collapsible
      ref={sectionRef}
      open={open}
      onOpenChange={setOpen}
      className={`${className} w-full p-4 mb-2 border-b-2 border-slate-200 scroll-mt-20`}
      id={id}
    >
      <div className="flex items-center justify-between gap-2 px-2">
        <div className="flex items-center gap-2">
          {icon}
          <h4 className="text-lg font-bold">{title}</h4>
        </div>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8">
            <ChevronsUpDown />
            <span className="sr-only">Toggle details</span>
          </Button>
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent
        className="px-2 mt-2 overflow-hidden
  data-[state=open]:animate-collapsible-down
  data-[state=closed]:animate-collapsible-up"
      >
        <div
          className="relative overflow-hidden"
          style={expanded ? undefined : { maxHeight: PREVIEW_HEIGHT }}
        >
          <div ref={contentRef}>{children}</div>
          {overflows && !expanded && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-background" />
          )}
        </div>
        {overflows && (
          <Button
            variant="ghost"
            size="sm"
            className="w-full mt-1 text-slate-500"
            aria-expanded={expanded}
            onClick={expanded ? showLess : () => setExpanded(true)}
          >
            {expanded ? "Show less" : `Show all${count ? ` (${count})` : ""}`}
          </Button>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
