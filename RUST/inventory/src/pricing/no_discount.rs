use super::{IDiscount, Money};

/// Full price: every unit costs the unit price.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct NoDiscount;

impl NoDiscount {
    pub fn new() -> Self {
        return Self;
    }
}

impl IDiscount for NoDiscount {
    fn total(&self, unit_price: Money, quantity: u32) -> Money {
        return unit_price * quantity;
    }

    fn name(&self) -> &'static str {
        return "no discount";
    }
}
