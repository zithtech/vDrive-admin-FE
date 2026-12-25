import { useEffect, useState, type ReactNode } from "react";
import { Button, Switch, Tooltip } from "antd";
import { useNavigate } from "react-router-dom";
import {
  BadgeIndianRupee,
  Bell,
  BellOff,
  BellRing,
  ChevronRight,
  FileText,
  Laptop,
  Moon,
  Percent,
  PhoneCall,
  Route,
  Settings as SettingsIcon,
  ShieldUser,
  Sun,
  UserRound,
  Volume2,
  WalletCards,
} from "lucide-react";
import { useTheme, type ThemeMode } from "../contexts/ThemeContext";
import { useAppSelector } from "../store/hooks";
import { useHasPermission } from "../hooks/usePermission";
import { messageApi } from "../utilities/antdStaticHolder";
import { resetPreferences, setPreference, usePreferences, type Preferences } from "../utils/preferences";
import { kycCallAudio } from "../utils/kycCallAudio";
import { callsApi } from "../api/callsApi";
import type { ProviderInfo } from "../components/Calls/callUtils";
import { Badge, PageHeader, SectionCard } from "../components/ui";

/* ───────────── Appearance ───────────── */

const THEMES: { key: ThemeMode; label: string; hint: string; icon: ReactNode }[] = [
  { key: "light", label: "Light", hint: "Always light", icon: <Sun size={16} /> },
  { key: "dark", label: "Dark", hint: "Always dark", icon: <Moon size={16} /> },
  { key: "system", label: "Match computer", hint: "Follows your device", icon: <Laptop size={16} /> },
];

const ThemePreview = ({ kind }: { kind: ThemeMode }) => {
  const pane = (dark: boolean) => (
    <div className={`flex h-full flex-1 gap-1 p-1.5 ${dark ? "bg-gray-900" : "bg-gray-100"}`}>
      <div className={`w-3 rounded-sm ${dark ? "bg-gray-800" : "bg-white"}`} />
      <div className="flex flex-1 flex-col gap-1">
        <div className={`h-2 rounded-sm ${dark ? "bg-gray-700" : "bg-white"}`} />
        <div className={`flex-1 rounded-sm ${dark ? "bg-gray-800" : "bg-white"}`} />
      </div>
    </div>
  );
  return (
    <div className="flex h-16 overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700" aria-hidden>
      {kind === "system" ? (
        <>
          {pane(false)}
          {pane(true)}
        </>
      ) : (
        pane(kind === "dark")
      )}
    </div>
  );
};

const AppearanceCard = () => {
  const { mode, setMode, theme } = useTheme();
  return (
    <SectionCard title="Appearance" description={mode === "system" ? `Following your computer — ${theme} right now` : "Saved on this browser"}>
      <div role="radiogroup" aria-label="Theme" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {THEMES.map((t) => {
          const active = mode === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setMode(t.key)}
              className={`cursor-pointer rounded-xl border bg-white p-2.5 text-left transition dark:bg-gray-900 ${
                active ? "border-brand-500 ring-2 ring-brand-500/20" : "border-gray-200 hover:border-gray-300 dark:border-gray-700 dark:hover:border-gray-600"
              }`}
            >
              <ThemePreview kind={t.key} />
              <span className="mt-2 flex items-center gap-2 text-[13px] font-medium text-gray-900 dark:text-white">
                <span className={active ? "text-brand-600 dark:text-brand-300" : "text-gray-400"}>{t.icon}</span>
                {t.label}
              </span>
              <span className="block pl-6 text-[11px] text-gray-500 dark:text-gray-400">{t.hint}</span>
            </button>
          );
        })}
      </div>
    </SectionCard>
  );
};

/* ───────────── Notifications ───────────── */

