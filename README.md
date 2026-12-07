# StockSense Pro

**Intelligent Inventory, Demand Forecasting, Expiry Rescue & Budget-Constrained Reorder Optimizer for MSMEs**

- **Live Deployed App:** https://stocksense-pro.vercel.app
- **Public GitHub Repository:** https://github.com/vedmayanavar09/stocksense-pro
- **Vertical:** Industries — Business Analytics, Inventory Intelligence & Working-Capital Optimization
- **Hackathon:** Hack2skill — Build Smarter Ecosystems

---

## 1. Chosen Vertical
**Industries** — Built for Micro, Small, and Medium Enterprises (MSMEs) to eliminate preventable stockouts, recover trapped capital from expiring or dead stock, and make rupee-optimal purchasing decisions every day.

---

## 2. Problem Identified
Small and mid-sized retail and industrial businesses (neighbourhood pharmacies, local supermarkets, and spare-parts warehouses) lose working capital every week on two simultaneous fronts that basic inventory trackers fail to solve:

1. **Reactive Stockouts During Demand Shifts:** Static spreadsheets and basic "low-stock" counters ignore 7-day sales acceleration and supplier delivery delays—causing high-margin essentials to run out right when demand surges.
2. **Cash-Constrained Purchasing & Silent Capital Loss:** Real MSME owners rarely have unlimited cash on hand. When 10 items need restocking and only ₹30,000 is available today, owners guess what to order instead of protecting maximum profit per rupee spent. Meanwhile, near-expiry batches and slow-moving dead stock quietly tie up cash until they expire into a 100% loss.

---

## 3. Target Audience
- **Independent & Neighbourhood Pharmacies** (*e.g., MedCare Pharmacy, Pune*) managing strict medicine expiry dates and seasonal surges.
- **Local Supermarkets & FMCG Retailers** (*e.g., FreshMart Supermarket, Kochi*) handling fast-moving daily staples and weekend/festival spikes.
- **Automotive & Industrial Spare-Parts Warehouses** (*e.g., TorqueAuto Parts Warehouse*) dealing with longer supplier lead times and high capital per SKU.
- **Store Owners, Inventory Managers & MSME Operators** who need instant, explainable daily action plans without expensive ERP software or complex setup.

---

## 4. Proposed Solution
**StockSense Pro** is a fast, zero-dependency, browser-based decision intelligence platform that turns raw SKU inventory and 7-day sales history into immediate, rupee-prioritized daily actions:

- **Decouples Stock-Level Risk from Expiry Risk:** A product can simultaneously be flagged for its stock level (`Critical`, `Warning`, `Healthy`, `Overstock`) *and* an independent `Near Expiry` badge (within 30 days) so urgent expiry batches are never hidden by stock counts.
- **Maximizes Profit Under Real Cash Limits:** Instead of simply listing what is low, the **Budget Reorder Optimizer** ranks every at-risk SKU by **Gross Margin Protected per Rupee Spent (`Margin / ₹`)** and generates an exact, exportable Purchase Order that fits the owner's available cash budget.
- **Turns Demand Surges Into Captured Profit:** The **What-If Disruption Simulator** models festival surges (`-30%` to `+100%`) and supplier delays (`0` to `+14 days`), quantifying both **Daily Profit Upside (if stocked in advance)** and **Unstocked Profit at Risk**, with a 1-click AI-recommended stress test based on live 7-day sales velocity.
- **Recovers Trapped Cash Before Expiry:** The **Expiry & Dead-Stock Rescue** workspace separates urgent near-expiry batches from overstock/dead-stock items, recommends tiered clearance markdowns, previews live discounted unit prices and cash recovery as the owner edits `%`, and tracks applied markdowns.

---

## 5. Approach & Logic (Workflows, Decision-Making & Underlying Rules)

### A. Trend-Adjusted Demand Forecasting
- Computes baseline daily demand from each SKU's 7-day daily sales history, weighting recent days more heavily to detect accelerating or cooling demand, then applies the active simulator demand multiplier (`-30%` to `+100%`).

### B. Dynamic Safety Stock, Cover & Reorder Point (ROP)
- `Effective Lead Time = Base Supplier Lead Time + Simulated Delay (0–14 days)`
- `Days of Cover = Current Stock ÷ Forecasted Daily Demand`
- `Safety Stock = Forecasted Daily Demand × Effective Lead Time × Service Buffer`
- `Reorder Point (ROP) = (Forecasted Daily Demand × Effective Lead Time) + Safety Stock`
- **Independent Risk Classification:**
  - **Critical:** `Stock = 0` or `Days of Cover < Effective Lead Time` (will stock out before delivery arrives)
  - **Warning:** `Stock <= ROP` (below safe reorder threshold)
  - **Overstock:** `Days of Cover > 60` or zero 7-day sales with stock on hand
  - **Healthy:** Balanced cover within safe operating bounds
  - **Near Expiry (Independent Flag):** `0 < Days to Expiry <= 30`

### C. ABC Revenue Classification
- Ranks all SKUs by 7-day revenue share: **Class A** (top ~80% revenue drivers), **Class B** (next ~15%), and **Class C** (remaining ~5%).

