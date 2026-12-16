export interface Warehouse {
  id: string;
  name: string;
  address: string;
  isActive: boolean;
  createdAt: Date;
}

export interface CreateWarehouseInput {
  name: string;
  address: string;
  isActive?: boolean;
}

export interface UpdateWarehouseInput {
  id: string;
  name: string;
  address: string;
  isActive: boolean;
}
