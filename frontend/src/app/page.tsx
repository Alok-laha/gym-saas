"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { Suspense, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import {
  Activity, BarChart3, Bell, ChevronDown, CircleDollarSign, Dumbbell,
  LayoutDashboard, Menu, Package, Receipt,
  Search, Settings, Users, UserPlus, WalletCards, X,
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

import { api, API_URL, TENANT_ID } from "@/lib/api";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import { ConfirmDialog, FormField, Modal } from "@/components/forms";

type Section = "Dashboard" | "Students" | "Future leads" | "Packages" | "Billing" | "Earnings" | "Expenses" | "Equipment" | "Reports" | "Settings";

const sectionSlug: Record<Section, string> = {
  Dashboard: "dashboard",
  Students: "students",
  "Future leads": "future-leads",
  Packages: "packages",
  Billing: "billing",
  Earnings: "earnings",
  Expenses: "expenses",
  Equipment: "equipment",
  Reports: "reports",
  Settings: "settings",
};

const slugSection = Object.fromEntries(Object.entries(sectionSlug).map(([label, slug]) => [slug, label])) as Record<string, Section>;

const nav: Array<{ label: Section; icon: typeof LayoutDashboard }> = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Students", icon: Users },
  { label: "Future leads", icon: UserPlus },
  { label: "Packages", icon: Package },
  { label: "Billing", icon: Receipt },
  { label: "Earnings", icon: CircleDollarSign },
  { label: "Expenses", icon: WalletCards },
  { label: "Equipment", icon: Dumbbell },
  { label: "Reports", icon: BarChart3 },
  { label: "Settings", icon: Settings },
];

