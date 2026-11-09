# Company-to-Customer Communication Platform

A monorepo containing the **mobile app** (React Native + Expo) and **backend API** (Node.js + Express) for the Company-to-Customer Communication Platform.

---

## Repository Structure

```
company-communication-platform/
├── mobile/          # React Native + Expo + TypeScript (Expo Router)
├── backend/         # Node.js + Express + TypeScript REST API
├── docs/            # Architecture diagrams, API specs, etc.
├── .gitignore
└── README.md
```

---

## Prerequisites

| Tool | Version |
|------|---------|
| Node.js | ≥ 18.x |
| pnpm | ≥ 8.x |
| Expo CLI | latest (via `pnpm`) |

Install pnpm globally if you haven't already:
```bash
npm install -g pnpm
```

---

## Getting Started

### 1. Clone the repository

```bash
git clone <repo-url>
cd company-communication-platform
```

### 2. Set up the Backend

```bash
cd backend
pnpm install
cp .env.example .env      # fill in your values
pnpm dev                  # starts dev server with hot-reload on port 3000
```

### 3. Set up the Mobile App

```bash
cd mobile
pnpm install
cp .env.example .env      # fill in your values
pnpm start                # opens the Expo dev client (scan QR with Expo Go)
```

---

## Environment Variables

Each application has its own `.env.example` file documenting the required variables.  
**Never commit `.env` files** — they are listed in `.gitignore`.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Mobile | React Native, Expo SDK, TypeScript, Expo Router |
| Backend | Node.js, Express, TypeScript, Mongoose |
| Database | MongoDB |
| Package Manager | pnpm |

---

## Scripts Reference

### Backend (`backend/`)
| Script | Description |
|--------|-------------|
| `pnpm dev` | Start dev server with nodemon + ts-node |
| `pnpm build` | Compile TypeScript to `dist/` |
| `pnpm start` | Run compiled production build |

### Mobile (`mobile/`)
| Script | Description |
|--------|-------------|
| `pnpm start` | Start Expo dev server |
| `pnpm android` | Open on Android emulator / device |
| `pnpm ios` | Open on iOS simulator / device |
| `pnpm web` | Open in browser |
