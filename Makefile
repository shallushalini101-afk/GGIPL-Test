# ==============================================================================
# Enterprise-Grade Docker Compose Makefile
# Implements the Base + Override pattern for precise environment control.
# ==============================================================================

# Variables
# ------------------------------------------------------------------------------
DC=docker compose
BASE=-f docker-compose.yml
DEV=-f docker-compose.dev.yml
PROD=-f docker-compose.prod.yml

# Help
# ------------------------------------------------------------------------------
.PHONY: help
help:
	@echo "Available commands:"
	@echo "  make dev              - Start development stack (hot-reload)"
	@echo "  make dev-build        - Rebuild and start development stack"
	@echo "  make prod             - Start production stack"
	@echo "  make prod-build       - Rebuild and start production stack"
	@echo "  make build            - Build base images ONLY"
	@echo "  make down             - Stop all running containers and networks"
	@echo "  make ps               - List running containers"
	@echo "  make logs             - Follow development logs"
	@echo "  make logs-prod        - Follow production logs"
	@echo "  make clean            - Remove unused Docker resources"

# Development Operations
# ------------------------------------------------------------------------------
.PHONY: dev dev-build
dev:
	$(DC) $(BASE) $(DEV) up -d

dev-build:
	$(DC) $(BASE) $(DEV) up -d --build

# Production Operations
# ------------------------------------------------------------------------------
.PHONY: prod prod-build
prod:
	$(DC) $(BASE) $(PROD) up -d

prod-build:
	$(DC) $(BASE) $(PROD) up -d --build

# Base Operations
# ------------------------------------------------------------------------------
.PHONY: build down ps logs logs-prod clean
build:
	$(DC) $(BASE) build

down:
	$(DC) down

ps:
	$(DC) ps

logs:
	$(DC) $(BASE) $(DEV) logs -f

logs-prod:
	$(DC) $(BASE) $(PROD) logs -f

clean:
	docker system prune -f
