use std::f64::consts::PI;

use super::*;

fn close(actual: f64, expected: f64) -> bool {
    return (actual - expected).abs() < 1e-9;
}

#[test]
fn circle_area() {
    assert!(close(Circle::new(1.0).area(), PI));
    assert!(close(Circle::new(2.0).area(), 4.0 * PI));
}

#[test]
fn zero_radius_circle_has_no_area() {
    assert_eq!(Circle::new(0.0).area(), 0.0);
}

#[test]
fn rect_area() {
    assert_eq!(Rect::new(2.0, 5.0).area(), 10.0);
}

#[test]
fn names() {
    assert_eq!(Circle::new(1.0).name(), "circle");
    assert_eq!(Rect::new(1.0, 1.0).name(), "rect");
}

#[test]
fn total_area_sums_mixed_shapes() {
    let shapes: Vec<Shape> = vec![Box::new(Circle::new(1.0)), Box::new(Rect::new(3.0, 4.0))];

    assert!(close(total_area(&shapes), PI + 12.0));
}

#[test]
fn total_area_of_nothing_is_zero() {
    assert_eq!(total_area(&[]), 0.0);
}

#[test]
fn constructors_store_the_dimensions() {
    let circle = Circle::new(2.5);
    let rect = Rect::new(3.0, 4.0);

    assert_eq!(circle.radius(), 2.5);
    assert_eq!(rect.width(), 3.0);
    assert_eq!(rect.height(), 4.0);
}
