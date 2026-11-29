use inventory::{pricing, report, stock};

fn main() {
    let mut warehouse = build_warehouse();

    show_stock(&warehouse);
    show_movements(&mut warehouse);
    show_pricing();
    show_report(&warehouse);
}

fn build_warehouse() -> stock::Warehouse {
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
        stock::Item::new(stock::Sku::new(1003), "gizmo", 3, pricing::Money::new(7, 0)),
    ];

    let mut warehouse = stock::Warehouse::new();

    for item in items {
        if let Err(error) = warehouse.add(item) {
            println!("could not add item: {error}");
        }
    }

    return warehouse;
}

fn show_stock(warehouse: &stock::Warehouse) {
    println!("== Stock (structs & getters) ==");

    for item in warehouse.items() {
        println!(
            "{}  {:<8} {:>4} x {:>7} = {:>8}",
            item.sku(),
            item.name(),
            item.quantity(),
            item.unit_price(),
            item.value()
        );
    }
}

fn show_movements(warehouse: &mut stock::Warehouse) {
    println!("\n== Movements (Result & errors) ==");

    let widget = stock::Sku::new(1001);
    let gadget = stock::Sku::new(1002);
    let missing = stock::Sku::new(4040);

    show_outcome("receive 12", gadget, warehouse.receive(gadget, 12));
    show_outcome("ship 30", widget, warehouse.ship(widget, 30));
    show_outcome("ship 500", widget, warehouse.ship(widget, 500));
    show_outcome("ship 1", missing, warehouse.ship(missing, 1));
}

fn show_outcome(action: &str, sku: stock::Sku, outcome: Result<u32, stock::Error>) {
    let written = match outcome {
        Ok(quantity) => format!("{quantity} in stock"),
        Err(error) => format!("error: {error}"),
    };

    println!("{action:>10} of {sku} -> {written}");
}

fn show_pricing() {
    println!("\n== Pricing (trait objects) ==");

    let unit_price = pricing::Money::new(2, 50);

    let discounts: Vec<pricing::Discount> = vec![
        Box::new(pricing::NoDiscount::new()),
        Box::new(pricing::PercentOff::new(5)),
        Box::new(pricing::Bulk::new(50, 15)),
    ];

    for quantity in [10, 50] {
        println!("{quantity} widgets at {unit_price}:");

        for discount in &discounts {
            println!(
                "{:>12}: {:>8}",
                discount.name(),
                discount.total(unit_price, quantity)
            );
        }

        if let Some(discount) = pricing::cheapest(&discounts, unit_price, quantity) {
            println!("{:>12}: {}", "cheapest", discount.name());
        }
    }
}

fn show_report(warehouse: &stock::Warehouse) {
    println!("\n== Report (loops & borrowing) ==");

    let summary = report::summarize(warehouse);

    println!("distinct items: {}", summary.distinct_items());
    println!("   total units: {}", summary.total_units());
    println!("   total value: {}", summary.total_value());

    for item in report::low_stock(warehouse, 20) {
        println!(
            "low stock: {} {} ({} left)",
            item.sku(),
            item.name(),
            item.quantity()
        );
    }
}