type Perm = NotificationPermission | "unsupported";
const readPerm = (): Perm => (typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported");

const ToggleRow = ({ icon, title, hint, checked, onChange, extra }: { icon: ReactNode; title: string; hint: string; checked: boolean; onChange: (v: boolean) => void; extra?: ReactNode }) => (
  <div className="flex items-start gap-3 py-3">
    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">{icon}</span>
    <div className="min-w-0 flex-1">
      <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-white">{title}</p>
      <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">{hint}</p>
      {extra}
    </div>
    <Switch checked={checked} onChange={onChange} aria-label={title} />
  </div>
);

const NotificationsCard = () => {
  const prefs = usePreferences();
  const [perm, setPerm] = useState<Perm>(readPerm);
  const set = <K extends keyof Preferences>(k: K) => (v: Preferences[K]) => setPreference(k, v);

  // The browser setting can change in another tab or in site settings.
  useEffect(() => {
    const onFocus = () => setPerm(readPerm());
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  const allow = async () => {
    if (perm === "unsupported") return;
    const result = await Notification.requestPermission();
    setPerm(result);
    if (result === "granted") messageApi.success("Desktop notifications are on");
  };

  const test = () => {
    if (perm !== "granted") return;
    const n = new Notification("T2Drive admin", { body: "Desktop notifications work on this browser.", tag: "vd_test" });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  };

  const desktop: Record<Perm, { tone: "green" | "amber" | "red" | "gray"; label: string; text: string }> = {
    granted: { tone: "green", label: "On", text: "You'll get a desktop alert for video KYC calls when this tab is in the background." },
    default: { tone: "amber", label: "Not set up", text: "Allow them so a waiting video KYC call can reach you when this tab is in the background." },
    denied: { tone: "red", label: "Blocked", text: "Your browser blocks them for this site. Allow notifications in the browser's site settings (the icon left of the address bar), then come back." },
    unsupported: { tone: "gray", label: "Not available", text: "This browser doesn't support desktop notifications." },
  };
  const d = desktop[perm];

  return (
    <SectionCard
      title="Notifications"
      description="Saved on this browser only"
      action={
        <Button
          size="small"
          type="link"
          className="!px-0"
          onClick={() => {
            resetPreferences();
            messageApi.success("Notification settings reset");
          }}
        >
          Reset
        </Button>
      }
    >
      <div className="rounded-xl border border-gray-200 p-3 dark:border-gray-700">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
            {perm === "granted" ? <BellRing size={16} /> : <BellOff size={16} />}
          </span>
          <div className="min-w-[200px] flex-1">
            <p className="m-0 flex items-center gap-2 text-[13px] font-medium text-gray-900 dark:text-white">
              Desktop notifications <Badge tone={d.tone}>{d.label}</Badge>
            </p>
            <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">{d.text}</p>
          </div>
          {perm === "default" && (
            <Button type="primary" size="small" onClick={allow}>
              Allow
            </Button>
          )}
          {perm === "granted" && (
            <Button size="small" onClick={test}>
              Send a test
            </Button>
          )}
        </div>
      </div>

      <div className="mt-1 divide-y divide-gray-100 dark:divide-gray-800">
        <ToggleRow
          icon={<Bell size={15} />}
          title="Support pop-ups"
          hint="New support chats and messages. Never shown while you're on the Support page."
          checked={prefs.alertSupport}
          onChange={set("alertSupport")}
        />
        <ToggleRow
          icon={<UserRound size={15} />}
          title="Driver activity pop-ups"
          hint="New driver sign-ups, completed profiles and subscriptions."
          checked={prefs.alertDriverActivity}
          onChange={set("alertDriverActivity")}
        />
        <ToggleRow
          icon={<Volume2 size={15} />}
          title="Video KYC ringtone"
          hint="Rings while a driver is waiting on a video call. You can still mute a single call from its banner."
          checked={prefs.kycRingtone}
          onChange={set("kycRingtone")}
          extra={
            <Button size="small" type="link" className="!px-0" onClick={() => kycCallAudio.sample()}>
              Play sample
            </Button>
          }
        />
      </div>
      <p className="m-0 mt-1 text-[11px] text-gray-400">SOS alerts always show — they can't be turned off.</p>
    </SectionCard>
  );
};

/* ───────────── Platform settings (links) ───────────── */

interface LinkItem {
  key: string;
  title: string;
  hint: string;
  icon: ReactNode;
  to: string;
  visible: boolean;
  badge?: ReactNode;
}

const LinkCard = ({ item }: { item: LinkItem }) => {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate(item.to)}
      className="group flex w-full cursor-pointer items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 text-left transition hover:border-brand-300 hover:bg-brand-50/40 dark:border-gray-700 dark:bg-gray-900 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/5"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600 group-hover:bg-brand-100 group-hover:text-brand-700 dark:bg-gray-800 dark:text-gray-300 dark:group-hover:bg-brand-500/15 dark:group-hover:text-brand-300">
        {item.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[13px] font-medium text-gray-900 dark:text-white">
          {item.title}
          {item.badge}
        </span>
        <span className="block truncate text-[12px] text-gray-500 dark:text-gray-400">{item.hint}</span>
      </span>
      <ChevronRight size={16} className="shrink-0 text-gray-300 group-hover:text-brand-500" />
    </button>
  );
};

const PlatformCard = () => {
  const canWallet = useHasPermission("recharge", "read");
  const canFinance = useHasPermission("finance", "read");
  const canPricing = useHasPermission("pricing", "read");
  const canTaxes = useHasPermission("taxes", "read");
  const canAdmins = useHasPermission("admins", "read");
  const canSupport = useHasPermission("support_tickets", "read");
  const canDashboard = useHasPermission("dashboard", "read");
  const [provider, setProvider] = useState<ProviderInfo | null>(null);

  useEffect(() => {
    if (!canSupport) return;
    callsApi.provider().then(setProvider).catch(() => setProvider(null));
  }, [canSupport]);

  const items: LinkItem[] = [
    { key: "pricing", title: "Pricing & fare rules", hint: "Fares, driver pricing and combinations", icon: <Route size={16} />, to: "/PricingAndFareRules", visible: canPricing },
    { key: "wallet", title: "Ride wallet rules", hint: "Minimum balance and wallet behaviour for drivers", icon: <WalletCards size={16} />, to: "/ride-wallet/settings", visible: canWallet },
    { key: "finance", title: "Finance settings & policy", hint: "Penalties, refunds and cancellation policy", icon: <BadgeIndianRupee size={16} />, to: "/finance/settings", visible: canFinance },
    { key: "taxes", title: "Taxes", hint: "Tax rates applied to fares", icon: <Percent size={16} />, to: "/taxes", visible: canTaxes },
    { key: "admins", title: "Admins & roles", hint: "Who can sign in and what each role can do", icon: <ShieldUser size={16} />, to: "/admins", visible: canAdmins },
    {
      key: "calls",
      title: "Call desk",
      hint: provider?.configured ? `Exotel calling from ${provider.callerId}` : "Exotel calling isn't set up yet",
      icon: <PhoneCall size={16} />,
      to: "/support-calls",
      visible: canSupport,
      badge: provider ? <Badge tone={provider.configured ? "green" : "gray"}>{provider.configured ? "Exotel on" : "Exotel off"}</Badge> : undefined,
    },
    { key: "invoices", title: "Invoice templates", hint: "How trip invoices look", icon: <FileText size={16} />, to: "/InvoiceTemplates", visible: canDashboard },
  ];
  const shown = items.filter((i) => i.visible);
  if (!shown.length) return null;

  return (
    <SectionCard title="Platform settings" description="These change things for everyone — riders, drivers and the team">
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {shown.map((i) => (
          <LinkCard key={i.key} item={i} />
        ))}
      </div>
    </SectionCard>
  );
};

/* ───────────── Page ───────────── */

const Settings = () => {
  const navigate = useNavigate();
  const me = useAppSelector((s) => s.auth.currentUser);

  return (
    <div className="vd-page vd-page--scroll custom-scrollbar">
      <PageHeader title="Settings" description="How the admin panel looks and alerts you, and where to change platform settings" icon={<SettingsIcon size={20} />} />

      <div className="mx-auto w-full max-w-5xl space-y-4 px-4 pb-6 md:px-6">
        <SectionCard title="Account">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="m-0 truncate text-[13px] font-medium text-gray-900 dark:text-white">{me?.name || "—"}</p>
              <p className="m-0 truncate text-[12px] text-gray-500 dark:text-gray-400">{me?.email}</p>
            </div>
            <Tooltip title="Name, phone and password">
              <Button icon={<UserRound size={14} />} onClick={() => navigate("/profile")}>
                Profile & password
              </Button>
            </Tooltip>
          </div>
        </SectionCard>

        <AppearanceCard />
        <NotificationsCard />
        <PlatformCard />
      </div>
    </div>
  );
};

export default Settings;
