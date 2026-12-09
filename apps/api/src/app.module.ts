import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { type Environment, environmentSchema } from "./config/environment";
import { DashboardController } from "./dashboard/dashboard.controller";
import { CreateFactTables1796774400000 } from "./database/migrations/1796774400000-create-fact-tables";
import { EventsModule } from "./events/events.module";
import { HealthController } from "./health/health.controller";
import { RacesModule } from "./races/races.module";

@Module({
  imports: [
    EventsModule,
    RacesModule,
    ConfigModule.forRoot({
      isGlobal: true,
      skipProcessEnv: true,
      validate: (input) => environmentSchema.parse(input),
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) => ({
        type: "postgres",
        url: config.get("DATABASE_URL", { infer: true }),
        synchronize: false,
        migrations: [CreateFactTables1796774400000],
        migrationsRun: true,
      }),
    }),
  ],
  controllers: [DashboardController, HealthController],
})
export class AppModule {}
