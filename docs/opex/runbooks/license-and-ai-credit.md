# Runbook: modules, licence and AI credit

OPEX is sold as modules. A signed licence says which modules an install may use, and a prepaid dollar
credit pays for AI calls. Both are changed **only on the server, with the CLI**: nobody can buy a
module or add credit from the console.

Prices and what each module contains: the pricing document (see project memory, `modules-pricing`).

## Modules

| Key | What it opens |
|---|---|
| `core` | Content, media, users and roles, audit, settings, backups (always on) |
| `website` | The three-language company website |
| `visual_editor` | `/visual` and in-place editing on the site (needs `website`) |
| `slider` | Slider builder and fonts (needs `website`) |
| `ai_translate` | `/v1/manage/translate/*` and translating a blog post |
| `blog` | The magazine: console, delivery and community routes |
| `blog_ai` | `/v1/manage/blog/ai/*` (needs `blog`) |
| `forms` | Form builder, form delivery |
| `helpdesk` | Tickets, teams, canned replies (needs `forms`) |
| `studio_3d` | Parts library, catalogue (`catalogue.*`) |
| `tube` | Tube page entries, catalogue import (needs `studio_3d`) |
| `effervescent` | Effervescent page entries (needs `studio_3d`) |
| `renderer` | Render jobs (needs `studio_3d`) |
| `seo` | SEO engine |
| `partners` | Partner API and OAuth, grants, policies, webhooks (AraCMS) |

The mapping lives in `apps/opex-api/src/authz/modules.ts`. Every permission belongs to one module; a
test fails when a new permission has none.

### How it is enforced

- **Console API**: `requireOperator` refuses a route whose module is not licensed with
  `403 MODULE_NOT_LICENSED` (`modules` lists the missing ones). This sits above roles: a role may keep
  a permission of a module that is not bought; it starts working once the module is bought.
- **Public routes** of a missing module answer `404` (blog, forms, render) or `403 MODULE_NOT_LICENSED`
  (partner API and OAuth).
- **Visual editor**: `/v1/delivery/preview` answers `edit: false`, so the site does not set the
  `opex_edit` cookie.
- **Expired licence**: the console turns read-only; writes answer `403 LICENSE_EXPIRED`.
- `/v1/manage/auth/me` sends `modules`, and the console hides menu items of missing modules.
  `«ماژول‌ها و اعتبار»` (`/license`) lists what is active and what is not.
- Product pages on the public site are never switched off by the licence.

### Licence states

| `OPEX_LICENSE_PUBLIC_KEY` | Licence installed | Result |
|---|---|---|
| not set | none | every module runs (installs from before licensing) |
| not set | any valid token, signed or not | the token's modules |
| set | none, unsigned, forged, other tenant or domain | **core only** |
| set | signed with the vendor key | the token's modules |

Set the public key on every customer server so that an edited database row cannot open modules.

### Commands (vendor)

```bash
# Once: the vendor key pair. Keep the private key off customer servers.
pnpm --filter @arapoush/opex-api cli license:keygen

# Issue (on the vendor machine, with OPEX_LICENSE_PRIVATE_KEY set):
pnpm --filter @arapoush/opex-api cli license:issue --licensee "Arapoush" --modules all \
  --domains arapoush.com --expires 2027-12-31
```

### Commands (customer server)

```bash
cli license:install <token>   # checks signature, tenant and domain, then stores it (live within 30 s)
cli license:show              # mode, licensee, expiry, ✓/✗ per module
cli license:uninstall         # back to no licence
```

On the production server `cli` means `docker compose … exec opex-api node --no-warnings src/cli.ts`
(see `deploy.md`). Each change is written to the audit log (`license.install`,
`license.uninstall`).

To sell a module: issue a new token with the old modules plus the new one and install it. No deploy.

## AI credit

Every AI job (translation, blog suggest/draft/cover, the key test) is booked in `ai_credit_ledger` at
the provider's list price per model (`apps/opex-api/src/ai/credit.ts`). An unknown model is booked as
an expensive one, never as free.

- No top-up yet: the limit is off, usage is only counted (`state: unlimited`).
- The first top-up turns the limit on. While the balance is above zero, jobs run (a job that starts
  with a little credit may finish below zero). At zero or below, AI routes answer
  `402 AI_CREDIT_EXHAUSTED` with `balanceUsd`. The key test (`/v1/manage/ai/test`) still runs.
- Below `warn_below_usd` (default $5) the state is `low`; the dashboard card turns amber.
- The dashboard and `/license` show the balance, this month's use per tool and the latest rows
  (`GET /v1/manage/ai/credit`, permission `dashboard.read`).

```bash
cli ai-credit:topup 50 "December charge"   # adds $50 and turns the limit on
cli ai-credit:adjust -3.5 "refund"          # a correction (negative takes credit away)
cli ai-credit:show                          # balance, totals, this month by tool
cli ai-credit:limit off                     # count only, never block
```

What we charge the customer (provider cost plus our fee) is a contract matter; top up the dollar
amount the provider will be paid.

## Database

Migration `017_license_ai_credit.sql` adds `licenses`, `ai_credit_ledger` and `ai_credit_settings`.
Rolling back the code leaves the tables unused; they can stay. To remove them by hand:
`DROP TABLE ai_credit_ledger, ai_credit_settings, licenses;` (after a backup).
