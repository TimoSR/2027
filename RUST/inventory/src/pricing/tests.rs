use super::*;

#[test]
fn money_new_combines_units_and_cents() {
    assert_eq!(Money::new(2, 50).cents(), 250);
    assert_eq!(Money::new(0, 5), Money::from_cents(5));
}

#[test]
fn money_zero_is_no_cents() {
    assert_eq!(Money::zero().cents(), 0);
}

#[test]
fn money_adds_and_multiplies() {
    assert_eq!(Money::new(1, 25) + Money::new(0, 75), Money::new(2, 0));
    assert_eq!(Money::new(2, 50) * 4, Money::new(10, 0));
}

#[test]
fn money_subtraction_stops_at_zero() {
    assert_eq!(Money::new(5, 0) - Money::new(1, 50), Money::new(3, 50));
    assert_eq!(Money::new(1, 0) - Money::new(2, 0), Money::zero());
}

#[test]
fn money_percent_rounds_down() {
    assert_eq!(Money::new(10, 0).percent(15), Money::new(1, 50));
    assert_eq!(Money::from_cents(99).percent(10), Money::from_cents(9));
}

#[test]
fn money_orders_by_amount() {
    assert!(Money::new(1, 99) < Money::new(2, 0));
}

#[test]
fn money_displays_with_two_cent_digits() {
    assert_eq!(Money::new(12, 5).to_string(), "$12.05");
    assert_eq!(Money::zero().to_string(), "$0.00");
}

#[test]
fn money_display_honours_width() {
    assert_eq!(format!("{:>8}", Money::new(2, 50)), "   $2.50");
}

#[test]
fn no_discount_charges_full_price() {
    assert_eq!(
        NoDiscount::new().total(Money::new(2, 50), 4),
        Money::new(10, 0)
    );
}

#[test]
fn percent_off_reduces_the_whole_order() {
    assert_eq!(
        PercentOff::new(10).total(Money::new(2, 50), 4),
        Money::new(9, 0)
    );
}

#[test]
fn percent_off_is_capped_at_one_hundred() {
    let discount = PercentOff::new(250);

    assert_eq!(discount.percent(), 100);
    assert_eq!(discount.total(Money::new(2, 50), 4), Money::zero());
}

#[test]
fn bulk_applies_only_from_the_minimum_quantity() {
    let discount = Bulk::new(10, 20);

    assert_eq!(discount.total(Money::new(1, 0), 9), Money::new(9, 0));
    assert_eq!(discount.total(Money::new(1, 0), 10), Money::new(8, 0));
}

#[test]
fn bulk_getters() {
    let discount = Bulk::new(10, 20);

    assert_eq!(discount.minimum_quantity(), 10);
    assert_eq!(discount.percent(), 20);
}

#[test]
fn names() {
    assert_eq!(NoDiscount::new().name(), "no discount");
    assert_eq!(PercentOff::new(5).name(), "percent off");
    assert_eq!(Bulk::new(10, 20).name(), "bulk");
}

fn sample_discounts() -> Vec<Discount> {
    return vec![
        Box::new(NoDiscount::new()),
        Box::new(PercentOff::new(5)),
        Box::new(Bulk::new(50, 15)),
    ];
}

#[test]
fn cheapest_picks_percent_off_for_a_small_order() {
    let discounts = sample_discounts();

    let best = cheapest(&discounts, Money::new(2, 0), 10).expect("there are discounts");

    assert_eq!(best.name(), "percent off");
}

#[test]
fn cheapest_picks_bulk_for_a_large_order() {
    let discounts = sample_discounts();

    let best = cheapest(&discounts, Money::new(2, 0), 50).expect("there are discounts");

    assert_eq!(best.name(), "bulk");
}

#[test]
fn cheapest_keeps_the_first_on_a_tie() {
    let discounts: Vec<Discount> = vec![Box::new(NoDiscount::new()), Box::new(Bulk::new(50, 15))];

    let best = cheapest(&discounts, Money::new(2, 0), 10).expect("there are discounts");

    assert_eq!(best.name(), "no discount");
}

#[test]
fn cheapest_of_nothing_is_none() {
    assert!(cheapest(&[], Money::new(2, 0), 10).is_none());
}
