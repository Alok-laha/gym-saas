"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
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

const chartData = [
  { month: "Sep", income: 52000, expense: 29000 },
  { month: "Oct", income: 61000, expense: 31000 },
  { month: "Nov", income: 58000, expense: 28000 },
  { month: "Dec", income: 75000, expense: 25000 },
];

const initialStudents = [
  { id: "1", name: "Aarav Sharma", phone: "9876543210", package: "Premium 12M", status: "Active", due: 0, joined: "02 Dec 2026" },
  { id: "2", name: "Ananya Verma", phone: "9876501234", package: "Standard 6M", status: "Active", due: 3500, joined: "18 Nov 2026" },
  { id: "3", name: "Kabir Singh", phone: "9876512345", package: "Basic 3M", status: "Inactive", due: 1200, joined: "10 Aug 2026" },
  { id: "4", name: "Riya Patel", phone: "9876523456", package: "—", status: "Lead", due: 0, joined: "—" },
];

const formatINR = (value: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

export default function Home() {
  const [section, setSection] = useState<Section>(() => {
    if (typeof window === "undefined") return "Dashboard";
    return slugSection[window.location.pathname.replace("/", "")] ?? "Dashboard";
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [students, setStudents] = useState(initialStudents);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query);

  useEffect(() => {
    const onPopState = () => setSection(slugSection[window.location.pathname.replace("/", "")] ?? "Dashboard");
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function navigate(next: Section) {
    setSection(next);
    const path = `/${sectionSlug[next]}`;
    if (window.location.pathname !== path) window.history.pushState({}, "", path);
  }

  useEffect(() => {
    api<Array<{ id: string; name: string; phone: string; status: string; joinedOn: string | null; enrollments: Array<{ package: { name: string } }> }>>("/students")
      .then((rows) => setStudents(rows.map((row) => ({
        id: row.id,
        name: row.name,
        phone: row.phone,
        package: row.enrollments?.[0]?.package?.name ?? "—",
        status: row.status[0] + row.status.slice(1).toLowerCase(),
        due: 0,
        joined: row.joinedOn ? new Date(row.joinedOn).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—",
      }))))
      .catch(() => undefined);
  }, []);

  const filteredStudents = useMemo(
    () => students.filter((student) => `${student.name} ${student.phone}`.toLowerCase().includes(debouncedQuery.toLowerCase())),
    [students, debouncedQuery],
  );

  async function addStudent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await api("/students", {
      method: "POST",
      body: JSON.stringify({ name: String(form.get("name")), phone: String(form.get("phone")), status: section === "Future leads" ? "LEAD" : "ACTIVE" }),
    });
    const rows = await api<Array<{ id: string; name: string; phone: string; status: string; joinedOn: string | null; enrollments: Array<{ package: { name: string } }> }>>("/students");
    setStudents(rows.map((row) => ({
      id: row.id,
      name: row.name, phone: row.phone,
      package: row.enrollments?.[0]?.package?.name ?? "—",
      status: row.status[0] + row.status.slice(1).toLowerCase(),
      due: 0,
      joined: row.joinedOn ? new Date(row.joinedOn).toLocaleDateString("en-IN") : "—",
    })));
    setModalOpen(false);
  }

  return (
    <main className="min-h-screen bg-[#f3f4f6] text-[#1f2937]">
      {menuOpen && <button className="overlay" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><Dumbbell size={20} /></div>
          <div><strong>IronCore</strong><span>Gym Management</span></div>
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
          <div className="search"><Search size={17} /><input aria-label="Search" value={query} onChange={(event) => { setQuery(event.target.value); navigate("Students"); }} placeholder="Search students, leads, invoices..." /></div>
          <button className="notification" aria-label="Notifications"><Bell size={19} /><span /></button>
        </header>

        <div className="page">
          <div className="page-heading">
            <div><p>Wednesday, 23 December</p><h1>{section}</h1></div>
            {["Dashboard", "Students", "Future leads"].includes(section) && (
              <button className="primary" onClick={() => setModalOpen(true)}><UserPlus size={17} /> Add {section === "Future leads" ? "lead" : "student"}</button>
            )}
          </div>

          {section === "Dashboard" && <Dashboard />}
          {section === "Students" && <Students students={filteredStudents} query={query} setQuery={setQuery} />}
          {section === "Future leads" && <Leads students={students.filter((student) => student.status === "Lead")} />}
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
          <div className="modal-actions"><button type="button" className="secondary" onClick={() => setModalOpen(false)}>Cancel</button><button className="primary" type="submit">Save record</button></div>
        </form>
      </Modal>
    </main>
  );
}

function Dashboard() {
  const [dashboard, setDashboard] = useState<any>(null);
  useEffect(() => {
    api<any>("/dashboard").then(setDashboard).catch(() => undefined);
  }, []);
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
          <div className="card-head"><div><h3>Income vs expenses</h3><p>Last 4 months</p></div><button className="period">This year <ChevronDown size={14} /></button></div>
          <div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData}><defs><linearGradient id="income" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#f97316" stopOpacity={0.25}/><stop offset="95%" stopColor="#f97316" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0f3"/><XAxis dataKey="month" axisLine={false} tickLine={false}/><YAxis axisLine={false} tickLine={false} tickFormatter={(v) => `${v/1000}k`}/><Tooltip formatter={(v) => formatINR(Number(v))}/><Area type="monotone" dataKey="income" stroke="#f97316" strokeWidth={3} fill="url(#income)"/><Area type="monotone" dataKey="expense" stroke="#6b7280" strokeWidth={2} fill="transparent"/></AreaChart></ResponsiveContainer></div>
        </div>
        <div className="card status-card">
          <div className="card-head"><div><h3>Student status</h3><p>Current overview</p></div></div>
          <div className="status-ring"><div><strong>148</strong><span>Active</span></div></div>
          <div className="status-list"><div><i className="dot orange-dot"/>Active<strong>148</strong></div><div><i className="dot gray-dot"/>Inactive<strong>32</strong></div><div><i className="dot purple-dot"/>Leads<strong>24</strong></div></div>
        </div>
      </div>
      <div className="dashboard-grid lower">
        <UpcomingBills />
        <Overdue />
      </div>
    </>
  );
}

function Students({ students, query, setQuery }: { students: typeof initialStudents; query: string; setQuery: (value: string) => void }) {
  const [status, setStatus] = useState("All");
  const visible = students.filter((student) => status === "All" || student.status === status);
  return <div className="card table-card"><div className="table-toolbar"><div className="table-search"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or phone"/></div><select className="filter-select" value={status} onChange={(e) => setStatus(e.target.value)}><option>All</option><option>Active</option><option>Inactive</option><option>Lead</option></select></div><StudentTable students={visible}/></div>;
}

function StudentTable({ students }: { students: typeof initialStudents }) {
  const [deleteId, setDeleteId] = useState<string | null>(null);
  async function removeStudent(id: string) {
    await api(`/students/${id}`, { method: "DELETE" });
    setDeleteId(null);
    window.location.reload();
  }
  return <><div className="table-wrap"><table><thead><tr><th>Student</th><th>Package</th><th>Status</th><th>Due amount</th><th>Joined</th><th/></tr></thead><tbody>{students.map((student) => <tr key={student.id}><td><div className="student"><div className="student-avatar">{student.name.split(" ").map((n) => n[0]).join("")}</div><div><strong>{student.name}</strong><span>{student.phone}</span></div></div></td><td>{student.package}</td><td><span className={`badge ${student.status.toLowerCase()}`}>{student.status}</span></td><td>{student.due ? <strong className="due">{formatINR(student.due)}</strong> : "—"}</td><td>{student.joined}</td><td><button className="icon-button" aria-label={`Delete ${student.name}`} onClick={() => setDeleteId(student.id)}>Delete</button></td></tr>)}</tbody></table></div><ConfirmDialog open={Boolean(deleteId)} title="Delete student" description="This removes the student record from this gym. This action cannot be undone." confirmLabel="Delete student" onCancel={() => setDeleteId(null)} onConfirm={() => deleteId && removeStudent(deleteId)} /></>;
}

function Leads({ students }: { students: typeof initialStudents }) {
  async function convert(id: string) {
    await api(`/students/${id}/convert`, { method: "POST" });
    window.location.reload();
  }
  return <div className="card table-card"><div className="card-head"><div><h3>Future leads</h3><p>Potential students</p></div></div><div className="table-wrap"><table><thead><tr><th>Lead</th><th>Phone</th><th>Status</th><th/></tr></thead><tbody>{students.map((student) => <tr key={student.id}><td><strong>{student.name}</strong></td><td>{student.phone}</td><td><span className="badge lead">Lead</span></td><td><button className="secondary" onClick={() => convert(student.id)}>Convert</button></td></tr>)}</tbody></table></div></div>;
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
  return <><div className="table-toolbar"><div className="table-search"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search packages"/></div><button className="primary" onClick={() => setCreateOpen(true)}>Add package</button></div><div className="package-grid">{visible.map((p) => <div className="card package-card" key={p.id}><div className="package-icon"><Package size={20}/></div><h3>{p.name}</h3><p>{p.durationDays} days</p><strong>{formatINR(Number(p.price))}</strong><span>Discount {formatINR(Number(p.discount))}</span><button className="secondary" onClick={() => setArchiveId(p.id)}>Archive</button></div>)}</div>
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
  return <><div className="card table-card"><div className="card-head"><div><h3>Invoices</h3><p>Payment status and balances</p></div><div className="table-search"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search student or status"/></div></div><div className="table-wrap"><table><thead><tr><th>Student</th><th>Amount</th><th>Paid</th><th>Balance</th><th>Due date</th><th>Status</th><th/></tr></thead><tbody>{visible.map((invoice: any) => { const paid = invoice.payments.reduce((sum: number, p: any) => sum + Number(p.amount), 0); const balance = Math.max(0, Number(invoice.amount) - paid); return <tr key={invoice.id}><td><strong>{invoice.student.name}</strong></td><td>{formatINR(Number(invoice.amount))}</td><td>{formatINR(paid)}</td><td><strong className="due">{formatINR(balance)}</strong></td><td>{new Date(invoice.dueDate).toLocaleDateString("en-IN")}</td><td><span className={`badge ${invoice.status.toLowerCase()}`}>{invoice.status}</span></td><td>{balance > 0 && <button className="secondary" onClick={() => setPaymentInvoice({ ...invoice, balance })}>Pay</button>}</td></tr>; })}</tbody></table></div></div>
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
  return <><div className="card table-card"><div className="card-head"><div><h3>Expenses</h3><p>Monthly operating costs</p></div><div><div className="table-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search category"/></div><button className="primary" onClick={()=>setCreateOpen(true)}>Add expense</button></div></div><div className="table-wrap"><table><thead><tr><th>Category</th><th>Amount</th><th>Date</th><th>Recurring</th><th/></tr></thead><tbody>{visible.map(row=><tr key={row.id}><td><strong>{row.category}</strong></td><td>{formatINR(Number(row.amount))}</td><td>{new Date(row.spentOn).toLocaleDateString("en-IN")}</td><td>{row.recurring?"Yes":"No"}</td><td><button className="icon-button" onClick={()=>setDeleteId(row.id)}>Delete</button></td></tr>)}</tbody></table></div></div>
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
  return <><div className="card table-card"><div className="card-head"><div><h3>Equipment</h3><p>Inventory and service schedule</p></div><div><div className="table-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search equipment"/></div><button className="primary" onClick={()=>setCreateOpen(true)}>Add equipment</button></div></div><div className="table-wrap"><table><thead><tr><th>Name</th><th>Category</th><th>Quantity</th><th>Condition</th><th/></tr></thead><tbody>{visible.map(row=><tr key={row.id}><td><strong>{row.name}</strong></td><td>{row.category}</td><td>{row.quantity}</td><td>{row.condition}</td><td><button className="icon-button" onClick={()=>setDeleteId(row.id)}>Delete</button></td></tr>)}</tbody></table></div></div>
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
  async function download(){
    const now=new Date();
    const month=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`;
    const response=await fetch(`${API_URL}/reports/monthly.xlsx?month=${month}`,{headers:{"x-tenant-id":TENANT_ID}});
    if(!response.ok)return;
    const blob=await response.blob();
    const url=URL.createObjectURL(blob);
    const link=document.createElement("a");
    link.href=url;link.download="monthly-billing-report.xlsx";link.click();
    URL.revokeObjectURL(url);
  }
  return <div className="card report-card"><div className="report-icon"><BarChart3 size={26}/></div><h2>Monthly billing report</h2><p>Download Summary, Invoices and Payments sheets as Excel.</p><button className="primary" onClick={download}>Download .xlsx</button></div>;
}

function GymSettings() {
  const [tenant,setTenant]=useState<any>(null);
  const [editOpen,setEditOpen]=useState(false);
  useEffect(()=>{api<any>("/tenants/current").then(setTenant).catch(()=>undefined)},[]);
  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const updated=await api<any>("/tenants/current",{method:"PATCH",body:JSON.stringify({name:String(form.get("name")),timezone:String(form.get("timezone"))})});
    setTenant(updated);
    setEditOpen(false);
  }
  return <><div className="card settings-card"><h3>Gym settings</h3><div className="settings-row"><div><strong>Gym name</strong><span>{tenant?.name??"Loading..."}</span></div><button className="secondary" onClick={()=>setEditOpen(true)}>Edit</button></div><div className="settings-row"><div><strong>Timezone</strong><span>{tenant?.timezone??"Asia/Kolkata"}</span></div><button className="secondary" onClick={()=>setEditOpen(true)}>Edit</button></div></div>
    <Modal open={editOpen} title="Edit gym settings" description="These details appear across reports and records." onClose={()=>setEditOpen(false)}>
      <form onSubmit={save}>
        <FormField label="Gym name" htmlFor="gym-name"><input id="gym-name" name="name" required defaultValue={tenant?.name??""} /></FormField>
        <FormField label="Timezone" htmlFor="gym-timezone" hint="Use an IANA timezone identifier."><select id="gym-timezone" name="timezone" defaultValue={tenant?.timezone??"Asia/Kolkata"}><option value="Asia/Kolkata">Asia/Kolkata</option><option value="UTC">UTC</option></select></FormField>
        <div className="modal-actions"><button type="button" className="secondary" onClick={()=>setEditOpen(false)}>Cancel</button><button type="submit" className="primary">Save settings</button></div>
      </form>
    </Modal>
  </>;
}

function UpcomingBills() { return <div className="card list-card"><div className="card-head"><div><h3>Upcoming bills</h3><p>Next 30 days</p></div><button>View all</button></div><BillRow name="Ananya Verma" amount="₹3,500" date="28 Dec"/><BillRow name="Vikram Rao" amount="₹5,000" date="30 Dec"/></div>; }
function Overdue() { return <div className="card list-card"><div className="card-head"><div><h3>Overdue</h3><p>Needs attention</p></div><button>View all</button></div><BillRow name="Kabir Singh" amount="₹1,200" date="38 days"/><BillRow name="Meera Joshi" amount="₹2,400" date="12 days"/></div>; }
function BillRow({name,amount,date}:{name:string;amount:string;date:string}) { return <div className="bill-row"><div className="student-avatar">{name.split(" ").map(n=>n[0]).join("")}</div><div><strong>{name}</strong><span>{date}</span></div><strong>{amount}</strong><button className="icon-button">•••</button></div>; }
