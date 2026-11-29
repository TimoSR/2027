//! A calculator for `left operator right` expressions.
//!
//! Build an [`Expression`] from two numbers and an [`Operator`], then call
//! [`Expression::evaluate`]. Written text such as `"3 * 4"` can be converted
//! with `parse::<Expression>()`.

mod error;
mod expression;
mod operator;
mod parse;

#[cfg(test)]
mod tests;

pub use error::Error;
pub use expression::Expression;
pub use operator::Operator;
