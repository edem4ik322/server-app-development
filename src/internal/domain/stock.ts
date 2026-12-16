export type StockTxType = 'RECEIPT' | 'ISSUE' | 'TRANSFER' | 'ADJUSTMENT';

export interface StockItem {
  id: string;
  productId: string;
  warehouseId: string;
  quantity: number;
  binLocation: string;
  updatedAt: Date;
}

export interface CreateStockItemInput {
  productId: string;
  warehouseId: string;
  quantity: number;
  binLocation: string;
}

export interface StockTransaction {
  id: string;
  productId: string;
  warehouseId: string;
  userId: string;
  txType: StockTxType;
  quantity: number;
  createdAt: Date;
}

export interface IssueStockInput {
  productId: string;
  warehouseId: string;
  userId: string;
  binLocation: string;
  quantity: number;
}
