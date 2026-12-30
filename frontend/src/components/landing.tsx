"use client";

import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Check,
  CircleDollarSign,
  Dumbbell,
  Package,
  Users,
} from "lucide-react";
import { HomeInstallPrompt } from "@/components/pwa-install";

const features = [
  {
    icon: Users,
    title: "Students and leads",
    description: "Keep member details, packages, follow-ups, payment dates, and leads together in one searchable workspace.",
  },
  {
    icon: Package,
    title: "Packages and billing",
    description: "Create gym packages, enroll members, track invoices, and record cash or UPI payments.",
  },
  {
    icon: CircleDollarSign,
    title: "Income and expenses",
    description: "Understand collections, outstanding balances, recurring costs, and monthly profit at a glance.",
  },
  {
    icon: Dumbbell,
    title: "Gym operations",
    description: "Manage equipment inventory, purchase costs, and service details alongside everyday gym work.",
  },
  {
    icon: BarChart3,
    title: "Reports and insights",
    description: "View upcoming dues, overdue balances, income trends, and downloadable billing reports.",
  },
];

export default function Landing() {
  return (
    <main className="landing">
      <header className="landing-nav">
        <Link className="landing-brand" href="/">Gymflow<span>.</span></Link>
        <nav aria-label="Main navigation">
          <a href="#features">Features</a>
          <a href="#how-it-works">How it works</a>
        </nav>
        <div className="landing-nav-actions">
          <Link className="landing-login" href="/login">Log in</Link>
          <Link className="primary" href="/signup">Get started <ArrowRight size={16}/></Link>
        </div>
      </header>

      <HomeInstallPrompt />

      <section className="landing-hero">
        <div className="landing-copy">
          <span className="landing-eyebrow"><span/> The all-in-one gym workspace</span>
          <h1>Spend less time managing. <em>Build a stronger gym.</em></h1>
          <p>One clear place for your members, packages, payments, expenses, equipment, and reports.</p>
          <div className="landing-hero-actions">
            <Link className="primary" href="/signup">Create your gym account <ArrowRight size={17}/></Link>
            <a className="landing-text-link" href="#features">Explore features</a>
          </div>
          <div className="landing-proof"><Check size={16}/> Simple setup <Check size={16}/> Secure email verification <Check size={16}/> Built for gym owners</div>
        </div>
        <div className="landing-preview" aria-label="Gym management dashboard preview">
          <div className="preview-top"><span className="preview-mark">G</span><strong>Today at your gym</strong><span className="preview-status">● Live overview</span></div>
          <div className="preview-metrics"><div><span>Collected this month</span><strong>₹1,24,500</strong><small>Across active memberships</small></div><div><span>Active members</span><strong>186</strong><small>12 joined this month</small></div></div>
          <div className="preview-chart"><div className="preview-chart-title"><span>Income overview</span><strong>Last 6 months</strong></div><div className="preview-bars">{[38, 53, 45, 70, 61, 88, 76, 96, 66, 83, 73, 100].map((height, index)=><i key={index} style={{height:`${height}%`}}/>)}</div><div className="preview-months"><span>Jul</span><span>Aug</span><span>Sep</span><span>Oct</span><span>Nov</span><span>Dec</span></div></div>
          <div className="preview-due"><div><span className="preview-due-icon">₹</span><span><strong>Upcoming payments</strong><small>Next 30 days</small></span></div><strong>8 members</strong></div>
        </div>
      </section>

      <section className="landing-features" id="features">
        <div className="landing-section-heading"><span className="landing-eyebrow">Everything in one place</span><h2>Run your gym with clarity</h2><p>Purpose-built tools for the work you do every day.</p></div>
        <div className="landing-feature-grid">
          {features.map(({icon: Icon, title, description}, index)=><article className="landing-feature" key={title}><span className="landing-feature-icon"><Icon size={20}/></span><small>0{index+1}</small><h3>{title}</h3><p>{description}</p></article>)}
        </div>
      </section>

      <section className="landing-how" id="how-it-works">
        <div><span className="landing-eyebrow">A smooth start</span><h2>Set up once.<br/>Get to work.</h2><p>Create your owner account, verify your email, add your gym details and first package, then start welcoming members.</p></div>
        <ol><li><span>01</span><div><strong>Create an owner account</strong><p>Register with your name, email, and password.</p></div></li><li><span>02</span><div><strong>Verify your email</strong><p>Use a one-time code sent securely to your inbox.</p></div></li><li><span>03</span><div><strong>Set up your gym</strong><p>Add your gym profile and create your first package.</p></div></li></ol>
      </section>

      <section className="landing-cta"><div><span className="landing-eyebrow">Ready when you are</span><h2>Make room for more coaching.</h2><p>Bring your gym operations into one focused workspace.</p></div><Link className="primary" href="/signup">Get started <ArrowRight size={17}/></Link></section>
      <footer className="landing-footer"><Link className="landing-brand" href="/">Gymflow<span>.</span></Link><span>Everything your gym needs to stay in sync.</span><Link href="/login">Owner sign in</Link></footer>
    </main>
  );
}
