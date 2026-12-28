import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Input, Tooltip, type GetRef } from "antd";
import dayjs from "dayjs";
import { Copy, KeyRound, Mail, Pencil, Phone, ShieldCheck, UserRound } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { fetchCurrentUser, type CurrentUser } from "../store/slices/authSlice";
import { messageApi } from "../utilities/antdStaticHolder";
import { authApi } from "../api/authApi";
import { initialsOf } from "../utils/initials";
import { moduleLabel } from "../components/Admins/permissionCatalog";
import { Badge, Field, PageHeader, SectionCard } from "../components/ui";
import PasswordChecklist from "../login/PasswordChecklist";
import { apiError, apiErrorCode, maskEmail, passwordOk } from "../login/passwordRules";

type Me = CurrentUser & { role_name?: string | null; created_at?: string | null };

const PHONE_RE = /^\+?[\d\s-]{10,16}$/;
const phoneOf = (u: Me | null) => u?.contact || u?.mobile_number || u?.phone_number || u?.mobile || "";
const roleLabel = (u: Me | null) =>
  u?.role === "super_admin" ? "Super admin" : u?.role_name ? u.role_name.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : "Admin";

const Label = ({ htmlFor, children }: { htmlFor?: string; children: React.ReactNode }) => (
  <label htmlFor={htmlFor} className="mb-1.5 block text-[12px] font-medium text-gray-700 dark:text-gray-300">
    {children}
  </label>
);
const Err = ({ children }: { children?: string }) => (children ? <p role="alert" className="m-0 mt-1 text-[12px] text-rose-600 dark:text-rose-400">{children}</p> : null);

/* ───────────────────────── Personal details ───────────────────────── */

