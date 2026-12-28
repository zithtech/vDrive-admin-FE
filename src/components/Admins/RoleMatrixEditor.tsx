import React, { useState, useEffect, useMemo, useCallback } from "react";
import { App as AntdApp, Avatar, Button, Checkbox, Dropdown, Input, Modal, Select, Spin, Tooltip, message } from "antd";
import { ChevronDown, Copy, Info, Lock, LockOpen, Plus, RotateCcw, Save, Search, ShieldCheck } from "lucide-react";
import axiosIns from "../../api/axios";
import { useHasPermission } from "../../hooks/usePermission";
import type { AdminUser } from "../../store/slices/adminSlice";
import { Badge, EmptyState } from "../ui";
import { initialsOf } from "../../utils/initials";
import { ACTION_HINT, ACTION_LABEL, roleName } from "./adminUtils";
import { COLUMN_LABEL, MODULE_GROUPS, MODULE_INFO, STANDARD_ACTIONS, moduleLabel } from "./permissionCatalog";

interface Role {
  id: number | string;
  name: string;
  description: string;
  is_system: boolean;
  role_type?: string;
}

type Matrix = Record<string, Record<string, boolean>>;
type Level = "none" | "view" | "full";

interface RoleMatrixEditorProps {
  /** Admins, used to show who has each role. */
  admins?: AdminUser[];
  /** Pre-select this role (e.g. from an admin's "Edit permissions" link). */
  focusRoleId?: number | string | null;
  /** Called after roles are created / changed so the parent can refresh its list. */
  onRolesChanged?: () => void;
}

const isStandard = (a: string) => (STANDARD_ACTIONS as readonly string[]).includes(a);

/**
 * Apply one checkbox change to a module's actions.
 * Anything other than View needs View; turning View off turns everything off.
 */
const applyAction = (row: Record<string, boolean>, supported: string[], action: string, on: boolean) => {
  const next = { ...row, [action]: on };
  if (on && action !== "read" && supported.includes("read")) next.read = true;
  if (!on && action === "read") supported.forEach((a) => (next[a] = false));
  return next;
};

const levelRow = (supported: string[], level: Level) => {
  const row: Record<string, boolean> = {};
  supported.forEach((a) => (row[a] = level === "full" || (level === "view" && a === "read")));
  return row;
};

