import type { Metadata } from "next";

// D-10: /login and /signup rendered the generic root title "Noxtill".
// The pages are "use client" components, which cannot export metadata,
// so the title lives in this per-route server layout.
export const metadata: Metadata = {
  title: "Create your account | Noxtill",
};

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
