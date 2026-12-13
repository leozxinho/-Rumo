import { cn } from "@/components/ui/primitives";

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("grid size-6 place-items-center rounded-md bg-gradient-to-br from-[#8B7CFF] to-[#45D6B5]", className)} aria-hidden>
      <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="white" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        <path d="m5 12 5 5L20 7" />
      </svg>
    </span>
  );
}
