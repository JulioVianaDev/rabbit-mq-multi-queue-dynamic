#!/bin/bash

echo "🔍 Testing OpenTelemetry Pipeline..."
echo "======================================"
echo ""

echo "1️⃣  Checking backend logs for OpenTelemetry initialization..."
echo "------------------------------------------------------------"
kubectl logs -l app=nestjs-backend --tail=50 2>/dev/null | grep -i "opentelemetry\|telemetry" | head -10 || echo "❌ No OpenTelemetry logs found in backend"
echo ""

echo "2️⃣  Checking OpenTelemetry collector status..."
echo "------------------------------------------------"
docker ps | grep otel-collector-local || echo "❌ OpenTelemetry collector container not running"
docker logs otel-collector-local --tail=20 2>/dev/null | tail -10 || echo "❌ Cannot access collector logs"
echo ""

echo "3️⃣  Testing Prometheus scrape endpoint..."
echo "------------------------------------------"
docker exec prometheus-local wget -qO- http://otel-collector:8889/metrics 2>/dev/null | grep -i "rabbitmq" | head -5 || echo "❌ Cannot reach collector or no rabbitmq metrics"
echo ""

echo "4️⃣  Checking Prometheus targets..."
echo "-----------------------------------"
echo "   Visit: http://localhost:9090/targets"
echo "   Look for 'otel-collector' target - should be UP"
echo ""

echo "5️⃣  Checking for metrics in Prometheus..."
echo "-------------------------------------------"
echo "   Visit: http://localhost:9090/graph"
echo "   Try query: {__name__=~\"rabbitmq_.*\"}"
echo "   Or: rabbitmq_messages_consumed_total"
echo ""

echo "6️⃣  Checking Grafana datasource..."
echo "------------------------------------"
echo "   Visit: http://localhost:3001/connections/datasources/edit/prometheus"
echo "   Click 'Test' button - should show 'Data source is working'"
echo ""

echo "7️⃣  Network connectivity test..."
echo "----------------------------------"
echo "Testing Prometheus → Collector:"
docker exec prometheus-local ping -c 2 otel-collector 2>/dev/null | grep -i "packets\|time" || echo "❌ Cannot ping collector from Prometheus"
echo ""

echo "Testing Grafana → Prometheus:"
docker exec grafana-local ping -c 2 prometheus 2>/dev/null | grep -i "packets\|time" || echo "❌ Cannot ping Prometheus from Grafana"
echo ""

echo "8️⃣  Checking if backend is processing messages..."
echo "---------------------------------------------------"
kubectl logs -l app=nestjs-backend --tail=20 2>/dev/null | grep -i "processing\|completed" | tail -5 || echo "⚠️  No recent message processing logs"
echo ""

echo "======================================"
echo "✅ Diagnostic complete!"
echo ""
echo "Next steps:"
echo "1. If backend shows no OpenTelemetry logs, check deployment env vars"
echo "2. If Prometheus can't scrape, check prometheus-config.local.yml"
echo "3. If Grafana shows no data, verify datasource URL and time range"
echo "4. Wait at least 10 seconds after messages are processed (export interval)"

