//! Money and the discounts that reduce an order's total.

mod bulk;
mod money;
mod no_discount;
mod percent_off;

#[cfg(test)]
mod tests;

pub use bulk::Bulk;
pub use money::Money;
pub use no_discount::NoDiscount;
pub use percent_off::PercentOff;

/// The interface every discount implements: a name and the total it charges
/// for an order.
pub trait IDiscount {
    /// What `quantity` units at `unit_price` cost under this discount.
    fn total(&self, unit_price: Money, quantity: u32) -> Money;
    fn name(&self) -> &'static str;
}

/// A value of any type that implements [`IDiscount`]: a `PercentOff`, a
/// `Bulk`, or a type added later.
///
/// Use this when one list or variable has to hold different kinds of discount.
pub type Discount = Box<dyn IDiscount>;

/// The discount that charges the least for an order, or `None` when there are
/// no discounts to choose from. The first one wins a tie.
///
/// `'discounts` is the list the returned discount is borrowed from.
pub fn cheapest<'discounts>(
    discounts: &'discounts [Discount],
    unit_price: Money,
    quantity: u32,
) -> Option<&'discounts Discount> {
    let mut best: Option<&'discounts Discount> = None;

    for discount in discounts {
        let total = discount.total(unit_price, quantity);

        let is_better = match best {
            Some(current) => total < current.total(unit_price, quantity),
            None => true,
        };

        if is_better {
            best = Some(discount);
        }
    }

    return best;
}
