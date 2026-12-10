import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  coercedDateField,
  GatewayResult,
  PaymentMethod,
  PaymentMethodKind,
  PaymentPageReviewReason,
  PaymentSessionState,
  paymentSubmissionSchema,
  PaymentWay,
  PlanPaymentKind,
  WalletAccountType,
} from '@lytronix/validators';

/** SELLER-APP-DESIGN §7f (G-46, G-46b, G-56): what the seller typed, as the payment page takes it. */
export class LytroPaySubmissionDto extends createZodDto(paymentSubmissionSchema) {}

/** SELLER-APP-DESIGN §7f (G-40…G-56): the payment page as the app draws it; Lytro's account ids stay out. */
export class LytroPayViewDto extends createZodDto(
  z.object({
    paymentId: z.string(),
    kind: z.enum(PlanPaymentKind),
    label: z.string(),
    amount: z.string(),
    state: z.enum(PaymentSessionState),
    expiresAt: coercedDateField(),
    method: z.enum(PaymentMethod).nullable(),
    methods: z.array(
      z.object({
        method: z.enum(PaymentMethod),
        kind: z.enum(PaymentMethodKind),
        way: z.enum(PaymentWay),
        accountName: z.string(),
        number: z.string().nullable(),
        accountType: z.enum(WalletAccountType).nullable(),
        note: z.string().nullable(),
        bank: z
          .object({
            bankName: z.string(),
            accountNumber: z.string(),
            branch: z.string().nullable(),
            routingNumber: z.string().nullable(),
            swiftCode: z.string().nullable(),
            instructions: z.string().nullable(),
          })
          .nullable(),
      }),
    ),
    listenerOnline: z.boolean(),
    idChangesLeft: z.number(),
    gatewayResult: z.enum(GatewayResult).nullable(),
    submitted: z
      .object({
        method: z.enum(PaymentMethod),
        transactionId: z.string(),
        senderNumber: z.string().nullable(),
        submittedAt: coercedDateField(),
      })
      .nullable(),
    rejected: z.object({ note: z.string().nullable() }).nullable(),
    review: z.object({ reason: z.enum(PaymentPageReviewReason) }).nullable(),
    trust: z
      .object({
        what: z.enum(['plan', 'addon', 'top_up']),
        on: z.boolean(),
        until: coercedDateField().nullable(),
        waits: z.enum(['open', 'rejected']).nullable(),
      })
      .nullable(),
    pageUrl: z.string().nullable(),
  }),
) {}
