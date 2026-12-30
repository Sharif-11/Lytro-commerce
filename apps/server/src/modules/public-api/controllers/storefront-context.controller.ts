import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { SkipTenant } from '../../../common/decorators/skip-tenant';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { StorefrontSecretGuard } from '../../../common/guards/storefront-secret.guard';
import { PrimaryWatch } from '../../../database/primary-watch';
import { MovedOrders } from '../../shop-link/services/moved-orders';
import {
  StorefrontContextService,
  type StorefrontContext,
} from '../services/storefront-context.service';

const storefrontContextSchema = z.object({
  outcome: z.enum(['open', 'closed', 'not_found']),
  shop: z
    .object({
      slug: z.string(),
      storefrontEnabled: z.boolean(),
      key: z.string(),
      origin: z.string(),
      mainHost: z.string().nullable(),
      publicOrigin: z.string(),
      oldLink: z.boolean(),
    })
    .nullable(),
  // Slice 9.9 (D9-14, D9-25): orders can't be placed while the database can't be written, so the shop shows its banner.
  savingPaused: z.boolean(),
});
class StorefrontContextDto extends createZodDto(storefrontContextSchema) {}

// SHOP-LINK-CHANGE-DESIGN SLC-14: where an order's shop now is, when the link its tracking page was sent with stopped.
class MovedOrderDto extends createZodDto(z.object({ origin: z.string().nullable() })) {}

// Slice 12, agreed 2026-10-29: the storefront's own server asks which shop a host serves and the key it calls the
// public API with. Not a public API route and never on a shop's host: only a request carrying the storefront's secret,
// which the edge never adds, is answered (StorefrontSecretGuard).
@ApiExcludeController()
@Controller('internal/storefront')
@SkipTenant()
@UseGuards(StorefrontSecretGuard)
export class StorefrontContextController {
  constructor(
    @Inject(StorefrontContextService) private readonly context: StorefrontContextService,
    @Inject(PrimaryWatch) private readonly watch: Pick<PrimaryWatch, 'canSave'>,
    @Inject(MovedOrders) private readonly moved: Pick<MovedOrders, 'originOf'>,
  ) {}

  @Get('context')
  @ResponseMessage('ShopRetrieved')
  @ZodResponse({ type: StorefrontContextDto })
  async read(
    @Query('host') host: string | undefined,
  ): Promise<StorefrontContext & { savingPaused: boolean }> {
    const context: StorefrontContext = host
      ? await this.context.forHost(host)
      : { outcome: 'not_found', shop: null };
    return { ...context, savingPaused: !this.watch.canSave() };
  }

  /**
   * SLC-14 (Q6): a tracking or payment link sent with an old link that has since stopped -- its host has no shop, or a
   * shop without that order -- finds the current main address of the shop with that order, or null.
   */
  @Get('moved-order')
  @ResponseMessage('ShopRetrieved')
  @ZodResponse({ type: MovedOrderDto })
  async movedOrder(
    @Query('host') host: string | undefined,
    @Query('trackingId') trackingId: string | undefined,
  ): Promise<{ origin: string | null }> {
    if (!host || !trackingId || trackingId.length > 32) return { origin: null };
    return { origin: await this.moved.originOf(host, trackingId) };
  }
}
