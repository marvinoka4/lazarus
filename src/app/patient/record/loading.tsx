import { LoadingShell, SkeletonBlock, SkeletonCard } from "@/components/skeleton";

export default function Loading() {
  return (
    <LoadingShell>
      <SkeletonBlock className="h-[38px] w-2/5" />
      <div className="mt-6 flex items-center gap-4">
        <SkeletonBlock className="size-16 rounded-full" />
        <SkeletonBlock className="h-6 w-40" />
      </div>
      <SkeletonBlock className="mt-6 h-[76px] rounded-sheet" />
      <SkeletonBlock className="mt-3 h-[76px] rounded-sheet" />
      <div className="mt-6 space-y-3">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={3} />
      </div>
    </LoadingShell>
  );
}
