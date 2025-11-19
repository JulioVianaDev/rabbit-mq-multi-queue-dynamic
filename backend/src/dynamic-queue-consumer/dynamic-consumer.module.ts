import { Module } from '@nestjs/common';
import { RabbitMQModule } from '@golevelup/nestjs-rabbitmq';
import { DynamicQueueConsumerService } from './dynamic-queue-consumer.service';
import { TelemetryModule } from '../telemetry/telemetry.module';

@Module({
  imports: [
    RabbitMQModule.forRoot({
      uri: process.env.RABBITMQ_URI || 'amqp://localhost:5672',
      connectionInitOptions: { wait: false },
    }),
    TelemetryModule,
  ],
  providers: [DynamicQueueConsumerService],
  exports: [DynamicQueueConsumerService],
})
export class DynamicConsumerModule {}
