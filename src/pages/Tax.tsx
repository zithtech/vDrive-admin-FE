import React, { useEffect, useMemo, useState } from "react";
import { App as AntdApp, Button, InputNumber, Pagination, Switch, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { AlertTriangle, Car, Pencil, Percent, Plus, RefreshCw, Trash2, Wallet, X } from "lucide-react";
import TaxFormDrawer from "../components/Tax/TaxFormDrawer";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { useHasPermission } from "../hooks/usePermission";
import { useDriverPayoutTax, useTaxBreakdown } from "../hooks/useTaxedPricing";
import { fetchTaxes, addTax, updateTax, updateTaxStatus, deleteTax } from "../store/slices/taxSlice";
import type { Tax, TaxPayload } from "../store/slices/taxSlice";
import { messageApi } from "../utilities/antdStaticHolder";
import { Badge, EmptyState, PageHeader, SearchInput, StatCard } from "../components/ui";
import { KIND_META, gstConflict, kindOf, pct } from "../components/Tax/taxUtils";

type View = "all" | "on" | "off";

const inr = (v: number) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const TaxPage: React.FC = () => {
  const { modal } = AntdApp.useApp();
  const dispatch = useAppDispatch();
  const canCreate = useHasPermission("taxes", "create");
  const canUpdate = useHasPermission("taxes", "update");
  const canDelete = useHasPermission("taxes", "delete");
  const { taxes, isLoading } = useAppSelector((state) => state.tax);

  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [drawer, setDrawer] = useState<{ open: boolean; tax: Tax | null }>({ open: false, tax: null });
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [sampleFare, setSampleFare] = useState<number>(500);

  useEffect(() => {
    dispatch(fetchTaxes());
  }, [dispatch]);

  useEffect(() => setPage(1), [view, search]);

  const active = useMemo(() => taxes.filter((t) => t.is_active), [taxes]);
  const conflict = gstConflict(active);
  const fare = useTaxBreakdown(sampleFare || 0);
  const payout = useDriverPayoutTax(sampleFare || 0);
  const fareRate = sampleFare ? (fare.totalTaxAmount / sampleFare) * 100 : 0;

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...taxes]
      .filter((t) => (view === "on" ? t.is_active : view === "off" ? !t.is_active : true))
      .filter((t) => !q || [t.tax_name, t.tax_code, t.indian_tax, t.description].some((v) => (v || "").toLowerCase().includes(q)))
      .sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.tax_name.localeCompare(b.tax_name));
  }, [taxes, view, search]);
  const paged = shown.slice((page - 1) * pageSize, page * pageSize);

  const save = (values: TaxPayload) => {
    const editing = drawer.tax;
    const request = editing ? dispatch(updateTax({ id: editing.id, taxData: values })) : dispatch(addTax(values));
    request.then((res) => {
      if (!("error" in res)) {
        messageApi.success(editing ? `${values.tax_name} saved` : `${values.tax_name} created`);
        setDrawer({ open: false, tax: null });
      }
    });
  };

  const setStatus = async (t: Tax, next: boolean) => {
    setTogglingId(t.id);
    const res = await dispatch(updateTaxStatus({ id: t.id, is_active: next }));
    setTogglingId(null);
    if (!("error" in res)) messageApi.success(next ? `${t.tax_name} is on` : `${t.tax_name} is off`);
  };

  const toggle = (t: Tax, next: boolean) => {
    const clash = next ? gstConflict([...active, { ...t, is_active: true }]) : null;
    if (clash) {
      modal.confirm({
        title: `Turn on ${t.tax_name}?`,
        content: clash,
        okText: "Turn on anyway",
        onOk: () => setStatus(t, true),
      });
      return;
    }
    setStatus(t, next);
  };

  const remove = (t: Tax) =>
    modal.confirm({
      title: `Delete ${t.tax_name}?`,
      content: t.is_active ? "It's on right now — fares will stop including it straight away." : "This can't be undone.",
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await dispatch(deleteTax(t.id));
        if (!("error" in res)) messageApi.success(`${t.tax_name} deleted`);
      },
    });

  const columns: ColumnsType<Tax> = [
    {
      title: "Tax",
      key: "tax",
      render: (_, t) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-semibold text-gray-900 dark:text-white">{t.tax_name}</span>
            {t.is_default && <Badge tone="gray">Default</Badge>}
          </div>
          <p className="m-0 truncate font-mono text-[11px] text-gray-500 dark:text-gray-400">{t.tax_code}</p>
        </div>
      ),
    },
    {
      title: <span className="block text-right">Rate</span>,
      key: "rate",
      width: 90,
      render: (_, t) => <p className="m-0 text-right text-[14px] font-semibold tabular-nums text-gray-900 dark:text-white">{pct(t.percentage)}</p>,
    },
    {
      title: "Applies to",
      key: "applies",
      width: 260,
      render: (_, t) => {
        const k = KIND_META[kindOf(t)];
        return (
          <div className="flex items-center gap-2">
            <Badge tone={k.tone}>{k.label}</Badge>
            <span className="truncate text-[12px] text-gray-600 dark:text-gray-300">{k.appliesTo}</span>
          </div>
        );
      },
    },
    {
      title: "Note",
      key: "note",
      render: (_, t) => <span className="line-clamp-1 text-[12px] text-gray-500 dark:text-gray-400">{t.description || "—"}</span>,
    },
    {
      title: "",
      key: "act",
      width: 140,
      render: (_, t) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Tooltip title={canUpdate ? (t.is_active ? "Turn off" : "Turn on") : "You can't change taxes"}>
            <Switch size="small" checked={t.is_active} loading={togglingId === t.id} disabled={!canUpdate} onChange={(v) => toggle(t, v)} aria-label={`${t.tax_name} on`} />
          </Tooltip>
          <Tooltip title={canUpdate ? "Edit" : "View"}>
            <Button type="text" size="small" aria-label={`Edit ${t.tax_name}`} icon={<Pencil size={14} />} onClick={() => setDrawer({ open: true, tax: t })} />
          </Tooltip>
          {canDelete && (
            <Tooltip title="Delete">
              <Button type="text" size="small" danger aria-label={`Delete ${t.tax_name}`} icon={<Trash2 size={14} />} onClick={() => remove(t)} />
            </Tooltip>
          )}
        </div>
      ),
    },
  ];

  const counts: Record<View, number> = { all: taxes.length, on: active.length, off: taxes.length - active.length };
  const loadingFirst = isLoading && !taxes.length;

  return (
    <div className="vd-page vd-page--scroll">
      <PageHeader
        title="Taxes"
        description="Taxes added to rider fares, and TDS taken from driver payouts"
        icon={<Percent size={20} />}
        actions={
          <>
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={isLoading ? "animate-spin" : ""} />} onClick={() => dispatch(fetchTaxes())} />
            </Tooltip>
            {canCreate && (
              <Button type="primary" icon={<Plus size={15} />} onClick={() => setDrawer({ open: true, tax: null })}>
                New tax
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-col gap-4 px-4 pb-6 md:px-6">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard label="Taxes on" value={active.length} icon={<Percent size={18} />} tone={active.length ? "green" : "gray"} hint={`${counts.off} off`} loading={loadingFirst} />
          <StatCard label="Tax on a rider fare" value={pct(fareRate)} icon={<Car size={18} />} tone="brand" hint={fare.appliedTaxes.map((a) => a.taxCode).join(" + ") || "No fare taxes on"} loading={loadingFirst} />
          <StatCard
            label="TDS on driver payouts"
            value={payout.tdsTax ? pct(payout.tdsTax.percentage) : "None"}
            icon={<Wallet size={18} />}
            tone={payout.tdsTax ? "amber" : "gray"}
            hint={payout.tdsTax ? payout.tdsTax.tax_code : "No TDS tax is on"}
            loading={loadingFirst}
          />
          <StatCard
            label="Setup check"
            value={conflict ? "Needs a look" : "OK"}
            icon={<AlertTriangle size={18} />}
            tone={conflict ? "amber" : "gray"}
            hint={conflict ? "GST options overlap" : "No overlapping GST options"}
            loading={loadingFirst}
          />
        </div>

        {conflict && (
          <div className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>
              {conflict} Some fare calculations add every tax that's on, so riders could be charged twice. Turn off the ones you don't use.
            </span>
          </div>
        )}

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section className="vd-card overflow-hidden">
            <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-gray-100 px-3 pt-3 dark:border-gray-800" role="tablist" aria-label="Tax status">
              {(
                [
                  ["all", "All"],
                  ["on", "On"],
                  ["off", "Off"],
                ] as [View, string][]
              ).map(([k, label]) => {
                const on = view === k;
                return (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setView(k)}
                    className={`relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-0 bg-transparent px-3 text-[13px] transition-colors ${
                      on ? "font-semibold text-brand-700 dark:text-brand-300" : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                    }`}
                  >
                    {label}
                    <span
                      className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                        on ? "bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-200" : "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400"
                      }`}
                    >
                      {counts[k]}
                    </span>
                    {on && <span className="absolute -bottom-px left-2 right-2 h-[2px] rounded-full bg-brand-600 dark:bg-brand-400" />}
                  </button>
                );
              })}
            </div>
            <div className="vd-toolbar flex flex-wrap items-center gap-2.5 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
              <SearchInput value={search} onChange={setSearch} placeholder="Search name, code or note…" className="w-full sm:w-[280px]" />
              {(search || view !== "all") && (
                <Button
                  type="text"
                  icon={<X size={14} />}
                  onClick={() => {
                    setSearch("");
                    setView("all");
                  }}
                >
                  Reset
                </Button>
              )}
            </div>
            <Table
              columns={columns}
              dataSource={paged}
              rowKey="id"
              loading={isLoading}
              pagination={false}
              tableLayout="fixed"
              className="vd-table"
              scroll={{ x: 820 }}
              rowClassName={(t) => `cursor-pointer ${t.is_active ? "" : "opacity-60"}`}
              onRow={(t) => ({
                onClick: () => setDrawer({ open: true, tax: t }),
                onKeyDown: (e) => {
                  if (e.key === "Enter") setDrawer({ open: true, tax: t });
                },
                tabIndex: 0,
              })}
              locale={{
                emptyText:
                  search || view !== "all" ? (
                    <EmptyState icon={<Percent size={20} />} title="No taxes match" description="Try another tab or search." />
                  ) : (
                    <EmptyState
                      icon={<Percent size={20} />}
                      title="No taxes set up"
                      description="Rider fares won't include any tax until you add one."
                      action={
                        canCreate ? (
                          <Button type="primary" icon={<Plus size={14} />} onClick={() => setDrawer({ open: true, tax: null })}>
                            New tax
                          </Button>
                        ) : undefined
                      }
                    />
                  ),
              }}
            />
            {shown.length > pageSize && (
              <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-4 py-2.5 dark:border-gray-800">
                <span className="text-[12px] text-gray-500 dark:text-gray-400">
                  {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, shown.length)} of {shown.length}
                </span>
                <Pagination
                  current={page}
                  pageSize={pageSize}
                  total={shown.length}
                  size="small"
                  showSizeChanger
                  onChange={(p, s) => {
                    setPage(s !== pageSize ? 1 : p);
                    setPageSize(s);
                  }}
                />
              </div>
            )}
          </section>

          {/* Worked example */}
          <aside className="vd-card p-4 xl:sticky xl:top-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="m-0 text-sm font-semibold text-gray-900 dark:text-white">What a ride looks like</p>
              <InputNumber<number> size="small" prefix="₹" min={1} value={sampleFare} onChange={(v) => setSampleFare(v || 0)} className="!w-28" aria-label="Sample fare" />
            </div>
            <dl className="m-0 space-y-1.5 text-[13px]">
              <div className="flex justify-between">
                <dt className="text-gray-500 dark:text-gray-400">Fare before tax</dt>
                <dd className="m-0 tabular-nums text-gray-900 dark:text-white">{inr(fare.basePrice)}</dd>
              </div>
              {fare.appliedTaxes.map((a) => (
                <div key={a.taxCode} className="flex justify-between">
                  <dt className="text-gray-500 dark:text-gray-400">
                    {a.taxName} <span className="text-[11px]">({pct(a.taxPercentage)})</span>
                  </dt>
                  <dd className="m-0 tabular-nums text-gray-900 dark:text-white">+{inr(a.taxAmount)}</dd>
                </div>
              ))}
              <div className="flex justify-between border-t border-gray-100 pt-1.5 font-semibold dark:border-gray-800">
                <dt className="text-gray-700 dark:text-gray-200">Rider pays</dt>
                <dd className="m-0 tabular-nums text-gray-900 dark:text-white">{inr(fare.totalPrice)}</dd>
              </div>
            </dl>
            {payout.tdsTax && (
              <p className="mb-0 mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                On a {inr(sampleFare || 0)} payout, {inr(payout.tdsAmount)} TDS ({pct(payout.tdsTax.percentage)}) is held back — the driver receives {inr(payout.netPayout)}.
              </p>
            )}
            <p className="mb-0 mt-3 text-[11px] text-gray-400">
              Uses the admin preview rules: one GST option at a time (CGST + SGST, then CGST + UTGST, then IGST, then GST), plus VAT, surcharge and TCS. Professional tax isn't added to fares.
            </p>
          </aside>
        </div>
      </div>

      <TaxFormDrawer visible={drawer.open} onClose={() => setDrawer({ open: false, tax: null })} onSubmit={save} initialValues={drawer.tax} loading={isLoading} allTaxes={taxes} />
    </div>
  );
};

export default TaxPage;
