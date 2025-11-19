# 🎯 Understanding Local Kubernetes Setup with HPA

## 📖 What This Project Does

This project demonstrates **dynamic queue consumption** with **auto-scaling**:

1. **Dynamic Queues**: The backend automatically discovers new RabbitMQ queues as they're created
2. **Auto-Balancing**: Multiple pods distribute queues among themselves using consistent hashing
3. **Auto-Scaling**: Kubernetes HPA (Horizontal Pod Autoscaler) scales pods up/down based on CPU/memory usage
4. **Monitoring**: OpenTelemetry, Prometheus, and Grafana track metrics in real-time

### The Flow:
```
Load Test → Creates Queues → Backend Discovers Queues → Pods Consume Messages
    ↓
High Load → CPU/Memory Increases → HPA Scales Up Pods → More Consumers
    ↓
Low Load → CPU/Memory Decreases → HPA Scales Down Pods → Fewer Consumers
```

---

## 🏗️ Architecture Overview

### Two Separate Environments:

```
┌─────────────────────────────────────────────────────────────┐
│  DOCKER COMPOSE (Host Machine)                              │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  │
│  │ RabbitMQ │  │ Prometheus│  │ Grafana  │  │OTEL Coll.│  │
│  │ :5672    │  │ :9090     │  │ :3001    │  │ :4318    │  │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘  │
└─────────────────────────────────────────────────────────────┘
                          ▲
                          │ host.docker.internal
                          │ (special hostname)
                          │
┌─────────────────────────────────────────────────────────────┐
│  KUBERNETES (Docker Desktop)                                 │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐                  │
│  │ Pod 1    │  │ Pod 2    │  │ Pod 3    │  ... (scales)    │
│  │ Backend  │  │ Backend  │  │ Backend  │                  │
│  └──────────┘  └──────────┘  └──────────┘                  │
│       │              │              │                        │
│       └──────────────┴──────────────┘                        │
│                    │                                         │
│            ┌───────▼────────┐                               │
│            │ HPA Controller │                               │
│            │ (Auto-scales)  │                               │
│            └────────────────┘                               │
└─────────────────────────────────────────────────────────────┘
```

---

## 🔍 Understanding Lines 83-98 (The Confusing Part)

### Why Two Separate Environments?

**Docker Compose** runs on your **host machine** (Windows):
- RabbitMQ (message queue)
- Prometheus (metrics storage)
- Grafana (dashboards)
- OpenTelemetry Collector (metrics aggregation)

**Kubernetes** runs inside **Docker Desktop**:
- Your backend pods (the consumers)
- HPA (auto-scaling controller)

### The Problem: They Need to Talk!

Pods in Kubernetes **cannot directly access** services running on your host machine using `localhost`. They need a special hostname.

### The Solution: `host.docker.internal`

`host.docker.internal` is a **special hostname** that Docker Desktop provides. It allows containers/pods to access services running on the host machine.

### Environment Variables Explained:

```yaml
env:
  # RabbitMQ connection
  - name: RABBITMQ_URI
    value: "amqp://admin:admin@host.docker.internal:5672"
    #                    ▲
    #                    This tells pods: "Connect to RabbitMQ on the HOST machine"
    
  - name: RABBITMQ_MANAGEMENT_URL
    value: "http://host.docker.internal:15672"
    #       ▲
    #       Management UI is also on the host
    
  # OpenTelemetry metrics endpoint
  - name: OTEL_EXPORTER_OTLP_ENDPOINT
    value: "http://host.docker.internal:4318"
    #       ▲
    #       Send metrics to OTEL Collector on the host
```

