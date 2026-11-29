use super::IShape;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Rect {
    width: f64,
    height: f64,
}

impl Rect {
    pub fn new(width: f64, height: f64) -> Self {
        return Self { width, height };
    }

    pub fn width(&self) -> f64 {
        return self.width;
    }

    pub fn height(&self) -> f64 {
        return self.height;
    }
}

impl IShape for Rect {
    fn area(&self) -> f64 {
        return self.width * self.height;
    }

    fn name(&self) -> &'static str {
        return "rect";
    }
}
