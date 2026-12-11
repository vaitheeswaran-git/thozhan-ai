# THOZHAN AI — Your Intelligent AI Companion

A futuristic, responsive, full-stack AI companion SaaS web application built with a secure multi-provider backend and a modular glassmorphism dark-navy UI.

## Key Features
- **Main AI Chat Workspace**: Animated THOZHAN AI logo, welcome prompt cards, SSE token streaming, conversation context retention, Markdown + syntax-highlighted code blocks, copy/regenerate/like/dislike/stop controls, file & image attachments, and Web Speech voice dictation.
- **Collapsible Sidebar**: New Chat, live conversation search, pinned & recent chats (rename/delete/pin), AI Tools navigation, Settings, and User Profile.
- **AI Model Selector**: Switch between **Thozhan Smart**, **Thozhan Fast**, **Thozhan Reasoning**, and **Thozhan Creative**, with live **Connected** vs **Demo Placeholder** badges.
- **Security First**: API keys (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`) live strictly on the backend (`.env` locally or Vercel Environment Variables in production) and are never exposed to frontend code.
- **Dedicated AI Tools**:
  - **Thozhan Image Studio**: Text-to-image prompts, style presets, aspect ratios (`1:1`, `16:9`, `9:16`, `4:3`, `3:4`), gallery, and PNG downloads.
  - **Thozhan Document AI**: Upload `.pdf`, `.txt`, `.md`, `.csv`, `.json` files to summarize, extract key info, generate study notes, explain concepts, and ask questions.
  - **Thozhan Web Research**: Topic research with depth modes, source cards, structured report sections, and `.md` export.
  - **Thozhan Code Assistant**: Generate, debug, and explain code across 11 languages.
  - **Prompt Library**: Curated and custom reusable prompts with one-click chat launch.

## Deploy to Vercel
This project is pre-configured for Vercel with static hosting from `public/` and Node.js Serverless Functions under `api/` (`vercel.json`).

1. Push the `thozhan-ai` folder to a Git repository (GitHub, GitLab, or Bitbucket) — or deploy directly with the Vercel CLI (`npx vercel`).
2. In Vercel:
   - **Framework Preset**: `Other` (leave **Build Command** empty; Vercel automatically serves `public/` and deploys `api/`).
   - **Environment Variables** (optional — add any provider key you want enabled in production):
     - `OPENAI_API_KEY`
     - `GEMINI_API_KEY`
     - `ANTHROPIC_API_KEY`
3. Deploy! Without any API keys, THOZHAN AI automatically runs in **Demo Placeholder** mode; as soon as you add one or more keys in Vercel Environment Variables and redeploy, matching models automatically switch to **Connected** live mode.

## Quick Start (Local Windows)
1. Optionally copy `.env.example` to `.env` and add one or more provider API keys.
2. Run:
   ```powershell
   .\start.ps1
   ```
3. Open `http://localhost:3456` in your browser.
