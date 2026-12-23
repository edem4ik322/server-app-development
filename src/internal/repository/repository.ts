import { AlertStatus, CreateAlertRecordInput, ReorderAlert } from '../domain/alert';
import { CreateProductInput, Product, UpdateProductInput } from '../domain/product';
import {
  CreateStockItemInput,
  IssueStockInput,
  StockItem,
  StockTransaction,
} from '../domain/stock';
import { CreateUserInput, CreateUserWithRoleInput, User } from '../domain/user';
import {
  CreateWarehouseInput,
  UpdateWarehouseInput,
  Warehouse,
} from '../domain/warehouse';

export interface UserRepository {
  create(input: CreateUserInput): Promise<User>;
  createWithRoleCode(input: CreateUserWithRoleInput): Promise<User>;
  getById(id: string): Promise<User>;
  getByEmail(email: string): Promise<User>;
  list(limit: number, offset: number): Promise<User[]>;
  delete(id: string): Promise<void>;
}

export interface WarehouseRepository {
  create(input: CreateWarehouseInput): Promise<Warehouse>;
  getById(id: string): Promise<Warehouse>;
  list(limit: number, offset: number, sortBy?: string): Promise<Warehouse[]>;
  update(input: UpdateWarehouseInput): Promise<Warehouse>;
  delete(id: string): Promise<void>;
}

export interface ProductRepository {
  create(input: CreateProductInput): Promise<Product>;
  getById(id: string): Promise<Product>;
  getBySku(sku: string): Promise<Product>;
  list(limit: number, offset: number, sortBy?: string): Promise<Product[]>;
  update(input: UpdateProductInput): Promise<Product>;
  delete(id: string): Promise<void>;
}

export interface StockRepository {
  createItem(input: CreateStockItemInput): Promise<StockItem>;
  getItemById(id: string): Promise<StockItem>;
  listItemsByWarehouse(
    warehouseId: string,
    limit: number,
    offset: number
  ): Promise<StockItem[]>;
  deleteItem(id: string): Promise<void>;
  issueStock(input: IssueStockInput): Promise<StockTransaction>;
}

export interface AlertRepository {
  create(input: CreateAlertRecordInput): Promise<ReorderAlert>;
  getById(id: string): Promise<ReorderAlert>;
  hasActiveByProductId(productId: string): Promise<boolean>;
  updateStatus(id: string, status: AlertStatus): Promise<ReorderAlert>;
}
