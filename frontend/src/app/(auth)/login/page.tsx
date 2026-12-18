"use client";

import { use } from "react";
import { CombinedAuthPage } from "@/components/auth-flow/combined-auth-page";

type SearchParams = Promise<{
  mode?: string | string[];
  tab?: string | string[];
  next?: string | string[];
  error?: string | string[];
  authError?: string | string[];
  reset?: string | string[];
  social?: string | string[];
}>;

const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = use(searchParams);
  const requestedMode = first(params.mode) ?? first(params.tab);
  return (
    <CombinedAuthPage
      key={requestedMode === "signup" ? "signup" : "login"}
      initialMode={requestedMode === "signup" ? "signup" : "login"}
      next={first(params.next) ?? null}
      providerError={first(params.error) ?? first(params.authError)}
      reset={first(params.reset)}
      socialStatus={first(params.social)}
    />
  );
}
