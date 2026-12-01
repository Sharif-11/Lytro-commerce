import { Module } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { DrizzleVisitDaysStore } from '../../database/adapters/visits.adapter';
import { LIMITS_REDIS } from '../shared/limits/tokens';
import { VisitCounter } from './services/visit-counter';
import { VisitFlush } from './services/visit-flush';
import { VisitMarkers } from './services/visit-markers';
import { VisitReads } from './services/visit-reads';
import { MemoryVisitStore } from './stores/memory-visit-store';
import { RedisVisitStore } from './stores/redis-visit-store';
import { VISIT_DAYS_STORE, VISIT_STORE } from './tokens';

/**
 * VISIT-COUNTER-PLAN (the owner, 2026-12-01): each shop's storefront visits. Counted in the shared Redis -- never a
 * database write per visit -- flushed hourly into daily figures, read by the console; the markers that keep the team's
 * and the seller's own visits out. Without REDIS_URL (development, tests) the counts wait in this process's memory.
 */
@Module({
  providers: [
    {
      provide: VISIT_STORE,
      inject: [LIMITS_REDIS],
      useFactory: (redis: Redis | null) =>
        redis === null ? new MemoryVisitStore() : new RedisVisitStore(redis),
    },
    { provide: VISIT_DAYS_STORE, useClass: DrizzleVisitDaysStore },
    VisitMarkers,
    VisitCounter,
    VisitFlush,
    VisitReads,
  ],
  exports: [VisitMarkers, VisitCounter, VisitFlush, VisitReads],
})
export class VisitsModule {}
