---
document: initial-project-plan
project: Gym SaaS (working name)
type: multi-tenant SaaS web application
status: planning (no code written yet)
version: 0.1
date: 2026-12-23
---

# Gym SaaS: Initial Project Plan

## 0. Instructions for AI agents

- This is the initial plan and the starting source of truth. Ask before changing the stack, tenancy model or money rules.
- MUST = required. ASSUMPTION = not yet confirmed by the owner (see section 12).
- Build in the phase order in section 10. Do not start a phase before the previous one meets its exit criterion.
- Refer to features by ID (F01 to F12).

## 1. Product

Each gym (tenant) signs up, manages students, leads and fees, messages students on WhatsApp, and tracks earnings, expenses and equipment.

- ASSUMPTION: India, INR, one branch per gym at launch.
- ASSUMPTION: fees are paid by cash or UPI and recorded by staff.
- Out of scope for now: online payment gateway, student login, multiple branches.
- Priority: lowest possible running cost.

## 2. Roles

| Role | Access |
|---|---|
| `owner` | Everything in their gym, including earnings, expenses, reports, staff accounts |
| `staff` | Students, leads, packages, payments, follow-ups |
| `platform_admin` | Gyms, subscription plans, WhatsApp usage |

## 3. Features

| ID | Feature | Requirements |
|---|---|---|
| F01 | Tenant sign-up and login | Gym name, owner, phone, email; verification; password reset; staff invites; logo and settings |
| F02 | Student management | Profile, photo, contacts, joining date, status, WhatsApp consent; search by name or phone; filter by status, package, due state; sort by name, joining date, due date; pagination; CSV import |
| F03 | Future leads | Inside the student list: name, phone, interest, follow-up date, notes; tap-to-call; one-click convert to student without re-entry |
| F04 | Courses and packages | Name, duration, price, discount, active/archived; assign with start date; renew, freeze, upgrade |
| F05 | WhatsApp follow-ups | Approved templates: welcome, due reminder, overdue, renewal, absence; manual and scheduled; delivery status; follow-up notes |
| F06 | Upcoming bills | Dues in next 7, 15, 30 days, per student and gym-wide; one-click reminder |
| F07 | Overdue | Admin list with amount and days late, buckets 1-7, 8-30, 30+; record payment or remind |
| F08 | Promotions | Christmas, Diwali, New Year, custom; audience selection; offer price and validity; cost preview; schedule; results |
| F09 | Earnings and dashboard | See sections 5 and 6 |
| F10 | Equipment | Name, category, quantity, purchase date, cost, vendor, warranty, condition, service dates |
| F11 | Expenses | Rent, salaries, electricity, maintenance, other; recurring entries; receipt upload |
| F12 | Reports | Owner picks a month and downloads an `.xlsx` billing report |

## 4. Money rules (MUST)

- Assigning or renewing a package creates an invoice with a due date.
- Partial payments are allowed.
- Overdue: due date has passed AND balance > 0.
- Monthly income (earned so far): sum of payments received in the current month.
- Estimated monthly total: income so far + unpaid balances due by month end.
- Expected renewals are shown separately, never inside the estimate.
- Monthly profit: income (collections) minus expenses.

## 5. Status and dashboard definitions

| Term | Definition |
|---|---|
| Lead | May join, never has. Not counted as active or inactive |
| Active student | Has an unexpired package |
| Inactive student | Has joined before, has no current package |
| New student | `joined_on` falls in the current month |

Dashboard cards: monthly income (estimate beneath), profit, new students this month, active students, inactive students, future leads. Below: upcoming bills, overdue list, income vs expenses chart.

## 6. F12 report contents

| Sheet | Columns or values |
|---|---|
| Summary | total billed, collected, outstanding, overdue, expenses, profit |
| Invoices | student, phone, package, amount, due date, paid, balance, status |
| Payments | date, student, amount, method |

## 7. Tech stack

