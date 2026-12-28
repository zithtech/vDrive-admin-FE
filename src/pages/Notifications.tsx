import React, { useEffect, useMemo, useState } from "react";
import { App as AntdApp, Button, DatePicker, Pagination, Tooltip } from "antd";
import { Bell, CheckCircle2, Clock, Plus, RefreshCw, Send, X, XCircle } from "lucide-react";
import dayjs, { type Dayjs } from "dayjs";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { createNotification, deleteNotification, fetchNotifications, updateNotification, type Notification } from "../store/slices/notificationSlice";
import { useHasPermission } from "../hooks/usePermission";
import { messageApi } from "../utilities/antdStaticHolder";
import { PageHeader, SearchInput, SegmentedTabs, StatCard } from "../components/ui";
import NotificationTable from "../components/Notifications/NotificationTable";
import NotificationDrawer, { type ComposerValues } from "../components/Notifications/NotificationDrawer";
import NotificationNotifyModal from "../components/Notifications/NotificationNotifyModal";
import { DELIVERY, deliveryOf, type DeliveryKey, type Target } from "../components/Notifications/notificationUtils";

type StatusFilter = "ALL" | DeliveryKey;
type Range = [Dayjs | null, Dayjs | null] | null;

const NotificationsPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const { modal } = AntdApp.useApp();
  const role = useAppSelector((s) => s.auth.role);
  const isSuperAdmin = role === "super_admin";
  const permCreate = useHasPermission("notifications", "create");
  const permUpdate = useHasPermission("notifications", "update");
  const permDelete = useHasPermission("notifications", "delete");
  const canCreate = isSuperAdmin || permCreate;
  const canUpdate = isSuperAdmin || permUpdate;
  const canDelete = isSuperAdmin || permDelete;

  const { notifications: data, isLoading: loading } = useAppSelector((s) => s.notification);

  const [target, setTarget] = useState<Target>("CUSTOMER");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<Range>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [composer, setComposer] = useState<{ open: boolean; value: Partial<Notification> | null }>({ open: false, value: null });
  const [sending, setSending] = useState<Notification | null>(null);

  useEffect(() => {
    dispatch(fetchNotifications(target));
  }, [dispatch, target]);

  useEffect(() => setPage(1), [target, status, search, range]);

  const list = useMemo(() => (Array.isArray(data) ? data : []), [data]);
  const queuedCount = list.filter((n) => deliveryOf(n) === "QUEUED").length;

  // While anything is sending, check back every 15s so the status updates by itself.
  useEffect(() => {
    if (!queuedCount) return;
    const t = window.setInterval(() => dispatch(fetchNotifications(target)), 15_000);
    return () => window.clearInterval(t);
  }, [queuedCount, dispatch, target]);

  const base = useMemo(() => {
    let r = [...list];
    const q = search.trim().toLowerCase();
    if (q) r = r.filter((n) => n.title?.toLowerCase().includes(q) || n.body?.toLowerCase().includes(q) || (n.coupon_code || n.promo_code || "").toLowerCase().includes(q));
    if (range?.[0] && range?.[1]) {
      const s = range[0].startOf("day");
      const e = range[1].endOf("day");
      r = r.filter((n) => n.created_at && !dayjs(n.created_at).isBefore(s) && !dayjs(n.created_at).isAfter(e));
    }
    return r.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [list, search, range]);

  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { ALL: base.length, NONE: 0, QUEUED: 0, COMPLETED: 0, FAILED: 0 };
    base.forEach((n) => c[deliveryOf(n)]++);
    return c;
  }, [base]);

  const filtered = useMemo(() => (status === "ALL" ? base : base.filter((n) => deliveryOf(n) === status)), [base, status]);
  const pageData = useMemo(() => filtered.slice((page - 1) * pageSize, page * pageSize), [filtered, page, pageSize]);
  const reached = useMemo(() => list.reduce((s, n) => s + Number(n.notify_count || 0), 0), [list]);

  const hasFilters = !!search.trim() || !!range || status !== "ALL";
  const clearFilters = () => {
    setSearch("");
    setRange(null);
    setStatus("ALL");
  };

  const openNew = () => setComposer({ open: true, value: null });
  const openExisting = (n: Notification) => setComposer({ open: true, value: n });
  const duplicate = (n: Notification) =>
    setComposer({
      open: true,
      value: { title: `${n.title} (copy)`, body: n.body, target_audience: n.target_audience, specific_user_id: n.specific_user_id, coupon_code: n.coupon_code, promo_code: n.promo_code },
    });

  const save = async (values: ComposerValues) => {
    const editingId = composer.value?.id;
    try {
      if (editingId) {
        await dispatch(updateNotification({ id: editingId, notificationData: { ...values, target_type: target } as never })).unwrap();
        messageApi?.success("Changes saved");
      } else {
        await dispatch(createNotification({ ...values, target_type: target } as never)).unwrap();
        messageApi?.success("Notification saved — send it from the list when you're ready");
      }
      setComposer({ open: false, value: null });
    } catch (err) {
      // Global API toast explains the failure.
      console.error("[Notifications] save failed", err);
    }
  };

  const remove = (n: Notification) =>
    modal.confirm({
      title: `Delete "${n.title}"?`,
      content: deliveryOf(n) === "COMPLETED" ? "People who already got it keep it on their phones. This only removes it from this list." : "This can't be undone.",
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await dispatch(deleteNotification({ id: n.id, target_type: target })).unwrap();
          messageApi?.success("Notification deleted");
        } catch (err) {
          console.error("[Notifications] delete failed", err);
        }
      },
    });

  const total = filtered.length;
  const rangeStart = total ? (page - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(page * pageSize, total);
  const initialLoad = loading && !list.length;

  const STATUS_TABS: { key: StatusFilter; label: string }[] = [
    { key: "ALL", label: "All" },
    { key: "NONE", label: DELIVERY.NONE.label },
    { key: "QUEUED", label: "Sending" },
    { key: "COMPLETED", label: DELIVERY.COMPLETED.label },
    { key: "FAILED", label: DELIVERY.FAILED.label },
  ];

  return (
    <div className="vd-page">
      <PageHeader
        title="Push notifications"
        description="Write, preview and send push messages to riders and drivers"
        icon={<Bell size={20} />}
        actions={
          <>
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={() => dispatch(fetchNotifications(target))} />
            </Tooltip>
            {canCreate && (
              <Button type="primary" icon={<Plus size={15} />} onClick={openNew}>
                New notification
              </Button>
            )}
          </>
        }
      />

      <div className="flex-1 min-h-0 flex flex-col gap-4 px-4 md:px-6 pb-5">
        <div className="shrink-0">
          <SegmentedTabs<Target>
            items={[
              { key: "CUSTOMER", label: "Riders" },
              { key: "DRIVER", label: "Drivers" },
            ]}
            value={target}
            onChange={setTarget}
          />
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
          <StatCard label="Notifications" value={list.length} icon={<Bell size={18} />} tone="brand" hint={`For ${target === "CUSTOMER" ? "riders" : "drivers"}`} loading={initialLoad} />
          <StatCard label="Sent" value={list.filter((n) => deliveryOf(n) === "COMPLETED").length} icon={<CheckCircle2 size={18} />} tone="green" hint={reached ? `${reached.toLocaleString("en-IN")} people reached` : "Nothing sent yet"} loading={initialLoad} />
          <StatCard label="Sending now" value={queuedCount} icon={<Clock size={18} />} tone={queuedCount ? "amber" : "gray"} hint={queuedCount ? "Updates by itself" : "Nothing queued"} loading={initialLoad} />
          <StatCard label="Failed" value={list.filter((n) => deliveryOf(n) === "FAILED").length} icon={<XCircle size={18} />} tone={list.some((n) => deliveryOf(n) === "FAILED") ? "red" : "gray"} hint="Try sending again" loading={initialLoad} />
        </div>

        <section className="vd-card flex-1 min-h-[400px] flex flex-col overflow-hidden">
          <div className="flex gap-1 overflow-x-auto no-scrollbar px-3 pt-3 border-b border-gray-100 dark:border-gray-800" role="tablist" aria-label="Delivery status">
            {STATUS_TABS.map((t) => {
              const on = status === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setStatus(t.key)}
                  className={`relative shrink-0 inline-flex items-center gap-1.5 h-9 px-3 border-0 bg-transparent text-[13px] cursor-pointer whitespace-nowrap ${
                    on ? "text-brand-700 font-semibold dark:text-brand-300" : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                  }`}
                >
                  {t.key === "QUEUED" && counts.QUEUED > 0 && <Send size={12} className="text-amber-500" />}
                  {t.label}
                  <span
                    className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-semibold tabular-nums inline-flex items-center justify-center ${
                      t.key === "FAILED" && counts.FAILED > 0
                        ? "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"
                        : on
                          ? "bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-200"
                          : "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400"
                    }`}
                  >
                    {counts[t.key]}
                  </span>
                  {on && <span className="absolute left-2 right-2 -bottom-px h-[2px] rounded-full bg-brand-600 dark:bg-brand-400" />}
                </button>
              );
            })}
          </div>

          <div className="vd-toolbar flex flex-wrap items-center gap-2.5 px-4 py-3 border-b border-gray-100 dark:border-gray-800">
            <SearchInput value={search} onChange={setSearch} placeholder="Search title, message or offer code…" className="w-full sm:w-[320px]" />
            <DatePicker.RangePicker value={range as [Dayjs, Dayjs] | null} onChange={(d) => setRange(d as Range)} placeholder={["Created from", "To"]} allowClear />
            {hasFilters && (
              <Button type="text" icon={<X size={14} />} onClick={clearFilters}>
                Clear
              </Button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
            <NotificationTable
              data={pageData}
              loading={initialLoad}
              target={target}
              canCreate={canCreate}
              canUpdate={canUpdate}
              canDelete={canDelete}
              hasFilters={hasFilters}
              onOpen={openExisting}
              onSend={setSending}
              onDuplicate={duplicate}
              onDelete={remove}
              onCreate={openNew}
              onClearFilters={clearFilters}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-gray-100 dark:border-gray-800">
            <span className="text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">
              Showing <b className="text-gray-700 dark:text-gray-200">{rangeStart}–{rangeEnd}</b> of <b className="text-gray-700 dark:text-gray-200">{total}</b>
            </span>
            <Pagination
              current={page}
              pageSize={pageSize}
              total={total}
              size="small"
              showSizeChanger
              pageSizeOptions={[10, 20, 50]}
              onChange={(p, ps) => {
                setPage(ps !== pageSize ? 1 : p);
                setPageSize(ps);
              }}
            />
          </div>
        </section>
      </div>

      <NotificationDrawer
        visible={composer.open}
        onClose={() => setComposer({ open: false, value: null })}
        onSubmit={save}
        initialValues={composer.value}
        defaultTarget={target}
        loading={loading && composer.open}
      />

      {sending && (
        <NotificationNotifyModal
          visible={!!sending}
          onCancel={() => setSending(null)}
          onSent={() => dispatch(fetchNotifications(target))}
          notificationData={sending}
          targetType={target}
        />
      )}
    </div>
  );
};

export default NotificationsPage;