const DetailsCard = ({ me, onSaved }: { me: Me; onSaved: () => void }) => {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const start = () => {
    setName(me.name || "");
    setPhone(phoneOf(me));
    setError("");
    setEditing(true);
  };

  const nameErr = name.trim().length < 2 ? "Name must be at least 2 characters" : "";
  const phoneErr = phone.trim() && !PHONE_RE.test(phone.trim()) ? "Enter 10 digits, optionally with +91" : "";
  const changed = name.trim() !== (me.name || "") || phone.trim() !== phoneOf(me);

  const save = async () => {
    if (nameErr || phoneErr || !changed) return;
    setSaving(true);
    setError("");
    try {
      await authApi.updateProfile({ name: name.trim(), contact: phone.trim() || null });
      messageApi.success("Profile updated");
      setEditing(false);
      onSaved();
    } catch (err) {
      setError(apiError(err, "Couldn't save your details. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard
      title="Personal details"
      description="How you appear to the team"
      action={
        !editing && (
          <Button size="small" icon={<Pencil size={13} />} onClick={start}>
            Edit
          </Button>
        )
      }
    >
      {editing ? (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="pf-name">Full name</Label>
              <Input id="pf-name" autoFocus maxLength={100} value={name} onChange={(e) => setName(e.target.value)} status={nameErr ? "error" : undefined} />
              <Err>{nameErr}</Err>
            </div>
            <div>
              <Label htmlFor="pf-phone">Phone</Label>
              <Input
                id="pf-phone"
                maxLength={16}
                placeholder="+91 98765 43210"
                prefix={<Phone size={14} className="text-gray-400" />}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                status={phoneErr ? "error" : undefined}
              />
              <Err>{phoneErr}</Err>
              <p className="m-0 mt-1 text-[11px] text-gray-400">Also used by the call desk to ring you for Exotel calls.</p>
            </div>
          </div>
          <div>
            <Label>Email</Label>
            <Input value={me.email} disabled prefix={<Mail size={14} className="text-gray-400" />} />
            <p className="m-0 mt-1 text-[11px] text-gray-400">You sign in with this. A super admin can change it from Admins.</p>
          </div>
          <Err>{error}</Err>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setEditing(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={saving} disabled={!!nameErr || !!phoneErr || !changed}>
              Save changes
            </Button>
          </div>
        </form>
      ) : (
        <dl className="m-0 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Full name" value={me.name} />
          <Field label="Phone" value={phoneOf(me)} />
          <Field label="Email" value={me.email} />
          <Field label="Role" value={roleLabel(me)} />
        </dl>
      )}
    </SectionCard>
  );
};

/* ───────────────────────── Password ───────────────────────── */

type PwMode = "change" | "send" | "code" | "set";

const PasswordCard = ({ me }: { me: Me }) => {
  const [mode, setMode] = useState<PwMode>("change");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const otpRef = useRef<GetRef<typeof Input.OTP>>(null);

  // Refocus the code boxes after a check (they're disabled while it runs).
  useEffect(() => {
    if (mode === "code" && !loading && code === "") setTimeout(() => otpRef.current?.focus(), 0);
  }, [mode, loading, code]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const resetForm = (m: PwMode) => {
    setMode(m);
    setCurrent("");
    setNext("");
    setConfirm("");
    setCode("");
    setError("");
  };

  const ready = passwordOk(next) && next === confirm;

  const change = async () => {
    if (!current || !ready) return;
    setLoading(true);
    setError("");
    try {
      await authApi.changePassword(current, next);
      messageApi.success("Password changed");
      resetForm("change");
    } catch (err) {
      setError(apiError(err, "Couldn't change the password. Try again."));
    } finally {
      setLoading(false);
    }
  };

  const sendCode = async () => {
    setLoading(true);
    setError("");
    try {
      await authApi.forgotPassword(me.email);
      setResendIn(60);
      setCode("");
      setMode("code");
    } catch (err) {
      setError(apiError(err, "Couldn't send the code. Try again."));
    } finally {
      setLoading(false);
    }
  };

  const checkCode = async (value: string) => {
    setLoading(true);
    setError("");
    try {
      await authApi.verifyResetCode(me.email, value);
      setMode("set");
    } catch (err) {
      setError(apiError(err, "That code is not right"));
      setCode("");
    } finally {
      setLoading(false);
    }
  };

  const setWithCode = async () => {
    if (!ready) return;
    setLoading(true);
    setError("");
    try {
      await authApi.resetPassword(me.email, code, next);
      messageApi.success("Password changed");
      resetForm("change");
    } catch (err) {
      const c = apiErrorCode(err);
      if (c === "RESET_LOCKED" || c === "RESET_EXPIRED") {
        setMode("code");
        setCode("");
      }
      setError(apiError(err, "Couldn't change the password. Try again."));
    } finally {
      setLoading(false);
    }
  };

  const newPasswordFields = (
    <>
      {/* Lets password managers file the new password under this account. */}
      <input type="email" name="username" autoComplete="username" value={me.email} readOnly hidden />
      <div>
        <Label htmlFor="pw-new">New password</Label>
        <Input.Password id="pw-new" autoComplete="new-password" maxLength={18} value={next} onChange={(e) => (setNext(e.target.value), setError(""))} />
        <div className="mt-2">
          <PasswordChecklist password={next} />
        </div>
      </div>
      <div>
        <Label htmlFor="pw-confirm">Type it again</Label>
        <Input.Password
          id="pw-confirm"
          autoComplete="new-password"
          maxLength={18}
          value={confirm}
          status={confirm && confirm !== next ? "error" : undefined}
          onChange={(e) => (setConfirm(e.target.value), setError(""))}
        />
        {confirm && confirm !== next && <Err>Doesn't match yet</Err>}
      </div>
    </>
  );

  return (
    <SectionCard
      title="Password"
      description={mode === "change" ? "Use a password you don't use anywhere else" : "Reset with a code sent to your email"}
      action={
        mode !== "change" && (
          <Button size="small" type="link" className="!px-0" onClick={() => resetForm("change")}>
            I remember it
          </Button>
        )
      }
    >
      {mode === "change" && (
        <form
          className="max-w-md space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            change();
          }}
        >
          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="pw-current">Current password</Label>
              <button type="button" onClick={() => resetForm("send")} className="mb-1.5 border-0 bg-transparent p-0 text-[12px] font-medium text-brand-600 hover:underline dark:text-brand-300">
                Forgot it?
              </button>
            </div>
            <Input.Password id="pw-current" autoComplete="current-password" value={current} onChange={(e) => (setCurrent(e.target.value), setError(""))} />
          </div>
          {newPasswordFields}
          <Err>{error}</Err>
          <Button type="primary" htmlType="submit" loading={loading} disabled={!current || !ready}>
            Change password
          </Button>
        </form>
      )}

      {mode === "send" && (
        <div className="max-w-md space-y-4">
          <p className="m-0 text-[13px] text-gray-600 dark:text-gray-300">
            We'll email a 6-digit code to <span className="font-medium text-gray-900 dark:text-white">{maskEmail(me.email)}</span>. Enter it here to set a new password — you stay signed in.
          </p>
          <Err>{error}</Err>
          <Button type="primary" icon={<Mail size={14} />} loading={loading} onClick={sendCode}>
            Email me a code
          </Button>
        </div>
      )}

      {mode === "code" && (
        <div className="max-w-md space-y-3">
          <p className="m-0 text-[13px] text-gray-600 dark:text-gray-300">
            Enter the code we sent to <span className="font-medium text-gray-900 dark:text-white">{maskEmail(me.email)}</span>. It expires in 15 minutes.
          </p>
          <Input.OTP
            ref={otpRef}
            length={6}
            autoFocus
            value={code}
            disabled={loading}
            formatter={(v) => v.replace(/\D/g, "")}
            onChange={(v) => {
              setCode(v);
              setError("");
              if (/^\d{6}$/.test(v)) checkCode(v);
            }}
          />
          <Err>{error}</Err>
          <div className="flex items-center gap-3 text-[12px]">
            <Button size="small" type="link" className="!px-0" disabled={resendIn > 0 || loading} onClick={sendCode}>
              {resendIn > 0 ? `Resend in ${resendIn}s` : "Send a new code"}
            </Button>
            <span className="text-gray-400">Check spam if it hasn't arrived.</span>
          </div>
        </div>
      )}

      {mode === "set" && (
        <form
          className="max-w-md space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setWithCode();
          }}
        >
          <p className="m-0 inline-flex items-center gap-1.5 text-[13px] text-emerald-700 dark:text-emerald-300">
            <ShieldCheck size={14} /> Code accepted. Choose your new password.
          </p>
          {newPasswordFields}
          <Err>{error}</Err>
          <Button type="primary" htmlType="submit" loading={loading} disabled={!ready}>
            Save new password
          </Button>
        </form>
      )}
    </SectionCard>
  );
};

/* ───────────────────────── Page ───────────────────────── */

const Profile = () => {
  const dispatch = useAppDispatch();
  const me = useAppSelector((s) => s.auth.currentUser) as Me | null;

  const access = useMemo(
    () =>
      Object.entries(me?.permissions || {})
        .filter(([, p]) => p && Object.values(p).some(Boolean))
        .map(([m, p]) => ({ module: m, canEdit: !!(p.create || p.update || p.delete) }))
        .sort((a, b) => moduleLabel(a.module).localeCompare(moduleLabel(b.module))),
    [me?.permissions]
  );

  if (!me) return null;
  const superAdmin = me.role === "super_admin";

  return (
    <div className="vd-page vd-page--scroll custom-scrollbar">
      <PageHeader title="My profile" description="Your details, password and what you can access" icon={<UserRound size={20} />} />

      <div className="grid grid-cols-1 gap-4 px-4 pb-6 md:px-6 lg:grid-cols-12">
        {/* Identity */}
        <aside className="space-y-4 lg:col-span-4">
          <section className="vd-card p-5">
            <div className="flex items-center gap-4">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-[22px] font-bold text-white dark:bg-brand-500" aria-hidden>
                {initialsOf(me.name)}
              </span>
              <div className="min-w-0">
                <h2 className="m-0 truncate text-[17px] font-semibold text-gray-900 dark:text-white">{me.name || "—"}</h2>
                <div className="mt-1">
                  <Badge tone={superAdmin ? "brand" : "gray"}>{roleLabel(me)}</Badge>
                </div>
              </div>
            </div>

            <ul className="m-0 mt-5 list-none space-y-3 p-0 text-[13px]">
              <li className="flex items-center gap-2.5 text-gray-700 dark:text-gray-300">
                <Mail size={15} className="shrink-0 text-gray-400" />
                <span className="min-w-0 flex-1 truncate" title={me.email}>
                  {me.email}
                </span>
                <Tooltip title="Copy email">
                  <Button
                    size="small"
                    type="text"
                    aria-label="Copy email"
                    icon={<Copy size={13} />}
                    onClick={() => navigator.clipboard?.writeText(me.email).then(() => messageApi.success("Email copied"))}
                  />
                </Tooltip>
              </li>
              <li className="flex items-center gap-2.5 text-gray-700 dark:text-gray-300">
                <Phone size={15} className="shrink-0 text-gray-400" />
                <span className={phoneOf(me) ? "" : "text-gray-400"}>{phoneOf(me) || "No phone added"}</span>
              </li>
              {me.created_at && (
                <li className="flex items-center gap-2.5 text-gray-700 dark:text-gray-300">
                  <KeyRound size={15} className="shrink-0 text-gray-400" />
                  <span>Admin since {dayjs(me.created_at).format("D MMM YYYY")}</span>
                </li>
              )}
            </ul>
          </section>

          <SectionCard title="What you can access" description={superAdmin ? undefined : `${access.length} ${access.length === 1 ? "area" : "areas"} from your role`}>
            {superAdmin ? (
              <p className="m-0 text-[13px] text-gray-600 dark:text-gray-300">Everything — super admins aren't limited by roles.</p>
            ) : access.length ? (
              <ul className="m-0 list-none space-y-1.5 p-0">
                {access.map((a) => (
                  <li key={a.module} className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="text-gray-800 dark:text-gray-200">{moduleLabel(a.module)}</span>
                    <span className="text-[12px] text-gray-500 dark:text-gray-400">{a.canEdit ? "View & edit" : "View only"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-[13px] text-gray-500">Your role doesn't give access to any area yet. Ask a super admin.</p>
            )}
          </SectionCard>
        </aside>

        <div className="space-y-4 lg:col-span-8">
          <DetailsCard me={me} onSaved={() => dispatch(fetchCurrentUser())} />
          <PasswordCard me={me} />
        </div>
      </div>
    </div>
  );
};

export default Profile;