const formatINR = (value: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

export default function Home() {
  return <Suspense fallback={<div className="loading-screen">Loading gym workspace…</div>}><HomeContent /></Suspense>;
}

function HomeContent() {
  const pathname = usePathname();
  const router = useRouter();
  const section = slugSection[pathname.replace("/", "")] ?? "Dashboard";
  const [menuOpen, setMenuOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [students, setStudents] = useState<any[]>([]);
  const [tenant, setTenant] = useState<any>(null);
  const [packages, setPackages] = useState<any[]>([]);
  const [apiError, setApiError] = useState("");

  useEffect(() => {
    const onTenantUpdate = (event: Event) => setTenant((event as CustomEvent).detail);
    const onApiError = (event: Event) => setApiError((event as CustomEvent<string>).detail);
    window.addEventListener("tenant-updated", onTenantUpdate);
    window.addEventListener("api-error", onApiError);
    return () => {
      window.removeEventListener("tenant-updated", onTenantUpdate);
      window.removeEventListener("api-error", onApiError);
    };
  }, []);

  function navigate(next: Section) {
    const path = `/${sectionSlug[next]}`;
    if (pathname !== path) router.push(path);
  }

  useEffect(() => {
    api<{ items: Array<{ id: string; name: string; phone: string; status: string; joinedOn: string | null; enrollments: Array<{ package: { name: string } }> }> }>("/students?status=lead&pageSize=100")
      .then(({ items }) => setStudents(items))
      .catch(() => undefined);
    api<any>("/tenants/current").then(setTenant).catch(() => undefined);
    api<any[]>("/packages").then(setPackages).catch(() => undefined);
  }, []);

  async function addStudent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await api("/students", {
      method: "POST",
      body: JSON.stringify({
        name: String(form.get("name")),
        phone: String(form.get("phone")),
        gender: form.get("gender") || null,
        age: form.get("age") ? Number(form.get("age")) : null,
        packageId: form.get("packageId") || undefined,
        lastPaidAt: form.get("lastPaidAt") || null,
        status: section === "Future leads" ? "LEAD" : "ACTIVE",
      }),
    });
    const { items } = await api<{ items: Array<{ id: string; name: string; phone: string; status: string; joinedOn: string | null; enrollments: Array<{ package: { name: string } }> }> }>("/students?status=lead&pageSize=100");
    setStudents(items);
    window.dispatchEvent(new Event("students-changed"));
    setModalOpen(false);
  }

  return (
    <main className="min-h-screen bg-[#f3f4f6] text-[#1f2937]">
      {apiError&&<div className="api-error-toast" role="alert"><span>{apiError}</span><button aria-label="Dismiss error" onClick={()=>setApiError("")}><X size={16}/></button></div>}
      {menuOpen && <button className="overlay" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><Image src={tenant?.logo ?? "/gym-placeholder.svg"} alt="" width={38} height={38} unoptimized /></div>
          <div><strong>{tenant?.name ?? "Gym SaaS"}</strong><span>Gym Management</span></div>
          <button className="close-menu" onClick={() => setMenuOpen(false)}><X size={18} /></button>
        </div>
        <nav>
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.label} className={section === item.label ? "nav-item active" : "nav-item"} onClick={() => { navigate(item.label); setMenuOpen(false); }}>
                <Icon size={18} /><span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="user">
          <div className="avatar">RK</div>
          <div><strong>Rahul Kapoor</strong><span>Gym Owner</span></div>
          <ChevronDown size={16} />
        </div>
      </aside>

      <section className="content">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
          <button className="notification" aria-label="Notifications"><Bell size={19} /><span /></button>
        </header>

        <div className="page">
          <div className="page-heading">
            <div><p>Wednesday, 23 December</p><h1>{section}</h1></div>
            {["Dashboard", "Students", "Future leads"].includes(section) && (
              <button className="primary" onClick={() => setModalOpen(true)}><UserPlus size={17} /> Add {section === "Future leads" ? "lead" : "student"}</button>
            )}
          </div>

          {section === "Dashboard" && <Dashboard onNavigate={(filter) => {
            router.push(`/students?dueFilter=${filter}`);
          }} />}
          {section === "Students" && <Students />}
          {section === "Future leads" && <Leads students={students} />}
          {section === "Packages" && <Packages />}
          {section === "Billing" && <Billing />}
          {section === "Earnings" && <Earnings />}
          {section === "Expenses" && <Expenses />}
          {section === "Equipment" && <Equipment />}
          {section === "Reports" && <Reports />}
          {section === "Settings" && <GymSettings />}
        </div>
      </section>

      <Modal open={modalOpen} title={`Add ${section === "Future leads" ? "lead" : "student"}`} description="Create a complete record for this gym." onClose={() => setModalOpen(false)}>
        <form onSubmit={addStudent}>
          <FormField label="Full name" htmlFor="student-name" hint="Use the member's legal or commonly used name.">
            <input id="student-name" name="name" required autoComplete="name" placeholder="e.g. Neha Gupta" />
          </FormField>
          <FormField label="Phone number" htmlFor="student-phone" hint="Include country code when outside India.">
            <input id="student-phone" name="phone" required inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" />
          </FormField>
          <FormField label="Gender" htmlFor="student-gender">
            <select id="student-gender" name="gender" defaultValue=""><option value="">Prefer not to say</option><option>Female</option><option>Male</option><option>Other</option></select>
          </FormField>
          <FormField label="Age" htmlFor="student-age" hint="Enter a whole number between 1 and 120.">
            <input id="student-age" name="age" type="number" min="1" max="120" step="1" />
          </FormField>
          {section !== "Future leads" && <>
            <FormField label="Package" htmlFor="new-student-package" hint="A package creates the student's enrollment and invoice.">
              <select id="new-student-package" name="packageId" required defaultValue=""><option value="" disabled>Select package</option>{packages.filter((pkg)=>!pkg.archived).map((pkg)=><option key={pkg.id} value={pkg.id}>{pkg.name} · {formatINR(Number(pkg.price)-Number(pkg.discount))}</option>)}</select>
            </FormField>
            <FormField label="Last payment date" htmlFor="new-student-last-paid" hint="Optional. You can update this date later.">
              <input id="new-student-last-paid" name="lastPaidAt" type="date" />
            </FormField>
          </>}
          <div className="modal-actions"><button type="button" className="secondary" onClick={() => setModalOpen(false)}>Cancel</button><button className="primary" type="submit">Save record</button></div>
        </form>
      </Modal>
    </main>
  );
}

function Dashboard({ onNavigate }: { onNavigate: (filter: "upcoming" | "overdue") => void }) {
  const [dashboard, setDashboard] = useState<any>(null);
  const [range, setRange] = useState("year");
  useEffect(() => {
    api<any>(`/dashboard?range=${range}`).then(setDashboard).catch(() => undefined);
  }, [range]);
  const cards = [
    { label: "Monthly income", value: formatINR(dashboard?.monthlyIncome ?? 0), note: `Estimate ${formatINR(dashboard?.monthlyEstimate ?? 0)}`, icon: CircleDollarSign, color: "orange" },
    { label: "Profit", value: formatINR(dashboard?.profit ?? 0), note: "After expenses", icon: Activity, color: "green" },
    { label: "Active students", value: String(dashboard?.activeStudents ?? 0), note: `${dashboard?.newStudents ?? 0} new this month`, icon: Users, color: "blue" },
    { label: "Future leads", value: String(dashboard?.leads ?? 0), note: "Potential members", icon: UserPlus, color: "purple" },
  ];
  return (
    <>
      <div className="cards">
        {cards.map((card) => {
          const Icon = card.icon;
          return <div className="card metric" key={card.label}><div className={`metric-icon ${card.color}`}><Icon size={19} /></div><div><p>{card.label}</p><h2>{card.value}</h2><span>{card.note}</span></div></div>;
        })}
      </div>
      <div className="dashboard-grid">
        <div className="card chart-card">
          <div className="card-head"><div><h3>Income vs expenses</h3><p>{range === "year" ? "This year" : range === "6months" ? "Last 6 months" : "Last 3 months"}</p></div><select className="period" aria-label="Chart date range" value={range} onChange={(event) => setRange(event.target.value)}><option value="year">This year</option><option value="6months">Last 6 months</option><option value="3months">Last 3 months</option></select></div>
          <div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={dashboard?.chart ?? []}><defs><linearGradient id="income" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#f97316" stopOpacity={0.25}/><stop offset="95%" stopColor="#f97316" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0f3"/><XAxis dataKey="month" axisLine={false} tickLine={false}/><YAxis axisLine={false} tickLine={false} tickFormatter={(v) => `${v/1000}k`}/><Tooltip formatter={(v) => formatINR(Number(v))}/><Area type="monotone" dataKey="income" stroke="#f97316" strokeWidth={3} fill="url(#income)"/><Area type="monotone" dataKey="expense" stroke="#6b7280" strokeWidth={2} fill="transparent"/></AreaChart></ResponsiveContainer></div>
        </div>
        <div className="card status-card">
          <div className="card-head"><div><h3>Student status</h3><p>Current overview</p></div></div>
          <div className="status-ring"><div><strong>{dashboard?.activeStudents ?? 0}</strong><span>Active</span></div></div>
          <div className="status-list"><div><i className="dot orange-dot"/>Active<strong>{dashboard?.activeStudents ?? 0}</strong></div><div><i className="dot gray-dot"/>Inactive<strong>{dashboard?.inactiveStudents ?? 0}</strong></div><div><i className="dot purple-dot"/>Leads<strong>{dashboard?.leads ?? 0}</strong></div></div>
        </div>
      </div>
      <div className="dashboard-grid lower">
        <UpcomingBills bills={dashboard?.upcomingBills ?? []} onViewAll={() => onNavigate("upcoming")} />
        <Overdue bills={dashboard?.overdue ?? []} onViewAll={() => onNavigate("overdue")} />
      </div>
    </>
  );
}

function Students() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [gender, setGender] = useState("all");
  const [packageId, setPackageId] = useState("all");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [result, setResult] = useState<any>({ items: [], total: 0, totalPages: 0 });
  const [packages, setPackages] = useState<any[]>([]);
  const debouncedQuery = useDebouncedValue(query);
  const dueFilter = searchParams.get("dueFilter") ?? "all";

  useEffect(() => { api<any[]>("/packages").then(setPackages).catch(() => undefined); }, []);
  useEffect(() => {
    const reload = () => setRefreshKey((key) => key + 1);
    window.addEventListener("students-changed", reload);
    return () => window.removeEventListener("students-changed", reload);
  }, []);
  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: "20" });
    if (debouncedQuery) params.set("search", debouncedQuery);
    if (status !== "All") params.set("status", status);
    if (gender !== "all") params.set("gender", gender);
    if (packageId !== "all") params.set("packageId", packageId);
    if (dueFilter !== "all") params.set("dueFilter", dueFilter);
    api<any>(`/students?${params}`).then(setResult).catch(() => undefined);
  }, [page, debouncedQuery, status, gender, packageId, dueFilter, refreshKey]);

  function changeFilter(change: () => void) {
    change();
    setPage(1);
  }
  function clearFilters() {
    setQuery("");
    setStatus("All");
    setGender("all");
    setPackageId("all");
    setPage(1);
    router.replace("/students");
  }
  const hasFilters = Boolean(query) || status !== "All" || gender !== "all" || packageId !== "all" || dueFilter !== "all";
  return <div className="card table-card">
    <div className="student-list-toolbar">
      <div className="table-search"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or phone" aria-label="Search students"/></div>
      <select className="filter-select" value={status} onChange={(e) => changeFilter(() => setStatus(e.target.value))} aria-label="Filter by student status"><option>All</option><option>Active</option><option>Inactive</option><option>Lead</option></select>
      <select className="filter-select" value={gender} onChange={(e) => changeFilter(() => setGender(e.target.value))} aria-label="Filter by gender"><option value="all">All genders</option><option>Female</option><option>Male</option><option>Other</option></select>
      <select className="filter-select" value={packageId} onChange={(e) => changeFilter(() => setPackageId(e.target.value))} aria-label="Filter by package"><option value="all">All packages</option>{packages.map((pkg) => <option value={pkg.id} key={pkg.id}>{pkg.name}</option>)}</select>
      <select className="filter-select" value={dueFilter} onChange={(e) => { changeFilter(() => undefined); const params=new URLSearchParams(searchParams.toString()); if(e.target.value==="all")params.delete("dueFilter");else params.set("dueFilter",e.target.value);router.replace(`/students${params.size?`?${params}`:""}`); }} aria-label="Filter by payment due"><option value="all">All payment status</option><option value="upcoming">Upcoming bills (30 days)</option><option value="overdue">Overdue payments</option></select>
      <ClearFiltersButton onClick={clearFilters} disabled={!hasFilters}/>
    </div>
    <div className="student-table-scroll"><StudentTable students={result.items}/></div>
    <div className="pagination"><span>Showing {result.total === 0 ? 0 : (page-1)*20+1}–{Math.min(page*20,result.total)} of {result.total} students</span><div><button className="secondary" disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page} of {Math.max(result.totalPages,1)}</span><button className="secondary" disabled={page>=result.totalPages} onClick={()=>setPage(page+1)}>Next</button></div></div>
  </div>;
}

function ClearFiltersButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return <button type="button" className="secondary clear-filters" onClick={onClick} disabled={disabled}>Clear filters</button>;
}

function StudentTable({ students }: { students: any[] }) {
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<any>(null);
  const [packages, setPackages] = useState<any[]>([]);
  useEffect(() => { api<any[]>("/packages").then(setPackages).catch(() => undefined); }, []);
  async function removeStudent(id: string) {
    await api(`/students/${id}`, { method: "DELETE" });
    setDeleteId(null);
    window.location.reload();
  }
  async function saveStudent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await api(`/students/${editing.id}`, { method: "PATCH", body: JSON.stringify({
      name: String(form.get("name")),
      phone: String(form.get("phone")),
      gender: form.get("gender") || null,
      age: form.get("age") ? Number(form.get("age")) : null,
      lastPaidAt: form.get("lastPaidAt") ? String(form.get("lastPaidAt")) : null,
      packageId: form.get("packageId") || undefined,
    }) });
    setEditing(null);
    window.location.reload();
  }
  return <><div className="table-wrap"><table><thead><tr><th>Student</th><th>Mobile</th><th>Gender</th><th>Age</th><th>Package</th><th>Status</th><th>Last paid</th><th>Joined</th><th>Actions</th></tr></thead><tbody>{students.map((student) => <tr key={student.id}><td><div className="student"><div className="student-avatar">{student.name.split(" ").map((n:string) => n[0]).join("")}</div><div><strong>{student.name}</strong></div></div></td><td><a className="phone-link" href={`tel:${student.phone}`}>{student.phone}</a></td><td>{student.gender ?? "—"}</td><td>{student.age ?? "—"}</td><td>{student.enrollments?.[0]?.package?.name ?? "—"}</td><td><span className={`badge ${student.status.toLowerCase()}`}>{student.status}</span></td><td>{student.lastPaidAt ? new Date(student.lastPaidAt).toLocaleDateString("en-IN") : "—"}</td><td>{student.joinedOn ? new Date(student.joinedOn).toLocaleDateString("en-IN") : "—"}</td><td><div className="table-actions"><button type="button" className="secondary table-action" onClick={()=>setEditing(student)}>Edit</button><button type="button" className="danger table-action" aria-label={`Delete ${student.name}`} onClick={() => setDeleteId(student.id)}>Delete</button></div></td></tr>)}</tbody></table></div>
    <Modal open={Boolean(editing)} title="Update student details" description={editing?.name} onClose={()=>setEditing(null)}>
      {editing&&<form onSubmit={saveStudent}>
        <FormField label="Full name" htmlFor="edit-student-name"><input id="edit-student-name" name="name" required defaultValue={editing.name}/></FormField>
        <FormField label="Mobile number" htmlFor="edit-student-phone"><input id="edit-student-phone" name="phone" type="tel" inputMode="tel" required defaultValue={editing.phone}/></FormField>
        <FormField label="Gender" htmlFor="edit-student-gender"><select id="edit-student-gender" name="gender" defaultValue={editing.gender??""}><option value="">Prefer not to say</option><option>Female</option><option>Male</option><option>Other</option></select></FormField>
        <FormField label="Age" htmlFor="edit-student-age"><input id="edit-student-age" name="age" type="number" min="1" max="120" step="1" defaultValue={editing.age??""}/></FormField>
        <FormField label="Package" htmlFor="edit-student-package" hint="Changing the package creates a new enrollment and invoice."><select id="edit-student-package" name="packageId" defaultValue={editing.enrollments?.[0]?.packageId??""}><option value="" disabled={!editing.enrollments?.[0]?.packageId}>{editing.enrollments?.[0]?.packageId?"Select package":"No package assigned"}</option>{packages.filter((pkg)=>!pkg.archived||pkg.id===editing.enrollments?.[0]?.packageId).map((pkg)=><option key={pkg.id} value={pkg.id}>{pkg.name}{pkg.archived?" (archived)":""} · {formatINR(Number(pkg.price)-Number(pkg.discount))}</option>)}</select></FormField>
        <FormField label="Last paid date" htmlFor="edit-student-paid-date" hint="Manually update when the member last paid."><input id="edit-student-paid-date" name="lastPaidAt" type="date" defaultValue={editing.lastPaidAt?new Date(editing.lastPaidAt).toISOString().slice(0,10):""}/></FormField>
        <div className="modal-actions"><button type="button" className="secondary" onClick={()=>setEditing(null)}>Cancel</button><button type="submit" className="primary">Save changes</button></div>
      </form>}
    </Modal>
    <ConfirmDialog open={Boolean(deleteId)} title="Delete student" description="This removes the student record from this gym. This action cannot be undone." confirmLabel="Delete student" onCancel={() => setDeleteId(null)} onConfirm={() => deleteId && removeStudent(deleteId)} /></>;
}

