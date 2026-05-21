import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SchoolsModule } from '../schools/schools.module';
import { SettingsModule } from '../settings/settings.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [PrismaModule, AuthModule, SchoolsModule, SettingsModule],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
