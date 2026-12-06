# Exam/Results Software Costs in India vs. Self-Hosting Costs for a ~2,000-Student University (as of 6 Dec 2026)

Conventions used in this file
- FX: 1 USD = about INR 93 (open.er-api.com mid-market rate on 6 Dec 2026 was 93.10: [source](https://open.er-api.com/v6/latest/USD)). The RBI reference rate was about 95.1 in Aug 2026 per [RBI-linked summary](https://www.rbi.org.in/Scripts/PublicationsView.aspx?id=24048), so treat the rate as roughly +/-2%. All USD to INR conversions below use 93.
- Prices exclude GST (Vercel states taxes are added at invoice: [Vercel regional pricing](https://vercel.com/docs/pricing/regional-pricing/bom1)). Indian GST rate on foreign SaaS was not verified here.
- "Cited Findings" = read from a source. Where I only saw a search-result snippet and could not open the full page/PDF, I say "snippet only".
- 1 lakh = 100,000 INR; 1 crore = 10,000,000 INR.

---

## Q1. What do Indian universities pay for standalone exam / grading / results software? (published prices, tenders, student counts)

### Takeaway
Hard, verifiable per-student exam-software prices are scarce. Public tender documents give a few contract-level numbers (e.g., JMI 2023: INR 1 crore estimated, up to 3 years, ~7,000 students) and ERP vendor listings give INR ~100-800 per student per year for whole ERP suites. I found NO published price for MasterSoft, Linways, Camu, Eduserve, or TCS iON exam modules.

### Cited Findings
- Jamia Millia Islamia (central university) e-tender NIT-01/PSS/COE/JMI/2023-24, dated 28 Apr 2023: "Development & Management of Automated Examination Processes" from online exam-form submission through mark sheets/degree issuance. Estimated cost: "Rupees one crore"; EMD Rs 2,00,000; contract up to a maximum of three academic sessions (one year initially, extendable). The document says "around 7,000 students are enrolled every year". Scope also includes entrance-test portal, OMR sheet printing/scanning, helpdesk, hosting, so it is broader than pure result processing. — [JMI tender PDF](https://www.jmi.ac.in/upload/advertisement/nit01_pss_coe_2023april28.pdf) (opened, text read)
- Anna University (Aug 2020) budgeted Rs 1,86,00,000 (Rs 1.86 crore) for proctored online exams for "15 days' work" via a two-bid tender; student count not stated. Not a result-management price, but a published exam-service budget. — [Careers360, 4 Aug 2020](https://news.careers360.com/anna-university-budgets-rs-186-crore-for-online-exams/amp)
- NIELIT tender for an integrated student life cycle system lists estimated cost Rs 1,00,00,000 (one crore); file name suggests ~2017, student count not found. — [NIELIT PDF](https://nielit.gov.in/sites/default/files/headquarter/Tender/170609_student.pdf) (snippet only; date unverified)
- National Law University Odisha (NLUO) UMS RFP pricing template (June 2024): per-user subscription "per enrolled user per annum" of 800 for modules A, B, E, F, H, I and 400 for module G; modules C and D lump-sum; one-time setup fee separate; payment based on actual enrolled students. The text says the unit price is "used only for price comparison". Which module is examinations was NOT identified. — [NLUO template](https://nluo.ac.in/storage/2024/06/Revised-Pricing-Template-1.pdf) (snippet only; the PDF would not load for me, so figures are second-hand and may be placeholder values)
- IIT Madras exam-partner tender pre-bid Q&A (2020): a bidder's query mentions "4 lac students ... 6 papers ... Rs. 100 to Rs. 120 per ID per student" as the budget IIT-M would have to provide. This is a bidder's question, not an awarded price. — [IITM Q&A](https://tenders.iitm.ac.in/sites/default/files/Query%20And%20Reply%20during%20Prebid%20meeting%20of%20Exam%20Partner%20Tender%2022072020.pdf) (snippet only)
- GeM listing for "school and university administration software" uses user-count price bands (up to 100 ... up to 10,000 users); a GeM bid lists "Online Examination Platform Software (1500000 pieces)" on subscription. No prices shown. — [GeM bid 7681944](https://iimidr.ac.in/wp-content/uploads/2025/04/GeM-Bidding-7681944.pdf), [GeM bid 8067747](https://srfti.ac.in/wp-content/uploads/2025/07/GeM-Bidding-8067747.pdf) (snippet only)
- Vendor/aggregator listings (marketing prices, not awards; all snippet only):
  - Kalvisalai College ERP: INR 120 to 240 per student per year (Capterra India) — [Capterra](https://www.capterra.in/software/1079490/Kalvisalai-college-erp)
  - Vidhya Aahvan: INR 5 to 12 per student per month; one-time lifetime option INR 1,20,000 — [GoodFirms](https://www.goodfirms.co/software/vidhya-aahvan)
  - IFW Campus ERP 2.0: INR 49,000 to 2,99,000 per 1,000 students plus GST (billing period not stated) — [SoftwareSuggest](https://www.softwaresuggest.com/ifw-campus-erp)
  - iCloudEMS/CloudEMS: per-student pricing, declining with enrolment; Capterra shows "starting" INR 30 (unit unclear) — [Capterra](https://www.capterra.in/software/159258/cloudems) (page returned 403 to me; snippet only)
  - Campus 365 ERP: USD 15.99 per student per year — [Capterra UK](https://www.capterra.co.uk/software/204317/campus-365-erp-platform)
  - General school-ERP guide: INR 100 to 500 per student per year — [Vaps Tech guide](https://vapstech.azurewebsites.net/?p=16530)
  - IndiaMART: "Result Processing / examination software" INR 4,999 per piece, 1-year licence; "Examination Management Software" INR 50,000, lifetime licence; no student count — [IndiaMART](https://m.indiamart.com/emperorsolutions/it-software-service.html), [IndiaMART](https://m.indiamart.com/emperorsolutions/examination-management-software.html)
- Other exam-automation tenders found but with no usable value in what I read: Rani Channamma University outsourced Examination Processing Management System (389 affiliated colleges), Jammu University GeM tender for web-based ERP in the examination system, Webel "Total University Automation" (EMD Rs 2 lakh only). — [RCU](https://www.rcub.ac.in/Resource/Tenders/epms%20call%202%20tender%20document.pdf), [Jammu RFP](https://www.jammuuniversity.ac.in/sites/default/files/tenders%202023-12/RFP_11.pdf), [Webel](https://www.wtl.co.in/old-site/tenderfiles/final-e-tender-18-19-009.pdf)

### Inferences (extrapolations, not sourced facts)
- For 2,000 students, applying the listed per-student rates (x 2,000):
  - Kalvisalai INR 120-240: INR 2.4 to 4.8 lakh per year.
  - Vidhya Aahvan INR 60-144 per year: INR 1.2 to 2.9 lakh per year.
  - General guide INR 100-500: INR 2 to 10 lakh per year.
  - NLUO INR 400-800 (module unknown): INR 8 to 16 lakh per year.
  - Campus 365 USD 15.99 x 93 = INR 1,487 per student: about INR 29.7 lakh per year (full ERP, likely high end).
  - JMI: INR 1 crore / 7,000 students = INR 1,429 per student if one year, or INR 476 per student-year if spread over 3 years; x 2,000 gives INR 9.5 to 28.6 lakh. Overstated for Krea because JMI's scope includes entrance tests, OMR printing and a helpdesk.
- A defensible planning range for a 2,000-student private university buying exam/results functionality (alone or inside an ERP) is roughly INR 2 lakh to 30 lakh per year, with the bulk of listed prices clustering at INR 3 to 16 lakh. This is a spread of vendor-list prices, not a quote; real enterprise quotes (MasterSoft, Camu etc.) are negotiated and not public.

### Gaps
- No published pricing found for MasterSoft, Linways, Camu, Eduserve, TCS iON exam/result modules (pricing pages are "contact us"; the one search for these names returned no vendor-owned pricing).
- No GeM award values, L1 financial-bid results, or letters of award with student counts located. GeM award data requires portal access.
- NLUO 800/400 figures not verified in the original PDF; module-to-function mapping unknown.
- No source found giving TGPA/CGPA/transcript-specific pricing separate from the exam module.

---

## Q2. Is exam management usually bundled inside the ERP price?

### Takeaway
Evidence points to bundling in the large majority of ERP/UMS RFPs (exam is one module), with standalone tenders mostly for specific exam services (OMR, online proctoring, entrance-test processing). Direct proof of "usual" practice is thin.

### Cited Findings
- NLUO's university management system RFP prices a set of lettered ERP modules per enrolled user per year in a single template, with examination/assessment among the scope areas (scheduling through result publication). — [NLUO pricing template](https://nluo.ac.in/storage/2024/06/Revised-Pricing-Template-1.pdf), [NLUO pre-bid replies](https://nluo.ac.in/storage/2024/06/Pre-bid-Queries-Respective-Replies-1.pdf) (snippets only)
- Ministry of Education ERP "Volume 2" tender document contains a section on examination module functionality inside the ERP scope. — [MoE Vol 2](https://education.gov.in/sites/upload_files/mhrd/files/tenders/Volume%202.pdf) (snippet only)
- Standalone examples: JMI buys exam automation separately (end to end from exam form to degree issuance) as its own tender — [JMI tender](https://www.jmi.ac.in/upload/advertisement/nit01_pss_coe_2023april28.pdf); University of Jammu issued a GeM tender specifically for web-based ERP in the examination system — [Jammu RFP](https://www.jammuuniversity.ac.in/sites/default/files/tenders%202023-12/RFP_11.pdf) (snippet only).
- Krea's own internal OneERP lists grade management under Academic Management but no exam module, and says it was built by Krea's internal Software Developer Center with "no third-party vendor". — [Krea OneERP](https://oneerp.krea.edu.in/about/)

### Inferences
- Commercial ERP vendors (Kalvisalai, iCloudEMS, Campus 365 listings) quote one per-student price for the suite; exam is a module, so splitting "exam only" cost needs an assumption such as one-sixth to one-third of the suite price (my assumption, no source).
- Standalone exam purchases appear when an institution needs exam-specific services (entrance, OMR, proctoring), which also tend to be priced per candidate or per project.

### Gaps
- No document found stating the share of ERP price attributable to the exam module.
- Could not open full RFPs to confirm module breakdowns.

---

## Q3. Monthly cost to host a ~2,000-user academic Next.js + PostgreSQL app with 1-2 TB of files (current published pricing, India region options)

### Takeaway
Current list prices put a realistic managed stack at about USD 75 to 300 per month (INR 7,000 to 28,000/month, INR 0.84 to 3.4 lakh per year) depending on team seats, database size/compute, point-in-time recovery, and a second copy of files. File storage of 1-2 TB itself is only USD 15-50 per month.

### Cited Findings (unit prices, all USD unless stated)
Application hosting
- Vercel Pro: USD 20/month per Developer seat; includes 1 TB Fast Data Transfer, 10M CDN requests and a USD 20 monthly credit; overage e.g. USD 0.15/GB bandwidth, USD 0.60 per 1M function invocations. Pro usage beyond credit is uncapped pay-as-you-go (default USD 200 on-demand budget). — [Vercel pricing](https://vercel.com/pricing)
- Vercel Mumbai (bom1) region pricing exists, Pro plan only, last updated 2026-09-14: Fast Data Transfer USD 0.20/GB, Active CPU USD 0.14/hour, Provisioned Memory USD 0.0116/GB-hour, Blob storage USD 0.025/GB, Blob data transfer USD 0.067/GB. Functions default to iad1 (Washington, USA) unless you set the function region, so India residency needs explicit configuration. — [Vercel bom1 pricing](https://vercel.com/docs/pricing/regional-pricing/bom1), [search summary on default region](https://vercel.com/docs/regions)

Database
- Supabase Pro: from USD 25/month; includes 8 GB disk, 100 GB file storage, 250 GB egress, 100,000 MAUs, daily backups kept 7 days; compute add-ons: Micro USD 10 (covered by Pro's USD 10 credit), Small USD 15, Medium USD 60, Large USD 110; Point-in-Time Recovery USD 100/month per 7 days retention; disk overage USD 0.125/GB; file storage overage USD 0.0213/GB; egress USD 0.09/GB. — [Supabase pricing](https://supabase.com/pricing)
- Supabase offers the Mumbai region "South Asia (Mumbai), ap-south-1". — [Supabase regions](https://supabase.com/docs/guides/platform/regions)
- Neon: Launch USD 0.106 per CU-hour, Scale USD 0.222 per CU-hour, storage USD 0.35/GB-month, history window 7 days (Launch) / 30 days (Scale). Neon has NO India/Mumbai region; nearest is Singapore (aws-ap-southeast-1); Azure regions deprecated for new projects. — [Neon pricing](https://neon.com/pricing), [Neon regions](https://neon.com/docs/introduction/regions)
- Azure Database for PostgreSQL Flexible Server, Central India, INR, Azure Retail Prices API queried 6 Dec 2026: B1ms INR 2.2763/hour; B2s INR 9.1051/hour; B2ms INR 18.2101/hour; B4ms INR 36.4202/hour; storage INR 12.171 per GB-month; backup storage LRS INR 8.8263 per GB-month. Central India and South India both listed as regions. — [Azure Retail Prices API](https://prices.azure.com/api/retail/prices?currencyCode=INR), [Azure PG pricing page](https://azure.microsoft.com/en-in/pricing/details/postgresql/flexible-server/) (page shows "$-" placeholders when rendered by my fetcher; INR numbers come from the API)
- AWS RDS and Azure General Purpose D2ds v5 prices: not retrieved (D2ds query returned no rows).

File storage (for 1-2 TB)
- Cloudflare R2 Standard: USD 0.015/GB-month; Class A USD 4.50 per million; Class B USD 0.36 per million; egress free; free tier 10 GB, 1M Class A, 10M Class B per month. — [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- AWS S3 Standard Mumbai (ap-south-1), AWS price-list file published 2026-11-29: USD 0.025/GB-month for first 50 TB; PUT/COPY/POST/LIST USD 0.000005 per request (USD 5 per million); GET USD 0.0000004 per request (USD 0.40 per million). Internet egress rate for Mumbai was NOT in the file I parsed. — [AWS S3 price list ap-south-1](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonS3/current/ap-south-1/index.json)
- Azure Blob Hot LRS, Central India: INR 1.8582 per GB-month (first 50 TB), Azure Retail Prices API 6 Dec 2026. — [Azure Retail Prices API](https://prices.azure.com/api/retail/prices?currencyCode=INR)
- Vercel Blob Mumbai: USD 0.025/GB-month (see above). Supabase storage over 100 GB: USD 0.0213/GB.
- R2 region note: R2 is a global service (location hints only); I did not verify whether an India-only bucket location is guaranteed. (No source read on this; treat as open question for DPDP.)

Email
- Amazon SES: original pay-as-you-go USD 0.10 per 1,000 emails; AWS restructured SES into Essentials/Pro/Enterprise plans on 21 July 2026, with Essentials shown at USD 0.16 per 1,000 for 0-10M monthly emails plus a per-account/region plan fee (fee amount not retrieved); billing counts per recipient. — [AWS SES pricing](https://aws.amazon.com/ses/pricing/), [dev.to summary of July 2026 plans](https://dev.to/mr_manushukla/amazon-ses-pricing-plans-in-2026-essentials-vs-pro-vs-enterprise-and-when-a-la-carte-still-wins-1ohg) (snippet; one source conflicts on Pro rate)

Data residency (DPDP)
- DPDP Rules 2025 notified 13/14 Nov 2025; most obligations phase in over 18 months (about 13 May 2027). General cross-border transfer is permitted except to countries the government restricts; Rule 13(4) bars Significant Data Fiduciaries from transferring certain data outside India; a possible broader localisation list is still to be notified. Student/education-specific guidance was not found. — [Bar & Bench](https://www.barandbench.com/view-point/meity-notifies-final-digital-personal-data-protection-rules-2025), [Mondaq](https://www.mondaq.com/india/data-protection/1706890/a-closer-look-at-the-dpdp-rules-2025) (snippets)

### Inferences (my arithmetic; usage assumptions are mine, not sourced)
Assumptions: 1 TB = 1,000 GB; 730 hours/month; 2,000 users; about 30 transactional emails per user per month (60,000/month); app traffic within Vercel's included 1 TB and USD 20 credit.

Scenario LEAN (small team, 1 TB files, Mumbai DB, no PITR)
- Vercel Pro, 1 seat: USD 20
- Supabase Pro USD 25 + Small compute USD 15 minus USD 10 credit = USD 30
- R2, 1 TB: (1,000 - 10) GB x 0.015 = USD 14.85
- SES: 60,000 x 0.16/1,000 = USD 9.60 (about USD 10)
- Total about USD 75 per month = INR 6,960/month = about INR 83,500 per year (0.84 lakh).

Scenario MID (2 dev seats, 1.5 TB files)
- Vercel 2 seats USD 40; Supabase Pro + Small = USD 30; R2 1.5 TB = 1,490 x 0.015 = USD 22.35; SES USD 10.
- Total about USD 102 per month = INR 9,500/month = about INR 1.14 lakh per year.

Scenario HIGH (3 seats, Medium DB, PITR, 2 TB files plus a second 2 TB backup copy)
- Vercel 3 seats USD 60; Supabase Pro USD 25 + Medium USD 60 minus USD 10 credit = USD 75; PITR USD 100; R2 primary 2 TB: 1,990 x 0.015 = USD 29.85; R2 backup copy 2 TB USD 29.85 (a second bucket under same account shares the free tier only once; ignored); SES USD 10.
- Total about USD 305 per month = INR 28,300/month = about INR 3.4 lakh per year.

Azure Central India alternative for the database only (INR, per month): B2s INR 9.1051 x 730 = INR 6,647; B2ms INR 18.2101 x 730 = INR 13,293; 128 GB storage INR 12.171 x 128 = INR 1,558. So B2s + 128 GB = INR 8,205/month (INR 98,500 per year); B2ms + 128 GB = INR 14,851/month (INR 1.78 lakh per year); backup storage beyond the free allowance is extra (INR 8.8263/GB-month).

Azure Blob Hot LRS Central India for files: 1 TB x INR 1.8582 = INR 1,858 per month; 2 TB = INR 3,716 per month (INR 22,300 to 44,600 per year). S3 Mumbai: 1 TB = USD 25 (INR 2,325), 2 TB = USD 50 (INR 4,650) per month, before egress.

Residency reading: Neon cannot keep data in India. Supabase (Mumbai), Azure Central/South India, AWS Mumbai and Vercel bom1 can. Vercel functions must be pinned to bom1 (default is USA), otherwise request data transits the US even if the DB is in Mumbai.

Items not priced by any source I read (should be added by the report writer as unquantified or as assumptions): domain and DNS, monitoring/uptime, WAF/rate limiting beyond Vercel's, DB egress, GST (likely 18% on imported services, not verified), and, most importantly for self-build, developer/maintenance labour (see Q4).

### Gaps
- No Mumbai internet-egress price for S3 retrieved; no Azure D2ds v5 or AWS RDS Mumbai price retrieved.
- SES Essentials plan fee amount not found.
- Whether R2 can be pinned to India not verified.
- Real traffic profile unknown; file-download volume could change Vercel/S3 egress costs materially (S3/Supabase egress USD 0.09/GB, Vercel bom1 transfer USD 0.20/GB; R2 egress free).

---

## Q4. Universities that built their own LMS/ERP in-house, and what it cost

### Takeaway
Only two usable data points: Lovely Professional University (Rs 3 crore, 12-person in-house team, circa 2010) and Krea's own OneERP (in-house, cost undisclosed). I found no case of a student-team build with a quantified cost.

### Cited Findings
- Lovely Professional University's University Management System: "Costing Rs. 3 crores"; implementation partner listed as "Inhouse"; 12-person team headed by the Assistant Director-IT; article dated 31 May 2010; student count not stated; built initially to support teaching, later grew into an ERP. — [PCQuest](https://www.pcquest.com/lovely-professional-university-university-management-system) (opened)
- Krea University OneERP: built by Krea's internal Software Developer Center, "no third-party vendor"; covers academics (grade management, timetable, attendance), finance, HR, library, events, hostel, placement; exam module not listed; cost, team size and student numbers not stated. — [Krea OneERP](https://oneerp.krea.edu.in/about/)
- Vinayaka Missions (vendor route, for contrast): partnered with Camu, "significant cost savings" stated qualitatively only. — [SlideShare case study](https://www.slideshare.net/MohammedEdTechConsul/vinayaka-missions-research-foundation-drives-operational-efciency-with-camu-a-case-study) (snippet)

### Inferences
- LPU's 2010 Rs 3 crore (12 people) suggests a full in-house university ERP is a multi-person, multi-year effort; the LPU figure is 16 years old and for a much larger university, so it should not be scaled to Krea without caveat.
- Since Krea already runs an internal OneERP developer team, the incremental cost of an exam/results module is mostly labour plus the hosting figures in Q3, not licences.

### Gaps
- No Indian university found that published the build cost of a student- or faculty-built LMS/ERP beyond LPU.
- No data on annual maintenance/support cost of in-house systems.
