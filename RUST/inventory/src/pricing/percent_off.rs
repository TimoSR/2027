use super::{IDiscount, Money};

/// A fixed percentage off the whole order.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PercentOff {
    percent: u8,
}

impl PercentOff {
    /// A `percent` above 100 is treated as 100: the order is free, not paid for.
    pub fn new(percent: u8) -> Self {
        if percent > 100 {
            return Self { percent: 100 };
        }

        return Self { percent };
    }

    pub fn percent(&self) -> u8 {
        return self.percent;
    }
}

impl IDiscount for PercentOff {
    fn total(&self, unit_price: Money, quantity: u32) -> Money {
        let full_price = unit_price * quantity;

        return full_price - full_price.percent(self.percent);
    }

    fn name(&self) -> &'static str {
        return "percent off";
    }
}
