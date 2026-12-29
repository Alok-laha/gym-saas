"use client";

import { Suspense } from "react";
import { VerifyEmailPage } from "@/components/auth-pages";

export default function VerifyEmail() {
  return <Suspense fallback={<div className="loading-screen">Loading verification…</div>}><VerifyEmailPage /></Suspense>;
}
