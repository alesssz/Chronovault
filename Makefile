# =============================================================================
# Chronovault — project commands
# Usage: make <command>     (make help for the full list)
# On Windows: run from Git Bash (GNU Make: winget install ezwinports.make) or WSL.
# New computer: make doctor (or node scripts/doctor.mjs) lists what is missing.
# =============================================================================

SHELL := bash
.DEFAULT_GOAL := help
.PHONY: help local docker stop docker-stop docker-logs phone-setup phone phone-mirror responsive setup hooks install env dev build preview \
        db-start db-stop db-status db-reset db-reset-database storage-clean db-migrate db-types db-types-check db-migration db-lint db-advisors db-test db-studio \
        db-link db-push lint lint-fix typecheck test test-unit test-nuxt test-e2e test-coverage \
        check ci clean clean-all merge doctor audit github-check r2-check urls

PNPM     := pnpm
SUPABASE := $(PNPM) exec supabase

# ✔ ✖ ▸ as bash escapes: Windows' make garbles the non-ASCII characters of a command.
OK   := $$'\xe2\x9c\x94'
FAIL := $$'\xe2\x9c\x96'
STEP := $$'\xe2\x96\xb8'

help: ## Show this list
	@echo "Chronovault - available commands:"
	@grep -hE '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'

# --- One-command start --------------------------------------------------------
# The app is two pieces:
#   1. Supabase, always in Docker: database, sign-in, covers and audio;
#   2. Nuxt: the pages AND the API (server/api) in one process, no separate API server.
# `make local` runs piece 2 on this computer with hot reload: the way to develop.
# `make docker` runs piece 2 as the production build in a container: to try the
# build only (no hot reload, rebuild after every change).

local: ## Develop: Supabase in Docker, then Nuxt (pages + API) here with hot reload (http://localhost:3100)
	$(PNPM) local

docker: ## Try the production build: Supabase + the app in a container, no hot reload (http://localhost:8180)
	$(PNPM) docker

stop: ## Stop the app container and Supabase (data is kept)
	$(PNPM) stop

docker-stop: ## Stop only the app container of `make docker` (Supabase keeps running)
	docker compose stop app

docker-logs: ## Follow the logs of the app container
	docker compose logs -f app

# --- Phone screens --------------------------------------------------------------
# Three ways to see the app of `make local` as a phone shows it (docs 11.8):
#   phone          the real phone (Android, USB), its own Chrome;
#   phone-mirror   the same, its screen in a window here (scrcpy), driven with the mouse and keyboard;
#   responsive     no phone: Responsively App draws the pages at several phone and tablet sizes at once.
# `phone-setup` installs what they need.
#
# `phone`: adb forwards the phone's ports 3100 (the app) and 54321 (Supabase's API,
# [api] in supabase/config.toml: sign-in, covers, audio) to this computer's, so the
# phone opens its own http://localhost:3100. Its own localhost on purpose: the app
# tells the browser that Supabase is at 127.0.0.1, and a browser grants localhost
# what it refuses a plain http:// address on the network (the share sheet, the
# screen wake lock). The forwarding ends with the cable; the phone's permission stays.
#
# adb's server is started on its own: started by get-state, it would mix its messages
# into the state. A phone it has just found is "offline" for a moment, hence the wait.

phone-setup: ## Install what the phone commands need and this computer lacks: adb, scrcpy, Responsively App
	$(PNPM) phone:setup

phone: ## Open the app of `make local` on an Android phone on USB (run again after plugging it back in)
	@command -v adb > /dev/null || { echo $(FAIL)" adb not found: make phone-setup installs it (then open a new terminal)"; exit 1; }
	@adb start-server > /dev/null 2>&1; \
	state=$$(adb get-state 2>&1); \
	for try in 1 2 3 4 5; do \
		case "$$state" in *offline*) sleep 1; state=$$(adb get-state 2>&1);; *) break;; esac; \
	done; \
	if [ "$$state" != "device" ]; then \
		echo $(FAIL)" No phone ready: $$state"; \
		echo "  Plug it in unlocked, with USB debugging on, and allow this computer on the phone (docs 11.8)."; \
		exit 1; \
	fi
	@adb reverse tcp:3100 tcp:3100 > /dev/null
	@adb reverse tcp:54321 tcp:54321 > /dev/null
	@echo $(OK)" On the phone, in Chrome: http://localhost:3100 (until the cable is unplugged)"

