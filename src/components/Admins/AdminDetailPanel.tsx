import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { App as AntdApp, Avatar, Button, Form, Input, Select, Spin, Tooltip } from "antd";
import {
  CheckCircle2,
  Circle,
  Copy,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react";
import { format } from "date-fns";
import axiosIns from "../../api/axios";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { deleteAdminUser, setAdminPassword, updateAdminUser, type AdminUser } from "../../store/slices/adminSlice";
import { messageApi } from "../../utilities/antdStaticHolder";
import { Badge, SegmentedTabs } from "../ui";
import { initialsOf } from "../../utils/initials";
import { moduleLabel } from "./permissionCatalog";
import {
  ACTION_LABEL,
  ACTION_ORDER,
  PASSWORD_RULE,
  PHONE_RULE,
  generatePassword,
  passwordChecks,
  roleName,
  roleTone,
  type RoleRecord,
} from "./adminUtils";

type PanelTab = "profile" | "access" | "password";

interface Props {
  admin: AdminUser;
  roles: RoleRecord[];
  isSelf: boolean;
  actorIsSuper: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  onOpenRole: (roleId: RoleRecord["id"]) => void;
}

const Section = ({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  children: React.ReactNode;
}) => (
  <section className="rounded-xl border border-gray-200 dark:border-gray-800">
    <header className="flex items-start gap-2.5 px-4 pt-3.5 pb-3 border-b border-gray-100 dark:border-gray-800">
      <span className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-300">
        {icon}
      </span>
      <div className="min-w-0">
        <h3 className="!m-0 text-[13.5px] font-semibold text-gray-900 dark:text-gray-50">{title}</h3>
        {description && <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">{description}</p>}
      </div>
    </header>
    <div className="p-4">{children}</div>
  </section>
);

/** What a role can do, summarised from /api/roles/:id/permissions. */
const RoleAccessSummary: React.FC<{ role?: RoleRecord }> = ({ role }) => {
  const [perms, setPerms] = useState<Record<string, Record<string, boolean>> | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!role || role.name === "super_admin") return;
    let alive = true;
    setLoading(true);
    axiosIns
      .get(`/api/roles/${role.id}/permissions`, { silent: true } as Parameters<typeof axiosIns.get>[1])
      .then((res) => alive && setPerms(res.data?.data?.permissions || {}))
      .catch(() => alive && setPerms(null))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [role]);

  if (!role) return null;
  if (role.name === "super_admin") {
    return (
      <p className="m-0 flex items-center gap-1.5 text-[12.5px] text-gray-600 dark:text-gray-300">
        <ShieldCheck size={14} className="text-brand-600 dark:text-brand-300" /> Full access to every module, including admins and roles.
      </p>
    );
  }
  if (loading) return <Spin size="small" />;
  if (!perms) return <p className="m-0 text-[12px] text-gray-400">Couldn't load this role's permissions.</p>;

  const granted = Object.entries(perms)
    .map(([mod, acts]) => [mod, ACTION_ORDER.filter((a) => acts?.[a])] as const)
    .filter(([, acts]) => acts.length > 0)
    .sort(([a], [b]) => a.localeCompare(b));

  if (!granted.length) return <p className="m-0 text-[12.5px] text-amber-700 dark:text-amber-400">This role has no permissions yet — the admin will see an empty console.</p>;

  return (
    <ul className="m-0 p-0 list-none grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
      {granted.map(([mod, acts]) => (
        <li key={mod} className="flex items-baseline justify-between gap-2 text-[12.5px]">
          <span className="text-gray-800 dark:text-gray-200 truncate">{moduleLabel(mod)}</span>
          <span
            className={`text-[11.5px] text-right ${
              acts.length >= 4 ? "font-medium text-brand-700 dark:text-brand-300" : acts.length === 1 && acts[0] === "read" ? "text-gray-500 dark:text-gray-400" : "text-gray-700 dark:text-gray-200"
            }`}
          >
            {acts.length >= 4 ? "Full access" : acts.length === 1 && acts[0] === "read" ? "View only" : acts.map((a) => ACTION_LABEL[a]).join(", ")}
          </span>
        </li>
      ))}
    </ul>
  );
};

