# Deploying Inspire Broadband CRM

This guide is written for a small-office IT admin — someone comfortable with a terminal, but not necessarily a professional developer. It walks through everything needed to run the CRM on a real server: a spare office PC, a rented VPS, or a cloud VM.

The whole app runs as three Docker containers, managed by one `docker compose` command:

- **db** — PostgreSQL, where all data lives.
- **app** — the Next.js CRM application itself.
- **proxy** — Caddy, a reverse proxy that handles HTTPS and is the only thing exposed to the network (ports 80/443). `app` and `db` are not reachable directly from outside the server.

Read the whole "Choose your deployment shape" section before you start — it affects a value you set early on.

---

## 1. Install Docker

You need **Docker Engine** and the **Docker Compose plugin** on the server that will run the CRM.

- **Linux (Ubuntu/Debian)**: follow Docker's official install guide at <https://docs.docker.com/engine/install/ubuntu/> (or the Debian equivalent). After installing, add your user to the `docker` group so you don't need `sudo` for every command:
  ```bash
  sudo usermod -aG docker $USER
  ```
  Log out and back in for that to take effect.
- **Windows/Mac (for testing only — not recommended for the real office server)**: install Docker Desktop from <https://www.docker.com/products/docker-desktop/>.

Verify the install:

```bash
docker --version
docker compose version
```

Both commands should print a version number. If `docker compose version` fails but `docker-compose --version` (with a hyphen) works, you have the older standalone tool — every command below still works, just replace `docker compose` with `docker-compose`.

## 2. Get the code onto the server

Copy the repository onto the server, either by cloning it with git or by copying the project folder over (e.g. `scp` / a USB drive). Then move into that folder:

```bash
cd inspire-broadband-crm
```

Everything below assumes your terminal is inside this folder.

## 3. Choose your deployment shape

This app supports two ways of being reached, and you need to pick one before configuring `.env`. Both use HTTPS — the only difference is where the certificate comes from.

**Option A — Public domain (recommended if you have one).** You own a domain name (e.g. `crm.yourcompany.com`) and can point its DNS `A` record at this server's public IP address, and the server's ports 80 and 443 are reachable from the internet. Caddy will automatically obtain and renew a real, trusted certificate from Let's Encrypt — no certificate management on your part, and no browser warnings for staff.

> **Firewall note for a public VPS/cloud server:** `docker-compose.yml` publishes the `db` service's port (`${DB_PORT:-5432}`, default `5432`) to the host on **all interfaces**, not just `localhost` — that's intentional so the backup commands in this guide (`docker exec`/`pg_dump`, run from the host) can reach it. On a machine with only a private LAN interface that's harmless, but on a public VPS it means Postgres itself would be reachable from the internet unless you add a firewall rule. Either block port 5432 from external hosts (e.g. `ufw deny 5432` or your cloud provider's security-group equivalent, allowing only `localhost`/internal traffic) or remove the `ports:` mapping under `db` in `docker-compose.yml` entirely if you never need to reach Postgres from outside the container network.

**Option B — LAN-only, no public domain (typical for an on-prem ISP office server).** The server only has an internal IP (e.g. `192.168.1.10`) or an internal hostname, with no public DNS and no internet-facing ports. Caddy will issue its own self-signed certificate instead. Staff browsers will show a "connection not private" warning the first time they visit, unless you install Caddy's certificate as a trusted authority on office machines (a short one-time step, covered below).

Decide which one applies to you now — you'll need it for both `.env` and (for Option B only) `Caddyfile`.

## 4. Configure `.env`

Copy the example file:

```bash
cp .env.example .env
```

Open `.env` in a text editor and fill in each value:

- **`POSTGRES_PASSWORD`** — set this to a long random password. Do not use the `crm` placeholder in production. `POSTGRES_USER`/`POSTGRES_DB` can stay as `crm` unless you have a reason to change them.
- **`AUTH_SECRET`** — the key Auth.js uses to sign login sessions. Generate one with:
  ```bash
  openssl rand -base64 32
  ```
  Paste the output as the value of `AUTH_SECRET`. Do not reuse the placeholder — anyone who knows it can forge login sessions.
- **`AUTH_URL`** and **`DOMAIN`** — these must both point at the same host and match your choice in step 3:
  - Option A (public domain): `AUTH_URL=https://crm.yourcompany.com` and `DOMAIN=crm.yourcompany.com`.
  - Option B (LAN-only): `AUTH_URL=https://192.168.1.10` (or your internal hostname) and `DOMAIN=192.168.1.10` (must match exactly).
