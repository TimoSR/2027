//! Uses the crate the way another crate would: through its public paths only.

use inventory::{pricing, report, stock};

fn stocked_warehouse() -> stock::Warehouse {
    let mut warehouse = stock::Warehouse::new();

    warehouse
        .add(stock::Item::new(
            stock::Sku::new(1001),
            "widget",
            120,
            pricing::Money::new(2, 50),
        ))
        .expect("widget is new");

    warehouse
        .add(stock::Item::new(
            stock::Sku::new(1002),
            "gadget",
            8,
            pricing::Money::new(19, 99),
        ))
        .expect("gadget is new");

    return warehouse;
}

#[test]
fn shipping_changes_the_report() {
    let mut warehouse = stocked_warehouse();

    let left = warehouse
        .ship(stock::Sku::new(1001), 110)
        .expect("enough widgets");
    let summary = report::summarize(&warehouse);

    assert_eq!(left, 10);
    assert_eq!(summary.distinct_items(), 2);
    assert_eq!(summary.total_units(), 18);
    // 10 x $2.50 + 8 x $19.99
    assert_eq!(summary.total_value(), pricing::Money::new(184, 92));
}

#[test]
fn low_stock_follows_deliveries() {
    let mut warehouse = stocked_warehouse();

    assert_eq!(report::low_stock(&warehouse, 10).len(), 1);

    warehouse
        .receive(stock::Sku::new(1002), 50)
        .expect("gadget is stocked");

    assert!(report::low_stock(&warehouse, 10).is_empty());
}

#[test]
fn a_failed_shipment_is_a_typed_error() {
    let mut warehouse = stocked_warehouse();

    let outcome = warehouse.ship(stock::Sku::new(1002), 9);

    assert_eq!(
        outcome,
        Err(stock::Error::InsufficientStock {
            sku: stock::Sku::new(1002),
            requested: 9,
            available: 8,
        })
    );
}

#[test]
fn sku_text_from_outside_finds_an_item() {
    let mut warehouse = stocked_warehouse();
    let sku: stock::Sku = "SKU-1002".parse().expect("well-formed SKU");

    assert_eq!(warehouse.ship(sku, 8), Ok(0));
}

#[test]
fn an_item_can_be_priced_with_the_cheapest_discount() {
    let warehouse = stocked_warehouse();
    let widget = warehouse
        .find(stock::Sku::new(1001))
        .expect("widget is stocked");

    let discounts: Vec<pricing::Discount> = vec![
        Box::new(pricing::NoDiscount::new()),
        Box::new(pricing::PercentOff::new(5)),
        Box::new(pricing::Bulk::new(50, 15)),
    ];

    let best =
        pricing::cheapest(&discounts, widget.unit_price(), 100).expect("there are discounts");

    assert_eq!(best.name(), "bulk");
    // 100 x $2.50 less 15%
    assert_eq!(
        best.total(widget.unit_price(), 100),
        pricing::Money::new(212, 50)
    );
}
