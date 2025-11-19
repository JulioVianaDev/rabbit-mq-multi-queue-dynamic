import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DynamicConsumerModule } from './dynamic-queue-consumer/dynamic-consumer.module';

@Module({
  imports: [DynamicConsumerModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
