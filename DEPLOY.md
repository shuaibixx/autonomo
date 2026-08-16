# ---------- Deployment quick-start ----------
# Render.com (free, no credit card, auto HTTPS)
#
# 1. Push this folder to a GitHub repo:
#      git init && git add . && git commit -m "autonomo" 
#      git branch -M main
#      git remote add origin https://github.com/<你>/autonomo.git
#      git push -u origin main
# 2. Open https://dashboard.render.com -> New -> Blueprint
#    -> connect the repo -> Render reads render.yaml -> Deploy
# 3. Env vars (Render dashboard -> project -> Environment):
#      ADMIN_TOKEN, RAPIDAPI_SECRET, LLM_API_KEY, STRIPE_* (fill only what you have)
# 4. Your public URL: https://autonomo.onrender.com
#    Verify: curl https://autonomo.onrender.com/health
# 5. Keep it awake (free tier sleeps after 15 min idle):
#    https://uptimerobot.com free monitor -> ping /health every 5 minutes
#
# NOTE: the free-tier filesystem is ephemeral (ledger.json resets on redeploy).
# Fine for launch; switch ledger to a free hosted SQLite (e.g. Turso) before
# real money flows — ask Autonomo to do it.
