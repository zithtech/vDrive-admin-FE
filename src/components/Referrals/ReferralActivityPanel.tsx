import React, { useEffect, useMemo, useState } from "react";
import { Button, Pagination, Segmented, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Info, Share2, X } from "lucide-react";
import dayjs from "dayjs";
import type { ReferralLog } from "../../store/slices/referralSlice";
import { Badge, EmptyState, SearchInput, type Tone } from "../ui";
import type { Audience } from "./referralUtils";

interface Props {
  logs: ReferralLog[];
  loading: boolean;
  audience: Audience;
  onAudience: (a: Audience) => void;
}

type View = "all" | ReferralLog["status"];

const STATUS: Record<ReferralLog["status"], { label: string; tone: Tone; hint: string }> = {
  PENDING: { label: "Waiting", tone: "amber", hint: "Joined, first ride not done yet" },
  COMPLETED: { label: "Rewarded", tone: "green", hint: "First ride done, rewards issued" },
  EXPIRED: { label: "Expired", tone: "gray", hint: "No longer counts for a reward" },
};

const Person = ({ name, phone, code }: { name?: string | null; phone?: string | null; code?: string | null }) => (
  <div className="min-w-0">
    <p className="truncate text-[13px] font-medium text-gray-900 dark:text-white">{name || <span className="text-gray-400">Not signed up</span>}</p>
    <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">
      {phone || "—"}
      {code && <span className="ml-1.5 font-mono text-gray-400">· {code}</span>}
    </p>
  </div>
);

const ReferralActivityPanel: React.FC<Props> = ({ logs, loading, audience, onAudience }) => {
  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  useEffect(() => setPage(1), [view, search, audience]);

  const counts = useMemo(() => {
    const c: Record<View, number> = { all: logs.length, PENDING: 0, COMPLETED: 0, EXPIRED: 0 };
    logs.forEach((l) => {
      if (c[l.status] != null) c[l.status] += 1;
    });
    return c;
  }, [logs]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (view !== "all" && l.status !== view) return false;
      if (!q) return true;
      return [l.referrer_name, l.referrer_phone, l.referral_code, l.referee_name, l.referee_phone].some((v) => (v || "").toLowerCase().includes(q));
    });
  }, [logs, view, search]);
  const paged = shown.slice((page - 1) * pageSize, page * pageSize);

  const columns: ColumnsType<ReferralLog> = [
    { title: "Invited by", key: "referrer", render: (_, l) => <Person name={l.referrer_name} phone={l.referrer_phone} code={l.referral_code} /> },
    { title: "Joined", key: "referee", render: (_, l) => <Person name={l.referee_name} phone={l.referee_phone} /> },
    {
      title: "Status",
      key: "status",
      width: 130,
      render: (_, l) => {
        const s = STATUS[l.status] || { label: l.status, tone: "gray" as Tone, hint: "" };
        return (
          <Tooltip title={s.hint}>
            <span>
              <Badge tone={s.tone} dot>
                {s.label}
              </Badge>
            </span>
          </Tooltip>
        );
      },
    },
    { title: "Joined on", key: "referred", width: 150, render: (_, l) => <span className="text-[12px] text-gray-600 dark:text-gray-400">{dayjs(l.referred_at).format("D MMM YYYY")}</span> },
    {
      title: "Rewarded on",
      key: "completed",
      width: 150,
      // completed_at is the row's last update, so it only means "rewarded" once the status is COMPLETED.
      render: (_, l) => <span className="text-[12px] text-gray-600 dark:text-gray-400">{l.status === "COMPLETED" && l.completed_at ? dayjs(l.completed_at).format("D MMM YYYY") : "—"}</span>,
    },
  ];

  const hasFilters = view !== "all" || !!search.trim();
  const reset = () => {
    setView("all");
    setSearch("");
  };

  return (
    <section className="vd-card flex min-h-[420px] flex-1 flex-col overflow-hidden">
      <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-gray-100 px-3 pt-3 dark:border-gray-800" role="tablist" aria-label="Referral status">
        {(
          [
            { key: "all", label: "All" },
            { key: "PENDING", label: "Waiting for first ride" },
            { key: "COMPLETED", label: "Rewarded" },
            { key: "EXPIRED", label: "Expired" },
          ] as { key: View; label: string }[]
        ).map((t) => {
          const on = view === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setView(t.key)}
              className={`relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-0 bg-transparent px-3 text-[13px] transition-colors ${
                on ? "font-semibold text-brand-700 dark:text-brand-300" : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
              }`}
            >
              {t.label}
              <span
                className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                  on ? "bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-200" : "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400"
                }`}
              >
                {counts[t.key]}
              </span>
              {on && <span className="absolute -bottom-px left-2 right-2 h-[2px] rounded-full bg-brand-600 dark:bg-brand-400" />}
            </button>
          );
        })}
      </div>

      <div className="vd-toolbar flex flex-wrap items-center gap-2.5 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
        <Segmented
          value={audience}
          onChange={(v) => onAudience(v as Audience)}
          options={[
            { label: "Drivers", value: "DRIVER" },
            { label: "Riders", value: "CUSTOMER" },
          ]}
        />
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone or code…" className="w-full sm:w-[300px]" />
        {hasFilters && (
          <Button type="text" icon={<X size={14} />} onClick={reset}>
            Reset
          </Button>
        )}
      </div>

      {audience === "CUSTOMER" && !loading && logs.length === 0 && (
        <p className="flex items-start gap-2 border-b border-gray-100 bg-sky-50 px-4 py-2.5 text-[12px] text-sky-800 dark:border-gray-800 dark:bg-sky-500/10 dark:text-sky-200">
          <Info size={14} className="mt-0.5 shrink-0" />
          The rider app records rider referrals in a separate place that this list doesn't read yet, so rider referrals won't appear here even when they happen.
        </p>
      )}

      <div className="min-h-0 flex-1">
        <Table
          columns={columns}
          dataSource={paged}
          rowKey="id"
          loading={loading}
          pagination={false}
          tableLayout="fixed"
          className="vd-table"
          scroll={{ x: 860, y: "calc(100vh - 430px)" }}
          locale={{
            emptyText: hasFilters ? (
              <EmptyState icon={<Share2 size={20} />} title="No referrals match" description="Try another tab or search." action={<Button onClick={reset}>Show all</Button>} />
            ) : (
              <EmptyState icon={<Share2 size={20} />} title="No referrals yet" description={audience === "DRIVER" ? "Drivers who join with another driver's code show up here." : "Nothing to show for riders."} />
            ),
          }}
        />
      </div>

      {shown.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-2.5 dark:border-gray-800">
          <span className="text-[12px] text-gray-500 dark:text-gray-400">
            {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, shown.length)} of {shown.length}
          </span>
          <Pagination
            current={page}
            pageSize={pageSize}
            total={shown.length}
            size="small"
            showSizeChanger
            pageSizeOptions={[10, 20, 50, 100]}
            onChange={(p, ps) => {
              setPage(ps !== pageSize ? 1 : p);
              setPageSize(ps);
            }}
          />
        </div>
      )}
    </section>
  );
};

export default ReferralActivityPanel;
