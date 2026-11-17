"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { logout } from "@/lib/auth-api";
import { ApiError } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { useAuthStore } from "@/store/auth-store";
import { refreshSession } from "@/components/auth-flow/session";
import { V2_KEYS, fetchV2, fetchV2Catalog, setV2Step, startV2Provisioning, type V2Response, type V2Session, type V2Step } from "@/lib/onboarding-v2-api";
import { CategoryScreen } from "./category-screen";
import { DetailsScreen } from "./details-screen";
import { OperationsScreen } from "./operations-screen";
import { ProgressScreen } from "./progress-screen";
import { TeamScreen } from "./team-screen";
import { WorkspaceScreen } from "./workspace-screen";

const STEP_NUMBER: Record<V2Step, number> = { business_details: 1, category: 2, operations: 3, team_locations: 4, workspace_review: 5 };

function Spinner() {
  return (
    <div className="grid min-h-screen place-items-center bg-[#FAF7F0]">
      <span className="h-7 w-7 animate-spin rounded-full border-[3px] border-[#D7F0E1] border-t-[#0E8A4A]" aria-label="Loading" />
    </div>
  );
}

/** Loads the owner's saved onboarding state and renders the screen it left off on. */
export function OnboardingV2Flow() {
  const router = useRouter();
  const qc = useQueryClient();
  const [startedHere, setStartedHere] = useState(false);
  const [hideProgress, setHideProgress] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const { data, isError } = useQuery({
    queryKey: V2_KEYS.state,
    queryFn: fetchV2,
    // Real server progress: poll while an analysis or workspace build is in flight.
    refetchInterval: (q) => {
      const s = q.state.data?.session;
      return s?.analysis?.status === "running" || s?.provisioning?.status === "running" ? 600 : false;
    },
  });
  const { data: catalog } = useQuery({ queryKey: V2_KEYS.catalog, queryFn: fetchV2Catalog, staleTime: Infinity });

  const session = data?.session;

  const redirect = !data ? null : !data.emailVerified ? "/check-email" : data.completed && !startedHere ? "/dashboard" : null;
  useEffect(() => {
    if (redirect) router.replace(redirect);
  }, [redirect, router]);

  function put(s: V2Session) {
    qc.setQueryData<V2Response>(V2_KEYS.state, (old) => (old ? { ...old, session: s } : old));
  }

  async function go(step: V2Step) {
    try {
      const res = await setV2Step(step);
      put(res.session);
      window.scrollTo(0, 0);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't change step — please try again.");
    }
  }

  async function signOut() {
    try {
      await logout();
    } catch {
      // best effort — clear the local session regardless
    }
    useAuthStore.getState().clearSession();
    router.push("/login");
  }

  async function toDashboard() {
    setLeaving(true);
    try {
      await refreshSession();
      qc.removeQueries({ queryKey: ["onboarding-v2"] });
      router.push("/dashboard");
    } catch {
      setLeaving(false);
      toast.error("Couldn't open your dashboard — please try again.");
    }
  }

  async function retryProvisioning() {
    setHideProgress(false);
    try {
      const res = await startV2Provisioning();
      put(res.session);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't restart setup — please try again.");
    }
  }

  if (isError) return <div className="grid min-h-screen place-items-center bg-[#FAF7F0] text-sm text-[#4A5A53]">We couldn&apos;t load your setup. Please refresh the page.</div>;
  if (!data || !session || !catalog || redirect) return <Spinner />;

  // Transient full-screen progress states — every row is real backend progress.
  if (session.analysis?.status === "running") {
    return <ProgressScreen mode="analysis" run={session.analysis} businessName={session.businessName} onBack={() => void go("business_details")} />;
  }
  if (session.provisioning && !hideProgress) {
    return (
      <ProgressScreen
        mode="provisioning"
        run={session.provisioning}
        businessName={session.businessName}
        onBack={() => setHideProgress(true)}
        onRetry={retryProvisioning}
        onDashboard={toDashboard}
        leaving={leaving}
      />
    );
  }

  const analysisStarted = (s: V2Session) => put(s);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF7F0] text-[#182420]">
      <header className="border-b border-[#D8D0BF] bg-white/80 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/noxtill-n.png" alt="Noxtill" className="h-7 w-auto select-none object-contain" />
          <div className="text-xs font-medium tabular-nums text-[#4A5A53]">Step {STEP_NUMBER[session.step]} of 5</div>
          <button type="button" onClick={signOut} className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-[#4A5A53] hover:text-[#182420] cursor-pointer">
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        {session.step === "business_details" && <DetailsScreen session={session} onStarted={analysisStarted} />}
        {session.step === "category" && (
          <CategoryScreen
            session={session}
            catalog={catalog}
            onBack={() => void go("business_details")}
            onConfirmed={(s) => {
              put(s);
              window.scrollTo(0, 0);
            }}
          />
        )}
        {session.step === "operations" && <OperationsScreen session={session} onBack={() => void go("category")} onDone={put} />}
        {session.step === "team_locations" && <TeamScreen session={session} onBack={() => void go(session.operationsQuestions.length > 0 ? "operations" : "category")} onDone={put} />}
        {session.step === "workspace_review" && (
          <WorkspaceScreen
            session={session}
            onBack={() => void go("team_locations")}
            onStarted={(s) => {
              setStartedHere(true);
              setHideProgress(false);
              put(s);
            }}
          />
        )}
      </main>
    </div>
  );
}
