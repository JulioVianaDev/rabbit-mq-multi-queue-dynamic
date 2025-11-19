# 🐰 RabbitMQ Dynamic Queue Consumer with Auto-Scaling

A production-ready NestJS application that demonstrates **infinite queue consumption** with **Kubernetes auto-scaling**, **zero data loss**, and **guaranteed message ordering** for webhook processing.

## 🎯 What This Project Does

This project solves the challenge of processing **unlimited webhook queues** with **infinite consumers** while ensuring:

- ✅ **Zero Data Loss**: All messages are persisted and acknowledged
- ✅ **Message Ordering**: Single-active-consumer pattern prevents out-of-order processing
- ✅ **Auto-Scaling**: Kubernetes HPA automatically scales pods (2-10 replicas) based on CPU/memory
- ✅ **Dynamic Discovery**: Automatically discovers and consumes new queues as they're created
- ✅ **Load Balancing**: Consistent hashing distributes queues across pods efficiently
- ✅ **Full Observability**: OpenTelemetry, Prometheus, Grafana, and Jaeger integration

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Monitoring Stack (Docker Compose)                          │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  │
│  │ RabbitMQ │  │ Prometheus│  │ Grafana  │  │ Jaeger   │  │
│  │ :15672   │  │ :9090     │  │ :3001    │  │ :16686   │  │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘  │
└─────────────────────────────────────────────────────────────┘
                          ↕
┌─────────────────────────────────────────────────────────────┐
│  Kubernetes Cluster                                         │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  │
│  │  Pod 1   │  │  Pod 2   │  │  Pod 3   │  │  Pod N   │  │
│  │ Consumer │  │ Consumer │  │ Consumer │  │ Consumer │  │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘  │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  HPA (Horizontal Pod Autoscaler)                     │  │
│  │  Min: 2 | Max: 10 | CPU: 2% | Memory: 5%            │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

## 🔑 Why This Project is Perfect for Infinite Webhook Queues

### 1. **Single-Active-Consumer Pattern**
Each queue uses RabbitMQ's `x-single-active-consumer` feature, ensuring:
- Only **one consumer per queue** at any time
- **Guaranteed message ordering** - messages are processed sequentially
- **No race conditions** - prevents duplicate processing
- **Automatic failover** - if a pod crashes, another pod takes over seamlessly

### 2. **Zero Data Loss Guarantee**
- **Persistent queues**: All queues are marked as `durable: true`
- **Persistent messages**: All messages are sent with `persistent: true`
- **Manual acknowledgments**: Messages are only acknowledged after successful processing
- **Error handling**: Failed messages are logged and can be retried

### 3. **Infinite Scalability**
- **Dynamic queue discovery**: Automatically detects new queues every 5 seconds
- **Consistent hashing**: Distributes queues evenly across pods
- **Auto-scaling**: HPA scales pods based on CPU (2%) and memory (5%) thresholds
- **Horizontal scaling**: Add more pods to handle more queues without configuration changes

### 4. **Production-Ready Observability**
- **OpenTelemetry**: Distributed tracing across all components
- **Prometheus**: Real-time metrics collection
- **Grafana**: Beautiful dashboards with queue metrics, pod metrics, and cost analysis
- **Jaeger**: End-to-end request tracing

## 📸 Screenshots

### Kubernetes HPA View (Terminal)
<!-- Add your screenshot here -->
```
kubectl get hpa nestjs-backend-hpa -w
```

![HPA Terminal View](images/kubernets_hpa.png)

### Kubernetes Pods View
<!-- Add your screenshot here -->
```
kubectl get pods -l app=nestjs-backend -w
```

![Pods View](images/kubernets_pods.png)

### Grafana Dashboard
<!-- Add your screenshot here -->
Access at: http://localhost:3001 (admin/admin)

![Grafana Dashboard](images/grafana_1.png)
![Grafana Dashboard](images/grafana_2.png)

### Prometheus Metrics
<!-- Add your screenshot here -->
Access at: http://localhost:9090

![Prometheus](images/prometheus.png)
![Prometheus](images/metrics.png)


### Jaeger Tracing
<!-- Add your screenshot here -->
Access at: http://localhost:16686

![Jaeger](images/jaeger.png)

## ⚡ Speed Run - Quick Start

### Method 1: Start Monitoring Stack

```bash
docker-compose -f docker-compose.local.yaml up -d
```

**Wait 30 seconds, then verify:**
- RabbitMQ: http://localhost:15672 (admin/admin) ✅
- Prometheus: http://localhost:9090 ✅
- Grafana: http://localhost:3001 (admin/admin) ✅

### Method 2: Build Backend

```bash
cd backend
npm install
npm run build
docker build -t nestjs-backend:latest .
```

### Method 5: Deploy Backend

```bash
cd kubernetes

# Deploy backend
kubectl apply -f deployment.local.yaml

# Deploy service
kubectl apply -f service.yaml

# Deploy HPA (auto-scaling)
kubectl apply -f hpa.yaml

# Watch pods
kubectl get pods -l app=nestjs-backend -w
```

### Method 8: Run Load Test

```bash
cd load-test
npm install

# Heavy load to trigger scaling
node load-test.js --queues 20 --messages 500 --interval 50
```

## 🎬 What Happens Next

1. **Load test creates queues** → Backend discovers them automatically
2. **Pods start consuming** → Messages processed in order
3. **CPU/Memory increases** → HPA scales up pods (2 → 4 → 6...)
4. **More consumers join** → Load distributed across pods
5. **Load decreases** → HPA scales down pods automatically
6. **All messages processed** → Zero data loss, perfect ordering

## 📊 Key Features

- 🔄 **Dynamic Queue Discovery**: Automatically finds and consumes new queues
- ⚖️ **Load Balancing**: Consistent hashing distributes queues evenly
- 📈 **Auto-Scaling**: Kubernetes HPA scales based on resource usage
- 🔒 **Message Ordering**: Single-active-consumer ensures sequential processing
- 💾 **Data Persistence**: Durable queues and persistent messages
- 📡 **Full Observability**: Metrics, traces, and dashboards
- 🚀 **Production Ready**: Error handling, logging, and monitoring

## 🛠️ Tech Stack

- **Backend**: NestJS, TypeScript
- **Message Queue**: RabbitMQ
- **Orchestration**: Kubernetes, HPA
- **Observability**: OpenTelemetry, Prometheus, Grafana, Jaeger
- **Load Testing**: Node.js

## 📚 Documentation

For detailed setup instructions, see [QUICK_START.md](./QUICK_START.md)

## 🧹 Cleanup

```bash
kubectl delete -f kubernetes/hpa.yaml
kubectl delete -f kubernetes/service.yaml
kubectl delete -f kubernetes/deployment.local.yaml
docker-compose -f docker-compose.local.yaml down -v
```

---

**Built for testing infinite webhook queues with guaranteed ordering and zero data loss** 🚀