function Leads({ students }: { students: any[] }) {
  const [selected, setSelected] = useState<any>(null);
  const [packages, setPackages] = useState<any[]>([]);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query);
  useEffect(() => { api<any[]>("/packages").then(setPackages).catch(() => undefined); }, []);
  const visible = students.filter((student) => student.name.toLowerCase().includes(debouncedQuery.toLowerCase()) || student.phone.includes(debouncedQuery));
  async function convert(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await api(`/students/${selected.id}/convert`, { method: "POST", body: JSON.stringify({
      packageId: String(form.get("packageId")),
      amountPaid: Number(form.get("amountPaid") ?? 0),
      lastPaidAt: form.get("lastPaidAt") ? String(form.get("lastPaidAt")) : null,
      method: String(form.get("method")),
    }) });
    setSelected(null);
    window.location.reload();
  }
  return <>
    <div className="card table-card"><div className="card-head"><div><h3>Future leads</h3><p>Potential students</p></div><div className="table-filter-actions"><div className="table-search"><Search size={16}/><input aria-label="Search leads" value={query} onChange={(event)=>setQuery(event.target.value)} placeholder="Search name or phone"/></div><ClearFiltersButton onClick={()=>setQuery("")} disabled={!query}/></div></div><div className="table-wrap"><table><thead><tr><th>Lead</th><th>Phone</th><th>Gender</th><th>Status</th><th/></tr></thead><tbody>{visible.map((student:any) => <tr key={student.id}><td><strong>{student.name}</strong></td><td><a className="phone-link" href={`tel:${student.phone}`}>{student.phone}</a></td><td>{student.gender ?? "—"}</td><td><span className="badge lead">Lead</span></td><td><button className="secondary" onClick={() => setSelected(student)}>Convert to student</button></td></tr>)}</tbody></table></div></div>
    <Modal open={Boolean(selected)} title="Convert lead to student" description={selected ? `Set the initial package and payment for ${selected.name}.` : undefined} onClose={()=>setSelected(null)}>
      {selected && <form onSubmit={convert}>
        <FormField label="Package" htmlFor="conversion-package"><select name="packageId" id="conversion-package" required defaultValue=""><option value="" disabled>Select package</option>{packages.filter((pkg)=>!pkg.archived).map((pkg)=><option key={pkg.id} value={pkg.id}>{pkg.name} · {formatINR(Number(pkg.price)-Number(pkg.discount))}</option>)}</select></FormField>
        <FormField label="Amount paid (INR)" htmlFor="conversion-paid" hint="Enter zero if the member has not paid yet."><input name="amountPaid" id="conversion-paid" type="number" min="0" step="0.01" required defaultValue="0"/></FormField>
        <FormField label="Last paid date" htmlFor="conversion-paid-date" hint="Leave empty if no payment has been made."><input name="lastPaidAt" id="conversion-paid-date" type="date"/></FormField>
        <FormField label="Payment method" htmlFor="conversion-method"><select name="method" id="conversion-method"><option value="UPI">UPI</option><option value="CASH">Cash</option></select></FormField>
        <div className="modal-actions"><button type="button" className="secondary" onClick={()=>setSelected(null)}>Cancel</button><button type="submit" className="primary">Confirm conversion</button></div>
      </form>}
    </Modal>
  </>;
}

