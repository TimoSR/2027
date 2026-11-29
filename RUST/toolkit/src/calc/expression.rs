use super::{Error, Operator};

/// A single arithmetic operation on two numbers.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Expression {
    left: f64,
    operator: Operator,
    right: f64,
}

impl Expression {
    pub fn new(left: f64, operator: Operator, right: f64) -> Self {
        return Self {
            left,
            operator,
            right,
        };
    }

    pub fn left(&self) -> f64 {
        return self.left;
    }

    pub fn operator(&self) -> Operator {
        return self.operator;
    }

    pub fn right(&self) -> f64 {
        return self.right;
    }

    /// Work out the value of the expression.
    pub fn evaluate(&self) -> Result<f64, Error> {
        return self.operator.apply(self.left, self.right);
    }
}

impl std::fmt::Display for Expression {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        return write!(formatter, "{} {} {}", self.left, self.operator, self.right);
    }
}
