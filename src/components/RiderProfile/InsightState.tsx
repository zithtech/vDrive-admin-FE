import type { ReactNode } from "react";
import { Button, Spin } from "antd";
import { RotateCw } from "lucide-react";
import { EmptyState } from "../ui";

interface Props {
  loading: boolean;
  failed: boolean;
  hasData: boolean;
  icon: ReactNode;
  what: string;
  onRetry: () => void;
  children: () => ReactNode;
}

/** Spinner on the first load, a retry card when it failed, else the section. */
const InsightState = ({ loading, failed, hasData, icon, what, onRetry, children }: Props) => {
  if (failed) {
    return (
      <div className="vd-card">
        <EmptyState
          icon={icon}
          title={`Couldn't load ${what}`}
          description="Check your connection and try again."
          action={
            <Button icon={<RotateCw size={14} />} onClick={onRetry}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }
  if (loading && !hasData) {
    return (
      <div className="flex justify-center py-12">
        <Spin />
      </div>
    );
  }
  return <>{children()}</>;
};

export default InsightState;
