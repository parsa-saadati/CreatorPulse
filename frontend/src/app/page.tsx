"use client";
import { useLocale } from "@/lib/locale";
import { Suspense, useEffect, useRef, useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { Toaster, toast } from "sonner";
import { api, ApiError, message } from "@/lib/api";
import type { User } from "@/lib/data";
import { Loading, Problem } from "@/components/ui";
import Landing from "@/components/landing";
const Access = dynamic(() => import("@/components/access"), {
  loading: Loading,
});
const Studio = dynamic(() => import("@/components/studio"), {
  loading: Loading,
});

export default function Page() {
  const [cache] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: 30000 } },
      }),
  );
  return (
    <QueryClientProvider client={cache}>
      <Suspense fallback={<Loading />}>
        {process.env.NEXT_PUBLIC_STATIC === "1" ? (
          <Landing />
        ) : (
          <Session cache={cache} />
        )}
      </Suspense>
      <Toaster position="bottom-center" richColors />
    </QueryClientProvider>
  );
}
function Session({ cache }: { cache: QueryClient }) {
  const { t } = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const events = useRef<BroadcastChannel | null>(null);
  const session = useQuery({
    queryKey: ["me"],
    queryFn: async ({ signal }) => {
      try {
        return await api<User>("auth/me", "GET", undefined, signal);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
    refetchOnWindowFocus: "always",
  });
  const auth = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) =>
      api<User | undefined>("auth/" + path, "POST", body),
    onSuccess: async (user) => {
      await cache.cancelQueries();
      cache.removeQueries({ queryKey: ["workspace"] });
      cache.setQueryData(["me"], user ?? null);
      router.replace(user ? "/" : "/?login=1");
      events.current?.postMessage("reset");
      toast.dismiss();
    },
    onError: (error) => {
      if (session.data) toast.error(t(message(error)));
      if (error instanceof ApiError && error.code === "unauthenticated")
        expire();
    },
  });
  function expire() {
    cache.removeQueries({ queryKey: ["workspace"] });
    cache.setQueryData(["me"], null);
    router.replace("/");
    toast.error(t("Session ended. Sign in again."));
  }
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel("cp-session");
    events.current = ch;
    ch.onmessage = () => {
      cache.clear();
      window.location.replace("/");
    };
    return () => {
      events.current = null;
      ch.close();
    };
  }, [cache]);
  if (session.isPending) return <Loading />;
  if (session.error)
    return (
      <Problem
        retry={() => session.refetch()}
        detail={message(session.error)}
      />
    );
  if (!session.data && !params.has("register") && !params.has("login"))
    return <Landing />;
  if (!session.data)
    return (
      <Access
        key={params.get("register")}
        registerMode={params.has("register")}
        submit={(path, body) => auth.mutate({ path, body })}
        busy={auth.isPending}
        error={auth.error ? message(auth.error) : ""}
        reset={auth.reset}
      />
    );
  if (auth.isPending) return <Loading />;
  return (
    <Studio
      key={session.data.id}
      user={session.data}
      expire={expire}
      logout={() => auth.mutate({ path: "logout" })}
      switchRole={() =>
        auth.mutate({
          path: "demo-login",
          body: {
            role: session.data?.role === "creator" ? "brand_admin" : "creator",
          },
        })
      }
    />
  );
}