- **`DB_PORT`** — you can leave this commented out unless port 5432 on the server is already in use by something else. It only controls whether Postgres is reachable from the host machine directly (useful for running backup commands or connecting a DB client); the `app` container always reaches `db` over Docker's internal network regardless of this setting.
- **`TZ`** — leave as `Asia/Dhaka` (the default) unless you're deploying for a different timezone. This sets the `app` container's runtime timezone, which the app relies on for computing "today" (follow-ups, report date ranges, default target month, etc.) — without it, the server defaults to UTC and "today" would be a day behind real Bangladesh-local time between midnight and 6 AM.

If you're on **Option B (LAN-only)**, also open `Caddyfile` and uncomment the `tls internal` line inside the `{$DOMAIN} { ... }` block (remove the leading `#`). Leave it commented out for Option A.

## 5. Start the stack

```bash
docker compose up -d
```

The first run will download the Postgres and Caddy images and build the app image — expect this to take a few minutes. Docker Compose starts `db` first, waits for it to report healthy, then starts `app` (which automatically applies database migrations and seeds baseline data — see step 6), then starts `proxy`.

Check that all three containers are up:

```bash
docker compose ps
```

You should see `db`, `app`, and `proxy` all listed with a status of `Up` (or `Up (healthy)` for `db`).

If something looks wrong, check the app's logs:

```bash
docker compose logs app
```

## 6. What happens automatically on startup

Every time the `app` container starts (first run and every restart), it runs two steps before the web server comes up:

1. **`prisma migrate deploy`** — applies any database schema changes that haven't been applied yet. Safe to run repeatedly; it's a no-op if the database is already up to date.
2. **`prisma db seed`** — makes sure the baseline roles/permissions exist, and creates the default `admin` account **only if no admin user exists yet**. It never touches an existing admin's password, and — as of this fix — it never touches an existing role's permissions either: re-seeding only fills in a permission row that's missing (e.g. for a brand-new feature added by an update), it never resets one that already exists. Any edits made through the Role Management screen survive every container restart and every `docker compose up`.

You'll see both steps logged in `docker compose logs app`, followed by `Ready` once the Next.js server is listening.

## 7. First login

Visit the site in a browser:

- Option A: `https://crm.yourcompany.com`
- Option B: `https://192.168.1.10` (or your internal hostname/IP) — click through the "connection not private" warning, or install the certificate first (see step 8 below) to avoid it.

Log in with the seeded default account:

- **Username:** `admin`
- **Password:** `admin123`

You will be redirected immediately to a **forced password change** screen — the app will not let you use the app with the default password. Set a strong password here before doing anything else. This only happens once per account; after changing it, subsequent logins go straight to the dashboard.

## 8. (Option B only) Trust the self-signed certificate office-wide

To avoid every staff member seeing a browser warning, you can install Caddy's local certificate authority as a trusted root on office machines:

1. Export the certificate from the running proxy container:
   ```bash
   docker compose exec proxy cat /data/caddy/pki/authorities/local/root.crt > inspire-crm-root-ca.crt
   ```
2. Copy `inspire-crm-root-ca.crt` to each staff machine and install it as a trusted root certificate authority:
   - **Windows:** double-click the file → "Install Certificate" → "Local Machine" → "Place all certificates in the following store" → "Trusted Root Certification Authorities".
   - **macOS:** double-click the file to open it in Keychain Access, find it under "System" or "login", double-click it, expand "Trust", and set "When using this certificate" to "Always Trust".
   - **Linux (Ubuntu/Debian):** copy it to `/usr/local/share/ca-certificates/inspire-crm-root-ca.crt` and run `sudo update-ca-certificates`.
3. Restart the browser on each machine. The warning should be gone.

This is a one-time step per machine. If you ever tear down the `proxy` container's data volume (`caddy_data`), Caddy will generate a new local CA and you'll need to redistribute the certificate.

---

## Backups

The app has a convenience **in-app JSON export/import** (under Admin, gated to Admin-only users) that lets an admin download a full snapshot of the database as a JSON file from the browser, and restore from one. That feature is useful for quick manual exports (e.g. before a risky change) but is **not** the deployment's backup strategy — it requires a human to remember to click a button, and downloads through the browser.

