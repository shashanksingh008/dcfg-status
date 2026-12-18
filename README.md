# DCFG system status

The page at https://status.dcfg.net. It is separate from the website on purpose: it still works when the website or DigitalOcean is down.

- `check.mjs` runs every 5 minutes on GitHub (`.github/workflows/check.yml`). It checks the website, member search (the backend and its database), trying each address twice, and saves the result on the branch `data`.
- `index.html` shows the result in DCFG's colours: the current state, 90 days of uptime and the incidents of the last 7 days.
- `status.js` holds the calculations; `npm test` tests them.

Cost: nothing. GitHub Pages and the checks are free for a public repository. It holds no secrets: the addresses it checks are public.

Setup: Settings → Pages → deploy from the branch `main`, folder `/`; custom domain `status.dcfg.net`. At Register.com: CNAME `status` → `shashanksingh008.github.io`.

GitHub turns off timed checks in a public repository after 60 days without any change. The live checks in DCFGBackend warn when that happens; a small change here starts them again.

To try the page locally with other saved checks: `index.html?data=<address of a status.json>`.
