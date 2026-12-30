"use client";
import { Suspense, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Toaster } from "sonner";
import { Loading } from "@/components/ui";
import Studio from "@/components/studio";
import Page from "../page";
import { visitor } from "@/lib/sandbox";
function Visitor() {
  const router = useRouter();
  const role =
    useSearchParams().get("role") === "creator" ? "creator" : "brand_admin";
  const [cache] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  const exit = () => router.push("/");
  function switchRole() {
    cache.clear();
    router.replace(role === "creator" ? "/demo/" : "/demo/?role=creator");
  }
  return (
    <QueryClientProvider client={cache}>
      <Studio
        key={role}
        sandbox
        user={visitor(role)}
        switchRole={switchRole}
        expire={exit}
        logout={exit}
      />
      <Toaster position="bottom-center" richColors />
    </QueryClientProvider>
  );
}
export default function Demo() {
  if (process.env.NEXT_PUBLIC_LIVE_DEMO === "1") return <Page />;
  return (
    <Suspense fallback={<Loading />}>
      <Visitor />
    </Suspense>
  );
}
