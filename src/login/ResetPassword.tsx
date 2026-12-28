import { useEffect, useRef, useState } from "react";
import { Button, Input, type GetRef, type InputRef } from "antd";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Check, CheckCircle2, KeyRound, Mail, ShieldCheck } from "lucide-react";
import logoLight from "../assets/logo-light.png";
import { authApi } from "../api/authApi";
import PasswordChecklist from "./PasswordChecklist";
import { apiError, apiErrorCode, isEmail, maskEmail, passwordOk } from "./passwordRules";

type Step = "email" | "code" | "password" | "done";
const STEPS: { key: Exclude<Step, "done">; label: string }[] = [
  { key: "email", label: "Email" },
  { key: "code", label: "Code" },
  { key: "password", label: "New password" },
];
const RESEND_SECONDS = 60;

const FieldError = ({ children }: { children?: string }) =>
  children ? (
    <p role="alert" className="m-0 mt-1.5 flex items-center gap-2 text-xs font-semibold text-rose-400">
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
      {children}
    </p>
  ) : null;

const ResetPassword = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(params.get("email") || "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [codeDead, setCodeDead] = useState(false); // locked or expired: only a new code helps

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const passwordRef = useRef<InputRef>(null);
  const otpRef = useRef<GetRef<typeof Input.OTP>>(null);
  // The boxes are disabled while a code is checked, which drops focus: put it back so a retry can be typed.
  useEffect(() => {
    if (step === "code" && !loading && !codeDead && code === "") setTimeout(() => otpRef.current?.focus(), 0);
  }, [step, loading, codeDead, code]);
  useEffect(() => {
    if (step === "password") setTimeout(() => passwordRef.current?.focus(), 50);
  }, [step]);

  const sendCode = async () => {
    if (!isEmail(email)) {
      setError("Enter the email you sign in with");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await authApi.forgotPassword(email);
      setCode("");
      setCodeDead(false);
      setResendIn(RESEND_SECONDS);
      setStep("code");
    } catch (err) {
      setError(apiError(err, "Couldn't send the code. Check your connection and try again."));
    } finally {
      setLoading(false);
    }
  };

  const checkCode = async (value = code) => {
    if (!/^\d{6}$/.test(value)) {
      setError("Enter all 6 digits");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await authApi.verifyResetCode(email, value);
      setStep("password");
    } catch (err) {
      const c = apiErrorCode(err);
      setCodeDead(c === "RESET_LOCKED" || c === "RESET_EXPIRED");
      setError(apiError(err, "That code is not right"));
      setCode("");
    } finally {
      setLoading(false);
    }
  };

  const savePassword = async () => {
    if (!passwordOk(password)) {
      setError("Your password doesn't meet all the rules yet");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await authApi.resetPassword(email, code, password);
      setStep("done");
    } catch (err) {
      const c = apiErrorCode(err);
      if (c === "RESET_LOCKED" || c === "RESET_EXPIRED") {
        // The code ran out while choosing a password: get a new one.
        setCodeDead(true);
        setCode("");
        setStep("code");
      }
      setError(apiError(err, "Couldn't reset the password. Try again."));
    } finally {
      setLoading(false);
    }
  };

  const stepIndex = step === "done" ? 3 : STEPS.findIndex((s) => s.key === step);

  return (
    <main className="premium-auth-bg">
      <div className="pointer-events-none absolute left-1/3 top-1/4 h-72 w-72 rounded-full bg-indigo-500/10 blur-3xl" />
      <div className="pointer-events-none absolute bottom-1/3 right-1/4 h-80 w-80 rounded-full bg-blue-500/10 blur-3xl" />

      <section className="glass-auth-card relative mx-4 flex w-full max-w-[440px] flex-col gap-6 overflow-hidden p-8" aria-labelledby="reset-title">
        <div className="absolute left-0 right-0 top-0 h-[3px] bg-gradient-to-r from-indigo-500 via-purple-500 to-blue-500" />

        <header className="flex flex-col items-center gap-3">
          <img src={logoLight} alt="T2Drive" className="h-16 w-auto object-contain" />
          <div className="text-center">
            <h1 id="reset-title" className="font-outfit text-lg font-extrabold tracking-tight text-white">
              {step === "done" ? "Password changed" : "Reset your password"}
            </h1>
            <p className="mt-1 text-xs font-medium tracking-wide text-slate-400">
              {step === "email" && "We'll email you a 6-digit code"}
              {step === "code" && (
                <>
                  If <span className="text-slate-200">{maskEmail(email)}</span> has an admin account, a code is on its way
                </>
              )}
              {step === "password" && "Choose a new password for your account"}
              {step === "done" && "You can sign in with your new password now"}
            </p>
          </div>
        </header>

        {step !== "done" && (
          <ol className="m-0 flex list-none items-center justify-center gap-1 p-0" aria-label="Progress">
            {STEPS.map((s, i) => (
              <li key={s.key} className="flex items-center gap-1" aria-current={i === stepIndex ? "step" : undefined}>
                {i > 0 && <span className={`mx-1 h-px w-6 ${i <= stepIndex ? "bg-indigo-400" : "bg-white/15"}`} />}
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                    i < stepIndex ? "bg-indigo-500 text-white" : i === stepIndex ? "bg-white text-indigo-700" : "bg-white/10 text-slate-400"
                  }`}
                >
                  {i < stepIndex ? <Check size={12} strokeWidth={3} /> : i + 1}
                </span>
                <span className={`text-[11px] font-semibold ${i <= stepIndex ? "text-slate-200" : "text-slate-500"}`}>{s.label}</span>
              </li>
            ))}
          </ol>
        )}

        {step === "email" && (
          <form
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              sendCode();
            }}
          >
            <div className="glass-input-wrapper">
              <label htmlFor="reset-email" className="mb-1.5 block text-[13px] font-semibold tracking-wide text-slate-300">
                Email
              </label>
              <Input
                id="reset-email"
                size="large"
                type="email"
                autoComplete="username"
                autoFocus
                prefix={<Mail size={15} className="text-slate-400" />}
                placeholder="you@t2drive.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError("");
                }}
                className="!h-11"
              />
              <FieldError>{error}</FieldError>
            </div>
            <Button type="primary" htmlType="submit" size="large" loading={loading} className="premium-btn-primary w-full">
              Send code
            </Button>
          </form>
        )}

        {step === "code" && (
          <form
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              checkCode();
            }}
          >
            <div className="glass-input-wrapper">
              <label className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold tracking-wide text-slate-300">
                <ShieldCheck size={14} /> 6-digit code
              </label>
              <div className="flex justify-center">
                <Input.OTP
                  ref={otpRef}
                  length={6}
                  size="large"
                  autoFocus
                  value={code}
                  disabled={loading || codeDead}
                  formatter={(v) => v.replace(/\D/g, "")}
                  onChange={(v) => {
                    setCode(v);
                    setError("");
                    if (/^\d{6}$/.test(v)) checkCode(v);
                  }}
                />
              </div>
              <FieldError>{error}</FieldError>
              <p className="m-0 mt-2 text-center text-[12px] text-slate-400">It expires in 15 minutes. Check spam if you can't find it.</p>
            </div>

            {codeDead ? (
              <Button type="primary" size="large" loading={loading} disabled={resendIn > 0} onClick={sendCode} className="premium-btn-primary w-full">
                {resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"}
              </Button>
            ) : (
              <Button type="primary" htmlType="submit" size="large" loading={loading} disabled={code.length !== 6} className="premium-btn-primary w-full">
                Continue
              </Button>
            )}

            <div className="flex items-center justify-between text-[12px]">
              <button
                type="button"
                className="border-0 bg-transparent p-0 font-semibold text-slate-300 hover:text-white"
                onClick={() => {
                  setStep("email");
                  setError("");
                  setCode("");
                }}
              >
                Use a different email
              </button>
              {!codeDead && (
                <button
                  type="button"
                  disabled={resendIn > 0 || loading}
                  onClick={sendCode}
                  className="border-0 bg-transparent p-0 font-semibold text-indigo-300 hover:text-indigo-200 disabled:cursor-default disabled:text-slate-500"
                >
                  {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
                </button>
              )}
            </div>
          </form>
        )}

        {step === "password" && (
          <form
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              savePassword();
            }}
          >
            {/* Lets password managers save the new password against the right account. */}
            <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
            <div className="glass-input-wrapper">
              <label htmlFor="reset-new" className="mb-1.5 block text-[13px] font-semibold tracking-wide text-slate-300">
                New password
              </label>
              <Input.Password
                id="reset-new"
                ref={passwordRef}
                size="large"
                autoComplete="new-password"
                prefix={<KeyRound size={15} className="text-slate-400" />}
                placeholder="New password"
                maxLength={18}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
                className="!h-11"
              />
              <div className="mt-2.5">
                <PasswordChecklist password={password} surface="dark" />
              </div>
            </div>
            <div className="glass-input-wrapper">
              <label htmlFor="reset-confirm" className="mb-1.5 block text-[13px] font-semibold tracking-wide text-slate-300">
                Type it again
              </label>
              <Input.Password
                id="reset-confirm"
                size="large"
                autoComplete="new-password"
                placeholder="Same password"
                maxLength={18}
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  setError("");
                }}
                className="!h-11"
              />
              {confirm && password !== confirm && <FieldError>Doesn't match yet</FieldError>}
              <FieldError>{error}</FieldError>
            </div>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              loading={loading}
              disabled={!passwordOk(password) || password !== confirm}
              className="premium-btn-primary w-full"
            >
              Save new password
            </Button>
          </form>
        )}

        {step === "done" && (
          <div className="flex flex-col items-center gap-5 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300">
              <CheckCircle2 size={28} />
            </span>
            <p className="m-0 text-[13px] text-slate-300">
              Your password for <span className="font-semibold text-white">{maskEmail(email)}</span> has been changed. Any old reset codes no longer work.
            </p>
            <Button type="primary" size="large" className="premium-btn-primary w-full" onClick={() => navigate(`/login?email=${encodeURIComponent(email.trim())}`, { replace: true })}>
              Sign in
            </Button>
          </div>
        )}

        {step !== "done" && (
          <button
            type="button"
            onClick={() => navigate("/login")}
            className="inline-flex items-center justify-center gap-1.5 self-center border-0 bg-transparent text-xs font-semibold text-indigo-300 transition-colors hover:text-indigo-200"
          >
            <ArrowLeft size={13} /> Back to sign in
          </button>
        )}

        <footer className="text-center text-[11px] font-medium tracking-wide text-slate-500">© {new Date().getFullYear()} T2Drive. All rights reserved.</footer>
      </section>
    </main>
  );
};

export default ResetPassword;