| Layer | Choice |
|---|---|
| Front end | Next.js, React, TypeScript, Tailwind CSS, shadcn/ui |
| Front-end hosting | AWS via SST (CloudFront, Lambda, S3) |
| Back end | Node.js, NestJS, AWS Lambda |
| Database | PostgreSQL, Neon free plan |
| ORM | Prisma or Drizzle (decide in phase 1) |
| Auth | Amazon Cognito |
| Files | Amazon S3 |
| Jobs | EventBridge Scheduler, SQS |
| Messaging | WhatsApp Business Platform (Cloud API). No unofficial bots |
| Excel export | ExcelJS |
| Region | Singapore for database and functions |

Cost and operations constraints:

- No NAT gateways, load balancers, or always-on RDS/EC2.
- Use the AWS Paid plan for production and set a budget alert.
- Neon free limits: 1 GB storage, 100 compute-hours per project per month, sleeps after 5 minutes idle, 6-hour restore history.
- MUST run a nightly database dump to S3.
- Upgrade Neon before paying gyms depend on it.
- WhatsApp India rates from 2026-10-01, before 18% GST and provider fees: marketing ₹0.8631, utility ₹0.115 per message. Enforce a per-gym quota.

## 8. Multi-tenancy and security (MUST)

- One shared database; every business table has `tenant_id`.
- Take `tenant_id` from the verified login token, never from the request body.
- Enable PostgreSQL row-level security. The app role does not own the tables and sets the tenant inside each transaction.
- Automated tests prove one gym cannot read or change another's data.
- Collect minimal student data, record WhatsApp consent, honour opt-outs, plan for India's DPDP Act.

## 9. Data model (starting point)

| Table | Fields |
|---|---|
| `tenants` | name, logo, timezone, plan, status |
| `users` | tenant_id, cognito_id, role |
| `students` | tenant_id, name, phone, photo, status (`lead`, `active`, `inactive`), joined_on (null for leads), interest, follow_up_on, notes, whatsapp_consent |
| `packages` | tenant_id, name, duration_days, price, discount, archived |
| `enrollments` | tenant_id, student_id, package_id, start_date, end_date |
| `invoices` | tenant_id, enrollment_id, amount, due_date, status |
| `payments` | tenant_id, invoice_id, amount, method, paid_on |
| `campaigns` | tenant_id, name, template, audience, scheduled_at |
| `messages` | tenant_id, student_id, campaign_id, type, status, cost |
| `equipment` | tenant_id, name, category, quantity, purchased_on, cost, vendor, warranty_until, condition, service_on |
| `expenses` | tenant_id, category, amount, spent_on, recurring, receipt |

Index `tenant_id` together with columns used for search, filters and due dates.

## 10. Build phases

| Phase | Scope | Exit criterion |
|---|---|---|
| 1 Foundation | Setup, deploy, F01, roles, tenant isolation, theme | Two test gyms cannot see each other |
| 2 Core | F02, F03, F04 | A gym can import and manage students |
| 3 Billing | Invoices, payments, F06, F07, F09 | Dashboard totals match test data |
| 4 Messaging | F05, F08, consent | Reminders send once and show status |
| 5 Operations | F10, F11, profit, F12 | Monthly profit is correct |
| 6 Launch | Backups, monitoring, platform admin, pilot with 2-3 gyms | A restore has been tested |

Start Meta business verification and template approval during phase 1.
The dashboard profit figure is complete only after phase 5, when expenses exist.

## 11. UI

| Token | Value | Use |
|---|---|---|
| `primary` | `#C2410C` | Buttons with white text |
| `accent` | `#F97316` | Highlights, charts, active menu |
| `charcoal` | `#1F2937` | Sidebar, headings |
| `muted` | `#6B7280` | Secondary text |
| `background` | `#F3F4F6` | Page |
| `surface` | `#FFFFFF` | Cards, tables |

- Font: Inter. Layout: charcoal left sidebar, white top bar with search, white cards.
- Mobile: sidebar becomes a menu, tables become cards.
- Menu: Dashboard, Students, Future leads, Packages, Billing, Follow-ups, Promotions, Earnings, Expenses, Equipment, Reports, Settings.

## 12. Open questions

1. Is India the first market?
2. Does each gym use its own WhatsApp number, or a shared platform number?
3. Are multiple branches per gym needed soon?
4. Will students get a login or online payment later?
5. What will gyms pay per month, and what message quota is included?
6. In F12, does "total billed" for a month go by invoice due date or creation date?
