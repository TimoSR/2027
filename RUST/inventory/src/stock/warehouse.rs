use crate::pricing;

use super::{Error, Item, Sku};

/// The items in stock, kept in SKU order.
#[derive(Debug, Clone, Default)]
pub struct Warehouse {
    items: std::collections::BTreeMap<Sku, Item>,
}

impl Warehouse {
    pub fn new() -> Self {
        return Self {
            items: std::collections::BTreeMap::new(),
        };
    }

    /// Starts stocking a new kind of item.
    pub fn add(&mut self, item: Item) -> Result<(), Error> {
        if self.items.contains_key(&item.sku()) {
            return Err(Error::DuplicateSku(item.sku()));
        }

        self.items.insert(item.sku(), item);

        return Ok(());
    }

    /// Takes delivery of more units and returns the new quantity in stock.
    pub fn receive(&mut self, sku: Sku, quantity: u32) -> Result<u32, Error> {
        let item = match self.items.get_mut(&sku) {
            Some(item) => item,
            None => return Err(Error::UnknownSku(sku)),
        };

        item.add_units(quantity);

        return Ok(item.quantity());
    }

    /// Sends units out and returns the quantity left in stock. Nothing is
    /// shipped unless the whole order can be.
    pub fn ship(&mut self, sku: Sku, quantity: u32) -> Result<u32, Error> {
        let item = match self.items.get_mut(&sku) {
            Some(item) => item,
            None => return Err(Error::UnknownSku(sku)),
        };

        if quantity > item.quantity() {
            return Err(Error::InsufficientStock {
                sku,
                requested: quantity,
                available: item.quantity(),
            });
        }

        item.remove_units(quantity);

        return Ok(item.quantity());
    }

    pub fn find(&self, sku: Sku) -> Option<&Item> {
        return self.items.get(&sku);
    }

    /// Every item, in SKU order.
    pub fn items(&self) -> Vec<&Item> {
        let mut items = Vec::with_capacity(self.items.len());

        for item in self.items.values() {
            items.push(item);
        }

        return items;
    }

    /// How many kinds of item are stocked, not how many units.
    pub fn len(&self) -> usize {
        return self.items.len();
    }

    pub fn is_empty(&self) -> bool {
        return self.items.is_empty();
    }

    /// What everything in stock is worth.
    pub fn total_value(&self) -> pricing::Money {
        let mut total = pricing::Money::zero();

        for item in self.items.values() {
            total = total + item.value();
        }

        return total;
    }
}
