# RabbitMQ Load Test Script

A simple Node.js script to generate load on RabbitMQ queues for testing the auto-scaling capabilities of the NestJS backend.

## Installation

```bash
cd load-test
npm install
```

## Usage

### Basic Usage

```bash
node load-test.js
```

This will:
- Connect to RabbitMQ at `localhost:5672`
- Create 10 queues (`webhook.instance1` through `webhook.instance10`)
- Send 100 messages to each queue
- Wait 100ms between each message

### Command Line Options

```bash
node load-test.js [options]
```

**Options:**
- `--queues <number>` - Number of queues to use (default: 10)
- `--messages <number>` - Number of messages per queue (default: 100)
- `--interval <ms>` - Interval between messages in milliseconds (default: 100)
- `--host <host>` - RabbitMQ host (default: localhost)
- `--port <port>` - RabbitMQ port (default: 5672)
- `--user <user>` - RabbitMQ username (default: admin)
- `--pass <pass>` - RabbitMQ password (default: admin)

### Examples

**Light load test:**
```bash
node load-test.js --queues 5 --messages 50 --interval 200
```

**Medium load test:**
```bash
node load-test.js --queues 10 --messages 100 --interval 100
```

**Heavy load test:**
```bash
node load-test.js --queues 20 --messages 500 --interval 50
```

**Custom RabbitMQ connection:**
```bash
node load-test.js --host rabbitmq.example.com --port 5672 --user myuser --pass mypass
```

**Using npm scripts:**
```bash
npm run test:light   # 5 queues, 50 messages each, 200ms interval
npm run test:medium  # 10 queues, 100 messages each, 100ms interval
npm run test:heavy   # 20 queues, 500 messages each, 50ms interval
```

## Testing with Kubernetes

### Option 1: Port Forward

```bash
# In one terminal, port forward RabbitMQ
kubectl port-forward svc/rabbitmq-service 5672:5672

# In another terminal, run the load test
cd load-test
npm install
node load-test.js --host localhost --port 5672
```

### Option 2: Run Inside Cluster

```bash
# Create a temporary pod
kubectl run load-test --image=node:20-alpine --rm -it --restart=Never -- sh

# Inside the pod
apk add --no-cache git
git clone <your-repo> /tmp/repo
cd /tmp/repo/load-test
npm install
node load-test.js --host rabbitmq-service --port 5672
```

### Option 3: Create a Job

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: load-test
spec:
  template:
    spec:
      containers:
      - name: load-test
        image: node:20-alpine
        command: ["sh", "-c"]
        args:
        - |
          apk add --no-cache git
          git clone <your-repo> /tmp/repo
          cd /tmp/repo/load-test
          npm install
          node load-test.js --host rabbitmq-service --port 5672
      restartPolicy: Never
```

## Monitoring HPA

While running the load test, watch the HPA scale up:

```bash
# Watch HPA
kubectl get hpa nestjs-backend-hpa -w

# Watch pods
kubectl get pods -l app=nestjs-backend -w

# Check resource usage
kubectl top pods -l app=nestjs-backend
```

## Message Format

Each message sent to the queue has the following structure:

```json
{
  "queue": "webhook.instance1",
  "messageId": 1,
  "timestamp": "2024-01-01T12:00:00.000Z",
  "data": {
    "test": true,
    "payload": "Test message 1 for webhook.instance1",
    "random": "abc123"
  }
}
```

## Output

The script provides real-time feedback:

```
🚀 RabbitMQ Load Test Script
==================================================
Configuration:
  Queues: 10
  Messages per queue: 100
  Interval: 100ms
  RabbitMQ: localhost:5672
==================================================

🔌 Connecting to RabbitMQ...
✅ Connected to RabbitMQ

📋 Generated 10 queue names:
  webhook.instance1, webhook.instance2, ...

📨 Starting to send messages...

📤 Starting to send 100 messages to webhook.instance1...
  webhook.instance1: 100/100 messages sent
✅ Completed sending messages to webhook.instance1
...

==================================================
📊 Statistics:
  Total messages sent: 1000
  Errors: 0
  Queues used: 10
  Duration: 12.34s
  Messages per second: 81.03
==================================================

✅ Load test completed!
```

## Troubleshooting

### Connection Refused

Make sure RabbitMQ is running and accessible:
```bash
# Check if RabbitMQ is running (Docker)
docker ps | grep rabbitmq

# Check if RabbitMQ is running (Kubernetes)
kubectl get pods -l app=rabbitmq
```

### Authentication Failed

Verify your credentials:
```bash
# Test connection
node load-test.js --user admin --pass admin
```

### Queues Not Being Consumed

Check if the NestJS backend is running and consuming queues:
```bash
# Check backend logs
kubectl logs -l app=nestjs-backend -f
```

## Performance Tips

1. **Start with light load**: Begin with `--queues 5 --messages 50` to verify everything works
2. **Gradually increase**: Increase load gradually to observe HPA behavior
3. **Monitor resources**: Watch CPU and memory usage while testing
4. **Adjust interval**: Lower interval = higher load, but may overwhelm the system

