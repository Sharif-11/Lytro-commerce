import { createZodDto } from 'nestjs-zod';
import { incompleteOrderListSchema, incompleteOrderSchema } from '@lytronix/validators';

// MORE-ORDERS-PLAN MO-4: the incomplete orders' list and one of them.
export class IncompleteOrderDto extends createZodDto(incompleteOrderSchema) {}
export class IncompleteOrderListDto extends createZodDto(incompleteOrderListSchema) {}
