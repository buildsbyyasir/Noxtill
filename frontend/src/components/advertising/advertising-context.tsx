"use client";

import React, { createContext, useContext, useState, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/auth-store";
import {
  fetchAdAccounts,
  fetchCampaigns,
  fetchAudiences,
  fetchCreatives,
  fetchAdLeads,
  fetchAdBudget,
  fetchAdPerformance,
  fetchAdSettings,
  fetchAdDailyHistory,
  createCampaign,
  updateCampaign,
  updateAdSettings,
  type AdAccountsRow,
  type AdCampaign,
  type AdAudience,
  type AdCreative,
  type AdLead,
  type AdPerformanceRow,
  type AdSettings,
  type AdProvider,
  type AdDailyHistoryPoint,
} from "@/lib/ads-api";
import { fetchProducts } from "@/lib/products-api";
import type { Product } from "@/lib/products";
import { fetchCompetitors, addCompetitor as addCompetitorApi, removeCompetitor } from "@/lib/competitors-api";
import type { Competitor } from "@/lib/competitors";
import { fetchReviews, type LiveInboxEntry } from "@/lib/reviews-api";

export type ScreenType =
  | "overview"
  | "campaigns"
  | "builder"
  | "audiences"
  | "creatives"
  | "calendar"
  | "leads"
  | "experiments"
  | "analytics"
  | "competitors"
  | "rules"
  | "settings";

export type DrawerType =
  | "brief"
  | "kpi"
  | "nba"
  | "campaign"
  | "review"
  | "audience"
  | "ad"
  | "lead"
  | "exp"
  | "comp"
  | null;

export type ModalType =
  | "pause"
  | "launch"
  | "overlap"
  | "addcomp"
  | null;

export interface ChipColors {
  bg: string;
  fg: string;
}

export function formatMoney(n: number | string | null | undefined): string {
  if (n === null || n === undefined || isNaN(Number(n))) return "Rs. 0";
  return "Rs. " + Math.round(Math.abs(Number(n))).toLocaleString("en-US");
}

export function formatNum(n: number | string | null | undefined): string {
  if (n === null || n === undefined || isNaN(Number(n))) return "0";
  const num = Number(n);
  return num >= 1000 ? (num / 1000).toFixed(1).replace(".0", "") + "k" : String(num);
}

export function getChip(s: string | null | undefined): ChipColors {
  const m: Record<string, [string, string]> = {
    Active: ["#E8F7EE", "#0E8442"],
    Paused: ["#FEF6E7", "#B54708"],
    Scheduled: ["#EEF4FF", "#3538CD"],
    Draft: ["#F2F4F7", "#475467"],
    Completed: ["#F2F4F7", "#98A2B3"],
    Healthy: ["#E8F7EE", "#0E8442"],
    Fatigued: ["#FEF3F2", "#B42318"],
    Underperforming: ["#FEF6E7", "#B54708"],
    "Not started": ["#F2F4F7", "#475467"],
    New: ["#EEF4FF", "#3538CD"],
    Contacted: ["#FEF6E7", "#B54708"],
    Converted: ["#E8F7EE", "#0E8442"],
    High: ["#E8F7EE", "#0E8442"],
    Medium: ["#FEF6E7", "#B54708"],
    Low: ["#F2F4F7", "#475467"],
    "Sufficient data": ["#E8F7EE", "#0E8442"],
    "Not enough data": ["#FEF6E7", "#B54708"],
    Connected: ["#E8F7EE", "#0E8442"],
    "Not connected": ["#FEF6E7", "#B54708"],
    "Needs reconnect": ["#FEF3F2", "#B42318"],
  };
  const c = s ? m[s] : undefined;
  return { bg: c ? c[0] : "#F2F4F7", fg: c ? c[1] : "#475467" };
}

interface AdvertisingContextType {
  screen: ScreenType;
  setScreen: (s: ScreenType) => void;
  goToScreen: (s: ScreenType) => void;
  isOwner: boolean;
  userRoleName: string;
  userInitials: string;
  userName: string;

  // Modals & Drawers
  drawer: DrawerType;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose payload bag, shape varies per drawer/modal/call site
  drawerItem: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose payload bag, shape varies per drawer/modal/call site
  openDrawer: (t: DrawerType, item?: any) => void;
  closeDrawer: () => void;
  modal: ModalType;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose payload bag, shape varies per drawer/modal/call site
  modalData: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose payload bag, shape varies per drawer/modal/call site
  openModal: (t: ModalType, data?: any) => void;
  closeModal: () => void;
  closeAll: () => void;
  toast: string | null;
  flash: (msg: string) => void;

  // Global filters
  accountFilter: string;
  setAccountFilter: (a: string) => void;
  range: string;
  setRange: (r: string) => void;

  // Data
  campaigns: AdCampaign[];
  accounts: AdAccountsRow[];
  audiences: AdAudience[];
  creatives: AdCreative[];
  leads: AdLead[];
  performance: AdPerformanceRow[];
  dailyHistory: AdDailyHistoryPoint[];
  settings: AdSettings | undefined;
  products: Product[];
  competitors: Competitor[];
  reviews: LiveInboxEntry[];
  isLoading: boolean;

  // Actions
  createCampaignAction: (provider: AdProvider, input: { name: string; goal: string; dailyBudget: number; meta?: Record<string, unknown> }) => Promise<AdCampaign>;
  pauseCampaignAction: (id: string) => Promise<void>;
  resumeCampaignAction: (id: string) => Promise<void>;
  addCompetitorAction: (name: string) => Promise<void>;
  removeCompetitorAction: (id: string) => Promise<void>;
  updateSettingsAction: (input: { defaultDailyBudgetCap?: number | null; autoPauseCostPerResult?: number | null; requireApproval?: boolean }) => Promise<void>;
}

const AdvertisingContext = createContext<AdvertisingContextType | null>(null);

export function AdvertisingProvider({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [drawer, setDrawer] = useState<DrawerType>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose payload bag, shape varies per drawer/modal/call site
  const [drawerItem, setDrawerItem] = useState<any>(null);
  const [modal, setModal] = useState<ModalType>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose payload bag, shape varies per drawer/modal/call site
  const [modalData, setModalData] = useState<any>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Global top filters
  const [accountFilter, setAccountFilter] = useState("All ad accounts");
  const [range, setRange] = useState("Last 30 days");

  const flash = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose payload bag, shape varies per drawer/modal/call site
  const openDrawer = (t: DrawerType, item?: any) => {
    setDrawer(t);
    setDrawerItem(item ?? null);
  };

  const closeDrawer = () => {
    setDrawer(null);
    setDrawerItem(null);
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose payload bag, shape varies per drawer/modal/call site
  const openModal = (t: ModalType, data?: any) => {
    setModal(t);
    setModalData(data ?? null);
  };

  const closeModal = () => {
    setModal(null);
    setModalData(null);
  };

  const closeAll = () => {
    setDrawer(null);
    setDrawerItem(null);
    setModal(null);
    setModalData(null);
  };

  const router = useRouter();
  const pathname = usePathname();

  const screenFromPath = (path: string | null): ScreenType =>
    ((path ?? "").replace("/advertising", "").replace(/^\//, "") || "overview") as ScreenType;
  const [screen, setScreen] = useState<ScreenType>(() => screenFromPath(pathname));
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    if (pathname) setScreen(screenFromPath(pathname));
  }

  const goToScreen = (s: ScreenType) => {
    setScreen(s);
    closeAll();
    const targetRoute = s === "overview" ? "/advertising" : `/advertising/${s}`;
    if (pathname !== targetRoute) {
      router.push(targetRoute);
    }
  };

  // Queries
  const { data: allCampaigns = [], isLoading: loadingCamps } = useQuery({
    queryKey: ["adCampaigns"],
    queryFn: fetchCampaigns,
  });
  // The "Ad account" filter in the header actually filters, instead of just sitting there —
  // every screen that reads `campaigns` from this context gets it for free.
  const providerLabelToKey: Record<string, AdProvider> = { "Meta Ads": "meta_ads", "Google Ads": "google_ads", "TikTok Ads": "tiktok_ads", "LinkedIn Ads": "linkedin_ads" };
  const campaigns = accountFilter === "All ad accounts" ? allCampaigns : allCampaigns.filter((c) => c.provider === providerLabelToKey[accountFilter]);

  const { data: accounts = [], isLoading: loadingAccounts } = useQuery({
    queryKey: ["adAccounts"],
    queryFn: fetchAdAccounts,
  });

  const { data: audiences = [] } = useQuery({
    queryKey: ["adAudiences"],
    queryFn: fetchAudiences,
  });

  const { data: creatives = [] } = useQuery({
    queryKey: ["adCreatives"],
    queryFn: fetchCreatives,
  });

  const { data: leads = [] } = useQuery({
    queryKey: ["adLeads"],
    queryFn: fetchAdLeads,
  });

  const { data: performance = [] } = useQuery({
    queryKey: ["adPerformance"],
    queryFn: fetchAdPerformance,
  });

  const { data: dailyHistory = [] } = useQuery({
    queryKey: ["adDailyHistory"],
    queryFn: fetchAdDailyHistory,
  });

  const { data: settings } = useQuery({
    queryKey: ["adSettings"],
    queryFn: fetchAdSettings,
  });

  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ["products"],
    queryFn: () => fetchProducts(),
  });

  const { data: competitors = [] } = useQuery({
    queryKey: ["competitors"],
    queryFn: fetchCompetitors,
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ["reviews"],
    queryFn: fetchReviews,
  });

  // Role permissions
  const role = (user?.role || "owner").toLowerCase();
  const isOwner = role === "owner" || role === "admin" || role === "superadmin";
  const userRoleName = isOwner ? "Owner" : role === "manager" ? "Manager" : "Staff";
  const userName = user?.name || "You";
  const userInitials = userName
    .split(" ")
    .map((p: string) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "Y";

  // Actions & Mutations
  const createCampaignMutation = useMutation({
    mutationFn: ({ provider, input }: { provider: AdProvider; input: { name: string; goal: string; dailyBudget: number; meta?: Record<string, unknown> } }) =>
      createCampaign(provider, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adCampaigns"] });
      queryClient.invalidateQueries({ queryKey: ["adPerformance"] });
    },
  });

  const updateCampaignMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: { status?: "paused" | "active"; dailyBudget?: number } }) =>
      updateCampaign(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adCampaigns"] });
      queryClient.invalidateQueries({ queryKey: ["adPerformance"] });
    },
  });

  const updateSettingsMutation = useMutation({
    mutationFn: updateAdSettings,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adSettings"] });
    },
  });

  const addCompMutation = useMutation({
    mutationFn: addCompetitorApi,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["competitors"] });
    },
  });

  const removeCompMutation = useMutation({
    mutationFn: removeCompetitor,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["competitors"] });
    },
  });

  const createCampaignAction = async (provider: AdProvider, input: { name: string; goal: string; dailyBudget: number; meta?: Record<string, unknown> }) => {
    const res = await createCampaignMutation.mutateAsync({ provider, input });
    flash(
      res.externalId
        ? `"${input.name}" is in your ad account, paused. Press Resume when you're ready for it to spend.`
        : `"${input.name}" is saved as a draft here. The ad account isn't connected or didn't accept it, so nothing was sent and nothing spends.`,
    );
    return res;
  };

  const pauseCampaignAction = async (id: string) => {
    const res = await updateCampaignMutation.mutateAsync({ id, input: { status: "paused" } });
    flash(res.externalId ? "Campaign paused in your ad account. Spend stops there within minutes." : "Draft paused. It was never sent to the ad platform, so it wasn't spending.");
  };

  const resumeCampaignAction = async (id: string) => {
    const res = await updateCampaignMutation.mutateAsync({ id, input: { status: "active" } });
    flash(res.externalId ? "Campaign resumed in your ad account. It spends at the daily budget you set, billed by the platform to you." : "Draft marked active here only. It isn't in your ad account yet, so nothing spends.");
  };

  const addCompetitorAction = async (name: string) => {
    await addCompMutation.mutateAsync(name);
    flash(`Added "${name}" — public ad signals will be tracked.`);
  };

  const removeCompetitorAction = async (id: string) => {
    await removeCompMutation.mutateAsync(id);
    flash("Competitor removed from watchlist.");
  };

  const updateSettingsAction = async (input: { defaultDailyBudgetCap?: number | null; autoPauseCostPerResult?: number | null; requireApproval?: boolean }) => {
    await updateSettingsMutation.mutateAsync(input);
    flash("Advertising settings saved.");
  };

  return (
    <AdvertisingContext.Provider
      value={{
        screen,
        setScreen,
        goToScreen,
        isOwner,
        userRoleName,
        userInitials,
        userName,
        drawer,
        drawerItem,
        openDrawer,
        closeDrawer,
        modal,
        modalData,
        openModal,
        closeModal,
        closeAll,
        toast,
        flash,
        accountFilter,
        setAccountFilter,
        range,
        setRange,
        campaigns,
        accounts,
        audiences,
        creatives,
        leads,
        performance,
        dailyHistory,
        settings,
        products,
        competitors,
        reviews,
        isLoading: loadingCamps || loadingAccounts,
        createCampaignAction,
        pauseCampaignAction,
        resumeCampaignAction,
        addCompetitorAction,
        removeCompetitorAction,
        updateSettingsAction,
      }}
    >
      {children}
    </AdvertisingContext.Provider>
  );
}

export function useAdvertising() {
  const ctx = useContext(AdvertisingContext);
  if (!ctx) throw new Error("useAdvertising must be used within an AdvertisingProvider");
  return ctx;
}