# --stay-awake: the phone's screen stays on while it is mirrored and plugged in.
# scrcpy ends with 2 when the phone goes away while mirrored (the cable, a USB reset):
# said in words, any other failure passed on.
phone-mirror: ## The same, with the phone's screen in a window here, its sound too (scrcpy; closing the window ends it)
	@command -v scrcpy > /dev/null || { echo $(FAIL)" scrcpy not found: make phone-setup installs it (then open a new terminal)"; exit 1; }
	@$(MAKE) --no-print-directory phone
	@scrcpy --window-title "Chronovault - phone" --stay-awake; status=$$?; \
	if [ $$status -eq 2 ]; then echo $(FAIL)" The phone was disconnected: plug it back in, then make phone-mirror"; exit 1; fi; \
	exit $$status

# Opened by name on macOS (`open`), by the command phone-setup adds on Linux; on Windows
# it is started from the Start menu. An AppImage needs FUSE, unless told to extract itself.
responsive: ## Responsively App: the pages at several phone and tablet sizes side by side, no phone needed
	@if [ "$$(uname)" = Darwin ]; then \
		open -Ra ResponsivelyApp 2> /dev/null || { echo $(FAIL)" Responsively App not found: make phone-setup installs it"; exit 1; }; \
		open -a ResponsivelyApp; \
	elif command -v responsively > /dev/null; then \
		APPIMAGE_EXTRACT_AND_RUN=1 nohup responsively > /dev/null 2>&1 & \
	else \
		echo $(STEP)" Start Responsively App from the system's menu (make phone-setup installs it)."; \
	fi
	@echo $(OK)" In its address bar: http://localhost:3100"

# --- Setup --------------------------------------------------------------------

doctor: ## Check this computer's prerequisites (Node, pnpm, Docker…) and print the fixes
	node scripts/doctor.mjs

setup: hooks install db-start env db-types ## First run: commit hook, dependencies, local DB, .env, types
	@echo ""
	@echo $(OK)" Ready. Start the app with: make dev (Nuxt, pages + API; Supabase is already up)"
	@echo "  Demo user: demo@chronovault.local / chronovault"

# The hook refuses a commit from any email but the GitHub noreply one: the repository is public.
hooks: ## Turn on the repository's git hooks (.githooks)
	git config core.hooksPath .githooks

install: ## Install dependencies
	$(PNPM) install

env: ## Create/update .env from the local Supabase stack
	$(PNPM) env:local

# --- Development --------------------------------------------------------------

dev: ## Start Nuxt in development (http://localhost:3100)
	$(PNPM) dev

build: ## Production build
	$(PNPM) build

preview: build ## Run the production build locally (http://localhost:3100)
	$(PNPM) preview

# --- Database (local Supabase, requires Docker) -------------------------------

db-start: ## Start Postgres, Auth and Storage in Docker (this computer only)
	$(PNPM) db:start

db-stop: ## Stop the local Supabase stack
	$(SUPABASE) stop

db-status: ## Show URLs and keys of the local stack
	$(SUPABASE) status

# Each reset asks first; `yes=1` answers for it (make db-reset yes=1 → --yes).
db-reset: ## Start the local data afresh: database (migrations + seed) AND uploaded files (deletes everything!)
	$(PNPM) db:reset $(if $(yes),--yes)

db-reset-database: ## Recreate the local DB only (deletes accounts and tracks); the files stay, for storage-clean
	$(PNPM) db:reset:database $(if $(yes),--yes)

