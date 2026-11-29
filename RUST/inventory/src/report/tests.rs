use crate::{pricing, stock};

use super::*;

fn sample_warehouse() -> stock::Warehouse {
    let items = [
        stock::Item::new(
            stock::Sku::new(1001),
            "widget",
            120,
            pricing::Money::new(2, 50),
        ),
        stock::Item::new(
            stock::Sku::new(1002),
            "gadget",
            8,
            pricing::Money::new(19, 99),
        ),
        stock::Item::new(stock::Sku::new(1003), "gizmo", 0, pricing::Money::new(7, 0)),
        stock::Item::new(
            stock::Sku::new(1004),
            "doohickey",
            8,
            pricing::Money::new(1, 0),
        ),
    ];

    let mut warehouse = stock::Warehouse::new();

    for item in items {
        warehouse.add(item).expect("every sample SKU is different");
    }

    return warehouse;
}

#[test]
fn summary_getters() {
    let summary = Summary::new(3, 40, pricing::Money::new(12, 0));

    assert_eq!(summary.distinct_items(), 3);
    assert_eq!(summary.total_units(), 40);
    assert_eq!(summary.total_value(), pricing::Money::new(12, 0));
}

#[test]
fn summarize_counts_items_units_and_value() {
    let summary = summarize(&sample_warehouse());

    // 120 x $2.50 + 8 x $19.99 + 0 x $7.00 + 8 x $1.00
    assert_eq!(summary, Summary::new(4, 136, pricing::Money::new(467, 92)));
}

#[test]
fn summarize_empty_warehouse_is_all_zero() {
    let summary = summarize(&stock::Warehouse::new());

    assert_eq!(summary, Summary::new(0, 0, pricing::Money::zero()));
}

#[test]
fn low_stock_lists_scarcest_first_then_by_sku() {
    let warehouse = sample_warehouse();

    let scarce = low_stock(&warehouse, 10);

    assert_eq!(scarce.len(), 3);
    assert_eq!(scarce[0].name(), "gizmo");
    assert_eq!(scarce[1].name(), "gadget");
    assert_eq!(scarce[2].name(), "doohickey");
}

#[test]
fn low_stock_threshold_is_inclusive() {
    let warehouse = sample_warehouse();

    assert_eq!(low_stock(&warehouse, 8).len(), 3);
    assert_eq!(low_stock(&warehouse, 7).len(), 1);
}

#[test]
fn low_stock_of_empty_warehouse_is_empty() {
    assert!(low_stock(&stock::Warehouse::new(), 10).is_empty());
}
