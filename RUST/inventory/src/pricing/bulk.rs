use super::{IDiscount, Money, PercentOff};

/// A percentage off that only applies once an order is large enough.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Bulk {
    minimum_quantity: u32,
    reduction: PercentOff,
}

impl Bulk {
    pub fn new(minimum_quantity: u32, percent: u8) -> Self {
        return Self {
            minimum_quantity,
            reduction: PercentOff::new(percent),
        };
    }

    pub fn minimum_quantity(&self) -> u32 {
        return self.minimum_quantity;
    }

    pub fn percent(&self) -> u8 {
        return self.reduction.percent();
    }
}

impl IDiscount for Bulk {
    fn total(&self, unit_price: Money, quantity: u32) -> Money {
        if quantity < self.minimum_quantity {
            return unit_price * quantity;
        }

        return self.reduction.total(unit_price, quantity);
    }

    fn name(&self) -> &'static str {
        return "bulk";
    }
}
