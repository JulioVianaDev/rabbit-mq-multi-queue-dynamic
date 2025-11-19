# ✅ Metrics Initialization Fixed - Verification Steps

## Status: FIXED ✅

The race condition has been fixed! Your logs now show:
- ✅ `OpenTelemetry initialized successfully`
- ✅ `📊 OpenTelemetry metrics initialized` (no more errors!)

## Next Steps to See Data in Grafana

### 1. Ensure Messages Are Being Processed

The metrics will only appear after messages are processed. Check if your backend is processing messages:

```bash
# Check if messages are being processed
kubectl logs -l app=nestjs-backend --tail=50 | grep -E "(Completed|Processing from)"
```

If you see "channel is not available" errors, the RabbitMQ connection needs to be established first. This is normal on startup - the connection will be retried.

### 2. Wait for Metrics Export

Metrics are exported every **10 seconds**. After messages are processed:
- Wait at least 10-15 seconds
- Then check Prometheus

### 3. Verify Metrics in Prometheus

```bash
# Open Prometheus UI
# http://localhost:9090/graph

# Try these queries:
# 1. List all rabbitmq metrics:
{__name__=~"rabbitmq_.*"}

# 2. Messages consumed:
rabbitmq_messages_consumed_total

# 3. Messages processed:
rabbitmq_messages_processed_total

# 4. Processing duration:
rabbitmq_message_processing_duration_seconds
```

### 4. Check Prometheus Targets

```bash
# Open: http://localhost:9090/targets
# Verify "otel-collector" target is UP
```

### 5. Verify Grafana Datasource

```bash
# Open: http://localhost:3001
# Go to: Configuration → Data Sources → Prometheus
# Click "Test" - should show "Data source is working"
```

### 6. Check Grafana Dashboard

```bash
# Open: http://localhost:3001
# Navigate to your RabbitMQ dashboard
# Make sure time range includes recent activity (Last 15 minutes)
```

## Troubleshooting

### If No Metrics Appear in Prometheus:

1. **Check OpenTelemetry Collector logs:**
   ```bash
   docker logs otel-collector-local --tail=50
   ```

2. **Test collector metrics endpoint:**
   ```bash
   docker exec prometheus-local wget -qO- http://otel-collector:8889/metrics | grep rabbitmq
   ```

3. **Verify backend is sending metrics:**
   ```bash
   # Check backend logs for metric recording
   kubectl logs -l app=nestjs-backend | grep -i "completed\|processing"
   ```

4. **Check network connectivity:**
   ```bash
   # From Prometheus to Collector
   docker exec prometheus-local ping -c 2 otel-collector
   ```

### If RabbitMQ Connection Issues:

The "channel is not available" errors are normal during startup. The connection will be retried. To verify RabbitMQ is accessible:

```bash
# Check if RabbitMQ is reachable from pods
kubectl run -it --rm debug --image=curlimages/curl --restart=Never -- \
  curl -v http://host.docker.internal:15672
```

## Expected Flow

1. ✅ Backend starts → OpenTelemetry initializes
2. ✅ Metrics are initialized in consumer service
3. ⏳ Messages are processed (wait for RabbitMQ connection)
4. ⏳ Metrics are recorded (every message processed)
5. ⏳ Metrics are exported (every 10 seconds)
6. ⏳ Prometheus scrapes collector (every 10-15 seconds)
7. ✅ Grafana displays data

## Quick Test

To generate test metrics quickly:

1. **Send test messages** (if you have a load test script):
   ```bash
   # Run your load test or send messages to queues
   ```

2. **Wait 20-30 seconds** for:
   - Messages to be processed
   - Metrics to be exported (10s interval)
   - Prometheus to scrape (10-15s interval)

3. **Check Prometheus:**
   ```bash
   # Query: rabbitmq_messages_consumed_total
   # Should show data if messages were processed
   ```

## Success Indicators

You'll know everything is working when:
- ✅ Backend logs show "📊 OpenTelemetry metrics initialized"
- ✅ Backend logs show "Completed" messages
- ✅ Prometheus shows `rabbitmq_*` metrics
- ✅ Grafana dashboard displays charts with data