### D. Budget-Constrained Reorder Optimizer (Greedy `Margin / ₹` Allocation)
- Filters `Critical` and `Warning` SKUs needing replenishment up to ROP.
- Calculates **Margin Protected per Rupee Spent** (`(Selling Price - Unit Cost) ÷ Unit Cost`) for every candidate SKU.
- Allocates whole units in descending ROI order within the user's exact **Available Restock Budget (₹)**, outputting:
  - **Funded Optimal Purchase Order** with plain-English allocation rationale for every line item.
  - **Deferred & Partially Funded Items** whenever cash is tighter than full restock cost.
  - **One-Click CSV Export** ready to send to suppliers.

### E. Expiry & Dead-Stock Rescue Engine
- Automatically separates **Near-Expiry Batches (<= 30 days)** from **Overstock / Dead-Stock (> 60 days cover or 0 sales)**.
- Suggests tiered clearance markdowns (`40%` for <= 7 days, `30%` for <= 15 days, `20%` for <= 30 days, `10%–15%` for excess/dead stock), dynamically recalculating **Clearance Unit Price (`₹`)** and **Recoverable Cash (`₹`)** as the owner adjusts the percentage and confirms **Apply Markdown**.

---

## 6. Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Framework & Language** | Next.js 15 (App Router), React 19, TypeScript |
| **Styling & UX** | Tailwind CSS (calm Light/Dark themes), Lucide React icons, custom portal `<Tooltip>` |
| **Data Visualization** | Recharts (Stockout Runway Bar Chart, Risk Category Breakdown, 7-Day Demand Trend Area Chart) |
| **Validation & Storage** | Strict client-side CSV & SKU draft validation (`src/lib/validation.ts`), `localStorage` persistence |
| **Automated Testing** | Vitest (`src/lib/engine.test.ts` — 23 passing unit tests covering forecasting, optimizer, rescue, and edge cases) |
| **Deployment** | Vercel (zero external API keys, zero paid databases, instant edge delivery) |

---

## 7. How It Works (Main Features & Daily Usage)

1. **Switch Industry Datasets or Upload Your Own CSV:** Use the top-bar dropdown to explore **MedCare Pharmacy (Pune)**, **FreshMart Supermarket (Kochi)**, or **TorqueAuto Parts Warehouse** (16 realistic SKUs each), download a sample CSV, upload your own store CSV with built-in error checking, or add/edit any SKU manually.
2. **Clickable KPI Summary & Executive Brief (`✨ Brief`):** Click any of the 4 KPI cards to open an item-level breakdown drawer and jump directly to that filtered workspace, or click `✨ Brief` in the top-right for an instant 2-sentence daily action summary.
3. **Portfolio Overview:** Visualize Stockout Runway by SKU, Risk Category Breakdown, and 7-Day Demand Trend, and filter the SKU Risk Table by `All`, `Low Stock`, `Expiry Risk`, `Overstock / Dead Stock`, or `Healthy`—with plain-English hover tooltips on every column header.
4. **What-If Disruption Simulator:** Move demand surge and supplier delay sliders (or click **Apply Recommended Scenario**) to see live before-vs-after deltas in **Critical SKUs**, **Projected Profit Upside**, **Daily Profit at Risk**, and **Extra Restock Budget Needed**.
5. **Budget Reorder Optimizer:** Adjust your exact restock budget (`₹`) or click **Fund 100%**, inspect ranked ROI decisions, and export a ready-to-use **Purchase Order CSV**.
6. **Expiry & Dead-Stock Rescue:** Adjust clearance markdown `%` live, compare original vs. clearance unit prices, and tick **Apply Markdown** to track active store discounts.

---

## 8. Deployment Instructions (Running Locally)

~~~bash
# 1. Clone the repository
git clone https://github.com/vedmayanavar09/stocksense-pro.git
cd stocksense-pro

# 2. Install dependencies
npm install

# 3. Run the automated unit test suite (23 tests)
npm test

# 4. Start the local development server
npm run dev
~~~

Open `http://localhost:3000` in your browser. To verify the production build locally:

~~~bash
npm run build
~~~

---

## 9. Assumptions & Limitations
- **Deterministic Velocity Forecasting:** Uses 7-day weighted sales velocity rather than multi-year seasonal ML models so forecasts run instantaneously in-browser with zero external API latency, rate limits, or paid keys.
- **Client-Side Persistence:** Edits, custom uploaded CSVs, theme preferences, and applied markdown toggles persist locally in browser `localStorage` rather than a multi-user cloud SQL backend.
- **Deterministic Lead Times:** Supplier lead times are modeled per SKU plus the global simulator disruption offset; stochastic supplier variance is out of scope for this lightweight MSME prototype.
- **Integer Unit Allocation:** The Budget Reorder Optimizer allocates whole units greedily by `Margin / ₹` and does not model supplier minimum order quantities (MOQs) or volume price tiers.

---

## 10. Live Application Link
- **Public URL:** https://stocksense-pro.vercel.app
- **Source Code (Single `main` Branch, < 1 MB):** https://github.com/vedmayanavar09/stocksense-pro
