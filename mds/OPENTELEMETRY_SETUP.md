# OpenTelemetry Setup Guide

This guide explains how to set up OpenTelemetry observability for monitoring RabbitMQ queue consumption, processing costs, and consumer performance.

## 📊 Metrics Collected

The following metrics are automatically collected:

1. **rabbitmq_messages_consumed_total** - Total messages consumed from queues (by queue, consumer)
2. **rabbitmq_messages_processed_total** - Total messages successfully processed (by queue, consumer)
3. **rabbitmq_messages_error_total** - Total message processing errors (by queue, consumer, error_type)
4. **rabbitmq_message_processing_duration_seconds** - Processing time histogram (by queue, consumer, status)
5. **rabbitmq_processing_cost_total** - Estimated processing cost (by queue, consumer, cost_type)

## 🚀 Quick Start

### 1. Install Dependencies

```bash
cd backend
npm install
```

### 2. Deploy OpenTelemetry Stack

```bash
cd kubernetes

# Deploy OpenTelemetry Collector
kubectl apply -f otel-collector-config.yaml
kubectl apply -f otel-collector-deployment.yaml

# Deploy Prometheus
kubectl apply -f prometheus-deployment.yaml

# Deploy Grafana
kubectl apply -f grafana-deployment.yaml

# Update backend deployment with OpenTelemetry env vars
kubectl apply -f deployment.yaml
```

### 3. Access Dashboards

**Grafana:**
```bash
kubectl port-forward svc/grafana 3000:3000
# Open http://localhost:3000
# Login: admin/admin
```

**Prometheus:**
```bash
kubectl port-forward svc/prometheus 9090:9090
# Open http://localhost:9090
```

## 📈 Dashboard Features

The Grafana dashboard includes:

1. **Messages Consumed per Queue** - Real-time consumption rate
2. **Messages Processed per Queue** - Success rate tracking
3. **Processing Time** - p95 and p50 latency by queue
4. **Error Rate** - Error tracking by queue
5. **Processing Cost by Queue** - Cost analysis per queue
6. **Total Cost by Consumer** - Cost per consumer instance
7. **Messages Consumed Table** - Detailed breakdown by consumer and queue
8. **Total Processing Cost** - Overall cost metric
9. **Success Rate** - Percentage of successful processing
10. **Total Messages Consumed** - Aggregate counter

## 💰 Cost Calculation

The cost metric uses a simple model:
```
cost = processing_time_seconds * 0.001 (cost_unit)
```

You can customize this in `dynamic-queue-consumer.service.ts`:
```typescript
const estimatedCost = processingTime * COST_PER_SECOND;
```

Adjust `COST_PER_SECOND` based on your actual infrastructure costs.

## 🔧 Configuration

### Environment Variables

The backend uses these OpenTelemetry environment variables:

- `OTEL_SERVICE_NAME` - Service name (default: `nestjs-backend`)
- `OTEL_SERVICE_VERSION` - Service version (default: `1.0.0`)
- `OTEL_EXPORTER_OTLP_ENDPOINT` - Collector endpoint (default: `http://otel-collector:4318`)
- `OTEL_RESOURCE_ATTRIBUTES` - Additional resource attributes

### OpenTelemetry Collector

The collector configuration (`otel-collector-config.yaml`) includes:

- **Receivers**: OTLP (HTTP and gRPC)
- **Processors**: Batch, memory limiter, resource
- **Exporters**: Prometheus, logging

### Prometheus Scraping

Prometheus is configured to scrape:
- OpenTelemetry Collector metrics endpoint
- NestJS backend pods (if metrics endpoint is exposed)

## 📊 Querying Metrics

### Example Prometheus Queries

**Total messages consumed:**
```promql
sum(rabbitmq_messages_consumed_total)
```

**Messages per second by queue:**
```promql
sum(rate(rabbitmq_messages_consumed_total[5m])) by (queue)
```

**Processing time p95:**
```promql
histogram_quantile(0.95, sum(rate(rabbitmq_message_processing_duration_seconds_bucket[5m])) by (le, queue))
```

**Error rate:**
```promql
sum(rate(rabbitmq_messages_error_total[5m])) by (queue)
```

**Total cost:**
```promql
sum(rabbitmq_processing_cost_total)
```

**Cost per consumer:**
```promql
sum(rate(rabbitmq_processing_cost_total[5m])) by (consumer)
```

## 🐛 Troubleshooting

### Metrics Not Appearing

1. Check if OpenTelemetry is initialized:
   ```bash
   kubectl logs -l app=nestjs-backend | grep "OpenTelemetry"
   ```

2. Verify collector is receiving data:
   ```bash
   kubectl logs -l app=otel-collector
   ```

3. Check Prometheus targets:
   - Open Prometheus UI
   - Go to Status > Targets
   - Verify all targets are UP

### Grafana Dashboard Not Loading

1. Verify Prometheus datasource:
   - Grafana > Configuration > Data Sources
   - Test Prometheus connection

2. Check dashboard JSON:
   - Import dashboard from `grafana/dashboard.json`
   - Or use the ConfigMap-based dashboard

### High Memory Usage

Adjust memory limits in:
- `otel-collector-deployment.yaml`
- `prometheus-deployment.yaml`

## 🔄 Updating Metrics

To add new metrics:

1. Update `telemetry.service.ts` to initialize new metrics
2. Update `dynamic-queue-consumer.service.ts` to record metrics
3. Update Grafana dashboard JSON to visualize new metrics
4. Redeploy services

## 📚 Additional Resources

- [OpenTelemetry Documentation](https://opentelemetry.io/docs/)
- [Prometheus Query Language](https://prometheus.io/docs/prometheus/latest/querying/basics/)
- [Grafana Dashboard Documentation](https://grafana.com/docs/grafana/latest/dashboards/)

