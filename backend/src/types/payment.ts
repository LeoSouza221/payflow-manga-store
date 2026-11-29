export interface Payment {
  id: string;
  orderId: string;
  amount: number;
  state: 'creating' | 'created' | 'unknown';
  provider: 'juntos_se_faz' | 'local_test';
  providerStatus: 'pending' | 'approved' | null;
  simulated: true;
  providerPaymentId: string | null;
  pixCode: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaymentRow {
  id: string;
  order_id: string;
  amount: string;
  state: Payment['state'];
  provider: Payment['provider'];
  provider_payment_id: string | null;
  pix_code: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface GatewayPayment {
  providerPaymentId: string;
  pixCode: string;
}

export interface PaymentGateway {
  create(amountInCents: number, reference: string): Promise<GatewayPayment>;
}