function Packages() {
  const [packages, setPackages] = useState<any[]>([]);
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [archiveId, setArchiveId] = useState<string | null>(null);
  const debouncedQuery = useDebouncedValue(query);
  const reload = () => api<any[]>("/packages").then(setPackages).catch(() => undefined);
  useEffect(() => { reload(); }, []);
  async function createPackage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name"));
    const durationDays = Number(form.get("durationDays"));
    const price = Number(form.get("price"));
    const discount = Number(form.get("discount") ?? 0);
    await api("/packages", { method: "POST", body: JSON.stringify({ name, durationDays, price, discount }) });
    setCreateOpen(false);
    reload();
  }
  async function archive(id: string) {
    await api(`/packages/${id}`, { method: "DELETE" });
    setArchiveId(null);
    reload();
  }
  const visible = packages.filter((p) => `${p.name}`.toLowerCase().includes(debouncedQuery.toLowerCase()) && !p.archived);
  return <><div className="table-toolbar"><div className="table-filter-actions"><div className="table-search"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search packages"/></div><ClearFiltersButton onClick={()=>setQuery("")} disabled={!query}/></div><button className="primary" onClick={() => setCreateOpen(true)}>Add package</button></div><div className="package-grid">{visible.map((p) => <div className="card package-card" key={p.id}><div className="package-icon"><Package size={20}/></div><h3>{p.name}</h3><p>{p.durationDays} days</p><strong>{formatINR(Number(p.price))}</strong><span>Discount {formatINR(Number(p.discount))}</span><button className="secondary" onClick={() => setArchiveId(p.id)}>Archive</button></div>)}</div>
    <Modal open={createOpen} title="Add package" description="Set the duration and price used for billing." onClose={() => setCreateOpen(false)}>
      <form onSubmit={createPackage}>
        <FormField label="Package name" htmlFor="package-name" hint="Example: Premium 12M"><input id="package-name" name="name" required placeholder="Premium 12M" /></FormField>
        <FormField label="Duration (days)" htmlFor="package-duration" hint="The package end date is calculated from this value."><input id="package-duration" name="durationDays" type="number" min="1" required defaultValue="30" /></FormField>
        <div className="form-grid">
          <FormField label="Price (INR)" htmlFor="package-price"><input id="package-price" name="price" type="number" min="0" step="0.01" required defaultValue="3000" /></FormField>
          <FormField label="Discount (INR)" htmlFor="package-discount" hint="Optional."><input id="package-discount" name="discount" type="number" min="0" step="0.01" defaultValue="0" /></FormField>
        </div>
        <div className="modal-actions"><button type="button" className="secondary" onClick={() => setCreateOpen(false)}>Cancel</button><button className="primary" type="submit">Create package</button></div>
      </form>
    </Modal>
    <ConfirmDialog open={Boolean(archiveId)} title="Archive package" description="This package will no longer appear as available." confirmLabel="Archive package" onCancel={() => setArchiveId(null)} onConfirm={() => archiveId && archive(archiveId)} />
  </>;
}

function Billing() {
  const [data, setData] = useState<any>({ invoices: [] });
  const [query, setQuery] = useState("");
  const [paymentInvoice, setPaymentInvoice] = useState<any>(null);
  const debouncedQuery = useDebouncedValue(query);
  const reload = () => api<any>("/billing").then(setData).catch(() => undefined);
  useEffect(() => { reload(); }, []);
  async function recordPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await api("/payments", { method: "POST", body: JSON.stringify({ invoiceId: paymentInvoice.id, amount: Number(form.get("amount")), method: form.get("method") }) });
    setPaymentInvoice(null);
    reload();
  }
  const visible = data.invoices.filter((invoice: any) => `${invoice.student?.name} ${invoice.status}`.toLowerCase().includes(debouncedQuery.toLowerCase()));
  return <><div className="card table-card"><div className="card-head"><div><h3>Invoices</h3><p>Payment status and balances</p></div><div className="table-filter-actions"><div className="table-search"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search student or status"/></div><ClearFiltersButton onClick={()=>setQuery("")} disabled={!query}/></div></div><div className="table-wrap"><table><thead><tr><th>Student</th><th>Amount</th><th>Paid</th><th>Balance</th><th>Due date</th><th>Status</th><th/></tr></thead><tbody>{visible.map((invoice: any) => { const paid = invoice.payments.reduce((sum: number, p: any) => sum + Number(p.amount), 0); const balance = Math.max(0, Number(invoice.amount) - paid); return <tr key={invoice.id}><td><strong>{invoice.student.name}</strong></td><td>{formatINR(Number(invoice.amount))}</td><td>{formatINR(paid)}</td><td><strong className="due">{formatINR(balance)}</strong></td><td>{new Date(invoice.dueDate).toLocaleDateString("en-IN")}</td><td><span className={`badge ${invoice.status.toLowerCase()}`}>{invoice.status}</span></td><td>{balance > 0 && <button className="secondary" onClick={() => setPaymentInvoice({ ...invoice, balance })}>Pay</button>}</td></tr>; })}</tbody></table></div></div>
    <Modal open={Boolean(paymentInvoice)} title="Record payment" description={paymentInvoice ? `Student: ${paymentInvoice.student.name}` : undefined} onClose={() => setPaymentInvoice(null)}>
      {paymentInvoice && <form onSubmit={recordPayment}>
        <FormField label="Payment amount (INR)" htmlFor="payment-amount" hint={`Outstanding balance: ${formatINR(paymentInvoice.balance)}`}><input id="payment-amount" name="amount" type="number" min="1" max={paymentInvoice.balance} step="0.01" required defaultValue={paymentInvoice.balance} /></FormField>
        <FormField label="Payment method" htmlFor="payment-method"><select id="payment-method" name="method" required><option value="UPI">UPI</option><option value="CASH">Cash</option></select></FormField>
        <div className="modal-actions"><button type="button" className="secondary" onClick={() => setPaymentInvoice(null)}>Cancel</button><button type="submit" className="primary">Record payment</button></div>
      </form>}
    </Modal>
  </>;
}

