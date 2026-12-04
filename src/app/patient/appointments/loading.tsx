import { LoadingShell, SkeletonBlock, SkeletonCard } from "@/components/skeleton";

export default function Loading() {
  return (
    <LoadingShell>
      <SkeletonBlock className="h-[38px] w-1/2" />
      <SkeletonBlock className="mt-6 h-8 w-28" />
      <div className="mt-3 space-y-3">
        <SkeletonCard lines={2} />
        <SkeletonCard lines={2} />
      </div>
    </LoadingShell>
  );
}
