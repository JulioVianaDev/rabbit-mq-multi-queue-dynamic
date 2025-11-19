#!/bin/bash

# Load Testing Script
# Runs load test and monitors scaling

set -e

echo "🧪 Starting Load Test..."
echo ""

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

QUEUES=${1:-20}
MESSAGES=${2:-500}
INTERVAL=${3:-50}

echo -e "${YELLOW}Configuration:${NC}"
echo "  Queues: ${QUEUES}"
echo "  Messages per queue: ${MESSAGES}"
echo "  Interval: ${INTERVAL}ms"
echo ""

# Check if backend pods are running
echo -e "${YELLOW}Checking backend pods...${NC}"
POD_COUNT=$(kubectl get pods -l app=nestjs-backend --no-headers 2>/dev/null | wc -l || echo "0")
if [ "$POD_COUNT" -eq "0" ]; then
    echo -e "${RED}❌ No backend pods found. Deploy backend first!${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Found ${POD_COUNT} backend pod(s)${NC}"
echo ""

# Show initial state
echo -e "${YELLOW}Initial State:${NC}"
kubectl get pods -l app=nestjs-backend
kubectl get hpa nestjs-backend-hpa 2>/dev/null || echo "HPA not found"
echo ""

# Start load test in background
echo -e "${YELLOW}Starting load test...${NC}"
cd load-test
node load-test.js --queues ${QUEUES} --messages ${MESSAGES} --interval ${INTERVAL} &
LOAD_TEST_PID=$!
cd ..

# Monitor scaling
echo -e "${YELLOW}Monitoring pod scaling (Ctrl+C to stop monitoring)...${NC}"
echo ""

trap "kill $LOAD_TEST_PID 2>/dev/null; exit" INT TERM

while kill -0 $LOAD_TEST_PID 2>/dev/null; do
    clear
    echo "📊 Current Status:"
    echo ""
    echo "Pods:"
    kubectl get pods -l app=nestjs-backend
    echo ""
    echo "HPA:"
    kubectl get hpa nestjs-backend-hpa 2>/dev/null || echo "HPA not found"
    echo ""
    echo "Load test running... (PID: ${LOAD_TEST_PID})"
    echo "Press Ctrl+C to stop monitoring (load test will continue)"
    sleep 5
done

wait $LOAD_TEST_PID

echo ""
echo -e "${GREEN}✅ Load test completed!${NC}"
echo ""
echo "Final State:"
kubectl get pods -l app=nestjs-backend
kubectl get hpa nestjs-backend-hpa 2>/dev/null || echo "HPA not found"
echo ""
echo "Check Grafana dashboard: http://localhost:3001"
echo ""

