import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Avatar } from "antd";
import { AlertTriangle, ArrowRight, Ban, CircleAlert, Hourglass, LifeBuoy, Navigation, Phone, ReceiptText, Siren, Star, Trash2, Wallet } from "lucide-react";
import type { Customer } from "../../../pages/Customers";
import type { RiderOverview } from "../../../api/riderProfileApi";
import { formatStatusLabel } from "../../../utils/driverStatus";
import { riderIssueText, type RiderIssueCode } from "../../../utils/riderIssues";
import { Field, SectionCard } from "../../ui";
import { formatDate, formatDateTime, inrPaise, plural, tripPath, type RiderProfileTab } from "../profileUtils";

type Level = "warn" | "info";
interface OpenItem {
  key: string;
  level: Level;
  icon: ReactNode;
  text: ReactNode;
  action?: { label: string; tab?: RiderProfileTab; to?: string };
}

const DELETION_CLOSED = new Set(["CANCELLED", "COMPLETED"]);

/** "ta" → "Tamil"; anything the browser doesn't know is shown as stored. */
const languageName = (code: string) => {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) || code;
  } catch {
    return code;
  }
};

/** Things an admin may need to act on, worst first. Exported for tests. */
// eslint-disable-next-line react-refresh/only-export-components
export function openItemsOf(rider: Customer, overview: RiderOverview | null): OpenItem[] {
  const items: OpenItem[] = [];
  const issue = (code: RiderIssueCode) => rider.issues?.find((i) => i.code === code);
  // The overview has the detail; the list's issues stand in when it couldn't load.
  const openSos = overview ? overview.open_sos : Number(issue("OPEN_SOS")?.value || 0);
  const openTickets = overview ? overview.open_tickets : Number(issue("OPEN_TICKETS")?.value || 0);

  if (openSos) {
    items.push({
      key: "sos",
      level: "warn",
      icon: <Siren size={15} />,
      text: `${plural(openSos, "SOS alert")} still open`,
      action: { label: "View SOS", tab: "sos" },
    });
  }
  const stuck = issue("STUCK_TRIP");
  if (stuck) {
    items.push({
      key: "stuck",
      level: "warn",
      icon: <Hourglass size={15} />,
      text: `${riderIssueText(stuck)}. Check whether it should be completed or cancelled; until then it counts as in progress.`,
      action: stuck.trip_id ? { label: "Open trip", to: tripPath(stuck.trip_id) } : { label: "View trips", tab: "trips" },
    });
  }
  if (rider.on_trip && rider.current_trip_id && rider.current_trip_id !== stuck?.trip_id) {
    items.push({
      key: "trip",
      level: "info",
      icon: <Navigation size={15} />,
      text: (
        <>
          On a trip now{rider.current_trip_code ? ` · ${rider.current_trip_code}` : ""}
          {rider.current_trip_status ? ` · ${formatStatusLabel(rider.current_trip_status.toLowerCase())}` : ""}
          {rider.current_trip_driver ? ` with ${rider.current_trip_driver}` : ""}
        </>
      ),
      action: { label: "Open trip", to: tripPath(rider.current_trip_id) },
    });
  }
  if (overview && overview.outstanding_paise > 0) {
    items.push({
      key: "penalty",
      level: "warn",
      icon: <Wallet size={15} />,
      text: `Owes ${inrPaise(overview.outstanding_paise)} in cancellation penalties. They can't book until it's paid.`,
      action: { label: "View wallet", tab: "wallet" },
    });
  } else if (rider.has_unpaid_penalty) {
    items.push({ key: "penalty", level: "warn", icon: <Wallet size={15} />, text: "Has an unpaid penalty", action: { label: "View wallet", tab: "wallet" } });
  }
  const unpaid = issue("UNPAID_FARE");
  if (unpaid) {
    items.push({ key: "unpaid", level: "warn", icon: <ReceiptText size={15} />, text: riderIssueText(unpaid), action: { label: "View trips", tab: "trips" } });
  }
  if (openTickets) {
    items.push({
      key: "tickets",
      level: "warn",
      icon: <LifeBuoy size={15} />,
      text: `${plural(openTickets, "support ticket")} open`,
      action: { label: "View tickets", tab: "ratings" },
    });
  }
  const cancels = issue("HIGH_CANCEL_RATE");
  if (cancels) {
    items.push({ key: "cancels", level: "warn", icon: <Ban size={15} />, text: riderIssueText(cancels), action: { label: "View trips", tab: "trips" } });
  }
  const rating = issue("LOW_RATING");
  if (rating) {
    items.push({ key: "rating", level: "warn", icon: <Star size={15} />, text: riderIssueText(rating), action: { label: "View ratings", tab: "ratings" } });
  }
  const deletion = overview?.deletion_request;
  if (deletion && !DELETION_CLOSED.has(String(deletion.status).toUpperCase())) {
    items.push({
      key: "deletion",
      level: "warn",
      icon: <Trash2 size={15} />,
      text: (
        <>
          Asked to delete their account{deletion.requested_at ? ` on ${formatDate(deletion.requested_at)}` : ""}
          {deletion.scheduled_deletion_date ? `; due ${formatDate(deletion.scheduled_deletion_date)}` : ""}
          {deletion.reason ? ` · “${deletion.reason}”` : ""}
        </>
      ),
    });
  } else if (!overview && issue("DELETION_REQUESTED")) {
    items.push({ key: "deletion", level: "warn", icon: <Trash2 size={15} />, text: riderIssueText(issue("DELETION_REQUESTED")!) });
  }
  if (Number(rider.wallet_balance) < 0) {
    items.push({ key: "wallet", level: "info", icon: <Wallet size={15} />, text: "Wallet balance is negative", action: { label: "View wallet", tab: "wallet" } });
  }
  return items;
}

