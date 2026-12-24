import { useEffect, useState, useCallback } from "react";
import { Segmented } from "antd";
import { CalendarClock, Car, IndianRupee, Users } from "lucide-react";

import StatCard from "../components/DashBoard/StatCard";
import RidesOverviewChart from "../components/DashBoard/RidesOverviewChart";
import RideStatusChart from "../components/DashBoard/RideStatusChart";
import DashboardLiveMap from "../components/DashBoard/DashboardLiveMap";
import RecentBookingsTable from "../components/DashBoard/RecentBookingsTable";
import TopDriversList from "../components/DashBoard/TopDriversList";
import BottomActionRow from "../components/DashBoard/BottomActionRow";

import axiosIns from "../api/axios";
import { useSocket } from "../hooks/useSocket";

const Dashboard = () => {
  const { socket } = useSocket();

  const [timeRange, setTimeRange] = useState<"today" | "overall">("today");

  const [stats, setStats] = useState<any>({
    activeDrivers: 0,
    totalDrivers: 0,
    totalScheduledRides: 0,
    todayTrips: 0,
    totalEarnings: 0,
    chartData: [],
    rideStatus: [],
    topDrivers: [],
    recentBookings: [],
    loading: true,
  });

  const fetchStats = useCallback(async () => {
    try {
      const response = await axiosIns.get("/api/drivers/dashboard-stats");

      if (response.data.success) {
        setStats((prev: any) => ({
          ...prev,
          ...response.data.data,
          loading: false,
        }));
      }
    } catch (error) {
      console.error("Failed to fetch dashboard stats:", error);
      setStats((prev: any) => ({ ...prev, loading: false }));
    }
  }, []);

  // Fetch on mount and whenever the dateRange changes
  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  // Socket listeners for real-time updates
  useEffect(() => {
    if (!socket) return;
    socket.emit("JOIN_ADMIN_ROOM");

    const handleUpdate = () => fetchStats();

    socket.on("driver_event", handleUpdate);
    socket.on("ADMIN_NEW_TRIP_ALERT", handleUpdate);
    socket.on("ADMIN_TRIP_ACCEPTED", handleUpdate);
    socket.on("ADMIN_TRIP_STATUS_UPDATE", handleUpdate);

    return () => {
      socket.off("driver_event", handleUpdate);
      socket.off("ADMIN_NEW_TRIP_ALERT", handleUpdate);
      socket.off("ADMIN_TRIP_ACCEPTED", handleUpdate);
      socket.off("ADMIN_TRIP_STATUS_UPDATE", handleUpdate);
    };
  }, [socket, fetchStats]);

  const isToday = timeRange === "today";
  const trendProps = (trend?: number) => (isToday && typeof trend === "number" ? { trend, trendText: "vs yesterday" } : {});
  const ongoingRides = (stats.rideStatus || []).find((r: any) => r.name === "Ongoing")?.value;
  const money = (n: number) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
  const num = (n: number) => Number(n || 0).toLocaleString("en-IN");

  return (
    <div className="vd-page vd-page--scroll custom-scrollbar">
      <div className="shrink-0 flex flex-col gap-4 px-4 md:px-6 pt-5 pb-6">
      <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="!m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50">Key metrics</h2>
          <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">{isToday ? "Since midnight, compared with yesterday" : "All-time platform totals"}</p>
        </div>
        <Segmented
          size="small"
          value={timeRange}
          onChange={(v) => setTimeRange(v as "today" | "overall")}
          options={[
            { value: "today", label: "Today" },
            { value: "overall", label: "All time" },
          ]}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title={isToday ? "Rides today" : "Total rides"}
          value={num(isToday ? stats.todayTrips : stats.totalTrips)}
          icon={<Car size={16} />}
          tone="brand"
          loading={stats.loading}
          hint={isToday ? undefined : "Since launch"}
          {...trendProps(stats.todayTripsTrend)}
        />
        <StatCard
          title={isToday ? "New drivers today" : "Total drivers"}
          value={num(isToday ? stats.todayNewDrivers : stats.totalDrivers)}
          icon={<Users size={16} />}
          tone="green"
          loading={stats.loading}
          hint={isToday ? undefined : "Registered drivers"}
          {...trendProps(stats.totalDriversTrend)}
        />
        <StatCard
          title={isToday ? "Revenue today" : "Total earnings"}
          value={money(isToday ? stats.todayRevenue : stats.totalEarnings)}
          icon={<IndianRupee size={16} />}
          tone="sky"
          loading={stats.loading}
          hint={isToday ? undefined : "Since launch"}
          {...trendProps(stats.totalEarningsTrend)}
        />
        <StatCard
          title={isToday ? "Bookings today" : "Scheduled bookings"}
          value={num(isToday ? stats.todayScheduledRides : stats.totalScheduledRides)}
          icon={<CalendarClock size={16} />}
          tone="amber"
          loading={stats.loading}
          hint={isToday ? undefined : "Scheduled rides"}
          {...trendProps(stats.totalScheduledRidesTrend)}
        />
      </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-5 flex flex-col min-h-[300px]">
          <RidesOverviewChart />
        </div>
        <div className="lg:col-span-4 flex flex-col min-h-[300px]">
          <RideStatusChart data={stats.rideStatus} />
        </div>
        <div className="lg:col-span-3 flex flex-col min-h-[300px] max-h-[360px] lg:max-h-none">
          <TopDriversList drivers={stats.topDrivers} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 flex flex-col min-h-[340px]">
          <RecentBookingsTable bookings={stats.recentBookings} loading={stats.loading} />
        </div>
        <div className="lg:col-span-5 flex flex-col min-h-[340px]">
          <DashboardLiveMap ongoingRides={stats.loading ? undefined : ongoingRides ?? 0} />
        </div>
      </div>

      <BottomActionRow stats={stats} />
      </div>
    </div>
  );
};

export default Dashboard;