function Earnings() {
  const [data, setData] = useState<any>(null);
  useEffect(() => { api<any>("/dashboard").then(setData).catch(() => undefined); }, []);
  return <SimpleStat title="Monthly earnings" primary={formatINR(data?.monthlyIncome ?? 0)} items={[["Payments received",formatINR(data?.monthlyIncome ?? 0)],["Outstanding balances",formatINR((data?.monthlyEstimate ?? 0)-(data?.monthlyIncome ?? 0))],["Estimated monthly total",formatINR(data?.monthlyEstimate ?? 0)]]} />;
}
function Expenses() {
  const [rows,setRows]=useState<any[]>([]);
  const [query,setQuery]=useState("");
  const [createOpen,setCreateOpen]=useState(false);
  const [deleteId,setDeleteId]=useState<string|null>(null);
  const debouncedQuery=useDebouncedValue(query);
  const reload=()=>api<any[]>("/expenses").then(setRows).catch(()=>undefined);
  useEffect(()=>{reload()},[]);
  async function createExpense(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    await api("/expenses",{method:"POST",body:JSON.stringify({category:String(form.get("category")),amount:Number(form.get("amount")),spentOn:String(form.get("spentOn")),recurring:form.get("recurring")==="on"})});
    setCreateOpen(false);
    reload();
  }
  async function remove(id:string){await api(`/expenses/${id}`,{method:"DELETE"});setDeleteId(null);reload();}
  const visible=rows.filter(row=>`${row.category}`.toLowerCase().includes(debouncedQuery.toLowerCase()));
  return <><div className="card table-card"><div className="card-head"><div><h3>Expenses</h3><p>Monthly operating costs</p></div><div><div className="table-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search category"/></div><ClearFiltersButton onClick={()=>setQuery("")} disabled={!query}/><button className="primary" onClick={()=>setCreateOpen(true)}>Add expense</button></div></div><div className="table-wrap"><table><thead><tr><th>Category</th><th>Amount</th><th>Date</th><th>Recurring</th><th/></tr></thead><tbody>{visible.map(row=><tr key={row.id}><td><strong>{row.category}</strong></td><td>{formatINR(Number(row.amount))}</td><td>{new Date(row.spentOn).toLocaleDateString("en-IN")}</td><td>{row.recurring?"Yes":"No"}</td><td><button type="button" className="danger table-action" onClick={()=>setDeleteId(row.id)}>Delete</button></td></tr>)}</tbody></table></div></div>
    <Modal open={createOpen} title="Add expense" description="Record an operating cost for this gym." onClose={()=>setCreateOpen(false)}>
      <form onSubmit={createExpense}>
        <FormField label="Category" htmlFor="expense-category"><select id="expense-category" name="category" required><option value="">Select category</option><option>Rent</option><option>Salaries</option><option>Electricity</option><option>Maintenance</option><option>Other</option></select></FormField>
        <div className="form-grid"><FormField label="Amount (INR)" htmlFor="expense-amount"><input id="expense-amount" name="amount" type="number" min="1" step="0.01" required /></FormField><FormField label="Expense date" htmlFor="expense-date"><input id="expense-date" name="spentOn" type="date" required defaultValue={new Date().toISOString().slice(0,10)} /></FormField></div>
        <label className="checkbox-field"><input name="recurring" type="checkbox" /> Mark as recurring</label>
        <div className="modal-actions"><button type="button" className="secondary" onClick={()=>setCreateOpen(false)}>Cancel</button><button type="submit" className="primary">Save expense</button></div>
      </form>
    </Modal>
    <ConfirmDialog open={Boolean(deleteId)} title="Delete expense" description="This expense entry will be permanently removed." confirmLabel="Delete expense" onCancel={()=>setDeleteId(null)} onConfirm={()=>deleteId&&remove(deleteId)} />
  </>;
}
function SimpleStat({title, primary, items}:{title:string;primary:string;items:string[][]}) { return <div className="simple-grid"><div className="card large-stat"><p>{title}</p><h2>{primary}</h2><span>This month</span></div><div className="card"><div className="card-head"><h3>Breakdown</h3></div>{items.map(([name,value]) => <div className="breakdown" key={name}><span>{name}</span><strong>{value}</strong></div>)}</div></div>; }

