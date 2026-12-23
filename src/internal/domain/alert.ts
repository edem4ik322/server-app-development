export type AlertStatus = 'NEW' | 'IN_PROGRESS' | 'ORDERED' | 'RESOLVED';

export interface ReorderAlert {
  id: string;
  productId: string;
  currentQty: number;
  minQty: number;
  status: AlertStatus;
  createdBy: string | null;
  createdAt: Date;
}

export interface CreateAlertRecordInput {
  productId: string;
  currentQty: number;
  minQty: number;
  status: AlertStatus;
  createdBy: string;
}
