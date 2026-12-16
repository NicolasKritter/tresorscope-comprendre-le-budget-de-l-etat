import type {ReceiptCategoryType} from '../../../shared/domain/models/receipts';

export interface DonutArc {
  category: ReceiptCategoryType;
  label: string;
  shortLabel: string;
  amount: number;
  pct: number;
  color: string;
  dashArray: string;
  dashOffset: number;
}

export interface GenericDonutArc {
  code: string;
  label: string;
  amount: number;
  pct: number;
  color: string;
  dashArray: string;
  dashOffset: number;
  isClickable: boolean;
}