function Equipment() {
  const [rows,setRows]=useState<any[]>([]);
  const [query,setQuery]=useState("");
  const [createOpen,setCreateOpen]=useState(false);
  const [deleteId,setDeleteId]=useState<string|null>(null);
  const debouncedQuery=useDebouncedValue(query);
  const reload=()=>api<any[]>("/equipment").then(setRows).catch(()=>undefined);
  useEffect(()=>{reload()},[]);
  async function add(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    await api("/equipment",{method:"POST",body:JSON.stringify({name:String(form.get("name")),category:String(form.get("category")),quantity:Number(form.get("quantity")),cost:Number(form.get("cost")),purchasedOn:String(form.get("purchasedOn")),condition:String(form.get("condition"))})});
    setCreateOpen(false);
    reload();
  }
  async function remove(id:string){await api(`/equipment/${id}`,{method:"DELETE"});setDeleteId(null);reload();}
  const visible=rows.filter(row=>`${row.name} ${row.category} ${row.condition}`.toLowerCase().includes(debouncedQuery.toLowerCase()));
  return <><div className="card table-card"><div className="card-head"><div><h3>Equipment</h3><p>Inventory and service schedule</p></div><div><div className="table-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search equipment"/></div><ClearFiltersButton onClick={()=>setQuery("")} disabled={!query}/><button className="primary" onClick={()=>setCreateOpen(true)}>Add equipment</button></div></div><div className="table-wrap"><table><thead><tr><th>Name</th><th>Category</th><th>Quantity</th><th>Money spent</th><th>Purchase date</th><th>Condition</th><th/></tr></thead><tbody>{visible.map(row=><tr key={row.id}><td><strong>{row.name}</strong></td><td>{row.category}</td><td>{row.quantity}</td><td>{formatINR(Number(row.cost))}</td><td>{new Date(row.purchasedOn).toLocaleDateString("en-IN")}</td><td>{row.condition}</td><td><button type="button" className="danger table-action" onClick={()=>setDeleteId(row.id)}>Delete</button></td></tr>)}</tbody></table></div></div>
    <Modal open={createOpen} title="Add equipment" description="Record inventory and purchase details." onClose={()=>setCreateOpen(false)}>
      <form onSubmit={add}>
        <FormField label="Equipment name" htmlFor="equipment-name" hint="Use the model or display name."><input id="equipment-name" name="name" required placeholder="Treadmill Pro" /></FormField>
        <div className="form-grid"><FormField label="Category" htmlFor="equipment-category"><select id="equipment-category" name="category" required><option>Cardio</option><option>Strength</option><option>Accessories</option><option>Other</option></select></FormField><FormField label="Quantity" htmlFor="equipment-quantity"><input id="equipment-quantity" name="quantity" type="number" min="1" required defaultValue="1" /></FormField></div>
        <div className="form-grid"><FormField label="Purchase cost (INR)" htmlFor="equipment-cost"><input id="equipment-cost" name="cost" type="number" min="0" step="0.01" required /></FormField><FormField label="Purchased on" htmlFor="equipment-purchased"><input id="equipment-purchased" name="purchasedOn" type="date" required defaultValue={new Date().toISOString().slice(0,10)} /></FormField></div>
        <FormField label="Condition" htmlFor="equipment-condition"><select id="equipment-condition" name="condition" required><option>Good</option><option>Needs service</option><option>Damaged</option></select></FormField>
        <div className="modal-actions"><button type="button" className="secondary" onClick={()=>setCreateOpen(false)}>Cancel</button><button type="submit" className="primary">Save equipment</button></div>
      </form>
    </Modal>
    <ConfirmDialog open={Boolean(deleteId)} title="Delete equipment" description="This equipment record will be permanently removed." confirmLabel="Delete equipment" onCancel={()=>setDeleteId(null)} onConfirm={()=>deleteId&&remove(deleteId)} />
  </>;
}

function Reports() {
  const [preset, setPreset] = useState("3months");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [report, setReport] = useState<any>(null);
  const [error, setError] = useState("");
  const [now] = useState(() => new Date());
  const dateRange = useMemo(() => {
    if (preset === "custom") return { startDate: customStart, endDate: customEnd };
    const months = preset === "3months" ? 3 : preset === "6months" ? 6 : 12;
    return {
      startDate: new Date(now.getFullYear(), now.getMonth() - months + 1, 1).toISOString().slice(0, 10),
      endDate: now.toISOString().slice(0, 10),
    };
  }, [preset, customStart, customEnd, now]);
  const rangeReady = Boolean(dateRange.startDate && dateRange.endDate);
  useEffect(() => {
    if (!rangeReady) return;
    const params = new URLSearchParams(dateRange);
    api<any>(`/reports/monthly?${params}`).then((data) => { setReport(data); setError(""); }).catch((reason) => setError(reason.message));
  }, [dateRange, rangeReady]);
  async function download(){
    if (!rangeReady || dateRange.startDate > dateRange.endDate) {
      setError("Choose a valid date range.");
      return;
    }
    const params=new URLSearchParams(dateRange);
    const response=await fetch(`${API_URL}/reports/monthly.xlsx?${params}`,{headers:{"x-tenant-id":TENANT_ID}});
    if(!response.ok){setError("The report could not be downloaded.");return;}
    const blob=await response.blob();
    const url=URL.createObjectURL(blob);
    const link=document.createElement("a");
    link.href=url;link.download="monthly-billing-report.xlsx";link.click();
    URL.revokeObjectURL(url);
  }
  return <div className="report-page">
    <div className="card report-card"><div className="report-icon"><BarChart3 size={26}/></div><h2>Billing report</h2><p>Review and download your billing, collection, and expense summary.</p>
      <div className="report-controls"><FormField label="Report period" htmlFor="report-preset"><select id="report-preset" value={preset} onChange={(event)=>setPreset(event.target.value)}><option value="3months">Last 3 months</option><option value="6months">Last 6 months</option><option value="year">1 year</option><option value="custom">Custom date range</option></select></FormField>
        {preset==="custom"&&<div className="form-grid"><FormField label="Start date" htmlFor="report-start"><input type="date" id="report-start" value={customStart} onChange={(event)=>setCustomStart(event.target.value)} required/></FormField><FormField label="End date" htmlFor="report-end"><input type="date" id="report-end" value={customEnd} onChange={(event)=>setCustomEnd(event.target.value)} required/></FormField></div>}
      </div>
      {error&&<p className="field-error" role="alert">{error}</p>}
      {report&&<div className="report-summary">{Object.entries(report.summary).map(([label,value])=><div key={label}><span>{label}</span><strong>{typeof value==="number"&&["billed","collected","outstanding","overdue","expenses","profit"].includes(label)?formatINR(value):String(value)}</strong></div>)}</div>}
      <button className="primary" onClick={download} disabled={!rangeReady}>Download Excel report</button>
    </div>
  </div>;
}

