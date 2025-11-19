#!/bin/bash

# Local Testing Setup Script
# This script helps set up the local testing environment

set -e

echo "🚀 Setting up local testing environment..."
echo ""

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

# Check prerequisites
echo -e "${YELLOW}Checking prerequisites...${NC}"

command -v docker >/dev/null 2>&1 || { echo -e "${RED}❌ Docker is required but not installed.${NC}"; exit 1; }
command -v docker-compose >/dev/null 2>&1 || { echo -e "${RED}❌ Docker Compose is required but not installed.${NC}"; exit 1; }
command -v kubectl >/dev/null 2>&1 || { echo -e "${RED}❌ kubectl is required but not installed.${NC}"; exit 1; }
command -v node >/dev/null 2>&1 || { echo -e "${RED}❌ Node.js is required but not installed.${NC}"; exit 1; }

echo -e "${GREEN}✅ All prerequisites met${NC}"
echo ""

# Step 1: Start Docker Compose services
echo -e "${YELLOW}Step 1: Starting monitoring stack (RabbitMQ, Prometheus, Grafana, OTel Collector)...${NC}"
docker-compose -f docker-compose.local.yaml up -d

echo "Waiting for services to be ready..."
sleep 30

echo -e "${GREEN}✅ Monitoring stack started${NC}"
echo ""

# Step 2: Build backend
echo -e "${YELLOW}Step 2: Building backend...${NC}"
cd backend
npm install
npm run build
docker build -t nestjs-backend:latest .
cd ..
echo -e "${GREEN}✅ Backend built${NC}"
echo ""

# Step 3: Setup Kubernetes
echo -e "${YELLOW}Step 3: Setting up Kubernetes...${NC}"

# Check if minikube or kind is available
if command -v minikube &> /dev/null; then
    echo "Using Minikube..."
    minikube status || minikube start
    minikube image load nestjs-backend:latest
    MINIKUBE_IP=$(minikube ip)
    echo -e "${GREEN}✅ Minikube ready. IP: ${MINIKUBE_IP}${NC}"
    echo ""
    echo -e "${YELLOW}⚠️  IMPORTANT: Update kubernetes/deployment.local.yaml:${NC}"
    echo "   Replace <MINIKUBE_IP> with: ${MINIKUBE_IP}"
    echo ""
elif command -v kind &> /dev/null; then
    echo "Using Kind..."
    kind create cluster --name rabbitmq-test 2>/dev/null || echo "Cluster already exists"
    kind load docker-image nestjs-backend:latest --name rabbitmq-test
    echo -e "${GREEN}✅ Kind cluster ready${NC}"
else
    echo -e "${YELLOW}⚠️  Minikube or Kind not found. Using Docker Desktop Kubernetes.${NC}"
    echo "   Make sure Kubernetes is enabled in Docker Desktop settings."
fi

echo ""
echo -e "${GREEN}✅ Setup complete!${NC}"
echo ""
echo "Next steps:"
echo "1. Update kubernetes/deployment.local.yaml with correct IPs"
echo "2. Deploy backend: kubectl apply -f kubernetes/deployment.local.yaml"
echo "3. Deploy service: kubectl apply -f kubernetes/service.yaml"
echo "4. Deploy HPA: kubectl apply -f kubernetes/hpa.yaml"
echo "5. Open Grafana: http://localhost:3001 (admin/admin)"
echo "6. Run load test: cd load-test && node load-test.js --queues 20 --messages 500"
echo ""

