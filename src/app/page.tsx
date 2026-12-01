import Image from "next/image";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-16 text-center">
      <Image
        src="/brand/logo-curesync.webp"
        alt="Lazarus by CureSync"
        width={160}
        height={40}
        priority
        className="h-10 w-auto"
      />
      <h1
        className="text-[32px] font-semibold leading-10"
        style={{ color: "var(--color-ink)" }}
      >
        Lazarus by CureSync
      </h1>
      <p
        className="max-w-sm text-base leading-7"
        style={{ color: "var(--color-ink-muted)" }}
      >
        Video consultations and patient-owned health records. Coming soon.
      </p>
    </main>
  );
}