function GymSettings() {
  const [tenant,setTenant]=useState<any>(null);
  const [editOpen,setEditOpen]=useState(false);
  const [logoError,setLogoError]=useState("");
  const [savingLogo,setSavingLogo]=useState(false);
  useEffect(()=>{api<any>("/tenants/current").then(setTenant).catch(()=>undefined)},[]);
  async function uploadLogo(file: File | undefined) {
    setLogoError("");
    if (!file) return;
    if (!["image/png","image/jpeg"].includes(file.type)) {
      setLogoError("Choose a PNG, JPG, or JPEG image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError("Logo must be 2 MB or smaller.");
      return;
    }
    const dataUrl = await new Promise<string>((resolve,reject) => {
      const reader = new FileReader();
      reader.onload=()=>typeof reader.result==="string"?resolve(reader.result):reject(new Error("Could not read the selected image."));
      reader.onerror=()=>reject(new Error("Could not read the selected image."));
      reader.readAsDataURL(file);
    });
    setSavingLogo(true);
    try {
      const updated=await api<any>("/tenants/current",{method:"PATCH",body:JSON.stringify({logo:dataUrl})});
      setTenant(updated);
      window.dispatchEvent(new CustomEvent("tenant-updated",{detail:updated}));
    } catch (reason) {
      setLogoError(reason instanceof Error?reason.message:"Logo upload failed.");
    } finally {
      setSavingLogo(false);
    }
  }
  async function removeLogo() {
    const updated=await api<any>("/tenants/current",{method:"PATCH",body:JSON.stringify({logo:null})});
    setTenant(updated);
    window.dispatchEvent(new CustomEvent("tenant-updated",{detail:updated}));
  }
  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const updated=await api<any>("/tenants/current",{method:"PATCH",body:JSON.stringify({name:String(form.get("name")),timezone:String(form.get("timezone"))})});
    setTenant(updated);
    window.dispatchEvent(new CustomEvent("tenant-updated",{detail:updated}));
    setEditOpen(false);
  }
  return <><div className="card settings-card"><h3>Gym settings</h3><div className="settings-row"><div><strong>Gym name</strong><span>{tenant?.name??"Loading..."}</span></div><button className="secondary" onClick={()=>setEditOpen(true)}>Edit</button></div><div className="settings-row"><div><strong>Timezone</strong><span>{tenant?.timezone??"Asia/Kolkata"}</span></div><button className="secondary" onClick={()=>setEditOpen(true)}>Edit</button></div>
    <div className="settings-row logo-settings"><div><strong>Gym logo</strong><span>PNG, JPG, or JPEG · 2 MB maximum</span></div><div className="logo-controls"><Image src={tenant?.logo??"/gym-placeholder.svg"} alt="Gym logo preview" width={52} height={52} unoptimized/><label className="secondary upload-button">{savingLogo?"Uploading...":"Choose image"}<input type="file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" disabled={savingLogo} onChange={(event)=>uploadLogo(event.target.files?.[0])}/></label>{tenant?.logo&&<button className="icon-button" onClick={removeLogo}>Remove</button>}</div></div>
    {logoError&&<p className="field-error" role="alert">{logoError}</p>}
  </div>
    <Modal open={editOpen} title="Edit gym settings" description="These details appear across reports and records." onClose={()=>setEditOpen(false)}>
      <form onSubmit={save}>
        <FormField label="Gym name" htmlFor="gym-name"><input id="gym-name" name="name" required defaultValue={tenant?.name??""} /></FormField>
        <FormField label="Timezone" htmlFor="gym-timezone" hint="Use an IANA timezone identifier."><select id="gym-timezone" name="timezone" defaultValue={tenant?.timezone??"Asia/Kolkata"}><option value="Asia/Kolkata">Asia/Kolkata</option><option value="UTC">UTC</option></select></FormField>
        <div className="modal-actions"><button type="button" className="secondary" onClick={()=>setEditOpen(false)}>Cancel</button><button type="submit" className="primary">Save settings</button></div>
      </form>
    </Modal>
  </>;
}

function UpcomingBills({ bills, onViewAll }: { bills: any[]; onViewAll: () => void }) {
  return <div className="card list-card"><div className="card-head"><div><h3>Upcoming bills</h3><p>Next 30 days</p></div><button onClick={onViewAll}>View all</button></div>{bills.length ? bills.slice(0,4).map((bill)=><BillRow key={`${bill.studentId}-${bill.dueDate}`} name={bill.name} amount={formatINR(bill.balance)} date={new Date(bill.dueDate).toLocaleDateString("en-IN")}/>) : <p className="empty-note">No bills due in the next 30 days.</p>}</div>;
}
function Overdue({ bills, onViewAll }: { bills: any[]; onViewAll: () => void }) {
  return <div className="card list-card"><div className="card-head"><div><h3>Overdue</h3><p>Subscription ended more than one day ago</p></div><button onClick={onViewAll}>View all</button></div>{bills.length ? bills.slice(0,4).map((bill)=><BillRow key={`${bill.studentId}-${bill.dueDate}`} name={bill.name} amount={formatINR(bill.balance)} date={`${bill.daysOverdue} days overdue`}/>) : <p className="empty-note">No overdue balances.</p>}</div>;
}
function BillRow({name,amount,date}:{name:string;amount:string;date:string}) { return <div className="bill-row"><div className="student-avatar">{name.split(" ").map(n=>n[0]).join("")}</div><div><strong>{name}</strong><span>{date}</span></div><strong>{amount}</strong></div>; }
