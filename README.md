# StockSense Pro

**Intelligent Inventory, Demand Forecasting, Expiry Rescue & Human-in-the-Loop Budget Reorder Optimizer for MSMEs**

- **Live Deployed Application:** https://stocksense-pro.vercel.app
- **Public GitHub Repository:** https://github.com/vedmayanavar09/stocksense-pro
- **Chosen Vertical:** Industries — Business Analytics, Inventory Intelligence & Working-Capital Optimization
- **Hackathon:** Hack2skill — Build Smarter Ecosystems

---

## 1. Chosen Vertical
**Industries** — Built for Micro, Small, and Medium Enterprises (MSMEs) to eliminate preventable stockouts, recover trapped capital from expiring or dead stock, and make rupee-optimal purchasing decisions every day.

---

## 2. Problem Identified
Small and mid-sized Indian businesses (neighbourhood pharmacies, local supermarkets, and spare-parts warehouses) lose working capital every week on two simultaneous fronts that basic inventory trackers fail to solve:

1. **Reactive Stockouts During Demand Shifts:** Static spreadsheets and basic "low-stock" counters ignore 7-day sales acceleration and supplier delivery delays—causing high-margin essentials to run out right when demand surges.
2. **Cash-Constrained Purchasing & Silent Capital Loss:** Real MSME owners rarely have unlimited cash on hand. When multiple items need restocking under a tight cash limit, owners guess what to order instead of protecting maximum profit per rupee spent—or need a safe way to override automated orders for life-saving essentials. Meanwhile, near-expiry batches and slow-moving dead stock quietly tie up cash until they expire into a 100% write-off.

---

## 3. Target Audience
- **Independent & Neighbourhood Pharmacies** (*e.g., MedCare Pharmacy, Pune*) managing strict medicine expiry dates, essential life-saving SKUs, and seasonal demand surges.
- **Local Supermarkets & FMCG Retailers** (*e.g., FreshMart Supermarket, Kochi*) handling fast-moving daily staples and weekend/festival spikes.
- **Automotive & Industrial Spare-Parts Warehouses** (*e.g., TorqueAuto Parts Warehouse*) dealing with longer supplier lead times and high capital per SKU.
- **Store Owners, Inventory Managers & MSME Operators** who need instant, explainable daily action plans without expensive ERP software.

---

## 4. Proposed Solution
**StockSense Pro** is a fast, zero-backend-dependency, browser-based decision intelligence platform that turns raw SKU inventory and 7-day sales history into concrete, rupee-prioritized daily actions:

- **Decouples Stock-Level Risk from Expiry Risk:** Every SKU displays its stock-level status (`Critical`, `Warning`, `Healthy`, `Overstock`) independently from its `Near Expiry` flag (within 30 days), so urgent expiry batches are never masked by stock counts.
- **Human-in-the-Loop Budget Reorder Optimizer + Smart Swap:** Ranks at-risk SKUs by **Gross Margin Protected per Rupee Spent (`Margin / ₹`)** within the owner's exact cash budget (`₹`), allows inline `- / +` quantity edits or skipping, and lets owners **Force Include** a deferred essential SKU (such as Insulin) with an automatic **Smart Swap Suggestion** showing the lowest-ROI item(s) to trim/skip to stay inside budget.
- **Profit-Aware What-If Disruption Simulator:** Models festival surges (`-30%` to `+100%`) and supplier delays (`0` to `+14 days`), quantifying both **Projected Profit Upside (if stocked in advance)** and **Unstocked Profit at Risk**, with a 1-click AI-recommended stress test based on live 7-day sales velocity.
- **Interactive Expiry & Dead-Stock Rescue:** Separates urgent near-expiry batches from overstock/dead-stock items, recommends tiered clearance markdowns, previews live discounted unit prices (`Original ₹ -> Clearance ₹`) and cash recovery as the owner adjusts `%`, and tracks confirmed active markdowns.

---

## 5. Approach & Logic (Workflows, Decision-Making & Underlying Rules)

### A. Trend-Adjusted Demand Forecasting
- Computes baseline daily demand from each SKU's 7-day sales history, weighting recent days more heavily to capture accelerating or cooling demand, then applies the simulator's demand multiplier (`-30%` to `+100%`).

