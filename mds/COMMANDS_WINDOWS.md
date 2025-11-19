# ⚡ Quick Command Reference - Docker Desktop Windows

## 🚀 Setup Commands (Run Once)

### 1. Enable Kubernetes in Docker Desktop
- Open Docker Desktop → Settings → Kubernetes → Enable → Apply & Restart

### 2. Start Monitoring Stack
```bash
docker-compose -f docker-compose.local.yaml up -d
```

### 3. Build Backend
```bash
cd backend
npm install
npm run build
docker build -t nestjs-backend:latest .
cd ..
```

### 4. Deploy to Kubernetes
```bash
cd kubernetes
kubectl apply -f deployment.local.yaml
kubectl apply -f service.yaml
kubectl apply -f hpa.yaml
cd ..
```

### 5. Wait for Pods
```bash
kubectl wait --for=condition=ready pod -l app=nestjs-backend --timeout=120s
```

## 📊 Monitoring Commands

### Check Status
```bash
# Check pods
kubectl get pods -l app=nestjs-backend

# Check HPA
kubectl get hpa nestjs-backend-hpa

# Check services
kubectl get services

# Check Docker Compose services
docker-compose -f docker-compose.local.yaml ps
```

### Watch Scaling (Real-time)
```bash
# Terminal 1: Watch pods
kubectl get pods -l app=nestjs-backend -w

# Terminal 2: Watch HPA
kubectl get hpa nestjs-backend-hpa -w
```

### View Logs
```bash
# All backend pods
kubectl logs -l app=nestjs-backend -f

# Specific pod
kubectl logs <pod-name> -f

# Docker Compose logs
docker-compose -f docker-compose.local.yaml logs -f
```

## 🧪 Testing Commands

### Run Load Test
```bash
cd load-test
npm install

# Light test
node load-test.js --queues 5 --messages 50 --interval 200

# Heavy test (triggers scaling)
node load-test.js --queues 20 --messages 500 --interval 50
```

## 🔍 Troubleshooting Commands

### Check Pod Issues
```bash
# Pod status
kubectl get pods -l app=nestjs-backend

# Pod details
kubectl describe pod <pod-name>

# Pod logs
kubectl logs <pod-name>
```

### Check Connections
```bash
# Test RabbitMQ from pod
kubectl run test --image=busybox --rm -it --restart=Never -- wget -O- http://host.docker.internal:15672

# Check OpenTelemetry metrics
curl http://localhost:8889/metrics
```

### Check HPA
```bash
# HPA status
kubectl describe hpa nestjs-backend-hpa

# Metrics server
kubectl get deployment metrics-server -n kube-system
```

## 🧹 Cleanup Commands

```bash
# Delete Kubernetes resources
kubectl delete -f kubernetes/hpa.yaml
kubectl delete -f kubernetes/service.yaml
kubectl delete -f kubernetes/deployment.local.yaml

# Stop Docker Compose
docker-compose -f docker-compose.local.yaml down -v
```

## 🌐 Access URLs

- **Grafana:** http://localhost:3001 (admin/admin)
- **Prometheus:** http://localhost:9090
- **RabbitMQ:** http://localhost:15672 (admin/admin)

## 📝 Quick Test Sequence

```bash
# 1. Start monitoring
docker-compose -f docker-compose.local.yaml up -d

# 2. Build & deploy
cd backend && npm install && npm run build && docker build -t nestjs-backend:latest . && cd ..
cd kubernetes && kubectl apply -f deployment.local.yaml && kubectl apply -f service.yaml && kubectl apply -f hpa.yaml && cd ..

# 3. Wait for ready
kubectl wait --for=condition=ready pod -l app=nestjs-backend --timeout=120s

# 4. Run test
cd load-test && npm install && node load-test.js --queues 20 --messages 500 --interval 50
```

---

**For detailed explanations, see [DOCKER_DESKTOP_WINDOWS.md](./DOCKER_DESKTOP_WINDOWS.md)**

