# Billora

Billora is an INR billing, inventory and GST workspace built with React, TypeScript, Vite and Supabase. The customer and supplier directories show balances, bills, payments and due dates. On phones, tapping a party opens its ledger separately.

## Run locally

Install Node.js 22.12 or later, the Supabase CLI and Docker Desktop. Run these commands from the project directory.

```powershell
npm ci
docker network create -o 'com.docker.network.bridge.host_binding_ipv4=127.0.0.1' billora-local
supabase start --network-id billora-local -x realtime,storage-api,imgproxy,edge-runtime,logflare,vector,supavisor
```

Create the Docker network once. Supabase applies the billing migration when it starts. Copy [.env.example](.env.example) to `.env.local` and set the API URL and publishable key shown by `supabase status`. With Docker Desktop, verify the published bindings using `docker port supabase_kong_billora` and `docker port supabase_db_billora`. Docker Desktop's network settings can restrict published ports to localhost if Docker shows all interfaces. [Supabase local development](https://supabase.com/docs/guides/local-development), [Docker Desktop networking](https://docs.docker.com/desktop/features/networking/)

```powershell
npm run dev -- --host 127.0.0.1 --port 5173
```

Open [the local app](http://127.0.0.1:5173/) and create an account. Save your business name, state, address and GSTIN in **Business settings**, then add a party and create an invoice. [The sample workspace](http://127.0.0.1:5173/?demo=1) uses fictional records and keeps its changes in the browser. Local Supabase Studio is available on port 54323. Use 127.0.0.1 for the local endpoints.

## Billing and GST

- Save sales invoices, supplier bills, delivery challans, proforma invoices and quotations. Preview, print and download documents as PDFs.
- Sales and purchases update party balances and linked inventory quantities. Payments and expenses appear in the cashbook. Use CSV import to bring in customers and suppliers.
- Enter the place of supply, the GST rate and the treatment on each bill. The app calculates GST after discounts, splits intra-state tax into CGST and SGST or UTGST, and applies IGST on inter-state supplies. The inter-state override handles cases such as SEZ supplies. The database calculates totals independently and issues sequential numbers per document type and financial year. [IGST Act](https://cbic-gst.gov.in/hindi/IGST-bill-e.html), [CGST invoice rules](https://cbic-gst.gov.in/pdf/amended-01012022-CGST-Rules-2017-Part-A.pdf#page=56)
- Export party, cashbook, sales, purchase and GST summaries to PDF or Excel. The GST reports support reconciliation from recorded documents. GSTR-3B covers basic outward supplies, inward reverse charge and inter-state sales to unregistered recipients. GST portal filing, e-invoicing, e-way bills, cess, composition and UIN classification, and ITC eligibility checks are outside the current feature set. [GST portal GSTR-3B guide](https://tutorial.gst.gov.in/userguide/returns/Create_and_Submit_GSTR3B.htm)
- Each sign-in owns one business workspace. Staff entries are directory contacts. The print view uses browser fonts and can be used to save a PDF when the built-in PDF font lacks characters in a customer or item name.

## AWS Amplify Hosting

For GitHub Actions deployment with open-source Supabase on EC2, follow the [step-by-step AWS guide](docs/deploy-aws.md). For Amplify's Git-connected build flow, use the steps below.

1. Connect the repository to Amplify Hosting. [amplify.yml](amplify.yml) installs dependencies, builds the app and publishes `dist`.
2. Apply the migration to the Supabase project that production will use. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Amplify with that project's HTTPS endpoint and publishable key. The public Amplify site needs a Supabase endpoint reachable by its users. Keep the local Docker stack for development.
3. Set the Amplify domain as an allowed Supabase Auth site and redirect URL. The app uses hash navigation and serves all pages from its root URL.

[Amplify Vite hosting guide](https://docs.amplify.aws/gen1/javascript/deploy-and-host/frameworks/deploy-vite-site/), [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)

## Verification

```powershell
npm run build
npx playwright install chromium
npm test
$env:BILLORA_TEST_LIVE = '1'
npm test
```

The live test uses the local Supabase configuration and creates a verification account. To use an existing Chrome installation, set `BILLORA_BROWSER_CHANNEL=chrome` for the test command.
