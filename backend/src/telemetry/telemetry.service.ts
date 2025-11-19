import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MeterProvider, MetricReader, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { Resource } from '@opentelemetry/resources';
import { SemanticResourceAttributes } from '@opentelemetry/semantic-conventions';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { metrics, trace } from '@opentelemetry/api';

@Injectable()
export class TelemetryService implements OnModuleInit {
  private readonly logger = new Logger(TelemetryService.name);
  private meterProvider: MeterProvider | null = null;
  private sdk: NodeSDK | null = null;

  async onModuleInit() {
    try {
      this.initializeOpenTelemetry();
      this.logger.log('✅ OpenTelemetry initialized successfully');
    } catch (error) {
      this.logger.error('❌ Failed to initialize OpenTelemetry:', error);
    }
  }

  private initializeOpenTelemetry() {
    const serviceName = process.env.OTEL_SERVICE_NAME || 'nestjs-backend';
    const serviceVersion = process.env.OTEL_SERVICE_VERSION || '1.0.0';
    const otlpEndpoint =
      process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://otel-collector:4318';

    // Create resource
    const resource = new Resource({
      [SemanticResourceAttributes.SERVICE_NAME]: serviceName,
      [SemanticResourceAttributes.SERVICE_VERSION]: serviceVersion,
      [SemanticResourceAttributes.DEPLOYMENT_ENVIRONMENT]:
        process.env.NODE_ENV || 'production',
    });

    // Create metric exporter
    const metricExporter = new OTLPMetricExporter({
      url: `${otlpEndpoint}/v1/metrics`,
    });

    // Create metric reader
    const metricReader: MetricReader = new PeriodicExportingMetricReader({
      exporter: metricExporter,
      exportIntervalMillis: 10000, // Export every 10 seconds
    });

    // Create meter provider
    this.meterProvider = new MeterProvider({
      resource,
      readers: [metricReader],
    });

    // Set global meter provider
    metrics.setGlobalMeterProvider(this.meterProvider);

    // Initialize tracing
    const traceExporter = new OTLPTraceExporter({
      url: `${otlpEndpoint}/v1/traces`,
    });

    // Create SDK with tracing support (let it use default span processor)
    this.sdk = new NodeSDK({
      resource,
      traceExporter,
      // Don't pass metricReader or spanProcessor to avoid version conflicts
      // NodeSDK will handle tracing, we handle metrics separately
    });

    // Start the SDK
    this.sdk.start();

    this.logger.log(
      `📊 OpenTelemetry configured: ${serviceName} v${serviceVersion}`,
    );
    this.logger.log(`📡 Metrics exporter: ${otlpEndpoint}/v1/metrics`);
    this.logger.log(`🔍 Traces exporter: ${otlpEndpoint}/v1/traces`);
  }

  getMeter(name: string, version?: string) {
    if (!this.meterProvider) {
      throw new Error('OpenTelemetry not initialized');
    }
    return this.meterProvider.getMeter(name, version);
  }

  isInitialized(): boolean {
    return this.meterProvider !== null;
  }

  getTracer(name: string, version?: string) {
    return trace.getTracer(name, version);
  }

  async shutdown() {
    if (this.sdk) {
      await this.sdk.shutdown();
      this.logger.log('🔌 OpenTelemetry shut down');
    } else if (this.meterProvider) {
      await this.meterProvider.shutdown();
      this.logger.log('🔌 OpenTelemetry shut down');
    }
  }
}

