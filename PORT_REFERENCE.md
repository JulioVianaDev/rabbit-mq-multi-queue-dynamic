# 🔌 Port Reference Guide

This document lists all ports used in the local testing setup.

## 📋 Port Summary Table

| Service | Port | Protocol | URL | Purpose |
|---------|------|----------|-----|---------|
| **RabbitMQ AMQP** | 5672 | TCP | `amqp://localhost:5672` | Message queue connection |
| **RabbitMQ Management** | 15672 | HTTP | http://localhost:15672 | Web UI for RabbitMQ |
| **Prometheus** | 9090 | HTTP | http://localhost:9090 | Metrics database UI |
| **Grafana** | 3001 | HTTP | http://localhost:3001 | Dashboard visualization |
| **OpenTelemetry HTTP** | 4318 | HTTP | http://localhost:4318 | OTLP HTTP endpoint |
| **OpenTelemetry gRPC** | 4317 | gRPC | `localhost:4317` | OTLP gRPC endpoint |
| **OTel Metrics** | 8889 | HTTP | http://localhost:8889/metrics | Prometheus metrics export |
| **NestJS Backend** | 3000 | HTTP | http://localhost:3000 | Backend API (if exposed) |

## 🔍 Detailed Port Information

### RabbitMQ (5672, 15672)

**AMQP Port (5672):**
- Used by: NestJS backend, load test script
- Connection string: `amqp://admin:admin@localhost:5672`
- Purpose: Message queue protocol

**Management UI (15672):**
- Access: http://localhost:15672
- Credentials: `admin` / `admin`
- Purpose: Monitor queues, connections, messages

### Prometheus (9090)

- Access: http://localhost:9090
- Purpose: Query metrics, check targets, view time-series data
- Key pages:
  - `/targets` - Check if collectors are working
  - `/graph` - Query metrics
  - `/alerts` - View alerts

### Grafana (3001)

- Access: http://localhost:3001
- Credentials: `admin` / `admin`
- Purpose: Visualize metrics in dashboards
- Note: Using port 3001 to avoid conflict with backend (3000)

### OpenTelemetry Collector

**HTTP Endpoint (4318):**
- Used by: NestJS backend to send metrics
- Endpoint: `http://localhost:4318/v1/metrics`
- Protocol: OTLP over HTTP

**gRPC Endpoint (4317):**
- Used by: Applications using gRPC
- Endpoint: `localhost:4317`
- Protocol: OTLP over gRPC

**Prometheus Export (8889):**
- Used by: Prometheus to scrape metrics
- Endpoint: http://localhost:8889/metrics
- Format: Prometheus metrics format

### NestJS Backend (3000)

- Access: http://localhost:3000 (if exposed)
- Purpose: Health checks, API endpoints
- Note: Usually only accessible within Kubernetes cluster

## 🔗 Connection Flow

```
NestJS Backend (K8s)
    ↓ (OTLP HTTP)
OpenTelemetry Collector:4318
    ↓ (Prometheus format)
Prometheus:9090 (scrapes from :8889)
    ↓ (queried by)
Grafana:3001
```

```
Load Test Script
    ↓ (AMQP)
RabbitMQ:5672
    ↓ (messages)
NestJS Backend (K8s)
```

## 🌐 Network Configuration

### Docker Compose Network

All services in `docker-compose.local.yaml` are on the `monitoring-network`:
- Services can reach each other by service name
- Example: `http://prometheus:9090` from Grafana container

### Kubernetes to Docker Connection

When backend runs in Kubernetes but services are in Docker:

**Docker Desktop:**
- Use: `host.docker.internal`
- Example: `amqp://admin:admin@host.docker.internal:5672`

**Minikube:**
- Get IP: `minikube ip`
- Use that IP directly
- Example: `amqp://admin:admin@192.168.49.2:5672`

**Kind:**
- Use: `host.docker.internal` or `localhost`
- May need port-forwarding

## 🔒 Port Conflicts

If you get "port already in use" errors:

### Check what's using a port:

**Windows:**
```cmd
netstat -ano | findstr :5672
```

**Linux/Mac:**
```bash
lsof -i :5672
# OR
sudo netstat -tulpn | grep :5672
```

### Common Conflicts:

- **3000**: Backend or another Node.js app
  - Solution: Use different port or stop conflicting service
- **3001**: Another Grafana instance
  - Solution: Change Grafana port in docker-compose
- **5672**: Another RabbitMQ instance
  - Solution: Stop other RabbitMQ or use different port
- **9090**: Another Prometheus instance
  - Solution: Stop other Prometheus or use different port

## 🔧 Changing Ports

### Docker Compose

Edit `docker-compose.local.yaml`:
```yaml
ports:
  - "NEW_PORT:CONTAINER_PORT"
```

### Kubernetes

Edit service or use port-forwarding:
```bash
kubectl port-forward svc/service-name LOCAL_PORT:REMOTE_PORT
```

## ✅ Port Verification

### Quick Check Script

```bash
# Check if ports are open
nc -zv localhost 5672   # RabbitMQ
nc -zv localhost 15672  # RabbitMQ UI
nc -zv localhost 9090   # Prometheus
nc -zv localhost 3001   # Grafana
nc -zv localhost 4318   # OTel HTTP
```

### Browser Checks

- RabbitMQ: http://localhost:15672 → Should show login page
- Prometheus: http://localhost:9090 → Should show Prometheus UI
- Grafana: http://localhost:3001 → Should show Grafana login

## 📝 Environment Variables Reference

Backend uses these environment variables for connections:

```bash
RABBITMQ_URI=amqp://admin:admin@HOST:5672
RABBITMQ_MANAGEMENT_URL=http://HOST:15672
OTEL_EXPORTER_OTLP_ENDPOINT=http://HOST:4318
```

Replace `HOST` with:
- `localhost` - Same machine
- `host.docker.internal` - Docker Desktop
- `<minikube-ip>` - Minikube
- Service name - Within same Docker network

---

**For troubleshooting, see [TEST.md](./TEST.md)**

