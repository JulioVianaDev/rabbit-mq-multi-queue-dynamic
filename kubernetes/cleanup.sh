#!/bin/bash

# Kubernetes Cleanup Script
# This script removes all Kubernetes resources

set -e

echo "🧹 Cleaning up Kubernetes resources..."
echo ""

# Colors for output
YELLOW='\033[1;33m'
GREEN='\033[0;32m'
NC='\033[0m' # No Color

# Delete resources in reverse order
echo -e "${YELLOW}Deleting HPA...${NC}"
kubectl delete -f hpa.yaml --ignore-not-found=true
echo -e "${GREEN}✅ HPA deleted${NC}"
echo ""

echo -e "${YELLOW}Deleting Service...${NC}"
kubectl delete -f service.yaml --ignore-not-found=true
echo -e "${GREEN}✅ Service deleted${NC}"
echo ""

echo -e "${YELLOW}Deleting Backend Deployment (production)...${NC}"
kubectl delete -f deployment.yaml --ignore-not-found=true
echo -e "${GREEN}✅ Backend deployment (production) deleted${NC}"
echo ""

echo -e "${YELLOW}Deleting Backend Deployment (local)...${NC}"
kubectl delete -f deployment.local.yaml --ignore-not-found=true
echo -e "${GREEN}✅ Backend deployment (local) deleted${NC}"
echo ""

echo -e "${YELLOW}Deleting RabbitMQ...${NC}"
kubectl delete -f rabbitmq-deployment.yaml --ignore-not-found=true
echo -e "${GREEN}✅ RabbitMQ deleted${NC}"
echo ""

echo -e "${GREEN}✅ Cleanup completed!${NC}"
echo ""

