"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Dumbbell, LockKeyhole, MailCheck } from "lucide-react";
import { api } from "@/lib/api";
import { FormField } from "@/components/forms";

function AuthFrame({ children, eyebrow, title, description }: {
  children: React.ReactNode;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return <main className="auth-page"><section className="auth-panel"><Link className="auth-brand" href="/"><span><Dumbbell size={19}/></span> Gymflow</Link><div className="auth-heading"><span className="landing-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{children}<div className="auth-footer"><LockKeyhole size={14}/> Your account and gym data are protected.</div></section><aside className="auth-side"><div className="auth-side-content"><span>GYM OPERATIONS, IN SYNC</span><h2>More time for your members. Less time chasing details.</h2><p>Bring day-to-day membership, billing, and operations into one calm, clear workspace.</p><div className="auth-side-note"><MailCheck size={18}/><span><strong>Email verification on every sign in</strong><small>One-time codes help keep your account protected.</small></span></div></div></aside></main>;
}

export function SignupPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim().toLowerCase();
    try {
      await api("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: String(form.get("name")),
          email,
          password: String(form.get("password")),
        }),
      });
      router.push(`/verify-email?email=${encodeURIComponent(email)}&flow=registration`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create your account.");
    } finally {
      setBusy(false);
    }
  }

  return <AuthFrame eyebrow="START YOUR GYM WORKSPACE" title="Create your account" description="Set up your owner account. You’ll verify your email before entering your gym workspace.">
    <form className="auth-form" onSubmit={submit}>
      <FormField label="Your name" htmlFor="signup-name"><input id="signup-name" name="name" autoComplete="name" minLength={2} maxLength={100} required placeholder="e.g. Aanya Mehta"/></FormField>
      <FormField label="Work email" htmlFor="signup-email" hint="Use an email address on a real, active domain."><input id="signup-email" name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@yourgym.com"/></FormField>
      <FormField label="Password" htmlFor="signup-password" hint="Use at least 12 characters."><input id="signup-password" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required placeholder="At least 12 characters"/></FormField>
      {error&&<p className="auth-error" role="alert">{error}</p>}
      <button className="primary auth-submit" type="submit" disabled={busy}>{busy?"Creating account…":"Create account"} <ArrowRight size={17}/></button>
    </form>
    <p className="auth-switch">Already registered? <Link href="/login">Log in</Link></p>
  </AuthFrame>;
}

export function LoginPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim().toLowerCase();
    try {
      const result = await api<{ purpose: "login" | "registration" }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password: String(form.get("password")) }),
      });
      router.push(`/verify-email?email=${encodeURIComponent(email)}&flow=${result.purpose}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return <AuthFrame eyebrow="WELCOME BACK" title="Sign in to your gym" description="Enter your email and password. We’ll send you a fresh one-time code for this sign in.">
    <form className="auth-form" onSubmit={submit}>
      <FormField label="Email" htmlFor="login-email"><input id="login-email" name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@yourgym.com"/></FormField>
      <FormField label="Password" htmlFor="login-password"><input id="login-password" name="password" type="password" autoComplete="current-password" required maxLength={128} placeholder="Your password"/></FormField>
      {error&&<p className="auth-error" role="alert">{error}</p>}
      <button className="primary auth-submit" type="submit" disabled={busy}>{busy?"Sending your code…":"Continue"} <ArrowRight size={17}/></button>
    </form>
    <p className="auth-switch">New to Gymflow? <Link href="/signup">Create an account</Link></p>
  </AuthFrame>;
}

export function VerifyEmailPage() {
  const router = useRouter();
  const params = useSearchParams();
  const email = params.get("email") ?? "";
  const flow = params.get("flow") === "registration" ? "registration" : "login";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const result = await api<{ user: { tenant: { onboardingCompleted: boolean } } }>("/auth/verify-otp", {
        method: "POST",
        body: JSON.stringify({ email, code: String(form.get("code")), purpose: flow }),
      });
      router.replace(result.user.tenant.onboardingCompleted ? "/dashboard" : "/onboarding");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The code could not be verified.");
    } finally {
      setBusy(false);
    }
  }

  return <AuthFrame eyebrow="SECURE EMAIL CHECK" title="Check your inbox" description={email ? `Enter the six-digit verification code sent to ${email}. It is valid for 10 minutes.` : "A verification email is required to continue."}>
    {email ? <form className="auth-form" onSubmit={submit}>
      <FormField label="Six-digit code" htmlFor="otp-code" hint="Check your inbox and spam folder."><input className="otp-input" id="otp-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required placeholder="000000"/></FormField>
      {error&&<p className="auth-error" role="alert">{error}</p>}
      <button className="primary auth-submit" type="submit" disabled={busy}>{busy?"Verifying…":"Verify and continue"} <ArrowRight size={17}/></button>
      <Link className="auth-back" href={flow === "registration" ? "/signup" : "/login"}><ArrowLeft size={15}/> Back to {flow === "registration" ? "registration" : "sign in"}</Link>
    </form> : <Link className="primary auth-submit" href="/login">Go to sign in</Link>}
  </AuthFrame>;
}
