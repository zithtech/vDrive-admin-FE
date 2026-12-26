import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Avatar, Button, Drawer, Dropdown, Input, Modal, Select, Skeleton, Tooltip, message } from "antd";
import dayjs from "dayjs";
import {
  ArrowRight,
  CalendarClock,
  Copy,
  ExternalLink,
  History,
  MessageCircle,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Phone,
  RefreshCcw,
  StickyNote,
  Trash2,
  UserCheck,
  UserPlus,
  UserRound,
  X,
} from "lucide-react";
import { Badge, Field } from "../ui";
import { initialsOf } from "../../utils/initials";
import { errorText } from "../../utils/apiError";
import { outreachApi, type ContactChannel, type Lead, type LeadDetail, type LeadEvent, type OutreachStatus } from "../../api/outreachApi";
import {
  CHANNELS,
  CLOSED,
  ONBOARDING_STEPS,
  STAGE_META,
  STATUS_META,
  followUpInfo,
  leadName,
  outcomeLabel,
  stepIndex,
  stepLabel,
  waLink,
} from "./outreachMeta";
import { ContactModal, LeadFormModal, StatusModal } from "./LeadModals";

interface Props {
  leadId: number | null;
  admins: { id: string; name: string }[];
  states: string[];
  meId?: string;
  can: { update: boolean; delete: boolean; onboard: boolean; viewDrivers: boolean };
  onClose: () => void;
  /** Something about the lead changed (refresh the list). */
  onChanged: () => void;
  onOpenLead: (id: number) => void;
}

const FIELD_LABEL: Record<string, string> = {
  driver_name: "name",
  phone: "phone",
  mail: "e-mail",
  pincode: "pincode",
  dob: "date of birth",
  area: "area",
  street: "street",
  address: "address",
  district: "district",
  state: "state",
  country: "country",
};

const statusLabel = (s?: string | null) => (s ? STATUS_META[s as OutreachStatus]?.label || s : "");

function eventView(e: LeadEvent): { icon: ReactNode; title: ReactNode; detail?: ReactNode } {
  const meta = (e.meta || {}) as Record<string, unknown>;
  switch (e.kind) {
    case "call":
    case "whatsapp":
    case "sms":
      return { icon: CHANNELS[e.kind].icon, title: `${CHANNELS[e.kind].label} · ${outcomeLabel(e.kind, e.outcome)}`, detail: e.body };
    case "note":
      return { icon: <StickyNote size={14} />, title: "Note", detail: e.body };
    case "status": {
      const extra = [
        meta.reason ? `Reason: ${meta.reason}` : null,
        meta.followUpAt ? `Follow up ${dayjs(String(meta.followUpAt)).format("D MMM, h:mm A")}` : null,
      ].filter(Boolean);
      return {
        icon: STATUS_META[e.to_status as OutreachStatus]?.icon,
        title: (
          <>
            {statusLabel(e.from_status)} <ArrowRight size={12} className="inline align-[-1px]" /> {statusLabel(e.to_status)}
          </>
        ),
        detail: [e.body, ...extra].filter(Boolean).join(" · ") || undefined,
      };
    }
    case "follow_up":
      return {
        icon: <CalendarClock size={14} />,
        title: meta.to ? `Follow-up moved to ${dayjs(String(meta.to)).format("D MMM, h:mm A")}` : "Follow-up cleared",
        detail: e.body,
      };
    case "assignment":
      return { icon: <UserCheck size={14} />, title: meta.toName ? `Owner: ${meta.toName}` : "Owner removed", detail: meta.fromName ? `Was ${meta.fromName}` : undefined };
    case "signup":
      return { icon: <UserPlus size={14} />, title: e.body || "Signup update", detail: meta.to ? stepLabel(String(meta.to)) : undefined };
    case "edited":
      return {
        icon: <Pencil size={14} />,
        title: "Edited details",
        detail: Array.isArray(meta.fields) ? (meta.fields as string[]).map((f) => FIELD_LABEL[f] || f).join(", ") : undefined,
      };
    case "created":
      return { icon: <NotebookPen size={14} />, title: "Lead added", detail: e.body };
    default:
      return { icon: <History size={14} />, title: e.kind, detail: e.body };
  }
}

