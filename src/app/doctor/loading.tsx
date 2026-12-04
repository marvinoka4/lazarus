import { LoadingShell, SkeletonBlock, SkeletonCard } from "@/components/skeleton";

export default function Loading() {
  return (
    <LoadingShell className="mx-auto w-full max-w-[800px] py-2">
      <SkeletonBlock className="h-8 w-1/2" />
      <SkeletonBlock className="mt-8 h-8 w-1/3" />
      <div className="mt-4 space-y-4">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={3} />
      </div>
    </LoadingShell>
  );
}
