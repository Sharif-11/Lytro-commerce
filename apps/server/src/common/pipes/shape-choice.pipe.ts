import type { PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { ZodValidationPipe } from './validation.pipe';

/**
 * A body that comes in one of two shapes, checked against the one its own fields name (SA-8: a phone's push token, or a
 * browser's subscription), so a mistake is named field by field as that shape names it -- where a union of both would
 * only say the body fits neither.
 */
export class ShapeChoicePipe implements PipeTransform {
  private readonly first: ZodValidationPipe;
  private readonly second: ZodValidationPipe;

  constructor(
    private readonly isFirst: (value: unknown) => boolean,
    first: z.ZodType,
    second: z.ZodType,
  ) {
    this.first = new ZodValidationPipe(first);
    this.second = new ZodValidationPipe(second);
  }

  transform(value: unknown): unknown {
    return this.isFirst(value) ? this.first.transform(value) : this.second.transform(value);
  }
}
