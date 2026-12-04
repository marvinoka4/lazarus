import { LoadingShell, SkeletonBlock, SkeletonCard } from "@/components/skeleton";

export default function Loading() {
  return (
    <LoadingShell>
      <SkeletonBlock className="h-[38px] w-2/5" />
      <div className="mt-4 flex gap-2">
        <SkeletonBlock className="h-9 w-20 rounded-full" />
        <SkeletonBlock className="h-9 w-24 rounded-full" />
        <SkeletonBlock className="h-9 w-20 rounded-full" />
      </div>
      <div className="mt-6 space-y-3">
        <SkeletonCard lines={2} />
        <SkeletonCard lines={2} />
        <SkeletonCard lines={2} />
      </div>
    </LoadingShell>
  );
}
