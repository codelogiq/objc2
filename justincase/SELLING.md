# How I'd sell Just In Case

*Market numbers below are rough recollections for planning, not researched figures. Verify before putting them in a deck.*

## Positioning

**"The estate plan for everything your lawyer doesn't cover."**
Wills say who gets the house. Nobody's will says where the router password is, which subscriptions to cancel,
who holds the 2FA phone, or what to say at the service. That gap is what families actually struggle with.

Three claims no competitor can make together: **private** (nothing leaves the device, provably), **durable**
(one file that opens in 2050), **shareable without trust** (k-of-n key split).

## Who has the pain

1. **Adults 45-75 with aging parents or dependents**: emotional buyer, has just been through it or is about to. (Roughly two-thirds of US adults have no will; several million US deaths a year.)
2. **Estate attorneys & financial advisors**: they hand clients a stack of checklists; they need a modern, non-liability-creating "leave-behind".
3. **Employers, credit unions, insurers, hospices**: offer as a benefit/retention/goodwill item.
4. **Privacy-conscious technical users**: not the revenue, but the credibility engine (they'll audit and vouch).

## Business model: trust-critical, so keep the core free and open

The product's whole promise is "you don't have to trust us." So the app itself stays **free, MIT, single file**. Revenue comes from things around it:

| Line | Price | Notes |
|---|---|---|
| **Pro-bono core** | Free | The funnel, the trust signal, and the press story. |
| **Practice Edition** (attorneys/advisors) | $19-49 / advisor / month | White-label (their logo & colors on the cover page and sealed file), client-tailored section packs (state-specific document lists, digital-asset checklists), a "client checklist" PDF. High-margin, low support, sells via referral. |
| **Institutional licence** (credit unions, employers, hospices) | $1-3 / member / year or flat $5-25k | Co-branded, distributed as a benefit; bulk "Binder Kit" fulfilment. |
| **Binder Kit** (physical) | $39-59 | Fireproof-sleeve USB with the sealed copy, 5 pre-printed share-card envelopes, wallet card, printed quick-start. Gift positioning ("the thing to give your parents"). Margin ~55%. |
| **Templates & guides** | $9-19 one-off | "Digital executor guide", "What to tell your kids", state-specific pointers. |

Explicitly **not** selling: cloud storage, custody of keys, or "we'll email your family" dead-man's-switch. Those need trust, uptime, and liability; they're a different, riskier company. (Possible later, opt-in, never required.)

## Go-to-market (first 12 months)

**Months 0-2, credibility.** Publish to GitHub; post a "Show HN"/r/privacy/r/selfhosted-style write-up on *the design* (CSP-enforced offline, Shamir over GF(256), sealed-copy trick). Invite an independent crypto review (Cure53/Trail of Bits are expensive; start with a bounty and community review, budget an audit once revenue exists). Ship the demo video on the landing page.

**Months 2-5, the emotional channel.** Content around the moments that make people act: "The 12 things my family couldn't find when Dad died", a printable free one-page checklist (lead magnet → email → sealed-copy nudge). Partner with 5-10 grief/hospice/elder-care creators and Substacks; affiliate the Binder Kit. Seasonal hooks: New Year "get your affairs in order", National Healthcare Decisions Day (April 16), holidays when families are together (Thanksgiving "parents' binder" ask).

**Months 3-9, the professional channel (where the money is).** Target solo and small estate-planning firms and fee-only advisors: NAEPC/state bar CLE talks, a 20-minute "how to give clients a digital-asset plan" webinar, and a 30-day free Practice trial. One firm with 300 clients is a distribution engine. Goal: 40 paying practices by month 12 (≈ $20k ARR at $40/mo).

**Months 6-12, institutions.** Pilot with 2-3 credit unions/employers as a member benefit; case study on completion rates (the metric they care about: % of members who reach "ready ≥ 80").

## Metrics

* Activation: created → first section filled (target 70%) → readiness ≥ 60 (target 35%).
* **Loop closure:** % who make a sealed copy and split the key (this is the product working; target 20% of activated).
* Practice Edition: trials → paid (25%), logo churn < 3%/mo.
* Trust: audit published, zero critical findings open, zero telemetry.

## Risks & answers

* *"Why should I trust a stranger's crypto?"* Open source, single readable file, CSP proof, third-party review, and no server to compromise.
* *Users lose the passphrase.* Generated + written-down acknowledgement, key sharing, and the readiness score pushes recovery tests.
* *Free + open means clones.* Distribution, professional relationships, brand, and physical kits are the moat, not the code.
* *Legal exposure.* Positioned as an organizer, never as legal advice; Practice Edition leaves legal content to the attorney.

## Roadmap ideas after v1

Multi-binder households (couples share a split key), scheduled "review me" reminders via calendar file (.ics) download, document attachments (encrypted, size-capped), localized editions (start: ES, DE, FR), a printable "digital executor" guide generated from the user's own data, and an Argon2id build using a bundled WASM module once its provenance can be audited.
