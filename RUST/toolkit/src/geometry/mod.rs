//! Shapes and their areas.

mod circle;
mod rect;

#[cfg(test)]
mod tests;

pub use circle::Circle;
pub use rect::Rect;

/// The interface every shape implements: a name and an area.
pub trait IShape {
    fn area(&self) -> f64;
    fn name(&self) -> &'static str;
}

/// A value of any type that implements [`IShape`]: a `Circle`, a `Rect`, or a
/// type added later.
///
/// Use this when one list or variable has to hold different kinds of shape.
pub type Shape = Box<dyn IShape>;

/// Sum of the areas of a mixed collection of shapes.
pub fn total_area(shapes: &[Shape]) -> f64 {
    let mut total = 0.0;

    for shape in shapes {
        total += shape.area();
    }

    return total;
}
