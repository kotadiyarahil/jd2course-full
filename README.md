# JD2Course — AI Learning & Career Dashboard

Turn any job description into a structured learning course, skill matrix, narrated AI slide lessons, and a live classroom with an `@ai` tutor.

## Folder Structure
```text
.
├── .github/workflows/ci.yml   # GitHub Actions syntax & install verification
├── .env.example               # Environment variables template
├── .gitignore                 # Ignores node_modules and .env files
├── package.json               # Project dependencies & scripts
├── server.js                  # Express API, auth routes, progress tracker & WebSocket live room
├── agents.js                  # 5-Agent pipeline powered by Google Gemini (@google/genai)
├── auth.js                    # Password hashing, session cookies & rate limiting
├── db.js                      # In-memory user store
├── payments.js                # Checkout & currency configuration
└── public/
    ├── index.html             # SaaS Dashboard UI
    ├── styles.css             # Dark-mode responsive dashboard styles
    └── app.js                 # Frontend state, polling, speech synthesis & WebSocket chat
```

## Quick Start
```bash
npm install
cp .env.example .env
# Add your GEMINI_API_KEY inside .env
npm start
```
Open `http://localhost:3000` in your browser.