function NextStep({ d, can, busy, onRefresh, onOnboard }: { d: LeadDetail; can: Props["can"]; busy: boolean; onRefresh: () => void; onOnboard: () => void }) {
  const { lead, driver } = d;
  const step = stepIndex(lead.onboarding_status);
  const driverLink = lead.driver_id && can.viewDrivers ? `/drivers/${lead.driver_id}` : null;

  return (
    <div className="rounded-xl border border-gray-100 p-3.5 dark:border-gray-800">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="m-0 text-[12px] font-semibold uppercase tracking-wide text-gray-400">Driver signup</p>
        <Badge tone={STAGE_META[lead.stage].tone} dot>
          {lead.stage === "in_progress" ? stepLabel(lead.onboarding_status) || "Signing up" : STAGE_META[lead.stage].label}
        </Badge>
      </div>

      {lead.stage === "not_registered" ? (
        <p className="m-0 text-[13px] text-gray-600 dark:text-gray-300">
          No driver account with this phone number yet. Onboard them here, or ask them to sign up in the driver app.
        </p>
      ) : (
        <>
          <ol className="m-0 mb-2 flex list-none gap-1 p-0" aria-label="Signup steps">
            {ONBOARDING_STEPS.map((s, i) => (
              <li key={s.key} className="flex-1">
                <div className={`h-1.5 rounded-full ${i <= step ? (lead.stage === "onboarded" ? "bg-emerald-500" : "bg-sky-500") : "bg-gray-200 dark:bg-gray-700"}`} />
                <span className={`mt-1 block truncate text-[10.5px] ${i <= step ? "text-gray-700 dark:text-gray-200" : "text-gray-400"}`}>{s.label}</span>
              </li>
            ))}
          </ol>
          {driver && (
            <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">
              {driver.t2d_id ? `${driver.t2d_id} · ` : ""}account since {driver.created_at ? dayjs(driver.created_at).format("D MMM YYYY") : "—"}
              {driver.status ? ` · ${driver.status.replace(/_/g, " ")}` : ""}
            </p>
          )}
        </>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {lead.stage === "not_registered" && can.onboard && (
          <Button type="primary" icon={<UserPlus size={14} />} onClick={onOnboard}>
            Onboard now
          </Button>
        )}
        {driverLink && (
          <Link to={driverLink}>
            <Button icon={<ExternalLink size={14} />}>Open driver profile</Button>
          </Link>
        )}
        {can.update && lead.stage !== "onboarded" && (
          <Tooltip title="Look this phone number up in driver accounts again">
            <Button icon={<RefreshCcw size={14} className={busy ? "animate-spin" : ""} />} loading={busy} onClick={onRefresh}>
              Check signup
            </Button>
          </Tooltip>
        )}
      </div>
    </div>
  );
}

const LeadDrawer = ({ leadId, admins, states, meId, can, onClose, onChanged, onOpenLead }: Props) => {
  const navigate = useNavigate();
  const [detail, setDetail] = useState<LeadDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [contact, setContact] = useState<ContactChannel | null>(null);
  const [statusModal, setStatusModal] = useState<{ initial?: OutreachStatus } | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async (id: number, quiet = false) => {
    if (!quiet) setLoading(true);
    setError(null);
    try {
      setDetail(await outreachApi.detail(id));
    } catch (caught) {
      setError(errorText(caught, "Could not load the lead"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setDetail(null);
    setNote("");
    if (leadId) load(leadId);
  }, [leadId, load]);

  const changed = () => {
    if (leadId) load(leadId, true);
    onChanged();
  };

  const lead = detail?.lead;
  const fu = followUpInfo(lead?.next_follow_up_at);
  const closed = lead && CLOSED.includes(lead.outreach_status);
  const isOpen = lead && !closed && lead.outreach_status !== "converted";

  const assign = async (adminId: string | null) => {
    if (!lead) return;
    try {
      await outreachApi.assign(lead.id, adminId);
      message.success(adminId ? "Owner set" : "Owner removed");
      changed();
    } catch (caught) {
      message.error(errorText(caught, "Could not change the owner"));
    }
  };

  const addNote = async () => {
    if (!lead || !note.trim()) return;
    setSavingNote(true);
    try {
      await outreachApi.addNote(lead.id, note.trim());
      setNote("");
      changed();
    } catch (caught) {
      message.error(errorText(caught, "Could not add the note"));
    } finally {
      setSavingNote(false);
    }
  };

  const refresh = async () => {
    if (!lead) return;
    setRefreshing(true);
    try {
      const r = await outreachApi.refresh(lead.id);
      if (r.data.found) message.success(r.message);
      else message.info(r.message);
      changed();
    } catch (caught) {
      message.error(errorText(caught, "Could not check the signup"));
    } finally {
      setRefreshing(false);
    }
  };

  const remove = () => {
    if (!lead) return;
    Modal.confirm({
      title: `Delete ${leadName(lead)}?`,
      content: "The lead and its call history are removed. The driver account, if any, is not touched.",
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await outreachApi.remove(lead.id);
          message.success("Lead deleted");
          onChanged();
          onClose();
        } catch (caught) {
          message.error(errorText(caught, "Could not delete the lead"));
        }
      },
    });
  };

  const copy = (text: string) => {
    navigator.clipboard.writeText(text);
    message.success("Copied");
  };

  return (
    <Drawer open={!!leadId} onClose={onClose} width="min(600px,100vw)" closable={false} destroyOnHidden styles={{ header: { display: "none" }, body: { padding: 0 } }}>
      <div className="flex h-full flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
          {lead ? (
            <div className="flex min-w-0 items-center gap-3">
              <Avatar size={42} className="!shrink-0 !bg-brand-50 !text-[14px] !font-semibold !text-brand-700 dark:!bg-brand-500/15 dark:!text-brand-300">
                {initialsOf(lead.driver_name || "") || <UserRound size={18} />}
              </Avatar>
              <div className="min-w-0">
                <h2 className="m-0 truncate text-[16px] font-semibold text-gray-900 dark:text-white">{leadName(lead)}</h2>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge tone={STATUS_META[lead.outreach_status].tone}>
                    <span className="inline-flex items-center gap-1">
                      {STATUS_META[lead.outreach_status].icon}
                      {STATUS_META[lead.outreach_status].label}
                    </span>
                  </Badge>
                  {lead.phone && (
                    <button type="button" onClick={() => copy(lead.phone as string)} className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 font-mono text-[12.5px] text-gray-600 hover:text-gray-900 dark:text-gray-300" aria-label="Copy phone">
                      +91 {lead.phone} <Copy size={11} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <Skeleton.Input active size="small" style={{ width: 220 }} />
          )}
          <div className="flex shrink-0 items-center gap-1">
            {lead && can.update && (
              <Tooltip title="Edit details">
                <Button type="text" aria-label="Edit details" icon={<Pencil size={15} />} onClick={() => setEditing(true)} />
              </Tooltip>
            )}
            {lead && can.delete && (
              <Dropdown trigger={["click"]} menu={{ items: [{ key: "delete", danger: true, icon: <Trash2 size={14} />, label: "Delete lead", onClick: remove }] }}>
                <Button type="text" aria-label="More actions" icon={<MoreHorizontal size={16} />} />
              </Dropdown>
            )}
            <Button type="text" aria-label="Close" icon={<X size={16} />} onClick={onClose} />
          </div>
        </div>

        {error ? (
          <div className="p-5 text-[13px] text-rose-600" role="alert">
            {error}{" "}
            <Button size="small" onClick={() => leadId && load(leadId)}>
              Retry
            </Button>
          </div>
        ) : loading || !detail || !lead ? (
          <div className="p-5">
            <Skeleton active paragraph={{ rows: 8 }} />
          </div>
        ) : (
          <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {can.update && (
              <div className="flex flex-wrap gap-2">
                {lead.phone && (
                  <>
                    <a href={`tel:${lead.phone}`}>
                      <Button icon={<Phone size={14} />}>Call</Button>
                    </a>
                    <a href={waLink(lead.phone)} target="_blank" rel="noopener noreferrer">
                      <Button icon={<MessageCircle size={14} />}>WhatsApp</Button>
                    </a>
                  </>
                )}
                <Button type="primary" icon={<NotebookPen size={14} />} onClick={() => setContact("call")}>
                  Log contact
                </Button>
                {lead.outreach_status !== "converted" && <Button onClick={() => setStatusModal({})}>Change status</Button>}
              </div>
            )}

            <NextStep
              d={detail}
              can={can}
              busy={refreshing}
              onRefresh={refresh}
              onOnboard={() => navigate(`/driver-offline-onboarding?lead=${lead.id}`)}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-gray-100 p-3.5 dark:border-gray-800">
                <p className="m-0 mb-2 text-[12px] font-semibold uppercase tracking-wide text-gray-400">Owner</p>
                {can.update ? (
                  <>
                    <Select
                      className="w-full"
                      value={lead.assigned_to ?? "__none"}
                      onChange={(v) => assign(v === "__none" ? null : v)}
                      showSearch
                      optionFilterProp="label"
                      aria-label="Owner"
                      options={[{ value: "__none", label: "No owner" }, ...admins.map((a) => ({ value: a.id, label: a.id === meId ? `${a.name} (you)` : a.name }))]}
                    />
                    {meId && lead.assigned_to !== meId && (
                      <Button type="link" size="small" className="!px-0" onClick={() => assign(meId)}>
                        Assign to me
                      </Button>
                    )}
                  </>
                ) : (
                  <p className="m-0 text-[13px] text-gray-800 dark:text-gray-200">{lead.assigned_name || "No owner"}</p>
                )}
              </div>
              <div className="rounded-xl border border-gray-100 p-3.5 dark:border-gray-800">
                <p className="m-0 mb-2 text-[12px] font-semibold uppercase tracking-wide text-gray-400">Next follow-up</p>
                {fu ? (
                  <Badge tone={fu.tone} dot>
                    {fu.label}
                  </Badge>
                ) : (
                  <p className="m-0 text-[13px] text-gray-500 dark:text-gray-400">{isOpen ? "None set" : "Not needed"}</p>
                )}
                {can.update && isOpen && (
                  <div>
                    <Button type="link" size="small" className="!px-0" onClick={() => setStatusModal({ initial: "follow_up" })}>
                      {fu ? "Reschedule" : "Set a follow-up"}
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {closed && lead.closed_reason && (
              <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">
                Closed: {lead.closed_reason}
              </div>
            )}

            <div className="rounded-xl border border-gray-100 p-3.5 dark:border-gray-800">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                <Field label="E-mail" value={lead.mail} />
                <Field label="Contact attempts" value={`${lead.contact_attempts}${lead.last_contacted_at ? ` · last ${dayjs(lead.last_contacted_at).format("D MMM, h:mm A")}` : ""}`} />
                <Field label="Address" value={[lead.address, lead.area, lead.street].filter(Boolean).join(", ") || undefined} className="col-span-2" />
                <Field label="District / city" value={lead.district} />
                <Field label="State" value={[lead.state, lead.pincode].filter(Boolean).join(" · ") || undefined} />
                <Field label="Date of birth" value={lead.dob ? dayjs(lead.dob).format("D MMM YYYY") : undefined} />
                <Field label="Source" value={lead.source === "manual" ? "Added by hand" : detail.upload ? `Import · ${detail.upload.filename}` : "Import"} />
              </div>
            </div>

            <div>
              <p className="m-0 mb-2 text-[12px] font-semibold uppercase tracking-wide text-gray-400">Timeline</p>
              {can.update && (
                <div className="mb-3 flex gap-2">
                  <Input.TextArea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={2000}
                    autoSize={{ minRows: 1, maxRows: 4 }}
                    placeholder="Add a note…"
                    aria-label="Add a note"
                    onPressEnter={(e) => {
                      if (!e.shiftKey) {
                        e.preventDefault();
                        addNote();
                      }
                    }}
                  />
                  <Button onClick={addNote} loading={savingNote} disabled={!note.trim()}>
                    Add
                  </Button>
                </div>
              )}
              {detail.events.length === 0 ? (
                <p className="m-0 text-[13px] text-gray-500">Nothing yet. Calls, messages and status changes show up here.</p>
              ) : (
                <ol className="m-0 list-none space-y-3 p-0" aria-label="Lead timeline">
                  {detail.events.map((e) => {
                    const v = eventView(e);
                    return (
                      <li key={e.id} className="flex gap-3">
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300">{v.icon}</span>
                        <div className="min-w-0 flex-1">
                          <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100">{v.title}</p>
                          {v.detail && <p className="m-0 whitespace-pre-wrap break-words text-[12.5px] text-gray-600 dark:text-gray-300">{v.detail}</p>}
                          <p className="m-0 text-[11.5px] text-gray-400">
                            {e.admin_name || "System"} · <Tooltip title={dayjs(e.created_at).format("D MMM YYYY, h:mm:ss A")}>{dayjs(e.created_at).format("D MMM, h:mm A")}</Tooltip>
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>
        )}
      </div>

      <ContactModal
        lead={contact && lead ? lead : null}
        channel={contact || "call"}
        onClose={() => setContact(null)}
        onDone={() => {
          setContact(null);
          changed();
        }}
      />
      <StatusModal
        open={!!statusModal && !!lead}
        leads={lead ? [lead] : []}
        initial={statusModal?.initial}
        onClose={() => setStatusModal(null)}
        onDone={() => {
          setStatusModal(null);
          changed();
        }}
      />
      <LeadFormModal
        open={editing}
        lead={lead as Lead | undefined}
        states={states}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          changed();
        }}
        onOpenExisting={(id) => {
          setEditing(false);
          onOpenLead(id);
        }}
      />
    </Drawer>
  );
};

export default LeadDrawer;
