use crate::stock;

/// The items with `threshold` units or fewer, scarcest first.
///
/// `'warehouse` is the warehouse the returned items are borrowed from.
pub fn low_stock<'warehouse>(
    warehouse: &'warehouse stock::Warehouse,
    threshold: u32,
) -> Vec<&'warehouse stock::Item> {
    let mut scarce = Vec::new();

    for item in warehouse.items() {
        if item.quantity() <= threshold {
            scarce.push(item);
        }
    }

    scarce.sort_by(by_quantity_then_sku);

    return scarce;
}

fn by_quantity_then_sku(left: &&stock::Item, right: &&stock::Item) -> std::cmp::Ordering {
    let by_quantity = left.quantity().cmp(&right.quantity());

    if by_quantity != std::cmp::Ordering::Equal {
        return by_quantity;
    }

    return left.sku().cmp(&right.sku());
}
