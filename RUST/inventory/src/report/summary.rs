use crate::{pricing, stock};

/// The headline numbers of a warehouse.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Summary {
    distinct_items: usize,
    total_units: u64,
    total_value: pricing::Money,
}

impl Summary {
    pub fn new(distinct_items: usize, total_units: u64, total_value: pricing::Money) -> Self {
        return Self {
            distinct_items,
            total_units,
            total_value,
        };
    }

    /// How many kinds of item are stocked.
    pub fn distinct_items(&self) -> usize {
        return self.distinct_items;
    }

    /// How many units are in stock across every item.
    pub fn total_units(&self) -> u64 {
        return self.total_units;
    }

    pub fn total_value(&self) -> pricing::Money {
        return self.total_value;
    }
}

/// Counts up what a warehouse holds.
pub fn summarize(warehouse: &stock::Warehouse) -> Summary {
    let mut total_units: u64 = 0;

    for item in warehouse.items() {
        total_units += u64::from(item.quantity());
    }

    return Summary::new(warehouse.len(), total_units, warehouse.total_value());
}