### B. Dynamic Safety Stock, Cover & Reorder Point (ROP)
- `Effective Lead Time = Base Supplier Lead Time + Simulated Delay (0–14 days)`
- `Days of Cover = Current Stock / Forecasted Daily Demand`
- `Safety Stock = Forecasted Daily Demand * Effective Lead Time * Service Buffer`
- `Reorder Point (ROP) = (Forecasted Daily Demand * Effective Lead Time) + Safety Stock`
- **Independent Risk Classification:**
  - **Critical:** `Stock = 0` or `Days of Cover < Effective Lead Time`
  - **Warning:** `Stock <= ROP`
  - **Overstock:** `Days of Cover > 60` or zero 7-day sales with stock on hand
  - **Healthy:** Balanced cover within safe operating bounds
  - **Near Expiry (Independent Flag):** `0 < Days to Expiry <= 30`

### C. ABC Revenue Classification
- Ranks all SKUs by 7-day revenue share: **Class A** (top ~80% revenue drivers), **Class B** (next ~15%), and **Class C** (remaining ~5%).

### D. Budget-Constrained Reorder Optimizer & Smart Swap
- Filters `Critical` and `Warning` SKUs needing replenishment up to ROP and ranks them by `Margin / ₹ = (Selling Price - Unit Cost) / Unit Cost`.
- Allocates whole units greedily within the user's `Available Restock Budget (₹)`, outputting both the **Optimal Purchase Order** (with plain-English rationale) and **Deferred & Partially Funded Items**.
- When the owner clicks **Force Include** on a deferred SKU and exceeds budget, the **Smart Swap** engine identifies the lowest-`Margin / ₹` funded item(s) to trim or skip so the revised PO fits strictly inside the available cash limit.

### E. Expiry & Dead-Stock Rescue Engine
- Separates **Near-Expiry Batches (<= 30 days)** from **Overstock / Dead-Stock (> 60 days cover or 0 sales)**.
- Recommends tiered clearance markdowns (`40%` for <= 7d, `30%` for <= 15d, `20%` for <= 30d, `10%–15%` for excess/dead stock), updating clearance unit prices and recoverable cash live as the user edits `%` or toggles **Apply Markdown**.

---

## 6. Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Framework & Language** | Next.js 15 (App Router), React 19, TypeScript |
| **Styling, UX & Accessibility** | Tailwind CSS (calm Light/Dark themes), Lucide React, portal `<Tooltip>`, `role="dialog"` + focus trapping + `aria-live="polite"` |
| **Data Visualization** | Recharts (Stockout Runway Bar Chart, Risk Category Breakdown, 7-Day Demand Trend Area Chart) |
| **Security & Validation** | Strict CSV & SKU schema validation (`src/lib/validation.ts`), CSV formula-injection neutralization (`=`, `+`, `-`, `@`), 2 MB upload cap, Next.js `error.tsx` boundary |
| **Automated Testing** | Vitest (`src/lib/engine.test.ts` & `src/lib/validation.test.ts` — 35+ passing unit tests) |
| **Deployment** | Vercel (zero external API keys, zero paid databases) |

---

## 7. How It Works (Main Features & Daily Usage)
1. **3-Step Quick Start (`? Guide`) & Store Switcher:** Open `? Guide` anytime for a 10-second workflow overview, switch between **MedCare Pharmacy (Pune)**, **FreshMart Supermarket (Kochi)**, and **TorqueAuto Parts Warehouse** (16 SKUs each), or use **Data / CSV** to upload your own store CSV / download a sample template.
2. **Clickable KPI Summary & `✨ Brief`:** Click any of the 4 KPI cards to inspect its item breakdown drawer and jump directly to that filtered view. Click **`✨ Brief`** for **Action Plan** and **Store Summary** sub-tabs with 1-click **Copy Action Plan** / **Copy Store Summary** formatted for WhatsApp.
3. **Portfolio Overview (`Visual Analytics` | `SKU Risk Table`):** Cleanly separated into Visual Analytics (3 Recharts graphs) and a filterable SKU Risk Table (`All`, `Low Stock`, `Expiry Risk`, `Overstock / Dead Stock`, `Healthy`) with plain-English hover tooltips on every column header.
4. **What-If Disruption Simulator:** Adjust demand surge and supplier delay sliders (or click **Apply Recommended Scenario**) to compare before-vs-after **Projected Profit Upside**, **Daily Profit at Risk**, **Critical SKUs**, and **Extra Restock Budget Needed**.
5. **Budget Reorder Optimizer:** Set your exact cash budget (`₹`), tweak order quantities inline (`- / +`), **Force Include** deferred essentials with **Apply Smart Swap**, and export a sanitized **Purchase Order CSV**.
6. **Expiry & Dead-Stock Rescue:** Edit markdown `%` live with instant `Original ₹ -> Clearance ₹` previews and tick **Apply Markdown** to confirm active store discounts.

