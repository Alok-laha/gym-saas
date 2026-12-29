"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Dumbbell } from "lucide-react";
import { FormField } from "@/components/forms";
import { api } from "@/lib/api";

type Session = {
  tenant: { name: string; phone: string | null; timezone: string; onboardingCompleted: boolean };
};

export default function Onboarding() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Session>("/auth/me")
      .then((user) => {
        if (user.tenant.onboardingCompleted) router.replace("/dashboard");
        else setSession(user);
      })
      .catch(() => router.replace("/login"));
  }, [router]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      await api("/tenants/current", {
        method: "PATCH",
        body: JSON.stringify({
          name: String(form.get("name")).trim(),
          phone: String(form.get("phone")).trim(),
          timezone: String(form.get("timezone")),
          onboardingComplete: true,
        }),
      });
      router.replace("/dashboard");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Gym setup could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  if (!session) return <div className="loading-screen">Preparing your gym setup…</div>;
  return <main className="onboarding-page"><section className="onboarding-card"><div className="onboarding-brand"><span><Dumbbell size={19}/></span> Gymflow</div><div className="onboarding-step">YOUR WORKSPACE <span>01 / 01</span></div><h1>Tell us about your gym</h1><p className="onboarding-intro">Set up your gym profile first. These details will appear across your workspace and reports.</p>
    <form className="auth-form" onSubmit={submit}>
      <FormField label="Gym name" htmlFor="onboarding-gym-name" hint="Use the name your members know."><input id="onboarding-gym-name" name="name" required minLength={2} maxLength={120} placeholder="e.g. Northside Fitness" defaultValue={session.tenant.name === "Complete gym setup" ? "" : session.tenant.name}/></FormField>
      <FormField label="Gym contact phone" htmlFor="onboarding-phone" hint="Include your country code where appropriate."><input id="onboarding-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required minLength={7} maxLength={24} placeholder="+91 98765 43210" defaultValue={session.tenant.phone ?? ""}/></FormField>
      <FormField label="Timezone" htmlFor="onboarding-timezone" hint="Used for due dates and reports."><select id="onboarding-timezone" name="timezone" defaultValue={session.tenant.timezone || "Asia/Kolkata"}><option value="Asia/Kolkata">Asia/Kolkata</option><option value="UTC">UTC</option></select></FormField>
      {error&&<p className="auth-error" role="alert">{error}</p>}
      <button className="primary auth-submit" type="submit" disabled={busy}>{busy?"Saving gym details…":"Save and open workspace"} <ArrowRight size={17}/></button>
    </form>
  </section></main>;
}