export const RoleMatrixEditor: React.FC<RoleMatrixEditorProps> = ({ admins = [], focusRoleId, onRolesChanged }) => {
  const { modal } = AntdApp.useApp();
  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<number | string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [matrix, setMatrix] = useState<Matrix>({});
  const [savedMatrix, setSavedMatrix] = useState<Matrix>({});
  const [catalog, setCatalog] = useState<{ module: string; actions: string[] }[]>([]);
  const [moduleSearch, setModuleSearch] = useState("");

  // Editing RBAC requires roles.update; creating a role requires roles.create.
  // With only roles.read the matrix is view-only (super_admin bypasses both).
  const canManageRoles = useHasPermission("roles", "update");
  const canCreateRoles = useHasPermission("roles", "create");

  const selectedRole = roles.find((r) => r.id === selectedRoleId);
  const isSuperRole = selectedRole?.name === "super_admin";
  const locked = !!selectedRole?.is_system || !canManageRoles;

  // The grid is driven entirely by the DB permission catalog (single source of truth).
  const actionsByModule = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const c of catalog) map[c.module] = c.actions;
    return map;
  }, [catalog]);
  const systemModules = useMemo(() => catalog.map((c) => c.module), [catalog]);
  const getSupportedActions = useCallback((m: string): string[] => actionsByModule[m] ?? [], [actionsByModule]);

  /** Non-standard actions (manage / verify / …) get their own "More" column. */
  const hasExtraActions = catalog.some((c) => c.actions.some((a) => !isStandard(a)));

  const changeCount = systemModules.reduce(
    (n, m) => n + getSupportedActions(m).filter((a) => !!matrix[m]?.[a] !== !!savedMatrix[m]?.[a]).length,
    0,
  );
  const dirty = changeCount > 0;

  // New role inputs
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const fetchCatalog = async () => {
    try {
      const response = await axiosIns.get("/api/roles/catalog");
      if (response.data && response.data.success) {
        setCatalog(response.data.data);
      } else {
        throw new Error("Unexpected /api/roles/catalog response");
      }
    } catch (err) {
      console.error("Failed to load permission catalog:", err);
      setCatalog([]);
      message.error("Could not load the permission catalog. The matrix is unavailable.");
    }
  };

  const fetchRoles = async () => {
    try {
      const response = await axiosIns.get("/api/roles");
      if (response.data && response.data.success) {
        const list: Role[] = response.data.data;
        setRoles(list);
        // Default to the first role that isn't super admin — that one has nothing to set.
        if (list.length > 0) setSelectedRoleId((cur) => cur ?? (list.find((r) => r.name !== "super_admin") ?? list[0]).id);
      } else {
        throw new Error("Unexpected /api/roles response");
      }
    } catch (err) {
      // Fail safe — never fabricate roles (placeholder ids corrupt admin_users.role_id).
      console.error("Failed to load roles:", err);
      setRoles([]);
      message.error("Could not load roles.");
    }
  };

  const fetchRolePermissions = async (roleId: number | string) => {
    setLoading(true);
    try {
      const response = await axiosIns.get(`/api/roles/${roleId}/permissions`);
      if (response.data && response.data.success) {
        setMatrix(response.data.data.permissions);
        setSavedMatrix(response.data.data.permissions);
      } else {
        throw new Error("Unexpected response");
      }
    } catch (err) {
      // Fail safe — show nothing rather than fabricated/cached permissions.
      console.error("Failed to load role permissions:", err);
      setMatrix({});
      setSavedMatrix({});
      message.error("Could not load this role's permissions.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCatalog();
    fetchRoles();
  }, []);

  useEffect(() => {
    if (focusRoleId != null) setSelectedRoleId(focusRoleId);
  }, [focusRoleId]);

  useEffect(() => {
    if (selectedRoleId) fetchRolePermissions(selectedRoleId);
  }, [selectedRoleId]);

  /** Switch role, asking first if there are unsaved changes. */
  const pickRole = (id: Role["id"]) => {
    if (id === selectedRoleId) return;
    if (!dirty) return setSelectedRoleId(id);
    modal.confirm({
      title: "Leave without saving?",
      content: `You have ${changeCount} unsaved change${changeCount === 1 ? "" : "s"} to ${roleName(selectedRole?.name)}.`,
      okText: "Leave without saving",
      cancelText: "Stay",
      okButtonProps: { danger: true },
      onOk: () => setSelectedRoleId(id),
    });
  };

  // ── Editing helpers ──
  const setCell = (m: string, action: string, on: boolean) =>
    setMatrix((prev) => ({ ...prev, [m]: applyAction(prev[m] || {}, getSupportedActions(m), action, on) }));

  const setModules = (mods: string[], level: Level) =>
    setMatrix((prev) => {
      const next = { ...prev };
      mods.forEach((m) => (next[m] = levelRow(getSupportedActions(m), level)));
      return next;
    });

  const setColumn = (mods: string[], action: string, on: boolean) =>
    setMatrix((prev) => {
      const next = { ...prev };
      mods.forEach((m) => {
        const sup = getSupportedActions(m);
        if (sup.includes(action)) next[m] = applyAction(next[m] || {}, sup, action, on);
      });
      return next;
    });

  const copyFromRole = async (role: Role) => {
    try {
      const res = await axiosIns.get(`/api/roles/${role.id}/permissions`);
      if (!res.data?.success) throw new Error("Unexpected response");
      setMatrix(res.data.data.permissions || {});
      message.info(`Copied from ${roleName(role.name)} — check it, then press Save`);
    } catch (err) {
      console.error("Failed to copy role permissions:", err);
      message.error(`Could not load ${roleName(role.name)}'s permissions.`);
    }
  };

  const handleSavePermissions = async () => {
    if (!selectedRoleId) return;
    setSaving(true);
    const payload = systemModules.map((moduleName) => {
      const actionsObj = matrix[moduleName] || {};
      const activeActions = Object.keys(actionsObj).filter(
        (act) => actionsObj[act] && getSupportedActions(moduleName).includes(act),
      );
      return { module: moduleName, actions: activeActions };
    });

    try {
      const res = await axiosIns.put(`/api/roles/${selectedRoleId}/permissions`, { permissions: payload });
      if (res.data && res.data.success) {
        message.success(`Saved. ${roleName(selectedRole?.name)} admins get the new access the next time a page loads.`);
        setSavedMatrix(matrix);
      } else {
        throw new Error("Unexpected response");
      }
    } catch (err) {
      // Fail safe — do not pretend a server save succeeded via local cache.
      console.error("Failed to save role permissions:", err);
      message.error("Failed to save role permissions. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateRole = async () => {
    if (!newRoleName.trim()) {
      return message.warning("Please enter a valid role name.");
    }
    const cleanName = newRoleName.trim().toLowerCase().replace(/\s+/g, "_");

    try {
      const response = await axiosIns.post("/api/roles", { name: cleanName, description: newRoleDesc });
      if (response.data && response.data.success) {
        message.success("Role created — now tick what it can do, then press Save.");
        setNewRoleName("");
        setNewRoleDesc("");
        setIsCreateModalOpen(false);
        await fetchRoles();
        setSelectedRoleId(response.data.data.id);
        onRolesChanged?.();
      } else {
        throw new Error("Unexpected response");
      }
    } catch (err) {
      // Fail safe — never fabricate a role with a placeholder id locally.
      console.error("Failed to create role:", err);
      message.error("Failed to create role. Please try again.");
    }
  };

  const handleRoleTypeChange = async (roleId: Role["id"], roleType: string) => {
    try {
      const res = await axiosIns.patch(`/api/roles/${roleId}/type`, { roleType });
      if (res.data && res.data.success) {
        message.success(roleType === "system" ? "Role locked" : "Role unlocked — you can now change its permissions");
        fetchRoles();
        onRolesChanged?.();
      } else {
        throw new Error("Unexpected response");
      }
    } catch (err) {
      console.error("Failed to update role type:", err);
      message.error("Failed to update role type. Please try again.");
    }
  };

  const lockRole = () => {
    if (!selectedRole) return;
    if (!dirty) return handleRoleTypeChange(selectedRole.id, "system");
    modal.confirm({
      title: "Lock without saving?",
      content: "Your unsaved changes will be lost.",
      okText: "Discard and lock",
      okButtonProps: { danger: true },
      onOk: () => {
        setMatrix(savedMatrix);
        return handleRoleTypeChange(selectedRole.id, "system");
      },
    });
  };

  // ── Derived view data ──
  const membersOf = (role: Role) => admins.filter((a) => String(a.role_id) === String(role.id) || (!a.role_id && a.role === role.name));
  const members = selectedRole ? membersOf(selectedRole) : [];

  const q = moduleSearch.trim().toLowerCase();
  const matches = (m: string) => !q || moduleLabel(m).toLowerCase().includes(q) || (MODULE_INFO[m]?.hint || "").toLowerCase().includes(q);
  const known = new Set(MODULE_GROUPS.flatMap((g) => g.modules));
  const groups = [
    ...MODULE_GROUPS.map((g) => ({ ...g, modules: g.modules.filter((m) => systemModules.includes(m)) })),
    { key: "other", label: "Other", modules: systemModules.filter((m) => !known.has(m)).sort() },
  ]
    .map((g) => ({ ...g, modules: g.modules.filter(matches) }))
    .filter((g) => g.modules.length > 0);
  const visibleModules = groups.flatMap((g) => g.modules);

  const canView = systemModules.filter((m) => matrix[m]?.read).length;
  const canChange = systemModules.filter((m) => getSupportedActions(m).some((a) => a !== "read" && matrix[m]?.[a])).length;

  const levelOf = (m: string): Level | "custom" => {
    const sup = getSupportedActions(m);
    const on = sup.filter((a) => matrix[m]?.[a]);
    if (on.length === 0) return "none";
    if (on.length === sup.length) return "full";
    if (on.length === 1 && on[0] === "read") return "view";
    return "custom";
  };
  const commonLevel = (mods: string[]): Level | "custom" => {
    const lv = mods.map(levelOf);
    return lv.length && lv.every((x) => x === lv[0]) ? lv[0] : "custom";
  };

  /** Column header checkbox state across the visible modules. */
  const columnState = (action: string) => {
    const mods = visibleModules.filter((m) => getSupportedActions(m).includes(action));
    const on = mods.filter((m) => matrix[m]?.[action]).length;
    return { any: mods.length > 0, checked: mods.length > 0 && on === mods.length, indeterminate: on > 0 && on < mods.length };
  };

  const otherRoles = roles.filter((r) => r.id !== selectedRoleId && r.name !== "super_admin");

  const renderLevelPicker = (mods: string[], value: Level | "custom", label: string) => (
    <div className="inline-flex rounded-md border border-gray-200 dark:border-gray-700 overflow-hidden" role="group" aria-label={label}>
      {(["none", "view", "full"] as const).map((lv) => (
        <button
          key={lv}
          type="button"
          disabled={locked}
          aria-pressed={value === lv}
          onClick={() => setModules(mods, lv)}
          className={`px-2.5 h-7 text-[12px] font-medium border-0 border-l first:border-l-0 border-solid border-gray-200 dark:border-gray-700 transition-colors ${
            locked ? "cursor-default" : "cursor-pointer"
          } ${
            value === lv
              ? lv === "none"
                ? "bg-gray-100 text-gray-800 dark:bg-white/10 dark:text-gray-100"
                : lv === "view"
                  ? "bg-brand-50 text-brand-700 dark:bg-brand-400/20 dark:text-brand-200"
                  : "bg-brand-600 text-white dark:bg-brand-400"
              : "bg-white text-gray-500 hover:bg-gray-50 hover:text-gray-700 dark:bg-transparent dark:text-gray-400 dark:hover:bg-white/5"
          }`}
        >
          {lv === "none" ? "No access" : lv === "view" ? "View only" : "Full"}
        </button>
      ))}
    </div>
  );

  // ── Render ──
  return (
    <div className="vd-card flex-1 min-w-0 min-h-0 flex overflow-hidden">
      {/* ── Roles list (desktop) ── */}
      <aside className="hidden md:flex w-[240px] shrink-0 min-h-0 flex-col border-r border-gray-200 dark:border-gray-800">
        <div className="shrink-0 flex items-center justify-between px-3 pt-3 pb-2">
          <p className="m-0 text-[12px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Roles</p>
          {canCreateRoles && (
            <Button size="small" type="primary" ghost icon={<Plus size={13} />} onClick={() => setIsCreateModalOpen(true)}>
              New role
            </Button>
          )}
        </div>
        <nav aria-label="Roles" className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-2 pb-3 space-y-0.5">
          {roles.map((r) => {
            const active = selectedRoleId === r.id;
            const count = membersOf(r).length;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => pickRole(r.id)}
                aria-current={active ? "true" : undefined}
                className={`w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-lg border border-solid cursor-pointer transition-colors ${
                  active
                    ? "bg-brand-50 border-brand-200 dark:bg-brand-400/15 dark:border-brand-400/30"
                    : "bg-transparent border-transparent hover:bg-gray-50 dark:hover:bg-white/5"
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className={`block text-[13px] truncate ${active ? "font-semibold text-brand-800 dark:text-brand-200" : "font-medium text-gray-800 dark:text-gray-200"}`}>
                    {roleName(r.name)}
                  </span>
                  <span className="block text-[11.5px] text-gray-500 dark:text-gray-400">
                    {r.name === "super_admin" ? "Full access · " : ""}
                    {count} admin{count === 1 ? "" : "s"}
                  </span>
                </span>
                {r.is_system && r.name !== "super_admin" && (
                  <Tooltip title="Locked">
                    <Lock size={13} className="text-gray-400 shrink-0" />
                  </Tooltip>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* ── Selected role ── */}
      <section className="flex-1 min-w-0 min-h-0 flex flex-col">
        {/* Mobile role picker */}
        <div className="md:hidden shrink-0 flex gap-2 p-3 border-b border-gray-100 dark:border-gray-800">
          <Select
            className="flex-1"
            value={selectedRoleId ?? undefined}
            onChange={pickRole}
            options={roles.map((r) => ({ value: r.id, label: `${roleName(r.name)} (${membersOf(r).length})` }))}
            aria-label="Role"
          />
          {canCreateRoles && <Button icon={<Plus size={14} />} onClick={() => setIsCreateModalOpen(true)} aria-label="New role" />}
        </div>

        {!selectedRole ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <EmptyState icon={<ShieldCheck size={20} />} title="No role selected" description="Pick a role to see what it can do." />
          </div>
        ) : (
          <>
            {/* Header */}
            <header className="shrink-0 px-4 md:px-5 py-3.5 border-b border-gray-100 dark:border-gray-800">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="!m-0 text-[17px] font-semibold text-gray-900 dark:text-gray-50">{roleName(selectedRole.name)}</h2>
                    {!isSuperRole && (selectedRole.is_system ? <Badge tone="gray">Locked</Badge> : <Badge tone="green">Editable</Badge>)}
                  </div>
                  <p className="m-0 mt-0.5 text-[12.5px] text-gray-500 dark:text-gray-400">
                    {selectedRole.description || "No description"}
                    {!isSuperRole && !loading && (
                      <>
                        {" · "}
                        <span className="text-gray-700 dark:text-gray-200">
                          Can view {canView} of {systemModules.length} areas, can make changes in {canChange}
                        </span>
                      </>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {members.length > 0 && (
                    <Tooltip title={`Admins with this role: ${members.map((m) => m.name).join(", ")}`}>
                      <Avatar.Group max={{ count: 4 }} size={26}>
                        {members.map((m) => (
                          <Avatar key={m.id} size={26} className="!bg-brand-50 !text-brand-700 dark:!bg-brand-400/15 dark:!text-brand-300 !text-[10px] !font-semibold">
                            {initialsOf(m.name)}
                          </Avatar>
                        ))}
                      </Avatar.Group>
                    </Tooltip>
                  )}
                  {!isSuperRole && !locked && otherRoles.length > 0 && (
                    <Dropdown
                      trigger={["click"]}
                      menu={{
                        items: otherRoles.map((r) => ({ key: String(r.id), label: roleName(r.name) })),
                        onClick: ({ key }) => {
                          const r = otherRoles.find((x) => String(x.id) === key);
                          if (r) copyFromRole(r);
                        },
                      }}
                    >
                      <Button icon={<Copy size={14} />}>
                        <span className="inline-flex items-center gap-1">
                          Copy from <ChevronDown size={13} />
                        </span>
                      </Button>
                    </Dropdown>
                  )}
                  {!isSuperRole && canManageRoles && !selectedRole.is_system && (
                    <Tooltip title="Lock this role to prevent accidental changes">
                      <Button icon={<Lock size={14} />} onClick={lockRole}>
                        Lock
                      </Button>
                    </Tooltip>
                  )}
                </div>
              </div>
            </header>

            {isSuperRole ? (
              <div className="flex-1 flex items-center justify-center p-6">
                <div className="max-w-sm text-center">
                  <span className="w-12 h-12 mx-auto rounded-full bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-300 flex items-center justify-center">
                    <ShieldCheck size={22} />
                  </span>
                  <p className="m-0 mt-3 text-[14px] font-semibold text-gray-900 dark:text-gray-50">Super admins can do everything</p>
                  <p className="m-0 mt-1 text-[12.5px] text-gray-500 dark:text-gray-400">
                    This role always has full access, so there's nothing to set. Pick another role, or create a new one.
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Locked / read-only notice */}
                {locked && (
                  <div className="shrink-0 mx-4 md:mx-5 mt-3 flex items-center gap-3 flex-wrap rounded-lg border border-solid border-amber-200 bg-amber-50 dark:border-amber-500/25 dark:bg-amber-500/10 px-3.5 py-2.5">
                    <Lock size={16} className="shrink-0 text-amber-600 dark:text-amber-400" />
                    <p className="m-0 flex-1 min-w-[200px] text-[13px] text-amber-900 dark:text-amber-200">
                      {canManageRoles ? (
                        <>
                          <b>This role is locked</b> so its permissions can't be changed by accident. Unlock it to make changes.
                        </>
                      ) : (
                        "You can see this role's permissions, but you don't have access to change them."
                      )}
                    </p>
                    {canManageRoles && (
                      <Button type="primary" icon={<LockOpen size={14} />} onClick={() => handleRoleTypeChange(selectedRole.id, "customizable")}>
                        Unlock to edit
                      </Button>
                    )}
                  </div>
                )}

                {/* Toolbar */}
                <div className="shrink-0 flex flex-wrap items-center gap-2 px-4 md:px-5 py-3">
                  <Input
                    allowClear
                    prefix={<Search size={14} className="text-gray-400" />}
                    placeholder="Find an area, e.g. drivers"
                    value={moduleSearch}
                    onChange={(e) => setModuleSearch(e.target.value)}
                    className="!w-full sm:!w-64"
                  />
                  {!locked && (
                    <div className="flex items-center gap-2 sm:ml-auto">
                      <span className="text-[12px] text-gray-500 dark:text-gray-400">Set everything to:</span>
                      {renderLevelPicker(systemModules, commonLevel(systemModules), "Set every area")}
                    </div>
                  )}
                </div>

                {/* Matrix */}
                <div className="flex-1 min-h-0 overflow-auto custom-scrollbar border-t border-gray-100 dark:border-gray-800">
                  {loading ? (
                    <div className="flex justify-center py-16">
                      <Spin />
                    </div>
                  ) : visibleModules.length === 0 ? (
                    <div className="py-10">
                      <EmptyState icon={<Search size={18} />} title="Nothing matches" description="Try another word." />
                    </div>
                  ) : (
                    <table className="w-full min-w-[760px] border-collapse text-left">
                      <thead className="sticky top-0 z-10 bg-white dark:bg-gray-900 shadow-[0_1px_0_0] shadow-gray-200 dark:shadow-gray-800">
                        <tr>
                          <th className="px-4 md:px-5 py-2.5 text-[12px] font-semibold text-gray-500 dark:text-gray-400">Area</th>
                          {STANDARD_ACTIONS.map((act) => {
                            const st = columnState(act);
                            return (
                              <th key={act} className="w-[80px] px-2 py-2 text-center">
                                <Tooltip title={`${COLUMN_LABEL[act].hint}${locked ? "" : ". Tick here to apply to every area below."}`}>
                                  <label className={`inline-flex flex-col items-center gap-1 ${locked ? "" : "cursor-pointer"}`}>
                                    <span className="text-[12px] font-semibold text-gray-700 dark:text-gray-200">{COLUMN_LABEL[act].label}</span>
                                    <Checkbox
                                      disabled={locked || !st.any}
                                      checked={st.checked}
                                      indeterminate={st.indeterminate}
                                      onChange={(e) => setColumn(visibleModules, act, e.target.checked)}
                                      aria-label={`${COLUMN_LABEL[act].label} for all areas`}
                                    />
                                  </label>
                                </Tooltip>
                              </th>
                            );
                          })}
                          {hasExtraActions && <th className="px-2 py-2.5 text-[12px] font-semibold text-gray-700 dark:text-gray-200">More</th>}
                          <th className="w-[230px] px-4 md:px-5 py-2.5 text-[12px] font-semibold text-gray-500 dark:text-gray-400">Quick set</th>
                        </tr>
                      </thead>
                      <tbody>
                        {groups.map((g) => (
                          <React.Fragment key={g.key}>
                            <tr className="bg-gray-50 dark:bg-white/[0.03]">
                              <td
                                colSpan={STANDARD_ACTIONS.length + (hasExtraActions ? 2 : 1)}
                                className="px-4 md:px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
                              >
                                {g.label}
                              </td>
                              <td className="px-4 md:px-5 py-1.5">
                                {!locked && g.modules.length > 1 && (
                                  <div className="flex gap-3 text-[11.5px]">
                                    {(["none", "view", "full"] as const).map((lv) => (
                                      <button
                                        key={lv}
                                        type="button"
                                        onClick={() => setModules(g.modules, lv)}
                                        className={`p-0 border-0 bg-transparent cursor-pointer hover:underline ${
                                          commonLevel(g.modules) === lv ? "text-brand-700 dark:text-brand-300 font-semibold" : "text-gray-500 dark:text-gray-400"
                                        }`}
                                      >
                                        {lv === "none" ? "None" : lv === "view" ? "View all" : "Full all"}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </td>
                            </tr>
                            {g.modules.map((m) => {
                              const sup = getSupportedActions(m);
                              const extras = sup.filter((a) => !isStandard(a));
                              const changed = sup.some((a) => !!matrix[m]?.[a] !== !!savedMatrix[m]?.[a]);
                              return (
                                <tr
                                  key={m}
                                  className={`border-b border-solid border-x-0 border-t-0 border-gray-100 dark:border-gray-800 transition-colors ${
                                    changed ? "bg-amber-50/70 dark:bg-amber-500/[0.06]" : "hover:bg-gray-50/60 dark:hover:bg-white/[0.02]"
                                  }`}
                                >
                                  <td className="px-4 md:px-5 py-2.5">
                                    <p className="m-0 flex items-center gap-1.5 text-[13px] font-semibold text-gray-900 dark:text-gray-50">
                                      {moduleLabel(m)}
                                      {changed && (
                                        <Tooltip title="Changed — not saved yet">
                                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                        </Tooltip>
                                      )}
                                    </p>
                                    {MODULE_INFO[m]?.hint && <p className="m-0 text-[11.5px] text-gray-500 dark:text-gray-400 leading-snug">{MODULE_INFO[m].hint}</p>}
                                  </td>
                                  {STANDARD_ACTIONS.map((act) => (
                                    <td key={act} className="px-2 py-2.5 text-center">
                                      {sup.includes(act) ? (
                                        <Checkbox
                                          disabled={locked}
                                          checked={!!matrix[m]?.[act]}
                                          onChange={(e) => setCell(m, act, e.target.checked)}
                                          aria-label={`${moduleLabel(m)}: ${COLUMN_LABEL[act].label}`}
                                        />
                                      ) : (
                                        <Tooltip title="Not available for this area">
                                          <span className="text-gray-300 dark:text-gray-600 select-none">—</span>
                                        </Tooltip>
                                      )}
                                    </td>
                                  ))}
                                  {hasExtraActions && (
                                    <td className="px-2 py-2.5">
                                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                                        {extras.map((act) => (
                                          <Tooltip key={act} title={ACTION_HINT[act]}>
                                            <Checkbox disabled={locked} checked={!!matrix[m]?.[act]} onChange={(e) => setCell(m, act, e.target.checked)}>
                                              <span className="text-[12px]">{ACTION_LABEL[act] || act}</span>
                                            </Checkbox>
                                          </Tooltip>
                                        ))}
                                      </div>
                                    </td>
                                  )}
                                  <td className="px-4 md:px-5 py-2.5">{renderLevelPicker([m], levelOf(m), `${moduleLabel(m)} quick set`)}</td>
                                </tr>
                              );
                            })}
                          </React.Fragment>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Save bar — always visible while editing */}
                {!locked && (
                  <footer
                    className={`shrink-0 flex items-center gap-3 flex-wrap px-4 md:px-5 py-2.5 border-t border-solid border-x-0 border-b-0 transition-colors ${
                      dirty ? "border-amber-200 bg-amber-50 dark:border-amber-500/25 dark:bg-amber-500/10" : "border-gray-200 bg-gray-50/70 dark:border-gray-800 dark:bg-white/[0.02]"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-[13px] text-gray-700 dark:text-gray-200">
                      {dirty ? (
                        <>
                          <Info size={14} className="text-amber-600 dark:text-amber-400" />
                          <b>{changeCount}</b> unsaved change{changeCount === 1 ? "" : "s"}
                          {members.length > 0 && (
                            <span className="text-gray-500 dark:text-gray-400">
                              {" "}
                              · affects {members.length} admin{members.length === 1 ? "" : "s"}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-gray-500 dark:text-gray-400">Tick the boxes to choose what this role can do, then press Save.</span>
                      )}
                    </span>
                    <div className="ml-auto flex gap-2">
                      <Button icon={<RotateCcw size={14} />} disabled={!dirty || saving} onClick={() => setMatrix(savedMatrix)}>
                        Undo changes
                      </Button>
                      <Button type="primary" icon={<Save size={14} />} disabled={!dirty} loading={saving} onClick={handleSavePermissions}>
                        Save
                      </Button>
                    </div>
                  </footer>
                )}
              </>
            )}
          </>
        )}
      </section>

      <Modal
        title={
          <div className="flex flex-col">
            <span className="text-[15px] font-semibold text-gray-900 dark:text-gray-50">New role</span>
            <span className="text-[12px] font-normal text-gray-500 dark:text-gray-400">Give it a name, then tick what it can do</span>
          </div>
        }
        open={isCreateModalOpen}
        onCancel={() => {
          setIsCreateModalOpen(false);
          setNewRoleName("");
          setNewRoleDesc("");
        }}
        onOk={handleCreateRole}
        okText="Create role"
        okButtonProps={{ disabled: !newRoleName.trim() }}
        className="vd-modal"
        destroyOnClose
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="new-role-name" className="text-[12.5px] font-medium text-gray-700 block mb-1 dark:text-gray-300">
              Role name
            </label>
            <Input id="new-role-name" autoFocus placeholder="e.g. Support lead" value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} onPressEnter={handleCreateRole} />
          </div>
          <div>
            <label htmlFor="new-role-desc" className="text-[12.5px] font-medium text-gray-700 block mb-1 dark:text-gray-300">
              Description <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <Input.TextArea id="new-role-desc" placeholder="What is this role for?" value={newRoleDesc} onChange={(e) => setNewRoleDesc(e.target.value)} rows={3} />
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default RoleMatrixEditor;
