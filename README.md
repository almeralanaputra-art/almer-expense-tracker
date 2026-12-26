# Almer Expense Tracker

A sleek, dark-mode, mobile-first Expense Tracker built with plain **HTML, CSS, and vanilla JavaScript** — zero backend, ready for **GitHub Pages** and **Cloudflare Pages**.

## Features

- **Quick Entry (2-tap logging)**
  - Large numeric amount input with live conversion hint
  - Toggle between **THB** (default) and **IDR**
  - Category pills: `Food`, `Coffee`, `Transport`, `Bills`, `Shopping`, `Other`
  - Optional note and date picker (defaults to today)
  - Save button with loading spinner and toast feedback
- **Live Dashboard Card**
  - Prominent **This Month Total (THB)**
  - Clean list of the **15 most recent entries** showing both original currency (`IDR`/`THB`) and unified `THB` equivalent
  - Manual **Refresh** button and helpful setup banner
- **Settings Modal (Gear Icon)**
  - Paste your **Google Apps Script Web App URL**
  - Enter your **4-digit PIN**
  - Set your preferred **IDR → THB** conversion rate (default `0.0022`)
  - Saved locally in `localStorage` so secrets are never committed to GitHub

## Deploy to Cloudflare Pages

1. Go to Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Select `almeralanaputra-art/almer-expense-tracker`.
3. Build settings:
   - **Framework preset**: `None`
   - **Build command**: *(leave empty)*
   - **Build output directory**: `/`
4. Click **Save and Deploy**.

## Google Apps Script Endpoint Contract

- **POST** `${url}` with `Content-Type: text/plain;charset=utf-8` (avoids CORS preflight issues):
  ```json
  {
    "pin": "1234",
    "date": "2026-12-26",
    "category": "Food",
    "note": "Pad Kra Pao",
    "amount": 120,
    "currency": "THB",
    "idrToThbRate": 0.0022
  }
  ```
- **GET** `${url}?pin=<encoded_pin>` returning JSON such as:
  ```json
  {
    "ok": true,
    "monthlyTotal": 4250.5,
    "recent": [
      {
        "date": "2026-12-26",
        "category": "Food",
        "note": "Pad Kra Pao",
        "amount": 120,
        "currency": "THB",
        "thbAmount": 120
      }
    ]
  }
  ```
