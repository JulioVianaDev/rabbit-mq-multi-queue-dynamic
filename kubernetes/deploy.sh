#!/bin/bash

# Kubernetes Deployment Script
# This script deploys all Kubernetes resources in the correct order

set -e

echo "🚀 Starting Kubernetes deployment..."
echo ""

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Step 1: Deploy RabbitMQ
echo -e "${YELLOW}Step 1: Deploying RabbitMQ...${NC}"
kubectl apply -f rabbitmq-deployment.yaml
echo -e "${GREEN}✅ RabbitMQ deployment created${NC}"
echo ""

# Wait for RabbitMQ to be ready
echo -e "${YELLOW}Waiting for RabbitMQ to be ready...${NC}"
kubectl wait --for=condition=ready pod -l app=rabbitmq --timeout=120s || true
echo -e "${GREEN}✅ RabbitMQ is ready${NC}"
echo ""

# Step 2: Deploy OpenTelemetry Collector
echo -e "${YELLOW}Step 2: Deploying OpenTelemetry Collector...${NC}"
kubectl apply -f otel-collector-config.yaml
kubectl apply -f otel-collector-deployment.yaml
echo -e "${GREEN}✅ OpenTelemetry Collector created${NC}"
echo ""

# Step 3: Deploy Prometheus
echo -e "${YELLOW}Step 3: Deploying Prometheus...${NC}"
kubectl apply -f prometheus-deployment.yaml
echo -e "${GREEN}✅ Prometheus created${NC}"
echo ""

# Step 4: Deploy Grafana
echo -e "${YELLOW}Step 4: Deploying Grafana...${NC}"
kubectl apply -f grafana-deployment.yaml
echo -e "${GREEN}✅ Grafana created${NC}"
echo ""

# Step 5: Deploy NestJS Backend
echo -e "${YELLOW}Step 5: Deploying NestJS Backend...${NC}"
kubectl apply -f deployment.yaml
echo -e "${GREEN}✅ Backend deployment created${NC}"
echo ""

# Step 6: Create Service
echo -e "${YELLOW}Step 6: Creating Service...${NC}"
kubectl apply -f service.yaml
echo -e "${GREEN}✅ Service created${NC}"
echo ""

# Step 7: Deploy HPA
echo -e "${YELLOW}Step 7: Deploying HPA...${NC}"
kubectl apply -f hpa.yaml
echo -e "${GREEN}✅ HPA created${NC}"
echo ""

# Wait for backend pods to be ready
echo -e "${YELLOW}Waiting for backend pods to be ready...${NC}"
kubectl wait --for=condition=ready pod -l app=nestjs-backend --timeout=120s || true
echo ""

# Show status
echo -e "${GREEN}📊 Deployment Status:${NC}"
echo ""
echo "Pods:"
kubectl get pods -l app=nestjs-backend
echo ""
echo "Services:"
kubectl get services | grep -E "(nestjs-backend|rabbitmq)"
echo ""
echo "HPA:"
kubectl get hpa nestjs-backend-hpa
echo ""

echo -e "${GREEN}✅ Deployment completed!${NC}"
echo ""
echo "Access Dashboards:"
echo "  Grafana:    kubectl port-forward svc/grafana 3000:3000"
echo "  Prometheus:  kubectl port-forward svc/prometheus 9090:9090"
echo ""
echo "To view logs:"
echo "  kubectl logs -l app=nestjs-backend -f"
echo ""
echo "To check HPA:"
echo "  kubectl get hpa nestjs-backend-hpa -w"
echo ""
echo "Grafana credentials: admin/admin"
echo ""