**Think of it like this:**
- `localhost` = "this container/pod" (doesn't work for host services)
- `host.docker.internal` = "the Windows machine running Docker Desktop" ✅

---

## 🚀 How HPA Works in This Setup

### HPA Configuration (`hpa.yaml`):

```yaml
minReplicas: 2      # Always keep at least 2 pods
maxReplicas: 10     # Scale up to 10 pods max
metrics:
  - cpu: 70%        # Scale up if average CPU > 70%
  - memory: 80%     # Scale up if average memory > 80%
```

### What Happens:

1. **Initial State**: 2 pods running, consuming queues
2. **Load Test Starts**: Creates 20 queues with 500 messages each
3. **Pods Get Busy**: CPU/memory usage increases
4. **HPA Detects**: "Average CPU is 85%! Need more pods!"
5. **HPA Scales Up**: Creates new pods (3, 4, 5, ... up to 10)
6. **New Pods Join**: Automatically discover queues and start consuming
7. **Load Decreases**: After load test finishes
8. **HPA Scales Down**: Removes pods back to minimum (2)

### Why This is Cool:

- **Automatic**: No manual intervention needed
- **Dynamic**: Responds to actual load
- **Efficient**: Scales down when not needed (saves resources)
- **Fair Distribution**: Each pod uses consistent hashing to claim queues

---

## 📝 Step-by-Step: What You Need to Do

### 1. Start Monitoring Stack (Docker Compose)

```bash
docker-compose -f docker-compose.local.yaml up -d
```

This starts:
- RabbitMQ on `localhost:5672` (and `:15672` for UI)
- Prometheus on `localhost:9090`
- Grafana on `localhost:3001`
- OpenTelemetry Collector on `localhost:4318`

**These run on your HOST machine.**

### 2. Build Backend Image

```bash
cd backend
npm install
npm run build
docker build -t nestjs-backend:latest .
```

### 3. Deploy to Kubernetes

```bash
cd kubernetes
kubectl apply -f deployment.local.yaml  # Backend pods
kubectl apply -f service.yaml           # Service (load balancer)
kubectl apply -f hpa.yaml               # Auto-scaling
```

**The deployment.local.yaml already has the correct `host.docker.internal` values!**

### 4. Verify Connection

The pods will:
- Connect to RabbitMQ using `host.docker.internal:5672` ✅
- Send metrics to OTEL using `host.docker.internal:4318` ✅

### 5. Run Load Test

```bash
cd load-test
npm install
node load-test.js --queues 20 --messages 500 --interval 50
```

### 6. Watch Magic Happen

**Terminal 1 - Watch Pods:**
```bash
kubectl get pods -l app=nestjs-backend -w
# You'll see: 2 → 3 → 4 → 5 → 6 pods (scaling up!)
```

**Terminal 2 - Watch HPA:**
```bash
kubectl get hpa nestjs-backend-hpa -w
# Shows: current replicas, target replicas, CPU/memory %
```

**Browser - Grafana:**
- http://localhost:3001
- See metrics appearing in real-time!

---

## 🎓 Key Concepts

### 1. **Dynamic Queue Discovery**
- Backend polls RabbitMQ every 30 seconds
- Discovers new queues automatically
- Uses consistent hashing to assign queues to pods

### 2. **Consistent Hashing**
- Ensures fair distribution of queues across pods
- When a pod is added/removed, only some queues are reassigned
- Minimizes disruption

### 3. **HPA Scaling Triggers**
- **CPU**: Average across all pods > 70% → scale up
- **Memory**: Average across all pods > 80% → scale up
- **Scale Down**: Waits 5 minutes (stabilization window) before scaling down

### 4. **Why Local (Not Cloud)?**
- **Learning**: See how auto-scaling works without cloud costs
- **Testing**: Perfect for development and experimentation
- **Full Control**: Understand every component

---

## ✅ Verification Checklist

After setup, verify everything works:

```bash
# 1. Check Docker Compose services
docker-compose -f docker-compose.local.yaml ps
# Should show: rabbitmq, prometheus, grafana, otel-collector all "Up"

# 2. Check Kubernetes pods
kubectl get pods -l app=nestjs-backend
# Should show: 2 pods in "Running" state

# 3. Check HPA
kubectl get hpa nestjs-backend-hpa
# Should show: MINPODS 2, MAXPODS 10

# 4. Check pod logs (should show connection to RabbitMQ)
kubectl logs -l app=nestjs-backend | grep -i rabbitmq
# Should show: "Connected to RabbitMQ" or similar

# 5. Test RabbitMQ UI
# Open: http://localhost:15672 (admin/admin)
# Should see queues being created during load test

# 6. Test Grafana
# Open: http://localhost:3001 (admin/admin)
# Import dashboard and see metrics
```

---

## 🐛 Common Issues & Solutions

### Issue: Pods can't connect to RabbitMQ

**Symptom:**
```bash
kubectl logs <pod-name> | grep -i error
# Shows: "Connection refused" or "ECONNREFUSED"
```

**Solution:**
1. Verify RabbitMQ is running: `docker-compose -f docker-compose.local.yaml ps`
2. Check `deployment.local.yaml` uses `host.docker.internal:5672`
3. Test from pod: `kubectl run test --image=busybox --rm -it --restart=Never -- wget -O- http://host.docker.internal:15672`

### Issue: Metrics not appearing

**Symptom:** Grafana dashboard is empty

**Solution:**
1. Check OTEL Collector: `docker logs otel-collector-local`
2. Verify endpoint in deployment: `host.docker.internal:4318`
3. Wait 30-60 seconds (metrics have delay)
4. Check Prometheus: http://localhost:9090 → Query: `rabbitmq_messages_consumed_total`

### Issue: HPA not scaling

**Symptom:** Pods stay at 2 even under load

**Solution:**
1. Check metrics-server: `kubectl get deployment metrics-server -n kube-system`
2. Check HPA status: `kubectl describe hpa nestjs-backend-hpa`
3. Check pod resources: `kubectl top pods -l app=nestjs-backend`
4. Ensure deployment has resource requests/limits (it does in `deployment.local.yaml`)

---

## 🎯 Summary

**What you're building:**
- A system that automatically consumes dynamic RabbitMQ queues
- Kubernetes pods that auto-scale based on load (HPA)
- Full observability with metrics and dashboards

**Why `host.docker.internal`:**
- Docker Compose services run on your **host** (Windows)
- Kubernetes pods run **inside** Docker Desktop
- `host.docker.internal` bridges the gap between them

**The Magic:**
1. Load test creates queues → Backend discovers them
2. High load → HPA scales up pods → More consumers
3. Low load → HPA scales down pods → Fewer consumers
4. All visible in Grafana dashboard!

---

**You're ready to run this locally! 🚀**

For step-by-step instructions, see [DOCKER_DESKTOP_WINDOWS.md](./DOCKER_DESKTOP_WINDOWS.md)