storage-clean: ## Delete the local files no database object points to; the database and the files in use stay
	$(PNPM) storage:clean $(if $(yes),--yes)

db-migrate: ## Apply new migrations to the local DB, keeping its data
	$(PNPM) db:migrate

db-types: ## Regenerate TypeScript types from the schema
	$(PNPM) db:types

db-types-check: ## Fail when the committed types differ from the schema (run by CI)
	$(PNPM) db:types:check

db-migration: ## New migration: make db-migration name=description
	@test -n "$(name)" || { echo "Usage: make db-migration name=description"; exit 1; }
	$(SUPABASE) migration new $(name)

db-lint: ## Type check of the SQL functions (plpgsql); fails on any warning
	$(PNPM) db:lint

db-advisors: ## Supabase's security and performance advisors; fails on warnings
	$(PNPM) db:advisors

db-test: ## pgTAP tests for RLS and constraints
	$(PNPM) test:db

db-studio: ## Supabase Studio address
	@echo "Supabase Studio: http://127.0.0.1:54323"

db-link: ## Link the remote Supabase project: make db-link ref=<project-ref>
	@test -n "$(ref)" || { echo "Usage: make db-link ref=<project-ref>"; exit 1; }
	$(SUPABASE) link --project-ref $(ref)

db-push: ## Apply migrations to the linked remote project (asks first)
	$(SUPABASE) db push --remote

# --- Quality and tests --------------------------------------------------------

lint: ## ESLint
	$(PNPM) lint

lint-fix: ## ESLint with automatic fixes
	$(PNPM) lint:fix

typecheck: ## Type checking (vue-tsc)
	$(PNPM) typecheck

test: ## Unit and component tests (Vitest)
	$(PNPM) test

test-unit: ## Unit tests only
	$(PNPM) test:unit

test-nuxt: ## Component tests only (Nuxt environment)
	$(PNPM) test:nuxt

test-e2e: ## End-to-end tests (Playwright, requires db-start; installs its Chromium when missing)
	$(PNPM) exec playwright install chromium
	$(PNPM) test:e2e

test-coverage: ## Tests with a coverage report; fails below the floors in vitest.config.ts
	$(PNPM) test:coverage

check: lint typecheck test-coverage ## Quick checks before a commit (tests with the coverage floors)

ci: check db-lint db-advisors db-types-check db-test test-e2e ## Everything the CI runs

audit: ## Known vulnerabilities in the packages (report only, changes nothing)
	$(PNPM) audit

github-check: ## The repository's settings on GitHub and its last runs, against the ones decided (needs gh)
	$(PNPM) github:check

# The deployed site (README): the bucket's CORS must let it upload and stream. Another deployment
# passes its own: make r2-check site=https://<your-domain>.
site ?= https://chronovault-music.vercel.app

r2-check: ## The R2 token in .env.r2: upload, streaming, delete, CORS from localhost and the site (site=... for another)
	$(PNPM) r2:check http://localhost:3100 $(site)

urls: ## The main addresses: local app, Studio, Mailpit; the site, Supabase, Cloudflare R2, Vercel, GitHub
	@$(PNPM) --silent urls $(site)

# --- Git ----------------------------------------------------------------------

# Make treats anything starting with "--" as one of its own options, so the
# script's --yes cannot be written after the target: it is a variable instead
# (make merge yes=1 → pnpm merge:main --yes; make merge checks=0 → --no-checks).
merge: ## Run pnpm check, open a pull request, have it merged into main once CI passes (asks first; yes=1 skips the question, checks=0 the checks), delete the branch
	$(PNPM) merge:main $(if $(yes),--yes) $(if $(filter 0,$(checks)),--no-checks)

# --- Cleanup ------------------------------------------------------------------

clean: ## Remove builds and reports
	rm -rf .nuxt .output .data coverage playwright-report test-results

clean-all: clean ## Also remove node_modules
	rm -rf node_modules
