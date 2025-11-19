# ⚡ Quick Start - Local Testing

## 🎯 Goal
Test auto-scaling backend (1-6 pods) with load balancing and see metrics in Grafana dashboard.

## 📦 Prerequisites Check

```bash
docker --version
docker-compose --version
kubectl version --client
node --version
minikube version  # OR kind version
```

## 🚀 5-Minute Setup

### 1. Start Monitoring Stack

```bash
docker-compose -f docker-compose.local.yaml up -d
```

**Wait 30 seconds, then verify:**
- RabbitMQ: http://localhost:15672 (admin/admin) ✅
- Prometheus: http://localhost:9090 ✅
- Grafana: http://localhost:3001 (admin/admin) ✅

### 2. Build Backend

```bash
cd backend
npm install
npm run build
docker build -t nestjs-backend:latest .
```

### 3. Setup Kubernetes

**Minikube:**
```bash
minikube start
minikube image load nestjs-backend:latest
minikube ip  # Note this IP for next step
```

**OR Docker Desktop:**
- Enable Kubernetes in Docker Desktop settings
- Image is already available

### 4. Update Configuration

Edit `kubernetes/deployment.local.yaml`:

**For Minikube:**
```yaml
- name: RABBITMQ_URI
  value: "amqp://admin:admin@<MINIKUBE_IP>:5672"  # Replace <MINIKUBE_IP>
- name: OTEL_EXPORTER_OTLP_ENDPOINT
  value: "http://<MINIKUBE_IP>:4318"  # Replace <MINIKUBE_IP>
```

**For Docker Desktop:**
```yaml
- name: RABBITMQ_URI
  value: "amqp://admin:admin@host.docker.internal:5672"
- name: OTEL_EXPORTER_OTLP_ENDPOINT
  value: "http://host.docker.internal:4318"
```

### 5. Deploy Backend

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

### 6. Enable Metrics Server (Minikube only)

```bash
minikube addons enable metrics-server
```

### 7. Check Empty Dashboard

1. Open Grafana: http://localhost:3001
2. Login: admin/admin
3. Go to Dashboards → Import → Upload `grafana/dashboard.json`
4. You should see empty graphs (no data yet) ✅

### 8. Run Load Test

```bash
cd load-test
npm install

# Heavy load to trigger scaling
node load-test.js --queues 20 --messages 500 --interval 50
```

### 9. Watch the Magic! ✨

**Terminal 1 - Watch Pods:**
```bash
kubectl get pods -l app=nestjs-backend -w
```

**Terminal 2 - Watch HPA:**
```bash
kubectl get hpa nestjs-backend-hpa -w
```

**Browser 1 - Grafana Dashboard:**
- Refresh dashboard
- See metrics appearing!
- Watch messages per queue
- See cost metrics

**Browser 2 - Prometheus:**
- http://localhost:9090
- Query: `sum(rabbitmq_messages_consumed_total)`

## ✅ What You Should See

1. **Pods scaling:** 1 → 2 → 3 → ... → 6 (under load)
2. **Grafana graphs:** Filling with data
3. **Messages consumed:** Increasing in real-time
4. **Cost metrics:** Updating per queue/consumer
5. **Pods scaling down:** After load test finishes

## 🧹 Cleanup

```bash
kubectl delete -f kubernetes/hpa.yaml
kubectl delete -f kubernetes/service.yaml
kubectl delete -f kubernetes/deployment.local.yaml
docker-compose -f docker-compose.local.yaml down -v
```

## 🆘 Troubleshooting

**No metrics?**
- Wait 30-60 seconds
- Check: `kubectl logs -l app=nestjs-backend | grep OpenTelemetry`
- Verify: http://localhost:8889/metrics

**Pods not scaling?**
- Check: `kubectl describe hpa nestjs-backend-hpa`
- Enable metrics-server: `minikube addons enable metrics-server`

**Connection errors?**
- Verify RabbitMQ: http://localhost:15672
- Check deployment IPs match your setup

---

**For detailed instructions, see [TEST.md](./TEST.md)**