const AdminDetailPanel: React.FC<Props> = ({ admin, roles, isSelf, actorIsSuper, canUpdate, canDelete, onOpenRole }) => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { modal } = AntdApp.useApp();
  const submitting = useAppSelector((s) => s.admin.submitting);

  const currentRole = useMemo(
    () => roles.find((r) => String(r.id) === String(admin.role_id)) || roles.find((r) => r.name === admin.role),
    [roles, admin.role_id, admin.role],
  );
  const targetIsSuper = admin.role === "super_admin";
  const [tab, setTab] = useState<PanelTab>("profile");

  // ── Profile ──
  const [profileForm] = Form.useForm();
  const [profileDirty, setProfileDirty] = useState(false);
  const resetProfile = () => {
    profileForm.setFieldsValue({ name: admin.name, email: admin.email, contact: admin.contact || "" });
    setProfileDirty(false);
  };
  useEffect(resetProfile, [admin.id, admin.name, admin.email, admin.contact]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveProfile = async () => {
    const v = await profileForm.validateFields();
    const patch: { name?: string; email?: string; contact?: string | null } = {};
    if (v.name.trim() !== admin.name) patch.name = v.name.trim();
    if (v.email.trim() !== admin.email) patch.email = v.email.trim();
    const phone = (v.contact || "").replace(/\s+/g, "");
    if (phone !== (admin.contact || "")) patch.contact = phone || "";
    if (!Object.keys(patch).length) return setProfileDirty(false);
    const res = await dispatch(updateAdminUser({ id: admin.id, data: patch }));
    if (updateAdminUser.fulfilled.match(res)) {
      messageApi?.success("Profile updated");
      setProfileDirty(false);
    }
  };

  // ── Role ──
  const [roleChoice, setRoleChoice] = useState<string | undefined>(currentRole?.name);
  useEffect(() => setRoleChoice(currentRole?.name), [currentRole?.name, admin.id]);
  const chosenRole = roles.find((r) => r.name === roleChoice);
  const roleChanged = !!roleChoice && roleChoice !== currentRole?.name;
  const saveRole = async () => {
    if (!chosenRole) return;
    const res = await dispatch(updateAdminUser({ id: admin.id, data: { role: chosenRole.name, role_id: String(chosenRole.id) } }));
    if (updateAdminUser.fulfilled.match(res)) messageApi?.success(`${admin.name} is now ${roleName(chosenRole.name)}`);
  };

  // ── Password ──
  const [pw, setPw] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  useEffect(() => setPw(""), [admin.id]);
  const pwValid = PASSWORD_RULE.test(pw);
  const canSetPassword = canUpdate && !isSelf && (!targetIsSuper || actorIsSuper);

  const savePassword = () => {
    modal.confirm({
      title: `Set a new password for ${admin.name}?`,
      content: "Their current password stops working right away. Share the new one with them securely.",
      okText: "Set password",
      onOk: async () => {
        setPwSaving(true);
        const res = await dispatch(setAdminPassword({ id: admin.id, password: pw }));
        setPwSaving(false);
        if (setAdminPassword.fulfilled.match(res)) {
          navigator.clipboard?.writeText(pw).catch(() => undefined);
          messageApi?.success("Password updated and copied to clipboard");
          setPw("");
        }
      },
    });
  };

  const sendResetCode = async () => {
    setResetSending(true);
    try {
      await axiosIns.post("/api/auth/forgot-password", { email: admin.email });
      messageApi?.success(`Reset code emailed to ${admin.email}`);
    } finally {
      setResetSending(false);
    }
  };

  const confirmDelete = () =>
    modal.confirm({
      title: `Remove ${admin.name}?`,
      content: `${admin.email} will lose access to the admin console immediately.`,
      okText: "Remove admin",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await dispatch(deleteAdminUser(admin.id));
        if (deleteAdminUser.fulfilled.match(res)) messageApi?.success(`${admin.name} removed`);
      },
    });

  const copy = (text: string, what: string) => {
    navigator.clipboard.writeText(text);
    messageApi?.success(`${what} copied`);
  };

  const roleLabel = roleName(currentRole?.name || admin.role);
  const tabs: { key: PanelTab; label: string }[] = [
    { key: "profile", label: "Profile" },
    { key: "access", label: "Role & access" },
    { key: "password", label: "Password" },
  ];

  return (
    <div className="space-y-4">
      {/* Identity header */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden">
        <div className="px-4 md:px-5 pt-4 pb-4 bg-gradient-to-br from-brand-50 via-white to-white dark:from-brand-400/10 dark:via-transparent dark:to-transparent">
          <div className="flex items-start gap-4">
            <Avatar size={56} className="!bg-brand-600 dark:!bg-brand-400 !text-white !text-[18px] !font-semibold shrink-0 ring-4 ring-white dark:ring-gray-900">
              {initialsOf(admin.name)}
            </Avatar>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="!m-0 text-[18px] leading-7 font-semibold text-gray-900 dark:text-gray-50 truncate">{admin.name}</h2>
                {isSelf && <Badge tone="gray">You</Badge>}
              </div>
              <div className="mt-1">
                <Badge tone={roleTone(currentRole?.name || admin.role)} dot>
                  {roleLabel}
                </Badge>
              </div>
            </div>
            {canDelete && !isSelf && (
              <Tooltip title="Remove this admin">
                <Button danger type="text" icon={<Trash2 size={15} />} onClick={confirmDelete}>
                  <span className="hidden sm:inline">Remove</span>
                </Button>
              </Tooltip>
            )}
          </div>
        </div>
        <dl className="m-0 grid grid-cols-1 sm:grid-cols-3 border-t border-gray-100 dark:border-gray-800 divide-y sm:divide-y-0 sm:divide-x divide-gray-100 dark:divide-gray-800">
          <div className="px-4 md:px-5 py-2.5 min-w-0">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-gray-400">Email</dt>
            <dd className="m-0 mt-0.5">
              <button
                type="button"
                onClick={() => copy(admin.email, "Email")}
                className="group max-w-full p-0 border-0 bg-transparent cursor-pointer inline-flex items-center gap-1.5 text-[13px] text-gray-800 dark:text-gray-100 hover:text-brand-600 dark:hover:text-brand-300"
              >
                <Mail size={13} className="shrink-0 text-gray-400" />
                <span className="truncate">{admin.email}</span>
                <Copy size={12} className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            </dd>
          </div>
          <div className="px-4 md:px-5 py-2.5 min-w-0">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-gray-400">Phone</dt>
            <dd className="m-0 mt-0.5">
              {admin.contact ? (
                <a href={`tel:${admin.contact}`} className="inline-flex items-center gap-1.5 text-[13px] font-mono text-gray-800 dark:text-gray-100 hover:text-brand-600 dark:hover:text-brand-300">
                  <Phone size={13} className="text-gray-400" /> {admin.contact}
                </a>
              ) : canUpdate ? (
                <button type="button" onClick={() => setTab("profile")} className="p-0 border-0 bg-transparent cursor-pointer text-[13px] text-brand-600 dark:text-brand-300 hover:underline">
                  + Add phone
                </button>
              ) : (
                <span className="text-[13px] text-gray-400">Not added</span>
              )}
            </dd>
          </div>
          <div className="px-4 md:px-5 py-2.5">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-gray-400">Added</dt>
            <dd className="m-0 mt-0.5 text-[13px] text-gray-800 dark:text-gray-100">{admin.created_at ? format(new Date(admin.created_at), "d MMM yyyy") : "—"}</dd>
          </div>
        </dl>
      </div>

      <SegmentedTabs value={tab} onChange={setTab} items={tabs} />

      {/* Profile */}
      {tab === "profile" && (
        <Section icon={<UserRound size={15} />} title="Profile" description="Name, sign-in email and phone number">
          <Form
            form={profileForm}
            layout="vertical"
            requiredMark="optional"
            disabled={!canUpdate}
            onValuesChange={() => setProfileDirty(true)}
            onFinish={saveProfile}
            className="[&_.ant-form-item]:mb-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
              <Form.Item name="name" label="Full name" rules={[{ required: true, message: "Name is required" }, { min: 2, message: "At least 2 characters" }, { max: 100 }]}>
                <Input autoComplete="off" />
              </Form.Item>
              <Form.Item name="contact" label="Phone" rules={[{ pattern: PHONE_RULE, message: "6–15 digits, optional +" }]} extra="Leave empty to remove it">
                <Input inputMode="tel" placeholder="+919876543210" allowClear autoComplete="off" />
              </Form.Item>
              <Form.Item
                name="email"
                label="Sign-in email"
                className="sm:col-span-2"
                rules={[{ required: true, message: "Email is required" }, { type: "email", message: "Enter a valid email" }]}
                extra={isSelf ? "This is the email you sign in with." : "They'll sign in with the new email straight away."}
              >
                <Input autoComplete="off" />
              </Form.Item>
            </div>
            {canUpdate && (
              <div className="flex items-center justify-end gap-2 pt-1">
                {profileDirty && <span className="mr-auto text-[12px] text-amber-700 dark:text-amber-400">Unsaved changes</span>}
                <Button onClick={resetProfile} disabled={!profileDirty}>
                  Discard
                </Button>
                <Button type="primary" htmlType="submit" disabled={!profileDirty} loading={submitting && profileDirty}>
                  Save profile
                </Button>
              </div>
            )}
          </Form>
        </Section>
      )}

      {/* Role */}
      {tab === "access" && (
        <Section icon={<ShieldCheck size={15} />} title="Role & access" description="The role decides which pages and actions they get">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 min-w-0">
              <label htmlFor={`role-${admin.id}`} className="block text-[12.5px] text-gray-700 dark:text-gray-300 mb-1">
                Role
              </label>
              <Select
                id={`role-${admin.id}`}
                className="w-full"
                value={roleChoice}
                onChange={setRoleChoice}
                disabled={!canUpdate || isSelf || !roles.length}
                placeholder={roles.length ? "Select role" : "Roles couldn't be loaded"}
                options={roles.map((r) => ({
                  value: r.name,
                  disabled: r.name === "super_admin" && !actorIsSuper,
                  label: (
                    <span className="flex items-center justify-between gap-2">
                      <span>{roleName(r.name)}</span>
                      {r.description && <span className="text-[11.5px] text-gray-400 truncate">{r.description}</span>}
                    </span>
                  ),
                }))}
              />
            </div>
            {canUpdate && !isSelf && (
              <Button type="primary" disabled={!roleChanged} loading={submitting && roleChanged} onClick={saveRole}>
                Change role
              </Button>
            )}
          </div>
          {isSelf && <p className="m-0 mt-2 text-[12px] text-gray-500 dark:text-gray-400">You can't change your own role — ask another super admin.</p>}

          <div className={`mt-4 rounded-lg border px-3.5 py-3 ${roleChanged ? "border-brand-200 bg-brand-50/60 dark:border-brand-400/30 dark:bg-brand-400/10" : "border-gray-100 bg-gray-50 dark:border-gray-800 dark:bg-white/[0.03]"}`}>
            <div className="flex items-center justify-between mb-2">
              <p className="m-0 text-[12px] font-semibold text-gray-700 dark:text-gray-200">{roleChanged ? `After the change, they can:` : "What they can do"}</p>
              {actorIsSuper && chosenRole && chosenRole.name !== "super_admin" && (
                <button type="button" onClick={() => onOpenRole(chosenRole.id)} className="p-0 border-0 bg-transparent cursor-pointer text-[12px] font-medium text-brand-600 dark:text-brand-300 hover:underline">
                  Edit {roleName(chosenRole.name)} permissions →
                </button>
              )}
            </div>
            <RoleAccessSummary role={chosenRole || currentRole} />
          </div>
        </Section>
      )}

      {/* Password */}
      {tab === "password" && (
        <Section icon={<KeyRound size={15} />} title="Password" description={isSelf ? "Your own password" : "Set a new one, or email them a reset code"}>
          {isSelf ? (
            <div className="flex items-center justify-between gap-3">
              <p className="m-0 text-[12.5px] text-gray-600 dark:text-gray-300">Change your own password from your profile — it needs your current password.</p>
              <Button onClick={() => navigate("/profile")}>Open profile</Button>
            </div>
          ) : !canSetPassword ? (
            <p className="m-0 flex items-center gap-1.5 text-[12.5px] text-gray-500 dark:text-gray-400">
              <Lock size={13} /> {targetIsSuper ? "Only a super admin can reset a super admin's password." : "You don't have permission to change passwords."}
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex gap-2">
                <Input.Password
                  aria-label="New password"
                  placeholder="New password"
                  autoComplete="new-password"
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  status={pw && !pwValid ? "warning" : undefined}
                />
                <Tooltip title="Generate a strong password">
                  <Button icon={<Sparkles size={14} />} onClick={() => setPw(generatePassword())}>
                    Generate
                  </Button>
                </Tooltip>
                {pw && (
                  <Tooltip title="Copy">
                    <Button aria-label="Copy password" icon={<Copy size={14} />} onClick={() => copy(pw, "Password")} />
                  </Tooltip>
                )}
              </div>
              <ul className="m-0 p-0 list-none grid grid-cols-2 gap-1">
                {passwordChecks(pw).map((c) => (
                  <li key={c.label} className={`flex items-center gap-1.5 text-[12px] ${c.ok ? "text-emerald-600 dark:text-emerald-400" : "text-gray-500 dark:text-gray-400"}`}>
                    {c.ok ? <CheckCircle2 size={13} /> : <Circle size={13} />} {c.label}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                <Button type="link" className="!px-0" icon={<Mail size={14} />} loading={resetSending} onClick={sendResetCode}>
                  Email a reset code instead
                </Button>
                <Button type="primary" disabled={!pwValid} loading={pwSaving} onClick={savePassword}>
                  Set password
                </Button>
              </div>
            </div>
          )}
        </Section>
      )}
    </div>
  );
};

export default AdminDetailPanel;
