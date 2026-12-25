import React, { useEffect, useRef, useState } from "react";
import { Avatar, Button, Tag, Tooltip } from "antd";
import {
  VideoCameraOutlined,
  PhoneOutlined,
  CloseOutlined,
  SoundOutlined,
  AudioMutedOutlined,
  CalendarOutlined,
  UserOutlined,
} from "@ant-design/icons";
import type { KycSessionData } from "./VideoKycModal";
import { getMediaUrl } from "../DriverDetails/DriverDetails";
import { kycCallAudio } from "../../utils/kycCallAudio";
import { getPreferences } from "../../utils/preferences";
import { formatClockDuration } from "../../utils/kycWaitTime";

export interface IncomingKycCallItem extends KycSessionData {
  receivedAtMs: number;
}

interface VideoKycCallBannerProps {
  incomingCalls: IncomingKycCallItem[];
  activeSession?: KycSessionData | null;
  isModalOpen: boolean;
  onAcceptIncoming: (call: IncomingKycCallItem) => void;
  onDismissIncoming: (sessionId: string) => void;
  onOpenQueue: () => void;
  onRestoreActiveCall?: () => void;
}

export const VideoKycCallBanner: React.FC<VideoKycCallBannerProps> = ({
  incomingCalls,
  activeSession,
  isModalOpen,
  onAcceptIncoming,
  onDismissIncoming,
  onOpenQueue,
  onRestoreActiveCall,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  // Starts muted when the ringtone is turned off in Settings; the banner button still toggles it.
  const [isMuted, setIsMuted] = useState<boolean>(() => !getPreferences().kycRingtone);

  const primaryCall = incomingCalls[0] || null;
  const primarySessionId = primaryCall?.sessionId;
  const primaryDriverName =
    `${primaryCall?.driver?.first_name || ""} ${primaryCall?.driver?.last_name || ""}`.trim() ||
    "Driver";
  const primaryDriverPhone = primaryCall?.driver?.phone_number || "N/A";
  const showMinimizedOutbound = Boolean(!primaryCall && activeSession && !isModalOpen);

  const onAcceptIncomingRef = useRef(onAcceptIncoming);
  useEffect(() => {
    onAcceptIncomingRef.current = onAcceptIncoming;
  }, [onAcceptIncoming]);

  // Live 1s timer while banner is visible
  useEffect(() => {
    if (!primarySessionId && !showMinimizedOutbound) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [primarySessionId, showMinimizedOutbound]);

  // Manage incoming ringtone loop while an incoming call is ringing and modal isn't open
  useEffect(() => {
    if (primarySessionId && !isModalOpen) {
      kycCallAudio.setMuted(isMuted);
      kycCallAudio.start("incoming");
      return () => {
        kycCallAudio.stop();
      };
    }
    return undefined;
  }, [primarySessionId, isModalOpen, isMuted]);

  // Optional Browser Notification if tab is in background
  useEffect(() => {
    if (!primaryCall || !primarySessionId || typeof window === "undefined" || !("Notification" in window)) {
      return;
    }
    if (!document.hidden || Notification.permission !== "granted") return;

    const notif = new Notification("Incoming Video KYC Call", {
      body: `${primaryDriverName} (${primaryDriverPhone}) is waiting for verification.`,
      tag: `video_kyc_${primarySessionId}`,
      requireInteraction: true,
    });
    notif.onclick = () => {
      window.focus();
      onAcceptIncomingRef.current(primaryCall);
      notif.close();
    };
    return () => {
      notif.close();
    };
  }, [primarySessionId, primaryCall, primaryDriverName, primaryDriverPhone]);

  if (!primaryCall && !showMinimizedOutbound) return null;

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    kycCallAudio.setMuted(next);
  };

  if (showMinimizedOutbound && activeSession) {
    const driverName =
      `${activeSession.driver?.first_name || ""} ${activeSession.driver?.last_name || ""}`.trim() ||
      "Driver";
    return (
      <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[1200] w-[min(780px,calc(100vw-24px))] animate-in fade-in slide-in-from-top-2 duration-200">
        <div className="bg-slate-900/95 backdrop-blur-md text-white rounded-2xl border border-blue-500/40 shadow-2xl px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="relative flex h-3 w-3 flex-shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-blue-500" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider text-blue-300">
                Active Video KYC Session
              </div>
              <div className="text-sm font-semibold truncate">
                {driverName} ({activeSession.driver?.phone_number || "—"})
              </div>
            </div>
          </div>
          {onRestoreActiveCall && (
            <Button
              type="primary"
              size="small"
              icon={<VideoCameraOutlined />}
              onClick={onRestoreActiveCall}
              className="bg-blue-600 hover:bg-blue-500 font-semibold flex-shrink-0"
            >
              Return to Call
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (!primaryCall) return null;

  const driver = primaryCall.driver;
  const driverName =
    `${driver?.first_name || ""} ${driver?.last_name || ""}`.trim() || "Driver Applicant";
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - primaryCall.receivedAtMs) / 1000));
  const queueExtraCount = incomingCalls.length - 1;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[1200] w-[min(940px,calc(100vw-24px))] animate-in fade-in slide-in-from-top-3 duration-200"
    >
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white border border-emerald-400/50 shadow-[0_20px_50px_rgba(15,23,42,0.45)] px-4 sm:px-6 py-3.5">
        {/* Top Accent Pulse Bar */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-400 via-cyan-400 to-blue-500 animate-pulse" />

        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Left: Pulsing Call Icon + Driver Identity */}
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative flex-shrink-0">
              <Avatar
                size={48}
                src={getMediaUrl(driver?.profile_pic_url)}
                icon={<UserOutlined />}
                className="bg-emerald-600 border-2 border-emerald-400/70"
              >
                {driverName[0]?.toUpperCase()}
              </Avatar>
              <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 items-center justify-center">
                  <VideoCameraOutlined className="text-[9px] text-white" />
                </span>
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-black uppercase tracking-widest text-emerald-300">
                  Incoming Video KYC Call
                </span>
                <Tag color="cyan" className="m-0 font-mono text-[11px] font-bold border-0">
                  {formatClockDuration(elapsedSeconds)}
                </Tag>
                {queueExtraCount > 0 && (
                  <Tag color="gold" className="m-0 text-[11px] font-bold border-0">
                    +{queueExtraCount} more waiting
                  </Tag>
                )}
              </div>

              <div className="text-base sm:text-lg font-bold text-white truncate leading-tight mt-0.5">
                {driverName}
              </div>

              <div className="text-xs text-slate-300 flex items-center gap-2 flex-wrap mt-0.5">
                <span className="font-mono flex items-center gap-1">
                  <PhoneOutlined className="text-emerald-400" />
                  {driver?.phone_number || "—"}
                </span>
                {primaryCall.t2driver && (
                  <>
                    <span className="text-slate-500">•</span>
                    <span className="font-mono text-cyan-300">{primaryCall.t2driver}</span>
                  </>
                )}
                {driver?.city && (
                  <>
                    <span className="text-slate-500">•</span>
                    <span>{driver.city}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap ml-auto">
            <Tooltip title={isMuted ? "Unmute Ringtone" : "Mute Ringtone"}>
              <Button
                shape="circle"
                icon={isMuted ? <AudioMutedOutlined /> : <SoundOutlined />}
                onClick={toggleMute}
                className="bg-white/10 border-white/20 text-white hover:bg-white/20"
              />
            </Tooltip>

            <Button
              icon={<CalendarOutlined />}
              onClick={() => {
                onDismissIncoming(primaryCall.sessionId);
                onOpenQueue();
              }}
              className="bg-white/10 border-white/20 text-white hover:bg-white/20 font-medium"
            >
              View Queue
            </Button>

            <Button
              type="primary"
              size="large"
              icon={<VideoCameraOutlined />}
              onClick={() => onAcceptIncoming(primaryCall)}
              className="bg-emerald-500 hover:bg-emerald-400 border-0 font-bold shadow-lg shadow-emerald-500/30"
            >
              Answer &amp; Join Call
            </Button>

            <Tooltip title="Dismiss Alert">
              <Button
                type="text"
                shape="circle"
                icon={<CloseOutlined className="text-slate-300 hover:text-white" />}
                onClick={() => onDismissIncoming(primaryCall.sessionId)}
              />
            </Tooltip>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VideoKycCallBanner;