The authoritative backup mechanism for a real deployment is a scheduled `pg_dump` on the host, described below. Set this up as soon as you go live.

### Set up the daily backup

1. Create a folder to hold backups, e.g.:
   ```bash
   mkdir -p /opt/inspire-crm-backups
   ```
2. Add a crontab entry on the host server to run nightly (edit with `crontab -e`):
   ```cron
   0 2 * * * cd /path/to/inspire-broadband-crm && docker compose exec -T db pg_dump -U crm --clean --if-exists crm | gzip > /opt/inspire-crm-backups/backup-$(date +\%F).sql.gz
   ```
   Adjust `/path/to/inspire-broadband-crm` to the actual path where you deployed the repo, and `crm`/`crm` to your actual `POSTGRES_USER`/`POSTGRES_DB` if you changed them from the defaults. This runs every night at 2 AM and writes a compressed dump named e.g. `backup-2026-08-19.sql.gz`.

   The `--clean --if-exists` flags make the dump **self-cleaning**: it includes `DROP TABLE IF EXISTS` (and similar) statements before each `CREATE`, so restoring it into a database that already has the old schema/data in place — the normal case, since the `db` container and its volume are usually still there when you need to restore — just works, without a separate manual step to wipe the database first.
3. **Retention** — keep the last 14 daily dumps and delete anything older, so backups don't slowly fill the disk. Add a second cron line right after the one above:
   ```cron
   5 2 * * * find /opt/inspire-crm-backups -name 'backup-*.sql.gz' -mtime +14 -delete
   ```
4. **Off-site copy** — periodically copy the `/opt/inspire-crm-backups` folder somewhere off this physical machine (another server, cloud storage, an external drive). A backup that lives only on the machine it protects doesn't protect against that machine failing.

### Restore procedure

Use this if the database is corrupted, data was lost, or you're migrating to new hardware. **This replaces all current data with the backup's contents — make sure you have the right file.**

```bash
cd /path/to/inspire-broadband-crm

# 1. Stop the app so nothing writes to the database mid-restore.
docker compose stop app

# 2. Load the backup into the running Postgres container. Because the
#    backup was taken with --clean --if-exists (see above), this single
#    command drops and recreates everything from the dump — you do not
#    need to manually wipe the database first.
gunzip -c /opt/inspire-crm-backups/backup-2026-08-19.sql.gz | docker compose exec -T db psql -U crm crm

# 3. Bring the app back up.
docker compose up -d app
```

Verify the restore by logging in and checking that recent data looks right. If you're restoring onto a completely fresh server (new hardware, disaster recovery), run `docker compose up -d` first to create an empty database, then `docker compose stop app` before step 2, then continue as above — the `db` container needs to exist and be running before `psql` can connect to it.

If you ever restore from an **older backup that was taken without `--clean --if-exists`** (e.g. one made before this guide recommended those flags), plain `psql` will fail with `relation "X" already exists` errors on a database that still has the old schema in place. In that case, reset the schema first: `docker compose exec -T db psql -U crm -d crm -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"` — then run step 2 as above.

## Updating to a new version

When a new version of the code is available (e.g. after `git pull`):

```bash
git pull
docker compose build app
docker compose up -d
```

Rebuilding only touches the `app` image — `db` and `proxy` are untouched and keep running. The new `app` container's startup will automatically apply any new database migrations (step 6 above) before it starts serving requests, so there's no separate migration step to remember. Existing data in the `db` volume is not affected by rebuilding or restarting `app`.

If you want to be extra cautious before a major update, take a manual backup first (see the `pg_dump` command above) even though the nightly cron already covers you.

## Troubleshooting

- **`docker compose ps` shows `app` restarting in a loop:** check `docker compose logs app` — this is almost always either a database connection problem (check `DATABASE_URL` is correct and `db` is healthy) or a migration failure.
- **Login page loads but logging in fails / redirects loop:** double check `AUTH_URL` and `DOMAIN` in `.env` match each other and match the actual host you're browsing to (including `https://`). A mismatch here is the most common cause of broken login behind the reverse proxy.
- **Browser can't reach the site at all:** confirm ports 80/443 are open on the server's firewall, and (Option A only) that DNS for your domain actually resolves to this server's IP.
- **Certificate warnings won't go away (Option B):** make sure `tls internal` is uncommented in `Caddyfile` and that `DOMAIN` in `.env` exactly matches the host/IP you're browsing to — Caddy issues the certificate for the exact name in `DOMAIN`.
