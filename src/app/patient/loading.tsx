import { LoadingShell, SkeletonBlock, SkeletonCard } from "@/components/skeleton";

export default function Loading() {
  return (
    <LoadingShell>
      <SkeletonBlock className="h-[38px] w-1/2" />
      <div className="mt-6 space-y-3">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={2} />
      </div>
      <SkeletonBlock className="mt-6 h-[50px] w-44 rounded-full" />
    </LoadingShell>
  );
}