---

## 8. Sample Inputs & Outputs

### Sample CSV Input Format (Upload CSV)
~~~csv
sku,name,category,supplier,stock,unitCost,sellingPrice,leadTimeDays,expiryDate,salesD1,salesD2,salesD3,salesD4,salesD5,salesD6,salesD7
CTZ-10,Cetirizine 10mg Tablets,Antihistamine,Western Surgical Supply,100,12,28,4,2027-06-15,16,18,20,22,25,28,32
EYE-010,Ofloxacin Eye Drops 10ml,Ophthalmic,Deccan Medilink,36,28,54,5,2026-12-12,5,6,6,6,6,6,7
INS-GLR,Insulin Glargine Pen,Insulin,Deccan Medilink,0,820,1095,7,2027-03-01,4,4,4,4,4,4,4
~~~

### Example Decision Output (MedCare Pharmacy under ₹20,000 Tight Cash Budget)
- **Risk Engine:** Flags `INS-GLR` (`Critical`, 0d cover), `CTZ-10` (`Warning`, accelerating 7-day demand), and `EYE-010` (`Near Expiry`, 5d left -> recommends `40%` markdown from ₹54 to ₹32.40, recovering ~₹1,166.40).
- **Budget Optimizer (₹20,000 cap):** Ranks `CTZ-10` #1 (`₹1.33` margin protected per `₹1` spent) and funds high-ROI SKUs first while deferring `INS-GLR` (₹820/unit, `₹0.34` margin/₹).
- **Human-in-the-Loop Smart Swap:** Clicking **Force Include** on `INS-GLR` triggers an instant **Smart Swap Suggestion** identifying the lowest-ROI funded lines to trim so the pharmacy secures life-saving Insulin while staying strictly under ₹20,000.

---

## 9. Deployment Instructions (Running Locally)

~~~bash
# 1. Clone the repository
git clone https://github.com/vedmayanavar09/stocksense-pro.git
cd stocksense-pro

# 2. Install dependencies
npm install

# 3. Run the automated unit test suite
npm test

# 4. Start the local development server
npm run dev
~~~

Open `http://localhost:3000` in your browser. To verify the production build locally:

~~~bash
npx tsc --noEmit
npm run build
~~~

---

## 10. Automated Testing & Verification Evidence
- **Type Check:** `npx tsc --noEmit` -> Exit code `0` (zero TypeScript errors)
- **Unit Test Suite (`npm test` / Vitest):** 2 test suites passed, **35+ tests passed**:
  - `src/lib/engine.test.ts` (24 tests): trend forecasting, stockout & lead-time edge cases, independent stock vs. expiry risk decoupling, budget optimizer cap enforcement, partial allocation, expiry markdown tiers, and boundary simulator guards (`-30%`, `+100%`, `+14d`).
  - `src/lib/validation.test.ts` (11 tests): malformed CSV rejection, missing column detection, negative cost/price guards, invalid ISO dates, 2 MB file-size cap, and CSV formula-injection neutralization across all CSV exporters.
- **Production Build:** `npm run build` -> Compiled, linted, and statically prerendered (`4/4` routes) with zero errors.

---

## 11. Assumptions & Limitations
- **Deterministic Velocity Forecasting:** Uses 7-day weighted sales velocity rather than multi-year ARIMA/ML models so forecasts run instantaneously in-browser with zero external API latency, rate limits, or paid keys.
- **Client-Side Persistence:** Edits, uploaded CSVs, theme preferences, and applied markdowns persist locally in browser `localStorage` rather than a multi-user cloud SQL backend.
- **Deterministic Lead Times:** Supplier lead times are modeled per SKU plus the global simulator disruption offset; stochastic supplier variance is outside the scope of this lightweight prototype.
- **Whole-Unit Allocation:** The Budget Reorder Optimizer allocates whole units greedily by `Margin / ₹` (with human-in-the-loop Smart Swap overrides) and does not model supplier minimum order quantities (MOQs) or tiered bulk discounts.

---

## Live Application Link
- **Public URL:** https://stocksense-pro.vercel.app
- **Source Code (Single `main` Branch, < 1 MB):** https://github.com/vedmayanavar09/stocksense-pro
