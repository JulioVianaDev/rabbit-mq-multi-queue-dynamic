# OpenTelemetry Observability Stack

This directory contains Kubernetes manifests for deploying a complete observability stack with OpenTelemetry, Prometheus, and Grafana.

## Architecture

```
NestJS Backend → OpenTelemetry Collector → Prometheus → Grafana Dashboard
```

## Components

1. **OpenTelemetry Collector** - Receives metrics from the backend and exports to Prometheus
2. **Prometheus** - Time-series database for metrics storage
3. **Grafana** - Visualization and dashboarding

## Deployment Order

Deploy components in this order:

```bash
# 1. OpenTelemetry Collector
kubectl apply -f otel-collector-config.yaml
kubectl apply -f otel-collector-deployment.yaml

# 2. Prometheus
kubectl apply -f prometheus-deployment.yaml

# 3. Grafana
kubectl apply -f grafana-deployment.yaml

# 4. Backend (with OpenTelemetry env vars)
kubectl apply -f deployment.yaml
```

Or use the automated script:
```bash
./deploy.sh
```

## Accessing Dashboards

### Grafana
```bash
kubectl port-forward svc/grafana 3000:3000
# Open http://localhost:3000
# Login: admin/admin
```

### Prometheus
```bash
kubectl port-forward svc/prometheus 9090:9090
# Open http://localhost:9090
```

## Metrics Available

All metrics are prefixed with `rabbitmq_`:

- `rabbitmq_messages_consumed_total` - Messages consumed counter
- `rabbitmq_messages_processed_total` - Messages processed counter
- `rabbitmq_messages_error_total` - Error counter
- `rabbitmq_message_processing_duration_seconds` - Processing time histogram
- `rabbitmq_processing_cost_total` - Processing cost counter

## Dashboard

The Grafana dashboard (`grafana/dashboard.json`) includes:

- Messages consumed/processed per queue
- Processing time (p95, p50)
- Error rates
- Processing costs by queue and consumer
- Success rates
- Total metrics

## Troubleshooting

### Check Collector Logs
```bash
kubectl logs -l app=otel-collector -f
```

### Check Prometheus Targets
```bash
kubectl port-forward svc/prometheus 9090:9090
# Navigate to Status > Targets in Prometheus UI
```

### Verify Metrics Export
```bash
# Check if backend is sending metrics
kubectl logs -l app=nestjs-backend | grep "OpenTelemetry"
```

### Test Collector Endpoint
```bash
kubectl port-forward svc/otel-collector 4318:4318
curl http://localhost:4318/v1/metrics
```

## Customization

### Adjust Cost Calculation

Edit `backend/src/dynamic-queue-consumer/dynamic-queue-consumer.service.ts`:
```typescript
const estimatedCost = processingTime * 0.001; // Adjust multiplier
```

### Add More Metrics

1. Update `telemetry.service.ts` to create new metrics
2. Update `dynamic-queue-consumer.service.ts` to record metrics
3. Update Grafana dashboard JSON
4. Redeploy

### Change Retention

Edit `prometheus-deployment.yaml`:
```yaml
args:
  - '--storage.tsdb.retention.time=30d'  # Change retention period
```

## Resource Requirements

Minimum resources:
- OpenTelemetry Collector: 128Mi RAM, 100m CPU
- Prometheus: 512Mi RAM, 250m CPU
- Grafana: 256Mi RAM, 100m CPU

Adjust based on your metrics volume.

