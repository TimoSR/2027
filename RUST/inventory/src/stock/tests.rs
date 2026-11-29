use crate::pricing;

use super::*;

fn widget() -> Item {
    return Item::new(Sku::new(1001), "widget", 120, pricing::Money::new(2, 50));
}

fn gadget() -> Item {
    return Item::new(Sku::new(1002), "gadget", 8, pricing::Money::new(19, 99));
}

fn sample_warehouse() -> Warehouse {
    let mut warehouse = Warehouse::new();

    warehouse.add(gadget()).expect("gadget is new");
    warehouse.add(widget()).expect("widget is new");

    return warehouse;
}

#[test]
fn sku_displays_with_prefix() {
    assert_eq!(Sku::new(1001).to_string(), "SKU-1001");
    assert_eq!(Sku::new(1001).number(), 1001);
}

#[test]
fn sku_parses_its_own_display_form() {
    assert_eq!("SKU-1001".parse::<Sku>(), Ok(Sku::new(1001)));
}

#[test]
fn sku_rejects_malformed_text() {
    let malformed = [
        "1001",
        "SKU-",
        "SKU-12a",
        "SKU-+12",
        "sku-1001",
        "SKU-99999999999",
        "",
    ];

    for text in malformed {
        assert_eq!(
            text.parse::<Sku>(),
            Err(Error::MalformedSku(text.to_string()))
        );
    }
}

#[test]
fn item_getters() {
    let item = widget();

    assert_eq!(item.sku(), Sku::new(1001));
    assert_eq!(item.name(), "widget");
    assert_eq!(item.quantity(), 120);
    assert_eq!(item.unit_price(), pricing::Money::new(2, 50));
}

#[test]
fn item_value_is_price_times_quantity() {
    assert_eq!(widget().value(), pricing::Money::new(300, 0));
}

#[test]
fn new_warehouse_is_empty() {
    let warehouse = Warehouse::new();

    assert!(warehouse.is_empty());
    assert_eq!(warehouse.len(), 0);
    assert_eq!(warehouse.total_value(), pricing::Money::zero());
}

#[test]
fn add_stores_the_item() {
    let warehouse = sample_warehouse();

    assert_eq!(warehouse.len(), 2);
    assert_eq!(warehouse.find(Sku::new(1001)), Some(&widget()));
}

#[test]
fn add_refuses_a_duplicate_sku() {
    let mut warehouse = sample_warehouse();

    assert_eq!(
        warehouse.add(widget()),
        Err(Error::DuplicateSku(Sku::new(1001)))
    );
    assert_eq!(warehouse.len(), 2);
}

#[test]
fn find_unknown_sku_is_none() {
    assert_eq!(sample_warehouse().find(Sku::new(4040)), None);
}

#[test]
fn items_come_back_in_sku_order() {
    let warehouse = sample_warehouse();

    let items = warehouse.items();

    assert_eq!(items.len(), 2);
    assert_eq!(items[0].name(), "widget");
    assert_eq!(items[1].name(), "gadget");
}

#[test]
fn receive_adds_units() {
    let mut warehouse = sample_warehouse();

    assert_eq!(warehouse.receive(Sku::new(1002), 12), Ok(20));
}

#[test]
fn receive_unknown_sku_fails() {
    let mut warehouse = sample_warehouse();

    assert_eq!(
        warehouse.receive(Sku::new(4040), 1),
        Err(Error::UnknownSku(Sku::new(4040)))
    );
}

#[test]
fn ship_removes_units() {
    let mut warehouse = sample_warehouse();

    assert_eq!(warehouse.ship(Sku::new(1001), 20), Ok(100));
    assert_eq!(warehouse.ship(Sku::new(1001), 100), Ok(0));
}

#[test]
fn ship_more_than_in_stock_fails_and_ships_nothing() {
    let mut warehouse = sample_warehouse();

    let outcome = warehouse.ship(Sku::new(1002), 9);

    assert_eq!(
        outcome,
        Err(Error::InsufficientStock {
            sku: Sku::new(1002),
            requested: 9,
            available: 8,
        })
    );
    assert_eq!(warehouse.find(Sku::new(1002)), Some(&gadget()));
}

#[test]
fn ship_unknown_sku_fails() {
    let mut warehouse = sample_warehouse();

    assert_eq!(
        warehouse.ship(Sku::new(4040), 1),
        Err(Error::UnknownSku(Sku::new(4040)))
    );
}

#[test]
fn total_value_sums_every_item() {
    // 120 x $2.50 + 8 x $19.99
    assert_eq!(
        sample_warehouse().total_value(),
        pricing::Money::new(459, 92)
    );
}

#[test]
fn errors_read_as_sentences() {
    let insufficient = Error::InsufficientStock {
        sku: Sku::new(1002),
        requested: 9,
        available: 8,
    };

    assert_eq!(
        Error::UnknownSku(Sku::new(7)).to_string(),
        "no item with SKU-7"
    );
    assert_eq!(
        Error::DuplicateSku(Sku::new(7)).to_string(),
        "SKU-7 is already in the warehouse"
    );
    assert_eq!(
        insufficient.to_string(),
        "cannot ship 9 of SKU-1002, only 8 in stock"
    );
    assert_eq!(
        Error::MalformedSku("abc".to_string()).to_string(),
        "\"abc\" is not a SKU"
    );
}
