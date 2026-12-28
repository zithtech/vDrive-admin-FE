import React, { useEffect, useMemo, useRef } from "react";
import { Spin } from "antd";
import { Bot, MessageSquare } from "lucide-react";
import dayjs from "dayjs";
import { EmptyState } from "../ui";
import { dayLabel, isPersonSender, type ChatMessage } from "./supportUtils";

interface Props {
  messages: ChatMessage[];
  loading: boolean;
  meId?: string;
  personName: string;
  /** Names of teammates, to label replies that weren't yours. */
  agentNames: Record<string, string>;
  /** Id of the first message that was unread when the ticket was opened. */
  firstUnreadId?: string | null;
  onRetry?: (m: ChatMessage) => void;
}

const ChatThread: React.FC<Props> = ({ messages, loading, meId, personName, agentNames, firstUnreadId, onRetry }) => {
  const endRef = useRef<HTMLDivElement>(null);
  const unreadRef = useRef<HTMLDivElement>(null);
  const jumpedFor = useRef<string | null>(null);

  // First open: land on the "new messages" line; afterwards follow the latest message.
  useEffect(() => {
    if (firstUnreadId && jumpedFor.current !== firstUnreadId && unreadRef.current) {
      jumpedFor.current = firstUnreadId;
      unreadRef.current.scrollIntoView({ block: "center" });
      return;
    }
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, firstUnreadId]);

  const grouped = useMemo(() => {
    const out: { day: string; items: ChatMessage[] }[] = [];
    messages.forEach((m) => {
      const day = dayLabel(m.created_at);
      const last = out[out.length - 1];
      if (last && last.day === day) last.items.push(m);
      else out.push({ day, items: [m] });
    });
    return out;
  }, [messages]);

  if (loading && !messages.length) {
    return (
      <div className="flex flex-1 justify-center py-16">
        <Spin />
      </div>
    );
  }

  return (
    <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto bg-[#f6f7f9] px-4 py-4 dark:bg-[#0b1120]" aria-live="polite">
      {messages.length === 0 ? (
        <EmptyState icon={<MessageSquare size={20} />} title="No messages yet" description="Say hello — they'll get your reply in the app." />
      ) : (
        grouped.map((g) => (
          <div key={g.day} className="space-y-1.5">
            <div className="flex justify-center py-2">
              <span className="rounded-full border border-gray-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-gray-500 dark:border-gray-800 dark:bg-white/5 dark:text-gray-400">{g.day}</span>
            </div>
            {g.items.map((m, i) => {
              const divider =
                m.id === firstUnreadId ? (
                  <div ref={unreadRef} className="flex items-center gap-2 py-1.5" key={`${m.id}-new`}>
                    <span className="h-px flex-1 bg-brand-200 dark:bg-brand-500/30" />
                    <span className="text-[11px] font-semibold text-brand-700 dark:text-brand-300">New messages</span>
                    <span className="h-px flex-1 bg-brand-200 dark:bg-brand-500/30" />
                  </div>
                ) : null;

              if (m.sender_type === "system") {
                return (
                  <React.Fragment key={m.id}>
                    {divider}
                    <p className="m-0 px-8 py-1 text-center text-[12px] text-gray-500 dark:text-gray-400">{m.message}</p>
                  </React.Fragment>
                );
              }

              const fromTeam = m.sender_type === "admin";
              const bot = m.sender_type === "bot";
              const mine = fromTeam && (!m.sender_id || m.sender_id === meId);
              const prev = g.items[i - 1];
              const sameRun = prev && prev.sender_type === m.sender_type && prev.sender_id === m.sender_id && dayjs(m.created_at).diff(dayjs(prev.created_at), "minute") < 5;
              const who = bot ? null : fromTeam ? (mine ? null : agentNames[m.sender_id] || "Teammate") : isPersonSender(m.sender_type) && !sameRun ? personName : null;

              return (
                <React.Fragment key={m.id}>
                  {divider}
                  <div className={`flex ${fromTeam ? "justify-end" : "justify-start"} ${sameRun ? "" : "pt-1.5"}`}>
                    <div className={`flex max-w-[75%] flex-col ${fromTeam ? "items-end" : "items-start"}`}>
                      {bot && !sameRun && (
                        <span className="mb-0.5 inline-flex items-center gap-1 text-[11px] text-gray-400">
                          <Bot size={11} /> Auto-reply
                        </span>
                      )}
                      {who && !sameRun && <span className="mb-0.5 px-1 text-[11px] text-gray-400">{who}</span>}
                      <div
                        className={`whitespace-pre-wrap break-words px-3 py-2 text-[13px] leading-relaxed ${
                          fromTeam
                            ? mine
                              ? "rounded-2xl rounded-br-md bg-brand-600 text-white dark:bg-brand-500"
                              : "rounded-2xl rounded-br-md bg-brand-100 text-brand-900 dark:bg-brand-500/20 dark:text-brand-100"
                            : bot
                              ? "rounded-2xl rounded-bl-md bg-gray-100 text-gray-700 dark:bg-white/5 dark:text-gray-300"
                              : "rounded-2xl rounded-bl-md border border-gray-200 bg-white text-gray-900 dark:border-gray-800 dark:bg-[#111827] dark:text-gray-100"
                        } ${m.pending ? "opacity-70" : ""} ${m.failed ? "!bg-red-50 !text-red-900 ring-1 ring-red-200 dark:!bg-red-500/10 dark:!text-red-200 dark:ring-red-500/30" : ""}`}
                      >
                        {m.message}
                      </div>
                      <span className="mt-0.5 px-1 text-[10.5px] tabular-nums text-gray-400" title={dayjs(m.created_at).format("D MMM YYYY, h:mm A")}>
                        {dayjs(m.created_at).format("h:mm A")}
                        {mine && m.pending && !m.failed ? " · Sending…" : ""}
                      </span>
                      {m.failed && (
                        <span className="mt-0.5 px-1 text-[11px] text-red-600 dark:text-red-400">
                          Not sent{" "}
                          {onRetry && (
                            <button type="button" onClick={() => onRetry(m)} className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-red-700 underline dark:text-red-300">
                              Retry
                            </button>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        ))
      )}
      <div ref={endRef} />
    </div>
  );
};

export default ChatThread;
