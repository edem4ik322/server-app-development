export interface Product {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  minStockLevel: number;
  unitOfMeasure: string;
  createdAt: Date;
}

export interface CreateProductInput {
  sku: string;
  name: string;
  categoryId: string;
  minStockLevel: number;
  unitOfMeasure: string;
}

export interface UpdateProductInput {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  minStockLevel: number;
  unitOfMeasure: string;
}
