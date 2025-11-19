import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { AmqpConnection } from '@golevelup/nestjs-rabbitmq';
import * as crypto from 'crypto';
import { TelemetryService } from '../telemetry/telemetry.service';
import {
  Counter,
  Histogram,
  Meter,
  Tracer,
  Span,
  SpanKind,
  context,
  trace,
} from '@opentelemetry/api';

interface ConsumerTask {
  queueName: string;
  consumerTag: string;
}

@Injectable()
export class DynamicQueueConsumerService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(DynamicQueueConsumerService.name);
  private activeTasks: Map<string, ConsumerTask> = new Map();
  private discoveryInterval?: NodeJS.Timeout;
  private readonly consumerId: string;

  // OpenTelemetry metrics
  private meter: Meter | null = null;
  private tracer: Tracer | null = null;
  private messagesConsumedCounter: Counter | null = null;
  private messagesProcessedCounter: Counter | null = null;
  private messagesErrorCounter: Counter | null = null;
  private processingTimeHistogram: Histogram | null = null;
  private processingCostCounter: Counter | null = null;
  private queuesPerPodGauge: any | null = null;
  private messagesPerPodCounter: Counter | null = null;
  private messagesPerQueuePerInstanceCounter: Counter | null = null;

  constructor(
    private readonly amqpConnection: AmqpConnection,
    @Optional() private readonly telemetryService?: TelemetryService,
  ) {
    // Unique consumer ID for this instance (pod name + random)
    this.consumerId = `${process.env.HOSTNAME || 'local'}-${crypto.randomBytes(4).toString('hex')}`;
  }

  private initializeMetrics() {
    if (!this.meter) return;

    // Counter for messages consumed from queues
    this.messagesConsumedCounter = this.meter.createCounter(
      'rabbitmq_messages_consumed_total',
      {
        description: 'Total number of messages consumed from RabbitMQ queues',
        unit: '1',
      },
    );

    // Counter for messages successfully processed
    this.messagesProcessedCounter = this.meter.createCounter(
      'rabbitmq_messages_processed_total',
      {
        description: 'Total number of messages successfully processed',
        unit: '1',
      },
    );

    // Counter for message processing errors
    this.messagesErrorCounter = this.meter.createCounter(
      'rabbitmq_messages_error_total',
      {
        description: 'Total number of message processing errors',
        unit: '1',
      },
    );

    // Histogram for processing time
    this.processingTimeHistogram = this.meter.createHistogram(
      'rabbitmq_message_processing_duration_seconds',
      {
        description: 'Time taken to process messages from RabbitMQ queues',
        unit: 's',
      },
    );

    // Counter for estimated processing cost (in arbitrary cost units)
    this.processingCostCounter = this.meter.createCounter(
      'rabbitmq_processing_cost_total',
      {
        description:
          'Estimated processing cost based on CPU time and resources',
        unit: 'cost_unit',
      },
    );

    // Observable gauge for queues per pod (updated periodically)
    this.queuesPerPodGauge = this.meter.createObservableGauge(
      'rabbitmq_queues_per_pod',
      {
        description: 'Number of queues being consumed by this pod',
        unit: '1',
      },
    );

    // Counter for messages per pod
    this.messagesPerPodCounter = this.meter.createCounter(
      'rabbitmq_messages_per_pod_total',
      {
        description: 'Total messages consumed by this pod',
        unit: '1',
      },
    );

    // Counter for messages per queue per instanceKey
    this.messagesPerQueuePerInstanceCounter = this.meter.createCounter(
      'rabbitmq_messages_per_queue_per_instance_total',
      {
        description: 'Total messages consumed per queue per instanceKey',
        unit: '1',
      },
    );

    // Register callback to update queues per pod gauge
    if (this.queuesPerPodGauge) {
      this.meter.addBatchObservableCallback(
        (observableResult) => {
          const activeQueues = this.activeTasks.size;
          observableResult.observe(
            this.queuesPerPodGauge as any,
            activeQueues,
            {
              consumer: this.consumerId,
              pod: process.env.HOSTNAME || 'unknown',
            },
          );
        },
        [this.queuesPerPodGauge],
      );
    }

    this.logger.log('📊 OpenTelemetry metrics initialized');
  }

  async onModuleInit() {
    this.logger.log(`🚀 Consumer started with ID: ${this.consumerId}`);

    // Initialize metrics after TelemetryService is ready
    if (this.telemetryService) {
      try {
        // Wait for TelemetryService to be initialized (with retry)
        let retries = 10;
        while (!this.telemetryService.isInitialized() && retries > 0) {
          await new Promise((resolve) => setTimeout(resolve, 100));
          retries--;
        }

        if (this.telemetryService.isInitialized()) {
          this.meter = this.telemetryService.getMeter(
            'queue-consumer',
            '1.0.0',
          );
          this.tracer = this.telemetryService.getTracer(
            'queue-consumer',
            '1.0.0',
          );
          this.initializeMetrics();
        } else {
          this.logger.warn(
            'TelemetryService not initialized after waiting, metrics will not be available',
          );
        }
      } catch (error) {
        this.logger.warn('Failed to initialize OpenTelemetry metrics:', error);
      }
    }

    await this.startDiscovery();
  }

  async onModuleDestroy() {
    await this.stopAllConsumers();
    if (this.discoveryInterval) {
      clearInterval(this.discoveryInterval);
    }
  }

  /**
   * Periodically discover NEW queues only (no rebalancing needed!)
   */
  private async startDiscovery(): Promise<void> {
    this.logger.log('Starting queue discovery...');

    // Initial discovery
    await this.discoverNewQueues();

    // Check for NEW queues every 30 seconds (not rebalancing!)
    this.discoveryInterval = setInterval(async () => {
      await this.discoverNewQueues();
    }, 30000);
  }

  /**
   * Discover new queues and start consuming them
   * Uses simple approach: try to consume all queues, RabbitMQ handles balancing
   */
  private async discoverNewQueues(): Promise<void> {
    try {
      const allQueues = await this.getAvailableQueues();

      if (allQueues.length === 0) {
        this.logger.warn('No queues found');
        return;
      }

      this.logger.log(
        `📊 Found ${allQueues.length} queues, attempting to consume all...`,
      );

      // Try to consume ALL queues
      // RabbitMQ's single-active-consumer will automatically balance
      for (const queueName of allQueues) {
        if (!this.activeTasks.has(queueName)) {
          await this.startConsumer(queueName);
        }
      }
    } catch (error) {
      this.logger.error('Error in queue discovery:', error);
    }
  }

  /**
   * Main balancing logic using Consistent Hashing
   */
  private async discoverAndBalance(): Promise<void> {
    try {
      // Get all available queues
      const allQueues = await this.getAvailableQueues();

      if (allQueues.length === 0) {
        this.logger.warn('No queues found');
        return;
      }

      // Get all active consumers from RabbitMQ
      const activeConsumers = await this.getActiveConsumers(allQueues);

      // Calculate which queues THIS instance should consume
      const myQueues = this.calculateMyQueues(allQueues, activeConsumers);

      this.logger.log(
        `📊 Total queues: ${allQueues.length}, Active consumers: ${activeConsumers.size}, My assignment: ${myQueues.length}`,
      );

      // Start consuming new queues
      for (const queueName of myQueues) {
        if (!this.activeTasks.has(queueName)) {
          await this.startConsumer(queueName);
        }
      }

      // Stop consuming queues no longer assigned to me
      const currentQueues = Array.from(this.activeTasks.keys());
      for (const queueName of currentQueues) {
        if (!myQueues.includes(queueName)) {
          await this.stopConsumer(queueName);
        }
      }
    } catch (error) {
      this.logger.error('Error in queue balancing:', error);
    }
  }

  /**
   * Calculate which queues this consumer should handle
   * Uses consistent hashing for fair distribution
   */
  private calculateMyQueues(
    allQueues: string[],
    activeConsumers: Set<string>,
  ): string[] {
    const consumers = Array.from(activeConsumers).sort(); // Sort for consistency
    const myIndex = consumers.indexOf(this.consumerId);

    if (myIndex === -1) {
      // This consumer not yet registered, try to consume all queues
      // RabbitMQ will handle making us active or standby
      return allQueues;
    }

    const totalConsumers = consumers.length;
    const totalQueues = allQueues.length;

    // Calculate base distribution
    const baseQueuesPerConsumer = Math.floor(totalQueues / totalConsumers);
    const remainingQueues = totalQueues % totalConsumers;

    // First N consumers get one extra queue
    const myQueueCount =
      myIndex < remainingQueues
        ? baseQueuesPerConsumer + 1
        : baseQueuesPerConsumer;

    // Calculate start index for this consumer
    const startIndex =
      myIndex < remainingQueues
        ? myIndex * (baseQueuesPerConsumer + 1)
        : remainingQueues * (baseQueuesPerConsumer + 1) +
          (myIndex - remainingQueues) * baseQueuesPerConsumer;

    const myQueues = allQueues.slice(startIndex, startIndex + myQueueCount);

    this.logger.log(`🎯 My queue assignment: ${myQueues.join(', ')}`);

    return myQueues;
  }

  /**
   * Get list of active consumers by trying to consume all queues
   * RabbitMQ will tell us who's active via consumer_cancelled event
   */
  private async getActiveConsumers(queues: string[]): Promise<Set<string>> {
    const activeConsumers = new Set<string>();
    activeConsumers.add(this.consumerId); // Always include self

    try {
      const channel = this.amqpConnection.channel;

      // Check each queue to see who's consuming it
      for (const queueName of queues) {
        try {
          const queueInfo = await channel.checkQueue(queueName);

          // If queue has consumers, extract consumer tags
          // Note: This is a simplified approach
          // In production, you might want to use RabbitMQ Management API
          if (queueInfo.consumerCount > 0) {
            // We know there are consumers, add placeholder
            // In reality, you'd parse consumer tags or use management API
          }
        } catch (error) {
          // Queue might not exist yet
        }
      }
    } catch (error) {
      this.logger.error('Error getting active consumers:', error);
    }

    // For simplicity, we'll use a lightweight approach:
    // Try to consume all queues, RabbitMQ handles who becomes active
    return activeConsumers;
  }

  /**
   * Alternative: Simple round-robin without checking other consumers
   * Each pod tries ALL queues, RabbitMQ picks who's active
   */
  private async discoverAndBalanceSimple(): Promise<void> {
    try {
      const allQueues = await this.getAvailableQueues();

      if (allQueues.length === 0) {
        this.logger.warn('No queues found');
        return;
      }

      this.logger.log(
        `📊 Found ${allQueues.length} queues, attempting to consume all...`,
      );

      // Try to consume ALL queues
      // RabbitMQ's single-active-consumer will automatically balance
      for (const queueName of allQueues) {
        if (!this.activeTasks.has(queueName)) {
          await this.startConsumer(queueName);
        }
      }
    } catch (error) {
      this.logger.error('Error in queue balancing:', error);
    }
  }

  /**
   * Start consuming a specific queue with Single Active Consumer
   */
  private async startConsumer(queueName: string): Promise<void> {
    try {
      const channel = this.amqpConnection.channel;

      // Assert queue with single-active-consumer
      await channel.assertQueue(queueName, {
        durable: true,
        arguments: {
          'x-single-active-consumer': true,
        },
      });

      // Set prefetch to 1 for sequential processing
      await channel.prefetch(1);

      // Start consuming
      const { consumerTag } = await channel.consume(
        queueName,
        async (msg) => {
          if (!msg) {
            // Consumer cancelled by RabbitMQ (we're not active)
            this.logger.warn(
              `Consumer cancelled for ${queueName} - we're standby`,
            );
            this.activeTasks.delete(queueName);
            return;
          }

          try {
            await this.handleMessage(queueName, msg);
            channel.ack(msg);
          } catch (error) {
            this.logger.error(
              `Error processing message from ${queueName}:`,
              error,
            );
            channel.nack(msg, false, true);
          }
        },
        {
          noAck: false,
          consumerTag: `${this.consumerId}:${queueName}`, // Identifiable consumer tag
        },
      );

      this.activeTasks.set(queueName, {
        queueName,
        consumerTag,
      });

      this.logger.log(`✅ Registered consumer for queue: ${queueName}`);

      // Record queue activation metric
      if (this.meter) {
        // Note: Gauge metrics need to be handled differently in OpenTelemetry
        // For now, we'll use a counter that increments when a queue is activated
        if (this.messagesConsumedCounter) {
          // This is a workaround - in production you'd use an ObservableGauge
          this.logger.debug(
            `📊 Queue ${queueName} activated for consumer ${this.consumerId}`,
          );
        }
      }
    } catch (error: any) {
      // Queue might already have active consumer, that's OK!
      // We'll be in standby mode
      if (
        error.message?.includes('in use') ||
        error.message?.includes('RESOURCE_LOCKED')
      ) {
        this.logger.log(
          `⏸️  Queue ${queueName} already has active consumer, we're standby`,
        );
      } else {
        this.logger.error(`Failed to start consumer for ${queueName}:`, error);
      }
    }
  }

  /**
   * Stop consuming a specific queue
   */
  private async stopConsumer(queueName: string): Promise<void> {
    const task = this.activeTasks.get(queueName);
    if (!task) return;

    try {
      const channel = this.amqpConnection.channel;
      await channel.cancel(task.consumerTag);
      this.activeTasks.delete(queueName);

      this.logger.log(`🛑 Stopped consuming queue: ${queueName}`);
    } catch (error) {
      this.logger.error(`Error stopping consumer for ${queueName}:`, error);
    }
  }

  /**
   * Stop all active consumers
   */
  private async stopAllConsumers(): Promise<void> {
    const queues = Array.from(this.activeTasks.keys());
    await Promise.all(queues.map((q) => this.stopConsumer(q)));
  }

  /**
   * Get available queues from your data source
   */
  private async getAvailableQueues(): Promise<string[]> {
    // OPTION 1: From Database (recommended)
    // const instances = await this.instanceRepository.find({ active: true });
    // return instances.map(i => `webhook.${i.instanceKey}`);

    // OPTION 2: From RabbitMQ Management API
    try {
      const response = await fetch(
        `${process.env.RABBITMQ_MANAGEMENT_URL || 'http://localhost:15672'}/api/queues`,
        {
          headers: {
            Authorization:
              'Basic ' +
              Buffer.from(
                `${process.env.RABBITMQ_USER || 'guest'}:${process.env.RABBITMQ_PASS || 'guest'}`,
              ).toString('base64'),
          },
        },
      );

      if (!response.ok) {
        throw new Error(`Management API error: ${response.status}`);
      }

      const queues = await response.json();
      return queues
        .filter((q: any) => q.name.startsWith('webhook.'))
        .map((q: any) => q.name);
    } catch (error) {
      this.logger.error('Error fetching queues from Management API:', error);
      // Fallback to static list
      return this.getStaticQueues();
    }
  }

  /**
   * Fallback: Static queue list
   */
  private getStaticQueues(): string[] {
    return [
      'webhook.instance1',
      'webhook.instance2',
      'webhook.instance3',
      'webhook.instance4',
      'webhook.instance5',
      'webhook.instance6',
      'webhook.instance7',
      'webhook.instance8',
      'webhook.instance9',
      'webhook.instance10',
    ];
  }

  /**
   * Extract instanceKey from queue name (e.g., "webhook.instance1" -> "instance1")
   */
  private extractInstanceKey(queueName: string): string {
    const parts = queueName.split('.');
    return parts.length > 1 ? parts[parts.length - 1] : queueName;
  }

  /**
   * Process individual message
   */
  private async handleMessage(queueName: string, msg: any): Promise<void> {
    const startTime = Date.now();
    const content = JSON.parse(msg.content.toString());
    const instanceKey = this.extractInstanceKey(queueName);

    // Start tracing span
    const span = this.tracer?.startSpan(`process_message_${queueName}`, {
      kind: SpanKind.CONSUMER,
      attributes: {
        'queue.name': queueName,
        'queue.instance_key': instanceKey,
        'consumer.id': this.consumerId,
        'message.id': content.messageId || 'unknown',
        'pod.name': process.env.HOSTNAME || 'unknown',
      },
    });

    try {
      // Record message consumed
      if (this.messagesConsumedCounter) {
        this.messagesConsumedCounter.add(1, {
          queue: queueName,
          consumer: this.consumerId,
          status: 'consumed',
        });
      }

      // Record messages per pod
      if (this.messagesPerPodCounter) {
        this.messagesPerPodCounter.add(1, {
          consumer: this.consumerId,
          pod: process.env.HOSTNAME || 'unknown',
        });
      }

      // Record messages per queue per instanceKey
      if (this.messagesPerQueuePerInstanceCounter) {
        this.messagesPerQueuePerInstanceCounter.add(1, {
          queue: queueName,
          instance_key: instanceKey,
          consumer: this.consumerId,
        });
      }

      this.logger.log(
        `📨 [${this.consumerId}] Processing from ${queueName}:`,
        content,
      );

      // Process webhook within span context
      if (span) {
        await context.with(trace.setSpan(context.active(), span), async () => {
          await this.processWebhook(queueName, content);
        });
      } else {
        await this.processWebhook(queueName, content);
      }

      const processingTime = (Date.now() - startTime) / 1000; // Convert to seconds

      // Record successful processing
      if (this.messagesProcessedCounter) {
        this.messagesProcessedCounter.add(1, {
          queue: queueName,
          consumer: this.consumerId,
          status: 'success',
        });
      }

      // Record processing time
      if (this.processingTimeHistogram) {
        this.processingTimeHistogram.record(processingTime, {
          queue: queueName,
          consumer: this.consumerId,
          instance_key: instanceKey,
          status: 'success',
        });
      }

      // Calculate and record estimated cost
      const estimatedCost = processingTime * 0.001;
      if (this.processingCostCounter) {
        this.processingCostCounter.add(estimatedCost, {
          queue: queueName,
          consumer: this.consumerId,
          cost_type: 'processing',
        });
      }

      // Update span with success attributes
      if (span) {
        span.setAttributes({
          'processing.time_seconds': processingTime,
          'processing.cost': estimatedCost,
          'processing.status': 'success',
        });
        span.setStatus({ code: 1 }); // OK
        span.end();
      }

      this.logger.log(
        `✅ [${this.consumerId}] Completed ${queueName} in ${processingTime.toFixed(2)}s (cost: ${estimatedCost.toFixed(4)})`,
      );
    } catch (error) {
      const processingTime = (Date.now() - startTime) / 1000;

      // Record error
      if (this.messagesErrorCounter) {
        this.messagesErrorCounter.add(1, {
          queue: queueName,
          consumer: this.consumerId,
          status: 'error',
          error_type:
            error instanceof Error ? error.constructor.name : 'unknown',
        });
      }

      // Record processing time for errors too
      if (this.processingTimeHistogram) {
        this.processingTimeHistogram.record(processingTime, {
          queue: queueName,
          consumer: this.consumerId,
          instance_key: instanceKey,
          status: 'error',
        });
      }

      // Update span with error attributes
      if (span) {
        span.setAttributes({
          'processing.time_seconds': processingTime,
          'processing.status': 'error',
          'error.type':
            error instanceof Error ? error.constructor.name : 'unknown',
          'error.message':
            error instanceof Error ? error.message : String(error),
        });
        span.setStatus({
          code: 2,
          message: error instanceof Error ? error.message : String(error),
        }); // ERROR
        span.end();
      }

      this.logger.error(
        `❌ [${this.consumerId}] Error processing ${queueName}:`,
        error,
      );

      throw error; // Re-throw to be handled by the caller
    }
  }

  private async processWebhook(queueName: string, data: any): Promise<void> {
    // Your business logic here
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}
