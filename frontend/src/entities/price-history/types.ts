// The change over the period: from the open of its first point to the
// current price.
export interface PeriodChange {
  amount: number;
  // The amount as a fraction of the open: 0.0114 for +1.14%.
  ratio: number;
}
