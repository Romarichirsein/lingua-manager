import { NestFactory } from '@nestjs/core';
import { AppModule } from './src/app.module';
import { PlansService } from './src/plans/plans.service';

async function bootstrap() {
    const app = await NestFactory.createApplicationContext(AppModule);
    const service = app.get(PlansService);
    try {
        const plans = await service.findAll();
        console.log('--- RAW SERVICE OUTPUT ---');
        console.log(JSON.stringify(plans, null, 2));
    } catch (e) {
        console.error('--- SERVICE ERROR ---');
        console.error(e);
    } finally {
        await app.close();
    }
}
bootstrap();
