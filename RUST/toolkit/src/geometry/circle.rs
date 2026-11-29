use std::f64::consts::PI;

use super::IShape;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Circle {
    radius: f64,
}

impl Circle {
    pub fn new(radius: f64) -> Self {
        return Self { radius };
    }

    pub fn radius(&self) -> f64 {
        return self.radius;
    }
}

impl IShape for Circle {
    fn area(&self) -> f64 {
        return PI * self.radius * self.radius;
    }

    fn name(&self) -> &'static str {
        return "circle";
    }
}
