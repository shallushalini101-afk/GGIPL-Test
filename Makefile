# --- Variables ---
DEV_COMPOSE=docker compose -f docker-compose.dev.yml
PROD_COMPOSE=docker compose -f docker-compose.yml

# --- Help ---
.PHONY: help
help:
	@echo "Available commands:"
	@echo "  make dev              - Start development stack (hot-reload)"
	@echo "  make dev-build        - Rebuild and start development stack"
	@echo "  make dev-logs-api     - Follow API logs in development"
	@echo "  make dev-logs-web     - Follow Web logs in development"
	@echo "  make dev-logs-db      - Follow Database logs in development"
	@echo "  make prod             - Start production stack"
	@echo "  make prod-build       - Rebuild and start production stack"
	@echo "  make down             - Stop all containers (keeps volumes)"
	@echo "  make ps               - List running containers"
	@echo "  make logs             - Follow all production logs"
	@echo "  make logs-api         - Follow API logs in production"
	@echo "  make logs-web         - Follow Web logs in production"
	@echo "  make logs-db          - Follow Database logs in production"
	@echo "  make reset-db         - DANGEROUS: Wipes dev DB volumes and restarts (requires CONFIRM=YES)"

# --- Development ---
.PHONY: dev
dev:
	$(DEV_COMPOSE) up -d

.PHONY: dev-build
dev-build:
	$(DEV_COMPOSE) up -d --build

.PHONY: dev-logs-api
dev-logs-api:
	$(DEV_COMPOSE) logs -f api

.PHONY: dev-logs-web
dev-logs-web:
	$(DEV_COMPOSE) logs -f web

.PHONY: dev-logs-db
dev-logs-db:
	$(DEV_COMPOSE) logs -f db

# --- Production ---
.PHONY: prod
prod:
	$(PROD_COMPOSE) up -d

.PHONY: prod-build
prod-build:
	$(PROD_COMPOSE) up -d --build

# --- General ---
.PHONY: down
down:
	$(PROD_COMPOSE) down

.PHONY: ps
ps:
	$(PROD_COMPOSE) ps

.PHONY: logs
logs:
	$(PROD_COMPOSE) logs -f

.PHONY: logs-api
logs-api:
	$(PROD_COMPOSE) logs -f api

.PHONY: logs-web
logs-web:
	$(PROD_COMPOSE) logs -f web

# --- Dangerous (Dev Only) ---
.PHONY: reset-db
reset-db:
	@if [ "$(CONFIRM)" != "YES" ]; then \
		echo "WARNING: This will delete development database volumes and data."; \
		echo "To proceed, run: make reset-db CONFIRM=YES"; \
		exit 1; \
	fi
	$(DEV_COMPOSE) down -v
	$(DEV_COMPOSE) up -d --build
