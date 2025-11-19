#!/usr/bin/env node

/**
 * RabbitMQ Load Test Script
 *
 * This script sends messages to multiple RabbitMQ queues to test
 * the load balancing and auto-scaling capabilities of the NestJS backend.
 *
 * Usage:
 *   node load-test.js [options]
 *
 * Options:
 *   --queues <number>     Number of queues to use (default: 10)
 *   --messages <number>   Number of messages per queue (default: 100)
 *   --interval <ms>       Interval between messages in ms (default: 100)
 *   --host <host>         RabbitMQ host (default: localhost)
 *   --port <port>         RabbitMQ port (default: 5672)
 *   --user <user>         RabbitMQ username (default: admin)
 *   --pass <pass>         RabbitMQ password (default: admin)
 */

const amqp = require("amqplib");

// Configuration - Heavy load to scale pods to 10
const config = {
  queues: parseInt(process.argv[process.argv.indexOf("--queues") + 1]) || 20,  // Increased from 10 to 20
  messages:
    parseInt(process.argv[process.argv.indexOf("--messages") + 1]) || 1000,  // Increased from 100 to 1000
  interval:
    parseInt(process.argv[process.argv.indexOf("--interval") + 1]) || 10,  // Reduced from 100ms to 10ms for faster sending
  host: process.argv[process.argv.indexOf("--host") + 1] || "localhost",
  port: parseInt(process.argv[process.argv.indexOf("--port") + 1]) || 5672,
  user: process.argv[process.argv.indexOf("--user") + 1] || "admin",
  pass: process.argv[process.argv.indexOf("--pass") + 1] || "admin",
};

const RABBITMQ_URI = `amqp://${config.user}:${config.pass}@${config.host}:${config.port}`;

// Statistics
const stats = {
  sent: 0,
  errors: 0,
  startTime: Date.now(),
  queues: [],
};

/**
 * Generate queue names
 */
function generateQueueNames(count) {
  return Array.from({ length: count }, (_, i) => `webhook.instance${i + 1}`);
}

/**
 * Send messages to a specific queue
 */
async function sendMessagesToQueue(channel, queueName, messageCount, interval) {
  try {
    // Assert queue with single-active-consumer
    await channel.assertQueue(queueName, {
      durable: true,
      arguments: {
        "x-single-active-consumer": true,
      },
    });

    console.log(
      `📤 Starting to send ${messageCount} messages to ${queueName}...`
    );

    for (let i = 1; i <= messageCount; i++) {
      const message = {
        queue: queueName,
        messageId: i,
        timestamp: new Date().toISOString(),
        data: {
          test: true,
          payload: `Test message ${i} for ${queueName}`,
          random: Math.random().toString(36).substring(7),
        },
      };

      const sent = channel.sendToQueue(
        queueName,
        Buffer.from(JSON.stringify(message)),
        { persistent: true }
      );

      if (sent) {
        stats.sent++;
        if (i % 10 === 0) {
          process.stdout.write(
            `\r  ${queueName}: ${i}/${messageCount} messages sent`
          );
        }
      } else {
        stats.errors++;
        console.error(`\n❌ Failed to send message ${i} to ${queueName}`);
      }

      // Wait before sending next message
      if (i < messageCount) {
        await new Promise((resolve) => setTimeout(resolve, interval));
      }
    }

    console.log(`\n✅ Completed sending messages to ${queueName}`);
    stats.queues.push(queueName);
  } catch (error) {
    console.error(
      `\n❌ Error sending messages to ${queueName}:`,
      error.message
    );
    stats.errors++;
  }
}

/**
 * Main function
 */
async function main() {
  console.log("🚀 RabbitMQ Load Test Script");
  console.log("=".repeat(50));
  console.log("Configuration:");
  console.log(`  Queues: ${config.queues}`);
  console.log(`  Messages per queue: ${config.messages}`);
  console.log(`  Interval: ${config.interval}ms`);
  console.log(`  RabbitMQ: ${config.host}:${config.port}`);
  console.log("=".repeat(50));
  console.log("");

  let connection;
  let channel;

  try {
    // Connect to RabbitMQ
    console.log("🔌 Connecting to RabbitMQ...");
    connection = await amqp.connect(RABBITMQ_URI);
    channel = await connection.createChannel();

    console.log("✅ Connected to RabbitMQ\n");

    // Generate queue names
    const queueNames = generateQueueNames(config.queues);
    console.log(
      `📋 Generated ${queueNames.length} queue names:\n  ${queueNames.join(
        ", "
      )}\n`
    );

    // Send messages to all queues in parallel
    console.log("📨 Starting to send messages...\n");
    stats.startTime = Date.now();

    const promises = queueNames.map((queueName) =>
      sendMessagesToQueue(channel, queueName, config.messages, config.interval)
    );

    await Promise.all(promises);

    // Print statistics
    const duration = ((Date.now() - stats.startTime) / 1000).toFixed(2);
    const messagesPerSecond = (stats.sent / duration).toFixed(2);

    console.log("\n" + "=".repeat(50));
    console.log("📊 Statistics:");
    console.log(`  Total messages sent: ${stats.sent}`);
    console.log(`  Errors: ${stats.errors}`);
    console.log(`  Queues used: ${stats.queues.length}`);
    console.log(`  Duration: ${duration}s`);
    console.log(`  Messages per second: ${messagesPerSecond}`);
    console.log("=".repeat(50));
    console.log("\n✅ Load test completed!");
  } catch (error) {
    console.error("\n❌ Fatal error:", error.message);
    process.exit(1);
  } finally {
    // Close connections
    if (channel) {
      await channel.close();
    }
    if (connection) {
      await connection.close();
    }
    console.log("\n🔌 Disconnected from RabbitMQ");
  }
}

// Run the script
main().catch(console.error);
