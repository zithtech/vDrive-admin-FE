import React from "react";
import { FileClock, Video, Car, FileX2, UserX } from "lucide-react";
import type { Driver } from "../../store/slices/driverSlice";
import { isVideoKycQueueDriver } from "../../utils/kycWaitTime";
import { isDrivingTestStageDriver } from "../../utils/driverOnboarding";
import { StatTab, type StatTabProps } from "../ui";

export type ApplicationView = "pending" | "video_kyc" | "driving_test" | "doc_rejected" | "rejected";

interface ApplicationStatsProps {
  drivers: Driver[];
  loading?: boolean;
  onSelectView?: (view: ApplicationView) => void;
  activeView?: string;
}

const ApplicationStats: React.FC<ApplicationStatsProps> = ({ drivers, loading, onSelectView, activeView }) => {
  const videoKyc = drivers.filter((d) => isVideoKycQueueDriver(d)).length;
  const drivingTest = drivers.filter((d) => !isVideoKycQueueDriver(d) && isDrivingTestStageDriver(d)).length;
  const pending = drivers.filter(
    (d) =>
      d.status !== "rejected" &&
      d.onboarding_status !== "DOCS_REJECTED" &&
      !isVideoKycQueueDriver(d) &&
      !isDrivingTestStageDriver(d),
  ).length;
  const docsRejected = drivers.filter((d) => d.status !== "rejected" && d.onboarding_status === "DOCS_REJECTED").length;
  const rejected = drivers.filter((d) => d.status === "rejected").length;
  const isLoading = loading && drivers.length === 0;

  const cards: (Omit<StatTabProps, "active" | "onClick" | "loading"> & { key: ApplicationView })[] = [
    { key: "pending", label: "Docs & profile", hint: "Awaiting document review", value: pending, icon: <FileClock size={18} />, tone: "amber" },
    { key: "video_kyc", label: "Video KYC", hint: "Live queue & appointments", value: videoKyc, icon: <Video size={18} />, tone: "sky", live: videoKyc > 0 },
    { key: "driving_test", label: "Driving test", hint: "KYC done, test pending", value: drivingTest, icon: <Car size={18} />, tone: "brand" },
    { key: "doc_rejected", label: "Docs rejected", hint: "Waiting for re-upload", value: docsRejected, icon: <FileX2 size={18} />, tone: "red" },
    { key: "rejected", label: "Rejected", hint: "Applications declined", value: rejected, icon: <UserX size={18} />, tone: "gray" },
  ];

  return (
    <div role="tablist" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
      {cards.map(({ key, ...c }) => (
        <StatTab
          key={key}
          {...c}
          loading={isLoading}
          active={activeView === key}
          onClick={() => onSelectView?.(key)}
        />
      ))}
    </div>
  );
};

export default ApplicationStats;
