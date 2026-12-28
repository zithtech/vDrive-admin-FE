import { useEffect, useMemo, useState } from "react";
import { Avatar, Button, Drawer, Form, Input, Select, Skeleton, Tooltip } from "antd";
import { ArrowLeft, KeyRound, RefreshCw, ShieldCheck, UserPlus, Users, Wand2, X } from "lucide-react";
import { RoleMatrixEditor } from "../components/Admins/RoleMatrixEditor";
import AdminDetailPanel from "../components/Admins/AdminDetailPanel";
import { PASSWORD_RULE, PHONE_RULE, generatePassword, roleName, roleTone, type RoleRecord } from "../components/Admins/adminUtils";
import { Badge, EmptyState, PageHeader, SearchInput, SegmentedTabs } from "../components/ui";
import { initialsOf } from "../utils/initials";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { fetchAdminUsers, createAdminUser, type AdminUser } from "../store/slices/adminSlice";
import { messageApi } from "../utilities/antdStaticHolder";
import axiosIns from "../api/axios";
import { useHasPermission } from "../hooks/usePermission";

export default function AdminPage() {
  const dispatch = useAppDispatch();
  const { admins, loading, submitting } = useAppSelector((state) => state.admin);
  const currentRole = useAppSelector((state) => state.auth.role);
  const currentUserId = useAppSelector((state) => state.auth.currentUser?.id);
  const isSuperAdmin = currentRole === "super_admin";
  const canCreateAdmin = useHasPermission("admins", "create");
  const canUpdateAdmin = useHasPermission("admins", "update");
  const canDeleteAdmin = useHasPermission("admins", "delete");

  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [currentView, setCurrentView] = useState<"administrators" | "roles">("administrators");
  const [focusRoleId, setFocusRoleId] = useState<RoleRecord["id"] | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** On small screens the list and the detail are shown one at a time. */
  const [mobileDetail, setMobileDetail] = useState(false);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [form] = Form.useForm();

  const fetchRoles = async () => {
    try {
      const response = await axiosIns.get("/api/roles");
      if (response.data && response.data.success) {
        setRoles(response.data.data);
      } else {
        throw new Error();
      }
    } catch (err) {
      // NEVER fabricate roles with placeholder UUIDs — assigning one writes an
      // invalid role_id into admin_users. Fail safe: empty list.
      console.error("Failed to load roles from /api/roles:", err);
      setRoles([]);
      messageApi.error("Could not load roles. Role assignment is unavailable until roles load.");
    }
  };

  useEffect(() => {
    dispatch(fetchAdminUsers());
    fetchRoles();
  }, [dispatch]);

  // The `role` string is only a coarse bypass flag; the real role lives in role_id.
  const roleOf = (admin: AdminUser) => roles.find((r) => String(r.id) === String(admin.role_id))?.name ?? admin.role;

  const roleCounts = useMemo(() => {
    const map = new Map<string, number>();
    admins.forEach((a) => {
      const r = roles.find((x) => String(x.id) === String(a.role_id))?.name ?? a.role;
      map.set(r, (map.get(r) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [admins, roles]);

  const filteredAdmins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return admins
      .filter((admin) => {
        if (roleFilter !== "all" && roleOf(admin) !== roleFilter) return false;
        if (!q) return true;
        return admin.name.toLowerCase().includes(q) || admin.email.toLowerCase().includes(q) || (admin.contact || "").includes(q);
      })
      .sort((a, b) => (a.id === currentUserId ? -1 : b.id === currentUserId ? 1 : a.name.localeCompare(b.name)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admins, roles, search, roleFilter, currentUserId]);

  // Keep a valid selection: fall back to the first visible admin.
  useEffect(() => {
    if (selectedId && admins.some((a) => a.id === selectedId)) return;
    setSelectedId(filteredAdmins[0]?.id ?? null);
    if (!filteredAdmins.length) setMobileDetail(false);
  }, [admins, filteredAdmins, selectedId]);

  const selected = admins.find((a) => a.id === selectedId) || null;
  const hasFilters = !!search || roleFilter !== "all";

  const openRole = (roleId: RoleRecord["id"]) => {
    setFocusRoleId(roleId);
    setCurrentView("roles");
  };

  const openCreate = () => {
    form.resetFields();
    setIsCreateOpen(true);
  };

  const closeCreate = () => {
    setIsCreateOpen(false);
    form.resetFields();
  };

  const handleCreate = () => {
    form.validateFields().then(async (values) => {
      const selectedRoleObj = roles.find((r) => r.name === values.role);
      const payload: { name: string; email: string; password: string; role: string; role_id?: string; contact?: string } = {
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
        role: values.role,
        role_id: selectedRoleObj ? String(selectedRoleObj.id) : undefined,
      };
      if (values.contact) payload.contact = values.contact.trim();

      const result = await dispatch(createAdminUser(payload));
      if (createAdminUser.fulfilled.match(result)) {
        messageApi?.success(`${payload.name} can now sign in`);
        const created = result.payload as AdminUser | undefined;
        if (created?.id) {
          setSearch("");
          setRoleFilter("all");
          setSelectedId(created.id);
          setMobileDetail(true);
        }
        closeCreate();
      }
    });
  };

  const fillPassword = () => {
    const pw = generatePassword();
    form.setFieldsValue({ password: pw, confirmPassword: pw });
    navigator.clipboard?.writeText(pw);
    messageApi?.success("Strong password generated and copied — share it securely");
  };

  return (
    <>
      <div className="vd-page">
        <PageHeader
          title="Admins"
          description="Who can sign in to this console, and what they can do"
          icon={<ShieldCheck size={20} />}
          actions={
            <>
              <Tooltip title="Refresh">
                <Button
                  aria-label="Refresh"
                  icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />}
                  onClick={() => {
                    dispatch(fetchAdminUsers());
                    fetchRoles();
                  }}
                />
              </Tooltip>
              {canCreateAdmin && currentView === "administrators" && (
                <Button type="primary" icon={<UserPlus size={15} />} onClick={openCreate}>
                  Add admin
                </Button>
              )}
            </>
          }
        />

        <div className="flex-1 min-h-0 flex flex-col gap-4 px-4 md:px-6 pb-5">
          {isSuperAdmin && (
            <div className="shrink-0">
              <SegmentedTabs
                value={currentView}
                onChange={(k) => setCurrentView(k)}
                items={[
                  { key: "administrators", label: "Administrators", count: admins.length },
                  { key: "roles", label: "Roles & permissions", count: roles.length || undefined },
                ]}
              />
            </div>
          )}

          {currentView === "administrators" ? (
            <div className="vd-card flex-1 min-h-[480px] grid grid-cols-1 md:grid-cols-[320px_1fr] lg:grid-cols-[360px_1fr] overflow-hidden">
              {/* ── Admin list ── */}
              <aside className={`min-h-0 flex-col border-r border-gray-200 dark:border-gray-800 ${mobileDetail ? "hidden md:flex" : "flex"}`}>
                <div className="shrink-0 p-3 space-y-2.5 border-b border-gray-100 dark:border-gray-800">
                  <SearchInput value={search} onChange={setSearch} placeholder="Search name, email or phone…" className="w-full" />
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar" role="group" aria-label="Filter by role">
                    {[["all", admins.length] as [string, number], ...roleCounts].map(([r, n]) => {
                      const active = roleFilter === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setRoleFilter(r)}
                          className={`shrink-0 inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border border-solid text-[12px] font-medium cursor-pointer transition-colors ${
                            active
                              ? "bg-brand-50 border-brand-300 text-brand-700 dark:bg-brand-400/15 dark:border-brand-400/40 dark:text-brand-200"
                              : "bg-white border-gray-200 text-gray-600 hover:border-gray-300 hover:text-gray-800 dark:bg-transparent dark:border-gray-700 dark:text-gray-300 dark:hover:border-gray-600"
                          }`}
                        >
                          {r === "all" ? "All" : roleName(r)}
                          <span className={`tabular-nums text-[11px] ${active ? "text-brand-600 dark:text-brand-300" : "text-gray-400"}`}>{n}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <ul className="flex-1 min-h-0 overflow-y-auto custom-scrollbar m-0 p-1.5 list-none space-y-0.5" aria-label="Administrators">
                  {loading && admins.length === 0 ? (
                    Array.from({ length: 6 }).map((_, i) => (
                      <li key={i} className="px-2.5 py-2">
                        <Skeleton avatar={{ size: 36 }} title={{ width: "60%" }} paragraph={{ rows: 1, width: "80%" }} active />
                      </li>
                    ))
                  ) : filteredAdmins.length === 0 ? (
                    <li className="py-8">
                      {hasFilters ? (
                        <EmptyState
                          icon={<Users size={20} />}
                          title="No admins match"
                          description="Try another name or clear the filters."
                          action={
                            <Button
                              icon={<X size={14} />}
                              onClick={() => {
                                setSearch("");
                                setRoleFilter("all");
                              }}
                            >
                              Clear filters
                            </Button>
                          }
                        />
                      ) : (
                        <EmptyState
                          icon={<ShieldCheck size={20} />}
                          title="No admins yet"
                          description="Add the first person who should manage this console."
                          action={canCreateAdmin ? <Button type="primary" onClick={openCreate}>Add admin</Button> : undefined}
                        />
                      )}
                    </li>
                  ) : (
                    filteredAdmins.map((admin) => {
                      const active = admin.id === selectedId;
                      const r = roleOf(admin);
                      return (
                        <li key={admin.id}>
                          <button
                            type="button"
                            aria-current={active ? "true" : undefined}
                            onClick={() => {
                              setSelectedId(admin.id);
                              setMobileDetail(true);
                            }}
                            className={`relative w-full text-left flex items-center gap-3 pl-3 pr-2.5 py-2 rounded-lg border-0 cursor-pointer transition-colors ${
                              active ? "bg-brand-50 dark:bg-brand-400/15" : "bg-transparent hover:bg-gray-50 dark:hover:bg-white/[0.04]"
                            }`}
                          >
                            {active && <span aria-hidden className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-brand-600 dark:bg-brand-400" />}
                            <Avatar
                              size={36}
                              className={`shrink-0 !text-[12px] !font-semibold ${
                                active ? "!bg-brand-600 !text-white dark:!bg-brand-400" : "!bg-gray-100 !text-gray-600 dark:!bg-white/[0.06] dark:!text-gray-300"
                              }`}
                            >
                              {initialsOf(admin.name)}
                            </Avatar>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5">
                                <span className={`text-[13px] font-semibold truncate ${active ? "text-brand-800 dark:text-brand-100" : "text-gray-900 dark:text-gray-50"}`}>{admin.name}</span>
                                {admin.id === currentUserId && <Badge tone="gray">You</Badge>}
                              </span>
                              <span className="block text-[12px] text-gray-500 dark:text-gray-400 truncate">{admin.email}</span>
                            </span>
                            <Badge tone={roleTone(r)}>{roleName(r)}</Badge>
                          </button>
                        </li>
                      );
                    })
                  )}
                </ul>

                <div className="shrink-0 px-3 py-2 border-t border-gray-100 dark:border-gray-800 text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">
                  {hasFilters ? `${filteredAdmins.length} of ${admins.length} admins` : `${admins.length} admin${admins.length === 1 ? "" : "s"}`}
                </div>
              </aside>

              {/* ── Detail ── */}
              <section className={`min-h-0 flex-col ${mobileDetail ? "flex" : "hidden md:flex"}`}>
                <div className="md:hidden shrink-0 px-3 py-2 border-b border-gray-100 dark:border-gray-800">
                  <Button type="text" icon={<ArrowLeft size={15} />} onClick={() => setMobileDetail(false)}>
                    All admins
                  </Button>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                  {selected ? (
                    <div className="max-w-3xl mx-auto p-4 md:p-6">
                      <AdminDetailPanel
                        key={selected.id}
                        admin={selected}
                        roles={roles}
                        isSelf={selected.id === currentUserId}
                        actorIsSuper={isSuperAdmin}
                        canUpdate={canUpdateAdmin}
                        canDelete={canDeleteAdmin}
                        onOpenRole={openRole}
                      />
                    </div>
                  ) : (
                    <div className="h-full flex items-center justify-center p-6">
                      {loading ? (
                        <Skeleton active avatar paragraph={{ rows: 6 }} className="max-w-xl" />
                      ) : (
                        <EmptyState icon={<Users size={20} />} title="Select an admin" description="Pick someone on the left to edit their details, role or password." />
                      )}
                    </div>
                  )}
                </div>
              </section>
            </div>
          ) : (
            <div className="flex-1 min-h-[520px] flex">
              <RoleMatrixEditor admins={admins} focusRoleId={focusRoleId} onRolesChanged={fetchRoles} />
            </div>
          )}
        </div>
      </div>

      <Drawer
        title={
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-300 flex items-center justify-center">
              <UserPlus size={17} />
            </span>
            <div>
              <p className="m-0 text-[15px] font-semibold text-gray-900 dark:text-gray-50">Add admin</p>
              <p className="m-0 text-[12px] font-normal text-gray-500 dark:text-gray-400">They'll sign in with this email and password</p>
            </div>
          </div>
        }
        width={480}
        open={isCreateOpen}
        onClose={closeCreate}
        destroyOnClose
        footer={
          <div className="flex justify-end gap-2">
            <Button onClick={closeCreate}>Cancel</Button>
            <Button type="primary" onClick={handleCreate} loading={submitting}>
              Add admin
            </Button>
          </div>
        }
      >
        <Form form={form} layout="vertical" validateTrigger="onSubmit" requiredMark="optional" onFinish={handleCreate}>
          <p className="m-0 mb-3 text-[13px] font-semibold text-gray-900 dark:text-gray-50">Details</p>
          <Form.Item
            name="name"
            label="Full name"
            rules={[
              { required: true, whitespace: true, message: "Name is required" },
              { min: 2, message: "Name must be at least 2 characters" },
              { max: 100, message: "Name must not exceed 100 characters" },
            ]}
          >
            <Input placeholder="e.g. Priya Sharma" autoComplete="off" autoFocus />
          </Form.Item>
          <Form.Item
            name="email"
            label="Work email"
            extra="Used to sign in"
            rules={[
              { required: true, message: "Email is required" },
              { type: "email", message: "Enter a valid email address" },
            ]}
          >
            <Input placeholder="name@company.com" autoComplete="off" />
          </Form.Item>
          <Form.Item name="contact" label="Phone" rules={[{ pattern: PHONE_RULE, message: "Digits only, 6–15 long, optional leading +" }]}>
            <Input placeholder="+919876543210" autoComplete="off" inputMode="tel" />
          </Form.Item>

          <p className="m-0 mt-5 mb-3 text-[13px] font-semibold text-gray-900 dark:text-gray-50">Access</p>
          <Form.Item
            name="role"
            label="Role"
            rules={[{ required: true, message: "Role is required" }]}
            initialValue="admin"
            extra={isSuperAdmin ? "What each role can do is set under Roles & permissions." : undefined}
          >
            <Select
              placeholder={roles.length ? "Select role" : "Roles couldn't be loaded"}
              disabled={!roles.length}
              options={roles.map((r) => ({
                value: r.name,
                label: roleName(r.name),
                disabled: r.name === "super_admin" && !isSuperAdmin,
              }))}
            />
          </Form.Item>

          <div className="flex items-center justify-between mt-5 mb-3">
            <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-gray-50 inline-flex items-center gap-1.5">
              <KeyRound size={14} /> Password
            </p>
            <Button size="small" icon={<Wand2 size={13} />} onClick={fillPassword}>
              Generate
            </Button>
          </div>
          <Form.Item
            name="password"
            label="Password"
            extra="5–18 characters with an uppercase letter, a number and a symbol"
            rules={[
              { required: true, message: "Password is required" },
              { pattern: PASSWORD_RULE, message: "Use 5–18 characters with an uppercase letter, a number and a symbol" },
            ]}
            hasFeedback
          >
            <Input.Password placeholder="Create a password" autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label="Confirm password"
            dependencies={["password"]}
            hasFeedback
            rules={[
              { required: true, message: "Please confirm the password" },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue("password") === value) return Promise.resolve();
                  return Promise.reject(new Error("Passwords don't match"));
                },
              }),
            ]}
          >
            <Input.Password placeholder="Type it again" autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
