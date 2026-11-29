use crate::pricing;

use super::Sku;

/// One kind of item and how many units of it are in stock.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Item {
    sku: Sku,
    name: String,
    quantity: u32,
    unit_price: pricing::Money,
}

impl Item {
    pub fn new(sku: Sku, name: &str, quantity: u32, unit_price: pricing::Money) -> Self {
        return Self {
            sku,
            name: name.to_string(),
            quantity,
            unit_price,
        };
    }

    pub fn sku(&self) -> Sku {
        return self.sku;
    }

    pub fn name(&self) -> &str {
        return &self.name;
    }

    pub fn quantity(&self) -> u32 {
        return self.quantity;
    }

    pub fn unit_price(&self) -> pricing::Money {
        return self.unit_price;
    }

    /// What all the units in stock are worth at the unit price.
    pub fn value(&self) -> pricing::Money {
        return self.unit_price * self.quantity;
    }

    /// Only the warehouse changes quantities, so that every change is checked.
    pub(super) fn add_units(&mut self, quantity: u32) {
        self.quantity = self.quantity.saturating_add(quantity);
    }

    pub(super) fn remove_units(&mut self, quantity: u32) {
        self.quantity = self.quantity.saturating_sub(quantity);
    }
}
