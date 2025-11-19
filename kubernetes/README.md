# Kubernetes Deployment Guide

This directory contains Kubernetes manifests for deploying the NestJS backend with RabbitMQ and HPA (Horizontal Pod Autoscaler).

## Files

- `deployment.yaml` - NestJS backend deployment with 2 replicas
- `service.yaml` - ClusterIP service for the backend
- `hpa.yaml` - Horizontal Pod Autoscaler configuration (2-10 replicas)
- `rabbitmq-deployment.yaml` - RabbitMQ deployment and service

## Prerequisites

1. Kubernetes cluster (minikube, kind, or cloud provider)
2. `kubectl` configured to access your cluster
3. Docker image built and available (see below)

## Building the Docker Image

### For local Kubernetes (minikube/kind):

```bash
# Build the image
cd backend
docker build -t nestjs-backend:latest .

# Load into minikube
minikube image load nestjs-backend:latest

# Or for kind
kind load docker-image nestjs-backend:latest
```

### For cloud Kubernetes:

```bash
# Build and push to your registry
cd backend
docker build -t your-registry/nestjs-backend:latest .
docker push your-registry/nestjs-backend:latest

# Update deployment.yaml with your image name
```

## Deployment Steps

### 1. Deploy RabbitMQ

```bash
kubectl apply -f rabbitmq-deployment.yaml
```

Wait for RabbitMQ to be ready:
```bash
kubectl wait --for=condition=ready pod -l app=rabbitmq --timeout=120s
```

### 2. Deploy NestJS Backend

```bash
kubectl apply -f deployment.yaml
```

### 3. Create Service

```bash
kubectl apply -f service.yaml
```

### 4. Deploy HPA

```bash
kubectl apply -f hpa.yaml
```

## Verify Deployment

### Check Pods

```bash
# Check backend pods
kubectl get pods -l app=nestjs-backend

# Check RabbitMQ pod
kubectl get pods -l app=rabbitmq

# Watch pods (to see HPA in action)
kubectl get pods -l app=nestjs-backend -w
```

### Check Services

```bash
kubectl get services
```

### Check HPA

```bash
kubectl get hpa nestjs-backend-hpa
kubectl describe hpa nestjs-backend-hpa
```

### View Logs

```bash
# Backend logs
kubectl logs -l app=nestjs-backend --tail=50 -f

# RabbitMQ logs
kubectl logs -l app=rabbitmq --tail=50 -f
```

## Testing the Load Balancer

### Option 1: Port Forward and Use Load Test Script

```bash
# Port forward RabbitMQ
kubectl port-forward svc/rabbitmq-service 5672:5672 15672:15672

# In another terminal, run the load test
cd load-test
npm install
node load-test.js --queues 10 --messages 100
```

### Option 2: Run Load Test Inside Cluster

```bash
# Create a job to run the load test
kubectl run load-test --image=node:20-alpine --rm -it --restart=Never -- sh

# Inside the pod, install dependencies and run test
apk add --no-cache nodejs npm
npm install amqplib
# Copy load-test.js content and run
```

## HPA Behavior

The HPA is configured to:
- **Min replicas**: 2
- **Max replicas**: 10
- **CPU threshold**: 70% average utilization
- **Memory threshold**: 80% average utilization

### Scale Up Behavior
- Can add up to 100% more pods or 2 pods every 30 seconds
- No stabilization window (scales up immediately)

### Scale Down Behavior
- Can remove up to 50% of pods or 1 pod every 60 seconds
- 5-minute stabilization window before scaling down

## Monitoring

### Check Resource Usage

```bash
# CPU and memory usage
kubectl top pods -l app=nestjs-backend

# Detailed metrics
kubectl describe pod <pod-name>
```

### View HPA Events

```bash
kubectl describe hpa nestjs-backend-hpa
```

## Troubleshooting

### Pods Not Starting

```bash
# Check pod status
kubectl get pods
kubectl describe pod <pod-name>
kubectl logs <pod-name>
```

### Cannot Connect to RabbitMQ

```bash
# Verify RabbitMQ service
kubectl get svc rabbitmq-service
kubectl get endpoints rabbitmq-service

# Test connection from a pod
kubectl run test --image=busybox --rm -it --restart=Never -- wget -O- http://rabbitmq-service:15672
```

### HPA Not Scaling

```bash
# Check if metrics server is installed
kubectl get deployment metrics-server -n kube-system

# For minikube, enable metrics server
minikube addons enable metrics-server
```

## Cleanup

```bash
# Delete all resources
kubectl delete -f hpa.yaml
kubectl delete -f service.yaml
kubectl delete -f deployment.yaml
kubectl delete -f rabbitmq-deployment.yaml
```