interface Props {
  rider: Customer;
  overview: RiderOverview | null;
  /** Opens a tab here, or on the full profile when this view doesn't have it. */
  onOpenTab: (tab: RiderProfileTab) => void;
}

const OverviewTab = ({ rider, overview, onOpenTab }: Props) => {
  const items = openItemsOf(rider, overview);
  const warn = items.filter((i) => i.level === "warn").length;
  const contacts = rider.emergency_contacts || [];

  return (
    <div className="space-y-4">
      {items.length > 0 && (
        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              {warn ? <AlertTriangle size={15} className="text-amber-500" /> : <CircleAlert size={15} className="text-gray-400" />}
              {warn ? "Needs attention" : "Good to know"}
            </span>
          }
          bodyClassName=""
        >
          <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
            {items.map((i) => {
              const canOpen = !!i.action;
              return (
                <li key={i.key} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="flex items-start gap-2.5 min-w-0 text-[13px]">
                    <span className={`mt-0.5 shrink-0 ${i.level === "warn" ? "text-amber-600 dark:text-amber-400" : "text-gray-400"}`}>{i.icon}</span>
                    <span className="text-gray-800 dark:text-gray-200 break-words">{i.text}</span>
                  </div>
                  {canOpen &&
                    (i.action!.to ? (
                      <Link to={i.action!.to} className="shrink-0 inline-flex items-center gap-1 text-[12px] font-medium text-brand-600 dark:text-brand-300">
                        {i.action!.label} <ArrowRight size={12} />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenTab(i.action!.tab!)}
                        className="shrink-0 inline-flex items-center gap-1 p-0 border-0 bg-transparent cursor-pointer text-[12px]! font-medium text-brand-600! dark:text-brand-300!"
                      >
                        {i.action!.label} <ArrowRight size={12} />
                      </button>
                    ))}
                </li>
              );
            })}
          </ul>
        </SectionCard>
      )}

      <SectionCard title="Personal details">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 m-0">
          <Field label="Full name" value={rider.full_name} />
          <Field label="Gender" value={rider.gender ? formatStatusLabel(rider.gender) : undefined} />
          <Field
            label="Phone"
            value={
              rider.phone_number && (
                <a href={`tel:${rider.phone_number}`} className="text-gray-900 dark:text-gray-100 hover:text-brand-600 tabular-nums">
                  {rider.phone_number}
                </a>
              )
            }
          />
          <Field
            label="Email"
            value={
              rider.email && (
                <a href={`mailto:${rider.email}`} className="text-gray-900 dark:text-gray-100 hover:text-brand-600 break-all">
                  {rider.email}
                </a>
              )
            }
          />
          {rider.alternate_contact && <Field label="Alternate contact" value={<span className="tabular-nums">{rider.alternate_contact}</span>} />}
          {rider.date_of_birth && <Field label="Date of birth" value={formatDate(rider.date_of_birth)} />}
          {rider.language && <Field label="Language" value={languageName(rider.language)} />}
        </dl>
      </SectionCard>

      <SectionCard title="Emergency contacts" description={contacts.length ? `${contacts.length} registered` : undefined} bodyClassName="">
        {contacts.length === 0 ? (
          <p className="m-0 px-4 py-5 text-[13px] text-gray-400">No emergency contacts registered.</p>
        ) : (
          <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
            {contacts.map((c, i) => (
              <li key={i} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar size={32} className="!bg-gray-100 !text-gray-600 dark:!bg-gray-800 dark:!text-gray-300 shrink-0">
                    {c.name?.charAt(0)?.toUpperCase()}
                  </Avatar>
                  <div className="min-w-0">
                    <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100 truncate">{c.name}</p>
                    {c.relationship && <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">{formatStatusLabel(c.relationship)}</p>}
                  </div>
                </div>
                <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1.5 text-[13px] text-gray-700 dark:text-gray-300 hover:text-brand-600 tabular-nums">
                  <Phone size={13} /> {c.phone}
                </a>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="Account">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 m-0">
          <Field label="Rider ID" value={rider.user_code && <span className="font-mono">{rider.user_code}</span>} />
          <Field label="Status" value={formatStatusLabel(rider.status)} />
          <Field label="Joined" value={formatDateTime(rider.created_at)} />
          <Field label="Last updated" value={formatDateTime(rider.updated_at)} />
          <Field label="Last seen in the app" value={overview ? formatDateTime(overview.last_active_at) || "Never" : undefined} />
          <Field label="Signed-in devices" value={overview ? overview.active_sessions : undefined} />
          <Field label="Last booking" value={formatDateTime(rider.last_booking_at) || "Never"} />
          <Field label="Saved places" value={overview ? overview.favourite_places : undefined} />
        </dl>
      </SectionCard>
    </div>
  );
};

export default OverviewTab;
